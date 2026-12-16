# PDF Publishing Quality Engineering — Wave 13
## New Testament manuscript witnesses, critical editions, transcription and image rights

Date: 2026-12-02.

## Operational record

- Mode: FAST (research documentation only).
- Lane / owner: existing research lane in PR #2409; no second branch or parallel owner created.
- Purpose: assess whether manuscript-level textual evidence improves publication quality and what it would cost to adopt.
- Current main / rollback anchor: `c2170148a506bf8ddfc0e01fcddede7ca6e59c3c`.
- Existing research lane head before this checkpoint: `d2e0712f4d6994295c115a3bc4b30f06e7f09797`.
- Allowed files: this wave document and `research/00-README.md` only.
- Adjacent active work: the only open research PR is #2409. Production PR #2408 is already merged; main has advanced by two commits since the research PR base (#2408 and #2410). The research PR remains mergeable; no production files are touched.
- Source of truth: INTF/NTVMR, manuscript project terms, TEI P5 4.12.0, repository's current print/PDF source and QA scripts.
- Checks: URL dedupe against waves 4–12 and PR discussion; exact readback; index integrity; exact-head CI.

## Executive decision

**Do not turn the PDF publishing system into a manuscript-research platform.** Use Wave 13 as a source-verification and rights layer, and only add manuscript apparatus to a particular scholarly publication when its content genuinely requires it.

The INTF describes ECM as a reconstruction of the New Testament's *initial text* from the surviving Greek manuscript tradition, older translations and ancient Christian quotations. This is a scholarly reconstruction from evidence, not a claim that the autograph is physically extant. The CBGM is a method for analysing relationships among variants and witnesses; it is not a one-click oracle for choosing readings.

ECM is a long-running, incomplete corpus project. The currently described editions include Mark, Acts, Catholic Letters and Revelation; Matthew, John and Pauline letters remain in preparation in the public project description. The Patristic Citations database currently covers Acts, with Synoptic material planned. Therefore, no "complete ECM New Testament" or universal patristic coverage claim is justified.

## Findings that materially change the adoption decision

### 1. NTVMR is a research workspace, not a plug-and-play content API

The public site provides manuscript cataloguing, workspace, transcription, indexing and collation features. Registered users gain saved transcriptions and personal image annotations. Its guide explains that computerized collation compares full transcriptions; it can render a positive apparatus, an alignment table or a variant graph. Users may select witness sets, base text and regularization rules (including nomina sacra, abbreviations and spelling). Those choices materially affect what differences appear.

**Implication:** a collation result must record its exact base edition, witness set, transcription version and regularization profile. Never compare a normalized collation as if it were the raw diplomatic transcription. Do not scrape or build a production dependency on an undocumented endpoint. For this project, stable external citations to NTVMR/ECM are preferable to an API integration.

### 2. Manuscript images have much stricter rights than their bibliographic records

- NTVMR: user contributions are made available under CC BY, but images carry different owner licences; the terms prohibit reuse outside NTVMR without permission from the holding institution.
- CSNTM: the holding institution/individual retains image rights; use requires permission from both the owner and CSNTM.
- e-codices: non-commercial viewing/use has a defined allowance, but commercial use or republication in print/electronic media requires prior written permission from the manuscript-owning library.
- Gallica: non-commercial reuse of eligible public-domain content is free with attribution, but third-party and partner-library material has separate conditions; commercial reuse generally requires a licence.
- Vatican Library: professional publication/reproduction rights are requested through its rights workflow; fees, credits, restrictions and approval can apply. Its published professional-use terms may require full shelfmark/credit lines, a complimentary copy, a time-limited web licence and anti-download/watermarking measures; a downloadable PDF is not assumed to fit those terms without written confirmation.
- Codex Sinaiticus: the reviewed pages provide valuable transcription/digitisation methodology, but this pass did not establish a general reuse licence for its images. Treat images as link-only until item-specific rights are confirmed.

