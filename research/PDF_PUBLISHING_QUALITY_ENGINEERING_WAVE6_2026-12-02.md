# PDF Publishing & Quality Engineering — Research Wave 6

**Date:** 2026-12-02  
**Scope:** digital preservation and provenance, EPUB conformance, paged-media typography, scholarly manuscript encoding, textual collation, biblical source datasets  
**Repository:** `FedorMilovanov/gb-is-my-strength`  
**Status:** research only; no production implementation authorized

## 1. Executive result

Wave 6 adds **75 new, unique primary-source URLs**. The list was normalized and checked against the Wave 4 and Wave 5 documents and the research URLs in PR #2408 and PR #2409 comments. Exact URL overlap: **0**.

| Research lane | New sources | Why they matter |
|---|---:|---|
| Digital preservation, provenance and image fidelity | 28 | Reproducible source packages, fixity, version history, format identification, image capture and citation metadata |
| EPUB publishing and accessibility | 8 | Current authoring/reading requirements and independent validation |
| CSS text and paged-media behavior | 6 | Line breaking, baselines, font behavior, running heads, counters and script direction |
| TEI manuscript and textual-critical encoding | 16 | Witness identity, scribal hands, source surfaces, transcription, corrections and apparatus |
| Textual collation and edition presentation | 4 | Compare witnesses without confusing algorithmic output with editorial judgement |
| Biblical source texts and linguistic data | 13 | Greek/Hebrew source datasets, morphology and legacy interchange, with license boundaries |
| **Total** | **75** | |

The wave excludes broad tool directories, generic SEO resources, marketing roundups, duplicate URLs and sources that do not provide a concrete standard, specification, data model, validator, or research workflow.

## 2. Executive findings

### 2.1 Preservation should be a verifiable package, not just a backup folder

Three complementary standards are worth distinguishing:

- **BagIt (RFC 8493)** packages arbitrary files with metadata tags and payload manifests. A valid bag is complete and its listed checksums verify. BagIt deliberately does not interpret the semantic meaning of the files.
- **OCFL 1.1** describes a transparent, versioned storage layout for digital repository objects. It keeps inventories, digests and version directories together; prior version directories are expected to be immutable. The current 1.1.1 change log clarifies fixity and version behavior.
- **RO-Crate 1.3.0** is a 2026 Recommendation for describing and aggregating research objects for distribution, reuse, publication, preservation and archiving. It is a metadata/description layer, not a replacement for BagIt or OCFL storage semantics.

These layers solve different problems. A reasonable archival design could use an OCFL object for durable versioned storage, BagIt for an interchange/deposit package, and RO-Crate/PROV-O for describing resources and provenance. This is an option for a future archive, not a new dependency for the live website.

### 2.2 Fixity, format identification, validation and characterization are four different checks

The new sources make a useful separation:

1. **Fixity:** compare cryptographic digests to detect bit-level change or loss. BagIt and OCFL provide explicit digest structures.
2. **Format identification:** infer the actual file format/version from signatures. DROID and Siegfried use registries/signature sets such as PRONOM.
3. **Format validation:** test whether a file conforms to the rules of the format it claims to be. JHOVE distinguishes syntactic well-formedness from semantic validity.
4. **Characterization:** record significant technical properties needed to understand or preserve the object, such as dimensions, format version, color characteristics or other format-specific properties.

Do not treat a successful extension-based filename check as format identification, or a successful format identification as proof that the file is valid. These are separate evidence items.

### 2.3 Provenance needs to connect source, transformation, person/tool and result

W3C PROV-O supplies a stable model with three core concepts:
- **Entity** — a source text, scan, configuration, font, generated PDF or other artifact;
- **Activity** — OCR, normalization, rendering, proofreading, export or validation;
- **Agent** — person, organization or software responsible for an activity or entity.

Its `wasDerivedFrom`, `wasGeneratedBy`, `used`, `wasAttributedTo` and `wasAssociatedWith` relations can express a chain from an original source to a reviewed publication. DataCite 4.7 adds a practical citation/metadata vocabulary for creators, contributors, versions, rights and related resources.

