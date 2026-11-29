# `check_references` benchmark: protocol

**Status:** pre-registration. Written 24 November 2026, before any benchmark run.
Nothing in this file is a result. Results go in `benchmark/results/` and in a
separate write-up, and no figure is published before the run that produces it.

## Purpose

`check_references` reports each reference in a PMC paper as `resolved`,
`wrong_identifier`, `not_found` or `not_checked`. It shipped with no accuracy
claim. This benchmark measures three things:

1. How often it flags a reference in papers written before AI writing tools existed.
2. Whether it catches a bad reference that carries an identifier.
3. How much real-world fabrication it can see at all (phase 2).

It is deterministic, as the rest of `benchmark/` is: no model judges anything.
Every judgement that needs a person is made by a named person and recorded.

## What is under test

The code on `main` at the commit recorded with each run (`git rev-parse HEAD`
is saved in the results file). Matching thresholds at pre-registration:
`TITLE_MATCH_THRESHOLD = 0.7`, `TEXT_COVERAGE_THRESHOLD = 0.8`
(`src/lib/references.ts`).

## Set 1: control papers (false alarms and coverage)

**Population.** Papers in the PMC Open Access subset published 2015 to 2021
inclusive. ChatGPT was released in November 2022, so these reference lists were
written without large language models.

**Sampling.** Seed `20261124`. Draw PMCIDs uniformly at random, with that seed,
from PMC4000000 to PMC9000000. Fetch each. Keep a paper if all of these hold:

- publication year (print or electronic, whichever is earlier) is 2015 to 2021
- article type is `research-article` or `review-article`
- the XML has a reference list with at least 10 references

Continue until 100 papers are kept. Every skipped PMCID is logged with its
reason. The sampling script is committed and its output (the 100 PMCIDs, in draw
order) is committed before any paper is checked.

**Split.** The first 30 kept papers are the development set. The next 70 are the
held-out set. The two are never pooled into one figure.

**Adjudication of flags.** Every reference the tool reports as `not_found` or
`wrong_identifier` is checked by hand and given one label:

