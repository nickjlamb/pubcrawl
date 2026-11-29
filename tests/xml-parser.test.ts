import { describe, it, expect } from "vitest";
import {
  parseXml,
  extractText,
  parseAuthors,
  parseSummaryAuthors,
  parseAbstractSections,
  parseMeshTerms,
  parseKeywords,
  parseJatsSections,
  parseFigureCaptions,
  parseTableCaptions,
  countReferences,
  parseSplSections,
  flattenInlineMarkup,
  parseProseXml,
} from "../src/lib/xml-parser.js";

describe("extractText", () => {
  it("returns strings and numbers verbatim", () => {
    expect(extractText("hello")).toBe("hello");
    expect(extractText(42)).toBe("42");
  });

  it("returns empty string for null/undefined", () => {
    expect(extractText(null)).toBe("");
    expect(extractText(undefined)).toBe("");
  });

  it("reads the #text node of an object", () => {
    expect(extractText({ "#text": "body", "@_id": "x" })).toBe("body");
  });

  it("concatenates child text while ignoring attributes", () => {
    const node = { b: "bold", i: "italic", "@_class": "skip" };
    expect(extractText(node)).toBe("bold italic");
  });
});

describe("parseAuthors (efetch XML shape)", () => {
  it("formats LastName + ForeName", () => {
    const authorList = {
      Author: [
        { LastName: "Smith", ForeName: "Jane" },
        { LastName: "Doe", ForeName: "John" },
      ],
    };
    expect(parseAuthors(authorList)).toEqual(["Smith Jane", "Doe John"]);
  });

  it("falls back to initials when ForeName is absent", () => {
    const authorList = { Author: { LastName: "Smith", Initials: "J" } };
    expect(parseAuthors(authorList)).toEqual(["Smith J"]);
  });

  it("uses CollectiveName for group authors", () => {
    const authorList = { Author: [{ CollectiveName: "The GENIE Consortium" }] };
    expect(parseAuthors(authorList)).toEqual(["The GENIE Consortium"]);
  });

  it("returns [] for missing input", () => {
    expect(parseAuthors(undefined)).toEqual([]);
    expect(parseAuthors(null)).toEqual([]);
  });
});

describe("parseSummaryAuthors (esummary JSON shape)", () => {
  it("reads the name property", () => {
    const authors = [{ name: "Smith J" }, { name: "Doe J" }];
    expect(parseSummaryAuthors(authors)).toEqual(["Smith J", "Doe J"]);
  });

  it("handles a single (non-array) author", () => {
    expect(parseSummaryAuthors({ name: "Solo A" })).toEqual(["Solo A"]);
  });

  it("returns [] for missing input", () => {
    expect(parseSummaryAuthors(undefined)).toEqual([]);
  });
});

describe("parseAbstractSections", () => {
  it("preserves labelled structured-abstract sections", () => {
    const node = {
      AbstractText: [
        { "@_Label": "BACKGROUND", "#text": "Context here." },
        { "@_Label": "METHODS", "#text": "We did things." },
      ],
    };
    expect(parseAbstractSections(node)).toEqual([
      { label: "BACKGROUND", text: "Context here." },
      { label: "METHODS", text: "We did things." },
    ]);
  });

  it("handles a plain unlabelled abstract string", () => {
    const node = { AbstractText: "A single flat abstract." };
    expect(parseAbstractSections(node)).toEqual([
      { label: "", text: "A single flat abstract." },
    ]);
  });

  it("returns [] when there is no abstract", () => {
    expect(parseAbstractSections({})).toEqual([]);
    expect(parseAbstractSections(undefined)).toEqual([]);
  });
});

describe("parseMeshTerms & parseKeywords", () => {
  it("extracts MeSH descriptor names", () => {
    const meshList = {
      MeshHeading: [
        { DescriptorName: { "#text": "Neoplasms", "@_UI": "D009369" } },
        { DescriptorName: "Humans" },
      ],
    };
    expect(parseMeshTerms(meshList)).toEqual(["Neoplasms", "Humans"]);
  });

  it("extracts keyword text", () => {
    const kwList = { Keyword: ["oncology", "biomarker"] };
    expect(parseKeywords(kwList)).toEqual(["oncology", "biomarker"]);
  });
});

