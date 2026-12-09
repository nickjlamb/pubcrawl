import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { createMcpHandler } from "@modelcontextprotocol/server";
import type { SkillCatalog } from "@modelcontextprotocol/server/ext/skills";
import { toNodeHandler, type NodeMcpRequestHandler } from "@modelcontextprotocol/node";
import { createPubCrawlServer, SERVER_NAME, SERVER_VERSION, type ToolCallInfo } from "./server.js";
import { UsageCounter, type Era } from "./lib/usage.js";
import { addressFromRequest } from "./lib/visitors.js";

export interface HttpAppOptions {
  /**
   * Browser origins allowed to call the server. `"*"` allows any origin (the default,
   * matching earlier releases). With a list, requests carrying any other `Origin`
   * header are refused with 403, as the MCP spec recommends against DNS rebinding.
   * Requests with no `Origin` header (server-to-server agents, curl) are unaffected.
   */
  allowedOrigins: "*" | string[];
  /**
   * Where to write the one-line JSON usage records: one for each MCP `initialize`
   * (client name, version, today's running count and today's distinct-visitor counts;
   * see lib/visitors.ts) and one for each tool call
   * (tool name, outcome, duration and today's running counts). Defaults to stdout,
   * which Railway and most container hosts parse as structured logs. Pass `false`
   * to disable both.
   */
  usageLog?: ((line: string) => void) | false;
  /** Skills to serve, loaded once with `loadPubCrawlSkills()`. Omitted: no skills are served. */
  skills?: SkillCatalog;
}

/** Parse `PUBCRAWL_ALLOWED_ORIGINS` (comma-separated). Unset or `*` means any origin. */
export function parseAllowedOrigins(raw: string | undefined): "*" | string[] {
  if (raw === undefined || raw.trim() === "" || raw.trim() === "*") return "*";
  return raw
    .split(",")
    .map((o) => o.trim().replace(/\/+$/, ""))
    .filter((o) => o.length > 0);
}

const BASE_CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Accept, Authorization, Mcp-Session-Id, Mcp-Protocol-Version",
  "Access-Control-Expose-Headers": "Mcp-Session-Id",
};

function sendJson(res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}): void {
  res.writeHead(status, { "Content-Type": "application/json", ...headers });
  res.end(JSON.stringify(body));
}

function jsonRpcError(res: ServerResponse, status: number, code: number, message: string, headers: Record<string, string> = {}): void {
  sendJson(res, status, { jsonrpc: "2.0", error: { code, message }, id: null }, headers);
}

/**
 * Apply CORS headers for this request. Returns false if the request's Origin is
 * not on the allowlist, in which case the caller must refuse it.
 */
function applyCors(req: IncomingMessage, res: ServerResponse, allowed: "*" | string[]): boolean {
  for (const [key, value] of Object.entries(BASE_CORS_HEADERS)) {
    res.setHeader(key, value);
  }
  if (allowed === "*") {
    res.setHeader("Access-Control-Allow-Origin", "*");
    return true;
  }
  res.setHeader("Vary", "Origin");
  const origin = req.headers.origin;
  if (origin === undefined) return true;
  if (allowed.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    return true;
  }
  return false;
}

/** Largest request body read from a client: the SDK's own default. */
const MAX_BODY_BYTES = 4 * 1024 * 1024;

/** Which client opened a connection, read from its opening message. Never anything else. */
export interface Opening {
  protocol: Era;
  name: unknown;
  version: unknown;
}

/**
 * A 2025-era client opens with `initialize` and names itself in `params.clientInfo`.
 * A 2026-07-28 client opens with `server/discover` and names itself in the request's
 * `_meta` envelope. Any other message is not an opening.
 */
