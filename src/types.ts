import type { PublicationNotice } from "./lib/publication-status.js";

export interface PubMedArticle {
  pmid: string;
  title: string;
  /** True when the source marks the article as retracted. Always present. */
  retracted: boolean;
  /** Alert for a retraction, partial retraction or expression of concern. */
  warning?: string;
  /** Retraction, expression-of-concern and erratum notices about this article. */
  notices?: PublicationNotice[];
  authors: string[];
  journal: string;
  year: string;
  doi: string;
}

export interface EuropePmcArticle {
  id: string;
  source: string;
  pmid: string;
  pmcid: string;
  doi: string;
  title: string;
  /** True when the source marks the article as retracted. Always present. */
  retracted: boolean;
  /** Alert for a retraction, partial retraction or expression of concern. */
  warning?: string;
  /** Retraction, expression-of-concern and erratum notices about this article. */
  notices?: PublicationNotice[];
  authors: string[];
  journal: string;
  year: string;
  is_preprint: boolean;
  is_open_access: boolean;
  cited_by_count: number;
  has_full_text: boolean;
  abstract_snippet: string;
  url: string;
}

export interface AbstractSection {
  label: string;
  text: string;
}

export interface FullAbstract {
  pmid: string;
  title: string;
  /** True when the source marks the article as retracted. Always present. */
  retracted: boolean;
  /** Alert for a retraction, partial retraction or expression of concern. */
  warning?: string;
  /** Retraction, expression-of-concern and erratum notices about this article. */
  notices?: PublicationNotice[];
  authors: string[];
  journal: string;
  year: string;
  doi: string;
  volume: string;
  issue: string;
  pages: string;
  abstract_sections: AbstractSection[];
  keywords: string[];
  mesh_terms: string[];
  pmc_id: string;
}

export interface FullTextSection {
  title: string;
  content: string;
}

export interface FullTextResult {
  pmid: string;
  pmcid: string;
  title: string;
  /**
   * True when PubMed marks the article as retracted, false when it does not, and
   * null when the status could not be checked (no PMID for this PMC record, or the
   * PubMed lookup failed). Null is not a clean result.
   */
  retracted: boolean | null;
  /** Alert for a retraction, partial retraction or expression of concern. */
  warning?: string;
  /** Retraction, expression-of-concern and erratum notices about this article. */
  notices?: PublicationNotice[];
  sections: FullTextSection[];
  figure_captions: string[];
  table_captions: string[];
  reference_count: number;
}

export interface RelatedArticle extends PubMedArticle {
  relevance_score: number;
}

export interface CacheEntry<T> {
  value: T;
  timestamp: number;
  ttl: number;
}

// Drug labelling types

export interface LabelSection {
  code: string;
  title: string;
  content: string;
  /**
   * True when more of this section follows this page (content then ends with
   * an ellipsis). The text returned is verbatim but incomplete: absence of a
   * phrase from a truncated section proves nothing. Fetch the next page with
   * `offset: next_offset` on get_smpc / get_uspi.
   */
  truncated?: boolean;
  /** Length of the full section text (present when the section is paged). */
  total_chars?: number;
  /** Where this page starts in the full section (present when > 0). */
  offset?: number;
  /** Pass as `offset` to fetch the next page (present when truncated). */
  next_offset?: number;
}

export interface USPIResult {
  drug_name: string;
  setid: string;
  spl_version: string;
  published_date: string;
  sections: LabelSection[];
  dailymed_url: string;
}

export interface SmPCResult {
  drug_name: string;
  product_id: string;
  sections: LabelSection[];
  url: string;
}

/**
 * Whether a whole label was retrieved from its source. "unavailable" covers
 * both "no product under that name in this market" and "source unreachable" —
 * the shared engine returns null for either, so the note tells the caller
 * which follow-up to try rather than pretending to know.
 */
export type LabelAvailability = "ok" | "unavailable";

export interface LabelSourceStatus {
  status: LabelAvailability;
  /** Product name as the source lists it (null when unavailable). */
  product: string | null;
  /** Number of mapped sections the source returned. */
  sections_returned: number;
  /** Present when status is "unavailable": what it can and cannot mean. */
  note?: string;
}

export interface LabelComparison {
  topic: string;
  us_section: LabelSection | null;
  uk_section: LabelSection | null;
  /** Present when us_section is null: why (label unavailable vs section absent). */
  us_note?: string;
  /** Present when uk_section is null: why (label unavailable vs section absent). */
  uk_note?: string;
}

