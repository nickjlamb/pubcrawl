/**
 * Reference-list integrity: parse a paper's reference list from PMC JATS XML and
 * compare each reference with the record its identifier points to.
 *
 * Everything here is pure (no network), so it is unit-tested against fixtures.
 * The lookups themselves are injected by `src/tools/check-references.ts`.
 *
 * What this can and cannot say. A reference whose identifier resolves to a record
 * with a matching title is `resolved`. One whose identifier is wrong but whose
 * title is found elsewhere is `wrong_identifier`. One that matches nothing is
 * `not_found`, which is NOT proof of fabrication: books, reports, non-English
 * journals and typos fail for innocent reasons. A reference that could not be
 * checked is `not_checked` and is never counted as clean.
 */
import { extractText, findAllElements, parseXml } from "./xml-parser.js";

/** One entry of a paper's reference list, as the paper cites it. */
export interface ParsedReference {
  /** Position in the reference list, from 1. */
  n: number;
  /** The label printed in the paper ("12", "[12]"), when there is one. */
  label: string;
  pmid: string;
  doi: string;
  /** Article or chapter title, when the XML marks one up. */
  title: string;
  /** Every word of the citation, flattened. Used when no title is marked up. */
  text: string;
  first_author: string;
  year: string;
  source: string;
  volume: string;
  first_page: string;
  /** JATS `publication-type` (journal, book, eref, other ...), when given. */
  type: string;
  /**
   * True when the citation gives no title at all: none is marked up, and its own
   * free text is too short to hold one. Some journal styles cite this way
   * (authors, journal, year, page). Such a citation cannot be compared by title.
   */
  untitled: boolean;
}

/** A record an identifier or a title search resolved to. */
export interface CandidateRecord {
  via: "pubmed" | "crossref";
  pmid: string;
  doi: string;
  /** The record's title plus any alternative (vernacular or original-language) titles. */
  titles: string[];
  first_author: string;
  year: string;
  volume: string;
  first_page: string;
}

export interface MatchResult {
  match: boolean;
  /** What the match rests on; null when there is no match. */
  on: "title" | "bibliographic" | null;
  /** Best title similarity found, 0 to 1, to two decimals. */
  similarity: number;
  /**
   * False when there is no match and none could have been established: the
   * citation has no title, so only year, first author and volume or page could be
   * compared, and they did not agree. That is "could not confirm", not "different work".
   */
  comparable: boolean;
}

/**
 * Title similarity at or above this confirms the record an identifier points to.
 *
 * Raised from 0.7 to 0.8 on 28 November 2026, on the benchmark's development set:
 * of 1,210 references confirmed by title, one scored between 0.7 and 0.8, and it
 * was a wrong match (a sister paper by the same authors, 0.73). The nine between
 * 0.8 and 0.9 were all the cited paper with a typo or a small wording difference.
 */
export const TITLE_MATCH_THRESHOLD = 0.8;
/** Share of a record's title words that must appear in an unstructured citation. */
export const TEXT_COVERAGE_THRESHOLD = 0.8;
/**
 * A work found by searching for a title must match this closely to be offered as
 * the cited work. Higher than TITLE_MATCH_THRESHOLD on purpose: a record an
 * identifier points to starts with evidence in its favour, a search hit has none.
 */
export const SEARCH_MATCH_THRESHOLD = 0.9;
/** A search hit for a citation with no marked-up title needs a title of at least this many words. */
export const MIN_SEARCH_TITLE_WORDS = 6;

const INLINE_MARKUP = /<\/?(?:italic|bold|sub|sup|sc|underline|monospace|roman|overline|strike|named-content|styled-content)(?:\s[^<>]*)?>/g;

/**
 * Remove inline formatting tags from article XML, keeping the text inside them.
 *
 * The XML parser hands back an element's own text and its children separately, so
 * "upstream of <italic>Hoxb8</italic> and <italic>Shh</italic> in limb" arrived as
 * "upstream ofandin limb" plus two stray words: glued, and out of order. Taking the
 * formatting tags out first leaves the sentence as the authors wrote it.
 */
export function stripInlineMarkup(xml: string): string {
  return xml.replace(INLINE_MARKUP, "");
}

