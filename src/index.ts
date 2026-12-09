#!/usr/bin/env node
import "dotenv/config";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { configureFromEnv, createPubCrawlServer, loadPubCrawlSkills } from "./server.js";

configureFromEnv();

async function main() {
  const skills = await loadPubCrawlSkills();
  // serveStdio pins one server from the factory per connection, for a 2025-era
  // (initialize) or a 2026-07-28 opening alike.
  serveStdio(() => createPubCrawlServer({ skills }), {
    onerror: (error) => console.error("MCP stdio error:", error.message),
  });
  console.error("PubCrawl MCP server running on stdio");
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
