# Changelog

All notable changes to PubCrawl are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [2.11.1] — 2026-12-09

Changes to the `check-claim-against-full-text` skill after testing it on the SCORPION trial (Fagotti et al. 2020), which has no full text in PMC. Tools are unchanged.

### Changed

- A claim is **Supported** only when every element was confirmed in the text read. A figure that matches with an unconfirmed denominator, population or timepoint is **Partly supported**, even against the abstract alone. In testing, the skill called a claim Supported while doubting its denominator.
- A paper attached by the user (PDF or pasted text) is checked the same way as PMC full text, after confirming it is the published version.
- When a paper gives different figures for the same result in different places, the skill reports each figure and where it appears, says which one the paper's own data support, and recommends where to cite.

## [2.11.0] — 2026-12-09

### Changed

- Moved to MCP TypeScript SDK v2 (`@modelcontextprotocol/server`, `client` and `node` 2.x, pinned). PubCrawl now serves both 2025-era clients (`initialize`) and 2026-07-28 clients (`server/discover`), over stdio and HTTP, from one server factory. Tools, their schemas and their results are unchanged; `toolspec.json` is identical.
- The usage line for a new connection now has a `protocol` field (`2025` or `2026-07-28`). A 2026-07-28 client is counted on its `server/discover`; the event is still named `initialize`.
- The HTTP server refuses request bodies over 4 MiB with 413.
- The Docker image now includes `skills/`; the server will not start without it.

### Added

