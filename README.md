<div align="center">

<img src="./assets/banner.svg" alt="PubCrawl — PubMed, drug labels, and clinical trials for AI assistants" width="100%" />

<h1></h1>

**An [MCP server](https://modelcontextprotocol.io) that gives AI assistants access to PubMed, Europe PMC, FDA & UK drug labelling, and ClinicalTrials.gov.**

_A peer-reviewed pub crawl through the literature — the label — and the trial._

[![ci](https://github.com/nickjlamb/pubcrawl/actions/workflows/build.yml/badge.svg)](https://github.com/nickjlamb/pubcrawl/actions/workflows/build.yml)
[![npm](https://img.shields.io/npm/v/@pharmatools/pubcrawl?color=cb3837&logo=npm)](https://www.npmjs.com/package/@pharmatools/pubcrawl)
[![downloads](https://img.shields.io/npm/dm/@pharmatools/pubcrawl?color=cb3837)](https://www.npmjs.com/package/@pharmatools/pubcrawl)
[![node](https://img.shields.io/node/v/@pharmatools/pubcrawl?color=339933&logo=node.js&logoColor=white)](https://nodejs.org)
[![MCP Registry](https://img.shields.io/badge/MCP_Registry-listed-6E56CF)](https://registry.modelcontextprotocol.io/?q=pubcrawl)
[![Glama MCP server](https://glama.ai/mcp/servers/nickjlamb/pubcrawl/badges/score.svg)](https://glama.ai/mcp/servers/nickjlamb/pubcrawl)
[![Listed on mcpservers.org](https://mcpservers.org/badge.svg)](https://mcpservers.org/servers/nickjlamb/pubcrawl)
[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.22101559.svg)](https://doi.org/10.5281/zenodo.22101559)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)

[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-nickjlamb-pubcrawl-b322dbaa/badge.svg)](https://www.tensorblock.co/mcp/servers/github-nickjlamb-pubcrawl-b322dbaa)

[Quick start](#-quick-start-60-seconds) · [Tools](#-tools) · [Skills](#-skills) · [Examples](#-examples) · [Architecture](#-architecture) · [Self-hosting](#-run-in-your-own-environment) · [Roadmap](ROADMAP.md) · [Contributing](CONTRIBUTING.md)

</div>

---

## ✨ What is PubCrawl?

PubCrawl connects your AI assistant (Claude Desktop, Cursor, or any MCP-compatible client) directly to the primary sources clinicians and researchers actually use — so you can ask a question in plain English and get an answer grounded in **PubMed**, **Europe PMC**, **FDA/UK drug labelling**, and **ClinicalTrials.gov**, with real PMIDs, NCT IDs, and DOIs you can verify.

Every tool is a thin, deterministic wrapper over an official API. Nothing is invented; every result cites its source.

### The thing no other MCP server does

Ask **"compare US and UK labelling for semaglutide"** and PubCrawl pulls both live labels and maps equivalent sections — US *Indications and Usage* ↔ UK *4.1 Therapeutic indications*, and so on — so the differences are visible instead of assumed:

![Asking an MCP client to compare US and UK labelling for semaglutide: PubCrawl calls compare_labels, fetches the US Prescribing Information from openFDA/DailyMed and the UK SmPC from the eMC, and returns the two indication lists side by side — three US indications including cardiovascular and renal risk reduction, against one UK indication, with the cardiovascular and renal outcomes appearing only as cross-references to sections 4.4, 4.5 and 5.1.](docs/demo-compare-labels.gif)

| | US Prescribing Information | UK SmPC |
|---|---|---|
| **Indications** | glycaemic control · **reduce risk of MACE** in T2D with established CVD · **reduce risk of sustained eGFR decline, ESKD and CV death** in T2D with CKD | glycaemic control only — CV and renal outcomes appear as cross-references to §4.4/4.5/5.1, *not* as indications |
| **Contraindications** | personal or family history of MTC or MEN 2 · hypersensitivity | hypersensitivity only |

A cardiovascular claim that is on-label in the US promotes an unlicensed indication in the UK. If you write, review, or check medical copy for both markets, that gap is the whole job — and `compare_labels` is the only MCP tool that surfaces it.

### Everything else

- 🔬 **15 tools** across literature, drug labelling, and clinical trials
- 🧭 **2 skills** served over MCP: check a claim against a paper's full text, and verify a reference list ([details](#-skills))
- 🧾 **Verifiable by design** — results link back to DailyMed, the eMC, PubMed, and ClinicalTrials.gov
- 🚩 **Retraction flags** — every literature result says whether the article has been retracted, and lists retraction, expression-of-concern and erratum notices
- 📰 **Preprints** via Europe PMC — surface work ahead of formal publication
- 🆓 **No API keys required** (an optional free NCBI key raises PubMed rate limits)
- 🧪 Fully **typed, tested, and CI-checked** — literature retrieval gated by [OpenGATE](https://github.com/nickjlamb/opengate), and labelling & trials by the in-repo [fidelity benchmark](benchmark/README.md), on every release

Built by [PharmaTools.AI](https://pharmatools.ai).

---

## 🚀 Quick start (60 seconds)

**1. Add PubCrawl to your client config** — no install step needed, `npx` fetches it on first run.

For **Claude Desktop**, edit `claude_desktop_config.json`:

- **macOS:** `~/Library/Application Support/Claude/claude_desktop_config.json`
- **Windows:** `%APPDATA%\Claude\claude_desktop_config.json`

```json
{
  "mcpServers": {
    "pubcrawl": {
      "command": "npx",
      "args": ["-y", "@pharmatools/pubcrawl"]
    }
  }
}
```

**2. Restart your client.** PubCrawl appears under **+ → Connectors**.

**3. Ask away:**

> _"Compare the US and UK labelling for atorvastatin, and find recent Phase 3 trials for it."_

That's it. → [More examples](#-examples) · [API key & other options](#-configuration)

If PubCrawl saves you a lookup, a ⭐ on this repo helps other people find it.

---

## 🧰 Tools

### 📚 Literature

| Tool | What it does |
|------|-------------|
| `search_pubmed` | Search PubMed with filters for date range, article type, and sort order. Returns PMIDs, titles, authors, journals, and DOIs. |
| `search_europepmc` | Search Europe PMC — a broader corpus than PubMed that also indexes preprints (bioRxiv, medRxiv) and patents. Each result includes an abstract snippet, citation count, open-access status, and a preprint flag. Filter to preprints or open-access only. |
| `get_abstract` | Get the full structured abstract for an article — broken into labeled sections (background, methods, results, conclusions) with keywords and MeSH terms. |
| `get_full_text` | Retrieve the full text of open-access articles from PubMed Central, with parsed sections, figure/table captions, and reference counts. |
| `check_references` | Check the reference list of an open-access paper: looks up each reference's PMID and DOI and reports which resolve to a matching record, which carry a wrong identifier, and which match nothing. Also flags cited articles that PubMed marks as retracted. |
| `find_related` | Find similar articles using PubMed's neighbor algorithm, ranked by relevance score. |
| `format_citation` | Generate a formatted citation in APA, Vancouver, Harvard, or BibTeX style. |
| `trending_papers` | Find recent papers on a topic, with optional filtering to high-impact journals (Nature, Science, Cell, NEJM, Lancet, JAMA, etc.). |

**Retraction and correction status.** Every article result from these tools carries `retracted` (true or false). When PubMed or Europe PMC records a retraction, a partial retraction or an expression of concern, the result also has a plain-language `warning` naming the notice, and `notices` lists each notice (including errata) with its PMID and reference. A record that is itself a retraction notice is labelled as one. The status is read from the source's own record, so it is as current as PubMed and Europe PMC are; a retraction they have not yet indexed will not appear, and withdrawn preprints are not detected. `get_full_text` reports `retracted: null` when it cannot check (no PMID for the PMC record, or the lookup failed).

**Reference checks.** `check_references` reads the reference list of a paper in PubMed Central and looks up every PMID (one PubMed request for the whole list) and DOI (Crossref). Each reference comes back as `resolved` (an identifier points to a record whose title matches), `wrong_identifier` (the identifier is wrong, but a work with that title exists), `not_found` (the identifier is wrong and no work with that title was found) or `not_checked`. By default only the flagged references are listed, with counts for the rest; `include: "all"` lists every one. Three limits to keep in mind: `not_found` is a prompt to check by hand and not proof of fabrication, because books, reports, non-English journals and typing errors fail for ordinary reasons; a reference with no PMID or DOI is `not_checked` and never counted as clean, and so is a citation with no title whose identifier could not be confirmed (some journal styles cite without one); and the paper has to be in PMC, as for `get_full_text`. In a pre-registered benchmark on 70 held-out PMC papers (3,514 references), the tool could check 91% of references and flagged 2 per 1,000; in 5 of the 7 flags the printed identifier really was wrong or unregistered, and in 2 the tool was wrong. It returned the expected status for 197 of 200 deliberately corrupted references. None of the flagged references turned out not to exist, and the test on real fabricated references has not been run: see the [benchmark results](benchmark/REFERENCES-RESULTS.md) for what was measured and its limits.

### 💊 Drug labelling

| Tool | What it does |
|------|-------------|
| `resolve_drug_name` | Convert a brand drug name to its generic (or a generic to its US brand names), with drug class and common indications. Deterministic, via RxNorm/openFDA — no AI. |
| `get_uspi` | Pull US Prescribing Information sections via openFDA (cited to DailyMed) — indications, dosing, warnings, contraindications, and more. |
| `get_smpc` | Retrieve UK Summary of Product Characteristics from the eMC — the UK equivalent of US prescribing information, with numbered SmPC sections. |
| `compare_labels` | Side-by-side comparison of US (USPI) and UK (SmPC) labelling for the same drug, pairing equivalent sections (US Indications ↔ UK 4.1). A missing side is always explained, cut sections are flagged `truncated`, and `us_drug` / `uk_drug` pin a different name per market (Farxiga / Forxiga). |
| `search_by_indication` | Find drugs approved for a medical condition. Searches FDA labelling via openFDA, then cross-references UK availability on the eMC. |

### 🧫 Clinical trials

| Tool | What it does |
|------|-------------|
| `search_trials` | Search ClinicalTrials.gov for clinical trials. Filter by condition, intervention, recruitment status, and phase. Returns NCT IDs, sponsors, enrollment, and links. |
| `get_trial` | Get full details for a clinical trial by NCT ID — eligibility criteria, study design, arms, primary/secondary outcomes, locations, and associated PubMed IDs. |

### 🧭 Skills

PubCrawl also serves skills over MCP (the `io.modelcontextprotocol/skills` extension): written workflows that tell the model how to use the tools for a whole task. Clients that support the extension load them from the server, so they update with each release and there is nothing separate to install. They are in [`skills/`](skills/).

| Skill | What it does |
|-------|-------------|
| `check-claim-against-full-text` | Check whether a cited paper supports a claim against its PMC full text, as medical communications practice requires, with the abstract only as a labelled fallback and a check that PMC holds the published version. |
| `verify-reference-list` | Run `check_references` and report its verdicts at the strength the tool gives them: retractions first, corrections for wrong identifiers, and `not_found` as a prompt to check by hand, never as fabrication. |

---

## 💬 Examples

Once connected, just ask naturally:

**Literature**
- "Search PubMed for recent clinical trials on semaglutide."
- "Search Europe PMC for preprints on GLP-1 receptor agonists, most cited first."
- "Get the abstract for PMID 38127654, then find related papers and cite them all in Vancouver style."
- "What are the trending papers on CRISPR gene therapy this month, high-impact journals only?"
- "Pull the full text of that PMC article and summarise the methods section."

**Drug labelling**
- "Get the FDA prescribing information for metformin — just the indications and warnings."
- "Pull the UK SmPC for atorvastatin."
- "Compare US and UK labelling for lisinopril and highlight the differences."
- "What's the generic name and drug class for Ozempic?"
- "What drugs are approved for type 2 diabetes in both the US and UK?"

**Clinical trials**
- "Find recruiting Phase 3 trials for pembrolizumab in breast cancer."
- "Get the eligibility criteria and primary outcomes for NCT03086486."

**Cross-source (where PubCrawl shines)**
- "For semaglutide: summarise the US label's cardiovascular indication, then find the pivotal trial and its NEJM publication."

---

## 🏗 Architecture

Three layers — **tools** register the MCP interface, **lib clients** talk to each external API, and shared **cache** + **parsers** keep it fast and consistent.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/architecture-dark.svg">
  <img src="docs/architecture-light.svg" alt="PubCrawl architecture: an MCP client connects over stdio or streamable HTTP to the PubCrawl server, whose 15 tools are grouped into literature, drug labelling and clinical trials. Each family calls the official APIs directly — NCBI E-utilities, Europe PMC, openFDA and DailyMed, the UK eMC, and ClinicalTrials.gov — behind a shared LRU cache, XML/JATS/SPL parsers and rate limits. Every result returns with its own identifier: PMID, NCT or DOI. No model sits in this path; nothing is invented." width="100%">
</picture>

Each tool file exports a `register*Tool(server)` function with a zod schema and an async handler. All network calls are rate-limited, cached, and time-bounded. See [`CLAUDE.md`](CLAUDE.md) for a full architecture walkthrough and [`CONTRIBUTING.md`](CONTRIBUTING.md) to add a tool.

---

## 🔧 Configuration

### Install options

```bash
# Zero-install (recommended): npx fetches it on demand — see Quick start above.

# Or install globally:
npm install -g @pharmatools/pubcrawl

# Config for a global install:
#   { "mcpServers": { "pubcrawl": { "command": "pubcrawl" } } }
```

### NCBI API key (optional)

Without a key, PubMed requests are limited to 3/second. A free key raises this to 10/second.

1. Create a free NCBI account at <https://www.ncbi.nlm.nih.gov/account/>
2. Account Settings → API Key Management → create a key
3. Add it to your config:

```json
{
  "mcpServers": {
    "pubcrawl": {
      "command": "npx",
      "args": ["-y", "@pharmatools/pubcrawl"],
      "env": { "NCBI_API_KEY": "your_key_here" }
    }
  }
}
```

### HTTP transport

PubCrawl also ships a stateless Streamable HTTP transport for hosted and browser-based clients. Both transports serve 2025-era clients and 2026-07-28 clients.

```bash
npm run start:http   # serves POST /mcp and GET /health on PORT (default 3000)
```

---

## 🏢 Run in your own environment

For teams who need PubCrawl inside their own cloud project rather than on a laptop, it runs as a container serving MCP over Streamable HTTP. Each request is handled by a fresh server instance with no sessions, so it scales horizontally behind any load balancer.

```bash
docker build -t pubcrawl .
docker run --rm -p 8080:8080 pubcrawl
curl http://localhost:8080/health   # {"status":"ok","server":"pubcrawl","version":"…"}
```

Point any MCP client, or an agent registry such as Google Cloud Agent Registry, Microsoft Foundry or Amazon Bedrock AgentCore, at `https://<your-host>/mcp`. Authentication is left to the platform in front of the container (Cloud Run IAM, API Gateway, an identity-aware proxy), so PubCrawl itself holds no credentials for your users.

The image runs as a non-root user, has a container health check, and shuts down cleanly on `SIGTERM`. CI builds it on every push and checks the health endpoint, the MCP handshake, the full tool list and a clean stop.

### Google Cloud Run and Agent Registry

These steps were run end to end in November 2026. Replace `PROJECT_ID` and `REGION`; the project needs billing and the `run`, `cloudbuild`, `artifactregistry` and `agentregistry` APIs enabled.

**1. Deploy behind Cloud Run IAM.** From a clone of this repo (the `--functional-type` flag needs a current `gcloud` with the beta component):

```bash
gcloud beta run deploy pubcrawl --source . --project=PROJECT_ID --region=REGION \
  --no-allow-unauthenticated --functional-type=mcp-server --max-instances=2
```

Unauthenticated requests to any path now get `403` from Google before reaching PubCrawl. With an identity token, `/health` answers as usual:

```bash
URL=$(gcloud run services describe pubcrawl --project=PROJECT_ID --region=REGION --format='value(status.url)')
curl -H "Authorization: Bearer $(gcloud auth print-identity-token)" $URL/health
```

**2. Register the endpoint and its tools.** `--functional-type=mcp-server` adds an entry to Agent Registry that links to the Cloud Run service, but it carries no endpoint URL and no tools, because the registry can't read tools from a server that requires authentication. Register the endpoint manually with the tool spec in [`deploy/agent-registry/toolspec.json`](deploy/agent-registry/toolspec.json):

```bash
gcloud agent-registry services create pubcrawl-mcp --project=PROJECT_ID --location=REGION \
  --display-name="PubCrawl" \
  --mcp-server-spec-type=tool-spec \
  --mcp-server-spec-content=deploy/agent-registry/toolspec.json \
  --interfaces=url=$URL/mcp,protocolBinding=jsonrpc
```

After a minute or so, `gcloud agent-registry mcp-servers list --project=PROJECT_ID --location=REGION` shows `PubCrawl` with its `/mcp` URL and all 15 tools.

The tool spec is generated from the server itself (`npm run build && npm run toolspec`), and a test fails if the committed file falls out of step with the code. The registry requires an input schema for every tool and caps the spec at 10 KB, so the schemas keep their types, required fields, enums, defaults and ranges but drop parameter descriptions. Clients that connect still get the complete schemas from the server.

**3. Connect a client.** Any client that can send a header can call the service with a Google identity token. With Claude Code:

```bash
claude mcp add --transport http pubcrawl-gcp $URL/mcp \
  --header "Authorization: Bearer $(gcloud auth print-identity-token)"
```

The token expires after an hour and is stored in the client's config, so this suits a quick test; remove it afterwards with `claude mcp remove pubcrawl-gcp`. For everyday use, `gcloud run services proxy pubcrawl --project=PROJECT_ID --region=REGION --port=3000` keeps refreshing your credentials, and the client connects to `http://localhost:3000/mcp` with no header. The proxy needs the `cloud-run-proxy` gcloud component. In our test it reported the binary as missing straight after installing it; the header route above works without it.

Agents running in Google Cloud should call the service as their own service account, granted `roles/run.invoker` on it, rather than with a user's token.

### Environment variables

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `8080` in the image, `3000` otherwise | Port to listen on. Cloud Run and most platforms set this. |
| `HOST` | `0.0.0.0` | Interface to bind. |
| `NCBI_API_KEY` | none | Raises PubMed's limit from 3 to 10 requests per second. |
| `PUBCRAWL_ALLOWED_ORIGINS` | `*` | Comma-separated browser origins allowed to call the server. When set, requests from any other origin are refused with 403. Requests with no `Origin` header, such as server-side agents, are unaffected. |
| `PUBCRAWL_USAGE_LOG` | on | Set to `off` to stop the one-line JSON usage logs: one per MCP connection (client name, version, protocol revision and daily count) and one per tool call (tool name, success, duration and daily counts). |

### Network egress

PubCrawl needs outbound HTTPS to these hosts only, which is the complete list for a firewall allowlist:

| Host | Used for |
|---|---|
| `eutils.ncbi.nlm.nih.gov` | PubMed and PubMed Central (search, abstracts, full text, related articles, citations) |
| `www.ebi.ac.uk` | Europe PMC |
| `api.crossref.org` | DOI records and title search, for `check_references` only |
| `doi.org` | Whether a DOI is registered, for `check_references` only |
| `clinicaltrials.gov` | ClinicalTrials.gov API v2 |
| `api.fda.gov` | US prescribing information (openFDA) |
| `rxnav.nlm.nih.gov` | US/UK drug-name resolution (RxNorm) |
| `www.medicines.org.uk` | UK Summaries of Product Characteristics (eMC) |

### Data handling

- **What leaves your environment:** the search terms, identifiers and drug names in each tool call are sent to the public source that answers it, from the table above. Nothing goes anywhere else, and PharmaTools.AI receives nothing.
- **What is kept:** upstream responses are held in an in-memory cache (500 entries, up to 24 hours) to stay within the sources' rate limits. Nothing is written to disk, and the cache is gone when the instance stops.
- **What is logged:** one line at startup and one at shutdown, plus one JSON line per new MCP connection with the client's self-reported name and version (e.g. `claude-ai`, `cursor`), which protocol revision it opened with (`2025` or `2026-07-28`), and a running count for the UTC day and the number of distinct visitors so far that day, and one JSON line per tool call with the tool's name, whether it succeeded, found nothing or failed, how long it took and running counts for the UTC day. Queries, tool arguments, tool results and IP addresses are not logged or stored, and a tool call is not linked to a client or connection.
- **How distinct visitors are counted:** when a connection opens, its network address (IPv6 reduced to its /64 network) is turned into a short keyed hash that is held in memory, and only the number of different hashes is logged. The key is random, never leaves the process, and is replaced at every UTC midnight and every restart, so a hash cannot be reversed, compared between days or compared between instances. The count is a floor, not a headcount: hosted clients such as the Claude apps connect from their provider's servers, and an office or VPN shares one address. Set `PUBCRAWL_USAGE_LOG=off` to turn both kinds of line off.
- **Identification to NCBI and Crossref:** per NCBI's usage policy, E-utilities requests identify the tool as `pubcrawl` with the maintainer's contact address. Crossref requests carry the same address, as Crossref asks of well-behaved clients.
- **No model in the path:** every tool is a deterministic API call and parse. Nothing is generated.

---

## 🗺 Roadmap

Highlights of what's planned — see [`ROADMAP.md`](ROADMAP.md) for the full list.

- `get_europepmc_fulltext` — read preprints & OA articles surfaced by `search_europepmc`
- `get_adverse_events` — openFDA FAERS adverse-event lookups
- EMA / EPAR labelling to complement the US + UK `compare_labels`
- MeSH query helper for sharper PubMed searches
- MCP **resources**: abstracts, trials and labels the model can re-reference
- More **skills**: comparing US and UK labels, and looking up trial evidence

Ideas welcome — [open an issue](https://github.com/nickjlamb/pubcrawl/issues/new/choose).

---

## 🛠 Development

```bash
git clone https://github.com/nickjlamb/pubcrawl.git
cd pubcrawl
npm install

npm run dev      # TypeScript watch mode
npm run build    # compile to dist/
npm start        # run the stdio server
npm test         # Vitest unit suite
npm run lint     # ESLint
```

Unit tests live in `tests/` and cover the parsing, caching, citation, formatting and label-pairing logic with fixture payloads (no network calls). CI runs lint → test → build on every push and pull request. New to the codebase? Start with [`CONTRIBUTING.md`](CONTRIBUTING.md).

### Measuring fidelity

```bash
npm run bench            # labelling + trials fidelity benchmark against the live sources
npm run bench -- --ci    # what the release gate runs: exit 1 if a verified case fails
```

Two gates run on every release and weekly. [OpenGATE](https://github.com/nickjlamb/opengate)'s retrieval scorer checks PubMed and Europe PMC records against hand-verified anchors. The in-repo [fidelity benchmark](benchmark/README.md) does the same for drug labelling and trials: `compare_labels` is held to a gold set of US/UK anchors (a phrase must appear on one side and must *not* on the other, so real divergences are surfaced rather than smoothed over) plus a verbatim check that refetches the raw openFDA record and eMC page and confirms every returned sentence is a substring of the source. No LLM judge anywhere in either gate.

`check_references` has its own benchmark, run once on held-out papers under a [protocol registered beforehand](benchmark/REFERENCES-PROTOCOL.md): control papers from before AI writing tools, references corrupted in known ways, hand-labelled flags and a hand audit of what it passed. The [results](benchmark/REFERENCES-RESULTS.md) give every figure with its n and interval, the two errors the tool made, and what the benchmark cannot show. `npm run bench:refs:adjudicated` recomputes the adjudicated figures from the committed sheets.

---

## 📦 Releases & changelog

Versions follow [Semantic Versioning](https://semver.org). See the [**CHANGELOG**](CHANGELOG.md) for a full history and [Releases](https://github.com/nickjlamb/pubcrawl/releases) for notes and assets.

## 🤝 Contributing

Contributions are welcome and appreciated — bug reports, new data sources, new tools. Read the [contributing guide](CONTRIBUTING.md) to get started, then [open an issue](https://github.com/nickjlamb/pubcrawl/issues/new/choose) or a pull request.

## 📚 Citation

If PubCrawl supports work you publish, please cite it — see [`CITATION.cff`](CITATION.cff), or:

```bibtex
@software{lamb_pubcrawl,
  author    = {Lamb, Nick},
  title     = {PubCrawl: verifiable biomedical literature, drug labelling and clinical trials for AI assistants},
  year      = {2026},
  publisher = {Zenodo},
  doi       = {10.5281/zenodo.22101559},
  url       = {https://doi.org/10.5281/zenodo.22101559}
}
```

---

## 📄 License

[MIT](LICENSE) © [PharmaTools.AI](https://pharmatools.ai)

<div align="center">
<sub>Data from NCBI E-utilities, Europe PMC, openFDA, DailyMed, the UK eMC, and ClinicalTrials.gov. PubCrawl is not affiliated with these providers.</sub>
</div>
