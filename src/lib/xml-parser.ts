import { XMLParser } from "fast-xml-parser";

const PARSER_OPTIONS = {
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  textNodeName: "#text",
  isArray: (name: string) => {
    const arrayTags = [
      "PubmedArticle",
      "Author",
      "AbstractText",
      "MeshHeading",
      "Keyword",
      "sec",
      "fig",
      "table-wrap",
      "ref",
      "IdList",
      "Link",
      "LinkSet",
      // SPL (DailyMed) tags
      "component",
      "section",
      "paragraph",
      "table",
      "list",
      "item",
      "tbody",
      "tr",
      "td",
      "thead",
      "content",
      "linkHtml",
    ];
    return arrayTags.includes(name);
  },
  trimValues: true,
};

const parser = new XMLParser(PARSER_OPTIONS);

/**
 * PubMed writes every character outside ASCII as a numeric entity (`&#xa0;`,
 * `&#x2013;`, `&#xe9;`). The parser decodes only the five XML entities unless
 * told otherwise, so "(n&#xa0;=&#xa0;6)" and "Garc&#xed;a" reached the reader as
 * written. `htmlEntities` decodes numeric entities too, once, so `&amp;#946;`
 * stays the text "&#946;".
 */
const proseParser = new XMLParser({ ...PARSER_OPTIONS, htmlEntities: true });

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function parseXml(xml: string): any {
  return parser.parse(xml);
}

const FORMATTING_TAGS = /<\/?(?:i|b|u|italic|bold|sc|underline|monospace|roman|overline|strike|named-content|styled-content)(?:\s[^<>]*)?>/g;
const LINK_TAGS = /<\/?(?:xref|ext-link|uri|email|abbrev)(?:\s[^<>]*)?>/g;
const SUB_TAGS = /<\/?sub(?:\s[^<>]*)?>/g;
const SUP_OPEN = /<sup(?:\s[^<>]*)?>/g;
const EMPTY_SUP = /<sup(?:\s[^<>]*)?>\s*<\/sup>/g;

export interface InlineMarkupOptions {
  /**
   * How superscript text joins the word before it. `plain` writes it straight on
   * ("<sup>18</sup>F" → "18F"), which suits a citation. `caret` marks it
   * ("10<sup>6</sup>" → "10^6"), which is needed wherever numbers are read:
   * written plainly, 10 to the power 6 becomes 106.
   */
  superscript?: "plain" | "caret";
  /** Also keep the text of cross-references and links (`xref`, `ext-link`, `uri`, `email`, `abbrev`). */
  links?: boolean;
}

/**
 * Remove inline formatting tags from PubMed or JATS XML, keeping the text inside them.
 *
 * The parser hands back an element's own text and its children separately, and
 * `extractText` returns only the own text when there is any. So
 * "Detection of <i>Salmonella</i> and <i>Escherichia coli</i> along the chain"
 * came out as "Detection ofandalong the chain": everything in italics, subscript
 * or superscript was lost. Taking the tags out before parsing leaves the sentence
 * as the authors wrote it.
 */
export function flattenInlineMarkup(xml: string, options: InlineMarkupOptions = {}): string {
  let out = xml.replace(FORMATTING_TAGS, "");
  if (options.links) out = out.replace(LINK_TAGS, "");
  out = out.replace(SUB_TAGS, "").replace(EMPTY_SUP, "");
  out = out.replace(SUP_OPEN, options.superscript === "caret" ? "^" : "").replace(/<\/sup>/g, "");
  return out;
}

