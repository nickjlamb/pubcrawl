import { describe, it, expect } from "vitest";
import { parseXml } from "../src/lib/xml-parser.js";
import {
  parseJatsReferences,
  flattenText,
  stripInlineMarkup,
  parseArticleXml,
  normaliseDoi,
  titleTokens,
  titleSimilarity,
  titleOverlap,
  compareSearchHit,
  textCoverage,
  compareReference,
  recordFromSummary,
  recordFromCrossref,
  citationLine,
  TITLE_MATCH_THRESHOLD,
  type ParsedReference,
  type CandidateRecord,
} from "../src/lib/references.js";

// The reference shapes PMC serves: a structured element-citation, an unstructured
// mixed-citation with the DOI only in its text, a citation-alternatives pair, a
// web page with no identifier, and a ref holding an original and a translated copy.
const BACK = `<back><ref-list>
  <ref id="bib1"><label>1</label><element-citation publication-type="journal">
    <person-group person-group-type="author">
      <name><surname>Arendt</surname><given-names>T.</given-names></name>
      <name><surname>Stieler</surname><given-names>J.T.</given-names></name>
    </person-group>
    <article-title>Tau and tauopathies</article-title><source>Brain Res. Bull.</source>
    <volume>126</volume><year>2016</year><fpage>238</fpage><lpage>292</lpage>
    <pub-id pub-id-type="doi">10.1016/j.brainresbull.2016.08.018</pub-id>
    <pub-id pub-id-type="pmid">27615390</pub-id>
  </element-citation></ref>
  <ref id="CR47"><label>47</label><mixed-citation publication-type="other">Rinne, J. et al. Internalization of novel delivery vector TAT-streptavidin into human cells. <italic>Mol. Ther.</italic> <bold>13</bold>, S73 (2006). 10.1016/j.ymthe.2006.08.212.</mixed-citation></ref>
  <ref id="CR2"><label>2</label><citation-alternatives>
    <element-citation publication-type="journal">
      <person-group person-group-type="author"><name><surname>Maksimovic</surname><given-names>N</given-names></name><etal/></person-group>
      <article-title>Incidence and mortality patterns of acute myeloid leukemia in Belgrade, Serbia (1999–2013)</article-title>
      <source>Med</source><year>2018</year><volume>54</volume><fpage>5</fpage>
    </element-citation>
    <mixed-citation>Maksimovic, N. et al. <pub-id pub-id-type="doi">10.3390/medicina54010005</pub-id> <pub-id pub-id-type="pmid">30344236</pub-id></mixed-citation>
  </citation-alternatives></ref>
  <ref id="r1"><mixed-citation publication-type="eref"><collab>Centers for Disease Control and Prevention</collab>. COVID-19 information page.</mixed-citation></ref>
  <ref id="b9"><label>9</label>
    <element-citation publication-type="journal"><person-group><name><surname>Tian</surname><given-names>YW</given-names></name></person-group>
      <article-title>Relations of epidermal growth factor receptor gene mutation</article-title><source>Zhonghua Fei Bu Ji Bing Za Zhi</source><year>2014</year><volume>7</volume><fpage>27</fpage></element-citation>
    <element-citation publication-type="journal"><article-title>Original-language title</article-title><ext-link ext-link-type="doi" xlink:href="https://doi.org/10.3760/cma.j.issn.1674-6902.2014.01.008">doi</ext-link></element-citation>
  </ref>
  <ref id="bib-0020"><label>20</label><mixed-citation publication-type="journal">
    <string-name><given-names>C.</given-names><surname>Glenton</surname></string-name>, <string-name><given-names>S.</given-names><surname>Lewin</surname></string-name>, <source xml:lang="en">Implementation Sci.</source> <year>2015</year>, <fpage>11</fpage>.<pub-id pub-id-type="doi" assigning-authority="pmc">10.1186/s13012-016-0470-y</pub-id><pub-id pub-id-type="pmid">27430879</pub-id></mixed-citation></ref>
  <ref id="B18"><label>18</label><element-citation publication-type="journal">
    <person-group><name><surname>Chivapat</surname><given-names>S.</given-names></name></person-group>
    <article-title>Chronic toxicity study of <italic>Kaempferia parviflora</italic> Wall ex. extract</article-title>
    <source>Thai. J. Vet. Med.</source><year>2010</year>
  </element-citation></ref>
</ref-list></back>`;

