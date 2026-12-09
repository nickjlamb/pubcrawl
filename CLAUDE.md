# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

PubCrawl is an MCP (Model Context Protocol) server that gives LLM clients (Claude Desktop, Cursor, etc.) access to PubMed, FDA/UK drug labelling, and ClinicalTrials.gov. Built by PharmaTools.AI.

## Commands

- `npm run build` — compile TypeScript (`src/`) to `dist/`
- `npm start` — run the compiled MCP server via stdio
- `npm run start:http` — run it over Streamable HTTP (`PORT`, default 3000)
- `docker build -t pubcrawl . && docker run -p 8080:8080 pubcrawl` — container image
- `npm run dev` — `tsc --watch` for development
- `npm test` — run the Vitest unit suite (`tests/`)
- `npm run test:watch` — Vitest in watch mode
- `npm run coverage` — Vitest with v8 coverage
- `npm run lint` — ESLint (flat config, `typescript-eslint`)
- `npm run toolspec` — regenerate `deploy/agent-registry/toolspec.json` after `npm run build` (`-- --check` to verify)

## Testing

Vitest unit tests live in `tests/` and cover the pure logic layers: the XML/JATS/SPL
parsers (`xml-parser.ts`), the LRU cache (`cache.ts`), the shared esummary→article
formatter (`pubmed-format.ts`), the Europe PMC result mapper (`europepmc.ts`),
the citation formatters (`cite.ts`), the ClinicalTrials.gov summary mapper
(`clinicaltrials.ts`), the upstream client's retry and spacing (`upstream.ts`), and the reference-list
parser, matcher and check logic (`references.ts`, `check-references.ts`, with fake lookups), plus `http.test.ts`, which starts the real HTTP app on a local port
and checks the transport and handshake (it calls no tools), `protocol-eras.test.ts`, which connects 2025-era and
2026-07-28 clients over the stdio and HTTP entries and reads the skills, and `skills.test.ts`, which checks each
skill's frontmatter and that every tool it names exists. Tests use fixture payloads —
no network calls. Functions that need testing are exported from their module; keep new
parsing/formatting logic as exported pure functions so it can be unit-tested the same way.
CI (`.github/workflows/build.yml`) runs lint → test → build on every push and PR, plus a `container` job that builds and smoke-tests the Docker image. A `published-package` job packs the release, installs it in an empty project on Node 20 and runs `scripts/consumer-smoke.mjs`, because npm users get cheerio's undici 7 on Node 20+ rather than this repo's Node 22 + undici 8 override.

## Architecture

The server has three layers:

**Tools** (`src/tools/`) — Each file exports a `register*Tool(server: McpServer)` function that registers one MCP tool with `server.registerTool(name, { description, inputSchema: z.object(schema), annotations }, handler)`. Handlers return `{ content: [{ type: "text", text: JSON.stringify(...) }] }` on success, adding `isError: true` on failure.

**NCBI Client** (`src/lib/ncbi.ts`) — Wraps the four E-utilities endpoints (`esearch`, `esummary`, `efetch`, `elink`) plus `pmidToPmcid`. All requests go through `rateLimitedFetch`, an upstream client (see below) with a 300ms delay without API key, 100ms with, and a 15s timeout. Every request includes `tool=pubcrawl` and `email=nick@pharmatools.ai`. Each function checks the cache before making a network call.

**XML Parser** (`src/lib/xml-parser.ts`) — Configures `fast-xml-parser` with `isArray` for elements that can appear once or multiple times in PubMed XML (Author, AbstractText, MeshHeading, Keyword, sec, fig, table-wrap, ref, etc.). This list is critical — if a new XML element needs consistent array handling, it must be added here. `extractText` returns only a node's own text when it has any, so words inside child elements of mixed text are lost: any tool that returns titles, abstracts or body text must parse with `parseProseXml` (which runs `flattenInlineMarkup` first: formatting tags removed, subscripts joined to the word, superscripts plain for citations or with a caret, `10^6`, where numbers are read, and link text kept for full text; it also decodes numeric character entities such as `&#xa0;`, which PubMed uses for every non-ASCII character and `parseXml` leaves as written), never `parseXml`. Provides two distinct author parsers: `parseAuthors` for efetch XML (`LastName`/`ForeName` elements) and `parseSummaryAuthors` for esummary JSON (`name` property).

**Upstream client** (`src/lib/upstream.ts`) — `createUpstreamClient({ name, errorPrefix, minDelayMs, timeoutMs, headers? })` returns the `rateLimitedFetch(url)` each API client uses: request spacing (slots are reserved before waiting, so it holds under concurrent calls), a timeout per attempt, `discardBody` on every error response, and retry on 429/500/502/503/504, network errors and timeouts (two retries with backoff and capped `Retry-After`; a timeout is retried once). Retries log an `upstream_retry` JSON line to stderr, never stdout. A new API client should create its fetch here and not write its own; `fetch`, `sleep`, `now` and `random` are injectable for tests (`tests/upstream.test.ts`).

