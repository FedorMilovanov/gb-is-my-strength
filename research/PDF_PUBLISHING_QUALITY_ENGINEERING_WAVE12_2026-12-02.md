# PDF Publishing Quality Engineering — Wave 12
## Original-language annotation integrity: MACULA and independent treebanks

Date: 2026-12-02. Research only; no ingestion, dependency, production or editorial changes.

Mode: LANE (documentation-only)
Lane / owner: existing PR #2409, continued by owner instruction.
Base / rollback: main b3b054c3126a1f15f3a4107764127584c44932c0; previous lane head aa33300278cb145b27f49e73f0f0f21467674a0b.
Allowed surfaces: this new research document and research/00-README.md.
Adjacent work: search of open research PRs found #2409 as the relevant lane; no parallel research branch created. Exact-file Shared Files Guard remains authoritative.
Sources: upstream repositories, licenses, release histories, issue/PR records and ACL/UD research.
Checks: source retrieval, URL deduplication against eight previous wave documents and PR discussion, markdown index readback, exact-head CI before merge. No production claim.

## Executive decisions

1. **P0 — preserve the exact source edition and token identity.** Greek N1904 and SBLGNT are different editions. A verse key, Strong number or normalized spelling is not a token identity. Use corpus/version/edition + upstream identifier; record one-to-many, many-to-one and unmapped cases. Never assume alignment to the project's Russian Synodal corpus.
2. **P0 — distinguish data from interpretation.** Morphology, dependency/constituency trees, semantic frames, participant resolution and glosses are annotations. A syntactic parse is an analysis, not a proof of doctrinal meaning. Display an editorial review decision separately from imported evidence.
3. **P0 — rights per layer.** MACULA's own Greek/Hebrew datasets are CC BY 4.0, with required attribution; the licenses separately identify upstream N1904/SBLGNT, Westminster syntax, OSHB, Cherith, Berean and UBS resources. MARBLE/SDBH are described as used with permission; do not infer general downstream redistribution rights from the aggregate license. Keep field-level source, license/permission, attribution and change notices; fail closed if unclear. No data copied into this repository.
4. **P0 — source fidelity and normalization.** Hebrew #138 decided for NFC and was closed in ff19748 on 2026-04-24. The listed Hebrew release 26.04.13 precedes this fix: do not claim that tagged release contains it. Preserve raw upstream bytes, compare normalized derivatives separately, do not overwrite canonical text. Greek #109 reports oxia/tonos discrepancies; normalization equivalence is not textual-edition equivalence.
5. **P1 — multiple representations are not guaranteed lossless.** Greek TEI/nodes/lowfat/TSV and Hebrew nodes/lowfat/TSV serve different purposes. TSV is flattened, not a faithful tree replacement. Hebrew lowfat previously omitted words (#117/#119). Compare token ID multiset and order, reconstruct text including punctuation/spacing, and audit segmentation rather than merely parsing XML.
6. **P1 — do not count dependent corpora as independent witnesses.** UD Ancient Hebrew PTNK combines ETCBC and MACULA-derived evidence and manual review; ETCBC annotations are NC. Greek PROIEL includes NT and Herodotus and has NC-SA terms. The 2024 projected LXX treebank initially covered about 7% of the corpus, not all LXX. The 2025 Hebrew expansion reports 145K words; this is a publication-specific count, not a present release measurement. No production rights clearance or exhaustive annotation accuracy inferred.
7. **P1 — alignment is a distinct layer.** Clear Alignments distinguishes automatic from manually corrected data. Biblealignlib's distribution strips protected source/target text. Biblelib downloads some mapping data on first use: a POC must cache reviewed artifacts by immutable version/checksum, not silently fetch main. No verified RUSSYN word alignment or complete Hebrew-Greek link set has been established.
8. **Version boundary.** Public release histories inspected show Greek 24.06.17 and Hebrew 26.04.13; Greek issue tracker has later 2026 findings. Treat issue entries as reported evidence and merged fixes as historical evidence, not proof of a defect in the current production site.

## Regression fixture plan (proposed, not executed)

| Fixture | Source case | Required result |
|---|---|---|
| G01 | Greek #116, John 7:53–8:11 | Compare punctuation and verse/word sequence with exact published edition; preserve editorial variant |
| G02 | Greek #109, acute accent encoding | Compare raw and NFC forms; no silent source rewrite |
| G03 | Greek #99, Luke 1:54, 19:15; Acts 27:23 | Every non-null frame reference resolves in declared scope; unresolved refs reported |
| G04 | Greek #98 | Detect absent after attribute; distinguish omitted field from intentional empty string |
| G05 | Greek #92, Acts 26:12 | Manual adjudication of tag versus underlying morphology |
| G06 | Greek PR #90, Acts 2:18 | Non-bijective word mapping explicitly represented; no positional join |
| G07 | Greek #110 | Apparatus anchors must resolve; absence of apparatus must not imply absence of variants |
| H01 | Hebrew #138 | Raw bytes preserved; NFC search view deterministic; normalization version tracked |
| H02 | Hebrew PRs #117/#119 | Compare all word IDs across nodes and lowfat; no unexplained omission |
| H03 | Hebrew PR #120 | Render vav/marks on actual browser/PDF/fonts; inspect pixels and extracted logical text |
| H04 | Hebrew PR #115 and #85 | Distinguish implied articles from written text; no inherited false lexical identity |
| H05 | Hebrew #121 | Compound name missing gloss -> explicit missing status, not invented gloss |
| H06 | Hebrew #108 | Reconstruct Genesis 1:12 spacing without changing source |
| H07 | Hebrew #105/#103 | Preserve compound/morpheme segmentation and reversible ID mapping |
| H08 | Hebrew #75 | Mapping endpoints must exist; conflicts and missing IDs separately reported |
| H09 | Hebrew PRs #129/#135 | Versioned lemma/gloss changes produce reviewed field-level diff |
| A01 | Greek/Hebrew/UD/Russian verse mapping | Validate exact scheme and canon before cross-edition mapping; no RUSSYN inferred alignment |
| A02 | Automatic vs corrected alignments | Require explicit review status; evaluate precision/recall on a rights-cleared manually adjudicated sample |

## Minimal acceptance contract for a future POC

- Immutable corpus manifest: edition, source commit/tag, artifact SHA-256, license per field, version of tokenizer and normalization.
- No unexplained loss, duplication or reordering of canonical tokens. IDs unique within declared namespace. Every reference either resolved or explicitly quarantined; missing optional fields counted by book and field.
- Separate orthographic words, morphemes, inferred tokens and punctuation. Preserve original and normalized layers and reconstruct the former without destructive conversion.
- No unreviewed claims of semantic correctness, no confidence fabricated from tag presence. Distinguish null, not applicable, missing, conflicting, auto-proposed and reviewed.
- No production rollout absent a demonstrated product need, rights-cleared sample, human review and exact-head test evidence. Full corpus and upstream test suites were not downloaded/run in this wave.

## Source register — 46 new unique URLs

All retained URLs were retrieved as public source pages during this wave. URL deduplication ignores terminal slashes and case; earlier waves and PR discussion were compared. URL uniqueness is not independence of underlying datasets.

### MACULA editions and rights (9)

- [Greek repository; edition-specific tree and pipeline discovery](https://github.com/Clear-Bible/macula-greek)
- [Greek data lineage, TEI/nodes/lowfat/TSV](https://github.com/Clear-Bible/macula-greek/blob/main/README.md)
- [CC BY layers versus separately licensed source text and MARBLE](https://github.com/Clear-Bible/macula-greek/blob/main/LICENSE.md)
- [Greek tagged release history; do not confuse main with released data](https://github.com/Clear-Bible/macula-greek/releases)
- [Hebrew repository; WLC edition and build pipeline](https://github.com/Clear-Bible/macula-hebrew)
- [Hebrew corpus provenance and orthographic/morphological data](https://github.com/Clear-Bible/macula-hebrew/blob/main/README.md)
- [Field-level rights including UBS material used with permission](https://github.com/Clear-Bible/macula-hebrew/blob/main/LICENSE.md)
- [Hebrew version changes and known repairs](https://github.com/Clear-Bible/macula-hebrew/releases)
- [Upstream pytest parameterization and XPath testing approach](https://github.com/Clear-Bible/macula-hebrew/blob/main/UNIT-TEST.md)

### Greek regression evidence (7)

- [Reported John 7:53–8:11 punctuation divergence from published SBLGNT](https://github.com/Clear-Bible/macula-greek/issues/116)
- [Open apparatus-to-word-ID TEI proposal](https://github.com/Clear-Bible/macula-greek/issues/110)
- [Oxia versus tonos encoding discrepancy](https://github.com/Clear-Bible/macula-greek/issues/109)
- [Reported dangling semantic-frame targets in Luke and Acts](https://github.com/Clear-Bible/macula-greek/issues/99)
- [Missing after-field; reconstruct spacing explicitly](https://github.com/Clear-Bible/macula-greek/issues/98)
- [Reported erroneous tag in Acts 26:12](https://github.com/Clear-Bible/macula-greek/issues/92)
- [Historical Acts 2:18 N1904/SBLGNT mapping repair](https://github.com/Clear-Bible/macula-greek/pull/90)

### Hebrew regression evidence (13)

- [NFC decision and closure in ff19748; compare pinned artifact versus upstream main](https://github.com/Clear-Bible/macula-hebrew/issues/138)
- [Historical omitted lowfat words](https://github.com/Clear-Bible/macula-hebrew/pull/117)
- [Follow-up lowfat word restoration](https://github.com/Clear-Bible/macula-hebrew/pull/119)
- [Historical Chrome vav/diacritic rendering defect](https://github.com/Clear-Bible/macula-hebrew/pull/120)
- [Historical missing Strong IDs for implicit articles](https://github.com/Clear-Bible/macula-hebrew/pull/115)
- [Compound nodes missing glosses and blank role](https://github.com/Clear-Bible/macula-hebrew/issues/121)
- [Reported Genesis 1:12 after-field issue](https://github.com/Clear-Bible/macula-hebrew/issues/108)
- [Reported Psalm 102:4 compound/morpheme representation](https://github.com/Clear-Bible/macula-hebrew/issues/105)
- [Reported Genesis 50:10 segmentation issue](https://github.com/Clear-Bible/macula-hebrew/issues/103)
- [Reported implicit article inheriting sibling attributes](https://github.com/Clear-Bible/macula-hebrew/issues/85)
- [Reported morpheme mapping issues](https://github.com/Clear-Bible/macula-hebrew/issues/75)
- [SIL gloss correction release input](https://github.com/Clear-Bible/macula-hebrew/pull/135)
- [Systematic lemma corrections](https://github.com/Clear-Bible/macula-hebrew/pull/129)

### Alignment tooling and independent comparison (17)

- [Automatic and human-corrected alignments; CC BY data, MIT code; working proposal for Burrito flavor](https://github.com/Clear-Bible/Alignments)
- [Alignment utilities; local corpus discovery](https://github.com/Clear-Bible/biblealignlib)
- [Source/target protected text removed in distributed files](https://github.com/Clear-Bible/biblealignlib/blob/main/LICENSE.md)
- [Bible unit and reference utilities](https://github.com/Clear-Bible/Biblelib)
- [Separate code/data terms; word tables fetched on first use](https://github.com/Clear-Bible/Biblelib/blob/main/LICENSE.md)
- [Library scope and documentation entry](https://github.com/Clear-Bible/Biblelib/blob/main/README.md)
- [Peer-reviewed initial Ancient Hebrew UD corpus; manual verification of parser output](https://aclanthology.org/2022.lrec-1.252/)
- [Expanded Hebrew treebank; 5,500 sentences/145K words reported](https://aclanthology.org/2025.tlt-1.3/)
- [Partial Septuagint treebank via cross-lingual projection](https://aclanthology.org/2024.lrec-main.1145/)
- [Hebrew PTNK lineage; ETCBC noncommercial annotations](https://universaldependencies.org/treebanks/hbo_ptnk/index.html)
- [Manual verification and data provenance](https://github.com/UniversalDependencies/UD_Ancient_Hebrew-PTNK/blob/master/README.md)
- [Ancient Hebrew segmentation, features and MACULA IDs](https://universaldependencies.org/hbo/)
- [Alternative NT treebank, CC BY-NC-SA 3.0](https://universaldependencies.org/treebanks/grc_proiel/)
- [Parallel sentence IDs; distinguish from token alignments](https://universaldependencies.org/contributing/parallel.html)
- [Validation infrastructure and scope](https://universaldependencies.org/contributing/validation.html)
- [Layered structural validation; not semantic truth](https://universaldependencies.org/contributing/validation-rules.html)
- [Corpus release and license/format requirements](https://universaldependencies.org/release_checklist.html)

## Verification limitations

This is source-level research, not a full-corpus benchmark. Several upstream directory page fetches failed and were excluded. Open issues require independent reproduction against a pinned version; historical fixes are not current production bug reports. Exact-head CI is assessed separately after the documentation checkpoint.
