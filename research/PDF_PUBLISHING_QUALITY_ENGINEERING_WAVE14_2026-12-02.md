# PDF Publishing Quality Engineering — Wave 14: rights-first biblical lexicography

Date: 2026-12-02. Mode FAST; same research lane PR #2409. Main reference/rollback: `c2170148a506bf8ddfc0e01fcddede7ca6e59c3c`. Previous research head: `83696219437da7a598dd7aee55b68209591948b7`. Scope: this report, index and PR discussion only. No competing production ownership. Source of truth: pinned upstream documentation and file inventory plus current glossary contract and data. Required acceptance: readback, register deduplication, documentation-only changed-file scope, exact-head applicable CI before merge. No full production build requested.

## 1. Decision

Prefer a small editorial lookup pilot using the officially open UBS dictionaries; do not build a public interlinear, a second glossary engine, a live dictionary API or a large mandatory data download. Existing glossary is reader-facing explanatory prose, not a Hebrew/Greek morphological dictionary. Keep them distinct.

## 2. Concrete upstream findings

### UBS — strongest candidate

Official Greek and Hebrew resource pages and the upstream repository license specify CC BY-SA 4.0, with credit required. The Greek dictionary derives from SDGNT and the Louw/Nida semantic-domain tradition; the Hebrew dictionary derives from SDBH. The license concerns the released UBS artifacts, not every third-party dataset containing those labels, nor every proprietary edition of a commercial lexicon. Russian is not among the languages listed on the two official resource pages. Translation of licensed definitions requires attention to attribution, change indication and ShareAlike. Keep any adapted lexical dataset separately identifiable; do not assume rights to unrelated material.

Inspected upstream commit a15a96cfaa4ca18a6c0339016645ba1e534db3c8. Git tree confirms these exact objects (byte sizes are tree metadata, not downloaded-byte verification):

| Artifact | Bytes | Use |
|---|---:|---|
| UBSGreekNTDic-v1.1-en.JSON | 15,546,890 | Greek lexical entries |
| UBSGreekNTDicLexicalDomains-v1.1-en.JSON | 241,773 | Greek lexical domains |
| UBSHebrewDic-v0.9.4-en.JSON | 25,244,742 | Hebrew lexical entries |
| UBSHebrewDicContextualDomains-v0.9.4-en.JSON | 59,010 | Hebrew contextual domains |
| UBSHebrewDicLexicalDomains-v0.9.4-en.JSON | 114,597 | Hebrew lexical domains |

Total 41,207,922 bytes uncompressed according to Git tree (about 41.2 MB decimal). Do not ship these five files to every Reader client. Existence verified; content of full datasets, checksums, parser, entry counts, reference accuracy and coverage not independently tested in this wave.

**Documentation drift:** official Hebrew page and individual README say roughly 90% coverage; dictionaries/README version history says 99% at 0.9.2 and 0.9.3. Root README at inspected commit dates the Hebrew adaptation to 2026 while nested docs retain 2023. Greek v1.1 English files exist, although the dictionary overview only records v1.0 first release. These observations cannot establish actual coverage or a complete release contract. Pin exact file/version; do not market as exhaustive. Measure coverage against the selected edition and tokenization before production.

**Encoded references:** Hebrew README documents BBBCCCVVVSSWWW (book/chapter/verse/segment/word), even-numbered word positions, separate counting of joined Hebrew word components (example Gen 1:1), note references, cross-entry links and text-version annotations. A UBS word index is therefore not automatically an OSHB token index or a Russian Synodal word number. Preserve Qere/Ketiv, token segmentation, edition and versification; never join by verse plus surface spelling alone. The markers must be parsed as data, not inserted as HTML. Missing links, unsupported reference schemes and unrecognized markers require review rather than silent loss.

### Other candidates