**Implication:** do not embed manuscript images in downloadable PDFs merely because they are visible in a web viewer. Link to the holding institution instead. If a facsimile is genuinely needed, maintain a per-image rights record: owner, shelfmark, image identifier, licence/permission, media, territory, term, required credit and evidence.

### 3. Diplomatic transcription and normalized text are different products

Codex Sinaiticus describes an electronic transcription as a letter-by-letter representation that may preserve page layout and later corrections. Its project distinguishes additions, deletions, substitutions, word-order changes, unreadable text and marginalia.

NTVMR collation can apply regularization rules to normalize spelling and expand abbreviations. This is useful for comparison but cannot replace the documentary transcription.

**Implication:** preserve at least two separate layers when a source requires them:
1. immutable/diplomatic witness transcription with page/line and correction metadata;
2. derived normalized collation view with declared rules and version.

Do not run NFKC, accent folding, punctuation cleanup or verse normalization destructively over canonical witness text.

### 4. TEI is a useful data model, not a PDF renderer

TEI P5 4.12.0 provides a structured vocabulary for:
- `app`: a variant/apparatus entry;
- `lem` and `rdg`: the base/accepted reading and alternative readings;
- `listWit` and `witness`: stable witness sigla and descriptions;
- `msDesc`: manuscript identity, repository, shelfmark, contents and physical description.

The Guidelines explicitly allow multiple apparatus-linking strategies; parallel segmentation is useful for aligned witnesses, but apparatus grouping is an editorial decision, not a purely mechanical fact. Wave 6 already collected the core TEI element specifications, so this wave only adds the two not-yet-indexed witness/apparatus references below.

**Implication:** TEI can be a future archival interchange format for a dedicated critical edition. It should not be made the site's runtime content model or the source from which every existing PDF is rendered.

## Value / complexity / maintenance assessment

| Candidate | Real value to this project | Complexity | Ongoing burden | Decision |
|---|---|---:|---:|---|
| Source-edition and witness provenance | High: prevents false edition claims and broken citations | Low | Low | Adopt as editorial rule |
| Per-image and per-data rights ledger | Very high: protects PDF/site redistribution | Medium | Medium | Adopt before any embedding |
| Links to ECM/NTVMR manuscript evidence | High for scholarly articles | Low | Low | Use selectively |
| Small curated apparatus for a named passage | High only where variants matter | Medium | Medium | Optional, article-scoped |
| TEI full corpus ingestion | Low for current PDF goal | Very high | Very high | Do not implement |
| CBGM engine or NTVMR live integration | Low outside textual-criticism research | Very high | Very high | Do not implement |
| Bulk manuscript image embedding | Mostly decorative; legal burden high | High | High | Link instead |
| OCR/HTR of manuscript images | Low unless transcribing new witnesses | Very high | Very high | Out of scope |
| New PDF renderer / TEI-to-PDF replacement | No demonstrated need | Very high | Very high | Reject |

## What should actually be carried into production

### P0 — no visual redesign, no new renderer

1. Preserve exact edition/source identity for any biblical quotation or original-language note that is printed.
2. Keep citation links and source metadata with the article, not in an internal Research URL that can leak into the printed page.
3. Require item-level rights approval before placing any manuscript image or licensed text into a PDF.
4. Keep canonical text separate from normalized/search/collation text.
5. For any future Greek/Hebrew PDF content, test real PDF glyphs, diacritics, combining marks, RTL/LTR isolation, line breaks and extraction. Existing pinned font assets already include Noto Serif/Sans Greek and Hebrew; do not add another font stack without a proven coverage gap.

### P1 — only when an article requires textual apparatus

A small, structured editorial record may contain: passage, base edition/version, variant location, reading, witnesses, source citation, editorial responsibility, confidence/status and rights. Render it through an optional, separately styled note/appendix component. Keep it out of the default article body and do not silently replace the printed base text.

### Explicitly not authorized by this wave

