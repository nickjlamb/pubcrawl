#!/usr/bin/env node
/**
 * Regression check of check_references against a finished benchmark run.
 *
 * This is not a benchmark run and produces no benchmark figure. It answers one
 * question after the code under test has changed: did any reference or injected
 * fault get a different status from the one the registered run recorded?
 *
 *   1. Injected faults: the faults stored in the baseline run are checked again
 *      exactly as stored. They are not rebuilt, because a change in the control
 *      results would change the pool they are drawn from.
 *   2. Control papers: every paper of the baseline run is fetched, parsed and
 *      checked again, and each reference's status is compared with the baseline.
 *
 * It writes benchmark/results/references-regression-<commit>.json and refuses to
 * overwrite it. See the deviations log in benchmark/REFERENCES-PROTOCOL.md.
 *
 * Usage (after `npm run build`):
 *   node benchmark/references/regression.mjs
 *   node benchmark/references/regression.mjs --baseline benchmark/results/references-held-out-run1.json
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { execSync } from "node:child_process";
import { efetch, esummary } from "../../dist/lib/ncbi.js";
import { getCrossrefWork, doiIsRegistered, searchCrossref } from "../../dist/lib/crossref.js";
import { parseJatsReferences, parseArticleXml } from "../../dist/lib/references.js";
import { checkReferences } from "../../dist/tools/check-references.js";

const here = dirname(fileURLToPath(import.meta.url));
const FAULT_BATCH = 40;
const LOOKUP_REASONS = ["lookup_failed", "lookup_limit"];

const lookups = {
  pubmedSummaries: (pmids) => esummary({ id: pmids }),
  crossrefWork: getCrossrefWork,
  doiIsRegistered,
  searchCrossref: (citation) => searchCrossref(citation),
};

function option(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i === -1 ? fallback : process.argv[i + 1];
}

function git(command) {
  try {
    return execSync(command, { cwd: here, encoding: "utf8" }).trim();
  } catch {
    return "unknown";
  }
}

/** The fields of a check that the comparison reports. */
function brief(check) {
  return {
    status: check.status,
    ...(check.not_checked_reason && { not_checked_reason: check.not_checked_reason }),
    ...(check.matched_by && { matched_by: check.matched_by }),
    ...(check.found && { found: check.found }),
  };
}

/**
 * Compare a baseline list of `{ key, check, ... }` with the checks made now.
 * Pure. A difference where either side is a failed lookup is counted apart: it
 * says an upstream did not answer, not that the code decides differently.
 */
export function compareChecks(baseline, now) {
  const changed = [];
  const lookup = [];
  let same = 0;
  for (const entry of baseline) {
    const current = now.get(entry.key);
    if (!current) {
      changed.push({ key: entry.key, baseline: brief(entry.check), now: null, citation: entry.check.citation });
      continue;
    }
    if (current.status === entry.check.status) {
      same += 1;
      continue;
    }
    const row = {
      key: entry.key,
      ...(entry.expected && { expected: entry.expected }),
      citation: entry.check.citation,
      baseline: brief(entry.check),
      now: brief(current),
    };
    const failed = [entry.check, current].some((c) => LOOKUP_REASONS.includes(c.not_checked_reason));
    (failed ? lookup : changed).push(row);
  }
  return { compared: baseline.length, same, changed, lookup_differences: lookup };
}

async function checkPaper(pmcid) {
  const parsed = parseArticleXml(await efetch({ db: "pmc", id: pmcid.replace(/^PMC/i, ""), rettype: "xml" }));
  const found = parsed["pmc-articleset"]?.article ?? parsed.article;
  const article = Array.isArray(found) ? found[0] : found;
  if (!article) throw new Error("no article in the PMC record");
  const refs = parseJatsReferences(article.back);
  return checkReferences(refs, lookups);
}

async function main() {
  const baselinePath = resolve(option("baseline", join(here, "..", "results", "references-held-out-run1.json")));
  const baseline = JSON.parse(readFileSync(baselinePath, "utf8"));
  const commit = git("git rev-parse HEAD");
  const out = join(here, "..", "results", `references-regression-${commit.slice(0, 7)}.json`);
  if (existsSync(out)) {
    console.error(`${out} already exists. A check is made once for each commit.`);
    process.exit(1);
  }
  const startedOn = new Date().toISOString();

  // 1. The stored injected faults, checked again as stored.
  const faultNow = new Map();
  for (let i = 0; i < baseline.faults.length; i += FAULT_BATCH) {
    const batch = baseline.faults.slice(i, i + FAULT_BATCH);
    const results = await checkReferences(batch.map((f) => f.ref), lookups);
    batch.forEach((fault, j) => faultNow.set(fault.id, results[j]));
    console.error(`injected faults: ${Math.min(i + FAULT_BATCH, baseline.faults.length)}/${baseline.faults.length} checked`);
  }
  const faultRows = baseline.faults.map((f) => ({ key: f.id, check: f.result, expected: f.expected }));
  const faults = compareChecks(faultRows, faultNow);
  const expectedNow = (near) =>
    baseline.faults.filter((f) => (f.type === "near") === near && faultNow.get(f.id)?.status === f.expected).length;
  const expectedThen = (near) =>
    baseline.faults.filter((f) => (f.type === "near") === near && f.result.status === f.expected).length;

  // 2. The control papers, fetched, parsed and checked again.
  const controlNow = new Map();
  const failedPapers = [];
  for (const [i, paper] of baseline.papers.entries()) {
    try {
      const checks = await checkPaper(paper.pmcid);
      checks.forEach((check) => controlNow.set(`${paper.pmcid}#${check.n}`, check));
      console.error(`${i + 1}/${baseline.papers.length} ${paper.pmcid}: ${checks.length} references`);
    } catch (error) {
      failedPapers.push({ pmcid: paper.pmcid, error: error instanceof Error ? error.message : String(error) });
      console.error(`${i + 1}/${baseline.papers.length} ${paper.pmcid}: FAILED`);
    }
  }
  const controlRows = baseline.papers.flatMap((p) => p.references.map((r) => ({ key: `${p.pmcid}#${r.check.n}`, check: r.check })));
  const control = compareChecks(controlRows, controlNow);

  const result = {
    purpose: "Regression check after a change to the code under test. Not a benchmark run: no figure here replaces a registered result.",
    registered_run: false,
    protocol: "benchmark/REFERENCES-PROTOCOL.md",
    baseline: { file: `benchmark/results/${baselinePath.split("/").pop()}`, commit: baseline.code.commit, set: baseline.set, run: baseline.run },
    started_on: startedOn,
    finished_on: new Date().toISOString(),
    code: { commit, uncommitted_changes: git("git status --porcelain -- src benchmark/references") !== "", node: process.version },
    injected_faults: {
      ...faults,
      with_expected_status: {
        main: { baseline: expectedThen(false), now: expectedNow(false), of: baseline.faults.filter((f) => f.type !== "near").length },
        near_neighbour: { baseline: expectedThen(true), now: expectedNow(true), of: baseline.faults.filter((f) => f.type === "near").length },
      },
    },
    control: { papers: baseline.papers.length, papers_failed: failedPapers, references_now: controlNow.size, ...control },
  };
  writeFileSync(out, JSON.stringify(result, null, 2) + "\n");
  console.error(`\nWrote ${out}`);
  console.log(JSON.stringify({ injected_faults: result.injected_faults, control: result.control }, null, 2));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await main();
}