| Label | Meaning |
|---|---|
| A | The cited work exists; the identifier as printed in the paper is wrong or unregistered. The tool was right about the identifier. |
| B | The cited work exists and the identifier as printed is correct. The tool was wrong. |
| C | The cited work could not be found anywhere after a 10-minute search (PubMed, Crossref, Google Scholar, the journal's own site, WorldCat). |
| D | Cannot be determined (ambiguous citation, source unreachable). |

The adjudicator records the label, the evidence (a URL or "none found") and the
date. A label is set by looking, never by changing code until the flag goes away.

**Audit of `resolved`.** 100 references reported as `resolved` are drawn at
random (same seed) from the held-out set and checked by hand: is the record the
identifier points to the work that was cited? This estimates the wrong-match rate.

## Set 2: injected faults (detection)

Real references with known corruptions, so the right answer is known by
construction.

**Source references.** Journal references reported as `resolved` in the control
set, drawn at random with seed `20261124`: 40 from the development papers,
200 from the held-out papers.

**Invented titles.** A fixed list in `benchmark/cases/references-invented-titles.json`,
committed before the run. Each title is written to be plausible for a biomedical
journal and is checked at writing time: no PubMed or Crossref result for it
scores 0.7 or higher on `titleSimilarity`. The check date is recorded per title.
Titles are drafted by Claude and reviewed by Nick Lamb. No model is called at
run time.

**Fault types.** Equal numbers of each (10 each in development, 50 each held out).
Authors, year and journal are kept from the source reference, which mirrors how
fabricated references combine real fragments.

| Type | Corruption | Expected status |
|---|---|---|
| 1 | Invented title; DOI replaced with an unregistered DOI on a real prefix | `not_found` |
| 2 | Invented title; DOI replaced with the real DOI of a different paper | `not_found` |
| 3 | Invented title; PMID replaced with the real PMID of a different paper; no DOI | `not_found` |
| 4 | Real title kept; DOI replaced with the real DOI of a different paper; no PMID | `wrong_identifier` |

**Known blind spot, stated and not scored.** An invented reference with no PMID
and no DOI is `not_checked` by design in this version. That is not counted as a
detection. Set 3 measures how common that case is in practice.

## Set 3: documented fabricated references (phase 2, not yet scheduled)

PMC papers in which specific references have been publicly documented as
non-existent (a retraction or correction notice that names them, or a published
audit that lists them). Target 10 to 15 papers. Each documented reference is
re-verified by hand before it is used. This set is added by a dated amendment
to this file before it is run.

## Procedure

1. Commit this protocol.
2. Commit the sampling script, then its output.
3. Run the development set (control papers and development injected faults).
   Thresholds or matching rules may be changed at this stage only, and each
   change is recorded under "Deviations" with its reason.
4. Freeze: commit, tag, and record the commit hash here.
5. Run the held-out set once. Run it a second time on a different day for the
   lookup-failure and repeatability figures only; the first run is the result.
6. Adjudicate flags and audit `resolved` references on the held-out set.
7. Report.

## Metrics

All proportions are reported with their numerator, denominator and a Wilson 95%
confidence interval. References cluster within papers, so each control metric
is also given per paper (share of papers with at least one flag).

| Metric | Set | Definition |
|---|---|---|
| Coverage | control | references reported `resolved`, `wrong_identifier` or `not_found`, over all references |
| Not-checked breakdown | control | `not_checked` by reason |
| Flag rate | control | `not_found` + `wrong_identifier`, per 1,000 references |
| Identifier precision | control | flagged references labelled A or C, over flagged references labelled A, B or C |
| Non-existence precision | control | `not_found` references labelled C, over `not_found` references labelled A, B or C |
| Tool error rate | control | flagged references labelled B, over all checked references |
| Wrong-match rate | control | audited `resolved` references that point to a different work, over 100 |
| Detection rate | injected | faults returned with the expected status, per fault type and overall |
| Lookup-failure rate | both | `not_checked` with reason `lookup_failed` or `lookup_limit`, over all references, per run |
| Repeatability | held-out | references whose status differs between the two runs |

## Reporting rules

- Every pre-registered metric is reported, favourable or not.
- Development and held-out figures are never combined.
- `not_found` is never described as "fabricated". Non-existence precision is the
  number that says how often it means that, and it is expected to be well below
  identifier precision.
- Every figure is stated with its n.
- The public claim is limited to what was measured: PMC papers, references that
  carry a PMID or DOI.

## After the run

About 20 hand-verified references with known expected statuses, taken from the
adjudicated set, are added as `benchmark/cases/references.json` and run in the
weekly gate as a regression check, under the existing draft/verified rule.

## Open decisions

- **Adjudicator.** Default: Nick Lamb alone. Option: a second person labels a
  random 30% of flags independently, and agreement (Cohen's kappa) is reported.
- **Phase 2 source.** Documented cases collected by hand, or a published list
  if one becomes available.

## Deviations

Any departure from this protocol is listed here with its date and reason.

- **28 November 2026, clarification of the population (recorded when the sample was drawn, before any reference was checked).** "Population" above says the PMC Open Access subset. The sampling script (`benchmark/references/sample.mjs`) does not test a paper's licence. It keeps any PMC record that meets the three listed criteria, the third of which requires a reference list in the XML that PMC serves. Records whose XML carries no reference list were skipped and logged as `no_reference_list` (17 of 192 draws). The population is therefore "PMC papers whose reference list is available as XML", which is also the set of papers `check_references` can read. The three sampling criteria themselves were applied as written.

- **28 November 2026, amendment: a near-neighbour set is added to Set 2 (made before any injected fault was built or run).**
  - *What happened.* 216 invented titles were written and checked for absence as "Invented titles" above specifies. 190 passed. 26 were rejected because a real title scored 0.7 or higher on `titleSimilarity`: 17 through the rule that a real title of four or more words wholly contained in the cited title counts as a match (for example, a real paper titled "Paediatric Early Warning Scores"), and 9 with scores of 0.72 to 0.75 against a real paper on a similar subject. The first 201 titles were written before any result was seen (26 rejected). The last 15 were written after the 26 rejections had been seen, to bring the main list to 180, and all 15 passed.
  - *Why it needs an amendment.* The absence check uses the tool's own matcher. A rejected title is still invented, but it is one where the tool, if its title search returns that real paper, would report `wrong_identifier` and offer the real paper as the cited work. Dropping these titles would remove the cases the tool is most likely to get wrong and would overstate the detection rate.
  - *What changes.* The main list is unchanged from the protocol: the first 180 passing titles, 30 development and 150 held out (`benchmark/cases/references-invented-titles.json`). Every rejected title forms a separate near-neighbour set (`benchmark/cases/references-near-neighbour-titles.json`, 26 titles): the first 8 in the order written are development, the other 18 held out. Each is injected as fault type 1 (invented title, unregistered DOI), on source references drawn with the same seed after the main draws. Expected status: `not_found`.
  - *Reporting.* Near-neighbour detection is reported on its own and is never pooled with the main injected set. The share of written titles that were rejected (26 of 216) is reported as a finding about how often an invented title sits close to a real one, with the note that the last 15 were written with knowledge of the first 26.
  - *Disclosure.* The titles and their nearest real titles had been seen when this amendment was written. No output of `check_references` on any injected reference had been seen, because none had been built.
  - *Matching rules.* Unchanged for now. If the containment rule is tightened, that is done at the development stage and recorded here, as "Procedure" step 3 allows.

- **28 November 2026, review of the invented titles (before any injected fault was built or run).** Nick Lamb read all 216 candidate titles in `benchmark/references/invented-title-candidates.txt` against two questions: is this a real paper, or very close to one I recognise; and is this implausible as a published title. None was flagged, so no title was removed or reworded and none of the 10 spares was used. Both title files record the review (`reviewed_by`, `reviewed_on`). The files must not be regenerated with `build-titles.mjs` after this point, since that would reset those fields.

- **28 November 2026, clarifications made when the runner was written (before the development run).** The runner is `benchmark/references/run.mjs`. It was tried on three papers drawn with a different seed (7), which are in neither registered set; no registered paper was checked.
  - *Source references need a title.* "Source references" above says journal references reported as `resolved`. The runner also requires a marked-up article title, because fault type 4 keeps the real title and some journal styles cite without one. The trial showed this: a source with no title produced a fault with nothing to keep.
  - *How sources and donors are drawn.* The eligible references of a set are shuffled once with the registered seed. Sources are taken from the front: the main faults first, with types assigned by position (1, 2, 3, 4, 1, 2, ...), then the near-neighbour faults. The "different paper" whose DOI or PMID is borrowed is the next unused reference that has that identifier and is not the same work as the source. Invented titles are used in list order.
  - *Unregistered DOIs* are the source reference's DOI prefix (or `10.1016` when it has no DOI) followed by `/pcb.` and six seeded digits.
  - *An interrupted run* continues from the papers already checked and records how many times it was resumed.

- **28 November 2026, the code under test was changed before the development run.** "Procedure" step 3 allows matching rules to change at the development stage. This change was made earlier than that, before any registered paper had been checked, and is recorded for that reason.
  - *What was found.* The three-paper trial of the runner (seed 7, none of the papers in a registered set) flagged three references of one paper (PMC6607226) as `not_found`. That journal's style cites without article titles. With no title to compare, and a cited year and page that did not agree with the PubMed record, the tool treated a record it could not confirm as a different work. The identifiers had been assigned by PMC.
  - *What changed.* (1) A citation with no title that its year, first author and volume or page do not confirm is now `not_checked` with reason `no_title`, not `not_found`. (2) The text of a mixed citation now includes the words inside its child elements, which had been dropped, and excludes its identifiers. No threshold was changed, and citations with a title are decided as before.
  - *Effect on the trial papers.* The three flags became `not_checked`. The 120 `resolved` references stayed `resolved` and all ten trial faults returned the same statuses as before the change.
  - *Effect on the metrics.* References of this kind now count against coverage (in the not-checked breakdown, reason `no_title`) and no longer count as flags. Both figures are reported, so the cost of the change is visible.
  - *Why it was made now.* It is a defect, not tuning: the tool reported "does not match" where it had nothing to compare. Whole reference lists in some fields use this style, and the development run would otherwise have measured this one defect many times over.

- **28 November 2026, changes made at the development stage ("Procedure" step 3), after development run 1.** Run 1 is `benchmark/results/references-development-run1.json` (commit `b71ca3b`): 1,503 references, 1,356 resolved, 4 flagged, 143 not checked; 40 of 40 injected faults returned the expected status; 2 of 8 near-neighbour faults did. Every change below was made on that evidence and tested by re-running the development set. The held-out set had not been run.
  - *Search hits must match more closely than identifiers do.* A work found by title search is offered as the cited work only at 0.9 word overlap, with no credit for a short title contained in a longer one (`compareSearchHit`, `SEARCH_MATCH_THRESHOLD`). Reason: six of the eight development near-neighbour faults came back `wrong_identifier` with a different real paper offered, four through the containment rule and two at 0.71 to 0.75. The containment rule is kept for confirming an identifier, where it accounted for five correct matches and no wrong one in the development set.
  - *`TITLE_MATCH_THRESHOLD` raised from 0.7 to 0.8.* Evidence: similarity was recomputed for all 1,358 development references confirmed by an identifier (1,226 by PMID, 132 by DOI). One scored between 0.7 and 0.8, and it was a wrong match: PMC7500803 reference 3, whose PMID and DOI point to a sister paper by the same authors (0.73). Ten scored between 0.8 and 0.9, all the cited paper with a typo or a small wording difference. This rests on one case, and a sister paper can score above 0.8; the audit of `resolved` references on the held-out set is what measures how often a wrong match gets through.
  - *The search reads 10 results, not 3.* One type 4 fault was missed because the real paper ranked fifth in Crossref for its own exact title.
  - *Book records.* PubMed holds a book's title in `booktitle`. The tool did not read it and reported a correct PMID for a WHO guideline (PMC5540297 reference 13) as not in PubMed, then offered an unrelated Crossref record. Fixed.
  - *Inline formatting.* Formatting tags are removed before a paper is parsed, because the parser was returning titles with italics glued and out of order. Subscripts in Crossref titles, PubMed's bracketed subscripts and entity-encoded markup are normalised. Two of these were found the hard way: a first trial of the 0.8 threshold flagged a correct DOI (PMC6480199 reference 25, "UV/H2O2") until subscripts were read properly, and the threshold analysis first covered only PMID matches until that showed the DOI matches needed checking too.
  - *The title lists are not regenerated.* They were built and reviewed with the 0.7 threshold. The main list is unaffected (every title scored below 0.7). The near-neighbour set stays as the 26 titles rejected at 0.7.
  - *Effect on the development set, measured in a scratch copy before this was committed:* 1,357 resolved, 3 `wrong_identifier` (each with the correct paper found), 0 `not_found`, 143 not checked; 40 of 40 injected faults; 8 of 8 near-neighbour faults. One limit remains visible: a wrong-DOI fault whose real paper Crossref's search does not return comes back `not_found`, flagged but with the less precise label. Development run 2, made from the committed code, is the record of this state.

- **28 November 2026, development run 2 and the freeze ("Procedure" step 4).**
  - *Development run 2* is `benchmark/results/references-development-run2.json`, made from commit `940bf13` with no uncommitted changes. 30 papers, 1,503 references: 1,357 resolved, 3 `wrong_identifier`, 0 `not_found`, 143 not checked (141 no identifier, 2 no title). Coverage 1,360 of 1,503. 40 of 40 injected faults and 8 of 8 near-neighbour faults returned the expected status. No lookup failed. These are development figures: they were used to change the tool, so they are not a measure of it and are not to be quoted as one.
  - *Frozen.* The code under test is `src/` as at commit `940bf13df1885dfd42ca8d392c20085580203842`: `TITLE_MATCH_THRESHOLD` 0.8, `TEXT_COVERAGE_THRESHOLD` 0.8, `SEARCH_MATCH_THRESHOLD` 0.9, 10 search results. From this entry on, nothing under `src/` and nothing in `benchmark/references/run.mjs`, the sample or the title lists changes until held-out run 1 has been made and committed. The commit that adds this entry changes only files under `benchmark/` and is tagged `references-benchmark-freeze`. The held-out results file records the commit it ran on and whether the working tree was clean.
  - *What happens next.* Held-out run 1, once: 70 papers, 200 injected faults, 18 near-neighbour faults. Then adjudication of its flags and the audit of 100 `resolved` references. A second held-out run on a later day is for the repeatability and lookup-failure figures only.

- **28 November 2026, held-out run 1, its adjudication and its audit.**
  - *The run.* `benchmark/results/references-held-out-run1.json`, made once from commit `1c68f03` (the freeze commit; `src/` identical to `940bf13`) with a clean working tree and not resumed. 70 papers, 3,514 references: 3,206 resolved, 3 `wrong_identifier`, 4 `not_found`, 301 not checked (297 no identifier, 3 DOI registered outside Crossref, 1 no title). 197 of 200 injected faults and 18 of 18 near-neighbour faults returned the expected status.
  - *How the labels were recorded.* Nick Lamb adjudicated all seven flags and audited all 100 drawn `resolved` references on 28 November 2026. He gave his labels and evidence in conversation with Claude, which entered them in the two sheets word for word in substance (`references-held-out-run1-flags.csv`, `references-held-out-run1-audit.csv`). For the audit he reported the one row that was not the same work (A003) and eight rows with minor discrepancies he judged to be the same work; the other rows were marked Y on his statement that all 100 had been read.
  - *One label depended on a check.* For PMC8541095 reference 5 the adjudicator found the paper and the DOI printed on it, and ruled B if that DOI resolves at doi.org, otherwise A. doi.org's registration-agency service reported "DOI does not exist" for it on 28 November 2026 (the prefix 10.6052 is assigned to ISTIC), so it is recorded as A.
  - *Flags.* Five A (the work exists; the identifier as printed is wrong or unregistered), two B (the work exists and the identifier is correct: a DOI printed with a typographic hyphen, and a truncated title that scored under the 0.8 threshold against a PubMed title containing a trademark sign), no C, no D.
  - *Adjudicated metrics* (`references-held-out-run1-adjudicated.json`, from `benchmark/references/adjudicated.mjs`): identifier precision 5 of 7; non-existence precision 0 of 4; tool error rate 2 of 3,213 checked references; wrong-match rate 1 of 100 audited.
  - *Deviation: a single adjudicator, with labels proposed in advance.* Before the adjudicator labelled the flags, Claude had given him its own first reading of them (five likely identifier errors, two likely tool errors). His labels agree with that reading, so they are not independent of it. No second annotator has labelled any flag.
  - *Still to do.* Held-out run 2, on a later day, for the repeatability and lookup-failure figures.

- **29 November 2026, held-out run 2 (repeatability and lookup failures only; run 1 remains the result).**
  - *The run.* `benchmark/results/references-held-out-run2.json`, made the day after run 1, from commit `18b4c7a` with a clean working tree and not resumed. The three commits between run 1 (`1c68f03`) and run 2 changed only files under `benchmark/` and three script entries in `package.json` (the run 1 results, the audit script and sheet, the adjudication). Nothing under `src/`, the runner, the sample or the title lists changed, so both runs tested the same code on the same papers.
  - *Control set.* All 3,514 references returned the same status in both runs, and the same match route, not-checked reason, retraction flag and suggested paper. References whose status differs: 0 of 3,514.
  - *Injected faults.* The same 218 faults were built in both runs. 217 returned the same status. One differed: F094 (type 2) was `not_checked` in run 1 because a Crossref or doi.org lookup did not answer, and `not_found`, the expected status, in run 2. Run 2 detection was therefore 198 of 200 against 197 of 200 in run 1. The two type 4 faults missed in run 1 (F032, F184) were missed again in the same way.
  - *Lookup failures.* Control references: 0 of 3,514 in each run. Injected faults: 1 of 218 in run 1, 0 of 218 in run 2.
  - *Reading.* The tool's output was fully repeatable on the control papers. The only run-to-run difference came from one upstream lookup failing, which the tool reported as `not_checked` as designed. The reported detection rate stays 197 of 200, from run 1.

- **29 November 2026, the code under test was changed after the held-out runs, and a regression check was defined (written before the check was run).**
  - *What changed.* Commit `66cb43b` fixes the two tool errors that the adjudication of held-out run 1 labelled B. (1) `normaliseDoi` reads typographic hyphens and dashes (U+2010 to U+2015, the minus sign, the small and full-width forms) as the plain hyphen. (2) `titleTokens` removes the signs ™, ® and ℠, and the superscript spellings `<sup>TM</sup>` and `<sup>SM</sup>`, before words are compared, so that "PedsQL™" is the word "pedsql". No threshold changed. The same commit changes how `get_abstract`, `get_full_text` and `format_citation` parse inline formatting; `check_references` does not use that code and still parses with `parseArticleXml`.
  - *What this does to the phase 1 figures.* Nothing. Every figure in `REFERENCES-RESULTS.md` is from the code frozen at `940bf13`, released as 2.10.3, and stays attached to that version. The two fixes were made on the evidence of the held-out set, so that set is no longer held out for the changed code, and no figure from it is to be restated for the changed code. In particular the seven flags are not to be reported as five.
  - *What the fixes could do.* The hyphen fix changes which string is looked up. The trademark fix removes a word from some titles, which can only raise or leave unchanged the similarity of a pair that differ by that word, so it makes matching very slightly more lenient. The risk to check is that an injected fault which was caught now passes as `resolved`, or that a search hit which was rejected is now offered.
  - *The regression check.* `benchmark/references/regression.mjs`, run once from a commit with a clean working tree, against held-out run 1 as the baseline. It checks again the 218 injected faults stored in the run 1 results file, exactly as stored (they are not rebuilt: two more `resolved` control references would change the pool and so the draw). It then fetches, parses and checks again all 70 control papers and compares each reference's status with run 1. It writes `benchmark/results/references-regression-<commit>.json`, marked `registered_run: false`.
  - *What is expected.* Injected faults: every fault returns the status it returned in run 1, apart from differences where a lookup did not answer in either run (F094 in run 1). Control: two references change, both to `resolved`: PMC7882979 reference 26 (the hyphen) and PMC4897905 reference 18 (the trademark sign). Any other change of status is listed in the results file and examined before the change is merged. A fault or a rejected search hit that now passes is a reason to change the fix, not to accept the result.
  - *Status of the check.* It is a regression check and not a benchmark run. Its counts are not benchmark figures and are not published as such.
  - *Phase 2.* If Set 3 is run on the changed code, the amendment that adds Set 3 names the commit.

- **29 November 2026, result of the regression check (not a benchmark run).**
  - *The check.* `benchmark/results/references-regression-888dc56.json`, made once from commit `888dc56` with a clean working tree, against held-out run 1. `src/` at `888dc56` is the code of commit `66cb43b`.
  - *Injected faults.* All 218 stored faults were checked again. 217 returned the status they returned in run 1. The other is F094, which was `not_checked` in run 1 because a lookup did not answer and is `not_found`, the expected status, here; held-out run 2 showed the same. No fault that was caught now passes: the two type 4 faults missed in run 1 are missed again, and all 18 near-neighbour faults are still `not_found`.
  - *Control papers.* All 70 papers were fetched and parsed again, giving the same 3,514 references. 3,512 returned the status they returned in run 1. The two that changed are the two the entry above expected, both now `resolved`: PMC7882979 reference 26 (by its DOI) and PMC4897905 reference 18 (by its PMID). No other reference changed status and no lookup failed.
  - *Reading.* The fixes did what they were meant to do and changed nothing else on this set. This is not evidence about papers outside it: the set is the one the fixes were made on. The phase 1 figures are unchanged and stay attached to 2.10.3.