| Resource | Value | Rights / limitations | Disposition |
|---|---|---|---|
| STEPBible TBESG/TBESH | Extended Strong identifiers and brief glosses; TBESG uses corrected Abbott-Smith where available, TBESH abridged BDB | Repository advertises CC BY 4.0; a related morphology data file also asks users not to redistribute. Check exact lexicon headers and clarify intended distribution before importing; do not confuse software license with data license. | Selective lookup; distribution pending |
| STEPBible TFLSJ | Classical Greek lexical comparison with biblical subset | Same per-file check; larger dataset; not a NT sense oracle | Editorial only |
| Open Scriptures HebrewLexicon | BDB outline, HebrewStrong and lexical index linking BDB/Strong/TWOT identifiers | Project README states data CC BY 4.0, original historical dictionary texts public domain; abridged BDB not equivalent to full modern lexicon | Useful independent comparison |
| Dodson | Short Greek glosses for lookup | Repository explicitly states public domain; CC0 metadata | Lightweight candidate, not full semantics |
| jtauber Greek lemma mappings | Crosswalk of MorphGNT lemmas, dictionary headwords, Strong/GK and variant spellings | Mapping documentation explicitly not definitions; unresolved disagreements and rights of exact artifacts need review | Diagnostic only |
| Morphological Lexicon | Inflection, derivation and principal-part research | Separate from textual edition and lexical semantics; exact dataset licensing not certified here | Diagnostic only |
| Perseus LSJ / Logeion | Classical evidence, diachronic comparison | Perseus repository CC BY-SA; distinct Chicago/Unicode derivatives require separate license check; Celano Unicode derivative CC BY-NC-SA | Link/consult, no indiscriminate import |
| Context-Fabric BDB | Rich linked Hebrew entries | Release specifies CC BY-NC 4.0 for derived BHSA links; historical public-domain text does not clear merged dataset | No import without rights review |
| BDAG/HALOT/DCH | Specialist lexicographic references | No bulk reuse permission established | Manual consultation under applicable access/quotation terms |

Pinned upstream inventory: STEPBible 5de0a47f35f0fc13dfe1430d104e5db8a4285f9c; Open Scriptures HebrewLexicon 21c9add13bc727d3a951361778e97e3ff7afd1ce; jtauber mappings 255d130d2f4d16937cf02fc7336a23206e9f93ea; Dodson 74f70358d4acfaf2f980bf2feb58ab7115cbbcbc. Exact STEPBible and crosswalk file bodies were not parsed; inventory is not data validation.

## 3. Product audit at exact main

Parsed data/glossary.json: 137 canonical keys; 15 entries contain at least one Greek/Hebrew-script code point in their serialized values. This is a script-based candidate filter, not a linguistic census. Observed fields: displayTitle, definition, detail, aliases, category, categorySlug, autoHydrate. No dedicated per-entry sourceId/edition/locator field observed in this snapshot. This does not prove that source references are absent elsewhere in articles or in free-text detail.

docs/glossary-contract.md already defines a route-independent editorial glossary, canonical data, policy, runtime and tests. The 12,000-byte runtime ceiling, Russian alias normalization, prose-only placement, forbidden selectors, 1,200-word + 20-block gap and maximum three appearances default are deliberate contracts. Preserve them; lexical research is not justification to inject thousands of automatic tooltips or weaken source boundaries.

Pilot candidate: entry «птохой то пневмати» has Greek phrase πτωχοὶ τῷ πνεύματι (Matt 5:3), lexical explanation of πτωχός and a theological interpretation of poverty of spirit. The entry is a valuable example for distinguishing word meaning from contextual and doctrinal inference; no false lexical claim is established by this structural audit. Keep lexical definition, morphology and series interpretation distinguishable. Use Logeion as classical comparison, UBS for NT sense candidates, original edition and immediate context for the occurrence. No source-to-token adjudication completed.

Other candidates include «герменевтика», «экзегеза», «христотелический», «сотериология», «докетизм», «эсхатология» and «педобаптисты». Many are later technical terms rather than lexical items from the biblical corpus; never treat Greek etymology as a complete definition of a later theological term.

## 4. Proposed editorial evidence note, not a new schema

For high-risk lexical claims only: source text edition and verse; occurrence surface form; normalized lookup key and exact original text; lemma and morphology; lexicon edition and sense/entry ID; context and alternative interpretations; claim relation and source locator; reviewer/date; rights state. Separate original text, lexical gloss, contextual translation, editorial interpretation and doctrinal conclusion. Reuse Wave 16 evidence chain; no competing registry/taxonomy. No automatic promotion of machine-generated gloss into theological proof.

Carson's Exegetical Fallacies (Baker Academic 1996, ISBN 9780801020865, bibliographic record at TEDS) is a useful methodological reference, not a licensed dataset. Guard against root fallacy, illegitimate totality transfer, semantic anachronism, synonym absolutization and counting fallacies. Frequency belongs to the exact selected edition and query, not to the dictionary as a whole.

## 5. Bounded POC acceptance (not executed)

If production owner approves a lexical pilot, use 12 editorial cases rather than corpus-wide import: Matt 5:3 πτωχός; John 21:15–17 ἀγαπάω/φιλέω; John 1:1 λόγος; Eph 2:8 χάρις; Rom 3:21–26 δικαιοσύνη; 2 Tim 3:16 θεόπνευστος; Gen 1:1 joined Hebrew components; Gen 1:2 רוּחַ; Gen 1:26 אָדָם; Exod 34:6 חֶסֶד; a Qere/Ketiv fixture selected from pinned source; a lemma/homograph collision selected from a documented crosswalk discrepancy. These are proposed test cases, not adjudicated findings.