export function openingFrom(body: unknown): Opening | null {
  if (body === null || typeof body !== "object" || Array.isArray(body)) return null;
  const { method, params } = body as { method?: unknown; params?: Record<string, unknown> };
  if (method === "initialize") {
    const info = (params?.clientInfo ?? {}) as Record<string, unknown>;
    return { protocol: "2025", name: info.name, version: info.version };
  }
  if (method === "server/discover") {
    const meta = (params?._meta ?? {}) as Record<string, unknown>;
    const info = (meta["io.modelcontextprotocol/clientInfo"] ?? {}) as Record<string, unknown>;
    return { protocol: "2026-07-28", name: info.name, version: info.version };
  }
  return null;
}

/** Read the request body, parsed as JSON when it is JSON; otherwise passed on as text for the SDK to refuse. */
function readJsonBody(req: IncomingMessage): Promise<{ tooLarge: true } | { tooLarge: false; body: unknown }> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    let tooLarge = false;
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) tooLarge = true;
      else chunks.push(chunk);
    });
    req.on("end", () => {
      if (tooLarge) return resolve({ tooLarge: true });
      const text = Buffer.concat(chunks).toString("utf8");
      try {
        resolve({ tooLarge: false, body: JSON.parse(text) });
      } catch {
        resolve({ tooLarge: false, body: text });
      }
    });
    req.on("error", reject);
  });
}

async function handleMcp(
  req: IncomingMessage,
  res: ServerResponse,
  mcp: NodeMcpRequestHandler,
  onOpening: ((opening: Opening, address: string | null) => void) | undefined,
): Promise<void> {
  // Stateless serving on both protocol revisions: a fresh server per request and no
  // session to resume, so there is no server-initiated stream (GET) or session to end (DELETE).
  if (req.method !== "POST") {
    jsonRpcError(res, 405, -32000, "Method not allowed.", { Allow: "POST, OPTIONS" });
    return;
  }

  try {
    // The body is read here, once, so the opening message can be counted; the SDK
    // receives it already parsed.
    const read = await readJsonBody(req);
    if (read.tooLarge) {
      jsonRpcError(res, 413, -32600, "Request body too large.");
      return;
    }
    const opening = onOpening ? openingFrom(read.body) : null;
    if (opening && onOpening) {
      res.on("close", () => {
        if (res.statusCode < 400) onOpening(opening, addressFromRequest(req));
      });
    }
    await mcp(req, res, read.body);
  } catch (error) {
    console.error("MCP request failed:", error instanceof Error ? error.message : error);
    if (!res.headersSent) {
      jsonRpcError(res, 500, -32603, "Internal server error");
    }
  }
}

/** Create the PubCrawl HTTP server without starting it. Call `.listen()` on the result. */
export function createHttpApp(options: HttpAppOptions): Server {
  const log = options.usageLog === undefined ? (line: string) => console.log(line) : options.usageLog;
  const usage = new UsageCounter();
  const onOpening = log
    ? (opening: Opening, address: string | null) =>
        log(JSON.stringify(usage.record(opening.name, opening.version, address, opening.protocol)))
    : undefined;
  const onToolCall = log
    ? (info: ToolCallInfo) => log(JSON.stringify(usage.recordToolCall(info.tool, info.ok, info.durationMs, info.nothingFound)))
    : undefined;

  // One handler for both protocol revisions. 2025-era requests get a fresh server each
  // (`legacy: 'stateless'`, the default), as before. It does not check Origin or Host:
  // the allowlist below runs first.
  const mcp = toNodeHandler(
    createMcpHandler(() => createPubCrawlServer({ onToolCall, skills: options.skills }), {
      onerror: (error) => console.error("MCP request failed:", error.message),
    }),
  );

  return createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");

    if (!applyCors(req, res, options.allowedOrigins)) {
      jsonRpcError(res, 403, -32000, "Origin not allowed.");
      return;
    }

    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }

    if (url.pathname === "/health" && req.method === "GET") {
      sendJson(res, 200, { status: "ok", server: SERVER_NAME, version: SERVER_VERSION });
      return;
    }

    if (url.pathname === "/mcp") {
      void handleMcp(req, res, mcp, onOpening);
      return;
    }

    sendJson(res, 404, { error: "Not found" });
  });
}