- no import of the full ECM/NTVMR corpus;
- no CBGM implementation;
- no automated selection of a "correct" reading;
- no replacement of the site's Russian Bible text or versification;
- no TEI migration of existing articles;
- no manuscript image copying;
- no new runtime API, dependency, renderer, font or build-time network fetch;
- no global CSS, typography, margin, page-size, pagination or colour changes.

## Will any of this make the PDF less beautiful?

Not by itself. Research records and source links do not change the PDF. A future apparatus table or manuscript facsimile can make a particular publication denser, but that is a content/design choice, not a consequence of TEI or ECM.

The current main branch already has strong, separate print-quality controls:
- `journal-print-pdf.py` extracts real PDF text and records `textSha256`, `typographySha256` and `pageGeometrySha256`; it checks A4/Letter, light/dark, JavaScript on/off, bibliography completeness, source boundaries and orphan/companion pagination. Baseline comparisons can reject unintended typography or geometry changes.
- `print-pagination-contract.mjs` generates marker and clean PDFs and tests actual pagination, including footnotes/endnotes and atomic groups.
- `print-paper-pdf-audit.py` rasterizes actual pages, creates a contact sheet and detects blank pages, large saturated fills and detached headings.
- Reader PDF staging waits for `document.fonts.ready`, compares extracted PDF text with an independently reviewed hash at 390px and 1440px, and keeps the result private until separate approval.
- Reader PDF bundle/manifest gates pin source revision and SHA-256, require two viewport results, independent text review and explicit standalone-PDF rights approval.
- The existing design system explicitly preserves the dark/gold literary identity, local fonts, Greek/Hebrew font families and established type scale.

These machine checks do **not** certify artistic quality, optical balance, every glyph shape or a physical printer's output. Therefore any real new printed component must also receive human review of page contact sheets and representative full-resolution pages.

### Two precise safeguards before any original-language PDF expansion

- The current font registry declares local Noto Sans/Serif Greek and Hebrew faces. The repository font manifest is explicitly `offline-pinned`; its 2026-07-25 source audit marks Noto Sans Greek/Hebrew as `verified-match`, while Noto Serif Greek and Noto Serif Hebrew 400/500 are marked `upstream-drift`. This is **not evidence of broken local rendering**: it means the tracked local assets differ from the observed upstream files. Keep the local assets pinned; do not refresh fonts automatically. Re-audit and visually approve any deliberate font refresh.
- The current PDF text-hash path applies NFKC and removes whitespace/soft hyphens before comparison. That is useful for layout-insensitive content verification, but it is not a strict proof that every original Greek/Hebrew code point, accent sequence or diplomatic distinction survived unchanged. If original-language text is added, introduce a **parallel** source-fidelity fixture (raw or explicitly NFC code-point sequence, according to the source policy) plus a visual PDF page check. Do not replace the existing Russian-text normalization or modify the PDF output just to satisfy the new test.


### Non-negotiable visual acceptance gate for future additions

- no change to global type scale, font families, margins, line-height, paper geometry, columns, header/footer or colour palette unless a separate owner-approved design task requires it;
- no new content in the PDF by default: only the publication whose editorial scope calls for it receives the optional apparatus;
- compare before/after real PDFs for text hash, typography hash and page-geometry hash on unaffected print surfaces;
- for changed surfaces, inspect raster contact sheets and full-size samples, check Greek/Hebrew glyphs and page balance, and obtain owner visual acceptance;
- if the result is cramped, orphaned, overfull or visually inferior, do not merge merely because the PDF parses.

## Roadmap for the proposed Waves 14–18