**Publication status** (`src/lib/publication-status.ts`) — Pure functions that turn a source record into `{ retracted, warning?, notices? }`: `statusFromSummary` (esummary `pubtype` + `references`), `statusFromPubmedXml` (efetch `PublicationTypeList` + `CommentsCorrectionsList`) and `statusFromEuropePmc` (`pubTypeList` + `commentCorrectionList`), all funnelling into `buildPublicationStatus`. Every literature tool spreads the result into its output, with `retracted` always present; a tool that cannot check must say so (`get_full_text` returns `retracted: null`) and never default to false. Any new tool that returns articles should do the same.

**Europe PMC Client** (`src/lib/europepmc.ts`) — Wraps the Europe PMC REST API (`/search`, free, no auth). Covers a broader corpus than PubMed: journal articles (`source: MED`), preprints (`source: PPR`), full text in PMC (`source: PMC`), and patents. Rate-limited to one request per 200ms with cache; the timeout is 20s, longer than the other clients, because its search is slow at times. `europePmcErrorText` adds a pointer to `search_pubmed` when Europe PMC itself failed. `searchEuropePmc` requests `resultType=core` (so each hit carries `abstractText`, `citedByCount`, `isOpenAccess`, `inEPMC`) and composes optional `AND (SRC:PPR)` / `AND (OPEN_ACCESS:Y)` filters into the query. The pure `formatEuropePmcResult` helper maps one `core` result to a `EuropePmcArticle` and is unit-tested against fixtures.

**Reference checks** (`src/lib/references.ts`, `src/lib/crossref.ts`, `src/tools/check-references.ts`) — `references.ts` is pure: `parseJatsReferences` turns a JATS `<back>` into `ParsedReference[]` (handles `element-citation`, `mixed-citation`, `citation-alternatives` and several copies in one `<ref>`), `compareReference` decides whether the record an identifier points to is the cited work (word-set title similarity at `TITLE_MATCH_THRESHOLD`, then year + first author + volume or page for translated titles), `compareSearchHit` decides the stricter question of whether a title-search hit is the cited work (`SEARCH_MATCH_THRESHOLD`, title only, no credit for containment), `parseArticleXml` strips inline formatting tags before parsing (use it, not `parseXml`, for anything that reads references), and `recordFromSummary`/`recordFromCrossref` map the two sources to one shape. `crossref.ts` wraps Crossref (`/works/{doi}`, `/works?query.bibliographic=`) and the doi.org handle API through upstream clients, with at most two requests in flight and a slower client for searches (Crossref limits those harder). `checkReferences(refs, lookups)` in the tool file holds the decision logic with the lookups injected, so it is tested with fakes: PMIDs in one batched esummary, then DOIs at Crossref, then a title search (second pass, one at a time) only for references whose identifier is wrong. Rules that must hold: a failed lookup is `not_checked`, never a verdict; a citation with no title (`untitled`, see `flattenText` and `MIN_FREE_TEXT_WORDS`) that its year, author and volume or page do not confirm is `not_checked` with reason `no_title`, never `not_found`; `not_found` is never described as fabricated; `retracted` is `null` unless PubMed was actually asked.

**ClinicalTrials.gov Client** (`src/lib/clinicaltrials.ts`) — Wraps ClinicalTrials.gov API v2 (free, no auth). Rate-limited to 1.2s between requests (~50 req/min). `searchTrials` queries `/studies` with condition/intervention/term filters and field limiting. `getTrialDetail` fetches a single study by NCT ID with full parsing of eligibility, design, arms, outcomes, and associated PMIDs. Both functions use the shared `studyToSummary` helper to parse the nested API response.

**Cache** (`src/lib/cache.ts`) — Singleton LRU cache (500 entries). TTLs: search/related/summary = 1 hour, trial details = 4 hours, abstracts/fulltext/labels = 24 hours.

**Server factory** (`src/server.ts`) — `createPubCrawlServer()` is the single place tools are registered; register a new tool here and both transports and both protocol revisions (2025-era and 2026-07-28) get it. It also attaches the skills catalog passed as `skills`, which each entry point loads once at start-up with `loadPubCrawlSkills()` (from `skills/`, `strict`, so a malformed skill stops the server rather than being served with a warning). `SERVER_VERSION` is read from `package.json`. `configureFromEnv()` applies `NCBI_API_KEY`.