/** Parse PMC article XML for reference checking: inline formatting removed first. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function parseArticleXml(xml: string): any {
  return parseXml(stripInlineMarkup(xml));
}

/** A citation's own free text needs at least this many words (of three or more letters) to hold a title. */
export const MIN_FREE_TEXT_WORDS = 4;

const CITATION_KEYS = ["element-citation", "mixed-citation", "citation", "nlm-citation"] as const;

/** Elements that hold identifiers and links, not words of the citation. */
const IDENTIFIER_ELEMENTS = new Set(["pub-id", "ext-link", "uri", "object-id"]);

/**
 * Every piece of text under a node: its own text and that of all its children.
 *
 * `extractText` returns only a node's own text when it has any, so for mixed
 * content (`<mixed-citation>Smith J. <source>Lancet</source> 2020.</mixed-citation>`,
 * or a title with an `<italic>` species name) the words inside child elements were
 * lost. The parser does not keep the order of text and children, so the words can
 * come out reordered; every comparison here works on word sets, where order does
 * not matter.
 */
export function flattenText(node: unknown, skip: ReadonlySet<string> = new Set()): string {
  if (node === undefined || node === null) return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map((item) => flattenText(item, skip)).filter(Boolean).join(" ");
  if (typeof node !== "object") return "";
  const parts: string[] = [];
  for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
    if (key.startsWith("@_") || skip.has(key)) continue;
    const text = flattenText(value, skip);
    if (text) parts.push(text);
  }
  return parts.join(" ");
}