Acceptance: exact edition/locator, valid token boundaries, no silent missing sense, no invented Russian translation, rights/attribution, separate lexical and theological layers, correct handling of ambiguous mappings, raw/NFC Unicode fidelity, logical RTL order, no hidden markers leaking into reader prose. Record reviewer decision and reproducible evidence. No network request per reader interaction. No whole-dictionary downloads in production bundles.

## 6. PDF and maintenance boundary

Editorial lookup can happen entirely off-site/build-time; it has zero necessary impact on typography or pagination. If later adding short original-language excerpts, retain current fonts and CSS; require exact text and combining marks, Hebrew RTL, Greek accent/diacritic placement, line breaks, no tofu, visual inspection and existing text/page/geometry regression checks on the final PDF. Any new bibliography may legitimately change pagination, so compare intentional changes rather than promise identical page count. No new renderer, font refresh, library service or production CI gate introduced here.

Adopt now: consult rights-cleared lexica and improve high-risk evidence notes. Pilot next: offline editorial lookup for bounded cases only after data parsing and license review. Defer: public searchable lexicon, Russian full dictionary translation, word-level interlinear, universal auto-tooltip and automatic sense selection. No production modification, no dictionary ingestion, no claims of corpus-wide accuracy.

## Source register — 43 new URL references

Deduplicated by normalized URL against all previous Wave files in PR #2409 and existing PR comments. Pinned file URLs count as distinct artifacts, not independent scholarly witnesses. Full data files are inventory-verified; they were not downloaded/parsed. 0 repeated URLs excluded.

### UBS official resource descriptions, repository and pinned objects (15)

