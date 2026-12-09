# PDF Publishing Quality Engineering — Wave 15: patristic primary-source integrity

Date 2026-12-02. Mode FAST, research-only lane PR #2409. Main reference/rollback c2170148a506bf8ddfc0e01fcddede7ca6e59c3c; previous lane head fd0067e3055f79a88baf5fda8d79edeb04eb72b7. Allowed: this report, research index and PR metadata/discussion only. No competing production lane created. Evidence: current glossary data/contract, exact upstream TEI headers and passages, official institutional documentation. Acceptance: exact readback, register dedupe, research-only diff, exact-head applicable CI. No production mutation.

## 1. Decision

Adopt selective primary-source verification, not a bulk patristic library. Reuse Wave 16 claim-to-source policy, Wave 13 manuscript/edition rights and Wave 14 lexical distinctions. A father is a historical witness, not automatically a proof of Scripture's meaning, the entire ancient Church's consensus, or a modern denomination's doctrine. Distinguish original text, translation, historical claim and our editorial theological judgment.

## 2. Source hierarchy and actual limits

- Clavis Patrum Graecorum (CPG) and Clavis Patrum Latinorum (CPL) identify works, editions and authenticity questions. Clavis Clavium integrates these with other reference repertories. An identifier is work-level evidence, not proof of a quotation, authorship, translation rights or a particular textual reading.
- Pinakes identifies Greek manuscript witnesses and holding institutions. Cataloguing does not authorize image reproduction.
- Corpus Christianorum Series Latina and CSEL publish critical editions. Sources Chrétiennes offers originals and French translations; the publisher says online searches omit the printed introductions, critical apparatus and notes. A subscription or accessible catalogue is not a republication licence.
- Digital Latin Library/LDLT emphasizes born-digital critical editions, version-controlled files and edition-specific Creative Commons rights. Do not equate any online Latin transcription with a critical edition.
- Patristic Text Archive (PTA), Berlin-Brandenburg Academy of Sciences and Humanities, provides CTS URNs, links to CPG, Pinakes, GND/Wikidata, versioned texts and bibliographic metadata. Site text generally CC BY 4.0 unless otherwise stated; data repo explicitly declares individual files licensed differently. Contributions require open CC BY/CC BY-SA licensing and editorial guidelines. Manuscript description repository CC BY 4.0; this is not a licence for manuscript photos.
- First1KGreek offers TEI/EpiDoc digital editions with CTS locators. Repository license CC BY-SA 4.0; verify per-file header. Older printed source and modern transcription are separate objects.
- CCEL policy permits personal, educational and nonprofit uses and asks users to contact it for republication or commercial use. Public domain varies by jurisdiction; a historical translation's public-domain status does not automatically clear every modern transcription, notes, PDF or web presentation. New Advent's source pages are readable, but a general republication licence was not established: attempted copyright URL did not load. Link and cite, do not mirror.
- Syri.ac is a discovery bibliography, including work in progress, not a guarantee of published editions or open text rights.

## 3. Exact-file inspection — two independent examples

### A. PTA Severian of Gabala

Repository head inspected 524eb9763b1181bc9f14edf52943bfe2f7a43aed; file data/pta0001/pta001/pta0001.pta001.pta-grc1.xml retrieved. Header identifies De fide et lege naturae, CPG 4185, TLG tlg4139.tlg001, Pinakes work 2683. Source Migne PG 48, Paris 1862, 1081–1088. Explicitly calls it a non-critical edition; Sever Voicu corrected spelling, accents and punctuation, Annette von Stockhausen added new sectioning and CTS conversion. File licence CC BY-SA 4.0. Public reader cites version ef861ab3 committed 2026-03-27; this is a reader-displayed text version, not necessarily equal to repository HEAD. Do not assume identical bytes without comparison. Record both. Header describes biblical quotation annotation as partial and references as identified; do not promote this to universal index completeness. The encoding references include edition-prefixed LXX/NT schemes and apocryphal books. A reference is not automatically a valid RUSSYN 66-book locator; reuse the exact canon/versification boundaries from Wave 9.

**Implication:** an open scholarly archive can contain a carefully improved but explicitly non-critical historical edition. Record edition type, editorial changes and actual file licence. Do not conflate source age, digital revision and textual-critical authority.

### B. Ignatius to the Smyrnaeans