describe("JATS full-text parsing", () => {
  const body = {
    sec: [
      {
        title: "Introduction",
        p: ["First paragraph.", "Second paragraph."],
      },
      {
        title: "Methods",
        p: "Only paragraph.",
        sec: [{ title: "Sub", p: "Nested paragraph." }],
      },
    ],
  };

  it("parses sections with titles and joined paragraphs", () => {
    const sections = parseJatsSections(body);
    expect(sections).toHaveLength(2);
    expect(sections[0].title).toBe("Introduction");
    expect(sections[0].content).toContain("First paragraph.");
    expect(sections[0].content).toContain("Second paragraph.");
  });

  it("includes nested subsection content", () => {
    const sections = parseJatsSections(body);
    expect(sections[1].content).toContain("Nested paragraph.");
  });

  it("counts references anywhere in the back matter", () => {
    const back = { "ref-list": { ref: [{ id: "1" }, { id: "2" }, { id: "3" }] } };
    expect(countReferences(back)).toBe(3);
    expect(countReferences(undefined)).toBe(0);
  });

  it("extracts figure and table captions with labels", () => {
    const withMedia = {
      sec: {
        fig: { label: "Figure 1", caption: "A chart." },
        "table-wrap": { label: "Table 1", caption: "A table." },
      },
    };
    expect(parseFigureCaptions(withMedia)).toEqual(["Figure 1: A chart."]);
    expect(parseTableCaptions(withMedia)).toEqual(["Table 1: A table."]);
  });
});

describe("parseSplSections (DailyMed / FDA label)", () => {
  const structuredBody = {
    component: [
      {
        section: [
          {
            code: { "@_code": "34067-9" },
            title: "INDICATIONS AND USAGE",
            text: { paragraph: ["Indicated for X.", "Also Y."] },
          },
          {
            code: { "@_code": "34071-1" },
            title: "WARNINGS",
            text: { paragraph: "Do not use if Z." },
          },
        ],
      },
    ],
  };

  it("extracts all sections with LOINC code, title and joined content", () => {
    const sections = parseSplSections(structuredBody);
    expect(sections).toHaveLength(2);
    expect(sections[0]).toMatchObject({ code: "34067-9", title: "INDICATIONS AND USAGE" });
    expect(sections[0].content).toContain("Indicated for X.");
    expect(sections[0].content).toContain("Also Y.");
  });

  it("filters to requested LOINC codes when provided", () => {
    const sections = parseSplSections(structuredBody, ["34071-1"]);
    expect(sections).toHaveLength(1);
    expect(sections[0].title).toBe("WARNINGS");
  });

  it("returns [] for empty input", () => {
    expect(parseSplSections(undefined)).toEqual([]);
  });
});

describe("parseXml isArray behaviour", () => {
  it("coerces repeatable elements to arrays even when singular", () => {
    const parsed = parseXml(
      "<PubmedArticleSet><PubmedArticle><x>1</x></PubmedArticle></PubmedArticleSet>"
    );
    expect(Array.isArray(parsed.PubmedArticleSet.PubmedArticle)).toBe(true);
  });
});

