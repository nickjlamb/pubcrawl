#!/usr/bin/env node
/**
 * Compute the metrics of the check_references benchmark that need a person's labels.
 *
 * Reads a run's results, its adjudicated flags sheet and its audit sheet, and
 * writes the four metrics defined under "Metrics" in benchmark/REFERENCES-PROTOCOL.md:
 * identifier precision, non-existence precision, tool error rate and wrong-match
 * rate. It only counts labels; it changes none. A flag or audit row with no label
 * stops the script, so a partly filled sheet cannot produce a figure.
 *
 * Usage:
 *   node benchmark/references/adjudicated.mjs            # held-out run 1
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));

function option(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i === -1 ? fallback : process.argv[i + 1];
}

/** Wilson 95% interval for k of n. The same formula as `wilson` in run.mjs. */
function wilson(k, n) {
  if (n === 0) return { k, n, proportion: null, low: null, high: null };
  const z = 1.959963984540054;
  const p = k / n;
  const centre = (p + (z * z) / (2 * n)) / (1 + (z * z) / n);
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / (1 + (z * z) / n);
  const round = (x) => Math.round(x * 10000) / 10000;
  return { k, n, proportion: round(p), low: round(Math.max(0, centre - half)), high: round(Math.min(1, centre + half)) };
}

/** Minimal CSV reader: quoted fields, doubled quotes, newlines inside quotes. */
function readCsv(path) {
  const text = readFileSync(path, "utf8");
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
    } else field += c;
  }
  if (field !== "" || row.length > 0) { row.push(field); rows.push(row); }
  const [header, ...body] = rows;
  return body.map((r) => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ""])));
}

const stem = option("stem", join(here, "..", "results", "references-held-out-run1"));
const run = JSON.parse(readFileSync(`${stem}.json`, "utf8"));
const flags = readCsv(`${stem}-flags.csv`);
const audit = readCsv(`${stem}-audit.csv`);

const label = (f) => f["adjudication (A/B/C/D)"].trim().toUpperCase();
const verdict = (a) => a["same_work (Y/N/unsure)"].trim().toLowerCase();
for (const f of flags) {
  if (!["A", "B", "C", "D"].includes(label(f))) throw new Error(`Flag ${f.pmcid} ref ${f.n} has no A/B/C/D label.`);
}
for (const a of audit) {
  if (!["y", "n", "unsure"].includes(verdict(a))) throw new Error(`Audit row ${a.audit_id} has no Y/N/unsure verdict.`);
}

const count = (rows, test) => rows.filter(test).length;
const decided = flags.filter((f) => label(f) !== "D");
const notFound = decided.filter((f) => f.status === "not_found");
const control = run.metrics.control;
const checked = control.references - control.by_status.not_checked;
const auditDecided = audit.filter((a) => verdict(a) !== "unsure");

const result = {
  protocol: "benchmark/REFERENCES-PROTOCOL.md",
  set: run.set,
  run: run.run,
  code_commit: run.code.commit,
  computed_on: new Date().toISOString().slice(0, 10),
  flags: {
    total: flags.length,
    by_label: Object.fromEntries(["A", "B", "C", "D"].map((l) => [l, count(flags, (f) => label(f) === l)])),
    by_status_and_label: Object.fromEntries(
      ["wrong_identifier", "not_found"].map((s) => [s, Object.fromEntries(["A", "B", "C", "D"].map((l) => [l, count(flags, (f) => f.status === s && label(f) === l)]))]),
    ),
    adjudicated_by: [...new Set(flags.map((f) => f.adjudicated_by))],
  },
  // Flagged references labelled A or C, over flagged references labelled A, B or C.
  identifier_precision: wilson(count(decided, (f) => label(f) !== "B"), decided.length),
  // not_found references labelled C, over not_found references labelled A, B or C.
  non_existence_precision: wilson(count(notFound, (f) => label(f) === "C"), notFound.length),
  // Flagged references labelled B, over all checked references.
  tool_error_rate: { ...wilson(count(flags, (f) => label(f) === "B"), checked), per_1000: Math.round((count(flags, (f) => label(f) === "B") / checked) * 10000) / 10 },
  audit: {
    drawn: audit.length,
    same_work: count(audit, (a) => verdict(a) === "y"),
    different_work: count(audit, (a) => verdict(a) === "n"),
    unsure: count(audit, (a) => verdict(a) === "unsure"),
    audited_by: [...new Set(audit.map((a) => a.audited_by))],
  },
  // Audited `resolved` references that point to a different work, over those with a verdict.
  wrong_match_rate: wilson(count(auditDecided, (a) => verdict(a) === "n"), auditDecided.length),
};
writeFileSync(`${stem}-adjudicated.json`, JSON.stringify(result, null, 2) + "\n");
console.log(JSON.stringify(result, null, 2));
