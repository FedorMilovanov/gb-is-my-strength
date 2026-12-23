# PDF Publishing & Quality Engineering — Research Wave 7

**Date:** 2026-12-02  
**Scope:** Unicode text integrity, bidi and language metadata, font-table integrity, bibliographic citation systems, structured-source validation, USFM parser/tooling evidence  
**Repository:** `FedorMilovanov/gb-is-my-strength`  
**Status:** research only; no production implementation authorized

## 1. Executive result

Wave 7 adds **63 new, unique primary-source URLs**. URLs were normalized and checked against the Wave 4, 5 and 6 documents and research comments on PR #2408 and PR #2409. Exact URL overlap: **0**.

| Research lane | New sources | Engineering value |
|---|---:|---|
| Unicode integrity, bidi, language and line-breaking tests | 20 | Prevent source-text mutation, broken combining sequences, RTL corruption and false line-break regressions |
| Font-table integrity and glyph coverage | 9 | Distinguish font validity, character coverage, shaping features and actual rendering quality |
| Citation styles and scholarly metadata | 16 | Reproducible citations, verified identifiers, controlled metadata retrieval and provenance |
| Structured-source validation and Scripture parsers | 18 | Layered XML/USFM validation, transformation and independent parser comparison |
| **Total** | **63** | |

The selection excludes general programming tutorials, SEO, marketing claims, repeated links and generic tool directories. The sources are standards, official registries, primary project repositories and executable conformance fixtures.

## 2. Executive findings

### 2.1 Canonical text must remain logical Unicode text — never pre-reordered for display