// Regression: PubMed and PMC mark italics, subscripts and superscripts with child elements,
// and every word inside one was dropped from titles, abstracts and full text
// (PMID 40496542: "Detection ofandalong the Fish Value Chain").
describe("flattenInlineMarkup", () => {
  it("keeps the words inside PubMed and JATS formatting tags", () => {
    expect(flattenInlineMarkup("Detection of <i>Salmonella</i> and <i>Escherichia coli</i> along")).toBe("Detection of Salmonella and Escherichia coli along");
    expect(flattenInlineMarkup('upstream of <italic toggle="yes">Hoxb8</italic> and <bold>Shh</bold>')).toBe("upstream of Hoxb8 and Shh");
  });

  it("writes subscripts as part of the word", () => {
    expect(flattenInlineMarkup("H<sub>2</sub>O<sub>2</sub> and IC<sub>50</sub>")).toBe("H2O2 and IC50");
  });

  it("writes superscripts plainly by default and with a caret when asked", () => {
    expect(flattenInlineMarkup("<sup>18</sup>F-FDG")).toBe("18F-FDG");
    expect(flattenInlineMarkup("10<sup>6</sup> cells per m<sup>2</sup>", { superscript: "caret" })).toBe("10^6 cells per m^2");
    expect(flattenInlineMarkup("a<sup> </sup>b", { superscript: "caret" })).toBe("ab");
  });

  it("keeps cross-reference and link text only when asked", () => {
    const xml = 'see <xref ref-type="fig" rid="f2">Figure 2</xref> at <ext-link xlink:href="https://example.org">example.org</ext-link>';
    expect(flattenInlineMarkup(xml)).toBe(xml);
    expect(flattenInlineMarkup(xml, { links: true })).toBe("see Figure 2 at example.org");
  });

  it("leaves structural tags whose names start the same way", () => {
    const xml = "<body><sub-article><uri>x</uri><bio>y</bio></sub-article></body>";
    expect(flattenInlineMarkup(xml)).toBe(xml);
  });
});

describe("parseProseXml", () => {
  it("returns a PubMed title and abstract with their italic and subscript words", () => {
    const parsed = parseProseXml(
      `<Article><ArticleTitle>Effects of <i>Escherichia coli</i> on H<sub>2</sub>O<sub>2</sub> in mice.</ArticleTitle>
       <Abstract><AbstractText Label="RESULTS"><i>E. coli</i> was isolated from 41 (33.88%) at 10<sup>6</sup> CFU.</AbstractText></Abstract></Article>`,
      { superscript: "caret" }
    );
    expect(extractText(parsed.Article.ArticleTitle)).toBe("Effects of Escherichia coli on H2O2 in mice.");
    expect(parseAbstractSections(parsed.Article.Abstract)).toEqual([
      { label: "RESULTS", text: "E. coli was isolated from 41 (33.88%) at 10^6 CFU." },
    ]);
  });

  it("returns JATS section titles and paragraphs with their italic words and references", () => {
    const parsed = parseProseXml(
      `<body><sec><title>Results in <italic>Mus musculus</italic></title>
       <p><italic>Shh</italic> was upstream of <italic>Hoxb8</italic> (<xref ref-type="fig" rid="f1">Figure 1</xref>).<sup><xref ref-type="bibr" rid="r3">3</xref></sup></p></sec></body>`,
      { superscript: "caret", links: true }
    );
    expect(parseJatsSections(parsed.body)).toEqual([
      { title: "Results in Mus musculus", content: "Shh was upstream of Hoxb8 (Figure 1).^3" },
    ]);
  });

  // Regression: PubMed writes non-ASCII characters as numeric entities, and they reached the
  // reader undecoded (PMID 40496542: "(&#xa0;=&#xa0;6) isolates").
  it("decodes numeric character entities in text and author names", () => {
    const parsed = parseProseXml(
      `<Article><ArticleTitle>&#x201c;Caf&#233;&#x201d; study (<i>n</i>&#xa0;=&#xa0;6): &#946;&#x2010;lactam &#8805;3 &amp; &lt;5</ArticleTitle>
       <AuthorList><Author><LastName>Garc&#xed;a</LastName><ForeName>Jos&#xe9;</ForeName></Author></AuthorList></Article>`
    );
    expect(extractText(parsed.Article.ArticleTitle)).toBe("\u201cCaf\u00e9\u201d study (n\u00a0=\u00a06): \u03b2\u2010lactam \u22653 & <5");
    expect(parseAuthors(parsed.Article.AuthorList)).toEqual(["Garc\u00eda Jos\u00e9"]);
  });

  it("decodes an entity once, so escaped markup and escaped entities stay text", () => {
    const parsed = parseProseXml("<t>&amp;#946; and &#38;lt;i&#38;gt; and &lt;sub&gt;</t>");
    expect(parsed.t).toBe("&#946; and &lt;i&gt; and <sub>");
  });

  it("leaves parseXml as it was: only the five XML entities", () => {
    expect(parseXml("<t>a&#xa0;b &amp; c</t>").t).toBe("a&#xa0;b & c");
  });
});