function asArray(value: unknown): unknown[] {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? value : [value];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function clean(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/**
 * Hyphens and dashes that typesetting puts where a DOI has a plain hyphen:
 * U+2010 to U+2015, the minus sign, and the small and full-width forms.
 */
const TYPOGRAPHIC_HYPHENS = /[‐-―−﹘﹣－]/g;

/**
 * A DOI without resolver prefix, surrounding punctuation or typographic hyphens.
 *
 * A paper can print "10.1002/pbc‐25388" with U+2010. Registered DOIs use the plain
 * hyphen, so the printed string matches nothing and a correct reference was
 * reported as carrying a wrong DOI.
 */
export function normaliseDoi(raw: string): string {
  let doi = raw.trim().replace(TYPOGRAPHIC_HYPHENS, "-");
  doi = doi.replace(/^(https?:\/\/)?(dx\.)?doi\.org\//i, "").replace(/^doi:\s*/i, "");
  doi = doi.replace(/[\s.,;:)\]>"']+$/, "");
  return /^10\.\d{4,9}\/\S+$/.test(doi) ? doi : "";
}

const DOI_IN_TEXT = /\b10\.\d{4,9}\/[^\s"<>]+/;

/** The citation elements inside one `<ref>`: `citation-alternatives` is unwrapped. */
function citationsOf(ref: Record<string, unknown>): Record<string, unknown>[] {
  const holders: Record<string, unknown>[] = [ref];
  for (const alt of asArray(ref["citation-alternatives"])) {
    if (isRecord(alt)) holders.push(alt);
  }
  const found: Record<string, unknown>[] = [];
  for (const key of CITATION_KEYS) {
    for (const holder of holders) {
      for (const citation of asArray(holder[key])) {
        if (isRecord(citation)) found.push(citation);
        else if (typeof citation === "string") found.push({ "#text": citation });
      }
    }
  }
  return found;
}

function pubIds(citation: Record<string, unknown>): { pmid: string; doi: string } {
  let pmid = "";
  let doi = "";
  for (const id of findAllElements(citation, "pub-id")) {
    if (!isRecord(id)) continue;
    const type = String(id["@_pub-id-type"] ?? "").toLowerCase();
    const value = clean(extractText(id));
    if (type === "pmid" && !pmid && /^\d+$/.test(value)) pmid = value;
    if (type === "doi" && !doi) doi = normaliseDoi(value);
  }
  if (!doi) {
    for (const link of findAllElements(citation, "ext-link")) {
      if (!isRecord(link)) continue;
      const type = String(link["@_ext-link-type"] ?? "").toLowerCase();
      const href = String(link["@_xlink:href"] ?? "");
      if (type === "doi") doi = normaliseDoi(href) || normaliseDoi(extractText(link));
      else if (/doi\.org\//i.test(href)) doi = normaliseDoi(href);
      if (doi) break;
    }
  }
  return { pmid, doi };
}

function firstSurname(citation: Record<string, unknown>): string {
  for (const key of ["name", "string-name"]) {
    for (const name of findAllElements(citation, key)) {
      if (isRecord(name) && name.surname !== undefined) {
        const surname = clean(extractText(name.surname));
        if (surname) return surname;
      }
    }
  }
  const collab = findAllElements(citation, "collab")[0];
  return collab === undefined ? "" : clean(extractText(collab));
}

function field(citation: Record<string, unknown>, key: string): string {
  const value = asArray(citation[key])[0];
  return value === undefined ? "" : clean(flattenText(value));
}

/** Words of three or more letters in the citation's own text, outside any child element. */
function freeTextWords(citation: Record<string, unknown>): number {
  const own = citation["#text"];
  if (own === undefined || own === null) return 0;
  return titleTokens(String(own)).filter((token) => token.length >= 3).length;
}

function parseCitation(citation: Record<string, unknown>): Omit<ParsedReference, "n" | "label"> {
  // Identifiers are left out of the text: it is compared with titles and sent to a title search.
  const text = clean(flattenText(citation, IDENTIFIER_ELEMENTS));
  const ids = pubIds(citation);
  let doi = ids.doi;
  if (!doi) {
    const inText = text.match(DOI_IN_TEXT);
    if (inText) doi = normaliseDoi(inText[0]);
  }
  const year = field(citation, "year").match(/\d{4}/)?.[0] ?? "";
  const title = field(citation, "article-title") || field(citation, "chapter-title");
  return {
    pmid: ids.pmid,
    doi,
    title,
    untitled: title === "" && freeTextWords(citation) < MIN_FREE_TEXT_WORDS,
    text,
    first_author: firstSurname(citation),
    year,
    source: field(citation, "source"),
    volume: field(citation, "volume"),
    first_page: field(citation, "fpage") || field(citation, "elocation-id"),
    type: String(citation["@_publication-type"] ?? ""),
  };
}

/**
 * Every reference in a JATS `<back>` element, in list order.
 *
 * A `<ref>` can hold several citation elements (a structured and an unstructured
 * copy, or an original-language and a translated copy). The identifiers, title
 * and other fields are each taken from the first copy that has them.
 */
export function parseJatsReferences(back: unknown): ParsedReference[] {
  if (!back) return [];
  const refs = findAllElements(back, "ref");
  const parsed: ParsedReference[] = [];
  for (const ref of refs) {
    if (!isRecord(ref)) continue;
    const copies = citationsOf(ref).map(parseCitation);
    const merged: ParsedReference = {
      n: parsed.length + 1,
      label: ref.label === undefined ? "" : clean(extractText(ref.label)),
      pmid: "", doi: "", title: "", text: "", first_author: "", year: "",
      source: "", volume: "", first_page: "", type: "", untitled: true,
    };
    for (const copy of copies) {
      const { untitled, ...fields } = copy;
      for (const key of Object.keys(fields) as Array<keyof typeof fields>) {
        if (!merged[key] && fields[key]) merged[key] = fields[key];
      }
      // Untitled only if every copy is: one copy with a title, marked up or in free text, is enough.
      if (!untitled) merged.untitled = false;
    }
    if (!merged.text) merged.text = clean(flattenText(ref, IDENTIFIER_ELEMENTS));
    parsed.push(merged);
  }
  return parsed;
}

/** `&amp;lt;i&amp;gt;` and the like, as Crossref sometimes returns titles: decode so the tags can be removed. */
function decodeEntities(text: string): string {
  let out = text;
  for (let i = 0; i < 3 && /&(amp|lt|gt|quot|apos|#39);/.test(out); i++) {
    out = out
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&(apos|#39);/g, "'");
  }
  return out;
}

/** Lower-case words of a title, without markup, accents or punctuation. */
export function titleTokens(title: string): string[] {
  const plain = decodeEntities(title)
    // Subscript and superscript tags sit inside a word (Crossref: H<sub>2</sub>O<sub>2</sub>), so they
    // are removed without leaving a gap; any other tag separates words.
    // A trademark sign is not part of the word it follows. NFKD below turns ™ into "TM", so
    // "PedsQL™" became the word "pedsqltm" and no longer matched "PedsQL". Taken out first,
    // with the superscript spelling some records use (PedsQL<sup>TM</sup>).
    .replace(/<sup(?:\s[^<>]*)?>\s*(?:TM|SM|[™®℠])\s*<\/sup>/g, " ")
    .replace(/[™®℠]/g, " ")
    .replace(/<\/?su[bp](?:\s[^<>]*)?>/gi, "")
    .replace(/<[^>]*>/g, " ")
    // PubMed writes subscripts and superscripts in brackets: H(2)O(2), Cu(2+). Papers cite H2O2, Cu2+.
    .replace(/\((\d+[+-]?)\)/g, "$1")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
  return plain === "" ? [] : plain.split(" ");
}

/**
 * How alike two titles are, 0 to 1. Word-set overlap (Dice), so word order and
 * punctuation do not matter: inline markup in JATS titles can reorder words.
 * A title wholly contained in the other (a dropped subtitle) counts as a match
 * when it has at least four words.
 */
export function titleSimilarity(a: string, b: string): number {
  const setA = new Set(titleTokens(a));
  const setB = new Set(titleTokens(b));
  if (setA.size === 0 || setB.size === 0) return 0;
  let shared = 0;
  for (const token of setA) if (setB.has(token)) shared += 1;
  const smaller = Math.min(setA.size, setB.size);
  const contained = smaller >= 4 && shared === smaller ? 1 : 0;
  return Math.max(titleOverlap(a, b), contained);
}

/**
 * Word-set overlap (Dice) of two titles, 0 to 1, with no credit for one title
 * sitting inside the other. Used for search hits, where a short real title
 * ("Paediatric Early Warning Scores") inside a longer cited one is a different
 * paper far more often than a dropped subtitle.
 */
export function titleOverlap(a: string, b: string): number {
  const setA = new Set(titleTokens(a));
  const setB = new Set(titleTokens(b));
  if (setA.size === 0 || setB.size === 0) return 0;
  let shared = 0;
  for (const token of setA) if (setB.has(token)) shared += 1;
  return (2 * shared) / (setA.size + setB.size);
}

/** Share of the title's words that appear in a block of citation text, 0 to 1. */
export function textCoverage(title: string, text: string): number {
  const wanted = new Set(titleTokens(title));
  if (wanted.size === 0) return 0;
  const have = new Set(titleTokens(text));
  let found = 0;
  for (const token of wanted) if (have.has(token)) found += 1;
  return found / wanted.size;
}

function sameSurname(a: string, b: string): boolean {
  const left = titleTokens(a);
  const right = new Set(titleTokens(b));
  return left.length > 0 && left.some((token) => token.length > 1 && right.has(token));
}

function firstPageOf(pages: string): string {
  return pages.trim().split(/[-–—]/)[0].trim().toLowerCase();
}

/**
 * Does the record an identifier resolved to look like the cited reference?
 *
 * Title first. When the titles differ (most often a translated title: PubMed
 * shows an English translation, the paper cites the original), the reference
 * still matches if year, first author and either volume or first page agree.
 *
 * A citation with no title at all can only match that second way. When it does
 * not, the result says so (`comparable: false`): the record may well be the cited
 * work, and nothing here can show otherwise.
 */
export function compareReference(ref: ParsedReference, record: CandidateRecord): MatchResult {
  let similarity = 0;
  for (const title of record.titles) {
    if (!title) continue;
    const score = ref.title
      ? titleSimilarity(ref.title, title)
      : titleTokens(title).length >= 3 ? textCoverage(title, ref.text) : 0;
    if (score > similarity) similarity = score;
  }
  const threshold = ref.title ? TITLE_MATCH_THRESHOLD : TEXT_COVERAGE_THRESHOLD;
  const rounded = Math.round(similarity * 100) / 100;
  if (similarity >= threshold) return { match: true, on: "title", similarity: rounded, comparable: true };

  const yearAgrees = ref.year !== "" && ref.year === record.year;
  const authorAgrees = sameSurname(ref.first_author, record.first_author);
  const volumeAgrees = ref.volume !== "" && ref.volume.toLowerCase() === record.volume.toLowerCase();
  const pageAgrees = ref.first_page !== "" && firstPageOf(ref.first_page) === firstPageOf(record.first_page);
  if (yearAgrees && authorAgrees && (volumeAgrees || pageAgrees)) {
    return { match: true, on: "bibliographic", similarity: rounded, comparable: true };
  }
  // No match. For a citation with no title that is "could not confirm", not "a different work".
  return { match: false, on: null, similarity: rounded, comparable: !ref.untitled };
}

/**
 * Is a work that a title search returned the cited work?
 *
 * Stricter than `compareReference`, and by title only: nothing but the title led
 * to this record, so year, author and page are not allowed to stand in for it.
 * A marked-up title must overlap almost completely. For a citation whose title
 * is only in its free text, nearly every word of the record's title must appear
 * there, and that title must be long enough not to be a generic phrase.
 */
export function compareSearchHit(ref: ParsedReference, record: CandidateRecord): { match: boolean; similarity: number } {
  let similarity = 0;
  for (const title of record.titles) {
    if (!title) continue;
    const score = ref.title
      ? titleOverlap(ref.title, title)
      : new Set(titleTokens(title)).size >= MIN_SEARCH_TITLE_WORDS ? textCoverage(title, ref.text) : 0;
    if (score > similarity) similarity = score;
  }
  return { match: similarity >= SEARCH_MATCH_THRESHOLD, similarity: Math.round(similarity * 100) / 100 };
}

/** A PubMed esummary document as a candidate record, or null when PubMed has no such PMID. */
export function recordFromSummary(pmid: string, doc: unknown): CandidateRecord | null {
  if (!isRecord(doc) || doc.error !== undefined) return null;
  const title = String(doc.title ?? "");
  const vernacular = String(doc.vernaculartitle ?? "");
  // Books and guidelines (NCBI Bookshelf records) have an empty `title`; theirs is in `booktitle`.
  const book = String(doc.booktitle ?? "");
  if (!title && !vernacular && !book) return null;
  const authors = asArray(doc.authors);
  const first = isRecord(authors[0]) ? String(authors[0].name ?? "") : "";
  let doi = "";
  for (const entry of asArray(doc.articleids)) {
    if (isRecord(entry) && entry.idtype === "doi" && typeof entry.value === "string") doi = entry.value.trim();
  }
  return {
    via: "pubmed",
    pmid,
    doi,
    titles: [title, vernacular, book].filter(Boolean),
    // esummary names are "Surname Initials"; keep the surname part.
    first_author: first.replace(/\s+[A-Z]{1,4}$/, ""),
    year: String(doc.pubdate ?? "").match(/\d{4}/)?.[0] ?? String(doc.epubdate ?? "").match(/\d{4}/)?.[0] ?? "",
    volume: String(doc.volume ?? ""),
    first_page: firstPageOf(String(doc.pages ?? "")),
  };
}

/** A Crossref work (`message` of /works/{doi}, or one item of a search) as a candidate record. */
export function recordFromCrossref(work: unknown): CandidateRecord | null {
  if (!isRecord(work)) return null;
  const titles = [...asArray(work.title), ...asArray(work["original-title"]), ...asArray(work.subtitle)]
    .map((t) => clean(String(t ?? "")))
    .filter(Boolean);
  const doi = typeof work.DOI === "string" ? work.DOI : "";
  if (titles.length === 0 && !doi) return null;
  // A title with its subtitle appended matches citations that include both.
  const main = asArray(work.title)[0];
  const sub = asArray(work.subtitle)[0];
  if (main && sub) titles.push(clean(`${String(main)} ${String(sub)}`));
  const author = asArray(work.author)[0];
  const issued = isRecord(work.issued) ? asArray(work.issued["date-parts"])[0] : undefined;
  const year = asArray(issued)[0];
  return {
    via: "crossref",
    pmid: "",
    doi,
    titles,
    first_author: isRecord(author) ? String(author.family ?? author.name ?? "") : "",
    year: year === undefined || year === null ? "" : String(year),
    volume: String(work.volume ?? ""),
    first_page: firstPageOf(String(work.page ?? work["article-number"] ?? "")),
  };
}

/** One line a reader can recognise the reference by. */
export function citationLine(ref: ParsedReference): string {
  const title = ref.title || ref.text;
  const short = title.length > 160 ? `${title.slice(0, 157)}...` : title;
  const lead = [ref.first_author, ref.year].filter(Boolean).join(" ");
  if (!ref.title) return short;
  return [lead, short, ref.source].filter(Boolean).join(". ");
}
