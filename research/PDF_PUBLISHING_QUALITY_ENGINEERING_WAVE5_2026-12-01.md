# PDF Publishing & Quality Engineering — Research Wave 5

**Date:** 2026-12-01  
**Scope:** scripture-native interchange, tagged-PDF engineering, IIIF source provenance, OCR/HTR quality, archival packaging, multilingual shaping  
**Repository:** `FedorMilovanov/gb-is-my-strength`  
**Status:** research only; no production implementation authorized

## 1. Executive result

Wave 5 adds **70 new, unique primary-source URLs**. The list was normalized and checked against the 106 references in Wave 4 and the research URLs in the preceding PR #2408 comments. No exact URL overlaps were found.

| Research lane | New sources | Engineering value |
|---|---:|---|
| PDF structure, accessibility and prepress | 14 | Better conformance claims, source attachment, syntax-level and validator regression |
| Scripture markup and interchange | 25 | A source-first model for Bible content, scope, layout semantics and publication packages |
| IIIF and digital-source navigation | 8 | Page/region provenance, book structure, rights, multilingual annotations and scan/text linking |
| OCR, HTR and digital preservation | 14 | Ground-truth quality measurement, reusable transcriptions, page structure and preservation events |
| Fonts and multilingual shaping | 9 | Reproducible font QA and protection against broken clusters, marks and OpenType layout |
| **Total** | **70** | |

The selection deliberately excludes generic software directories, commercial roundups, SEO pages, repeated sources and tools with no clear connection to publishing quality.

## 2. Executive findings — what changes our technical understanding

### 2.1 PDF quality needs three independent proof layers

The new PDF Association material sharpens the separation between:
- **semantic/accessibility quality** — tagged structure, reading order, link relationships, alternative text and the PDF/UA profile;
- **reusability and machine interpretation** — WTPDF, logical structure and machine-readable associations;
- **print-production quality** — PDF/X-6, output intent, color, page geometry and printer-specific preflight.