- [Greek dictionary](https://translation.bible/tools-resources/ubs-dictionary-of-the-greek-new-testament/)
- [Hebrew dictionary](https://translation.bible/tools-resources/ubs-dictionary-of-biblical-hebrew/)
- [UBS open repository](https://github.com/ubsicap/ubs-open-license)
- [README.md](https://github.com/ubsicap/ubs-open-license/blob/a15a96cfaa4ca18a6c0339016645ba1e534db3c8/README.md)
- [LICENSE.md](https://github.com/ubsicap/ubs-open-license/blob/a15a96cfaa4ca18a6c0339016645ba1e534db3c8/LICENSE.md)
- [dictionaries/README.md](https://github.com/ubsicap/ubs-open-license/blob/a15a96cfaa4ca18a6c0339016645ba1e534db3c8/dictionaries/README.md)
- [dictionaries/greek/README.md](https://github.com/ubsicap/ubs-open-license/blob/a15a96cfaa4ca18a6c0339016645ba1e534db3c8/dictionaries/greek/README.md)
- [dictionaries/greek/LICENSE.md](https://github.com/ubsicap/ubs-open-license/blob/a15a96cfaa4ca18a6c0339016645ba1e534db3c8/dictionaries/greek/LICENSE.md)
- [dictionaries/hebrew/README.md](https://github.com/ubsicap/ubs-open-license/blob/a15a96cfaa4ca18a6c0339016645ba1e534db3c8/dictionaries/hebrew/README.md)
- [dictionaries/hebrew/LICENSE.md](https://github.com/ubsicap/ubs-open-license/blob/a15a96cfaa4ca18a6c0339016645ba1e534db3c8/dictionaries/hebrew/LICENSE.md)
- [dictionaries/greek/JSON/UBSGreekNTDic-v1.1-en.JSON](https://github.com/ubsicap/ubs-open-license/blob/a15a96cfaa4ca18a6c0339016645ba1e534db3c8/dictionaries/greek/JSON/UBSGreekNTDic-v1.1-en.JSON)
- [dictionaries/greek/JSON/UBSGreekNTDicLexicalDomains-v1.1-en.JSON](https://github.com/ubsicap/ubs-open-license/blob/a15a96cfaa4ca18a6c0339016645ba1e534db3c8/dictionaries/greek/JSON/UBSGreekNTDicLexicalDomains-v1.1-en.JSON)
- [dictionaries/hebrew/JSON/UBSHebrewDic-v0.9.4-en.JSON](https://github.com/ubsicap/ubs-open-license/blob/a15a96cfaa4ca18a6c0339016645ba1e534db3c8/dictionaries/hebrew/JSON/UBSHebrewDic-v0.9.4-en.JSON)
- [dictionaries/hebrew/JSON/UBSHebrewDicContextualDomains-v0.9.4-en.JSON](https://github.com/ubsicap/ubs-open-license/blob/a15a96cfaa4ca18a6c0339016645ba1e534db3c8/dictionaries/hebrew/JSON/UBSHebrewDicContextualDomains-v0.9.4-en.JSON)
- [dictionaries/hebrew/JSON/UBSHebrewDicLexicalDomains-v0.9.4-en.JSON](https://github.com/ubsicap/ubs-open-license/blob/a15a96cfaa4ca18a6c0339016645ba1e534db3c8/dictionaries/hebrew/JSON/UBSHebrewDicLexicalDomains-v0.9.4-en.JSON)

### STEPBible lexical resources (4)

- [Repository](https://github.com/STEPBible/STEPBible-Data)
- [Data documentation](https://github.com/STEPBible/STEPBible-Data/blob/master/README.md)
- [Releases](https://github.com/STEPBible/STEPBible-Data/releases)
- [Example of redistribution request in a related morphology data file](https://github.com/STEPBible/STEPBible-Data/blob/master/Morphology%20codes/TEHMC%20-%20Translators%20Expansion%20of%20Hebrew%20Morphology%20Codes%20-%20STEPBible.org%20CC%20BY.txt)

### Hebrew lexicon identity and licensing (7)

- [Open Scriptures HebrewLexicon](https://github.com/openscriptures/HebrewLexicon)
- [readme.md](https://github.com/openscriptures/HebrewLexicon/blob/21c9add13bc727d3a951361778e97e3ff7afd1ce/readme.md)
- [BrownDriverBriggs.xml](https://github.com/openscriptures/HebrewLexicon/blob/21c9add13bc727d3a951361778e97e3ff7afd1ce/BrownDriverBriggs.xml)
- [HebrewStrong.xml](https://github.com/openscriptures/HebrewLexicon/blob/21c9add13bc727d3a951361778e97e3ff7afd1ce/HebrewStrong.xml)
- [LexicalIndex.xml](https://github.com/openscriptures/HebrewLexicon/blob/21c9add13bc727d3a951361778e97e3ff7afd1ce/LexicalIndex.xml)
- [HomeFiles/readme.md](https://github.com/openscriptures/HebrewLexicon/blob/21c9add13bc727d3a951361778e97e3ff7afd1ce/HomeFiles/readme.md)
- [Context Fabric derivative BDB: different license boundary](https://github.com/Context-Fabric/bdb/releases)

### Greek glosses and crosswalks (11)

- [Dodson public-domain lexicon](https://github.com/biblicalhumanities/Dodson-Greek-Lexicon)
- [LICENSE](https://github.com/biblicalhumanities/Dodson-Greek-Lexicon/blob/74f70358d4acfaf2f980bf2feb58ab7115cbbcbc/LICENSE)
- [README.md](https://github.com/biblicalhumanities/Dodson-Greek-Lexicon/blob/74f70358d4acfaf2f980bf2feb58ab7115cbbcbc/README.md)
- [README-ulrikp.txt](https://github.com/biblicalhumanities/Dodson-Greek-Lexicon/blob/74f70358d4acfaf2f980bf2feb58ab7115cbbcbc/README-ulrikp.txt)
- [Lemma mapping repository](https://github.com/jtauber/greek-lemma-mappings)
- [NOTES.md](https://github.com/jtauber/greek-lemma-mappings/blob/255d130d2f4d16937cf02fc7336a23206e9f93ea/NOTES.md)
- [lexemes.yaml](https://github.com/jtauber/greek-lemma-mappings/blob/255d130d2f4d16937cf02fc7336a23206e9f93ea/lexemes.yaml)
- [alt_mapping.yaml](https://github.com/jtauber/greek-lemma-mappings/blob/255d130d2f4d16937cf02fc7336a23206e9f93ea/alt_mapping.yaml)
- [gk_mapping.yaml](https://github.com/jtauber/greek-lemma-mappings/blob/255d130d2f4d16937cf02fc7336a23206e9f93ea/gk_mapping.yaml)
- [strongs_mapping.yaml](https://github.com/jtauber/greek-lemma-mappings/blob/255d130d2f4d16937cf02fc7336a23206e9f93ea/strongs_mapping.yaml)
- [Morphological lexicon](https://github.com/morphgnt/morphological-lexicon)

### Classical Greek and lexical methodology (6)

- [Perseus lexica](https://github.com/PerseusDL/lexica)
- [Perseus reuse and limitations wiki](https://github.com/PerseusDL/lexica/wiki)
- [Chicago LSJ revision](https://github.com/helmadik/LSJLogeion/blob/master/README.md)
- [Unicode LSJ derivative](https://github.com/gcelano/LSJ_GreekUnicode)
- [Carson bibliographic record](https://www.tiu.edu/divinity/books/exegetical-fallacies/)
- [Logeion πτωχός lookup](https://logeion.uchicago.edu/%CF%80%CF%84%CF%89%CF%87%CE%BF%CC%80%CF%82)