**Recommendation:** record the source and build inputs for a publication artifact, but do not build a graph database or RDF pipeline merely to store a small project manifest. A compact manifest with stable IDs, checksums, source/version references, tool versions and reviewer evidence may be sufficient for the present repository.

### 2.4 NDSA 2.1 and DPC guidance turn preservation into an assessable practice

The NDSA Levels of Digital Preservation were updated to version 2.1 in March 2026, including a new environmental-sustainability focus. They are a maturity/assessment framework, not a software standard.

The Digital Preservation Coalition Handbook gives practical first steps:
- keep more than one copy, with at least one geographically separate;
- create a verifiable file list with names, locations, sizes, formats and checksums;
- revisit fixity regularly and test recovery;
- document the tools and workflows used.

This is more valuable than adding a large archive platform without first knowing which source artifacts need to be retained and who is responsible for them.

### 2.5 FADGI adds an evidence-based standard for source-image fidelity

The 2023 third edition of the FADGI Technical Guidelines is directly relevant when digitizing books, manuscripts, textual records, maps or other cultural-heritage material. It calls for measured image-quality evaluation, repeatable workflows, documentation and quality management.

A particularly important boundary: the goal is a faithful reproduction of the historic record, not an AI-cleaned or aesthetically enhanced substitute. The guidelines caution against adding/removing/changing details, unrealistic color/light changes, excessive cropping and other transformative processing. If unusual processing such as sharpening, stitching or enhancement is performed, it should be documented.

The FADGI star levels are not a universal score detached from the source type: the relevant material category and measured parameters matter. The document recommends three-star capture where possible to avoid future rescanning, while acknowledging the resources and expertise required.

**Current operational caveat:** the FADGI page states that direct technical support for OpenDICE has been paused beginning October 2026. The guidelines remain useful, but do not assume the tool currently has active support.

ISO 19264-1:2021 is still the published standard for reflective originals, but it is marked for revision; ISO/DIS 19264-1 edition 2 is a draft under development. The draft must not be cited as a published standard or used to silently replace the published baseline.

### 2.6 EPUB now has a clear version boundary: 3.3 Recommendation vs 3.4 Candidate Recommendation Draft

EPUB 3.3 remains the stable W3C Recommendation. EPUB 3.4 was published as a **Candidate Recommendation Draft on 1 December 2026**. The draft is useful for tracking changes and test coverage, but it is not yet a final Recommendation.

EPUBCheck 5.4.0 (15 September 2026) is the current production-ready release surfaced in this research and checks EPUB 3.4 Candidate Recommendation requirements. That does not change the status of the 3.4 specification itself.

For accessibility:
- EPUB Accessibility 1.1 defines conformance and discoverability requirements.
- EPUB Accessibility Techniques 1.1 gives implementation guidance.
- Ace by DAISY automates only a limited subset of checks. Its own project documentation explicitly says human evaluation remains necessary.

A future EPUB release should therefore be validated with EPUBCheck, checked with Ace, and reviewed manually with assistive technology and reading systems. Neither automated tool alone certifies the entire publication.

### 2.7 CSS specifications explain typographic failure modes, but several are still drafts

The additional CSS references are useful for understanding:
- hyphenation as a rendering effect that must not alter underlying text, selection or search;
- line-breaking, wrapping and language-specific behavior;
- widows/orphans and forced/avoided page breaks;
- baseline alignment and line-box sizing;
- script direction and writing modes;
- running heads, footers, footnotes and page-generated content;
- font features, variable fonts and text emphasis.

Status matters. CSS Fonts 4, CSS Lists 3, CSS Text Decoration 4, CSS Inline 3 and CSS GCPM 3 are Working Drafts. CSS Writing Modes 4 is a Candidate Recommendation. These documents are technical references, not a promise that every browser or PDF renderer implements each feature consistently.

**No new CSS should be introduced into Reader Print based only on these documents.** Any candidate property needs a reduced reproduction, cross-browser/WebKit test, exact PDF inspection and a regression fixture.

### 2.8 TEI adds the metadata layer needed for genuine source-critical editions