export interface CompareLabelsResult {
  drug: string;
  /** Present when a per-side name override was used (e.g. Farxiga / Forxiga). */
  lookup_names?: { us: string; uk: string };
  comparisons: LabelComparison[];
  us_source: string | null;
  uk_source: string | null;
  us_label: LabelSourceStatus;
  uk_label: LabelSourceStatus;
}

export interface DrugApprovalEntry {
  name: string;
  brand_name?: string;
  manufacturer?: string;
  us_approved: boolean;
  uk_approved: boolean;
  us_setid?: string;
  uk_product_id?: string;
}

export interface IndicationSearchResult {
  condition: string;
  drugs: DrugApprovalEntry[];
}

// Clinical trials types

export interface TrialIntervention {
  type: string;
  name: string;
}

export interface ClinicalTrialSummary {
  nct_id: string;
  title: string;
  status: string;
  phase: string;
  conditions: string[];
  interventions: TrialIntervention[];
  enrollment: number | null;
  sponsor: string;
  start_date: string;
  completion_date: string;
  study_type: string;
  url: string;
}

export interface TrialOutcome {
  measure: string;
  description: string;
  time_frame: string;
}

export interface TrialArmGroup {
  label: string;
  type: string;
  description: string;
  intervention_names: string[];
}

export interface TrialDesign {
  allocation: string;
  intervention_model: string;
  primary_purpose: string;
  masking: string;
  who_masked: string[];
}

export interface ClinicalTrialDetail extends ClinicalTrialSummary {
  official_title: string;
  summary: string;
  eligibility: {
    criteria: string;
    gender: string;
    minimum_age: string;
    maximum_age: string;
    healthy_volunteers: string;
  };
  design: TrialDesign;
  arms: TrialArmGroup[];
  primary_outcomes: TrialOutcome[];
  secondary_outcomes: TrialOutcome[];
  locations_count: number;
  lead_investigator: string;
  associated_pmids: string[];
  url: string;
}

export type ReferenceStatus = "resolved" | "wrong_identifier" | "not_found" | "not_checked";

export type NotCheckedReason = "no_identifier" | "no_title" | "doi_outside_crossref" | "lookup_failed" | "lookup_limit";

/** One reference from a paper's reference list and what its identifiers resolved to. */
export interface ReferenceCheck {
  /** Position in the reference list, from 1. */
  n: number;
  /** The label printed in the paper, when there is one. */
  label?: string;
  /** The reference as cited, shortened to one line. */
  citation: string;
  pmid?: string;
  doi?: string;
  /**
   * resolved: an identifier points to a record that matches the citation.
   * wrong_identifier: the identifiers do not match, but the cited work was found elsewhere.
   * not_found: the identifiers do not match and no matching work was found. Not proof of fabrication.
   * not_checked: could not be checked; never a clean result.
   */
  status: ReferenceStatus;
  /** Plain-language explanation of the status. */
  detail: string;
  matched_by?: "pmid" | "doi";
  not_checked_reason?: NotCheckedReason;
  /** What each identifier that did not match actually pointed to. */
  issues?: string[];
  /** For wrong_identifier: the matching work that the title search found. */
  found?: { doi: string; title: string };
  /**
   * True when PubMed marks the cited article as retracted, false when it does not,
   * null when that was not checked (the reference did not resolve through PubMed).
   */
  retracted: boolean | null;
  /** Alert for a retraction, partial retraction or expression of concern on the cited article. */
  warning?: string;
}

export interface ReferenceCheckResult {
  pmid: string;
  pmcid: string;
  title: string;
  /** Retraction status of the paper itself; null when it could not be checked. */
  retracted: boolean | null;
  warning?: string;
  notices?: PublicationNotice[];
  reference_count: number;
  summary: {
    resolved: number;
    wrong_identifier: number;
    not_found: number;
    not_checked: number;
    /** Cited articles that PubMed marks as retracted. */
    retracted_references: number;
  };
  /** Why references could not be checked, by count. Omitted when every reference was checked. */
  not_checked_reasons?: Partial<Record<NotCheckedReason, number>>;
  /** Which references are listed below: only the flagged ones, or all of them. */
  listed: "flagged" | "all";
  references: ReferenceCheck[];
  note: string;
}
