#!/usr/bin/env node
/**
 * Build the invented-titles list for the check_references benchmark.
 *
 * Implements "Set 2 / Invented titles" in benchmark/REFERENCES-PROTOCOL.md. The
 * injected-fault test needs titles that no real paper has. Candidates are written
 * by hand (benchmark/references/invented-title-candidates.txt, one per line) and
 * this script checks each one against PubMed and Crossref. A candidate passes only
 * if nothing either source returns for it scores TITLE_MATCH_THRESHOLD or higher
 * on titleSimilarity, the same function and threshold check_references uses.
 *
 * Searches made per candidate:
 *   - Crossref: query.bibliographic with the whole title (a ranked, fuzzy search), top 5.
 *   - PubMed: the whole title as a query (every word must match), top 5.
 *   - PubMed: its six longest distinct words (a looser search for near-duplicates), top 5.
 *
 * A candidate whose searches fail is not passed: it stays "unchecked" and is tried
 * again on the next run (progress is kept in the --progress file). No model is
 * called. The first 180 passing candidates, in the order written, make the list:
 * 30 for development, 150 held out.
 *
 * Rejected candidates are kept, not thrown away. They are invented too, but each
 * sits close enough to a real title that the tool's own matcher would accept the
 * real paper as the cited one. Filtering them out silently would remove exactly
 * the cases the tool is most likely to get wrong, so they are written to a second
 * file as the "near-neighbour" set and scored separately (protocol amendment of
 * 28 November 2026). The first 8, in the order written, are for development.
 *
 * Usage (after `npm run build`):
 *   node benchmark/references/build-titles.mjs            # check, then write the list if enough pass
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { esearch, esummary } from "../../dist/lib/ncbi.js";
import { searchCrossref } from "../../dist/lib/crossref.js";
import { titleSimilarity, titleTokens, TITLE_MATCH_THRESHOLD } from "../../dist/lib/references.js";

const here = dirname(fileURLToPath(import.meta.url));
const DEVELOPMENT = 30;
const HELD_OUT = 150;
const NEAR_NEIGHBOUR_DEVELOPMENT = 8;

function option(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i === -1 ? fallback : process.argv[i + 1];
}

/** The six longest distinct words of a title, for a looser PubMed search. */
export function keyWords(title) {
  return [...new Set(titleTokens(title))].sort((a, b) => b.length - a.length || a.localeCompare(b)).slice(0, 6);
}

/** The closest of some real titles to the candidate. */
export function closest(candidate, titles) {
  let best = { title: "", similarity: 0 };
  for (const title of titles) {
    const similarity = Math.round(titleSimilarity(candidate, title) * 100) / 100;
    if (similarity > best.similarity) best = { title, similarity };
  }
  return best;
}

async function pubmedTitles(term) {
  const { idlist } = await esearch({ term, retmax: 5 });
  if (idlist.length === 0) return [];
  const summaries = await esummary({ id: idlist });
  return idlist.map((id) => String(summaries[id]?.title ?? "")).filter(Boolean);
}

async function checkOne(title) {
  const works = await searchCrossref(title, 5);
  const crossrefTitles = works.flatMap((w) => [...(w.title ?? []), ...(w["original-title"] ?? [])]).map(String);
  const pubmed = [...(await pubmedTitles(title)), ...(await pubmedTitles(keyWords(title).join(" ")))];
  const crossref = closest(title, crossrefTitles);
  const pm = closest(title, pubmed);
  return {
    checked_on: new Date().toISOString().slice(0, 10),
    crossref_results: crossrefTitles.length,
    crossref_closest: crossref,
    pubmed_results: pubmed.length,
    pubmed_closest: pm,
    passed: crossref.similarity < TITLE_MATCH_THRESHOLD && pm.similarity < TITLE_MATCH_THRESHOLD,
  };
}