First1KGreek head ed91552c52530c8f5a3ddf2dd767e899372a804c; retrieved data/tlg1443/tlg001/tlg1443.tlg001.1st1K-grc1.xml. TEI title Epistulae vii genuinae, editor Kirsopp Lake, The Apostolic Fathers vol. 1, 1912; file CC BY-SA 4.0. Combined edition has epistle/chapter/section coordinates; Smyrnaeans is epistle 6, not standalone chapter 6. Seven-letter collection must remain distinct from later long recension and Syriac abridgment. Locators:
- CTS urn:cts:greekLit:tlg1443.tlg001.1st1K-grc1:6.2.1: real suffering and resurrection against apparent suffering; page break 254 occurs inside this section.
- CTS same edition :6.3.1–3: bodily resurrection.
- CTS same edition :6.7.1 and :6.8.2: Eucharist and bishop/church context; avoid importing a modern denominational meaning into a historical expression without argument.
- Source TEI contains an impossible biblical annotation at :6.3.2: bibl corresp="cts:urn:greekLit:tlg0031.tlg003:24.89" with text "Cf. Luke 24, 89". Luke 24 has 53 verses. New Advent ANF rendering gives the bodily-resurrection context. Luke 24:39 is a plausible intended parallel (the current glossary cites it), but do not silently repair the upstream edition or claim its intended reference without checking Lake's printed source. Flag reference-invalid, preserve raw evidence, exclude from automated verse linkage.
- The file includes editorial notes, transliterated apparatus and page-break tags inside paragraphs; naive XML-to-text flattening would insert apparatus into the author's text. Keep main text, note content, page labels, variant readings and metadata separated.

No direct print scan was inspected here; no claim of complete digital transcription fidelity or comprehensive Ignatian manuscript collation. The two exact XML objects were read, not corpus-wide parsed or schema validated. No author text has been copied into this report beyond short diagnostic identifiers/markers.

## 4. Product-facing pilot at exact main

Current data/glossary.json (137 keys) includes docetism, Nicaea, ecclesiology, Pelagianism, semi-Pelagianism, Gnosticism and Augustine-related terms. Existing glossary contract remains reader-oriented and prohibits intrusive tooltip placement. Do not add a competing glossary.

| Candidate | Finding | Disposition |
|---|---|---|
| докетизм | Current entry says Ignatius insisted on genuine birth, suffering and resurrection. Smyrnaeans 1–3 and Greek 6.2.1/6.3.1–3 support the anti-docetic core. | Supported narrowly; add precise work/section in a future editorial task if useful. No broad claim about all early Christian groups certified. |
| никейский собор | Current entry places Nicaea in 325 and affirms consubstantiality against Arianism. Nicaea creed supports this. | Supported narrowly. |
| экклезиология | Current entry says “Никейский символ называет её единой, святой, соборной и апостольской”. Conventional usage calls the 381 creed Nicene, so this is not necessarily a factual falsehood. However the fourfold formula belongs to the expanded creed traditionally associated with Constantinople 381, not the original 325 text. | Precision improvement: “Никео-Константинопольский символ веры (традиционно связываемый с Собором 381 года)…” Keep historical naming and textual distinction. No current live route tested; repo-source finding only. |
| пелагианство / полупелагианство / гностики | Current entries contain broad historical/theological summaries. | Candidate for separate primary-source review, not confirmed defects. |

Schaff's historical comparison notes debate about the origin of the expanded creed; do not turn traditional attribution into a claim of unquestionable surviving original council minutes. WCC explicitly distinguishes 325 from 381; New Advent's Nicaea 325 text ends its positive profession with the Holy Spirit before anathemas, rather than the fourfold church formula. Suggested wording correction is separate from changing our confession or doctrinal conclusions.

## 5. Minimal evidence model, not a new schema

For controversial historical or patristic quotations: ancient author/ascribed author; authenticity/recension status; work title and stable work ID; edition/editor/year/volume; book/chapter/section and printed page/column; exact digital URL and pinned revision; original language; translator and translation edition; quotation versus paraphrase; context; claim relation; rights by object; reviewer/date. Record edition-level URN separately from passage. Keep modern translator and editorial notes distinguishable from original author. Use existing source policy and registry rather than another universal schema.

Required targeted fixtures for future pilot: wrong recension, mistaken work identity, pseudo-author, modern translation substituted for old translation, quotation truncated at qualifier, inserted editorial note, invalid CTS passage, PG column mistaken for PDF page, wrong biblical versification, missing licence, incorrect institutional attribution, translation-as-original. Candidate sources for next editorial review: Irenaeus Against Heresies book/section and language transmission; Augustine's anti-Pelagian works with exact chapter/edition; Athanasius/creed identity; Didache baptism passages and their context. Not adjudicated in this wave.

## 6. Adoption / cost / design