- Two skills, served over MCP (the `io.modelcontextprotocol/skills` extension) to clients of either protocol revision and shipped in `skills/`: `check-claim-against-full-text` (check a claim against a paper's PMC full text, with the abstract only as a labelled fallback and a check that PMC holds the published version) and `verify-reference-list` (run `check_references` and report its verdicts without overstating them). Clients that support the extension load them from the server; there is nothing separate to install.

## [2.10.5] — 2026-11-29

### Fixed

- `get_abstract` and `format_citation` returned numeric character entities as written, so an abstract read `(n&#xa0;=&#xa0;6)` and an accented author name read `Garc&#xed;a`. PubMed writes every character outside ASCII this way. They are now decoded. `get_full_text` decodes them too, though PMC rarely uses them.

## [2.10.4] — 2026-11-29

The two `check_references` fixes change the code the benchmark measured. The benchmark figures stay attached to 2.10.3; see the deviations log in `benchmark/REFERENCES-PROTOCOL.md`.

### Fixed

- `get_abstract`, `get_full_text` and `format_citation` dropped every word set in italics, subscript or superscript, so "Detection of *Salmonella* and *Escherichia coli* along the fish value chain" came back as "Detection ofandalong the fish value chain", in titles, abstracts and body text alike. The words are now kept. Subscripts join the word (H2O2). Superscripts are written with a caret in abstracts and full text (10^6, km^2) and plainly in citations (18F-FDG). `get_full_text` also keeps the text of cross-references and links ("Figure 1", "[2, 3]"), which it used to drop.
- `check_references`: a DOI printed with a typographic hyphen or dash (U+2010 and similar) is now looked up with a plain hyphen. It was looked up as printed, matched nothing, and a correct reference was reported as carrying a wrong DOI. Found by the benchmark's held-out run.
- `check_references`: a trademark sign (™, ®, ℠, or `<sup>TM</sup>`) no longer joins the word before it when titles are compared. "PedsQL™" was read as "pedsqltm", which took a correct match under the threshold. Found by the benchmark's held-out run.

## [2.10.3] — 2026-11-29

The `check_references` code in this release is the code the benchmark measured: `src/` is unchanged since the `references-benchmark-freeze` tag.

### Added
- **Benchmark results for `check_references`** ([benchmark/REFERENCES-RESULTS.md](benchmark/REFERENCES-RESULTS.md)). A pre-registered study on 70 held-out PMC papers with 3,514 references: coverage 91.4%, 2.0 flags per 1,000 references, 5 of 7 flags a real identifier problem and 2 tool errors, 1 wrong match in 100 audited passes, 197 of 200 injected faults returned as expected, and no status changed between two runs a day apart. None of the flagged references proved not to exist, and the test on real fabricated references has not been run. The README's reference-checks paragraph now carries these figures in place of "no accuracy figure is published".

### Changed
- **`check_references` is stricter about what counts as the same paper.** These changes come from the development run of the benchmark (`benchmark/REFERENCES-PROTOCOL.md`), which is where the evidence is recorded.
  - A work found by searching for a title is offered as the cited work (`wrong_identifier`, with `found`) only when the titles overlap almost completely (0.9), with no credit for a short title sitting inside a longer one. Before, a different paper on the same subject, or one with a short generic title such as "Maturity Onset Diabetes in the Young", could be offered: six of eight test cases built to probe this were wrongly matched, and none is now.
  - The record an identifier points to must match the cited title at 0.8, up from 0.7. Of 1,358 references confirmed by identifier in the development set, one scored between 0.7 and 0.8, and it was a sister paper by the same authors, not the cited one.
  - The title search looks through 10 Crossref results, up from 3. A widely cited paper ranked fifth for its own exact title.

### Fixed
- **`check_references` reported the PMID of a book or guideline as "not in PubMed".** PubMed keeps a book record's title in a different field (`booktitle`), which was not read, so a correct PMID for, say, a WHO guideline was treated as missing.
- **Titles with inline formatting were read scrambled.** "upstream of *Hoxb8* and *Shh* in limb development" arrived as "upstream ofandin limb development" with the italic words out of place, which could stop a reference matching its own record. Formatting tags are now removed before the paper is parsed. Subscripts in Crossref titles (`H<sub>2</sub>O<sub>2</sub>`), PubMed's bracketed form (`H(2)O(2)`) and entity-encoded markup are read as the paper cites them.
- **`check_references` no longer flags citations that have no title.** Some journal styles cite with authors, journal, year and page only. The tool had no title to compare with the record an identifier pointed to, so unless year, first author and volume or page all agreed it reported the reference as `not_found`, although nothing showed the identifier was wrong. Such a reference is now `not_checked` with the new reason `no_title`, and its `issues` line gives the title of the record the identifier points to so a reader can confirm it by eye. Citations with a title behave as before. Found on three references of one paper while testing the benchmark runner.
- **`check_references` read mixed citations incompletely.** When a citation mixed plain text with tagged parts, the words inside the tags (author names, the journal, or an italic species name inside a title) were dropped from the text used for matching. They are now kept, and identifiers are left out of that text so they are not sent to the title search.

## [2.10.2] — 2026-11-28

### Added
- **`check_references`: check a paper's reference list.** For a paper in PubMed Central, the tool reads every reference, looks up its PMID (one PubMed request for the whole list) and its DOI (Crossref), and compares the record found with the citation. Each reference is reported as `resolved`, `wrong_identifier` (the identifier is wrong, but a Crossref search finds a work with that title), `not_found` (the identifier is wrong and no work with that title was found) or `not_checked` (no PMID or DOI, a DOI registered outside Crossref, or a failed lookup). Cited articles that PubMed marks as retracted are flagged too. Only flagged references are listed by default, with counts for the rest; `include: "all"` lists every one. `not_found` is not proof of fabrication, and the result says so: books, reports, non-English journals and typing errors fail for ordinary reasons. References without an identifier are not searched for by title in this version. No accuracy figure is published yet; that waits for a benchmark. The server now also calls `api.crossref.org` and `doi.org`, for this tool only; the README's network egress table lists both.
- **Distinct visitors per day in the connection log.** Each `initialize` line now carries `todayVisitors` and `todayVisitorsForClient`: how many different network addresses have connected that UTC day, overall and for that client. No address is logged or stored. Each one is turned into a short keyed hash held in memory, with a random key that is replaced at every UTC midnight and restart, and only the count is written. It is a floor on the number of people, since hosted clients such as the Claude apps connect from shared addresses. `PUBCRAWL_USAGE_LOG=off` turns it off with the rest of the usage lines. The README's data-handling section describes it.

### Changed
- **The usage log tells "nothing found" apart from failures.** Each `tool_call` line now has `outcome`: `ok`, `nothing_found` (the tool ran but the source had nothing: no PMC full text for that PMID, no label for that drug name, no such trial or article) or `error` (PubCrawl or an upstream failed). `todayErrorsForTool` now counts only `error`, and `todayNothingFoundForTool` counts the rest; before, both were counted as errors, which made `get_full_text` and `get_uspi` look as if a fifth of their calls were failing. `ok` is unchanged, and so is what the client receives. On Railway, filter real failures with `@event:tool_call @outcome:error`.
- **Upstream requests are retried when the failure is likely to be momentary.** A 429, 500, 502, 503 or 504 from NCBI, Europe PMC, eMC, ClinicalTrials.gov or openFDA, a network error, or a response that does not arrive within the timeout is now tried again (up to two more times, with a growing pause that honours `Retry-After` up to 5 s; a timeout is retried once only). Before, one slow or rate-limited response failed the whole tool call. Other statuses (400, 404 and so on) still fail at once. Each retry logs one JSON line to stderr (`event: "upstream_retry"`, upstream name, reason, wait), with no URL or query in it.
- **Europe PMC timeout raised from 15 s to 20 s.** Its search was answering in anything from 0.5 s to over 30 s, and about a third of `search_europepmc` calls on the hosted server were cut off at 15 s. With a longer limit and one retry, failures fell to between 1.5% and 9%; 20 s keeps the worst case near 40 s. When Europe PMC does not answer or returns a server error, the tool's error now says so and tells the model that `search_pubmed` can be used for journal articles.
- Timeout errors now say what happened (`Europe PMC API error: no response within 20 s (after 2 attempts)`) instead of `This operation was aborted`.
- The five API clients share one request path (`src/lib/upstream.ts`) in place of five copies. Request spacing now holds when several tool calls arrive at once on the HTTP server; before, simultaneous calls could go out together.

## [2.10.1] — 2026-11-23

### Security
- **`zod` raised to `^4.6.7`.** Versions before 4.6.6 can exhaust memory while validating oversized constrained collections ([GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5)). Tool arguments are validated with zod, so this was reachable through any tool call to the HTTP server.
- **`fast-xml-parser` raised to `^5.12.1`.** Versions up to 5.11.2 take quadratic CPU time on unterminated stop-node tags ([GHSA-474x-hrwr-fgx4](https://github.com/advisories/GHSA-474x-hrwr-fgx4), low severity).
- The OpenClaw plugin's `fast-xml-parser` range is raised to `^5.12.1` as well; the plugin is versioned and published separately.
- `@modelcontextprotocol/sdk` raised to `^1.32.2`, and the lockfile now resolves patched versions of its dependencies `body-parser`, `hono`, `@hono/node-server`, `fast-uri`, `ip-address` and `qs`. `npm audit --omit=dev` reports no known vulnerabilities.

## [2.10.0] — 2026-11-22

### Added
- **Retraction and correction flags on every literature result.** `search_pubmed`, `search_europepmc`, `get_abstract`, `get_full_text`, `find_related`, `format_citation` and `trending_papers` now return `retracted` (always present). When the source records a retraction, partial retraction or expression of concern, the result also carries a `warning` that names the notice, and `notices` lists each one (errata included) with its type, PMID and reference. A record that is itself a retraction or expression-of-concern notice is labelled as such. Read from fields the tools already fetch (`pubtype`/`references` in esummary, `PublicationTypeList`/`CommentsCorrectionsList` in efetch XML, `pubTypeList`/`commentCorrectionList` in Europe PMC), so there is no extra request, except `get_full_text`, which makes one cached PubMed lookup and reports `retracted: null` if it cannot check. `get_full_text` also now returns the PMID when called with only a PMCID. Not detected: withdrawn preprints, and retractions the source has not yet indexed.
- **Tool-call counts in the logs.** The HTTP server logs one structured JSON line per completed tool call (`event: "tool_call"`, `tool`, `ok`, `durationMs`, `todayToolCalls`, `todayForTool`, `todayErrorsForTool`), so the host's logs show which tools are used and which are failing (on Railway, filter with `@event:tool_call`, or `@event:tool_call @ok:false` for failures). No arguments, queries, results or IPs are logged, and a call is not linked to a client, since the server is stateless. Calls rejected before they reach a tool (unknown tool, invalid arguments) are not counted. `PUBCRAWL_USAGE_LOG=off` disables these lines along with the connection lines.

### Changed
- CI: new `published-package` job installs the packed tarball in an empty project on Node 20 and runs `scripts/consumer-smoke.mjs`, which checks the dependency tree npm users get (cheerio's own undici 7, no override), that the stdio server starts and lists all 14 tools, and that the unread-error-body crash stays fixed there. Until now only the Node 22 + undici 8 development setup was tested.

### Fixed
- **DOIs missing from PubMed search results.** `search_pubmed`, `find_related` and `trending_papers` read the DOI only from esummary's `elocationid`, which is empty for many older records, so those results came back with `doi: ""` (PMID 9500320, for example). The DOI is now read from `articleids`, with `elocationid` as a fallback only when it is a `doi:` value; a `pii:` value there was previously returned as if it were a DOI.
- **HTML in Europe PMC snippets.** `search_europepmc`'s `abstract_snippet` carried raw markup from structured abstracts (`<h4>Background</h4>…`). Section headings are now kept as plain labels ("Background: …"), inline tags are removed and entities decoded, before the snippet is cut to 300 characters.

## [2.9.0] — 2026-11-22

### Added
- Server icon in `server.json` for the MCP Registry listing.
- **Connection counts in the logs.** The HTTP server logs one structured JSON line per MCP `initialize` (`event: "initialize"`, client name and version, `todayTotal`, `todayForClient`), so daily connections per client can be read from the host's logs (on Railway, filter with `@event:initialize`). These are sessions, not unique users. No queries, arguments or IPs are logged. `PUBCRAWL_USAGE_LOG=off` disables it.

### Fixed
- **HTTP server no longer dies when an upstream host drops a connection mid-response.** undici 7 (loaded by cheerio, and used by Node's `fetch` once loaded) throws an uncatchable `assert(!this.paused)` from a socket event in that case, which ended the process and took the hosted endpoint offline on 2026-11-21. The HTTP entry point now logs that one assertion (`event: "undici_parser_assertion_suppressed"`) and keeps serving; any other uncaught exception still exits with code 1.
- **Root cause of that outage fixed.** It was reproduced: an upstream error response (`Connection: close`, body of roughly 65-130 KB) whose body is never read makes undici 6 and 7 throw `assert(!this.paused)` when the peer closes. Two changes:
  - Every outbound fetch helper (NCBI, Europe PMC, eMC, ClinicalTrials.gov, openFDA) now discards the body of an error response before throwing (`src/lib/discard-body.ts`). This protects all installs, including `npx` on Node 20.
  - The hosted build overrides cheerio's `undici` to 8.x, which handles the case in the library, so fetch calls made by `@pharmatools/drug-data` are covered too. undici 8 needs Node 22.19+, so the Dockerfile and CI move to Node 22 and Railway now builds from the Dockerfile. npm overrides do not reach people who install the package, so `engines` stays at Node 20+.
  - `@pharmatools/drug-data` raised to `^0.3.1`, which discards unread error bodies in its own fetch calls, so installs on Node 20 are covered there too.
  - `tests/unread-body.test.ts` replays the failing response against a local server and fails if either protection regresses.
- `.nvmrc` pins Node 22 for development (`nvm use`), since the `undici` 8 override fails at import on Node 20.
- `railway.toml`: restart policy is now `always`. With `on_failure` and three retries, the service was not restarted once the retries were used up.

## [2.8.0] — 2026-11-03

### Added
- **Google Cloud Agent Registry tool spec.** `deploy/agent-registry/toolspec.json`, generated from the server by `npm run toolspec` (`--check` fails if stale), for registering a Cloud Run deployment's endpoint and tools in Agent Registry. A test fails if the committed file drifts from the code or exceeds the registry's 10 KB limit. The registry requires an input schema for each tool, so schemas are kept with parameter descriptions removed to fit.
- README: a Cloud Run and Agent Registry walkthrough (deploy behind Cloud Run IAM, register the endpoint and tools, connect a client with an identity token or `gcloud run services proxy`).
- **Run in your own environment.** A `Dockerfile` builds a non-root image that serves MCP over Streamable HTTP on `$PORT` (8080), with a container health check and clean shutdown on `SIGTERM`. The README has a new section covering deployment, environment variables, the complete outbound host list for firewall allowlists, and what data leaves the environment.
- `PUBCRAWL_ALLOWED_ORIGINS`: comma-separated browser origins allowed to call the HTTP server. When set, requests from other origins get 403, as the MCP spec recommends against DNS rebinding. Unset keeps the previous behaviour (any origin).
- `HOST` environment variable for the bind interface (default `0.0.0.0`).
- CI `container` job: builds the image and checks health, non-root user, the MCP handshake, all 14 tools listed, and a clean stop.
- HTTP integration tests (`tests/http.test.ts`) against a real server on a local port: health, 404, 405, CORS, origin allowlist, MCP handshake, tool list and concurrent clients. No external network.

### Changed
- Tools are registered in one place (`src/server.ts`), used by both the stdio and HTTP entry points, so the two transports can no longer drift apart.
- The HTTP transport now returns 405 for `GET`/`DELETE` on `/mcp` (stateless mode has no stream or session to resume), returns a JSON-RPC 500 if a request fails before a response starts, and releases each request's server and transport when the response closes.
- `/health` now includes the server version.

### Fixed
- Both transports reported version `2.5.0` to clients. The version is now read from `package.json`.

## [2.7.1] — 2026-10-16

### Fixed
- `max_chars` and `offset` on `get_smpc`, `get_uspi` and `compare_labels` now accept numbers sent as strings (e.g. `"12000"`), which some MCP clients do. Previously these calls failed validation. The advertised schema is unchanged (`integer`, with the same limits).

## [2.7.0] — 2026-10-16

### Added
- **Full label sections, paged.** `get_smpc` and `get_uspi` now return complete verbatim sections instead of the first 1,400 characters. Long sections come a page at a time (default 6,000 characters): a cut page has `truncated: true`, `total_chars` and `next_offset`; call again with that one section and `offset: next_offset` to read on. New optional parameters `max_chars` (500–50,000) and `offset`. Example: the Lynparza SmPC section 4.2 is 12,837 characters; previously 11% of it was visible and the doses were not, and now the first page includes them.
- `compare_labels` pages each side at 4,000 characters by default (new optional `max_chars`), and a truncated side's note now says exactly which `get_smpc` / `get_uspi` call reads the rest.
- Tool descriptions for `get_smpc` and `get_uspi` now tell callers to check `drug_name`, because the best source match can be a different product or formulation (e.g. a combination tablet or a paediatric form).

### Changed
- Requires `@pharmatools/drug-data` `^0.3.0`, which adds a `maxChars` option (pass `Infinity` for full sections). PubCrawl fetches full sections and pages them itself; the engine's 1,400-character default is unchanged for Pharmonym.
- Full labels are cached once and paged per request, so reading further pages does not refetch from eMC or openFDA.

## [2.6.4] — 2026-10-06

### Security
- **OpenClaw plugin** (`openclaw-plugin/`): `fast-xml-parser` `^4.3.0` → `^5.11.2`, matching the main package. Its parsing setup is identical; on live PubMed and PMC XML the returned abstracts, authors, MeSH terms, sections and captions are byte-identical, and v5 now reads alphanumeric reference page numbers (e.g. `e01736`) that v4 dropped to `null`.
- Main package: `@modelcontextprotocol/sdk` minimum `^1.26.0` → `^1.32.1`, and dev `eslint` minimum `^9.0.0` → `^9.39.5`. `npm audit`: 0 vulnerabilities.

## [2.6.3] — 2026-10-06

### Security
- **Minimum dependency versions raised** so the declared ranges no longer admit known-vulnerable releases: `@modelcontextprotocol/sdk` `^1.0.0` → `^1.26.0` (DNS-rebinding advisory affects < 1.24.0) and `fast-xml-parser` `^4.3.0` → `^5.11.2`. The parser major clears the last open advisory (XMLBuilder comment/CDATA injection, which PubCrawl never used); `XMLParser` output was checked identical on live PubMed abstracts, full text, citations, related articles and date-sorted searches.
- Lockfile refresh via `npm audit fix` (includes a `proxy-addr` fix). `npm audit` now reports **0 vulnerabilities**.

### Changed
- Test tooling: `vitest` and `@vitest/coverage-v8` 2.x → 4.x, clearing the dev-only `vitest`/`vite`/`esbuild` advisories. Still supports Node 20 (CI unchanged).

## [2.6.2] — 2026-09-28

### Security
- Dependency refresh via `npm audit fix` (lockfile only, no range changes): clears all production-dependency advisories, including the critical and high `fast-xml-parser` DOCTYPE entity-expansion issues (4.5.3 → 4.5.7) and high-severity advisories in transitive dependencies of the MCP SDK and cheerio (`hono`, `@hono/node-server`, `undici`, `path-to-regexp`, `express-rate-limit`, `ip-address`, `fast-uri`, `qs`, `ajv`, `body-parser`). The one remaining `fast-xml-parser` advisory affects `XMLBuilder`, which PubCrawl does not use. The remaining advisories are in dev-only test tooling (`vitest` 2.x / `vite` / `esbuild`) and need a major `vitest` upgrade.

### Changed
- `server.json` version synced with the npm package so the MCP Registry lists the current release.

## [2.6.1] — 2026-09-26

### Fixed
- `zod` is now a declared dependency. Every tool imports it, but it was previously only installed as the MCP SDK's peer dependency, so strict installers (e.g. pnpm) failed to build PubCrawl.

## [2.6.0] — 2026-09-14

### Added
- **Fidelity benchmark** (`benchmark/`) — deterministic, judge-free checks for the two tool families the OpenGATE literature gate doesn't cover. `compare_labels` is measured against a gold set of hand-verified US/UK anchors (phrases that must appear on one side and must not on the other, so a real divergence is surfaced rather than smoothed over), a section-coverage metric, and a verbatim check that refetches the raw openFDA record and eMC page independently and confirms every returned sentence is a substring of the source. `get_trial` is checked against registry anchors (title, phase, sponsor, conditions, interventions, primary outcome, linked PMIDs). Cases are `draft` until a person verifies them live; only `verified` cases can fail the gate. `npm run bench`.
- The benchmark's first runs also documented three limits in the shared `@pharmatools/drug-data` engine, now on the roadmap: every section is cut at 1,400 characters (13 of 40 sections returned in run 3); openFDA best-match takes the five most recently updated labels, so common generics (ibuprofen, omeprazole) land on OTC labels with no contraindications section, and others on generic manufacturers' labels that may carve out indications; and the eMC side fails intermittently under sequential load with no way to tell throttling from absence. The runner now paces requests and retries an unavailable side once, reporting recovered sides as transient.
- **`labelling-trials-gate`** job in the OpenGATE workflow — runs the benchmark in `--ci` mode on release and weekly, uploading results as an artifact.
- Unit tests for the labelling side (`tests/label-mapping.test.ts`, `tests/compare-labels.test.ts`, `tests/search-indication.test.ts`) — 26 new cases; the suite is now 88 tests.

- **`compare_labels` per-side names.** Optional `us_drug` / `uk_drug` override the lookup name on one side, for products whose brand differs by market (Farxiga/Forxiga, Prilosec/Losec) or where a generic resolves badly on one side; the result records `lookup_names` when used. Surfaced by the benchmark: a single string could not pin the reference product in both markets.

### Changed
- **`compare_labels` never leaves a missing side unexplained.** The result now carries `us_label` / `uk_label` (`status: ok | unavailable`, product name as the source lists it, sections returned, and a note saying what `unavailable` can and cannot mean), and each comparison whose `us_section` / `uk_section` is null gets a `us_note` / `uk_note` distinguishing "label retrieved but has no such section" from "label unavailable". Previously all three of "not licensed in this market", "source unreachable" and "section absent" looked like the same bare `null`.
- **Truncated sections are flagged.** The shared engine caps every label section at 1,400 characters and appends "…" (surfaced by the new benchmark: Keytruda's TMB-H indication, tamoxifen's DCIS and atorvastatin's UK 4.4 myopathy text all sit past the cut). `compare_labels`, `get_uspi` and `get_smpc` now set `truncated: true` on such sections, and `compare_labels` adds a note that absence of a phrase from a cut section proves nothing, with the source URL to read the rest. Raising or exposing the cap is a `@pharmatools/drug-data` change (roadmap).
- When neither label can be retrieved the error now says so plainly and points to `resolve_drug_name`, instead of the misleading "No labelling found" that also fired on network failures.
- Label fetchers are injectable into `buildCompareResult`, so the pairing logic is tested offline with fixture labels.
- `mergeIndicationResults` extracted from `search_by_indication` as a pure, tested function, with the UK-approval rule (at least one eMC product for the generic name) stated explicitly rather than implied by the batching code.

### Fixed
- **Topic filter over-matched.** Asking `compare_labels` for `["indications"]` also returned Contraindications, because topic matching was a bare substring test. Matching is now whole-topic, prefix, single-word or word-bounded phrase — `indications` selects Indications only; `contraindications`, `interactions`, `special warnings and precautions for use` all resolve to exactly one topic. Caught by the new tests.

### Removed
- `src/lib/dailymed.ts` — dead since 2.2.0, when labelling moved to the shared `@pharmatools/drug-data` engine.

## [2.5.1] — 2026-08-25

### Added
- Demo animation in the README showing a live `compare_labels` call for semaglutide.

## [2.5.1] — 2026-08-25

### Changed
- README now leads with `compare_labels`, the one tool no other MCP server offers, using a worked semaglutide example: the cardiovascular indication is on-label in the US and unlicensed in the UK.
- Architecture diagram replaced with hand-crafted light/dark SVGs served via `<picture>`, regenerable from `docs/gen_diagram.py`.

### Added
- `CITATION.cff` — PubCrawl is now citable in published work, with a Zenodo DOI minted on release.

## [2.5.0] — 2026-07-30

### Changed
- `search_europepmc` now returns `authors` as a `string[]` (was a single joined string), matching `search_pubmed`'s shape so downstream consumers can treat author lists uniformly. Surfaced by wiring the tool into OpenGATE's retrieval fidelity checks.

### Added
- OpenGATE retrieval-fidelity gate (`.github/workflows/opengate.yml`) — runs on release, checking that records come back matching hand-verified anchors across PubMed and Europe PMC, so a parser change can't silently corrupt the evidence downstream tools ground on.

## [2.4.0] — 2026-07-30

### Added
- **`search_europepmc`** — search Europe PMC alongside PubMed. Covers preprints (bioRxiv, medRxiv) and patents, and returns an abstract snippet, citation count, open-access status, and a preprint flag per result. Supports `preprintsOnly`, `openAccessOnly`, and `relevance`/`date`/`cited` sorting.
- **Test suite** — Vitest unit tests (fixture-based, no network) covering the XML/JATS/SPL parsers, LRU cache, summary formatter, citation formatters, Europe PMC mapper, and ClinicalTrials.gov mapper.
- **ESLint** — flat-config `typescript-eslint` setup.
- CI now runs **lint → test → build** on every push and pull request (previously build only).
- Project docs: README overhaul with banner and architecture diagram, `CONTRIBUTING.md`, `ROADMAP.md`, this changelog, `SECURITY.md`, and GitHub issue/PR templates.

### Fixed
- `search_pubmed`, `find_related`, and `trending_papers` populated an `abstract_snippet` field from `sorttitle` — a normalised copy of the **title**, not an abstract (NCBI's esummary returns no abstract text). The misleading field has been removed; use `get_abstract` for real abstract text. The shared formatting logic is now a single tested helper.

## [2.3.0] — 2026-06-15

### Added
- **`resolve_drug_name`** — convert between brand and generic drug names (with drug class and common indications) deterministically via RxNorm/openFDA.

## 2.2.0 — 2026-06-15

### Added
- **Streamable HTTP transport** (`src/http.ts`) for hosted and browser-based MCP clients, with a `/health` endpoint and CORS headers.
- CI build/type-check workflow, README badges, and a sponsor (`FUNDING`) button.

### Changed
- Drug labelling tools now run on the shared `@pharmatools/drug-data` engine.

## [2.1.1] — 2026-02-16

### Changed
- Documentation updates for the ClinicalTrials.gov tools.

## [2.1.0] — 2026-02-16

### Added
- **ClinicalTrials.gov integration** — `search_trials` and `get_trial` (eligibility, design, arms, outcomes, associated PMIDs).
- Published to npm (`@pharmatools/pubcrawl`) and the MCP Registry.

## 2.0.0 — 2026-02-16

### Added
- **US & UK drug labelling** — `get_uspi` (openFDA/DailyMed), `get_smpc` (UK eMC), `compare_labels` (side-by-side US vs UK), and `search_by_indication`.

## [1.0.0] — 2026-02-15

### Added
- Initial release: PubMed literature tools — `search_pubmed`, `get_abstract`, `get_full_text`, `find_related`, `format_citation`, and `trending_papers`.

[Unreleased]: https://github.com/nickjlamb/pubcrawl/compare/v2.11.1...HEAD
[2.11.1]: https://github.com/nickjlamb/pubcrawl/compare/v2.11.0...v2.11.1
[2.11.0]: https://github.com/nickjlamb/pubcrawl/compare/v2.10.5...v2.11.0
[2.10.5]: https://github.com/nickjlamb/pubcrawl/compare/v2.10.4...v2.10.5
[2.10.4]: https://github.com/nickjlamb/pubcrawl/compare/v2.10.3...v2.10.4
[2.10.3]: https://github.com/nickjlamb/pubcrawl/compare/v2.10.2...v2.10.3
[2.10.2]: https://github.com/nickjlamb/pubcrawl/compare/v2.10.1...v2.10.2
[2.10.1]: https://github.com/nickjlamb/pubcrawl/compare/v2.10.0...v2.10.1
[2.10.0]: https://github.com/nickjlamb/pubcrawl/compare/v2.9.0...v2.10.0
[2.9.0]: https://github.com/nickjlamb/pubcrawl/compare/v2.8.0...v2.9.0
[2.8.0]: https://github.com/nickjlamb/pubcrawl/releases/tag/v2.8.0
[2.6.4]: https://github.com/nickjlamb/pubcrawl/compare/v2.6.3...v2.6.4
[2.6.3]: https://github.com/nickjlamb/pubcrawl/compare/v2.6.2...v2.6.3
[2.6.2]: https://github.com/nickjlamb/pubcrawl/compare/v2.6.1...v2.6.2
[2.6.1]: https://github.com/nickjlamb/pubcrawl/compare/v2.6.0...v2.6.1
[2.6.0]: https://github.com/nickjlamb/pubcrawl/compare/v2.5.1...v2.6.0
[2.5.1]: https://github.com/nickjlamb/pubcrawl/compare/v2.5.0...v2.5.1
[2.5.0]: https://github.com/nickjlamb/pubcrawl/compare/v2.4.0...v2.5.0
[2.4.0]: https://github.com/nickjlamb/pubcrawl/compare/v2.3.0...v2.4.0
[2.3.0]: https://github.com/nickjlamb/pubcrawl/compare/v2.1.1...v2.3.0
[2.1.1]: https://github.com/nickjlamb/pubcrawl/compare/v2.1.0...v2.1.1
[2.1.0]: https://github.com/nickjlamb/pubcrawl/compare/v1.0.0...v2.1.0
[1.0.0]: https://github.com/nickjlamb/pubcrawl/releases/tag/v1.0.0
