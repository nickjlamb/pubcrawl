# `check_references` benchmark: results

Held-out run of 28 November 2026, on PubCrawl commit `1c68f03`. The method was
registered before any run in [REFERENCES-PROTOCOL.md](REFERENCES-PROTOCOL.md), which
also logs every departure from it. Every figure below can be recomputed from the
files listed at the end.

## What this shows, and what it does not

`check_references` reads the reference list of a paper in PubMed Central, looks up
each reference's PMID and DOI, and says whether the record found is the work that
was cited.

**It shows** that on 70 papers the tool had never seen:

- it could check 91% of references, and flagged 2 in every 1,000;
- when it flagged a reference, the identifier printed in the paper really was wrong
  or unregistered in 5 cases of 7, and the tool was wrong in the other 2;
- it returned the expected status for 197 of 200 references that had been
  deliberately corrupted;
- a repeat run the next day gave the same status for all 3,514 references.

**It does not show** that the tool finds fabricated references in real papers.
The control papers were published from 2015 to 2021, before AI writing tools, and
none of the references it flagged turned out not to exist. The test of real
fabricated references (phase 2 of the protocol) has not been run. And a fabricated
reference with no PMID or DOI is outside what this version checks at all.

## Headline figures

All from held-out run 1. Intervals are Wilson 95%.

| Metric | Result | 95% CI |
|---|---|---|
| Coverage (references the tool could check) | 3,213 of 3,514 (91.4%) | 90.5 to 92.3% |
| Flag rate | 7 of 3,514 (2.0 per 1,000) | 1.0 to 4.1 per 1,000 |
| Papers with at least one flag | 5 of 70 (7.1%) | 3.1 to 15.7% |
| Identifier precision (a flag means the printed identifier is wrong) | 5 of 7 (71%) | 36 to 92% |
| Non-existence precision (`not_found` means the work does not exist) | 0 of 4 (0%) | 0 to 49% |
| Tool error rate (flags on references that were fine) | 2 of 3,213 checked (0.6 per 1,000) | 0.2 to 2.3 per 1,000 |
| Wrong-match rate (`resolved`, but to a different work) | 1 of 100 audited (1.0%) | 0.2 to 5.5% |
| Injected faults returned with the expected status | 197 of 200 (98.5%) | 95.7 to 99.5% |
| Near-neighbour faults returned with the expected status | 18 of 18 (100%) | 82.4 to 100% |
| References whose status changed between two runs | 0 of 3,514 | |

Two cautions on reading these. Seven flags cannot pin a precision down, which is
why those intervals are wide. And `not_found` did not once mean "this paper does not
exist" here: in papers of this period it meant a broken identifier every time.

## What was tested

- **Control papers.** 100 PMC papers drawn at random with a fixed seed: published
  2015 to 2021, research or review articles, at least 10 references. The first 30
  drawn were used to develop the tool, the next 70 were held out and run once. The
  held-out set is 65 research articles and 5 reviews, with 3,514 references.
- **Injected faults.** 200 real references from the held-out papers, each corrupted
  in one of four fixed ways (50 each), so the right answer is known. Three types
  put an invented title on a reference with an unregistered DOI, another paper's
  DOI, or another paper's PMID. The fourth keeps the real title and gives it another
  paper's DOI.
- **Near-neighbour faults.** 18 invented titles that sit close to a real title, each
  with an unregistered DOI. These are the cases most likely to fool a title matcher.
- **Human judgement.** Every flag was labelled by hand, and 100 `resolved`
  references drawn at random were audited by hand.

No model is involved at any point: the tool, the runner and the scoring are
deterministic.

## Control papers

| Status | References |
|---|---|
| `resolved` | 3,206 |
| `wrong_identifier` | 3 |
| `not_found` | 4 |
| `not_checked` | 301 |

Of the 3,206 resolved, 3,025 were confirmed through a PMID and 181 through a DOI.
Eleven were confirmed on year, first author and volume or page, because the title
differed or the citation had none.

**Why 301 could not be checked.** 297 had no PMID or DOI (119 books, 80 journal
articles, 76 of type "other", the rest web pages and conference papers). Three had
a DOI registered outside Crossref, whose title could not be compared. One cited
without a title and could not be confirmed. Twenty-one of the 70 papers had every
reference checked; in the least covered paper, 64% of references were not.

No lookup failed in the control set.

### The seven flags

Each was checked by hand and given one label: **A**, the work exists and the
identifier as printed is wrong or unregistered; **B**, the work exists and the
identifier is correct, so the tool was wrong; **C**, the work could not be found
anywhere; **D**, cannot tell.