| Wave | Research focus | Recommendation |
|---|---|---|
| 14 | Lexicography and word-study sources | Worth a bounded rights-first audit. Prioritize public-domain/explicitly licensed dictionaries and distinguish lexical evidence from theological interpretation. Do not ingest BDAG/HALOT/Louw-Nida or other copyrighted datasets without permission. |
| 15 | Patristic primary texts | Useful for specific historical/theological publications. Build a citation/source map first; do not download or bundle a complete corpus. |
| 16 | Citation-to-claim verification | Highest practical return for publication quality. Reuse Wave 7 CSL/Crossref/ORCID/ROR research; focus on exact edition/page/DOI, quoted-source verification, dead links and provenance rather than another generic metadata platform. |
| 17 | AI editorial QA | Use only as a reviewer assistant for missing citations, inconsistent terms, suspected omissions and style anomalies. Never certify theological or textual correctness automatically. |
| 18 | Integration and adoption architecture | Produce a small decision record and one bounded POC only after a concrete publication requires it. No platform rewrite. |

**Priority recommendation:** Wave 16 has the best general return for the existing publishing workflow. Wave 14 is valuable when original-language word studies are actually published. Wave 15 is selective. Wave 17 must remain advisory. Wave 18 should consolidate decisions, not create a new system.

## Source register — 42 new unique URLs

Deduplication compared these URLs with the prior Wave 4–12 documents and the PR discussion. Five candidate TEI URLs were already indexed in earlier waves and were excluded. URL uniqueness does not prove that the underlying datasets or scholarship are independent.

### INTF and NTVMR primary sources (25)

