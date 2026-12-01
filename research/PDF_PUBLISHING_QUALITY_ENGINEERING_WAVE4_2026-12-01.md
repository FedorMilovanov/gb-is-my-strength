# PDF Publishing & Quality Engineering — Research Wave 4

**Date:** 2026-12-01  
**Scope:** additional research for long-form reading, theological publishing, PDF quality assurance, scholarly-source capture, historical OCR, multilingual typography and print production.  
**Status:** research-only; no production implementation is proposed by this document.

This wave deliberately stays separate from PR #2408 (D9 Reader Print). Earlier research waves already covered Typefi, Mediawide, RWS XPP, PDFix, Gotenberg, Prince, Antenna House, Vivliostyle, Paged.js, IronPress, Forme, Fullbleed, Nutrient, OpenDataLoader, Paged, DesignCraft, Typst, EPUB, and the first PDF/UA and Unicode reference set. This document adds a different set of tools and source-workflow capabilities rather than repeating those comparisons.

## 1. Executive findings

### 1.1 PTXprint — strongest ready-made scripture-publication candidate

PTXprint is the strongest off-the-shelf scripture-native candidate found in this wave. SIL documents it as a free, MIT-licensed publication tool that reads Paratext USFM files or Digital Bible Library (DBL) bundles and produces Scripture PDFs. It is not a general HTML/CSS renderer and is not a replacement for the live Reader Print path.

**Why it is unusually relevant:**
- Page sizes, margins, columns, fonts, spacing, footnotes, cross-references, glossary markup and illustrations.
- Diglot and polyglot output, including chapter/verse alignment; interlinear word-for-word output from Paratext data.
- Single- and two-column layouts, mixed column layouts across books, flexible book order, TOC, glossary/index/front matter, marginal verses and thumb tabs.
- Left-to-right, right-to-left and top-to-bottom text flows; Graphite font support, Unicode-script digits, font fallback and custom XeTeX code.
- Configuration sharing and job archives designed to reproduce the same output later.
- Russian is listed among the localized interface languages; this is UI localization, not a substitute for testing Russian/Greek/Hebrew document content.

**Version and output-profile caveats:**
- The PTXprint release notes list version 3.1.11 dated 27 November 2026. However, the directly opened download page still displays Windows/macOS 3.1.10 dated 24 November and Linux packages at 3.0.17 dated 27 March. The download listing and release notes are temporarily inconsistent; verify the actual installer asset before pinning a version.
- Version 3.1's Automatic Page Filler is explicitly experimental. Treat it as an optional assistive feature, not a deterministic pagination guarantee.
- The feature page documents PDF/X-1a:2003 output; the 3.1 release notes separately describe Archive output as PDF 2.0 conforming to PDF/A-4 and PDF/X-6. These are output-profile claims that require independent validation on generated files.
- The reviewed PTXprint pages document print/archive profiles but do not claim PDF/UA output. Do not infer tagged-PDF accessibility from PDF/A or PDF/X conformance.

**PTXprint versus Publishing Assistant:** both are purpose-built for scripture publications. PTXprint is standalone, faster for iterative layout trials and does not require commercial desktop software. Publishing Assistant uses InDesign, offers direct visual interaction and a higher ceiling for manual final refinement, but requires an Adobe Creative Cloud subscription and more specialist training; its initial typesetting cycle is slower.

**Decision:** after D9 is accepted, run PTXprint and Publishing Assistant against the same small, rights-cleared USFM corpus. Keep SILE as the custom-engine option if bespoke grid/apparatus requirements exceed both; keep Tectonic as a reproducibility/TeX baseline. Do not migrate website article content into USFM or add PTXprint to the production site as part of this POC.

### 1.2 SILE — strongest custom-engine experiment for bespoke Bible-grid layouts

SILE is not a word processor or a browser renderer. It is a programmable typesetting system that evaluates paragraph and page breaks globally, exposes a Lua extension model, and can transform structured XML input into PDF. Its own documentation explicitly calls out grid typesetting as a requirement for Bible production and explains how a short extension package can implement it.

**Why it matters:** this is a rare, directly relevant capability for a future scripture/monograph product with fixed baseline grids, marginal references, parallel columns, apparatus and carefully controlled page composition.

**Limitations:** SILE has a smaller package ecosystem than TeX/LaTeX and requires specialist engineering. It is not a drop-in renderer for arbitrary existing HTML/CSS and must not replace the live Reader Print path.

**Decision:** keep SILE as the custom-engine fallback if PTXprint and Publishing Assistant cannot satisfy a proven requirement. Do not start implementation before D9 is closed.

### 1.3 Tectonic / LuaTeX / ConTeXt — reproducible and high-control book production