Wave 5 introduced TEI facsimile and critical-apparatus chapters. Wave 6 drills into the actual elements needed for a scholarly edition:
- `msDesc`, `msIdentifier`, `msContents`, `physDesc` and `history` describe the manuscript/object, its repository identity, contents, physical characteristics and provenance.
- `handNote` / `handNotes` document distinct scribal hands.
- `sourceDoc`, `surface` and `zone` connect a transcription to a source document and precise two-/three-dimensional regions.
- `orig` and `corr` distinguish an original reading from an editorial correction.
- `app`, `lem`, `rdg` and `witness` encode the apparatus, base reading, variants and witnesses.

This is not a mandate to convert normal articles or the entire Bible content corpus to TEI. It is the right kind of model when the project is genuinely editing a historical source, documenting manuscript witnesses, or presenting diplomatic/critical readings with scan-level evidence.

### 2.9 CollateX and EVT support editorial scholarship, not automatic textual authority

CollateX aligns multiple witnesses, can represent transpositions, and outputs alignment data that can feed a critical apparatus. Its documentation is explicit about important limitations:
- tokenization and normalization choices affect what counts as a match;
- algorithms are heuristic;
- transpositions can require human feedback;
- textual-critical conclusions remain interpretive, not mechanically computable.

EVT 2 is identified as the current stable release; EVT 3 is experimental. EVT supports critical apparatus, witness collation, digital facsimiles, transcription and multiple editorial reading levels. TEI XSLT Stylesheets can transform selected TEI content into XHTML, LaTeX, EPUB, JSON and other formats, but the project explicitly says they do not cover all TEI elements and do not define a universal TEI processing model.

These tools are worth keeping in the research toolbox for a future source-critical edition, not for routine site rendering.

### 2.10 Biblical datasets carry different text, annotation and licensing conditions

The new biblical-data references are useful as research inputs, but they are not interchangeable:

- **SBLGNT:** the Society of Biblical Literature describes this as a critically edited reading edition. Its EULA contains conditions that must be checked before redistribution or publication. Among other things, selling it standalone is prohibited; use above 25% of a larger work requires written permission/licensing; 100+ verses trigger a required attribution statement; and a Greek-English diglot requires a license regardless of distribution price.
- **MorphGNT SBLGNT:** the morphology/lemmatization data has a CC BY-SA license, but the SBLGNT base text remains subject to its own EULA. The annotation license does not override the text license.
- **Open Scriptures Hebrew Bible:** the project supplies OSIS XML and lemma/morphology annotations. Its repository states CC BY 4.0 for lemma and morphology data; attribution is required.
- **ETCBC BHSA:** a Hebrew Bible dataset with extensive linguistic annotations in Text-Fabric. The dataset, software and individual family projects can have different license terms; inspect the exact data license before reuse.
- **OSIS 2.1.1:** a legacy XML interchange schema for biblical and related research texts. It is useful for compatibility and import/export analysis, but should not displace the newer USFM-based source model without a concrete requirement.

No biblical text should be copied into a public production build merely because a repository is public or an annotation layer is open-licensed. Base-text, morphology, apparatus, font and redistribution rights must be assessed separately.

## 3. Architecture decisions for our stack

### A. Keep the existing Reader/Print production architecture

Wave 6 does not identify a reason to replace the current engine or add a new runtime dependency. The strongest sources improve evidence, archiving, scholarly-source workflows and optional EPUB validation; they do not prove a need to change the live Reader.

### B. Use a proportionate preservation record

If we decide to archive a source package, begin with a small, auditable package:
- source and version identifiers;
- rights/license statement;
- checksums for every source and output file;
- renderer/configuration/font versions;
- validation results;
- reviewer/date and any documented transformations.

BagIt is the simplest exchange-package candidate. OCFL becomes relevant if immutable versioned repository storage is a real requirement. RO-Crate/PROV-O become relevant if we need rich, portable relationships between data, activities, software and agents.

### C. Separate the ordinary publication workflow from a scholarly-edition workflow