const refs = parseJatsReferences(parseXml(BACK).back);

function ref(overrides: Partial<ParsedReference>): ParsedReference {
  return {
    n: 1, label: "", pmid: "", doi: "", title: "", text: "", first_author: "", year: "",
    source: "", volume: "", first_page: "", type: "", untitled: false, ...overrides,
  };
}

function record(overrides: Partial<CandidateRecord>): CandidateRecord {
  return { via: "pubmed", pmid: "", doi: "", titles: [], first_author: "", year: "", volume: "", first_page: "", ...overrides };
}

describe("parseJatsReferences", () => {
  it("returns every reference in list order", () => {
    expect(refs.map((r) => r.n)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(refs.map((r) => r.label)).toEqual(["1", "47", "2", "", "9", "20", "18"]);
  });

  it("reads a structured citation", () => {
    expect(refs[0]).toMatchObject({
      pmid: "27615390",
      doi: "10.1016/j.brainresbull.2016.08.018",
      title: "Tau and tauopathies",
      first_author: "Arendt",
      year: "2016",
      source: "Brain Res. Bull.",
      volume: "126",
      first_page: "238",
      type: "journal",
    });
  });

  it("finds a DOI written in the text of an unstructured citation, without its full stop", () => {
    expect(refs[1].doi).toBe("10.1016/j.ymthe.2006.08.212");
    expect(refs[1].title).toBe("");
    expect(refs[1].text).toContain("TAT-streptavidin");
  });

  it("merges citation-alternatives: title from one copy, identifiers from the other", () => {
    expect(refs[2]).toMatchObject({
      pmid: "30344236",
      doi: "10.3390/medicina54010005",
      first_author: "Maksimovic",
      year: "2018",
    });
    expect(refs[2].title).toContain("acute myeloid leukemia in Belgrade");
  });

  it("leaves identifiers empty when the reference has none", () => {
    expect(refs[3]).toMatchObject({ pmid: "", doi: "", type: "eref" });
    expect(refs[3].first_author).toBe("Centers for Disease Control and Prevention");
  });

  it("takes each field from the first copy that has it, and reads a DOI from an ext-link", () => {
    expect(refs[4].title).toBe("Relations of epidermal growth factor receptor gene mutation");
    expect(refs[4].doi).toBe("10.3760/cma.j.issn.1674-6902.2014.01.008");
  });

  // Regression: text inside child elements was dropped whenever the citation also had
  // text of its own, so this style came out as ",,,." and was flagged not_found.
  it("keeps the words inside child elements of a mixed citation, without its identifiers", () => {
    expect(refs[5].text).toContain("Glenton");
    expect(refs[5].text).toContain("Implementation Sci.");
    expect(refs[5].text).toContain("2015");
    expect(refs[5].text).not.toContain("10.1186");
    expect(refs[5].text).not.toContain("27430879");
    expect(refs[5]).toMatchObject({ pmid: "27430879", doi: "10.1186/s13012-016-0470-y", first_author: "Glenton", year: "2015" });
  });

  it("marks a citation with no title as untitled, and only that kind", () => {
    expect(refs[5]).toMatchObject({ title: "", untitled: true });
    // A marked-up title, or a title in the citation's own free text, is not untitled.
    expect(refs[0].untitled).toBe(false);
    expect(refs[1]).toMatchObject({ title: "", untitled: false });
    expect(refs[2].untitled).toBe(false);
  });

  it("keeps the words of a title that are inside inline markup", () => {
    expect(refs[6].title).toContain("Kaempferia parviflora");
    expect(refs[6].title).toContain("Chronic toxicity study");
  });

  it("returns an empty list for a paper with no back matter", () => {
    expect(parseJatsReferences(undefined)).toEqual([]);
    expect(parseJatsReferences({})).toEqual([]);
  });
});

describe("stripInlineMarkup", () => {
  // Regression from the benchmark's development run: this title came out as
  // "upstream ofandin limb development" and no longer matched its own Crossref record.
  const XML = `<back><ref-list><ref id="r1"><element-citation publication-type="journal">
    <article-title>The microRNA miR-196 acts upstream of <italic toggle="yes">Hoxb8</italic> and <italic>Shh</italic> in limb development</article-title>
    <source>Nature</source><year>2005</year></element-citation></ref>
    <ref id="r2"><mixed-citation>Huang D. Polarons in a doped MoSe<sub>2</sub> monolayer. <italic>Phys. Rev. X</italic> <bold>13</bold>, 011029 (2023).</mixed-citation></ref>
  </ref-list></back>`;

  it("removes formatting tags and keeps their text in place", () => {
    expect(stripInlineMarkup("of <italic toggle=\"yes\">Hoxb8</italic> and H<sub>2</sub>O")).toBe("of Hoxb8 and H2O");
    expect(stripInlineMarkup("<source>Lancet</source>")).toBe("<source>Lancet</source>");
  });

  it("gives titles with inline markup in their written order", () => {
    const [first, second] = parseJatsReferences(parseArticleXml(XML).back);
    expect(first.title).toBe("The microRNA miR-196 acts upstream of Hoxb8 and Shh in limb development");
    expect(second.text).toContain("MoSe2 monolayer");
    expect(second.text).toContain("Phys. Rev. X");
  });
});

describe("flattenText", () => {
  it("collects a node's own text and its children's, skipping attributes and named elements", () => {
    const node = { "#text": "Smith J. 2020.", source: { "#text": "Lancet", "@_xml:lang": "en" }, "pub-id": { "#text": "10.1/x", "@_pub-id-type": "doi" }, volume: 12 };
    expect(flattenText(node)).toBe("Smith J. 2020. Lancet 10.1/x 12");
    expect(flattenText(node, new Set(["pub-id"]))).toBe("Smith J. 2020. Lancet 12");
    expect(flattenText(undefined)).toBe("");
  });
});

describe("normaliseDoi", () => {
  it("strips resolver prefixes and trailing punctuation", () => {
    expect(normaliseDoi("https://doi.org/10.1000/abc.")).toBe("10.1000/abc");
    expect(normaliseDoi("doi: 10.1000/abc);")).toBe("10.1000/abc");
    expect(normaliseDoi("10.1016/S0140-6736(26)00603-3")).toBe("10.1016/S0140-6736(26)00603-3");
  });

  // Regression from the held-out benchmark run: a DOI printed with U+2010 was looked up as
  // printed, matched nothing, and the reference was reported as carrying a wrong DOI.
  it("reads typographic hyphens and dashes as the plain hyphen", () => {
    expect(normaliseDoi("10.1002/pbc‐25388")).toBe("10.1002/pbc-25388");
    expect(normaliseDoi("https://doi.org/10.1016/S0140–6736(26)00603‑3.")).toBe("10.1016/S0140-6736(26)00603-3");
    expect(normaliseDoi("10.1000/a−b—c－d")).toBe("10.1000/a-b-c-d");
  });

  it("leaves a DOI with plain hyphens and other punctuation as it is", () => {
    expect(normaliseDoi("10.1002/(SICI)1097-0142(19990101)85:1<1::AID-CNCR1>3.0.CO;2-L")).toBe("10.1002/(SICI)1097-0142(19990101)85:1<1::AID-CNCR1>3.0.CO;2-L");
    expect(normaliseDoi("10.1000/under_score.dot")).toBe("10.1000/under_score.dot");
  });

  it("rejects text that is not a DOI", () => {
    expect(normaliseDoi("PMC1234567")).toBe("");
    expect(normaliseDoi("")).toBe("");
  });
});

describe("title comparison", () => {
  it("ignores case, punctuation, accents and markup", () => {
    expect(titleTokens("Häupl's <i>Tau</i>-pathology: a Review.")).toEqual(["haupl", "s", "tau", "pathology", "a", "review"]);
    expect(titleSimilarity("Tau and tauopathies.", "TAU AND TAUOPATHIES")).toBe(1);
  });

  it("reads PubMed's bracketed subscripts and superscripts as the paper cites them", () => {
    expect(titleSimilarity("Degradation mechanism of cyanide in water using a UV-LED/H2O2/Cu2+ system", "Degradation mechanism of cyanide in water using a UV-LED/H(2)O(2)/Cu(2+) system.")).toBe(1);
  });

  // Regression from the development run: this pair scored under 0.8 and a correct DOI was flagged.
  it("reads subscripts in a Crossref title as part of the word", () => {
    expect(titleSimilarity("Photo-oxidation of cyanide in aqueous solution by the UV/H2O2 process", "Photo‐oxidation of cyanide in aqueous solution by the UV/H<sub>2</sub>O<sub>2</sub> process")).toBe(1);
    expect(titleTokens("TiO<sub>2</sub> <i>in vivo</i>")).toEqual(["tio2", "in", "vivo"]);
  });

  // Regression from the held-out benchmark run: "PedsQL™" was read as the word "pedsqltm", the
  // pair scored about 0.74 and a correct identifier was flagged.
  it("does not join a trademark sign to the word before it", () => {
    const cited = "Utility Scores from the PedsQL Generic Core Scales";
    const record = "Mapping EQ-5D utility scores from the PedsQL™ generic core scales";
    expect(titleTokens("PedsQL™ generic")).toEqual(["pedsql", "generic"]);
    expect(titleTokens("Zometa® and Visa℠")).toEqual(["zometa", "and", "visa"]);
    expect(titleTokens("PedsQL<sup>TM</sup> 4.0 and Zometa<sup>®</sup>")).toEqual(["pedsql", "4", "0", "and", "zometa"]);
    expect(titleSimilarity(cited, record)).toBeGreaterThanOrEqual(TITLE_MATCH_THRESHOLD);
  });

  it("keeps other superscripts and the letters TM inside a word", () => {
    expect(titleTokens("<sup>99m</sup>Tc-HTML ATM kinase")).toEqual(["99mtc", "html", "atm", "kinase"]);
  });

  it("ignores word order, which inline markup can change", () => {
    expect(titleSimilarity("Chronic toxicity study of extract Kaempferia parviflora", "Chronic toxicity study of Kaempferia parviflora extract")).toBe(1);
  });

  it("treats a dropped subtitle as a match when at least four words remain", () => {
    expect(titleSimilarity("Drawing nomograms with R", "Drawing Nomograms with R: applications to categorical outcome and survival data")).toBe(1);
    expect(titleSimilarity("Tau", "Tau and tauopathies in ageing")).toBeLessThan(0.7);
  });

  it("scores unrelated titles low", () => {
    expect(titleSimilarity("Tau and tauopathies", "Global cancer statistics 2020")).toBe(0);
    expect(titleSimilarity("", "Anything")).toBe(0);
  });

  it("measures how much of a title appears in an unstructured citation", () => {
    const text = "Rinne, J. et al. Internalization of novel delivery vector TAT-streptavidin into human cells. Mol. Ther. 13, S73 (2006).";
    expect(textCoverage("Internalization of Novel Delivery Vector TAT-Streptavidin into Human Cells", text)).toBe(1);
    expect(textCoverage("Global cancer statistics 2020", text)).toBe(0);
  });
});

describe("compareReference", () => {
  it("matches on title", () => {
    const result = compareReference(ref({ title: "Tau and tauopathies" }), record({ titles: ["Tau and tauopathies."] }));
    expect(result).toEqual({ match: true, on: "title", similarity: 1, comparable: true });
  });

  it("matches an untitled citation when its text contains the record's title", () => {
    const cited = ref({ text: "Huang, D. et al. Quantum dynamics of attractive and repulsive polarons in a doped MoSe2 monolayer. Phys. Rev. X 13, 011029 (2023)." });
    const found = record({ titles: ["Quantum Dynamics of Attractive and Repulsive Polarons in a Doped MoSe2 Monolayer"] });
    expect(compareReference(cited, found)).toMatchObject({ match: true, on: "title" });
  });

  it("does not match a different record", () => {
    const result = compareReference(
      ref({ title: "Tau and tauopathies", first_author: "Arendt", year: "2016", volume: "126", first_page: "238" }),
      record({ titles: ["Global cancer statistics"], first_author: "Jemal", year: "2011", volume: "61", first_page: "69" }),
    );
    expect(result).toEqual({ match: false, on: null, similarity: 0, comparable: true });
  });

  it("uses an alternative (vernacular) title when the main one differs", () => {
    const cited = ref({ title: "Relations of epidermal growth factor receptor gene mutation" });
    const found = record({ titles: ["[A translated title].", "Relations of epidermal growth factor receptor gene mutation"] });
    expect(compareReference(cited, found).match).toBe(true);
  });

  it("falls back to year, first author and volume or page when titles differ", () => {
    const cited = ref({ title: "Titre original en français", first_author: "Dupont", year: "2019", volume: "40", first_page: "377" });
    const translated = record({ titles: ["[An English translation of the title]."], first_author: "Dupont", year: "2019", volume: "40", first_page: "377" });
    expect(compareReference(cited, translated)).toMatchObject({ match: true, on: "bibliographic" });
  });

  it("says an untitled citation could not be compared, when nothing confirms the record", () => {
    // The real case: cited as 2015 with the volume tagged as a page; the record is 2016, volume 11, page 93.
    const cited = ref({ untitled: true, text: "C. Glenton S. Lewin Implementation Sci. 2015 11", first_author: "Glenton", year: "2015", first_page: "11" });
    const found = record({ titles: ["Expanding the evidence base for global recommendations on health systems."], first_author: "Glenton", year: "2016", volume: "11", first_page: "93" });
    expect(compareReference(cited, found)).toEqual({ match: false, on: null, similarity: 0, comparable: false });
  });

  it("still matches an untitled citation whose year, author and volume or page agree", () => {
    const cited = ref({ untitled: true, text: "C. Glenton Implementation Sci. 2016 11 93", first_author: "Glenton", year: "2016", volume: "11", first_page: "93" });
    const found = record({ titles: ["Expanding the evidence base."], first_author: "Glenton", year: "2016", volume: "11", first_page: "93" });
    expect(compareReference(cited, found)).toMatchObject({ match: true, on: "bibliographic", comparable: true });
  });

  it("does not use the bibliographic fallback on year and author alone", () => {
    const cited = ref({ title: "One paper", first_author: "Smith", year: "2019", volume: "12", first_page: "100" });
    const other = record({ titles: ["Another paper entirely"], first_author: "Smith", year: "2019", volume: "40", first_page: "377" });
    expect(compareReference(cited, other).match).toBe(false);
  });
});

describe("compareSearchHit", () => {
  it("accepts a search hit with the same title", () => {
    const hit = record({ via: "crossref", titles: ["Tau and tauopathies"] });
    expect(compareSearchHit(ref({ title: "Tau and tauopathies." }), hit)).toEqual({ match: true, similarity: 1 });
  });

  // The near-neighbour cases from the benchmark's development run: each of these
  // was offered as "the cited work" under the looser rule.
  it("rejects a short real title sitting inside a longer cited one", () => {
    const cited = ref({ title: "Corneal nerve fibre loss precedes albuminuria in adolescents with maturity-onset diabetes of the young" });
    const hit = record({ via: "crossref", titles: ["Maturity Onset Diabetes in the Young"] });
    expect(titleSimilarity(cited.title, hit.titles[0])).toBe(1);
    expect(compareSearchHit(cited, hit).match).toBe(false);
  });

  it("rejects a different paper on the same subject", () => {
    const cited = ref({ title: "Hydroxychloroquine and risk of incident atrial fibrillation in systemic lupus erythematosus" });
    const hit = record({ via: "crossref", titles: ["Association of Hydroxychloroquine Use With Decreased Incident Atrial Fibrillation in Systemic Lupus Erythematosus"] });
    expect(titleSimilarity(cited.title, hit.titles[0])).toBeGreaterThanOrEqual(0.7);
    expect(compareSearchHit(cited, hit).match).toBe(false);
  });

  it("does not let year, author and page stand in for the title", () => {
    const cited = ref({ title: "One paper", first_author: "Smith", year: "2019", volume: "40", first_page: "377" });
    const hit = record({ via: "crossref", titles: ["Another paper entirely"], first_author: "Smith", year: "2019", volume: "40", first_page: "377" });
    expect(compareReference(cited, hit).match).toBe(true);
    expect(compareSearchHit(cited, hit).match).toBe(false);
  });

  it("matches a title Crossref returns with entity-encoded markup", () => {
    const cited = ref({ title: "NMR spectral analysis and hydrolysis studies of rebaudioside N, a minor steviol glycoside of Stevia rebaudiana Bertoni" });
    const hit = record({ via: "crossref", titles: ["NMR Spectral Analysis and Hydrolysis Studies of Rebaudioside N, a Minor Steviol Glycoside of &amp;lt;i&amp;gt;Stevia rebaudiana&amp;lt;/i&amp;gt; Bertoni"] });
    expect(compareSearchHit(cited, hit)).toEqual({ match: true, similarity: 1 });
  });

  it("for a title held only in free text, needs a long enough record title that is nearly all there", () => {
    const cited = ref({ text: "Huang, D. et al. Quantum dynamics of attractive and repulsive polarons in a doped MoSe2 monolayer. Phys. Rev. X 13, 011029 (2023)." });
    const same = record({ via: "crossref", titles: ["Quantum Dynamics of Attractive and Repulsive Polarons in a Doped MoSe2 Monolayer"] });
    const generic = record({ via: "crossref", titles: ["Quantum dynamics of polarons"] });
    expect(compareSearchHit(cited, same).match).toBe(true);
    expect(compareSearchHit(cited, generic).match).toBe(false);
  });
});

describe("titleOverlap", () => {
  it("gives no credit for one title inside another", () => {
    expect(titleOverlap("Paediatric Early Warning Scores", "Paediatric early warning scores and unplanned intensive care transfer in a Nairobi teaching hospital")).toBeLessThan(0.6);
    expect(titleOverlap("Tau and tauopathies.", "TAU AND TAUOPATHIES")).toBe(1);
  });
});

describe("recordFromSummary", () => {
  const doc = {
    uid: "27615390",
    title: "Tau and tauopathies.",
    vernaculartitle: "",
    authors: [{ name: "Arendt T" }, { name: "Stieler JT" }],
    pubdate: "2016 Sep",
    volume: "126",
    pages: "238-292",
    articleids: [{ idtype: "pubmed", value: "27615390" }, { idtype: "doi", value: "10.1016/j.brainresbull.2016.08.018" }],
  };

  it("maps an esummary document", () => {
    expect(recordFromSummary("27615390", doc)).toEqual({
      via: "pubmed",
      pmid: "27615390",
      doi: "10.1016/j.brainresbull.2016.08.018",
      titles: ["Tau and tauopathies."],
      first_author: "Arendt",
      year: "2016",
      volume: "126",
      first_page: "238",
    });
  });

  // Regression: a WHO guideline's PMID was reported as "not in PubMed".
  it("reads the title of a book record, which PubMed keeps in booktitle", () => {
    const book = { uid: "28079998", title: "", booktitle: "WHO Recommendations on Antenatal Care for a Positive Pregnancy Experience", pubdate: "2016", doctype: "book" };
    expect(recordFromSummary("28079998", book)).toMatchObject({
      pmid: "28079998",
      titles: ["WHO Recommendations on Antenatal Care for a Positive Pregnancy Experience"],
      year: "2016",
    });
  });

  it("returns null for a PMID PubMed does not have", () => {
    expect(recordFromSummary("99999999", { uid: "99999999", error: "cannot get document summary" })).toBeNull();
    expect(recordFromSummary("99999999", undefined)).toBeNull();
  });
});

describe("recordFromCrossref", () => {
  it("maps a Crossref work, adding the title with its subtitle", () => {
    const work = {
      DOI: "10.21037/atm.2017.04.01",
      title: ["Drawing Nomograms with R"],
      subtitle: ["applications to categorical outcome and survival data"],
      author: [{ family: "Zhang", given: "Zhongheng" }],
      issued: { "date-parts": [[2017, 5]] },
      volume: "5",
      page: "211-211",
    };
    expect(recordFromCrossref(work)).toEqual({
      via: "crossref",
      pmid: "",
      doi: "10.21037/atm.2017.04.01",
      titles: [
        "Drawing Nomograms with R",
        "applications to categorical outcome and survival data",
        "Drawing Nomograms with R applications to categorical outcome and survival data",
      ],
      first_author: "Zhang",
      year: "2017",
      volume: "5",
      first_page: "211",
    });
  });

  it("returns null for an empty work", () => {
    expect(recordFromCrossref({})).toBeNull();
    expect(recordFromCrossref(null)).toBeNull();
  });
});

describe("citationLine", () => {
  it("gives author, year, title and source for a structured reference", () => {
    expect(citationLine(refs[0])).toBe("Arendt 2016. Tau and tauopathies. Brain Res. Bull.");
  });

  it("gives the citation text when no title is marked up, shortened to one line", () => {
    expect(citationLine(refs[1])).toContain("Rinne, J. et al.");
    expect(citationLine(ref({ text: "x".repeat(300) }))).toHaveLength(160);
  });
});
