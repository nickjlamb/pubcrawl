# Phase 2 (Set 3): candidate cases

Working list from the search on 29 November 2026. This is not the protocol amendment and nothing here is a benchmark figure. No reference below has been hand-verified yet (step 2), and `check_references` has not been run on any of these papers.

## 1. The Lancet audit list

Topaz et al., Lancet 2026 (doi 10.1016/S0140-6736(26)00603-3, PMID 42107362): 4,046 references in 2,810 PMC Open Access papers.

- **The list is not public.** The paper's statement (full text read): "Case-level data identifying individual papers and authors are available to editors and to researchers who can demonstrate appropriate safeguards and are not publicly released." Nick asked Maxim Topaz for the list, or a sample, by LinkedIn message on 29 November 2026. No reply yet.
- The appendix (read 29 November) names four papers and one reference in each; see group A2 below. It also says references with "a PubMed identifier or a digital object identifier" were retained, where the letter says PMID only.
- Appendix table A3-1: of the 2,810 papers, 2 were retracted (neither for references) and 43 had an erratum (none about the references). So the audit's papers and the papers in section 2 below are almost entirely different populations.
- One paper is named in the letter itself: Frontiers in Oncology, doi 10.3389/fonc.2025.1613772 (PMC12591951), "18 (60%) fabricated references of 30 verified". The letter does not say which 18. PMC's list has 33 references, 30 with a PMID. Frontiers posted an expression of concern (PMC13365901) that names no references; its investigation is open.
- Contact: mt3315@cumc.columbia.edu (corresponding author).

Two limits if the list is obtained:

1. **It is selected on having a PMID.** The audit only examined references with a PMID (77% of all references) and flagged them by comparing the cited title with the record the identifier points to, which is close to what `check_references` does. A Set 3 built from it cannot answer measure 1 (what share of fabricated references carry an identifier: it would be 100% by construction) and would flatter measure 2.
2. **Its label is a pipeline classification.** Reported precision is 91% (500 entries, three masked reviewers, Fleiss' kappa 0.71); recall was not estimated. Each reference would still need hand verification, as the protocol already requires.

## 2. Retraction and correction notices in PMC

Two Europe PMC full-text searches of notices for wording about non-existent or unverifiable references. The first (retractions, corrections and expressions of concern, 2023 to 2026) gave 61 notices. The second (retractions and expressions of concern only, 2019 to 2026, 27 phrasings) gave 174 more, of which 27 were about references. All were read.

**Finding that shapes the set:** when a paper is *corrected*, PMC serves the corrected reference list, so the fabricated references are gone and the tool cannot be tested on them. Checked in four cases (Sensors PMC13667623, Plants PMC12252403, Applied Microscopy PMC12862032, Evolution Letters PMC12676461). Only *retracted* papers keep the list as published.

### A. Meet the protocol as written (notice names the references; paper retracted; original list in PMC)

| # | Paper (PMCID) | Notice (PMCID) | References named as non-existent or unverifiable | With a PMID or DOI |
|---|---|---|---|---|
| 1 | BMC Nursing 2025;24:252 (PMC11884053) | PMC13602740 | 5, 12, 16, 47, 48 "could not be confirmed as existing publications" | 0 of 5 |
| 2 | BMC Geriatrics, levothyroxine review (PMC13169851) | PMC13673679 | 3, 19, 21, 24–27 "could not be verified in bibliographic databases" | 7 of 7 (DOI) |
| 3 | Scientific Reports, perineal wound care, Ethiopia (PMC12227715) | PMC12886910 | 1, 3–6, 12, 13, 16, 17, 21, 38, 39, 43, 47–50 | 0 of 17 (no identifiers anywhere in the list) |
| 4 | Scientific Reports 2023, maintenance strategy (PMC10511507) | PMC13125298 | 58–62 "do not exist" | 0 of 5 |
| 5 | Cancer Control 2025, breast cancer care in LMICs (PMC12441264) | PMC13379658 | 9 citations quoted in the notice (refs 12, 13, 24, 34–38, 41) | 0 of 9 |
| 6 | Scientific Reports 2021, soil fungi (PMC8361149) | PMC13249934 | 3, 6, 7, 19–22, 26, 30, 32 "could not be confirmed to exist" | 0 of 10 |
| 7 | Scientific Reports 2026, mitoxantrone indices (PMC12960669) | PMC13212660 | 43–47, 49, 50 "unable to verify the sources" | 0 of 7 |
| 8 | Scientific Reports 2025, breast cancer drug indices (PMC12365213) | PMC13216341 | 31–35, 37–43 "unable to verify the sources" | 1 of 12 (DOI, ref 38) |
| 9 | PLOS Negl Trop Dis 2025, helminth models (PMC12273989) | PMC13657287 | 2, 9–13, 15 "could not be retrieved" | 0 of 7 |
| 10 | Trop Anim Health Prod 2025;57:126, crocodile leather (PMC11919994) | PMC12534239 | six named by author and year (refs 5, 11, 14, 16, 19, 20) | 0 of 6 |
| 11 | PLOS One 2022, agricultural insurance (PMC9551628) | PMC12220980 | 23 references "unable to verify" | 0 of 23 |
| 12 | Langenbeck's Arch Surg 2025;410:290 (PMC12504337), expression of concern, not retracted | PMC13249903 | 25, 26 "unable to verify the source" | 0 of 2 |

Notes:
- Paper 11 is weak: the author says the sources are old, withdrawn or translated from Chinese, and the paper is from 2022. Unverifiable is not the same as non-existent. Papers 6 and 11 pre-date AI writing tools.
- Papers 7 and 8 share authors and reuse the same invented references with the drug name swapped.
- Paper 10, ref 6 gives a PubMed URL (pubmed.ncbi.nlm.nih.gov/32112345) in the text with no tagged PMID. The notice says the link does not match the title. `check_references` does not read identifiers from URLs in free text, so this would be `not_checked`.
- Papers 4, 6, 7, 8 and 11 are not biomedical.
- Paper 1's notice also lists refs 4, 6, 7, 13, 15 and 53 as "incorrect and unverifiable". All six carry a DOI and PMID. They look like real papers with wrong details, a different category from non-existent; decide in the amendment whether they are in scope.
- Paper 3, ref 4 is a WHO document that probably exists. Hand verification will settle it.
- Paper 4 is engineering, not biomedical, and from 2023.
- **Early signal, not a result:** 110 named references in twelve papers, of which 8 carry an identifier (7 in paper 2, 1 in paper 8). If that holds after verification, measure 1 will be low and measure 2 will rest on very few references.

### A2. Named in a published audit (Lancet appendix, pp 2 and 5–6)

All four papers are in PMC with the reference as the appendix describes it (checked 29 November). Each named reference carries a PMID and a DOI that point to an unrelated real paper, which is fault type 3 of Set 2 occurring in the wild.

| # | Paper (PMCID) | Named reference | Identifiers on it |
|---|---|---|---|
| 13 | Int Arch Occup Environ Health 2025, construction injuries in Qatar (PMC11972227) | 14, "Impact of enhanced safety protocols on ICU admissions in the construction industry", Doe and Smith | PMID 36730737, two DOIs |
| 14 | Diagnostics 2025, degenerative joint disease (PMC12154452) | 90, "A Protocol for the Use of DMM/PTX-Induced Mouse Models..." | PMID 34767311, DOI |
| 15 | Frontiers in Immunology 2026, nociplastic pain (PMC12886048) | 146, "Microglial Modulation via Cannabinoid Receptor 2..." | PMID 36813155, DOI |
| 16 | Frontiers in Oncology 2025 (PMC12591951) | 6, "Comparative outcomes of Bricker versus Wallace ureteroenteric anastomosis: a systematic review" (figure A1) | PMID 31651306, DOI |

Notes:
- Only one reference per paper is documented. Paper 13 also has refs 13 and 55 by "Doe" and "Smith" with DOIs on the prefixes 10.5678 and 10.1234, and paper 16 has 17 more that the audit counted but did not name. Using those means identifying them by hand.
- Paper 15's PMC record now carries a retraction link. The notice has not been read; it may name more references.
- The audit's label is "suspected fabricated", precision 91%. Hand verification still applies.

### B. Retracted for non-existent references, but the notice does not say which

Usable only if the amendment allows the references to be identified by hand, which is a departure from "publicly documented".

| Paper | Notice wording |
|---|---|
| J Clin Med 2024;13:381 (PMC10816299) | "significant number of inaccurate and non-existent references" |
| Foods 2025;14:2810 (PMC12386098) | "significant number of non-existent references" |
| Sensors 2023;23:6938 (PMC10422534) | same |
| IJERPH 2024;21:990 (PMC11353921) | same |
| Animals 2023;13:1240 (PMC10093174) | "a number of non-existent references" |
| Brain Sciences 2025;15:1022 | same; original not found in PMC |
| Experimental Physiology, "Surgery in space" (PMC13394975) | "12 out of 23 citations could not be substantiated" |
| Dig Dis Sci 2025;70:2947 | "multiple references could not be verified" |
| PNAS commentary, doi 10.1073/pnas.2520203122 | "unverifiable references" (Copilot-formatted list) |
| Sci Rep, doi 10.1038/s41598-025-23686-5 and 10.1038/s41598-025-00873-y | "inclusion of non-existent references" |
| Food Sci Nutr, doi 10.1002/fsn3.70062 | "significant number of references ... incorrect or nonexistent" |
| J Cosmet Dermatol (notice PMC13111970) | "invalid or non-existent" |
| Frontiers in Medicine, doi 10.3389/fmed.2025.1630824 | "non-existent or irrelevant citations" |
| Cureus, doi 10.7759/cureus.104493 | "several references could not be located as printed" |
| PLOS One 2024, blended learning (PMC10911596) | "unable to verify 18 of the 76 cited references" |
| Biology 2024;13:515 (PMC11273689) | "several unverifiable citations" |
| Sensors 2025;25:1339 (PMC11902741) | "unable to verify the sources of a significant number of references" |
| Psychol Res Behav Manag 2025;18:1181 (PMC12105639) | "many references ... incorrect information or could not be found" |
| Frontiers in Oncology (PMC12591951), not retracted | Lancet letter: 18 of 30 fabricated; 30 of its 33 references carry a PMID |

PMC presence of the originals in rows 8 to 14 is not yet confirmed.

### C. Named in a correction, but PMC now holds the corrected list (not usable through PMC)

Sensors 2026;26:6075 (refs 1, 7, 16, 17, 21, 26); Plants 2025;14:1977 (refs 12, 17, 24); Applied Microscopy 56:3 (three named); Evolution Letters 9:628 (one named); Chiropractic & Manual Therapies 33:45 and doi 10.1186/s12998-025-00590-3 (ChatGPT-formatted lists, full table of incorrect and correct references; PMC copy not checked); three Frontiers corrections (PMC12827583, PMC13563044, PMC12444660; not checked); PLOS One, silver carp (PMC12013886; four unnamed, original only as a supplementary PDF).

These notices quote the fabricated references in full, so they could serve a later version of the tool that takes a pasted reference list.

## 3. Where this leaves Set 3

- Groups A and A2 give 16 papers that meet the protocol as written (12 from notices, 4 from the audit's appendix). Dropping the weak ones (paper 11, and paper 12 if an expression of concern does not count) leaves 14.
- Named references with an identifier: about 8 of 110 from the notices, plus 4 of 4 from the appendix. Measure 2 (the catch rate) would rest on about 12 references, 7 of them from one paper.
- The two sources are biased in opposite directions. Editors' notices are prompted by readers who could not find a reference, which favours references with no identifier. The Topaz audit only looked at references with a PMID. Neither gives an unbiased share; reporting them as two separate strata, each with its selection stated, is the honest design.
- For a usable catch rate, the identifier-bearing cases have to come from the Topaz list, the Frontiers in Oncology paper (18 of 30, to be identified by hand), or group B.
- Not yet searched: the Retraction Watch Database (a file download, reason codes for referencing concerns), PubPeer, and publisher sites for notices that are not in PMC.
- Whichever is chosen goes in the dated amendment before the run, with the commit under test.
