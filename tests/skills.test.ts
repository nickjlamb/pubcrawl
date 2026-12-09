import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { buildToolSpec } from "../src/toolspec.js";

// Skills in skills/ follow the Agent Skills format (agentskills.io/specification) so they
// can be served over MCP. These checks catch a skill that would be refused, and one that
// names a tool PubCrawl no longer has.

const SKILLS_DIR = join(__dirname, "..", "skills");
const NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const TOOL_LIKE = /`((?:get|search|check|find|format|compare|resolve|trending)_[a-z_]+)`/g;

function frontmatter(text: string): Record<string, string> {
  const match = /^---\n([\s\S]*?)\n---\n/.exec(text);
  if (!match) throw new Error("SKILL.md has no frontmatter");
  const fields: Record<string, string> = {};
  for (const line of match[1].split("\n")) {
    const colon = line.indexOf(":");
    if (colon > 0) fields[line.slice(0, colon).trim()] = line.slice(colon + 1).trim();
  }
  return fields;
}

const skills = readdirSync(SKILLS_DIR, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => ({ dir: entry.name, text: readFileSync(join(SKILLS_DIR, entry.name, "SKILL.md"), "utf8") }));

describe("skills", () => {
  it("has at least one skill", () => {
    expect(skills.length).toBeGreaterThan(0);
  });

  it.each(skills)("$dir has valid frontmatter", ({ dir, text }) => {
    const fields = frontmatter(text);
    expect(fields.name).toBe(dir);
    expect(fields.name).toMatch(NAME);
    expect(fields.name.length).toBeLessThanOrEqual(64);
    expect(fields.description?.length ?? 0).toBeGreaterThan(0);
    expect(fields.description.length).toBeLessThanOrEqual(1024);
    if (fields.compatibility !== undefined) expect(fields.compatibility.length).toBeLessThanOrEqual(500);
  });

  it.each(skills)("$dir names only tools PubCrawl has", async ({ text }) => {
    const { tools } = await buildToolSpec();
    const known = new Set(tools.map((tool) => tool.name));
    const named = [...text.matchAll(TOOL_LIKE)].map((m) => m[1]);
    const compatibility = /\(([^)]*)\)/.exec(frontmatter(text).compatibility ?? "")?.[1] ?? "";
    named.push(...compatibility.split(",").map((name) => name.trim()).filter(Boolean));
    expect(named.length).toBeGreaterThan(0);
    expect(named.filter((name) => !known.has(name))).toEqual([]);
  });
});