Adopt now: accurate author/work/edition/section attribution in high-risk editorial checks; use open work catalogues for discovery, then inspect actual passage. Low infrastructure cost, bounded editorial effort.
Pilot selectively: offline small passage set with verified TEI projection and rights, exact version, locator and source-text review. Medium maintenance. Never publish raw XML or notes automatically.
Defer/reject: entire patristic corpus, automatic historical consensus scores, all-author search index, automatic machine translation of whole collections, new subscription/credentials, runtime CTS calls, manuscript image embedding without rights, renderer replacement. Large recurring cost with no demonstrated benefit to present PDF.
PDF: no global typography, fonts, margins, pagination, CSS or runtime changes. Internal provenance belongs outside reader-facing layout; concise existing-style bibliography/footnote only when needed. Any intentional new note must pass existing actual-PDF extraction, geometry, pagination and visual review; no claim of new PDF rendering here.

## 7. Verification boundary

No new production code/data, article edit, external service integration, bulk corpus download or new PDF. No independent printed-scan check, no exhaustive Russian translation rights review (Azbyka page returned 403 when opened), no automated end-to-end CTS resolver test. Prior Wave 14 exact-head guard, metadata and gitleaks were successful at fd0067e3055f79a88baf5fda8d79edeb04eb72b7; they do not certify new head. This report is evidence and recommendations, not production release authorization.

## Source register — 35 new URL references

Deduped against previous wave files and existing PR discussion by normalized URL. 0 repeated URLs excluded. Distinct resource/file URLs do not equal independent witnesses.

### Patristic Text Archive (13)

- [Archive](https://pta.bbaw.de/)
- [Project](https://pta.bbaw.de/en/project)
- [Documentation](https://pta.bbaw.de/en/project/documentation)
- [Data and linked metadata](https://pta.bbaw.de/en/project/data)
- [Encoding guidelines](https://pta.bbaw.de/en/project/encoding-guidelines)
- [Contribution licensing](https://pta.bbaw.de/de/project/contributing)
- [Imprint](https://pta.bbaw.de/en/imprint)
- [Data repo, file-specific licenses](https://github.com/PatristicTextArchive/pta_data)
- [Project repositories](https://github.com/PatristicTextArchive)
- [Manuscript data repo](https://github.com/PatristicTextArchive/pta_manuscripts)
- [TIPNR derived data](https://github.com/PatristicTextArchive/tipnr_data)
- [Severian edition public reader](https://pta.bbaw.de/en/reader/pta0001.pta001.pta-grc1)
- [Pinned Severian TEI source](https://github.com/PatristicTextArchive/pta_data/blob/524eb9763b1181bc9f14edf52943bfe2f7a43aed/data/pta0001/pta001/pta0001.pta001.pta-grc1.xml)

### Edition and authority discovery (13)

- [CPG](https://www.corpuschristianorum.org/cpg)
- [CPL](https://www.corpuschristianorum.org/cpl)
- [CCSL](https://www.corpuschristianorum.org/ccsl)
- [Clavis update and open access](https://about.brepolis.net/2025/03/12/clavis-clavium-has-been-updated/)
- [Pinakes catalogue](https://pinakes.irht.cnrs.fr/)
- [CSEL profile](https://csel.at/en/profil/)
- [Sources Chrétiennes resource guide](https://sourceschretiennes.org/ressources/ressources-vademecum-etudiant-patristique)
- [Sources Chrétiennes Online coverage](https://www.brepols.net/series/sc-o)
- [LDLT about](https://ldlt.digitallatin.org/about.html)
- [DLL edition rationale](https://digitallatin.org/research/library-of-digital-latin-texts.html)
- [Yale editions guide](https://guides.library.yale.edu/ancientchristianity/editions)
- [Syriac bibliography](https://syri.ac/)
- [Syriac editions in progress](https://syri.ac/editions)

### Greek text and concrete claim witnesses (9)

- [First1KGreek repository](https://github.com/opengreekandlatin/First1KGreek)
- [Work catalogue](https://opengreekandlatin.github.io/First1KGreek/)
- [Pinned Ignatius TEI edition](https://github.com/OpenGreekAndLatin/First1KGreek/blob/ed91552c52530c8f5a3ddf2dd767e899372a804c/data/tlg1443/tlg001/tlg1443.tlg001.1st1K-grc1.xml)
- [Ignatius Smyrnaeans ANF translation](https://www.newadvent.org/fathers/0109.htm)
- [Nicaea 325 creed and canons](https://www.newadvent.org/fathers/3801.htm)
- [Constantinople 381 text Greek/English](https://www.fourthcentury.com/constantinople-381-creed-greek-and-english/)
- [Schaff comparative creed history](https://www.ccel.org/ccel/schaff/creeds1.iv.iii.html)
- [WCC 381 creed translation and naming](https://oikoumene.org/resources/documents/nicene-constantinopolitan-creed)
- [CCEL copyright policy](https://www.ccel.org/about/copyright.html)