**Entry points** — `src/index.ts` serves stdio with `serveStdio(factory)`, which pins one server per connection for either protocol era. `src/http.ts` reads `PORT`, `HOST` and `PUBCRAWL_ALLOWED_ORIGINS`, starts the HTTP app and handles `SIGTERM`. It also installs `src/lib/crash-guard.ts`, which logs and ignores one known undici 7 parser assertion (thrown from a socket event when an upstream closes a paused connection) so it cannot stop the server; every other uncaught exception still exits. The guard is a backstop: the cause is handled by `src/lib/discard-body.ts` (each fetch helper cancels an error response's body before throwing; never leave a response body unread) and by the `undici` 8 override in `package.json`, which is why development, CI and the Dockerfile use Node 22.19+ while the published package still supports Node 20+. `src/http-app.ts` exports `createHttpApp()` (no side effects, so tests can start it on port 0): `POST /mcp` served by `createMcpHandler(factory)` through `toNodeHandler` (a fresh server per request for both eras; 2025-era traffic is served statelessly, the default `legacy: 'stateless'`), `GET /health`, CORS with an optional origin allowlist (403 for others), and 405 for `GET`/`DELETE` on `/mcp`. `createMcpHandler` does not check `Origin` or `Host`, so the allowlist must stay in front of it. `handleMcp` reads the body itself (413 over 4 MiB) and hands it on parsed, so the opening message can be counted: each `initialize` (2025) or `server/discover` (2026-07-28) logs one JSON usage line to stdout via `src/lib/usage.ts` (event `initialize` either way, `protocol` `2025` or `2026-07-28`, client name/version, daily counts and distinct visitors that day; nothing about the user or query). Distinct visitors come from `src/lib/visitors.ts`: the connection's address (`X-Real-IP`, else last `X-Forwarded-For`, else the socket; IPv6 cut to /64) becomes a keyed hash in an in-memory set whose key is replaced each UTC day and restart, and only the set's size is logged. Never log an address or a hash; if this changes, the README's "Data handling" section must change with it, and each completed tool call logs one too (tool name, `ok`, `outcome`, duration and daily counts; never arguments or results). `outcome` is `ok`, `nothing_found` or `error`: a handler whose source simply has nothing for the request (no PMC full text, no label for that name, no such PMID or NCT ID) returns its `isError` result wrapped in `nothingFound(...)` from `src/lib/outcome.ts`, which marks it in-process without changing what the client receives, so the log does not count it as a failure. Use it in any new tool for that case, and never for an upstream or parsing failure; `PUBCRAWL_USAGE_LOG=off` disables both. Tool calls are reported through `createPubCrawlServer({ onToolCall })`, which wraps every handler at registration (`instrumentTools` in `src/server.ts` patches `registerTool`), so a new tool is counted with no extra code.

**Container** — `Dockerfile` builds a non-root image running `dist/http.js` on port 8080, with `skills/` copied in (the server will not start without it); Railway deploys from it (`railway.toml`). The CI `container` job builds it and checks health, user, handshake, tool count and clean stop. The README's "Run in your own environment" section lists every outbound host; update that table if a tool starts calling a new one.

**Agent Registry tool spec** — `src/toolspec.ts` builds the spec Google Cloud Agent Registry needs (name, description, annotations, input schema without parameter descriptions) over an in-memory MCP connection. `npm run build && npm run toolspec` regenerates `deploy/agent-registry/toolspec.json`; `tests/toolspec.test.ts` fails if that file is stale or over 10 KB, so rerun it after changing any tool's name, description or schema.

## Tool → API Mapping

| Tool | Pipeline |
|------|----------|
| `search_pubmed` | esearch → esummary |
| `search_europepmc` | Europe PMC `/search` (`resultType=core`), map each result via `formatEuropePmcResult` |
| `get_abstract` | efetch rettype=xml, parse `AbstractText` with `@_Label` attributes |
| `get_full_text` | elink (PMID→PMCID) → efetch db=pmc rettype=xml, parse JATS `<sec>` elements |
| `check_references` | elink (PMID→PMCID) → efetch db=pmc → `parseJatsReferences` → esummary (all PMIDs) → Crossref `/works/{doi}` → doi.org handle → Crossref title search for mismatches |
| `find_related` | elink cmd=neighbor_score → esummary |
| `format_citation` | efetch rettype=xml, format as APA/Vancouver/Harvard/BibTeX |
| `trending_papers` | esearch (date-sorted) → esummary |
| `search_trials` | ClinicalTrials.gov `/studies` with condition/intervention/term/status/phase filters |
| `get_trial` | ClinicalTrials.gov `/studies/{nctId}`, parses eligibility, design, arms, outcomes, PMIDs |

## Key Conventions

- MCP SDK v2 (`@modelcontextprotocol/server`, `client`, `node`), pinned to exact versions because the skills extension's `attach` is marked experimental and may change in a minor release. Do not import `@modelcontextprotocol/sdk` (v1); v1 and v2 objects must not mix.
- Skills live in `skills/<name>/SKILL.md` (Agent Skills format; the folder name must equal `name`) and ship in the npm package.
- ESM modules throughout (`"type": "module"`). All local imports use `.js` extensions.
- TypeScript uses `module: "Node16"` / `moduleResolution: "Node16"`.
- Shared return-type interfaces live in `src/types.ts`.
- `esearch` and `esummary` use `retmode=json`; `efetch` returns XML.