async function main() {
  const candidatesFile = option("candidates", join(here, "invented-title-candidates.txt"));
  const progressFile = option("progress", join(here, "..", "results", "invented-titles-progress.json"));
  const out = option("out", join(here, "..", "cases", "references-invented-titles.json"));
  const nearOut = option("near-out", join(here, "..", "cases", "references-near-neighbour-titles.json"));
  const candidates = readFileSync(candidatesFile, "utf8").split("\n").map((l) => l.trim()).filter(Boolean);
  const progress = existsSync(progressFile) ? JSON.parse(readFileSync(progressFile, "utf8")) : {};

  for (const [i, title] of candidates.entries()) {
    if (progress[title]) continue;
    try {
      progress[title] = await checkOne(title);
    } catch (error) {
      console.error(`unchecked (${error instanceof Error ? error.message : error}): ${title}`);
      continue;
    }
    writeFileSync(progressFile, JSON.stringify(progress, null, 2) + "\n");
    if ((i + 1) % 20 === 0) console.error(`${i + 1} of ${candidates.length} candidates done`);
  }

  const unchecked = candidates.filter((t) => !progress[t]);
  const passed = candidates.filter((t) => progress[t]?.passed);
  const rejected = candidates.filter((t) => progress[t] && !progress[t].passed);
  console.error(`${passed.length} passed, ${rejected.length} rejected, ${unchecked.length} unchecked`);
  if (unchecked.length > 0) {
    console.error("Some candidates could not be checked. Run again to retry them; the list is not written until none are left.");
    process.exit(1);
  }
  if (passed.length < DEVELOPMENT + HELD_OUT) {
    console.error(`Need ${DEVELOPMENT + HELD_OUT} passing titles; add more candidates and run again.`);
    process.exit(1);
  }

  const entry = (title, n) => ({ id: `T${String(n + 1).padStart(3, "0")}`, title, ...progress[title] });
  const list = passed.slice(0, DEVELOPMENT + HELD_OUT).map(entry);
  const result = {
    protocol: "benchmark/REFERENCES-PROTOCOL.md",
    purpose: "Titles that no real paper has, for the injected-fault test of check_references.",
    drafted_by: "Claude (Anthropic)",
    reviewed_by: null,
    reviewed_on: null,
    similarity_threshold: TITLE_MATCH_THRESHOLD,
    method: "Each title was searched in Crossref (query.bibliographic, top 5) and PubMed (whole title, then its six longest words; top 5 each). It passes if no returned title scores at or above the threshold on titleSimilarity.",
    candidates_written: candidates.length,
    candidates_rejected: rejected.length,
    rejected_titles_file: "benchmark/cases/references-near-neighbour-titles.json",
    spares_unused: passed.length - list.length,
    development: list.slice(0, DEVELOPMENT).map((t) => t.id),
    held_out: list.slice(DEVELOPMENT).map((t) => t.id),
    titles: list,
  };
  writeFileSync(out, JSON.stringify(result, null, 2) + "\n");
  console.error(`Wrote ${list.length} titles to ${out}`);

  const nearEntry = (title, n) => {
    const { crossref_closest: c, pubmed_closest: p, checked_on } = progress[title];
    const nearest = c.similarity >= p.similarity ? { source: "crossref", ...c } : { source: "pubmed", ...p };
    return { id: `N${String(n + 1).padStart(3, "0")}`, title, checked_on, nearest_real_title: nearest };
  };
  const near = rejected.map(nearEntry);
  const nearResult = {
    protocol: "benchmark/REFERENCES-PROTOCOL.md (amendment of 28 November 2026)",
    purpose: "Invented titles that sit close to a real title: every candidate the absence check rejected. Scored separately from the main list.",
    drafted_by: "Claude (Anthropic)",
    reviewed_by: null,
    reviewed_on: null,
    similarity_threshold: TITLE_MATCH_THRESHOLD,
    candidates_written: candidates.length,
    development: near.slice(0, NEAR_NEIGHBOUR_DEVELOPMENT).map((t) => t.id),
    held_out: near.slice(NEAR_NEIGHBOUR_DEVELOPMENT).map((t) => t.id),
    titles: near,
  };
  writeFileSync(nearOut, JSON.stringify(nearResult, null, 2) + "\n");
  console.error(`Wrote ${near.length} near-neighbour titles to ${nearOut}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await main();
}