/**
 * Parse article XML whose titles, abstract or body text will be shown to the reader:
 * inline formatting removed first, and numeric character entities decoded.
 * Use this, not `parseXml`, for anything that returns prose from PubMed or PMC.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function parseProseXml(xml: string, options: InlineMarkupOptions = {}): any {
  return proseParser.parse(flattenInlineMarkup(xml, options));
}

export function extractText(node: unknown): string {
  if (typeof node === "string") return node;
  if (typeof node === "number") return String(node);
  if (node === null || node === undefined) return "";

  if (typeof node === "object") {
    const obj = node as Record<string, unknown>;
    if ("#text" in obj) return String(obj["#text"]);

    // Concatenate text from child elements
    const parts: string[] = [];
    for (const [key, value] of Object.entries(obj)) {
      if (!key.startsWith("@_")) {
        if (Array.isArray(value)) {
          parts.push(value.map(extractText).join(" "));
        } else {
          parts.push(extractText(value));
        }
      }
    }
    return parts.join(" ").trim();
  }

  return String(node);
}

function ensureArray<T>(val: T | T[] | undefined | null): T[] {
  if (val === undefined || val === null) return [];
  return Array.isArray(val) ? val : [val];
}

export function parseAuthors(authorList: unknown): string[] {
  if (!authorList) return [];

  const list = (authorList as Record<string, unknown>)?.Author;
  const authors = ensureArray(list);

  return authors.map((a: unknown) => {
    const author = a as Record<string, unknown>;
    const last = author.LastName ? String(author.LastName) : "";
    const first = author.ForeName ? String(author.ForeName) : "";
    const initials = author.Initials ? String(author.Initials) : "";
    if (last && first) return `${last} ${first}`;
    if (last && initials) return `${last} ${initials}`;
    // CollectiveName for group authors
    if (author.CollectiveName) return String(author.CollectiveName);
    return last || first || "";
  }).filter(Boolean);
}

export function parseSummaryAuthors(authors: unknown): string[] {
  if (!authors) return [];
  const list = ensureArray(authors);
  return list.map((a: unknown) => {
    if (typeof a === "string") return a;
    const author = a as Record<string, unknown>;
    return author.name ? String(author.name) : extractText(a);
  }).filter(Boolean);
}

export function parseAbstractSections(abstractNode: unknown): Array<{ label: string; text: string }> {
  if (!abstractNode) return [];

  const obj = abstractNode as Record<string, unknown>;
  const textNodes = obj.AbstractText;

  if (!textNodes) return [];

  const sections = ensureArray(textNodes);

  return sections.map((section: unknown) => {
    if (typeof section === "string") {
      return { label: "", text: section };
    }

    const s = section as Record<string, unknown>;
    const label = s["@_Label"] ? String(s["@_Label"]) : "";
    const text = extractText(section);
    return { label, text };
  });
}

export function parseMeshTerms(meshList: unknown): string[] {
  if (!meshList) return [];

  const headings = ensureArray((meshList as Record<string, unknown>)?.MeshHeading);

  return headings.map((h: unknown) => {
    const heading = h as Record<string, unknown>;
    const descriptor = heading.DescriptorName;
    return extractText(descriptor);
  }).filter(Boolean);
}

export function parseKeywords(keywordList: unknown): string[] {
  if (!keywordList) return [];

  const keywords = ensureArray((keywordList as Record<string, unknown>)?.Keyword);
  return keywords.map(extractText).filter(Boolean);
}

export function parseJatsSections(body: unknown): Array<{ title: string; content: string }> {
  if (!body) return [];

  const obj = body as Record<string, unknown>;
  const sections = ensureArray(obj.sec);

  return sections.map((sec: unknown) => {
    const s = sec as Record<string, unknown>;
    const title = s.title ? extractText(s.title) : "";
    const content = extractJatsContent(s);
    return { title, content };
  });
}

function extractJatsContent(node: unknown): string {
  if (!node || typeof node !== "object") return extractText(node);

  const obj = node as Record<string, unknown>;
  const parts: string[] = [];

  for (const [key, value] of Object.entries(obj)) {
    if (key === "title" || key.startsWith("@_")) continue;

    if (key === "p") {
      const paragraphs = ensureArray(value);
      parts.push(...paragraphs.map(extractText));
    } else if (key === "sec") {
      // Nested sections
      const subsections = ensureArray(value);
      for (const sub of subsections) {
        const subObj = sub as Record<string, unknown>;
        if (subObj.title) parts.push(`\n### ${extractText(subObj.title)}`);
        parts.push(extractJatsContent(sub));
      }
    }
  }

  return parts.join("\n\n");
}

export function parseFigureCaptions(body: unknown): string[] {
  if (!body) return [];
  const figures = findAllElements(body, "fig");
  return figures.map((fig) => {
    const f = fig as Record<string, unknown>;
    const label = f.label ? extractText(f.label) : "";
    const caption = f.caption ? extractText(f.caption) : "";
    return label ? `${label}: ${caption}` : caption;
  }).filter(Boolean);
}

export function parseTableCaptions(body: unknown): string[] {
  if (!body) return [];
  const tables = findAllElements(body, "table-wrap");
  return tables.map((tw) => {
    const t = tw as Record<string, unknown>;
    const label = t.label ? extractText(t.label) : "";
    const caption = t.caption ? extractText(t.caption) : "";
    return label ? `${label}: ${caption}` : caption;
  }).filter(Boolean);
}

export function countReferences(back: unknown): number {
  if (!back) return 0;
  const refs = findAllElements(back, "ref");
  return refs.length;
}

export function parseSplSections(
  structuredBody: unknown,
  requestedCodes?: string[]
): Array<{ code: string; title: string; content: string }> {
  if (!structuredBody) return [];

  const obj = structuredBody as Record<string, unknown>;
  const components = ensureArray(obj.component);
  const results: Array<{ code: string; title: string; content: string }> = [];

  for (const comp of components) {
    const c = comp as Record<string, unknown>;
    const sections = ensureArray(c.section);
    for (const sec of sections) {
      extractSplSection(sec, results, requestedCodes);
    }
  }

  return results;
}

function extractSplSection(
  section: unknown,
  results: Array<{ code: string; title: string; content: string }>,
  requestedCodes?: string[]
): void {
  if (!section || typeof section !== "object") return;

  const s = section as Record<string, unknown>;

  // Extract LOINC code from <code @_code>
  const codeNode = s.code as Record<string, unknown> | undefined;
  const code = codeNode?.["@_code"] ? String(codeNode["@_code"]) : "";
  const title = s.title ? extractText(s.title) : "";

  // Extract text content from <text> > <paragraph> elements
  const textNode = s.text as Record<string, unknown> | undefined;
  let content = "";
  if (textNode) {
    const paragraphs = ensureArray(textNode.paragraph);
    content = paragraphs.map(extractText).filter(Boolean).join("\n\n");
    if (!content) {
      content = extractText(textNode);
    }
  }

  if (code && (!requestedCodes || requestedCodes.includes(code))) {
    results.push({ code, title, content });
  }

  // Recurse into nested components > sections
  const nestedComponents = ensureArray(s.component);
  for (const nc of nestedComponents) {
    const ncObj = nc as Record<string, unknown>;
    const nestedSections = ensureArray(ncObj.section);
    for (const ns of nestedSections) {
      extractSplSection(ns, results, requestedCodes);
    }
  }
}

export function findAllElements(node: unknown, tagName: string): unknown[] {
  const results: unknown[] = [];
  if (!node || typeof node !== "object") return results;

  const obj = node as Record<string, unknown>;
  for (const [key, value] of Object.entries(obj)) {
    if (key === tagName) {
      const items = ensureArray(value);
      results.push(...items);
    } else if (typeof value === "object" && value !== null) {
      if (Array.isArray(value)) {
        for (const item of value) {
          results.push(...findAllElements(item, tagName));
        }
      } else {
        results.push(...findAllElements(value, tagName));
      }
    }
  }

  return results;
}