- **Ordinary article/Bible Reader:** retain the current content model and Reader/Print path.
- **Scripture-native typesetting:** retain the Wave 4/5 candidate comparison (PTXprint and Publishing Assistant) for a bounded, rights-cleared POC.
- **Historical manuscript/critical edition:** consider TEI + IIIF + CollateX/EVT only for a real source-critical corpus.
- **EPUB output:** use EPUB 3.3 as the stable baseline until EPUB 3.4 becomes a Recommendation; run EPUBCheck/Ace plus human review.
- **Archival source image:** apply FADGI/ISO capture principles where we control the digitization process; preserve the unaltered master and document derivatives.

### D. Candidate acceptance gates

Any future pilot must prove:
1. rights and license compliance for every source and annotation layer;
2. byte-level integrity and repeatable packaging;
3. text parity against the authorized source;
4. correct verse/paragraph/note/cross-reference semantics;
5. exact source-to-scan or source-to-witness provenance where applicable;
6. output-specific conformance (EPUB, PDF/UA, PDF/A or PDF/X as appropriate);
7. visual and assistive-technology review;
8. no regression to the existing Reader/Print output.

## 4. Explicit non-actions

- No changes to production Reader Print source, CSS, JS, workflow or content.
- No new runtime dependency from OCFL, BagIt, RO-Crate, PROV-O, EPUBCheck, Ace, TEI, CollateX or EVT.
- No migration of existing MDX/HTML content to TEI or OSIS.
- No use of SBLGNT or MorphGNT data in a public release until the base-text and annotation licenses are reviewed independently.
- No assumption that public GitHub visibility equals permission to redistribute source data.
- No adoption of EPUB 3.4 while it remains a Candidate Recommendation Draft.
- No use of OpenDICE as a supported production dependency while FADGI support is paused.
- No adoption of ISO/DIS 19264-1 as if it were the published ISO standard.
- No AI enhancement, cleanup or reconstruction of archival master images without a documented derivative workflow and source-preservation policy.
- No automatic acceptance of CollateX output as an editorial or textual-critical conclusion.

## 5. Immediate actions

1. Keep PR #2409 research-only and review the combined Waves 4–6 evidence.
2. Keep the merged D9 production result separate from the research branch.
3. If an EPUB deliverable is actually required, build one small sample and validate it with EPUBCheck 5.4.0 and Ace; retain manual reading-system review.
4. If archival source assets become a real requirement, test a BagIt package with SHA-256 manifests before considering OCFL.
5. If a historical manuscript edition becomes a real requirement, use one rights-cleared witness set to trial TEI + IIIF + CollateX/EVT; do not generalize from a tiny sample.
6. Before any use of SBLGNT, OSHB, MorphGNT or ETCBC data, produce a per-layer license/attribution matrix.

## 6. Reference library — 75 additional unique sources

All 75 URLs below are new relative to the Wave 4 and Wave 5 documents and the research comments checked for this wave. Version/status labels are intentional: drafts, legacy standards and paused tools are included for monitoring or compatibility analysis, not production adoption.

### A. Digital preservation, provenance and image fidelity — 28