The Unicode Bidirectional Algorithm (UAX #9) works on logical-order text and derives visual ordering for display. ICU's documentation warns that visual-to-logical reversal is not reliably invertible: multiple logical strings can produce the same visual result, and there is no standard inverse algorithm.

**Implication:** store Hebrew/Greek/Arabic/English mixed text in logical order. Apply directionality at the markup/layout layer. Do not persist visual-order strings or attempt to repair them with heuristic reverse-string code.

The W3C Internationalization guidance recommends tightly wrapping opposite-direction inline phrases and applying a direction to the wrapper. When the direction is unknown at authoring time, `dir="auto"` or `bdi` isolates the phrase. The guidance discourages routine use of `bdo` and manual directional override characters for normal content.

### 2.2 Unicode normalization is useful for comparison/search, but it is not permission to rewrite the source

UAX #15 defines NFC/NFD/NFKC/NFKD. Canonically equivalent strings can have different code-point sequences. Compatibility normalization can also collapse distinctions that are meaningful for exact source preservation.

**Recommended boundary:**
- preserve the received/canonical source code-point sequence;
- record any normalization form used by an index or comparison process;
- compare normalized forms only in a clearly defined derived operation;
- never silently overwrite source text with NFKC or a guessed normalized form;
- keep the original bytes/checksum when textual provenance matters.

Unicode 18.0.0 provides explicit conformance fixtures for normalization, grapheme boundaries, line breaks, word breaks, sentence breaks and bidi. These are better regression fixtures than a handful of manually selected strings.

### 2.3 Grapheme clusters, word boundaries and line breaks are different algorithms

UAX #29 defines grapheme, word and sentence segmentation. UAX #14 defines line-break opportunities. They are not interchangeable with:
- code-point boundaries;
- UTF-16 code-unit offsets;
- glyph boundaries;
- shaping clusters;
- language-specific hyphenation.

This distinction matters for selection, search highlighting, annotations, cursor movement, verse ranges, combining marks and page composition. A renderer must not split a grapheme or shaping cluster simply because a JavaScript string index or PDF glyph index happens to fall there.

### 2.4 Line breaking and hyphenation need separate controls

Unicode UAX #14 defines general line-break opportunities. Language-specific hyphenation patterns add discretionary breaks inside words. The TeX pattern collection contains Russian patterns, but the Russian file is dated 2003 and is licensed under LPPL 1.2. The central repository explicitly warns that individual pattern files may have different licenses.

**Implication:** a hyphenation dictionary is not a spelling authority and should not alter stored text. Treat it as a renderer hint, pin the exact pattern/version/license, and compare output against a Russian editorial dictionary and human proofreading. Do not assume the pattern repository's general license applies to every file.

### 2.5 Language tags are metadata, not decorative labels

BCP 47 (RFC 5646) defines language-tag syntax; RFC 4647 defines filtering and lookup. IANA's Language Subtag Registry is the live source of registered language/script/region subtags.

For publication markup:
- use a document-level language;
- mark language changes on the smallest meaningful span;
- distinguish language from script and region;
- use `lang` in HTML and `xml:lang` in XML;
- use correct tags for original-language quotations, e.g. Hebrew/Greek spans, rather than relying on font selection or visual appearance.

This improves assistive-technology pronunciation, language-sensitive line breaking, hyphenation and metadata interoperability.

### 2.6 Font validity, glyph coverage and correct shaping require separate evidence

The OpenType tables have distinct responsibilities:
- **cmap** maps Unicode character codes to default glyph IDs; a missing character maps to `.notdef`;
- **GSUB** performs glyph substitutions, including contextual forms and ligatures;
- **GPOS** positions glyphs and combining marks, including mark-to-base and mark-to-mark attachment.

A font may parse correctly but still lack a required character, fail to shape a script, position diacritics poorly or be unsuitable for PDF text extraction.

The OpenType Sanitizer (OTS) validates and sanitizes font structures; it is not a visual-quality certification. Its tests check acceptance of benign fonts, rejection of malformed/malicious fonts and safe loading of transcoded output.

fontTools can inspect font tables and subset fonts. Its subsetter preserves many layout features by default, but subsetting still needs a corpus-driven test: the selected Unicode characters and glyphs must retain the substitutions/positioning required by the actual text. The `.notdef` mapping and PDF text extraction must also be checked.

### 2.7 Citation formatting and bibliographic facts must be separate layers

Citation Style Language (CSL) defines machine-readable rules for citations and bibliographies. The CSL ecosystem separates:
- citation style XML;
- localized terms/date formats;
- CSL-JSON bibliographic input;
- the processor that applies the style.

The official CSL schema validates style/locale structure, while citeproc-js is one processor with a large integration fixture set. A valid CSL style does not prove that the bibliographic metadata itself is accurate.

**Implication:** keep verified source facts (author, title, edition, publisher, date, pages, DOI/URL) separate from the formatted citation string. Citation formatting should be deterministic and should not invent missing fields.

### 2.8 Crossref, DataCite, ORCID and ROR are complementary registries

- **Crossref** provides DOI metadata deposited by members and trusted sources; it includes works, journals, members, funders, licenses, ORCID/ROR identifiers and update information. Its records are not a guarantee that every bibliographic field is complete or error-free.
- **DataCite** provides DOI metadata retrieval through its public API and creation/update functions through authenticated repository/member APIs.
- **ORCID** identifies researchers. The Public API is read-only and requires registered credentials; member APIs provide additional write/update functionality. Authenticated ORCID IDs are preferable to manual entry.
- **ROR** identifies research organizations and offers a public REST API and data dump.

Use registry data as evidence and enrichment with provenance, not as an automatic authority that silently overwrites a reviewed bibliography.

### 2.9 XML validation should be layered: grammar, assertions, transformation

For structured source formats, the standards and tools have distinct roles:

| Layer | Appropriate mechanism | What it proves |
|---|---|---|
| XML well-formedness and namespace correctness | XML 1.0 + Namespaces | Syntax and namespace structure |
| Structural constraints | RELAX NG or XSD 1.1 | Document matches the declared grammar/schema |
| Cross-field and semantic assertions | ISO Schematron | Contextual rules and invariants not conveniently expressed in a grammar |
| Deterministic transformation | XSLT 3.0 + XPath 3.1 | Repeatable conversion from source model to a derived representation |

The current Schematron standard is **ISO/IEC 19757-3:2025**. The 2020 edition has been withdrawn; a new work item is already under development. Do not pin new documentation to the withdrawn 2020 edition.

### 2.10 USFM parsing should be checked against the technical committee's own materials

The USFM/X Technical Committee repository contains grammar, markers, Schematron, testing and test data. The `usfmtc` Python module describes itself as a reference implementation for reading/writing USFM, USX and USJ and includes Scripture Reference support.

Bridgeconn's USFM Grammar supports USFM 3.x, USX and USJ, validation/error detection, conversion and round-tripping; its auto-fix feature is explicitly experimental. unfoldingWord's `usfm-js` is a bidirectional USFM/JSON converter with a defined verse-object representation.

**Recommended validation strategy:** do not choose a parser by convenience alone. Pin versions, run official TC tests, compare two independent parsers on a rights-cleared corpus, check round-trip invariants and review all warnings. Do not use experimental auto-fix to rewrite source files.

## 3. Architecture decisions for our stack

### A. Keep the source text immutable

For any canonical Scripture or editorial text:
- preserve the original source file and its checksum;
- retain logical Unicode order;
- record the source format/version and language tags;
- store normalized/search indexes as derived artifacts;
- never silently normalize, reverse, hyphenate or repair canonical text.

### B. Build a small text-integrity regression corpus

If we ever change text handling or print rendering, use a small curated corpus containing:
- Russian text with ё, combining marks and punctuation;
- Greek polytonic text and combining diacritics;
- Hebrew with niqqud and cantillation;
- Hebrew/Greek quotations embedded in Russian prose;
- numerals, ranges, footnote markers and cross-reference labels;
- words near line-break/hyphenation boundaries.

Run Unicode 18 conformance fixtures for the algorithms the implementation claims to support, then run project-specific expected-output fixtures. Do not require every engine to implement every optional Unicode algorithm if the application does not use it.

### C. Separate font checks from visual proof

For each shipped font:
1. inspect `cmap` coverage against the actual content corpus;
2. inspect GSUB/GPOS features for scripts in scope;
3. run OTS validation;
4. render the corpus in the target browsers/PDF engine;
5. inspect mark placement, ligatures, missing glyphs, line metrics and PDF text extraction;
6. if subsetting is used, repeat the same checks on the subset output.

OTS pass is only a font-file integrity signal, not a typography PASS.

### D. Make bibliography deterministic and auditable

If a formal bibliography/citation system becomes necessary:
- store bibliographic records as structured CSL-JSON or another explicit source model;
- keep source URL/DOI and retrieval date;
- preserve original deposited metadata separately from editorial corrections;
- apply a pinned CSL style and processor version;
- validate the style against the CSL schema;
- use Crossref/DataCite/ORCID/ROR only as traceable metadata sources;
- preserve missing values rather than inventing author, publisher, date or page data.

This is conditional. The existing site may not need a full citation processor for every article.

### E. Use USFM validation as a source gate, not a renderer dependency

A future source validation job could:
- parse with the USFMTC reference implementation;
- validate against official grammar/schemas and TC tests;
- parse with Bridgeconn as an independent implementation;
- compare normalized USJ structures while retaining original USFM;
- check book/chapter/verse coverage, milestone balance, note/reference structure and unknown markers;
- fail on unreviewed parser warnings;
- never auto-fix canonical source in CI.

## 4. Explicit non-actions

- No changes to production Reader Print source, CSS, JS, workflow or content.
- No new runtime dependency from ICU, fontTools, OTS, CSL, citeproc-js, Crossref, DataCite, ORCID, ROR, Jing, SchXslt or USFM parser projects.
- No automatic Unicode normalization of canonical text.
- No visual-order storage or string reversal for Hebrew/Arabic.
- No language-specific hyphenation that changes source text.
- No font subsetting without a script-aware glyph/feature regression corpus.
- No automatic citation enrichment that overwrites reviewed source facts.
- No SBLGNT or other copyrighted source-text redistribution through citation/metadata tooling.
- No parser auto-fix on canonical USFM.
- No claim that XML schema validation proves editorial correctness or biblical textual accuracy.

## 5. Immediate actions

1. Keep PR #2409 research-only and review Waves 4–7 together.
2. If a text-rendering change is proposed, first create a minimal Unicode corpus and a reproducible PDF/DOM fixture.
3. If font files are changed, run OTS + cmap/GSUB/GPOS inspection + actual target-renderer proof.
4. If citations become a structured product feature, run a small CSL pilot using one style, a fixed processor version and manually verified records.
5. If USFM enters a future build/import pipeline, compare USFMTC and Bridgeconn outputs against the official TC test data before selecting a parser.
6. Keep the production Reader/Print architecture unchanged unless a concrete, reproducible failure justifies a narrowly scoped fix.

## 6. Reference library — 63 additional unique sources

All 63 URLs below are new relative to Waves 4–6 and the research comments checked for this wave. Version and status labels are intentional. The Unicode test fixtures are version-pinned to Unicode 18.0.0.

### A. Unicode integrity, bidi, language and line breaking — 20

1. [Unicode 18.0.0](https://www.unicode.org/versions/Unicode18.0.0/) — versioned release index and data.
2. [Unicode 18.0.0 UCD](https://www.unicode.org/Public/18.0.0/ucd/) — version-pinned character-property and test data.
3. [NormalizationTest.txt](https://www.unicode.org/Public/18.0.0/ucd/NormalizationTest.txt) — NFC/NFD/NFKC/NFKD conformance fixtures.
4. [GraphemeBreakTest.txt](https://www.unicode.org/Public/18.0.0/ucd/auxiliary/GraphemeBreakTest.txt) — grapheme-cluster boundary fixtures.
5. [LineBreakTest.txt](https://www.unicode.org/Public/18.0.0/ucd/auxiliary/LineBreakTest.txt) — line-break conformance fixtures.
6. [WordBreakTest.txt](https://www.unicode.org/Public/18.0.0/ucd/auxiliary/WordBreakTest.txt) — word-boundary conformance fixtures.
7. [SentenceBreakTest.txt](https://www.unicode.org/Public/18.0.0/ucd/auxiliary/SentenceBreakTest.txt) — sentence-boundary conformance fixtures.
8. [BidiTest.txt](https://www.unicode.org/Public/18.0.0/ucd/BidiTest.txt) — bidirectional algorithm conformance fixtures.
9. [BidiCharacterTest.txt](https://www.unicode.org/Public/18.0.0/ucd/BidiCharacterTest.txt) — character-level bidi conformance fixtures.
10. [ICU Normalization](https://unicode-org.github.io/icu/userguide/transforms/normalization/) — canonical equivalence and normalization APIs.
11. [ICU BiDi Algorithm](https://unicode-org.github.io/icu/userguide/transforms/bidi.html) — logical/visual order and bidi implementation guidance.
12. [RFC 5646 / BCP 47](https://www.rfc-editor.org/rfc/rfc5646.html) — language-tag syntax and semantics.
13. [RFC 4647](https://www.rfc-editor.org/rfc/rfc4647.html) — language-tag filtering and lookup.
14. [IANA Language Subtag Registry](https://www.iana.org/assignments/language-subtags-tags-extensions) — registered language/script/region subtags.
15. [W3C Inline Bidi Markup](https://www.w3.org/International/articles/inline-bidi-markup/) — correct markup for mixed RTL/LTR phrases.
16. [W3C Language Tags in HTML and XML](https://www.w3.org/International/articles/language-tags/) — language metadata in structured documents.
17. [W3C Declaring Language in HTML](https://www.w3.org/International/questions/qa-html-language-declarations.en) — `lang` declaration rules.
18. [W3C Choosing a Language Tag](https://www.w3.org/International/questions/qa-choosing-language-tags) — choosing language/script/region subtags.
19. [TeX Hyphenation Patterns](https://github.com/hyphenation/tex-hyphen) — maintained UTF-8 hyphenation pattern collection; per-file licensing varies.
20. [Russian TeX Hyphenation Patterns](https://github.com/hyphenation/tex-hyphen/blob/master/hyph-utf8/tex/generic/hyph-utf8/patterns/tex/hyph-ru.tex) — Russian patterns dated 2003; LPPL 1.2; treat as a candidate, not an editorial dictionary.

### B. Font-table integrity and glyph coverage — 9

21. [OpenType GSUB](https://learn.microsoft.com/en-us/typography/opentype/spec/gsub) — glyph substitution, ligatures and script shaping.
22. [OpenType GPOS](https://learn.microsoft.com/en-us/typography/opentype/spec/gpos) — glyph positioning and diacritic mark placement.
23. [OpenType cmap](https://learn.microsoft.com/en-us/typography/opentype/spec/cmap) — character-to-glyph mapping and `.notdef` behavior.
24. [fontTools subset](https://fonttools.readthedocs.io/en/stable/subset/) — subsetter and optimizer with OpenType layout-feature closure.
25. [fontTools ttLib](https://fonttools.readthedocs.io/en/stable/ttLib/) — inspect OpenType/TrueType tables, metrics and glyphs.
26. [OpenType Sanitizer](https://github.com/khaledhosny/ots) — validate and sanitize TTF/OTF/WOFF/WOFF2 files.
27. [OTS Design Document](https://github.com/khaledhosny/ots/blob/main/docs/DesignDoc.md) — parsing, validation and safe transcoding model.
28. [OTS How To Test](https://github.com/khaledhosny/ots/blob/main/docs/HowToTest.md) — malformed-font rejection and idempotent transcoding tests.
29. [Google Fonts Glyphsets](https://github.com/googlefonts/glyphsets/blob/main/README.md) — curated glyph requirements for commissioned font designs; not a universal standard.

### C. Citation styles and scholarly metadata — 16

30. [CSL 1.0.2 Specification](https://github.com/citation-style-language/documentation/blob/master/specification.rst) — machine-readable citation, note and bibliography formatting.
31. [CSL 1.0.2 Release Notes](https://github.com/citation-style-language/documentation/releases/tag/v1.0.2) — supported item types, variables and behavior changes.
32. [CSL Schemas](https://github.com/citation-style-language/schema) — Relax NG for style/locale XML and CSL-JSON input.
33. [CSL Styles](https://github.com/citation-style-language/styles) — official curated styles and version branches.
34. [CSL Locales](https://github.com/citation-style-language/locales) — official translations, date formats and localized terms.
35. [citeproc-js](https://github.com/Juris-M/citeproc-js) — JavaScript CSL processor and large integration fixture set; assess maintenance/technical debt before adoption.
36. [citeproc-js Getting Started](https://citeproc-js.readthedocs.io/en/latest/setting-up.html) — setup and test workflow.
37. [Crossref REST API Tips](https://www.crossref.org/documentation/retrieve-metadata/rest-api/tips-for-using-the-crossref-rest-api/) — cursor pagination, caching, polite pool and rate limits.
38. [Crossref REST API Swagger](https://api.crossref.org/swagger-ui/index.html) — endpoint and parameter reference.
39. [Crossref Schema Library](https://www.crossref.org/documentation/schema-library/) — current XML deposit and resource schemas.
40. [Crossref Schema Versions](https://www.crossref.org/documentation/content-registration/metadata-deposit-schema/schema-versions/) — current recommended metadata schema 5.5.0 and deprecation schedule.
41. [Crossref Metadata Retrieval](https://www.crossref.org/documentation/retrieve-metadata/) — REST, XML, content negotiation and OAI-PMH options.
42. [ORCID API Tutorials](https://info.orcid.org/documentation/api-tutorials/) — authenticated identifiers, read, write and search.
43. [ORCID Read Data Tutorial](https://info.orcid.org/documentation/api-tutorials/api-tutorial-read-data-on-a-record/) — public/member API and message schema 3.0.
44. [ORCID Public API](https://info.orcid.org/what-is-orcid/services/public-api/) — non-member public lookup and OAuth requirements.
45. [ROR FAQ](https://ror.org/about/faqs/) — organization identifiers, public REST API and data dump.

### D. Structured-source validation and Scripture parsers — 18

46. [XML 1.0 Fifth Edition](https://www.w3.org/TR/xml/) — well-formedness, character repertoire and parsing.
47. [Namespaces in XML 1.0](https://www.w3.org/TR/xml-names/) — qualified names and namespace identity.
48. [XML Schema 1.1 Part 1](https://www.w3.org/TR/xmlschema11-1/) — structural constraints and schema validation.
49. [XML Schema 1.1 Part 2](https://www.w3.org/TR/xmlschema11-2/) — datatypes and lexical/value spaces.
50. [XSLT 3.0](https://www.w3.org/TR/xslt-30/) — W3C Recommendation for XML transformations.
51. [XPath 3.1](https://www.w3.org/TR/xpath-31/) — W3C Recommendation for addressing XML trees and sequences.
52. [RELAX NG Specification](https://www.oasis-open.org/committees/relax-ng/spec.html) — grammar-based validation for XML.
53. [Jing/Trang](https://github.com/relaxng/jing-trang) — RELAX NG validation and schema conversion.
54. [ISO/IEC 19757-3:2025](https://www.iso.org/standard/85625.html) — current published Schematron rule-based validation standard.
55. [ISO/IEC AWI 19757-3](https://www.iso.org/standard/93506.html) — next Schematron revision; work item only.
56. [SchXslt](https://github.com/schxslt/schxslt) — XSLT-based Schematron processor.
57. [TEI Customization](https://www.tei-c.org/guidelines/customization/) — ODD, schema subsets, Roma and generated RNG/XSD/DTD.
58. [Roma ODD Editor](https://roma2.tei-c.org/) — current TEI 4.12.0 customization tool.
59. [USFM Technical Committee Documents](https://github.com/usfm-bible/tcdocs) — grammar, markers, schemas, Schematron and test data.
60. [USFMTC Reference Implementation](https://github.com/usfm-bible/usfmtc) — Python implementation for USFM, USX, USJ and Scripture References.
61. [USFM Grammar](https://github.com/Bridgeconn/usfm-grammar) — Tree-sitter USFM 3.x parser, validator and round-trip converters.
62. [unfoldingWord usfm-js](https://github.com/unfoldingWord/usfm-js) — bidirectional USFM/JSON converter and verse objects.
63. [USFM Development Policy](https://docs.usfm.bible/usfm/3.2/development-policy.html) — versioning, syntactic expansion and stability contract.

## 7. Source/status notes

- Unicode 18.0.0 test files are version-pinned conformance fixtures; use the test files matching the Unicode version claimed by the implementation.
- UAX #9 works on logical text. Visual-order storage and heuristic reverse conversion are unsafe.
- Normalization conformance does not authorize rewriting the canonical source. Preserve source bytes and code points; normalize only in a documented derived process.
- The Russian hyphenation file is dated 2003 and licensed LPPL 1.2. The central TeX repository warns that file licenses vary.
- Google Fonts glyphsets are a commissioned-font requirement set, not a universal script-coverage standard.
- OTS validates/sanitizes font structures; it does not certify visual quality, glyph coverage or PDF text extraction.
- CSL 1.0.2 is the current stable specification referenced by the official style repository in this research; verify again before pinning a processor/schema.
- Crossref metadata is deposited by members and trusted sources; it can be incomplete or corrected later. Use rate limits, cursors and caching as documented.
- ORCID Public API is read-only; write/update access requires member API permissions.
- ISO/IEC 19757-3:2025 is the current published Schematron standard. The 2020 edition is withdrawn; a new revision is under development.
- USFM Grammar's automatic repair feature is explicitly experimental. Do not use it on canonical source files.
- USFMTC describes its Python module as the reference implementation; independent parser comparison is still useful for finding implementation defects, but the committee's specification and test corpus remain the primary standard.
- XSLT/XPath/schema validation proves structural or transformation behavior, not editorial or biblical textual accuracy.

**Final decision:** Wave 7 supplies a precise source-text integrity and validation toolbox. It does not justify changing the Reader/Print runtime. The highest-value future checks are a pinned Unicode conformance corpus, font-table/render proof, layered USFM validation and structured bibliography provenance — all as optional, isolated QA gates when a real production requirement exists.
