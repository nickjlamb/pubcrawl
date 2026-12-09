---
name: verify-reference-list
description: Check a published paper's reference list with PubCrawl's check_references tool and report the results without overstating them. Use when asked to audit, verify or QC the references of a paper that is in PubMed Central, or to find retracted or mis-cited references.
license: MIT
compatibility: Requires the PubCrawl MCP server (check_references, get_abstract, search_pubmed, search_europepmc).
---

# Verify a reference list

`check_references` looks up each reference's PMID and DOI in PubMed and Crossref,
decides whether the record found is the work cited, and flags cited articles that
PubMed marks as retracted. Its verdicts are deliberately cautious. Report them at
the strength the tool gives them, no stronger.

## Steps

1. **Identify the paper.** The tool needs a PMID or PMCID for a paper that is in
   PubMed Central. If the user has a draft manuscript or a reference list that is
   not in PMC, this tool cannot read it: say so, and offer to check individual
   references with `search_pubmed` or `search_europepmc` instead.

2. **Run the check.** Call `check_references`. Leave `include` as `flagged`
   unless the user wants a full audit, then use `all`.

3. **Report the paper's own status first.** If the paper itself has
   `retracted: true` or a `warning`, lead with that. `retracted: null` means its
   status could not be checked; say so rather than calling it clean.

4. **Give the counts** from `summary` as the tool returns them: resolved,
   wrong_identifier, not_found, not_checked, and retracted_references.

5. **Explain each flagged reference by status:**
   - **Retracted reference** (`retracted: true`, or a `warning`): list these
     first and quote the warning. Citing a retracted paper is the most serious
     finding the check produces.
   - **wrong_identifier**: the cited work exists, but the PMID or DOI points to
     something else. Give what the identifier actually points to (`issues`) and
     the correct record the tool found (`found`), as a suggested correction.
   - **not_found**: no matching record was found for the reference as cited.
     This is a prompt to check by hand, **not evidence that the reference was
     fabricated**. Books, reports, conference abstracts, non-English journals and
     typing errors fail for ordinary reasons. Never describe a not_found reference
     as fake, fabricated, invented or hallucinated. Before handing it to the user,
     you may try one `search_pubmed` or `search_europepmc` query on a distinctive
     part of its title.
   - **not_checked**: the reference was not verified. It is not a clean result.
     Group these by `not_checked_reason`:
     - `no_identifier`: the citation has no PMID or DOI to look up;
     - `no_title`: the citation has no title to match on;
     - `doi_outside_crossref`: the DOI is registered with another agency;
     - `lookup_failed`: a source did not answer; running the check again later
       may resolve these;
     - `lookup_limit`: the list needed more lookups than one call allows, so
       the rest were not checked. Say the check is partial.

6. **`retracted: null` on a reference** means its retraction status was not
   checked (it did not resolve through PubMed). Do not count it as not retracted.

## Reporting

Lead with retractions, then wrong identifiers with their corrections, then
not_found references to check by hand, then the not_checked count and reasons.
Quote each citation as the tool gives it so the user can find it in the paper.
End with the tool's own caveat in plain words: flagged references need a person
to check them, and unflagged ones were matched by identifier and title, not read.