1. [OCFL 1.1 Specification](https://ocfl.io/1.1/spec/) — transparent, versioned repository-object storage.
2. [OCFL 1.1 Implementation Notes](https://ocfl.io/1.1/implementation-notes/) — implementation and fixity guidance.
3. [OCFL 1.1 Change Log](https://ocfl.io/1.1/spec/change-log.html) — 1.1.1 clarifications, including fixity/version handling.
4. [OCFL 1.1 Validation Codes](https://ocfl.io/1.1/spec/validation-codes.html) — normative error codes for validators.
5. [OCFL Community Extensions](https://github.com/OCFL/extensions) — reviewed, non-core extensions and interoperability rules.
6. [OCFL Java](https://github.com/OCFL/ocfl-java) — implementation supporting OCFL 1.0 and 1.1.
7. [RFC 8493 — BagIt](https://www.rfc-editor.org/rfc/rfc8493.html) — payload and tag manifests, checksums and valid-package rules.
8. [NDSA Levels of Digital Preservation v2.1](https://www.ndsa.org/publications/levels-of-digital-preservation/) — 2026 maturity/assessment matrix.
9. [Digital Preservation Handbook](https://www.dpconline.org/handbook/) — peer-reviewed practical guide, 2nd edition.
10. [DPC Handbook — Getting Started](https://www.dpconline.org/handbook/getting-started) — asset register, verifiable file lists, copies and fixity checks.
11. [FADGI Technical Guidelines](https://www.digitizationguidelines.gov/guidelines/digitize-technical.html) — official 3rd-edition landing page.
12. [FADGI Technical Guidelines PDF](https://www.digitizationguidelines.gov/guidelines/FADGITechnicalGuidelinesforDigitizingCulturalHeritageMaterials_ThirdEdition_05092023.pdf) — May 2023 edition.
13. [FADGI Technical Guidelines Resources](https://www.digitizationguidelines.gov/guidelines/digitize-technical-resources.html) — targets, tools and implementation resources.
14. [OpenDICE and AutoSFR](https://www.digitizationguidelines.gov/guidelines/digitize-OpenDice.html) — FADGI image-analysis tools; direct technical support paused October 2026.
15. [Library of Congress — Sustainability Factors](https://www.loc.gov/preservation/digital/formats/sustain/sustain.shtml) — disclosure, adoption, transparency, self-documentation, dependencies, patents and DRM.
16. [ISO 19264-1:2021](https://www.iso.org/standard/79172.html) — image-quality analysis for reflective originals; published standard currently marked for revision.
17. [ISO/DIS 19264-1, edition 2](https://www.iso.org/standard/90854.html) — draft revision; monitor only, not a published replacement.
18. [ISO 19262:2015](https://www.iso.org/standard/64219.html) — vocabulary for photographic archival systems; confirmed current in 2025.
19. [Library of Congress MIX 2.0](https://loc.gov/standards/mix/) — XML technical metadata for digital still images.
20. [JHOVE Documentation](https://jhove.openpreservation.org/documentation/) — identification, validation and characterization.
21. [Siegfried](https://github.com/richardlehane/siegfried) — signature-based file-format identification using PRONOM and related registries.
22. [DROID](https://github.com/digital-preservation/droid) — National Archives batch file-format identification.
23. [The National Archives — Preserving Digital Records](https://www.nationalarchives.gov.uk/information-management/manage-information/preserving-digital-records/) — preservation guidance and PRONOM/DROID context.
24. [The National Archives — DROID](https://www.nationalarchives.gov.uk/information-management/manage-information/preserving-digital-records/droid/) — user guidance and release information.
25. [DataCite Metadata Schema 4.7](https://datacite-metadata-schema.readthedocs.io/en/4.7/) — identifiers, creators, contributors, versions, rights and related outputs.
26. [DataCite 4.7 Update](https://datacite-metadata-schema.readthedocs.io/en/4.7/introduction/version-update/) — current schema changes.
27. [W3C PROV-O](https://www.w3.org/TR/prov-o/) — interoperable provenance model for entities, activities and agents.
28. [RO-Crate 1.3.0](https://w3id.org/ro/crate/1.3) — 2026 Recommendation for describing and packaging research objects.

### B. EPUB publishing and accessibility — 8

29. [EPUB Reading Systems 3.3](https://www.w3.org/TR/epub-rs-33/) — conformance requirements for EPUB readers.
30. [EPUB Accessibility 1.1](https://www.w3.org/TR/epub-a11y-11/) — accessibility conformance and discoverability.
31. [EPUB Accessibility Techniques 1.1](https://www.w3.org/TR/epub-a11y-tech-11/) — practical WCAG and metadata techniques.
32. [W3C EPUB 3 Overview](https://www.w3.org/publishing/epub3/) — relationships among authoring, reading-system and accessibility specifications.
33. [EPUBCheck](https://github.com/w3c/epubcheck) — official conformance checker maintained by DAISY for W3C.
34. [Ace by DAISY](https://github.com/daisy/ace) — automated EPUB accessibility checks; not a substitute for human review.
35. [Ace Documentation](https://daisy.github.io/ace/) — user/developer workflow documentation.
36. [Digital Publishing WAI-ARIA 1.0](https://www.w3.org/TR/dpub-aria-1.0/) — semantic roles for navigation through long-form documents.

### C. CSS text and paged-media behavior — 6

37. [CSS Text Module Level 3](https://www.w3.org/TR/css-text-3/) — line breaking, hyphenation and text wrapping.
38. [CSS Inline Layout Module Level 3](https://www.w3.org/TR/css-inline-3/) — line boxes, baseline alignment and drop caps; Working Draft.
39. [CSS Fonts Module Level 4](https://www.w3.org/TR/css-fonts-4/) — font feature control and variable fonts; Working Draft.
40. [CSS Writing Modes Level 4](https://www.w3.org/TR/css-writing-modes-4/) — bidirectional and vertical text layout; Candidate Recommendation.
41. [CSS Lists and Counters Module Level 3](https://www.w3.org/TR/css-lists-3/) — list counters and marker formatting; Working Draft.
42. [CSS Text Decoration Module Level 4](https://www.w3.org/TR/css-text-decor-4/) — underlines, shadows and emphasis marks; Working Draft.

### D. TEI manuscript and textual-critical encoding — 16

43. [TEI msDesc](https://tei-c.org/release/doc/tei-p5-doc/en/html/ref-msDesc.html) — structured description of a manuscript or early printed book.
44. [TEI msIdentifier](https://tei-c.org/release/doc/tei-p5-doc/en/html/ref-msIdentifier.html) — repository, collection and shelfmark identity.
45. [TEI msContents](https://tei-c.org/release/doc/tei-p5-doc/en/html/ref-msContents.html) — intellectual contents and manuscript items.
46. [TEI physDesc](https://tei-c.org/release/doc/tei-p5-doc/en/html/ref-physDesc.html) — material, layout, writing and physical description.
47. [TEI history](https://tei-c.org/release/doc/tei-p5-doc/en/html/ref-history.html) — origin, provenance and acquisition history.
48. [TEI witness](https://tei-c.org/release/doc/tei-p5-doc/en/html/ref-witness.html) — description of a textual witness or witness group.
49. [TEI handNote](https://tei-c.org/release/doc/tei-p5-doc/en/html/ref-handNote.html) — a particular scribal hand.
50. [TEI handNotes](https://tei-c.org/release/doc/tei-p5-doc/en/html/ref-handNotes.html) — multiple identified hands in a source text.
51. [TEI orig](https://tei-c.org/release/doc/tei-p5-doc/en/html/ref-orig.html) — original form before regularization or correction.
52. [TEI corr](https://tei-c.org/release/doc/tei-p5-doc/en/html/ref-corr.html) — editorial correction of an apparent source error.
53. [TEI sourceDoc](https://tei-c.org/release/doc/tei-p5-doc/en/html/ref-sourceDoc.html) — transcription/representation of a single source document.
54. [TEI surface](https://tei-c.org/release/doc/tei-p5-doc/en/html/ref-surface.html) — a physical writing surface with coordinate space.
55. [TEI zone](https://tei-c.org/release/doc/tei-p5-doc/en/html/ref-zone.html) — a polygonal area within a manuscript surface.
56. [TEI app](https://tei-c.org/release/doc/tei-p5-doc/en/html/ref-app.html) — one entry in a critical apparatus.
57. [TEI lem](https://tei-c.org/release/doc/tei-p5-doc/en/html/ref-lem.html) — base reading/lemma in a textual variation.
58. [TEI rdg](https://tei-c.org/release/doc/tei-p5-doc/en/html/ref-rdg.html) — an individual variant reading.

### E. Textual collation and edition presentation — 4

59. [CollateX](https://collatex.net/) — compare two or more textual witnesses and produce alignment data.
60. [CollateX Documentation](https://collatex.net/doc/) — tokenization, normalization, alignment algorithms, variant graphs and TEI output.
61. [EVT — Edition Visualization Technology](https://evt-project.github.io/) — open-source TEI edition presentation; EVT 2 stable, EVT 3 experimental.
62. [TEI Consortium XSLT Stylesheets](https://github.com/TEIC/Stylesheets) — selected TEI transformations to XHTML, LaTeX, EPUB, JSON and other formats; not a complete TEI renderer.

### F. Biblical source texts and linguistic data — 13

63. [SBL Greek New Testament — SBL digital-text page](https://www.sbl-site.org/resources/digital-texts/sbl-greek-new-testament/) — official source and download information.
64. [SBLGNT Download](https://sblgnt.com/download/) — source XML/text and apparatus packages.
65. [SBLGNT EULA](https://www.sbl-site.org/wp-content/uploads/2024/12/01-SBLGNT-Front.pdf) — redistribution, attribution, commercial threshold and diglot restrictions.
66. [Faithlife SBLGNT](https://github.com/Faithlife/SBLGNT) — source files, version history and CC BY 4.0 license.
67. [MorphGNT SBLGNT](https://github.com/morphgnt/sblgnt) — morphological parsing and lemma data; base text remains subject to the SBLGNT EULA.
68. [MorphGNT](https://morphgnt.org/) — Greek New Testament linguistic datasets and tools.
69. [Open Scriptures Hebrew Bible](https://github.com/openscriptures/morphhb) — OSIS XML, lemma and morphology data; attribution/license conditions apply.
70. [Open Scriptures Hebrew Bible Read](https://github.com/openscriptures/morphhb/blob/master/read/readme.md) — word/morpheme segmentation and morphology parser.
71. [ETCBC BHSA](https://github.com/ETCBC/bhsa) — Hebrew Bible with linguistic annotations in Text-Fabric format.
72. [ETCBC BHSA Documentation](https://etcbc.github.io/bhsa/) — feature and data-model documentation.
73. [OSIS](https://www2.crosswire.org/osis/) — legacy XML interchange format for Bible and biblical research texts.
74. [OSIS 2.1.1 Schema](https://www.crosswire.org/osis/osisCore.2.1.1.xsd) — formal legacy schema.
75. [OSIS 2.1.1 Schema Documentation](https://www.crosswire.org/osis/schemas/osisCore.2.1.1.xsd.html) — generated element/schema documentation.

## 7. Source/status notes

- **EPUB 3.4** is a Candidate Recommendation Draft dated 1 December 2026; EPUB 3.3 remains the stable Recommendation. EPUBCheck 5.4.0 is a production-ready checker whose release notes describe support for the EPUB 3.4 Candidate Recommendation. Do not equate tool support with final standards status.
- **Ace** performs only a subset of accessibility checks. The project requires broader human evaluation.
- **CSS Fonts 4, CSS Inline 3, CSS Lists 3 and CSS Text Decoration 4** are Working Drafts; CSS Writing Modes 4 is a Candidate Recommendation. Their properties need renderer-specific proof.
- **FADGI OpenDICE support** is paused from October 2026. The 2023 guidelines remain a source of principles and measurements, but direct support should not be assumed.
- **ISO 19264-1:2021** remains the published standard but is marked for revision; **ISO/DIS 19264-1 edition 2** is draft-only.
- **RO-Crate 1.3.0** was released 22 June 2026 as a Recommendation; do not confuse it with prior 1.2 documentation.
- **SBLGNT** has a separate EULA. MorphGNT's CC BY-SA annotation license does not override it.
- **OSHB** states CC BY 4.0 for lemma/morphology data; attribution is required. Review the exact release and text/annotation layers before reuse.
- **OSIS 2.1.1** is an older 2006-era schema/manual family. Keep it as a legacy compatibility reference, not as the preferred canonical model when USFM is already the active Scripture source format.
- **CollateX** documents that its results are heuristic and require scholarly judgement; its own alignment documentation explicitly describes normalization, tokenization and human feedback as influential.

**Final decision:** Wave 6 strengthens preservation, accessibility and source-critical research capability. It does not justify replacing the live Reader/Print engine, migrating current content to TEI/OSIS, or adding any new production dependency. The next engineering work should remain evidence-led and conditional on a real source corpus, rights clearance and a measurable output requirement.