- [INTF mandate, manuscript cataloguing and reconstruction goals](https://www.uni-muenster.de/INTF/en/institut/index.html)
- [ECM scope, manuscript/translation/patristic evidence and reconstructed initial text](https://www.uni-muenster.de/INTF/en/forschung/ecm/index.html)
- [CBGM method and limits; genealogical coherence, not an automated verdict](https://www.uni-muenster.de/INTF/en/forschung/cbgm/index.html)
- [Public Genealogical Queries tool and its specific ECM Catholic Letters database basis](https://intf.uni-muenster.de/cbgm/en.html)
- [Academy project workstreams: manuscripts, patristic citations, Coptic transmission and processing](https://www.uni-muenster.de/INTF/en/aecm/index.html)
- [Project scope, funding and duration metadata](https://cris.uni-muenster.de/portal/en/project/9369155)
- [2024 announcement for ECM Revelation and method overview](https://www.uni-muenster.de/news/view.php?cmdid=14213)
- [NTVMR capabilities and distinction between anonymous and registered user functions](https://ntvmr.uni-muenster.de/en)
- [Critical rights rule: transcriptions/contributions CC BY, manuscript images retain owner-specific restrictions](https://ntvmr.uni-muenster.de/license-agreement)
- [Workspace: catalog, image viewer and transcription display](https://ntvmr.uni-muenster.de/en_GB/manuscript-workspace)
- [Digital ECM entry point](https://ntvmr.uni-muenster.de/en_GB/ecm)
- [All-manuscript catalog entry point](https://ntvmr.uni-muenster.de/en_GB/manuscript-catalog)
- [Greek manuscript list](https://ntvmr.uni-muenster.de/en_GB/liste)
- [Indexing status view](https://ntvmr.uni-muenster.de/en_GB/indexingstatus)
- [Transcription editor and catalogue workspace](https://ntvmr.uni-muenster.de/en_GB/transcribing)
- [Collation workspace](https://ntvmr.uni-muenster.de/en_GB/collation)
- [NTVMR guide: full transcription collation, witness alignment, regularization and base-text choice](https://ntvmr.uni-muenster.de/en_GB/help?_2_WAR_knowledgebaseportlet_resourceClassNameId=10634&_2_WAR_knowledgebaseportlet_resourcePrimKey=602152&p_p_col_count=1&p_p_col_id=column-1&p_p_id=2_WAR_knowledgebaseportlet&p_p_lifecycle=0&p_p_mode=view&p_p_state=normal)
- [Witness lists and project domains](https://ntvmr.uni-muenster.de/en_GB/help?_2_WAR_knowledgebaseportlet_resourceClassNameId=10634&_2_WAR_knowledgebaseportlet_resourcePrimKey=601137&p_p_col_count=1&p_p_col_id=column-1&p_p_id=2_WAR_knowledgebaseportlet&p_p_lifecycle=0&p_p_mode=view&p_p_state=normal)
- [Catalog filtering help](https://ntvmr.uni-muenster.de/en_GB/help/-/knowledge_base/vmr/catalogue-gadget-filtering)
- [VMR object model help](https://ntvmr.uni-muenster.de/en_GB/help/-/knowledge_base/vmr/vmr-objects)
- [Adding new manuscripts workflow](https://ntvmr.uni-muenster.de/en_GB/help/-/knowledge_base/vmr/adding-new-manuscripts)
- [Page and image management workflow](https://ntvmr.uni-muenster.de/en_GB/help/-/knowledge_base/vmr/page-and-image-management)
- [Patristic citations database: currently Acts only; planned Synoptic expansion](https://intf.uni-muenster.de/patristik/)
- [ECM Acts commentary and criteria for variant passages](https://ntvmr.uni-muenster.de/commentary-intro)
- [Example collation of John 3:16 against NA28; illustrates selectable base text and manuscript sets](http://ntvmr.uni-muenster.de/nt-transcripts?indexContent=John.3.16&baseText=NA28&documentGroup=-1&transcriptionChoice=2)

### Manuscript transcription and imaging projects (15)

- [Codex Sinaiticus project: conservation, digitisation, transcription and historical research](https://codexsinaiticus.org/en/project/default.aspx)
- [Letter-by-letter transcription model, corrections and layout tagging](https://codexsinaiticus.org/en/project/transcription.aspx)
- [How corrections, marginalia, page layout and unreadable text are represented](https://www.codexsinaiticus.org/en/project/transcription_detailed.aspx)
- [Imaging standards: consistent capture and faithful parchment/ink reproduction](https://codexsinaiticus.org/en/project/digitisation.aspx)
- [CSNTM manuscript search, classification and feature filters](https://manuscripts.csntm.org/manuscript/)
- [CSNTM copyright: manuscript image rights remain with holding institutions; permissions from owner and CSNTM](https://www.csntm.org/terms-of-use-copyright/)
- [CSNTM imaging QA, RAW/TIFF/JPEG archival delivery, backups and owner rights](https://www.csntm.org/archiving-and-post-production/)
- [e-codices image reuse terms: non-commercial use and additional permission for commercial/republication](https://e-codices.ch/en/about/terms)
- [BnF/Gallica reuse conditions and exceptions for third-party/partner content](https://gallica.bnf.fr/accueil/fr/html/conditions-dutilisation-de-gallica)
- [Gallica collections, public-domain status and exceptions overview](https://gallica.bnf.fr/accueil/fr/html/a-propos)
- [Vatican Library reproduction workflow and publication rights](https://www.vaticanlibrary.va/en/information-for-readers/photographic-reproductions.html)
- [Vatican professional-use license: explicit credits, limits and permission terms](https://www.vaticanlibrary.va/en/information-readers/fotoriproduzione-uso-professionale.html?n=1)
- [Vatican reproduction and rights office remit](https://www.vaticanlibrary.va/en/reproductions-and-rights-office.html)
- [Vatican site copyright and restrictions on reuse](https://www.vaticanlibrary.va/en/disclaimer.html)
- [Digital Vatican Library portal; IIIF-based access](https://www.vaticanlibrary.va/en/)

### TEI critical apparatus and witness metadata (2)

- [TEI critical-apparatus examples: positive apparatus and grouped subvariants](https://tei-c.org/Vault/P5/current/doc/tei-p5-doc/en/html/examples-app.html)
- [TEI witness registry and grouped witness definitions](https://tei-c.org/release/doc/tei-p5-doc/en/html/ref-listWit.html)

## Verification boundary

This wave verified public documentation and rights statements, not every manuscript image or the complete underlying corpus. NTVMR's dynamically rendered catalogue/workspace pages expose only part of their data to anonymous page extraction. No NTVMR scraping, image download, corpus ingestion, license request or manuscript collation was performed. Rights are item-specific; this report is not legal advice. The research PR remains documentation-only.
