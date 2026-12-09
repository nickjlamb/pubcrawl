import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { SkillsClient } from "@modelcontextprotocol/client/ext/skills";
import { InMemoryTransport } from "@modelcontextprotocol/server";
import type { SkillCatalog } from "@modelcontextprotocol/server/ext/skills";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { createHttpApp, openingFrom } from "../src/http-app.js";
import { createPubCrawlServer, loadPubCrawlSkills, type ToolCallInfo } from "../src/server.js";

// PubCrawl serves 2025-era clients (initialize handshake) and 2026-07-28 clients
// (server/discover, a _meta envelope on every request) from one server factory, over
// stdio and HTTP, and serves skills/ to both. Nothing here leaves the machine.

const EXPECTED_SKILLS = ["check-claim-against-full-text", "verify-reference-list"];
const MODERN = { versionNegotiation: { mode: { pin: "2026-07-28" } } } as const;

type Era = "2025" | "2026-07-28";
const ERAS: Era[] = ["2025", "2026-07-28"];

function newClient(era: Era, name = "pubcrawl-test"): Client {
  return new Client({ name, version: "1.2.3" }, era === "2026-07-28" ? MODERN : undefined);
}

async function checkServer(client: Client, era: Era): Promise<void> {
  if (era === "2026-07-28") expect(client.getNegotiatedProtocolVersion()).toBe("2026-07-28");
  else expect(client.getNegotiatedProtocolVersion()).not.toBe("2026-07-28");

  const { tools } = await client.listTools();
  expect(tools).toHaveLength(15);

  const skills = new SkillsClient(client);
  expect(skills.supported).toBe(true);
  const listing = await skills.list();
  expect(listing.skills.map((s) => s.frontmatter.name).sort()).toEqual(EXPECTED_SKILLS);

  // Reading a SKILL.md checks its size, digest and frontmatter against the listing.
  const claim = listing.skills.find((s) => s.frontmatter.name === "check-claim-against-full-text")!;
  const file = await skills.read(claim);
  expect(JSON.stringify(file)).toContain("get_full_text");
}

let catalog: SkillCatalog;
beforeAll(async () => {
  catalog = await loadPubCrawlSkills();
});

describe("skills catalog", () => {
  it("loads both skills under skill://", () => {
    expect(catalog.entries.map((s) => s.frontmatter.name).sort()).toEqual(EXPECTED_SKILLS);
    for (const skill of catalog.entries) {
      expect(skill.uri).toBe(`skill://${skill.frontmatter.name}/SKILL.md`);
    }
  });

  it("a server built without a catalog serves no skills", async () => {
    const server = createPubCrawlServer();
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: "no-skills", version: "0.0.0" });
    await server.connect(serverSide);
    await client.connect(clientSide);
    try {
      expect(new SkillsClient(client).supported).toBe(false);
    } finally {
      await client.close();
    }
  });
});

describe.each(ERAS)("stdio entry (serveStdio), %s client", (era) => {
  it("lists tools and serves verified skills", async () => {
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    const handle = serveStdio(() => createPubCrawlServer({ skills: catalog }), { transport: serverSide });
    const client = newClient(era);
    try {
      await client.connect(clientSide);
      await checkServer(client, era);
    } finally {
      await client.close();
      await handle.close();
    }
  });

  it("reports each tool call to onToolCall", async () => {
    // Every upstream request gets a canned 404 ("no such trial"), so the tool runs offline.
    vi.stubGlobal("fetch", () => Promise.resolve(new Response("not found", { status: 404, statusText: "Not Found" })));
    const calls: ToolCallInfo[] = [];
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    const handle = serveStdio(() => createPubCrawlServer({ onToolCall: (info) => calls.push(info) }), { transport: serverSide });
    const client = newClient(era);
    try {
      await client.connect(clientSide);
      await client.callTool({ name: "get_trial", arguments: { nctId: "NCT00000102" } });
    } finally {
      await client.close();
      await handle.close();
      vi.unstubAllGlobals();
    }
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ tool: "get_trial", ok: false, nothingFound: true });
  });
});

describe("HTTP entry (createMcpHandler)", () => {
  let server: Server;
  let base: string;
  const lines: string[] = [];

  beforeAll(async () => {
    server = createHttpApp({ allowedOrigins: "*", usageLog: (line) => lines.push(line), skills: catalog });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(async () => {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it.each(ERAS)("%s client lists tools and serves verified skills", async (era) => {
    const client = newClient(era);
    try {
      await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`)));
      await checkServer(client, era);
    } finally {
      await client.close();
    }
  });

  it("logs one opening per client in either era, with its protocol", async () => {
    lines.length = 0;
    for (const era of ERAS) {
      const client = newClient(era, `logger-${era}`);
      try {
        await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`)));
        await client.listTools();
      } finally {
        await client.close();
      }
    }
    await new Promise((r) => setTimeout(r, 50));
    const openings = lines.map((l) => JSON.parse(l)).filter((e) => e.event === "initialize");
    expect(openings.map((e) => [e.client, e.protocol])).toEqual([
      ["logger-2025", "2025"],
      ["logger-2026-07-28", "2026-07-28"],
    ]);
    expect(openings[1]).toMatchObject({ clientVersion: "1.2.3" });
  });

  it("refuses a request body over 4 MiB", async () => {
    const res = await fetch(`${base}/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
      body: "x".repeat(4 * 1024 * 1024 + 1),
    });
    expect(res.status).toBe(413);
  });

  it("answers a body that is not JSON with an error, not a crash", async () => {
    const res = await fetch(`${base}/mcp`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
      body: "{not json",
    });
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.status).toBeLessThan(500);
  });
});

describe("openingFrom", () => {
  it("reads the client from initialize and from server/discover, and nothing else", () => {
    expect(openingFrom({ method: "initialize", params: { clientInfo: { name: "a", version: "1" } } })).toEqual({
      protocol: "2025",
      name: "a",
      version: "1",
    });
    expect(
      openingFrom({
        method: "server/discover",
        params: { _meta: { "io.modelcontextprotocol/clientInfo": { name: "b", version: "2" } } },
      }),
    ).toEqual({ protocol: "2026-07-28", name: "b", version: "2" });
    expect(openingFrom({ method: "tools/list" })).toBeNull();
    expect(openingFrom("not json")).toBeNull();
    expect(openingFrom([{ method: "initialize" }])).toBeNull();
  });
});