| Paper, reference | Tool said | Label | What was found |
|---|---|---|---|
| PMC8065821, 47 | `not_found` | A | Real paper. The DOI uses an unregistered prefix. |
| PMC8541095, 5 | `not_found` | A | Real paper. The DOI printed on the article does not exist at doi.org. |
| PMC7882979, 64 | `not_found` | A | Real paper. The DOI is built from a JSTOR ID and is not registered. |
| PMC4897905, 18 | `not_found` | B | Real paper, correct PMID and DOI. The citing paper shortened the title. |
| PMC5984385, 36 | `wrong_identifier` | A | Real paper. The printed DOI is wrong; the tool found the right one. |
| PMC7882979, 22 | `wrong_identifier` | A | Real paper. The printed DOI is another paper's; the tool found the right one. |
| PMC7882979, 26 | `wrong_identifier` | B | Real paper, correct DOI, printed with a typographic hyphen. |

Five A, two B, no C, no D.

**The two tool errors, and their causes.**

- *A typographic hyphen in a DOI.* The paper prints the DOI with a Unicode hyphen
  (U+2010). The tool looked that string up as it stood, found nothing, then found
  the same DOI with a plain hyphen through its title search and reported the
  printed one as wrong.
- *A shortened title against a trademark sign.* The paper cites "Utility Scores
  from the PedsQL Generic Core Scales"; the record is "Mapping EQ-5D utility scores
  from the PedsQL™ generic core scales". The trademark sign is read as part of the
  word, which pulled the match to about 0.74, under the 0.8 threshold. This
  reference would have passed at the earlier threshold of 0.7 (see "What changed
  during development").

Neither has been fixed. The tool was frozen for the benchmark, and both are recorded
here as found.

### Audit of `resolved`

100 of the 3,206 resolved references were drawn at random and each was compared by
hand with the record its identifier points to: 97 matched by PMID, 3 by DOI.

- 99 were the cited work. Eight of those had a small discrepancy in year, author or
  title (an online-first year against a print year, a typo in the citing paper, or
  an artefact of how the citation was parsed).
- 1 was not: a reference to the 1995 manual for the Depression Anxiety Stress
  Scales carries a DOI that resolves to a database record for the scales
  themselves. The titles match; the works differ.

Wrong-match rate: 1 of 100 (95% CI 0.2 to 5.5%).

## Injected faults

| Fault | Expected | Returned as expected | 95% CI |
|---|---|---|---|
| 1. Invented title, unregistered DOI | `not_found` | 50 of 50 | 92.9 to 100% |
| 2. Invented title, another paper's DOI | `not_found` | 49 of 50 | 89.5 to 99.7% |
| 3. Invented title, another paper's PMID | `not_found` | 50 of 50 | 92.9 to 100% |
| 4. Real title, another paper's DOI | `wrong_identifier` | 48 of 50 | 86.5 to 98.9% |
| All four | | 197 of 200 (98.5%) | 95.7 to 99.5% |

The three that did not return the expected status:

- One type 2 fault came back `not_checked`, because a Crossref or doi.org lookup did
  not answer. The tool reported that it could not check, which is the designed
  behaviour. In the repeat run the lookup answered and the fault came back
  `not_found`.
- Two type 4 faults came back `not_found` instead of `wrong_identifier`. The tool saw
  that the DOI was another paper's, but Crossref's search did not return the real
  paper for its own title, so the tool could not say where the work is. One is a
  1990s journal article, the other a US government data brief. Both references were
  still flagged; they got the less precise label. Both were missed the same way in
  the repeat run.

**Near-neighbour faults: 18 of 18** returned `not_found` (95% CI 82.4 to 100%). None
was matched to the real paper it resembles.

What the injected set can and cannot say: a deliberately wrong identifier is caught
almost every time, and an invented title is not mistaken for a real one. It is a
test of the tool's logic on faults of a known shape. It is not a sample of how
references go wrong in practice.

## Repeatability

Run 2 was made on 29 November 2026, the day after run 1, on commit `18b4c7a`. The
commits between the two changed only benchmark files; the tool, the runner, the
papers and the faults were the same.

- Control: 0 of 3,514 references changed status, match route, not-checked reason,
  retraction flag or suggested paper.
- Injected: 217 of 218 faults returned the same status. The one that differed is
  the failed lookup described above.
- Lookup failures: none in 3,514 control references in either run; 1 of 218 faults
  in run 1, none in run 2.

Run 1 is the result. Run 2 was pre-registered for these figures only.

## A side finding: retracted work in reference lists

The tool also reports when PubMed marks a cited article as retracted. In the 70
held-out papers, 7 cited articles have since been retracted and 1 carries an
expression of concern, across 6 papers. One paper cites three of them. This was not
a registered metric and nothing was done to verify it beyond PubMed's own record.

## What changed during development

The tool was changed between its first release and the freeze, on the evidence of
the 30 development papers and a three-paper trial of the runner. The held-out
figures above are for the tool after these changes. Each is in the protocol log
with its evidence.

- **Citations with no title** are reported as `not_checked`, not `not_found`. Some
  journal styles cite with authors, journal, year and page only.
- **A paper found by title search must match at 0.9**, with no credit for a short
  title contained in a longer one. In the first development run, 6 of 8
  near-neighbour faults were matched to a different real paper. After the change,
  8 of 8 were not.
- **The identifier threshold went from 0.7 to 0.8.** Among 1,358 development
  references confirmed by identifier, one scored between 0.7 and 0.8, and it was a
  wrong match to a sister paper. This rested on one case. In the held-out set it
  contributed to one of the two tool errors.
- **Parsing fixes**: book titles in PubMed, titles with italics, subscripts and
  encoded markup, and ten search results instead of three.

Two development figures are worth stating, with the warning that they were used to
tune the tool and are not a measure of it: development run 2 returned the expected
status for 40 of 40 injected faults and 8 of 8 near-neighbour faults.

## Limits

- **Pre-2022 papers.** The control set says how the tool behaves on reference lists
  written without AI tools. It says nothing about how often it finds fabricated
  references, because there were none to find among its flags.
- **Identifiers only.** A reference with no PMID or DOI is not checked. That was
  8.5% of held-out references (297 of 3,514). A fabricated reference with no
  identifier is invisible to this version.
- **PMC only.** The tool reads reference lists from PMC's XML. Papers outside PMC,
  and PMC records without a reference list in the XML, cannot be checked.
- **One adjudicator, not independent.** One person labelled the flags and audited
  the sample. Before he labelled the flags he had been shown a first reading of
  them, and his labels agree with it. No second person has labelled anything, so
  there is no agreement figure.
- **Few flags.** Seven flags give wide intervals for both precisions.
- **Few reviews.** The held-out set has 5 review articles, too few to say anything
  about reviews separately.
- **Synthetic faults.** The injected faults have four fixed shapes, are built from
  references the tool had already resolved, and use titles written for the purpose.
  Real errors and real fabrications may look different.
- **Title lists not regenerated.** The invented and near-neighbour titles were
  built and reviewed when the threshold was 0.7. Of 216 written, 26 scored 0.7 or
  higher against a real title and became the near-neighbour set.
- **Upstream services.** Results depend on PubMed, Crossref and doi.org answering.
  A failed lookup is reported as `not_checked`, never as a verdict.

## What is next

- Fix the two tool errors: normalise typographic hyphens in DOIs, and stop a
  trademark sign from joining a word. *Done in 2.10.4.* Every figure in this file
  is from the code released as 2.10.3 and is unchanged; the fixes and the
  regression check made after them are in the protocol's deviations log.
- Phase 2: a set of PMC papers with documented fabricated references, to measure
  what share of real fabricated references carry an identifier and are caught.
- A second annotator on the flags, for an agreement figure.
- About 20 hand-verified references from this run as a weekly regression check.

## Reproducing the figures

```bash
npm run build
npm run bench:refs:adjudicated     # recompute the adjudicated metrics from the two sheets
```

The runs themselves are made once and the runner refuses to overwrite them. To make
a fresh run of your own, give it another run number:

```bash
npm run bench:refs -- --set held-out --run 3
```

| File | What it holds |
|---|---|
| `REFERENCES-PROTOCOL.md` | The registered method and the log of every departure from it |
| `cases/references-control-sample.json` | The 100 papers, every draw and why it was kept or skipped |
| `cases/references-invented-titles.json` | The 180 invented titles and their absence checks |
| `cases/references-near-neighbour-titles.json` | The 26 near-neighbour titles and the real titles they resemble |
| `results/references-held-out-run1.json` | Every reference, every fault and what came back |
| `results/references-held-out-run1-flags.csv` | The seven flags with their labels and evidence |
| `results/references-held-out-run1-audit.csv` | The 100 audited references with their verdicts |
| `results/references-held-out-run1-adjudicated.json` | The adjudicated metrics |
| `results/references-held-out-run2.json` | The repeat run |
| `results/references-development-run1.json`, `-run2.json` | The development runs, before and after the changes |