- **Tectonic 0.17.0** is a self-contained XeTeX/TeXLive engine, downloads its bundle dependencies, uses Unicode/OpenType fonts and can run non-interactively in CI. Its bundle model is useful for reproducible builds.
- **LuaTeX** exposes a programmable engine with modern Unicode and directionality support; its manual warns that the binary is the definitive behaviour contract, so pin the engine and matching manual.
- **ConTeXt MkIV** offers very fine control over pages, typography, XML processing, publications and multilingual composition. It is powerful but has a steep learning curve and a smaller pool of developers.

**Critical negative finding:** CTAN currently marks both the KOMA-Script bundle (including scrbook) and the Memoir class as **Tagged PDF – incompatible**. They may still be useful for visual book composition, but they must not be treated as accessible-PDF candidates unless a separate tagging path is proven against the target PDF/UA profile. This is a concrete compatibility warning, not a theoretical concern. [KOMA-Script CTAN record](https://ctan.org/pkg/koma-script) · [scrbook CTAN record](https://ctan.org/pkg/scrbook) · [Memoir CTAN record](https://ctan.org/pkg/memoir).

**Decision:** use Tectonic as a second implementation baseline only if the scripture-native PTXprint/Publishing Assistant comparison exposes a real requirement gap. Benchmark on the same structured source before considering ConTeXt. Do not select any engine from screenshots alone; compare actual page breaks, text extraction, font coverage and tagged-PDF capability.

### 1.4 Affinity Publisher — useful premium desktop book-production workflow

Affinity's Books panel manages chapters as one publication, synchronizes master pages/styles/palettes, updates page/list/note numbering, checks chapter preflight status and exports a single PDF. Its preflight can run live or on demand.

**Why it matters:** it is a practical reference for human-led final book assembly and preflight, not a headless website renderer or automated PDF service.

### 1.5 callas / Enfocus / Kodak / Adobe — premium prepress QA, not PDF/UA certification

- callas pdfToolbox provides Desktop, Server, CLI, SDK and API integration paths for PDF analysis, correction, conversion and preflight.
- Enfocus PitStop Server exposes CLI documentation, Action and Global Changes manuals, preflight checks and report templates.
- Kodak Prinergy Preflight+ is based on callas preflight architecture and supports industry profiles such as Ghent PDF Workgroup; it is integrated into a larger refine/color/trapping/imposition workflow.
- Adobe InDesign preflight profiles cover links, color, images, objects, text and document conditions.

**Decision:** these are serious candidates only for a separately approved print-on-demand / commercial prepress lane. They do not prove semantic reading order, meaningful alt text or PDF/UA conformance, and they are unnecessary for ordinary browser Print.

### 1.6 OCR: separate high-throughput recognition from scholarly transcription

**ABBYY FineReader PDF 16** is a strong commercial baseline for printed historical documents and broad language coverage. Its specification lists 198 recognition languages (53 with dictionary support), while a separate support-language page lists 201 and explicitly warns that counts may vary by product version. The language list includes Greek, Hebrew, Russian, Russian old spelling and Russian with stress marks. The product specification also lists PDF/UA and multiple PDF/A profiles among export formats. This makes FineReader a particularly relevant benchmark for theological source scans, but its PDF/UA export claim still requires independent validation and human reading-order review.

**Kraken 7.2 is the current release** (20 November 2026). It updates the default BLLA segmentation model, improves polygonization, and fixes neural reading order with combined models. The published multilingual recognition architecture and language benchmark table are from 7.1 (5 August 2026): medium-model WER is 44.03% for Ancient Greek and 33.66% for Church Slavonic in the listed test sets. The 7.2 release notes do not publish a new recognition CER/WER table, so do not present those 7.1 numbers as measured 7.2 accuracy. Treat Kraken as a strong historical OCR/HTR research candidate, but not a source of publication-ready text without human correction.

**eScriptorium + Kraken / OCR-D** provide a human-in-the-loop workflow: segmentation, OCR/HTR, training, correction, layout coordinates and export to PAGE XML / ALTO. OCR-D explicitly notes that segmentation quality varies substantially across pages and provides CER/WER evaluation and conversion stages. This is a better research workflow for difficult historical sources than blind OCR of a whole PDF.

**Cloud OCR caution:** Google Document AI Enterprise OCR advertises more than 200 languages and structured layout extraction; Azure Document Intelligence returns paragraph roles, tables and page structure. These are useful comparison candidates, but rights-restricted or unpublished source scans should not be sent to a hosted processor until retention, region, processing terms and data residency have been approved.

### 1.7 IIIF + institutional archives — a better provenance model for source citations

The BnF Gallica API can return full text and per-page ALTO OCR for indexed documents. IIIF Presentation 3.0 can represent a compound object and its page sequence; IIIF Image 3.0 can deliver image regions/sizes/rotation; IIIF Content Search 2.0 can search annotations attached to a Manifest or Canvas. The W3C Web Annotation model supplies selectors for text fragments.

**Potential value:** a research citation can point to an exact scan page and text fragment, not merely a generic PDF URL. Preserve both the transcription and the facsimile reference. A text quote selector should be accompanied by prefix/suffix context and a stable page/Canvas anchor because offsets can change when OCR is corrected.

### 1.8 Editorial linting and bibliographic APIs — useful as review layers, not authorities

- **Vale** is a prose style linter, not a general grammar checker. It can encode house terminology, capitalization, citation conventions and editorial rules in CI.
- **LanguageTool** supports Russian, but its own language page makes clear that rule coverage differs by language and plan. Use it as a suggestion engine, not an automatic editor of theological prose.
- **textlint** parses Markdown/text/HTML into an AST and applies pluggable rules. This makes it suitable for repository-specific editorial contracts.
- **Zotero Web API v3**, **OpenAlex** and **DataCite** can normalize and retrieve bibliographic metadata. They are not complete catalogs of historical theological literature; absence of a DOI or record is not evidence that a source does not exist.

### 1.9 Fonts: test actual script coverage, not just family names

- **Gentium 7** is the stronger SIL candidate when full Greek, Cyrillic and Latin are required.
- **Charis 7** is a readable serif for Latin/Cyrillic, but SIL's own documentation warns that its Greek coverage is not intended for general Greek-language typesetting.
- **Ezra SIL 2.51** is specifically designed around the square Hebrew letterforms and cantillation traditions of Biblia Hebraica Stuttgartensia; Ezra SIL and Ezra SIL SR intentionally differ in cantillation-mark placement.
- The archived **Apparatus SIL** reference explains Biblical Greek/Hebrew apparatus glyph coverage and notes that the glyphs are also present in Charis, Doulos SIL, Gentium and Andika families.
- **FontBakery** can run OpenType/font checks in CI and emit JSON reports, but font-file validation does not replace PDF-level embedded-font and glyph-rendering tests.

**Critical Hebrew warning:** Ezra SIL 2.51 explicitly says that texts converted to NFC or NFD canonical order will not display correctly with these fonts; the font expects a particular character sequence/order. Do not run generic Unicode normalization over Biblical Hebrew content before testing the exact Ezra SIL input sequence. Preserve the source codepoints and build a visual witness for niqqud, cantillation, holam-waw and furtive patah.

**Decision:** build a small approved font specimen and glyph-coverage witness before changing site fonts or embedding a book-production font stack.

### 1.10 PDF libraries have sharply different validation scopes

- **pikepdf** can inspect/manipulate PDFs and its optional PDF/A module validates only the basic PDF/A-1b, PDF/A-2b and PDF/A-3b profiles. Its own docs explicitly say it is not a certification and not a validator for PDF/UA, PDF/A levels A/U or PDF/A-4. Use veraPDF for authoritative PDF/A profile validation.
- **Apache PDFBox** can extract Unicode text, create/manipulate PDFs, render pages and perform PDF/A-1b preflight. It is useful for an independent extraction/checking implementation, not a PDF/UA authority.
- **MuPDF mutool draw** can render pages and export plain, HTML or structured XML/JSON text. This makes it a useful second implementation for raster and extraction comparisons.
- **PDFium** is the PDF engine embedded in Chromium's PDF viewer. Its public API is useful for understanding or embedding Chromium's PDF viewing stack, but it is not an independent rendering oracle for D9 because it shares the Chromium/PDFium lineage.

## 2. Recommended architecture boundaries

| Lane | Appropriate tools | What they should not replace |
|---|---|---|
| Live Reader Print | Existing Chromium + semantic DOM + current D9 runtime | Do not replace with SILE, TeX, ConTeXt, Affinity or a second HTML renderer |
| Future scripture/monograph composition | SILE first; Tectonic second; ConTeXt as specialist comparison | Not a drop-in print renderer for the current site |
| Human-led premium book assembly | Affinity Publisher Books panel; InDesign as existing enterprise baseline | Not a CI-only renderer or semantic PDF/UA validator |
| Commercial print/prepress | callas pdfToolbox, Enfocus PitStop, Kodak Prinergy, Adobe InDesign preflight | Not a PDF/UA or reading-order certification |
| Historical scan transcription | ABBYY baseline; Kraken + eScriptorium; OCR-D; Transkribus | OCR output is not authoritative text without review |
| Cloud document extraction | Google Document AI, Azure Document Intelligence | Do not send sensitive/rights-restricted scans before terms and residency review |
| Source-page provenance | BnF Gallica, IIIF, W3C Web Annotation, HTRC | Metadata and OCR are not substitutes for inspecting the primary scan |
| Editorial consistency | Vale, LanguageTool, textlint, Hunspell dictionaries | Never auto-apply suggestions to source theology or quotations |
| Font QA | FontBakery + SIL font specimens + PDF embedded-font checks | Passing a font linter does not prove all glyphs render correctly in the final PDF |

## 3. BITS and DocBook: structured-book source models

BITS 2.2 is an XML model for STM books based on JATS 1.4. It provides schemas and a book-part interchange package. It is not a NISO standard and is oriented toward scholarly/technical book exchange. It is useful as a reference for modular book/chapter structure, metadata and interchange, not as a mandate to migrate this repository.

DocBook 5.2.1 was listed by its maintainers as the current schema release dated 19 March 2026. DocBook is a general vocabulary for books and papers and has RELAX NG and Schematron schemas. It is a plausible structured source for a future technical/theological monograph, but it does not solve visual composition by itself.

**Practical choice:** keep current Astro/Markdown source unchanged. If a separate book product is approved, create a narrow canonical export model from existing content and prove lossless round-trip of headings, footnotes, quotations, Scripture references, tables, figures, bibliography and source-page anchors before selecting BITS, DocBook, SILE or TeX.

## 4. Proposed post-D9 POC — narrow and measurable

Do not start this POC while the current D9 repair is active. Once the owner has accepted D9 and the live print matrix is green, compare only a small, rights-cleared corpus:

1. One long Russian article with headings, quotes, footnotes and Scripture references.
2. One article containing Greek words with breathing marks/accents and Hebrew with niqqud/cantillation.
3. One historical scan with a known transcription and page images.
4. One 100–150 page monograph with table of contents, notes, cross-references, bibliography and index.
5. The known terminal-card witness from the D9 repair, retained as a regression fixture.

### Scripture-specific coverage (reused Wave 3 source; not counted as a new reference)

Do not choose a random Bible excerpt and call it representative. Scribe's public Bible QC checklist recommends a coverage sample spanning Genesis 1, Exodus 20, Ezra 4, Psalms 1–5, Daniel 4, Matthew 1–5, Galatians 2 and Revelation 7. Use this as a test-design reference, not as a normative standard or proof that any engine supports the required layout.

The same checklist identifies the following failure classes for the corpus and visual review:
- Main text plus optional matter: translator notes, cross-references, study notes, book/section introductions, preface, concordance, reading calendar and maps.
- Footnote sigla, duplicate footnotes on a page, cross-reference grouping and overflow/runover treatment.
- Poetry: tertiary indents, verse-number and sigla alignment, hyphenation policy and special treatment of Selah.
- Hebrew words in Psalm headings, running heads, chapter starts/ends, one-chapter books and two-column page balance.
- Special characters, combining Unicode, font requirements, hanging elements and typography tolerances.
- Final text-integrity comparison against the authoritative Bible database, in addition to proofreading and ordinary typeset QA.

For a physical-print sample, review selected pages at 100% and check the actual paper stock/bleed-through with the printer's sample. Preserve the source text/database and the exact generated PDF so visual corrections cannot silently alter Scripture content.

Start with the scripture-native pair **PTXprint vs Publishing Assistant** on the same USFM input, because both are designed for scripture production. Use SILE only if a documented grid/apparatus requirement is not met; use Tectonic as a reproducibility baseline, and ConTeXt only if the first comparisons expose a concrete need. Compare against a human-produced Affinity Publisher sample where useful. Do not run every product at once.

### Required measurements

- **Layout:** physical page boxes, page count, margins, line breaks, widows/orphans, chapter starts, footnote placement, running heads, table/figure breaks.
- **Visual:** page raster diff, glyph clipping, image quality, contrast and consistent typography.
- **Text:** Unicode round-trip, extraction order, no missing/duplicated text, no content mutation caused by hyphenation or normalization.
- **Scripts and source model:** Russian/Cyrillic, Greek Extended, Hebrew niqqud/cantillation, mixed LTR/RTL runs, transliteration and combining marks; confirm USFM/DBL preservation of verse markers, notes, cross-references and peripheral books, and measure any conversion needed from the repository's Markdown/MDX sources.
- **Semantics:** document language, headings, lists, table headers, links, bookmarks, figure alternatives, decorative artifacts and reading order.
- **Conformance:** explicit PDF/UA profile and validator report; if an engine emits no tagged PDF, record PDF/UA as unsupported rather than implying compliance. PDF/A only when archival requirements justify it; PDF/X only for an actual print-provider specification.
- **Reproducibility:** pinned engine/version, package bundle, font hashes, source commit, content hash, CSS/template hash, paper size, output hash and validator receipts.
- **OCR:** CER/WER against a manually checked ground-truth transcription, plus page/line alignment and source-image coordinates.
- **Rights/privacy:** source rights, OCR processor retention, hosting region and permission to upload scans.

### Acceptance rule

No tool passes because it produced a PDF, returned HTTP 200, emitted tags, or reported that a file is searchable. A candidate must preserve the content and visual requirements, pass the appropriate independent machine checks, and survive human reading-order and source-text review. For OCR, no unreviewed output is promoted into authoritative quotations.

## 5. Immediate actions and non-actions

1. Keep PR #2408 limited to D9. The current browser-print issue and its exact-head witnesses remain the priority.
2. After D9 closure, run the bounded PTXprint vs Publishing Assistant scripture POC on a rights-cleared USFM corpus; do not add either tool to the production Reader dependency graph.
3. Keep the four output classes separate: live browser Print, accessible digital PDF, archival PDF/A and print-production PDF/X. Their acceptance criteria differ.
4. Add a font specimen and Unicode/RTL extraction test only when the future monograph lane is approved.
5. If historical sermon/book scans become a real backlog, pilot ABBYY against Kraken/eScriptorium on a small manually transcribed sample; use OCR-D metrics and retain source page images.
6. Consider Vale + textlint for editorial CI only after a project-specific rule set is written and false-positive rates are measured. LanguageTool stays advisory.
7. No source migration, new production dependency, cloud OCR upload, font replacement, renderer switch or merge is authorized by this research note.

## 6. Reference library — 106 additional sources

### A. Typesetting systems and structured book source
1. [SILE — what it is](https://sile-typesetter.org/what-is-sile/)
2. [SILE — examples](https://sile-typesetter.org/examples/)
3. [SILE — source and documentation](https://github.com/sile-typesetter/sile/tree/master/documentation)
4. [ConTeXt — short introduction and overview](https://contex.readthedocs.io/not-so-short-intro/overview/)
5. [ConTeXt — PRAGMA ADE documentation overview](https://mirror.contextgarden.net/overview.htm)
6. [ConTeXt — XML processing manual](https://mirror.contextgarden.net/documents/general/manuals/mkiv/xml-mkiv.pdf)
7. [LuaTeX — official documentation index](https://www.luatex.org/documentation.html)
8. [LuaTeX — reference manual](https://tug.ctan.org/systems/doc/luatex/luatex.pdf)
9. [Tectonic — official project and reproducible TeX engine](https://tectonic-typesetting.github.io/en-US/)
10. [Tectonic — core documentation book](https://tectonic-typesetting.github.io/book/latest/)
11. [KOMA-Script — CTAN package](https://ctan.org/pkg/koma-script)
12. [KOMA-Script scrbook class](https://ctan.org/pkg/scrbook)
13. [Memoir — CTAN package](https://ctan.org/pkg/memoir)
14. [DocBook — documentation hub](https://docbook.org/docs/)
15. [DocBook — current schema releases](https://docbook.org/schemas/docbook/)
16. [DocBook 5.2 — Definitive Guide](https://tdg.docbook.org/tdg/5.2/ch00-online.html)
17. [BITS — Book Interchange Tag Set overview and current release](https://jats.nlm.nih.gov/extensions/bits/)
18. [BITS 2.2 — Tag Library](https://jats.nlm.nih.gov/extensions/bits/tag-library/)

### B. Desktop book production and commercial prepress
19. [Affinity Publisher — Books panel](https://www.affinity.studio/help/panels-books-panel/)
20. [Affinity Publisher — outputting books](https://www.affinity.studio/help/advanced-outputting-books/)
21. [Affinity Publisher — preflight](https://www.affinity.studio/help/sharing-preflight/)
22. [Adobe InDesign — create and manage preflight profiles](https://helpx.adobe.com/indesign/desktop/print/preflight/create-and-manage-preflight-profiles.html)
23. [Adobe InDesign — configure and use the preflight panel](https://helpx.adobe.com/indesign/desktop/print/preflight/configure-and-use-the-preflight-panel.html)
24. [Kodak Prinergy — about refining](https://workflowhelp.kodak.com/display/PRIN116/About%2Brefining)
25. [Kodak Prinergy — PDF preflight](https://workflowhelp.kodak.com/display/PRIN115/About%2BPDF%2Bpreflight)
26. [Kodak Prinergy — preflighting PDF files](https://workflowhelp.kodak.com/display/PRIN115/Preflighting%2BPDF%2Bfiles)
27. [Kodak Prinergy — Preflight+ workflow activity](https://workflowhelp.kodak.com/pages/viewpage.action?pageId=263722165)
28. [Kodak Prinergy — refine process templates](https://workflowhelp.kodak.com/display/PRINCG11/Refine%2Bprocess%2Btemplates)
29. [Enfocus — PitStop Server manuals and CLI documentation](https://www.enfocus.com/en/support/manuals/pitstop-server-manuals)
30. [callas — pdfToolbox product and SDK](https://callassoftware.com/products/pdftoolbox/)
31. [callas — CLI and SDK integration guide](https://help.callassoftware.com/m/110901/l/1554682-integrating-pdftoolbox-technology-using-the-command-line-or-the-sdk)
32. [callas — run pdfToolbox Server as a server](https://help.callassoftware.com/m/pdftoolbox/l/658272-run-as-a-server)
33. [callas — install and activate pdfToolbox Server/CLI](https://hilfe.callassoftware.com/m/59504/l/665202-installation-and-activation-of-pdftoolbox-server-cli)

### C. OCR, HTR and document understanding
34. [ABBYY FineReader PDF 16 — product specification and recognition languages](https://support.abbyy.com/hc/en-us/articles/9904949915795-FineReader-PDF-16-specification)
35. [ABBYY — supported OCR and document-comparison languages](https://help.abbyy.com/en-us/finereader/16/user_guide/supportedlanguages/)
36. [Microsoft Azure Document Intelligence — Read model](https://learn.microsoft.com/azure/ai-services/document-intelligence/prebuilt/read)
37. [Microsoft Azure Document Intelligence — Layout model](https://learn.microsoft.com/azure/ai-services/document-intelligence/prebuilt/layout)
38. [Microsoft Azure Document Intelligence — model overview](https://learn.microsoft.com/azure/ai-services/document-intelligence/model-overview?view=doc-intel-4.0.0)
39. [Google Cloud Document AI — Enterprise Document OCR](https://docs.cloud.google.com/document-ai/docs/enterprise-document-ocr)
40. [Google Cloud Document AI — processor list](https://docs.cloud.google.com/document-ai/docs/processors-list)
41. [Adobe Acrobat — enhance scanned PDFs](https://helpx.adobe.com/acrobat/desktop/create-documents/scan-documents-to-pdfs/enhance-scans.html)
42. [Adobe Acrobat — recognize text in scanned PDFs](https://helpx.adobe.com/uk/acrobat/desktop/create-documents/scan-documents-to-pdfs/recognize-text.html)
43. [Adobe Acrobat — correct OCR recognition errors](https://helpx.adobe.com/acrobat/desktop/create-documents/scan-documents-to-pdfs/fix-scanned-text.html)
44. [eScriptorium — project homepage](https://escriptorium.eu/)
45. [eScriptorium — technical documentation](https://escriptorium.readthedocs.io/en/latest/)
46. [eScriptorium — export data and annotations](https://escriptorium-tutorial.readthedocs.io/en/latest/export/)
47. [Kraken — official OCR/ATR documentation](https://kraken.re/main/index.html)
48. [Kraken — 7.1 release and historical-language benchmark data](https://kraken.re/7.2/changelog.html)
49. [OCR-D — workflow guide](https://ocr-d.de/en/workflows)
50. [Transkribus — training text-recognition models](https://help.transkribus.org/training-text-recognition-models)
51. [Transkribus Developer Platform — text-recognition API](https://docs.transkribus.org/processing/text-recognition)
52. [HathiTrust Research Center — Extracted Features 2.5](https://htrc.atlassian.net/wiki/spaces/COM/pages/975306753/Extracted%2BFeatures%2Bv.2.5)
53. [HathiTrust Research Center — derived datasets and page-level features](https://htrc.atlassian.net/wiki/spaces/COM/pages/43287791/HTRC%20Derived%20Datasets)
54. [HathiTrust Research Center — downloading Extracted Features](https://htrc.atlassian.net/wiki/spaces/COM/pages/43288147/Downloading%2BExtracted%2BFeatures)

### D. Archives, page images, IIIF and annotations
55. [Bibliothèque nationale de France — Gallica document API](https://api.bnf.fr/fr/api-document-de-gallica)
56. [BnF — Gallica API dataset and access information](https://www.data.gouv.fr/dataservices/api-gallica-document)
57. [IIIF — API specifications index](https://iiif.io/api/)
58. [IIIF Image API 3.0](https://iiif.io/api/image/3.0/)
59. [IIIF Presentation API 3.0](https://iiif.io/api/presentation/3.0/)
60. [IIIF Content Search API 2.0](https://iiif.io/api/search/2.0/)
61. [IIIF — technical details and current versions](https://iiif.io/technical-details/)
62. [W3C — Web Annotation Data Model](https://www.w3.org/TR/annotation-model/)
63. [Digital Public Library of America — developer portal](https://pro.dp.la/developers)
64. [DPLA — API requests and response documentation](https://pro.dp.la/developers/requests)
65. [Europeana — API documentation](https://pro.europeana.eu/page/apis)
66. [Munich Digitization Center — digital collections and interfaces](https://www.digitale-sammlungen.de/en/)

### E. Editorial linting and bibliographic metadata
67. [Vale — documentation](https://docs.vale.sh/)
68. [Vale — product and custom style-guide linter](https://vale.sh/)
69. [LanguageTool — supported languages](https://help.languagetool.org/hc/en-us/articles/39254526141463-What-languages-does-LanguageTool-support)
70. [LanguageTool — HTTP API](https://languagetool.org/http-api/)
71. [LanguageTool — interactive API reference](https://languagetool.org/http-api/swagger-ui/)
72. [textlint — getting started](https://textlint.org/docs/getting-started/)
73. [Hunspell — dictionary and affix-file manual](https://github.com/hunspell/hunspell/blob/master/man/hunspell.5)
74. [Zotero — Web API v3 overview](https://www.zotero.org/support/dev/web_api/v3/start)
75. [Zotero — Web API v3 read requests](https://www.zotero.org/support/dev/web_api/v3/basics)
76. [Zotero — Web API v3 write requests](https://www.zotero.org/support/dev/web_api/v3/write_requests)
77. [OpenAlex — API reference](https://help.openalex.org/api/)
78. [DataCite — REST API for DOI metadata retrieval](https://support.datacite.org/docs/rest-api)
79. [DataCite — REST API reference and write operations](https://support.datacite.org/docs/api)

### F. Fonts, Unicode and multilingual typography
80. [FontBakery — command-line usage](https://github.com/fonttools/fontbakery/blob/main/docs/source/user/USAGE.md)
81. [FontBakery — writing custom validation profiles](https://fontbakery.readthedocs.io/en/latest/developer/writing-profiles.html)
82. [FontBakery — Windows installation](https://fontbakery.readthedocs.io/en/latest/user/installation/install-windows.html)
83. [FontBakery — project overview](https://fontbakery.readthedocs.io/en/latest/product/Overview.html)
84. [SIL — Unicode font catalogue](https://software.sil.org/fonts/)
85. [SIL Gentium — current downloads](https://software.sil.org/gentium/download/)
86. [SIL Charis — current downloads](https://software.sil.org/charis/download/)
87. [SIL — Latin, Cyrillic and Greek fonts](https://software.sil.org/lcgfonts/)
88. [SIL Ezra — Biblical Hebrew typeface and cantillation variants](https://software.sil.org/ezra/)
89. [Apparatus SIL — historical reference for Biblical Greek/Hebrew apparatus glyphs](https://scripts.sil.org/cms/scripts/page.php?id=apparatussil&site_id=nrsi)
90. [Unicode CLDR — locale data and line-break tailoring](https://www.unicode.org/reports/tr35/)

### G. PDF inspection and independent extraction
91. [pikepdf — Python PDF manipulation library](https://pikepdf.readthedocs.io/en/stable/)
92. [pikepdf — PDF/A validation API](https://pikepdf.readthedocs.io/en/latest/api/pdfa.html)
93. [pikepdf — PDF/A validation scope and limitations](https://pikepdf.readthedocs.io/en/latest/topics/pdfa.html)
94. [Apache PDFBox — Java PDF library](https://pdfbox.apache.org/)
95. [MuPDF — mutool draw and structured text extraction](https://mupdf.readthedocs.io/en/latest/tools/mutool-draw.html)
96. [PDFium — Chromium's PDF rendering engine and public API](https://github.com/chromium/pdfium/blob/main/README.md)

### H. Scripture-specific typesetting and publication
97. [PTXprint — Bible publication software](https://software.sil.org/ptxprint/)
98. [PTXprint — downloads and platform packages](https://software.sil.org/ptxprint/download/)
99. [PTXprint — scripture layout, scripts, diglots and PDF output features](https://software.sil.org/ptxprint/features/)
100. [PTXprint — training and advanced layout guides](https://software.sil.org/ptxprint/learn/)
101. [PTXprint — FAQ and PTXprint versus Publishing Assistant](https://software.sil.org/ptxprint/learn/faq/)
102. [PTXprint — version 3 feature and release overview](https://software.sil.org/ptxprint/whats-new-in-version-3/)
103. [PTXprint — technical comparison with Publishing Assistant and XeTeX](https://software.sil.org/ptxprint/differences/)
104. [PTXprint — custom layout tutorial](https://software.sil.org/ptxprint/learn/create-a-customized-layout/)
105. [PTXprint — release notes, including 3.1.11 dated 27 November 2026](https://raw.githubusercontent.com/sillsdev/ptx2pdf/master/docs/inno-docs/ReleaseNotes.txt)
106. [SIL — PTXprint source repository](https://github.com/sillsdev/ptx2pdf)

## 7. Primary-source notes supporting the main findings

- SILE's own explanation explicitly identifies grid typesetting as a need in Bible production and describes custom Lua packages and XML-to-PDF styling. This is the reason it is ranked as a scripture-book POC rather than a generic HTML renderer: [SILE overview](https://sile-typesetter.org/what-is-sile/).
- Tectonic's official page describes the XeTeX/TeXLive engine, Unicode/OpenType support, automatic dependency bundles and reproducible compilation: [Tectonic](https://tectonic-typesetting.github.io/en-US/).
- Kraken's 7.1 notes publish language-specific CER/WER metrics, including ancient Greek and Church Slavonic. These figures are evidence that recognition quality must be measured on the actual source corpus, not inferred from a model's language list: [Kraken changelog](https://kraken.re/7.2/changelog.html).
- OCR-D's workflow guide reports that segmentation can be a major source of variation and provides page-level CER/WER evaluation and PAGE-XML/ALTO transformations: [OCR-D workflow guide](https://ocr-d.de/en/workflows).
- Google Document AI's Enterprise OCR documentation lists 200+ language recognition, layout extraction and quality analysis, and also describes frozen model versions for more stable output: [Enterprise Document OCR](https://docs.cloud.google.com/document-ai/docs/enterprise-document-ocr).
- BnF Gallica exposes full-text OCR and per-page ALTO retrieval, which makes it a practical primary-source acquisition route: [Gallica API](https://api.bnf.fr/fr/api-document-de-gallica).
- IIIF Content Search 2.0 explicitly supports search over OCR/transcription annotations associated with a Manifest, Canvas or Range: [IIIF Content Search](https://iiif.io/api/search/2.0/).
- SIL's Ezra documentation distinguishes BHS-style Hebrew cantillation from the SR variant and explicitly warns that NFC/NFD-normalized text does not render correctly with this font; the source codepoint sequence must be preserved and tested: [Ezra SIL](https://software.sil.org/ezra/).
- LanguageTool's language support page shows that Russian is supported but the rule inventory differs by language; its API should remain advisory: [supported languages](https://help.languagetool.org/hc/en-us/articles/39254526141463-What-languages-does-LanguageTool-support).
- pikepdf explicitly limits its PDF/A validator to basic B-level profiles and says it is not a certification or PDF/UA validator: [scope and limitations](https://pikepdf.readthedocs.io/en/latest/topics/pdfa.html).

- PTXprint's product page describes a free Scripture-publication workflow from Paratext USFM or DBL, while its feature page documents diglots, footnotes, cross-references, interlinear output, RTL/TTB flows, Graphite, PDF/X-1a:2003 and archived configurations: [PTXprint features](https://software.sil.org/ptxprint/features/). The 3.1 release notes also describe Archive output as PDF 2.0 / PDF/A-4 and PDF/X-6, but the reviewed pages do not claim PDF/UA: [release notes](https://raw.githubusercontent.com/sillsdev/ptx2pdf/master/docs/inno-docs/ReleaseNotes.txt).
- PTXprint's own comparison says it is standalone and faster for iterative scripture layout, while Publishing Assistant's InDesign workflow has a higher manual refinement ceiling but requires an Adobe Creative Cloud subscription and specialist training: [PTXprint vs Publishing Assistant](https://software.sil.org/ptxprint/differences/). The release notes identify 3.1.11 on 27 November 2026, while the currently rendered download listing still shows 3.1.10 for Windows/macOS and older Linux packages; pin an actual installer only after reconciling this discrepancy: [downloads](https://software.sil.org/ptxprint/download/).
- Scribe's Bible QC checklist is a process benchmark, not a renderer. It recommends representative sample chapters (Genesis 1, Exodus 20, Ezra 4, Psalms 1–5, Daniel 4, Matthew 1–5, Galatians 2 and Revelation 7), checks note/cross-reference/poetry/running-head/page-placement edge cases, and explicitly calls for text-integrity comparison against the Bible database after typesetting: [Bible QC checklist](https://www.scribenet.com/wfdw/docs/quality-control-checklists/bible-qc.html). This source was already present in the Wave 3 research comments and is reused here for test design, not counted among Wave 4's 106 new references.
**Final decision:** keep the live Reader Print engine unchanged. The first future scripture-production POC should compare PTXprint and Publishing Assistant on the same rights-cleared USFM source. SILE remains the custom-engine fallback; Tectonic is a reproducibility baseline, not the first tool to integrate. Support the separate monograph/research lane with source-page provenance (IIIF/Gallica), specialist OCR for historical sources (ABBYY/Kraken/eScriptorium/OCR-D), font QA (FontBakery/SIL), and independent PDF extraction/validation. Commercial prepress tools remain a distinct future lane, not a fix for D9.