WTPDF is particularly important: its stated purpose is reusable and accessible PDF 2.0, with separate conformance levels for the two use cases; the PDF Association says its accessibility level is compatible with ISO 14289-2 (PDF/UA-2). It is not a replacement for a print-production PDF/X profile. [WTPDF specification](https://pdfa.org/wtpdf).

The two new PDF/UA-1 technical notes are **non-normative clarifications**, not amendments to ISO 32000-1 or ISO 14289-1:
- Technical Note 001 clarifies use of ActualText on Figure structure elements.
- Technical Note 002 clarifies Reference structure elements containing link annotations.

They are useful when inspecting figures and cross-reference/link semantics, but they must not be presented as a new conformance standard.

**Critical anti-false-positive rule:** a PDF Declaration can record a claim of conformance, but the PDF Association explicitly says that the presence of a declaration does not guarantee the document actually conforms. Claims must be backed by independent validation and semantic review.

### 2.2 PDF 2.0 can carry a source relationship without hiding everything in an opaque ZIP

Two related PDF Association resources are unusually relevant:
- **Custom metadata structures** explain how third-party metadata schemes can be represented in PDF without relying on sidecar files or opaque ZIP archives.
- **Associated Files** explain how PDF 2.0 can connect a related file to a PDF object in a standardized, machine-readable and potentially machine-actionable way.

This gives us a research option for attaching or associating a source manifest, structured text, provenance data or a machine-readable rendition description with a PDF. It does **not** mean we should embed every source asset in every PDF. File size, rights, privacy, portability and consumer support must be evaluated first. A separate, checksummed publication package may remain the cleaner source of truth.

### 2.3 We now have a stronger test strategy for PDF parsers and validators

The new set forms a useful hierarchy:
- **Arlington PDF Model** — machine-readable model derived from the PDF specification; useful for syntax/object-model checks.
- **PDF Association PDF corpora** — index of PDF-centric corpora for parser and processor testing.
- **veraPDF validation profiles** — executable validation rules for the profiles supported by the project.
- **veraPDF corpus** — positive/negative fixtures for PDF/A and PDF/UA.
- **Isartor** — deliberately non-conforming PDF/A-1 files designed to test whether a validator detects violations.

Do not confuse these scopes. Isartor is a PDF/A-1 validator test suite, not a PDF/UA-2 corpus. Arlington is a PDF syntax model, not an editorial or accessibility validator. veraPDF profiles and corpus versions must be pinned and checked before becoming a CI gate.

### 2.4 Scripture markup is a better source model than a page-shaped PDF

The most useful Bible-specific finding is the detail in the USFM/USX/USJ documentation. USFM 3.1.1 exposes distinct semantic structures for:
- chapter and verse milestones;
- paragraphs and nested character spans;
- footnotes and cross-references;
- poetry, including indented line groups;
- tables and their cell structure;
- sidebars, figures and peripheral/front/back matter;
- user-defined extensions with an explicit marker contract.

A key implementation detail: chapters and verses are location markers/milestones in the content model, not ordinary nested containers that can be assumed to wrap all subsequent text. A renderer that treats them as simple nested HTML elements can lose the source semantics or mishandle split verses and paragraph boundaries.

**Version status is important:**
- The USFM 3.1.1 documentation is the stable baseline used in this research.
- USFM 3.1.2 is explicitly marked **Pre-release Version**; its release notes add such items as `@lang` for selected character types, additional table/attribute marker categories and a `vid` milestone.
- USFM 3.2 is also explicitly marked **Pre-release**. Its Unicode Scalar Value syntax is interesting for whitespace and invisible-character diagnostics, but it must not be adopted as a production requirement while it remains pre-release.

The pre-release documents belong on a watchlist, not in the production compatibility contract.

### 2.5 Scripture Burrito is a promising interchange/package layer — but its print flavor is still beta

The stable 1.0 documentation describes the common schema. The **Scripture Print** flavor is explicitly marked beta and actively seeking feedback. It distinguishes:
- a fixed-layout PDF variant, with body/cover/thumbnail roles and metadata such as page count, width, height, orientation, color, edge space and fonts;
- a flowable InDesign Tagged Text variant, intended for a publisher to place into a container of its choice.

The documentation also acknowledges that the print flavor's source section needs more work and that an opaque source ZIP should be replaced by a more intentional resource structure. That is a valuable design signal, not a reason to adopt the beta format blindly.

Scripture Burrito 2.0.0 is a **Working Draft dated 16 October 2026**. It describes a common metadata file plus ingredients, language and scope information, source/derived categories, relationships, and flavors for Scripture Text, Alignment, Wrapper and Derived outputs. Its Scripture Text flavor explicitly models USFM/USX/USJ ingredients and can carry stylesheet, font, license, locale and versification ingredients.

**Potential use for us:** evaluate Scripture Burrito as a reproducible package/manifest around a rights-cleared Bible source and its derived publication artifacts. Do not select the 2.0 draft or beta Scripture Print flavor as a production standard yet. Do not migrate current MDX/Reader content to USFM merely because the format exists.

### 2.6 IIIF connects a text edition to the exact page image, not just to a book-level citation

The new IIIF Cookbook recipes provide concrete patterns:
- represent a scanned book as an ordered sequence of page Canvases;
- signal paged, continuous or spread-based behavior;
- expose a hierarchical table of contents through Ranges;
- overlay visible transcription/OCR text on a scan while retaining the original deep-zoom image;
- distinguish machine-readable rights from statements that must be visible to the reader;
- group separate volumes as one work while retaining separate volume manifests.

For historical source work, this gives us a path from a claim or transcription to a precise page image and, where needed, a region on that image. IIIF is a delivery/provenance layer, not a PDF typesetting engine and not proof that a transcription is correct.

### 2.7 OCR quality should be measured against ground truth, not judged from a few screenshots

OCR-D provides explicit ground-truth, PAGE and METS conventions and a quality-assurance model. Its documentation defines CER/WER and discusses the granularity of per-page versus document-level measurements. This supports a measurable pilot rather than subjective OCR selection.

eScriptorium's documentation confirms a workflow for exporting annotations/transcriptions and training segmentation/recognition models. Its training guide recommends fine-tuning the default segmentation model rather than starting from scratch in the described scenario. PAGE XML and ALTO preserve different but complementary information:
- PAGE XML is suited to page regions, lines, words, glyphs, coordinates and reading order;
- ALTO is a standard layout-and-text representation supported by the Library of Congress.

METS 2 and PREMIS add preservation packaging and event/provenance records. TEI P5 adds a scholarly layer: facsimile surfaces/zones can be linked to transcription, and the critical-apparatus module can encode readings and manuscript witnesses for printed notes or interactive scholarly editions.

This entire lane is conditional: it becomes a practical priority if historical sermon/book scans or source-critical editions become a real backlog. It is not a reason to add OCR dependencies to the live website now.

### 2.8 Fontspector is the more current font-QA candidate to evaluate

Fontspector is a Rust-based font-QA tool in the FontTools ecosystem. Its repository describes it as a successor/port of FontBakery, and the current Google Fonts QA guide says FontBakery was previously their primary tool and that they now use Fontspector.

Important qualification: vendor-specific profiles are not universal quality standards. For our use, the relevant starting points are the OpenType and universal profiles, with a small project-specific profile for the scripts and font files actually used. Do not run a Google Fonts-specific profile and treat its vendor policy as a universal requirement.

HarfBuzz documentation adds a subtle but important rule: a shaping cluster is a sequence of characters that must be treated as an indivisible unit by shaping/layout. A cluster is not identical to a Unicode grapheme. Line breaking, text extraction, highlighting and PDF selection must not split a shaping cluster or detach combining marks.

Unicode UAX #53 is specifically about Arabic combining-mark rendering. It is a useful future-script reference, but it is not a reason to reorder or normalize source text. The document explicitly describes a transient rendering process and says it does not change Unicode normalization forms. It is not a current requirement for Russian/Greek/Hebrew-only output.

## 3. Proposed architecture implications

These are research recommendations, not implementation authorization.

### A. Keep source, package, render and proof separate

A robust future pipeline should distinguish:

1. **Canonical content source** — semantically structured Scripture or book content.
2. **Publication package** — source files, version/scope, language, rights, fonts/stylesheets, checksums and relationships.
3. **Renderer output** — one or more PDF/HTML/EPUB outputs.
4. **Conformance evidence** — exact tool versions, validator reports, test fixtures and human visual review.
5. **Archival provenance** — source page images, OCR/transcription, page/region links and preservation events where applicable.

A PDF is a publication artifact, not the only copy of the source model.

### B. Keep output profiles independent

| Output | Primary contract | What it does not prove |
|---|---|---|
| Live browser Print | exact layout and pagination across supported browsers | PDF/UA or print-shop conformance |
| Accessible digital PDF | tagged logical structure and PDF/UA validation | PDF/X print-production readiness |
| Archival PDF | PDF/A profile plus preservation metadata | semantic accessibility by itself |
| Print-production PDF | PDF/X profile, output intent, color and printer preflight | accessible reading order by itself |
| Source package | structured source, scope, rights, checksums and relationships | that a derived PDF is visually correct |

### C. Post-D9 POC — compare source-first candidates on the same material

After PR #2408 is accepted, run a small, isolated experiment:
- Use a rights-cleared USFM 3.1.1 sample with a documented verse scope.
- Include prose, poetry, footnotes, cross-references, tables, sidebars, figures and front/back matter.
- Evaluate Scripture Burrito as a package/manifest candidate, not as a renderer.
- Compare PTXprint and Publishing Assistant using the same input corpus (Wave 4 recommendation remains unchanged).
- Keep SILE/Tectonic as fallbacks only if the scripture-native candidates fail a documented requirement.
- Preserve the exact source, stylesheet, fonts, configuration, generated PDF and validation evidence.

### D. Acceptance measurements

- Text parity against the source, including verse markers, notes, cross-references and peripheral matter.
- Page/region integrity for source images and transcriptions.
- Page count, overflow, orphan/widow behavior, running heads, table/poetry layout and note runover.
- Font coverage and shaping tests for Cyrillic, Greek Extended and Hebrew niqqud/cantillation; Arabic mark rendering only if an Arabic corpus is in scope.
- PDF/UA checks and screen-reader review for accessible outputs.
- PDF/X-6 preflight against a real printer specification for print outputs.
- OCR CER/WER and segmentation metrics against a manually checked ground-truth sample if OCR is part of the pilot.
- Reproducibility: same source, config and toolchain must reproduce the same output or a documented, bounded difference.

## 4. Explicit non-actions

- No changes to the production Reader Print engine, CSS, JS, build scripts or content.
- No new runtime dependency from PTXprint, Publishing Assistant, SILE, Tectonic, Scripture Burrito, IIIF, OCR-D, eScriptorium, Fontspector or HarfBuzz.
- No migration of existing MDX/HTML content to USFM.
- No adoption of USFM 3.1.2 or 3.2 while their documentation labels them pre-release.
- No adoption of Scripture Burrito 2.0.0 while it is a Working Draft; no production reliance on the beta Scripture Print flavor.
- No declaration-only PDF conformance claims.
- No cloud upload of unpublished or rights-restricted source texts/scans for OCR.
- No renderer choice based on screenshots or marketing claims alone.

## 5. Immediate actions

1. Keep PR #2408 focused on D9 and finish its remaining exact-head Reader Controls check.
2. Keep the Wave 5 document in the research PR only; no production implementation.
3. After D9 closure, define a rights-cleared corpus and run the bounded PTXprint vs Publishing Assistant comparison.
4. Include a separate package/provenance trial using stable Scripture Burrito 1.0 schema concepts, while recording the 2.0 Working Draft and Scripture Print beta as watchlist material.
5. Use Fontspector's OpenType/universal profiles for a small font-QA trial only if the actual font files are available.
6. If historical scans become an active project, use OCR-D ground truth and PAGE/ALTO exports before comparing OCR engines.

## 6. Reference library — 70 additional unique sources

All 70 URLs below are new relative to Wave 4 and the preceding research comments checked for this wave. Version/status labels are intentional: pre-release and beta resources are included to track changes, not to authorize adoption.

### A. PDF structure, accessibility, metadata and prepress — 14

1. [PDF/UA-1 Technical Note 001 — ActualText for Figure structures](https://pdfa.org/resource/technical-note-pdf-ua-1-001-use-of-actualtext-on-figure-structure-elements/) — non-normative clarification for non-text graphics that represent text.
2. [PDF/UA-1 Technical Note 002 — reference structure elements containing links](https://pdfa.org/resource/technical-note-pdf-ua-1-002-reference-structure-elements-containing-links/) — clarifies reference structures and link annotations.
3. [Well-Tagged PDF (WTPDF) specification](https://pdfa.org/wtpdf) — PDF 2.0 reuse/accessibility conformance levels; compatible with PDF/UA-2 at the stated accessibility level.
4. [Deriving HTML from PDF](https://pdfa.org/resource/deriving-html-from-pdf/) — technical work on extracting/reconstructing structured HTML from PDF.
5. [PDF Declarations](https://pdfa.org/resource/pdf-declarations/) — machine-readable declarations of conformance; declarations alone do not prove conformance.
6. [Including Custom Metadata Structures in PDF](https://pdfa.org/resource/including-custom-metadata-structures-in-pdf/) — options for embedding third-party metadata schemes instead of relying on sidecar files or opaque ZIPs.
7. [PDF 2.0 Application Note 002 — Associated Files](https://pdfa.org/resource/pdf-2-0-application-note-002-associated-files/) — standardized relationships between PDF objects and associated files.
8. [PDF specifications errata and resolutions](https://pdf-issues.pdfa.org/) — live issue/resolution registry; check before pinning assumptions from the base specification.
9. [Arlington PDF Model](https://github.com/pdf-association/arlington-pdf-model) — vendor-independent, machine-readable model derived from the PDF specification.
10. [PDF Association PDF corpora index](https://github.com/pdf-association/pdf-corpora) — index of PDF-centric corpora for parser/processor regression.
11. [Isartor Test Suite](https://pdfa.org/resource/isartor-test-suite/) — deliberately invalid PDF/A-1 files for testing validators.
12. [veraPDF validation profiles](https://github.com/veraPDF/veraPDF-validation-profiles) — executable rules for supported conformance profiles.
13. [veraPDF corpus](https://github.com/veraPDF/veraPDF-corpus) — PDF/A and PDF/UA test fixtures.
14. [PDF/X-6 Application Notes](https://printtechnologies.org/standards/files/Application_Notes_PDF_X6_final.pdf) — practical PDF/X-6 requirements for print-production exchange.

### B. Scripture markup and interchange — 25

15. [USFM 3.1.1 — Document Structure](https://docs.usfm.bible/usfm/3.1.1/doc/index.html) — book headers, introductions and document-level structure.
16. [USFM 3.1.1 — Chapters and Verses](https://docs.usfm.bible/usfm/3.1.1/cv/index.html) — chapter/verse milestones and reference boundaries.
17. [USFM 3.1.1 — Paragraphs](https://docs.usfm.bible/usfm/3.1.1/para/index.html) — paragraph classes, poetry/list hierarchy and verse re-identification.
18. [USFM 3.1.1 — Characters](https://docs.usfm.bible/usfm/3.1.1/char/index.html) — semantic spans and nested character markup.
19. [USFM 3.1.1 — Milestones](https://docs.usfm.bible/usfm/3.1.1/ms/index.html) — non-container markers and concurrent structures.
20. [USFM 3.1.1 — Notes](https://docs.usfm.bible/usfm/3.1.1/note/index.html) — footnotes and cross-reference structure.
21. [USFM 3.1.1 — Study-Bible Sidebars](https://docs.usfm.bible/usfm/3.1.1/sbar/esb.html) — sidebar content and its allowed internal structures.
22. [USFM 3.1.1 — Figures](https://docs.usfm.bible/usfm/3.1.1/fig/fig.html) — illustration metadata and placement markup.
23. [USFM 3.1.1 — Peripherals](https://docs.usfm.bible/usfm/3.1.1/periph/index.html) — front matter, back matter and non-canonical publication sections.
24. [USFM 3.1.1 — Poetry](https://docs.usfm.bible/usfm/3.1.1/para/poetry/index.html) — poetry line groups, indentation and special verse forms.
25. [USFM 3.1.1 — Tables](https://docs.usfm.bible/usfm/3.1.1/para/tables/index.html) — table rows, cell types and spans.
26. [USFM 3.1.1 — General Markup Syntax](https://docs.usfm.bible/usfm/3.1.1/syntax.html) — common syntax across USFM-FM, USX and USJ.
27. [USFM 3.1.1 — User Extensions](https://docs.usfm.bible/usfm/3.1.1/extensions.html) — `z`-prefixed custom markers and the `markers.ext` contract.
28. [USFM 3.1.2 — Release Notes](https://docs.usfm.bible/usfm/3.1.2/release-notes.html) — **pre-release** changes including `@lang`, table/attribute markers and `vid`.
29. [USFM 3.2 — Release Notes](https://docs.usfm.bible/usfm/3.2/release-notes.html) — **pre-release** watchlist; do not use as a production baseline.
30. [USFM 3.2 — Representing Unicode Scalar Values](https://docs.usfm.bible/usfm/3.2/syntax-usv.html) — **pre-release** notation for code points and difficult/invisible characters.
31. [Scripture Burrito 1.0 — Schema Documentation](https://docs.burrito.bible/en/v1.0.0/schema_docs/index.html) — common package metadata, identifiers, ingredients and flavor-specific structure.
32. [Scripture Burrito 1.0 — Scripture Print flavor](https://docs.burrito.bible/en/v1.0.0/flavors/scripture_print_flavor.html) — **beta** fixed-layout PDF and flowable InDesign Tagged Text variants.
33. [Scripture Burrito 2.0.0](https://docs.burrito.bible/en/develop/) — **Working Draft, 16 October 2026**; source/derived packages and flavor model.
34. [Scripture Burrito 2.0 — Structure](https://docs.burrito.bible/en/develop/introduction/structure.html) — checksums, source/derived category, languages, rights and ingredients.
35. [Scripture Burrito 2.0 — Scripture Text](https://docs.burrito.bible/en/develop/flavors/scripture_text_flavor.html) — USFM/USX/USJ ingredients, scope, stylesheet, font and license roles.
36. [Scripture Burrito 2.0 — Alignment](https://docs.burrito.bible/en/develop/flavors/alignment_flavor.html) — word-level and audio/text timecode alignment.
37. [Scripture Burrito 2.0 — Derived Burritos](https://docs.burrito.bible/en/develop/flavors/derived_flavor.html) — provenance relationships between source and derived publication artifacts.
38. [Scripture Burrito 2.0 — Wrapper](https://docs.burrito.bible/en/develop/flavors/wrapper.html) — grouping related text, audio and publication packages.
39. [Scripture Burrito Alignment Format](https://github.com/bible-technology/alignment-spec/blob/main/spec.md) — machine-readable word/timecode alignment data.

### C. IIIF and digital-source navigation — 8

40. [IIIF Content State API 1.0](https://iiif.io/api/content-state/1.0/) — shareable deep links to a resource, canvas or selected view.
41. [IIIF Cookbook](https://iiif.io/api/cookbook/) — implementation recipes for real digitized objects.
42. [Simple Manifest — Book](https://iiif.io/api/cookbook/recipe/0009-book-1/) — ordered page Canvases, page labels and paged behavior.
43. [Book behavior variations](https://iiif.io/api/cookbook/recipe/0011-book-3-behavior/) — codex, continuous/accordion and two-page-spread display behavior.
44. [Table of Contents for Book Chapters](https://iiif.io/api/cookbook/recipe/0024-book-4-toc/) — hierarchical Ranges for chapters, sections and multiple works.
45. [Visible Text Resource on a Canvas](https://iiif.io/api/cookbook/recipe/0561-text-on-image/) — display transcription/OCR over the original deep-zoom scan.
46. [Rights statement](https://iiif.io/api/cookbook/recipe/0008-rights/) — distinction between machine-oriented rights URI and reader-visible required statement.
47. [Multi-volume Work](https://iiif.io/api/cookbook/recipe/0030-multi-volume/) — model a work as multiple separately navigable volumes.

### D. OCR, HTR and digital preservation — 14

48. [OCR-D Specifications](https://ocr-d.de/en/spec/) — PAGE, METS, tool description, ground truth and QA conventions.
49. [OCR-D Ground Truth Guidelines](https://ocr-d.de/en/gt-guidelines/trans/) — rules for creating consistent transcription ground truth.
50. [Quality Assurance in OCR-D](https://ocr-d.de/en/spec/ocrd_eval) — CER/WER definitions, segmentation and aggregation.
51. [OCR-D PAGE Conventions](https://ocr-d.de/en/spec/page) — page-image coordinates and document structure.
52. [OCR-D METS Conventions](https://ocr-d.de/en/spec/mets) — reproducible workspace packaging and file relationships.
53. [eScriptorium — Export](https://escriptorium.readthedocs.io/en/latest/export/) — transcription, segmentation, PAGE XML/ALTO and model export.
54. [eScriptorium — Train Models](https://escriptorium.readthedocs.io/en/latest/train/) — segmentation/recognition training and fine-tuning workflow.
55. [PAGE XML](https://github.com/PRImA-Research-Lab/PAGE-XML) — schema collection for regions, lines, words, glyphs, coordinates and reading order.
56. [ALTO](https://www.loc.gov/standards/alto/) — Library of Congress layout-and-text XML standard.
57. [METS 2 Guide](https://mets.github.io/METS-guide/) — metadata, files, structure and linking within a preservation package.
58. [METS 2 — Complete Example](https://mets.github.io/METS-guide/complete_example.html) — end-to-end preservation-package example.
59. [PREMIS 3.0](https://loc.gov/standards/premis/v3/) — preservation objects, events, agents and rights.
60. [TEI P5 — Representation of Primary Sources](https://www.tei-c.org/release/doc/tei-p5-doc/en/html/PH.html) — facsimile surfaces/zones and transcription linkage.
61. [TEI P5 — Critical Apparatus](https://www.tei-c.org/release/doc/tei-p5-doc/en/html/TC.html) — readings, witnesses and apparatus suitable for printed notes or interactive editions.

### E. Fonts and multilingual shaping — 9

62. [Unicode UAX #53 — Arabic Mark Rendering](https://www.unicode.org/reports/tr53/) — Unicode 18 algorithm for Arabic combining marks; display-time processing, not source-text normalization.
63. [Unicode UAX #24 — Script Property](https://www.unicode.org/reports/tr24/) — Script and Script_Extensions for script-aware text processing.
64. [HarfBuzz — Shaping and Shape Plans](https://harfbuzz.github.io/shaping-and-shape-plans.html) — shaping pipeline and script/language feature application.
65. [HarfBuzz — Clusters](https://harfbuzz.github.io/clusters.html) — indivisible shaping clusters, ligatures and combining marks.
66. [Fontspector](https://github.com/fonttools/fontspector) — Rust-based font-QA tool in the FontTools ecosystem.
67. [Fontspector — Usage](https://github.com/fonttools/fontspector/blob/main/USING.md) — built-in profiles and profile-specific caveats.
68. [Google Fonts QA Guide](https://github.com/googlefonts/googlefonts.github.io/blob/main/gf-guide/qa.md) — confirms the current use of Fontspector in Google Fonts QA.
69. [OpenType GDEF](https://learn.microsoft.com/en-us/typography/opentype/spec/gdef) — glyph classes, mark attachment and ligature carets.
70. [OpenType Layout Common Table Formats](https://learn.microsoft.com/en-us/typography/opentype/spec/chapter2) — shared structures for GSUB, GPOS, BASE, JSTF and GDEF.

## 7. Primary-source notes and version/status checks

- The PDF Association describes WTPDF as a PDF 2.0 specification for reuse and accessibility and states compatibility with ISO 14289-2 at its accessibility conformance level: [WTPDF](https://pdfa.org/wtpdf).
- PDF/UA-1 Technical Notes 001 and 002 are explicitly non-normative clarifications; neither changes ISO 32000-1 or ISO 14289-1: [TN 001](https://pdfa.org/resource/technical-note-pdf-ua-1-001-use-of-actualtext-on-figure-structure-elements/), [TN 002](https://pdfa.org/resource/technical-note-pdf-ua-1-002-reference-structure-elements-containing-links/).
- The PDF Association says a PDF Declaration does not itself guarantee conformance: [PDF Declarations](https://pdfa.org/resource/pdf-declarations/).
- The PDF Association's Associated Files note describes machine-readable links between PDF objects and related files; its custom-metadata note explains how to avoid opaque sidecar/ZIP workflows: [Associated Files](https://pdfa.org/resource/pdf-2-0-application-note-002-associated-files/), [Custom Metadata](https://pdfa.org/resource/including-custom-metadata-structures-in-pdf/).
- USFM 3.1.2 is explicitly marked pre-release and adds `@lang`, additional table/attribute marker categories and a `vid` milestone; USFM 3.2 is also marked pre-release: [3.1.2 release notes](https://docs.usfm.bible/usfm/3.1.2/release-notes.html), [3.2 release notes](https://docs.usfm.bible/usfm/3.2/release-notes.html).
- Scripture Burrito 1.0 Scripture Print is explicitly beta; the specification describes fixed-layout PDF and InDesign Tagged Text variants and says its source section still needs work: [Scripture Print](https://docs.burrito.bible/en/v1.0.0/flavors/scripture_print_flavor.html).
- Scripture Burrito 2.0.0 is explicitly a Working Draft dated 16 October 2026; its print flavor is separately labelled beta: [v2.0.0 specification](https://docs.burrito.bible/en/develop/).
- OCR-D defines separate CER/WER measures and distinguishes page/document aggregation; eScriptorium documents model export and fine-tuning workflows: [OCR-D QA](https://ocr-d.de/en/spec/ocrd_eval), [eScriptorium training](https://escriptorium.readthedocs.io/en/latest/train/).
- TEI P5 4.12.0 documents the critical-apparatus model for witnesses and variant readings; printed editions can render the apparatus as compressed notes: [TEI Critical Apparatus](https://www.tei-c.org/release/doc/tei-p5-doc/en/html/TC.html).
- Google Fonts' current QA guide says it previously used FontBakery and now uses Fontspector; vendor-specific profiles still need careful selection: [Google Fonts QA](https://github.com/googlefonts/googlefonts.github.io/blob/main/gf-guide/qa.md), [Fontspector usage](https://github.com/fonttools/fontspector/blob/main/USING.md).

**Final decision:** retain the current Reader Print architecture. The next meaningful experiment is not another renderer directory; it is a controlled, rights-cleared, scripture-native publication comparison with an auditable source package and independent proof for accessibility, print conformance, text parity and provenance.
