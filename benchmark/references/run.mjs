#!/usr/bin/env node
/**
 * Run the check_references benchmark on one set (development or held-out).
 *
 * Implements "Procedure" steps 3 and 5 of benchmark/REFERENCES-PROTOCOL.md. In one
 * pass, with nobody choosing anything in between, it:
 *
 *   1. Control: runs check_references' own logic (dist/) on every paper in the set.
 *   2. Injected faults: draws source references from that set's `resolved` journal
 *      references with the registered seed, corrupts them in the four registered
 *      ways (plus the near-neighbour set, amendment of 28 November 2026), and
 *      checks them.
 *   3. Writes everything to benchmark/results/: each reference's result, the faults
 *      and what came back, the metrics that need no human judgement, and a CSV of
 *      flagged control references for adjudication.
 *
 * Deterministic, no model. It refuses to overwrite a finished run. If it is
 * interrupted, running it again continues from the papers already done and
 * records that it was resumed.
 *
 * Usage (after `npm run build`):
 *   node benchmark/references/run.mjs --set development
 *   node benchmark/references/run.mjs --set held-out            # run 1, the result
 *   node benchmark/references/run.mjs --set held-out --run 2    # repeatability only
 */
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { execSync } from "node:child_process";
import { efetch, esummary } from "../../dist/lib/ncbi.js";
import { getCrossrefWork, doiIsRegistered, searchCrossref } from "../../dist/lib/crossref.js";
import {
  parseJatsReferences,
  parseArticleXml,
  titleSimilarity,
  TITLE_MATCH_THRESHOLD,
  TEXT_COVERAGE_THRESHOLD,
} from "../../dist/lib/references.js";
import { checkReferences, summariseChecks, isFlagged, MAX_EXTERNAL_LOOKUPS } from "../../dist/tools/check-references.js";
import { mulberry32, drawInt, REGISTERED } from "./sample.mjs";

const here = dirname(fileURLToPath(import.meta.url));

/** Registered sizes per set: faults of each of the four types, and near-neighbour titles. */
const SIZES = {
  development: { per_type: 10, key: "development" },
  "held-out": { per_type: 50, key: "held_out" },
};

/** Injected faults are checked in groups small enough to stay inside one call's lookup limit. */
const FAULT_BATCH = 40;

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

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function git(command) {
  try {
    return execSync(command, { cwd: here, encoding: "utf8" }).trim();
  } catch {
    return "unknown";
  }
}

/** Wilson 95% interval for k of n, as proportions to four decimals. */
export function wilson(k, n) {
  if (n === 0) return { k, n, proportion: null, low: null, high: null };
  const z = 1.959963984540054;
  const p = k / n;
  const centre = (p + (z * z) / (2 * n)) / (1 + (z * z) / n);
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / (1 + (z * z) / n);
  const round = (x) => Math.round(x * 10000) / 10000;
  return { k, n, proportion: round(p), low: round(Math.max(0, centre - half)), high: round(Math.min(1, centre + half)) };
}

