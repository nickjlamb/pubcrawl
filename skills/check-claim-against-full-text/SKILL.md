---
name: check-claim-against-full-text
description: Check whether a cited paper supports a claim, using the paper's full text from PubMed Central rather than its abstract. Use when asked to verify, QC or reference-check a statement, slide, or manuscript sentence against its source.
license: MIT
compatibility: Requires the PubCrawl MCP server (get_abstract, get_full_text, search_pubmed).
---

# Check a claim against the full text

Medical communications practice is to check a claim against the main text of the
source, not the abstract. Abstracts leave out subgroups, timepoints, denominators
and caveats, so a claim can match the abstract and still misstate the paper. Use
the full text wherever PubMed Central has it, and say plainly when it does not.

## Steps

1. **Pin down the paper.** Use the PMID, PMCID or DOI if one is given. Otherwise
   call `search_pubmed` with the title, first author and year, and confirm the
   hit on all three before going on. If two records fit, ask which one is meant.
   Never check a claim against a paper you have not identified with confidence.

2. **Check its status.** Call `get_abstract`. If `retracted` is `true`, or a
   `warning` is present (partial retraction, expression of concern), report it
   at the top of the answer whatever the claim turns out to be.

3. **Get the full text.** Call `get_full_text` with the PMID. For long papers,
   pass `sections` (for example `["Results"]`) once you know the section titles,
   rather than reading the whole article again.
   - If it reports that no PMC full text is available, fall back to the abstract
     from step 2, and label every verdict **checked against abstract only**. Ask
     the user for the PDF if the check matters.
   - If the user attaches the paper (a PDF or pasted text), check against that
     in the same way and say so. First confirm it is the published version:
     journal, year, volume and pages should match the PubMed record from step 2.
   - **Check it is the same version.** Compare the `title` from `get_full_text`
     with the PubMed title from step 2. PMC sometimes holds an earlier version
     (a preliminary report, preprint or author manuscript) whose numbers differ
     from the published paper. If the titles differ, say which version you
     checked, and treat any number that differs from the published abstract as
     a discrepancy to flag, not as support.
   - `retracted: null` in `get_full_text` means the status could not be checked,
     not that the paper is clean. Rely on step 2 for the status.

4. **Find the supporting passage.** Look in Results first, then the figure and
   table captions, then Methods for the population and endpoint definitions.
   Treat Introduction and Discussion with care: a statement there may be the
   authors citing someone else's work, in which case this paper is not the
   primary source and the claim should cite the original.

5. **Compare element by element.** A claim is supported only when every part
   matches:
   - the number itself, its unit, and its confidence interval or p value;
   - the population (whole trial, subgroup, or analysis set such as ITT or
     per-protocol);
   - the endpoint and whether it was primary, secondary or exploratory;
   - the comparator and the timepoint;
   - relative versus absolute effect (a 50% relative reduction is not a
     50-point drop);
   - the wording of certainty ("significant", "demonstrated", "associated
     with") against what the paper actually reports.

6. **Give a verdict for each claim:**
   - **Supported**: every element matches the text. A claim is Supported only
     when every element in step 5 was confirmed in the text you read. If the
     figure matches but an element cannot be confirmed (the denominator, the
     population, the timepoint), the verdict is **Partly supported**, naming the
     element left unconfirmed, even when the abstract is all you had.
   - **Partly supported**: the core finding matches but an element differs. Say
     which one, and give the wording the source would support.
   - **Not supported**: the paper does not contain the statement.
   - **Contradicted**: the paper reports something different.
   - **Cannot verify**: the data are not in the text PubCrawl returns. Note that
     `get_full_text` returns table and figure *captions*, not the cells or
     plotted values, so a number that sits only in a table body cannot be
     confirmed this way. Say so and ask for the PDF.

7. **When the paper disagrees with itself** (the abstract, Results text,
   tables or Discussion give different figures for the same result), do not
   pick one silently. Report every figure and where it appears, say which one
   the paper's own data support and why (for example, a table's counts that
   work out to one of the figures), and recommend which location to cite. The
   verdict is at best **Partly supported**, and the discrepancy goes in the
   notes.

## Reporting

Report each claim as: the claim, the reference, the verdict, the supporting text
quoted **verbatim** with the section it came from, and a note on any mismatch.
Never paraphrase inside the quote. Put any retraction or warning first. When the
user gives several claims from the same paper, fetch that paper once and check
them all against it.

Your verdict is decision support for a qualified reviewer, not a sign-off.
