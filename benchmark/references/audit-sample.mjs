#!/usr/bin/env node
/**
 * Draw the audit sample of `resolved` references and write the sheet to fill in.
 *
 * Implements "Audit of `resolved`" in benchmark/REFERENCES-PROTOCOL.md: 100
 * references that held-out run 1 reported as `resolved`, drawn at random with the
 * registered seed, each to be checked by hand: is the record the identifier
 * points to the work that was cited? The share that is not is the wrong-match rate.
 *
 * For each drawn reference the sheet shows the citation as the paper prints it
 * and, beside it, the record the tool matched it to (title, first author, year,
 * journal, and a link), fetched again from PubMed or Crossref. The script judges
 * nothing: the verdict columns are left empty.
 *
 * Deterministic for a given results file. It refuses to overwrite an existing sheet,
 * because a sheet may already hold verdicts.
 *
 * Usage (after `npm run build`):
 *   node benchmark/references/audit-sample.mjs
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { esummary } from "../../dist/lib/ncbi.js";
import { getCrossrefWork } from "../../dist/lib/crossref.js";
import { recordFromSummary, recordFromCrossref } from "../../dist/lib/references.js";
import { mulberry32, REGISTERED } from "./sample.mjs";
import { shuffled } from "./run.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const AUDIT_SIZE = 100;

function option(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i === -1 ? fallback : process.argv[i + 1];
}

function csvCell(value) {
  const text = value === undefined || value === null ? "" : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

async function main() {
  const results = option("results", join(here, "..", "results", "references-held-out-run1.json"));
  const out = option("out", join(here, "..", "results", "references-held-out-run1-audit.csv"));
  const size = Number(option("size", AUDIT_SIZE));
  if (existsSync(out)) {
    console.error(`${out} already exists and may hold verdicts. Delete it yourself if you really mean to redraw.`);
    process.exit(1);
  }
  const run = JSON.parse(readFileSync(results, "utf8"));

  // Every `resolved` reference, in sample order, shuffled once with the registered seed.
  const pool = run.papers.flatMap((p) =>
    p.references.filter((r) => r.check.status === "resolved").map((r) => ({ pmcid: p.pmcid, ref: r.ref, check: r.check })),
  );
  const drawn = shuffled(pool, mulberry32(REGISTERED.seed)).slice(0, size);

  // Fetch again the record each one was matched to.
  const pmids = [...new Set(drawn.filter((d) => d.check.matched_by === "pmid").map((d) => d.ref.pmid))];
  const summaries = pmids.length > 0 ? await esummary({ id: pmids }) : {};
  const rows = [[
    "audit_id", "paper", "ref_n", "cited_title", "cited_first_author", "cited_year", "cited_journal", "cited_in_full",
    "matched_by", "identifier", "record_title", "record_first_author", "record_year", "record_link", "paper_link",
    "tool_detail", "same_work (Y/N/unsure)", "note", "audited_by", "audited_on",
  ]];
  for (const [i, d] of drawn.entries()) {
    let record = null;
    let link = "";
    let identifier = "";
    if (d.check.matched_by === "pmid") {
      identifier = `PMID ${d.ref.pmid}`;
      record = recordFromSummary(d.ref.pmid, summaries[d.ref.pmid]);
      link = `https://pubmed.ncbi.nlm.nih.gov/${d.ref.pmid}/`;
    } else {
      identifier = `DOI ${d.ref.doi}`;
      try {
        record = recordFromCrossref(await getCrossrefWork(d.ref.doi));
      } catch {
        record = null;
      }
      link = `https://doi.org/${d.ref.doi}`;
    }
    rows.push([
      `A${String(i + 1).padStart(3, "0")}`, d.pmcid, d.ref.n, d.ref.title, d.ref.first_author, d.ref.year, d.ref.source, d.ref.text,
      d.check.matched_by, identifier, record ? record.titles.join(" | ") : "(record could not be fetched; open the link)",
      record?.first_author ?? "", record?.year ?? "", link, `https://pmc.ncbi.nlm.nih.gov/articles/${d.pmcid}/`,
      d.check.detail, "", "", "", "",
    ]);
  }
  writeFileSync(out, rows.map((row) => row.map(csvCell).join(",")).join("\n") + "\n");
  console.error(`Drew ${drawn.length} of ${pool.length} resolved references (seed ${REGISTERED.seed}). Wrote ${out}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await main();
}