/** Fisher-Yates shuffle with the seeded generator. Returns a new array. */
export function shuffled(items, random) {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = drawInt(random, 0, i);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function sameWork(a, b) {
  if (a.pmid && a.pmid === b.pmid) return true;
  if (a.doi && a.doi.toLowerCase() === b.doi.toLowerCase()) return true;
  return titleSimilarity(a.title || a.text, b.title || b.text) >= 0.3;
}

function citationText(ref) {
  const tail = [ref.source, [ref.year, ref.volume].filter(Boolean).join(";"), ref.first_page].filter(Boolean).join(" ");
  return [ref.first_author ? `${ref.first_author} et al.` : "", `${ref.title}.`, tail].filter(Boolean).join(" ");
}

const EXPECTED = { 1: "not_found", 2: "not_found", 3: "not_found", 4: "wrong_identifier", near: "not_found" };

/**
 * Build the injected faults for one set. Pure: same control results, titles and
 * seed give the same faults.
 *
 * `pool` is every control reference reported `resolved` with publication type
 * "journal" and a marked-up title, in sample order. It is shuffled once with the seed. Sources are taken
 * from the front: first the main faults (type by position, 1 2 3 4 1 2 3 4 ...),
 * then the near-neighbour faults. Donors (the "different paper" whose identifier
 * is borrowed) are the next unused references that have the identifier needed and
 * are not the same work as the source.
 */
export function buildFaults(pool, titles, nearTitles, perType, seed) {
  const random = mulberry32(seed);
  const order = shuffled(pool, random);
  const used = new Set();
  const take = (accept) => {
    const index = order.findIndex((entry, i) => !used.has(i) && accept(entry));
    if (index === -1) throw new Error("Not enough eligible references to build the registered number of faults.");
    used.add(index);
    return order[index];
  };
  const donorFor = (source, need) => take((e) => Boolean(e.ref[need]) && !sameWork(e.ref, source.ref));
  const suffix = () => `pcb.${String(drawInt(random, 0, 999999)).padStart(6, "0")}`;
  const fakeDoi = (source) => `${source.ref.doi ? source.ref.doi.split("/")[0] : "10.1016"}/${suffix()}`;

  const faults = [];
  const inventedTitles = [...titles];
  const make = (kind, title) => {
    const source = take(() => true);
    let donor = null;
    const ref = { ...source.ref, n: faults.length + 1, label: "", pmid: "", doi: "" };
    if (kind !== 4) ref.title = title.title;
    if (kind === 1 || kind === "near") ref.doi = fakeDoi(source);
    if (kind === 2 || kind === 4) {
      donor = donorFor(source, "doi");
      ref.doi = donor.ref.doi;
    }
    if (kind === 3) {
      donor = donorFor(source, "pmid");
      ref.pmid = donor.ref.pmid;
    }
    ref.text = citationText(ref);
    faults.push({
      id: `${kind === "near" ? "N" : "F"}${String(faults.length + 1).padStart(3, "0")}`,
      type: kind,
      expected: EXPECTED[kind],
      title_id: kind === 4 ? null : title.id,
      source: { pmcid: source.pmcid, n: source.ref.n, pmid: source.ref.pmid, doi: source.ref.doi, title: source.ref.title },
      donor: donor && { pmcid: donor.pmcid, n: donor.ref.n, pmid: donor.ref.pmid, doi: donor.ref.doi, title: donor.ref.title },
      ref,
    });
  };

  for (let i = 0; i < perType * 4; i++) {
    const kind = (i % 4) + 1;
    make(kind, kind === 4 ? null : inventedTitles.shift());
  }
  for (const title of nearTitles) make("near", title);
  return faults;
}

function controlMetrics(papers) {
  const refs = papers.flatMap((p) => p.references);
  const count = (test) => refs.filter(test).length;
  const flagged = (c) => c.status === "not_found" || c.status === "wrong_identifier";
  const reasons = {};
  for (const r of refs) {
    const reason = r.check.not_checked_reason;
    if (reason) reasons[reason] = (reasons[reason] ?? 0) + 1;
  }
  const flaggedCount = count((r) => flagged(r.check));
  return {
    papers: papers.length,
    papers_failed: papers.filter((p) => p.error).length,
    references: refs.length,
    by_status: {
      resolved: count((r) => r.check.status === "resolved"),
      wrong_identifier: count((r) => r.check.status === "wrong_identifier"),
      not_found: count((r) => r.check.status === "not_found"),
      not_checked: count((r) => r.check.status === "not_checked"),
    },
    coverage: wilson(count((r) => r.check.status !== "not_checked"), refs.length),
    not_checked_by_reason: reasons,
    flag_rate: { ...wilson(flaggedCount, refs.length), per_1000: refs.length ? Math.round((flaggedCount / refs.length) * 10000) / 10 : null },
    papers_with_a_flag: wilson(papers.filter((p) => p.references.some((r) => flagged(r.check))).length, papers.length),
    retracted_references: count((r) => r.check.retracted === true),
    lookup_failure_rate: wilson(
      count((r) => ["lookup_failed", "lookup_limit"].includes(r.check.not_checked_reason)),
      refs.length,
    ),
  };
}

function faultMetrics(faults) {
  const group = (items) => ({
    detection: wilson(items.filter((f) => f.result.status === f.expected).length, items.length),
    returned: items.reduce((acc, f) => ({ ...acc, [f.result.status]: (acc[f.result.status] ?? 0) + 1 }), {}),
  });
  const main = faults.filter((f) => f.type !== "near");
  const byType = {};
  for (const kind of [1, 2, 3, 4]) byType[`type_${kind}`] = { expected: EXPECTED[kind], ...group(main.filter((f) => f.type === kind)) };
  return {
    injected: { overall: group(main), ...byType },
    // Reported on its own, never pooled with the main injected set.
    near_neighbour: { expected: EXPECTED.near, ...group(faults.filter((f) => f.type === "near")) },
    lookup_failure_rate: wilson(faults.filter((f) => ["lookup_failed", "lookup_limit"].includes(f.result.not_checked_reason)).length, faults.length),
  };
}

function csvCell(value) {
  const text = value === undefined || value === null ? "" : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function flagsCsv(papers) {
  const header = [
    "pmcid", "n", "label_in_paper", "status", "citation", "pmid", "doi", "issues", "found_doi", "found_title",
    "adjudication (A/B/C/D)", "evidence", "adjudicated_by", "adjudicated_on",
  ];
  const rows = [header];
  for (const paper of papers) {
    for (const { check } of paper.references) {
      if (check.status !== "not_found" && check.status !== "wrong_identifier") continue;
      rows.push([
        paper.pmcid, check.n, check.label ?? "", check.status, check.citation, check.pmid ?? "", check.doi ?? "",
        (check.issues ?? []).join(" | "), check.found?.doi ?? "", check.found?.title ?? "", "", "", "", "",
      ]);
    }
  }
  return rows.map((row) => row.map(csvCell).join(",")).join("\n") + "\n";
}

async function checkPaper(pmcid) {
  // The same parse the tool uses, so the benchmark reads a paper exactly as check_references does.
  const parsed = parseArticleXml(await efetch({ db: "pmc", id: pmcid.replace(/^PMC/i, ""), rettype: "xml" }));
  const found = parsed["pmc-articleset"]?.article ?? parsed.article;
  const article = Array.isArray(found) ? found[0] : found;
  if (!article) throw new Error("no article in the PMC record");
  const refs = parseJatsReferences(article.back);
  const checks = await checkReferences(refs, lookups);
  return { pmcid, summary: summariseChecks(checks).summary, references: refs.map((ref, i) => ({ ref, check: checks[i] })) };
}

async function main() {
  const set = option("set", "");
  if (!SIZES[set]) {
    console.error('Say which set: --set development or --set held-out');
    process.exit(1);
  }
  const run = Number(option("run", 1));
  const seed = Number(option("seed", REGISTERED.seed));
  const perType = Number(option("faults-per-type", SIZES[set].per_type));
  const cases = join(here, "..", "cases");
  const samplePath = option("sample", join(cases, "references-control-sample.json"));
  const titlesPath = option("titles", join(cases, "references-invented-titles.json"));
  const nearPath = option("near", join(cases, "references-near-neighbour-titles.json"));
  const outDir = option("out-dir", join(here, "..", "results"));
  mkdirSync(outDir, { recursive: true });
  const stem = join(outDir, `references-${set}-run${run}`);
  const out = `${stem}.json`;
  const partial = `${stem}.partial.json`;

  if (existsSync(out)) {
    console.error(`${out} already exists. A run is made once; use --run 2 for the repeat run.`);
    process.exit(1);
  }

  const sample = readJson(samplePath);
  const titleFile = readJson(titlesPath);
  const nearFile = readJson(nearPath);
  const key = SIZES[set].key;
  const pmcids = sample[key];
  const pick = (file) => file.titles.filter((t) => file[key].includes(t.id));
  const titles = pick(titleFile);
  let nearTitles = pick(nearFile);
  const nearCount = option("near-count", null);
  if (nearCount !== null) nearTitles = nearTitles.slice(0, Number(nearCount));
  if (titles.length < perType * 3) {
    console.error(`Need ${perType * 3} invented titles for this set, found ${titles.length}.`);
    process.exit(1);
  }

  const state = existsSync(partial) ? readJson(partial) : { started_on: new Date().toISOString(), resumed: 0, papers: [] };
  if (existsSync(partial)) state.resumed += 1;
  const done = new Set(state.papers.map((p) => p.pmcid));

  // 1. Control papers.
  for (const [i, pmcid] of pmcids.entries()) {
    if (done.has(pmcid)) continue;
    let paper;
    try {
      paper = await checkPaper(pmcid);
    } catch (error) {
      // A paper that cannot be fetched is recorded as failed, not dropped and not retried into a pass.
      paper = { pmcid, error: error instanceof Error ? error.message : String(error), references: [] };
    }
    state.papers.push(paper);
    writeFileSync(partial, JSON.stringify(state) + "\n");
    console.error(`${i + 1}/${pmcids.length} ${pmcid}: ${paper.error ? `FAILED (${paper.error})` : JSON.stringify(paper.summary)}`);
  }
  const papers = pmcids.map((id) => state.papers.find((p) => p.pmcid === id));

  // 2. Injected faults, built from this run's own control results.
  const pool = papers.flatMap((p) =>
    p.references
      // A source needs a marked-up title: fault type 4 keeps "the real title", and a citation with none has nothing to keep.
      .filter((r) => r.check.status === "resolved" && r.ref.type === "journal" && r.ref.title !== "")
      .map((r) => ({ pmcid: p.pmcid, ref: r.ref })),
  );
  const faults = buildFaults(pool, titles.slice(0, perType * 3), nearTitles, perType, seed);
  for (let i = 0; i < faults.length; i += FAULT_BATCH) {
    const batch = faults.slice(i, i + FAULT_BATCH);
    const results = await checkReferences(batch.map((f) => f.ref), lookups);
    batch.forEach((fault, j) => {
      fault.result = results[j];
    });
    console.error(`injected faults: ${Math.min(i + FAULT_BATCH, faults.length)}/${faults.length} checked`);
  }

  // 3. Results.
  const result = {
    protocol: "benchmark/REFERENCES-PROTOCOL.md",
    set,
    run,
    registered_run: seed === REGISTERED.seed && perType === SIZES[set].per_type && nearCount === null && sample.registered_sample === true,
    started_on: state.started_on,
    finished_on: new Date().toISOString(),
    resumed: state.resumed,
    code: { commit: git("git rev-parse HEAD"), uncommitted_changes: git("git status --porcelain -- src benchmark/references") !== "", node: process.version },
    thresholds: { TITLE_MATCH_THRESHOLD, TEXT_COVERAGE_THRESHOLD, MAX_EXTERNAL_LOOKUPS },
    seed,
    metrics: { control: controlMetrics(papers), ...faultMetrics(faults) },
    note: "Metrics here need no human judgement. Identifier precision, non-existence precision, tool error rate and wrong-match rate need the adjudication labels and are computed afterwards.",
    injected_pool_size: pool.length,
    faults,
    papers,
  };
  writeFileSync(out, JSON.stringify(result, null, 2) + "\n");
  writeFileSync(`${stem}-flags.csv`, flagsCsv(papers));
  // The partial file is now redundant. It is git-ignored and can be deleted.
  console.error(`\nWrote ${out}\nWrote ${stem}-flags.csv (${papers.flatMap((p) => p.references).filter((r) => isFlagged(r.check) && r.check.status !== "resolved").length} flagged references to adjudicate)`);
  console.error(JSON.stringify(result.metrics, null, 2));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await main();
}
