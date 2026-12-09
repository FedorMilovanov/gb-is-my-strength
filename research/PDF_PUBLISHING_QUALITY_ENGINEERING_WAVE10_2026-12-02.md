# Scripture Reference Parsing & Translation QA — Research Wave 10

**Date:** 2026-12-02  
**Scope:** localized Bible-reference parsing, parser interoperability, canon/versification boundaries, human-in-the-loop translation QA, alignment evidence, and cross-format source integrity  
**Repository:** `FedorMilovanov/gb-is-my-strength`  
**Status:** research only; no production implementation authorized

## 1. Executive result

Wave 10 adds **91 new, unique reference URLs**. The URLs were normalized and checked against Waves 4–9 and the research comments on PR #2408 and PR #2409. Exact URL overlap: **0**.

| Research lane | New references | Engineering value |
|---|---:|---|
| BCV parser engine and implementation tests | 19 | Independent parser behavior, grammar, reference existence, translation identifiers and known false positives |
| Real-world parser corpora | 4 | Large empirical input sets for fuzzing and regression, with explicit sampling limitations |
| Localized book names and versification data | 16 | Russian aliases, preferred display labels, language normalization and scheme-specific maxima |
| AI-assisted and human translation QA | 12 | Quality-anomaly triage, parallel-text limits, review questions and human acceptance |
| translationCore 4 workflow and implementation evidence | 26 | Key-term checks, translation notes, alignment, reviewer decisions, export behavior and test invariants |
| eBible RUSSYN cross-format artifacts | 9 | Same-edition USFM/USFX/plain text/VPL/XeTeX/EPUB/SWORD representations for independent comparison |
| BibleQL parser/API comparator | 5 | Localized-name behavior, canonical identifiers, range limitations and parse-vs-empty-result semantics |
| **Total** | **91** | |

The wave intentionally excludes generic AI translation roundups, unofficial Bible-text mirrors, SEO lists and unlicensed bulk text collections. The selected sources are standards-adjacent documentation, maintained project repositories, official help material, tests and exact distribution artifacts.

## 2. Executive findings

### 2.1 A mature reference parser is useful as a differential oracle — not as the source of truth

OpenBible.info's Bible Passage Reference Parser is a TypeScript implementation for recognizing and converting Bible references to a machine-readable OSIS representation. Its current package manifest identifies version 4.0.0. It includes:
- grammar and book-name matching;
- chapter/verse/range/sequence interpretation;
- alternate versification systems;
- translation identifiers;
- canon/apocrypha options;
- localized language modules;
- offsets for matched source text;
- a large set of automated and real-world tests.

The README is unusually candid about the design trade-off: the parser is intentionally forgiving of typos and ambiguous input, and can be too aggressive when handed arbitrary prose. Its documented example `she is 2 cool` can produce a false-positive Isaiah reference. The parser also has context-sensitive ambiguities such as `Matt 1, 3`, which different readers may interpret differently.

**Decision:** this is a strong independent parser for differential tests and discovery of input variants. It is not a safe replacement for the site's exact source-aware resolver, because a forgiving search parser and a strict publication resolver have different contracts.

### 2.2 Parser success, reference existence and source-text availability are separate states

The parser exposes a configurable passage-existence strategy. Depending on the selected policy, it may preserve, trim or reinterpret references that exceed known chapter/verse maxima. This is useful for search boxes and social-media text extraction, where users often make small mistakes.

A publication resolver must be stricter:
1. the string must parse unambiguously;
2. the book identifier must belong to the selected canon/profile;
3. the chapter must exist in the exact source edition;
4. every requested start/end verse must exist;
5. the source text must actually be present;
6. rights/publication state must permit the requested use.

A parser returning an OSIS string is not proof that the reference exists in the exact RUSSYN or Kassian corpus. A valid reference with no text must remain unavailable, not be filled by a guessed range or another translation.

### 2.3 The 4.7-million-string corpus is useful, but its coverage is narrower than its size suggests

The BCV Parser README describes four frequency-ranked datasets derived from Twitter and Facebook mentions of Bible references:
- 465,000 unique strings with 10+ mentions;
- 818,000 unique strings with 3–9 mentions;
- 743,000 unique strings with 2 mentions;
- 2.7 million unique strings with one mention.

The README also documents important limitations:
- the corpus is self-selecting and contains strings the parser already recognizes;
- misspellings are underrepresented;
- deuterocanonical references are very limited;
- surrounding context is absent;
- sequences separated by translation identifiers are split into separate records;
- the data is English-only.

This makes the corpus a useful *supplemental* fuzz/regression source for English reference parsing. It is not representative Russian usage data, does not prove parser recall on unseen inputs, and cannot validate the site's Russian aliases or canon.

**Boundary:** do not commit the raw social-media corpus into this repository or redistribute it without a separate rights/privacy/terms review. Use small derived fixtures only when permitted, preserving source and license provenance.

### 2.4 The localized-language repository is a dataset, not a canonical canon definition

The related Language repository supplies YAML data for more than 2,000 language codes. It separates:
- parsing variables and language-specific options;
- book-name aliases;
- preferred display labels;
- generated language modules;
- generated per-language tests;
- translation-specific versification datasets.

Its README says the repository's code is mostly AI-generated, while the source data is not. It also documents that book-name data was expanded with additional YouVersion data in January 2026.

The Russian files are valuable:
- `data/rus.yaml` describes Russian book-name patterns, ordinals and connectors;
- `book_names/all/rus.yaml` contains a much broader alias list;
- `book_names/preferred/rus.yaml` separates long and short UI labels;
- `test/rus.spec.js` generates assertions from the alias data.

However, the generated Russian tests explicitly enable `testaments: "ona"` — Old Testament, New Testament and Apocrypha. The alias file includes books such as Bel, Sir, Wis, EpJer and PrMan, as well as alternative Russian names and transliterations. That is not equivalent to this repository's 66-book Protestant registry.

**Decision:** use the Russian data as a comparison set to discover missing or ambiguous user spellings. Do not copy its complete alias list, canon settings or display names into production without a book-by-book review against the site's explicit canon and translation registry.

### 2.5 Versification data embedded in a parser is not automatically suitable for a Russian Synodal source

The language repository includes ESV-style default, KJV, NABRE, NRSV, NRSVue, NLT, CEB, CSB and Vulgate-oriented datasets. These are useful examples of how a parser associates translation identifiers with chapter/verse maxima.

They are not substitutes for the exact eBible RUSSYN corpus or the Wave 9.1 compatibility finding. In particular:
- a parser's default scheme is not a neutral universal numbering system;
- a translation label must be explicitly associated with a verified scheme;
- the presence of a scheme in a third-party library does not establish that it matches a particular edition;
- canon and versification remain separate dimensions.

**Decision:** keep the Wave 9.1 ruling intact: do not replace the exact RUSSYN corpus behavior with `rsc`, `rso`, or a generic ESV/KJV/NABRE scheme.

### 2.6 BibleQL demonstrates useful API contracts — and several reasons not to use it as our runtime

BibleQL documents several behaviors worth testing against:
- it canonicalizes output references and does not promise to echo the original input unchanged;
- it accepts some English abbreviations and returns canonicalized names;
- it supports translation-specific localized book names;
- its localized parser does not support cross-chapter references;
- an unparseable reference returns an error, while a syntactically valid but out-of-range verse can return an empty verse list and empty text;
- the API requires a key and the Bible text licenses remain separate from the API's MIT-licensed code.

This is useful comparative evidence for reference parsing and API design. It is not a source of authority for our Russian book aliases, canon, text, or cross-chapter resolver. Its API key, remote-service dependency and translation-specific limitations make it unsuitable as a production runtime dependency for this task.

### 2.7 AQuA is an anomaly-finding copilot, not an automatic correctness certificate

SIL's AQuA (Augmented Quality Assessment) applies several quality-assessment algorithms to Bible translations and presents visualizations such as:
- heatmaps comparing parallel translations;
- scatterplots;
- missing-word tables;
- word-translation comparisons;
- verse-level anomalies;
- n-gram tables.

SIL describes the tool as enhancing and complementing translation teams' QA. Human teams inspect the visualizations and decide what needs correction. This is the right boundary for automated quality analysis: it helps prioritize review; it does not decide the meaning or approve the text.

### 2.8 Scripture Forge explicitly separates AI draft usefulness from final translation quality

The official Scripture Forge documentation states that generated drafts contain errors and must be corrected by the translation team. Its success criterion is whether a draft helps translators produce a reviewed translation, not whether the generated draft can stand alone.

The docs also identify concrete failure modes:
- insufficient or inconsistent parallel training data;
- mismatched language codes;
- training books that have not been adequately reviewed;
- back-translation projects with mixed language codes;
- long ranges or paragraph-sized inputs that may be truncated;
- automated draft-quality warnings that may not reflect human judgement.

**Decision:** never treat a generated draft, automated score or anomaly visualization as a final textual authority. Preserve the source, model/build metadata, reviewer decisions and the accepted final text separately.

### 2.9 translationCore 4 provides a useful human-review workflow, but is still a Beta/reference implementation

The current product page presents translationCore 4 as a Beta. Its help site describes a workflow with:
- Translation Notes for difficult passages;
- Translation Words for term consistency;
- explicit valid/invalid/to-do check decisions;
- bookmarks and reviewer comments;
- filtering/sorting of unresolved items;
- word alignment to gateway or original-language text;
- phrase merge/split for non-one-to-one translation;
- alignment suggestions that a reviewer confirms or rejects;
- community-checking previews and PDF/USFM/Scripture Burrito export.

The source repository's engineering guidance is particularly useful as a design reference: never silently rewrite translator text; preserve conflicts and review decisions; validate Scripture Burrito files; parse external data into typed values; use parser round-trip tests; and test against local fixtures rather than depending on live networks.

There is a documentation-version caveat: the help home still carries a pre-release 4.0.0-rc.1/build notice, while its release-notes page lists later 4.1/4.1.1 entries and the product page says Beta. Treat the help pages as workflow evidence, not a stable API contract; verify the exact downloadable build before any hands-on pilot.

### 2.10 The tC4 export documentation exposes important output limitations

The official help pages document several details that matter for QA:
- PDF export currently does not print footnotes.
- Undrafted verses can be emitted as placeholders; undrafted leading/trailing chapters may be omitted.
- USFM plain export contains text only; aligned USFM includes only alignments that are up to date.
- If an alignment needs review, it is omitted from aligned USFM and the user is told which verses need review.
- A joined verse span can be written as a single verse span in USFM.
- PDF and plain USFM do not include word alignments.
- Scripture Burrito export packages the whole project, including alignments and checking decisions.

These are product-specific behaviors, not generic format guarantees. They demonstrate why a QA system must validate the exact output path and not infer that a visually correct PDF preserves all semantic/alignment metadata.

### 2.11 eBible.org makes source metadata and rights a first-class part of publication

eBible.org describes its preferred intake as Unicode USFM, USX or USFX plus translation metadata. The metadata includes language codes, vernacular and English titles, vernacular book names, copyright/permissions, credits, orthography and warnings about nonstandard markup.

It distributes multiple formats for readers and developers, including HTML, EPUB, PDF, USFM, USFX, SQL, verse-per-line text and XeTeX. Its copyright catalogue is translation-specific; a public-domain status for one translation must not be generalized to all files on the site.

For RUSSYN, the official record labels the 2022-11-25 Russian Synodal edition public domain and exposes several separate artifacts: USFM, USFX, plain chapter text, VPL/SQL, XeTeX, EPUB and a CrossWire module. These are valuable independent representations of the same named source record.

**Decision:** if a cross-format integrity pilot is justified, compare the exact RUSSYN packages after parsing them into a common verse-key/text model. Do not compare raw bytes across formats, and do not assume that format conversion preserved every marker, footnote, heading, or verse boundary.

## 3. Architecture decisions for our stack

### A. Keep the existing source-aware resolver

Do not replace the current 66-book registry, exact RUSSYN corpus or build-time resolver with the BCV Parser or BibleQL. The existing resolver already separates rights state, publication approval, book aliases, source text and verse-boundary checks.

A future parser comparison should be an isolated test tool, not a new production dependency.

### B. Separate the six stages of reference resolution

Any future expansion should preserve these separate decisions:

1. **Lexical parsing** — does the user string match a reference grammar?
2. **Book identity** — which canonical book ID does the alias name?
3. **Canon/profile membership** — is that book permitted in the selected edition/profile?
4. **Versification validity** — do the requested chapter and verse boundaries exist in that exact source?
5. **Text availability** — is the corresponding source text present and non-empty?
6. **Publication eligibility** — do rights, approval and hold states permit rendering?

A pass at an earlier stage must not imply a pass at a later stage.

### C. Preserve the user's original reference alongside normalized output

Store or retain:
- original user-entered string;
- normalized candidate string;
- canonical book ID;
- parsed chapter/verse range;
- selected translation/versification profile;
- resolver result and reason for failure;
- source corpus/version used.

If the UI highlights a match in article text, offsets must be calculated against the original string or mapped back after normalization. NFC normalization, punctuation replacement and whitespace collapse can change string offsets.

### D. Keep aliases separate from canon and preferred display labels

The Russian Language repository demonstrates three separate data concerns:
- all accepted spellings/aliases;
- the canon and book membership of a particular edition;
- preferred long/short labels for UI display.

Do not infer one from another. A parser can recognize an apocryphal or alternate name without the current product being entitled or intended to display that book.

### E. Use differential parser tests, not automatic parser replacement

If a real reference-parsing gap appears:
1. create a small, rights-cleared Russian fixture corpus from the project's own article references;
2. run the current parser/resolver and the BCV parser on the same strings;
3. compare candidate spans and canonical book IDs;
4. manually adjudicate disagreements;
5. validate every accepted result against the exact selected corpus;
6. retain explicit tests for ambiguous, out-of-range, apocryphal and cross-chapter cases.

The OpenBible 4.7-million corpus can supplement English fuzzing after rights review, but it is not the project's Russian acceptance corpus.

### F. Keep automated QA subordinate to editorial acceptance

A future editorial review ledger may distinguish:
- parser result;
- source availability;
- term consistency;
- translation-note review;
- original-language alignment;
- reviewer decision;
- final publication approval.

AI/anomaly outputs should create review candidates, never set an item to accepted automatically. Alignment suggestions must be confirmed. A check marked valid must remain traceable to a reviewer and the source/version that was reviewed.

### G. Cross-format validation should use normalized verse records

If the RUSSYN source exports are ever compared:
- pin the exact source record/date and package checksums;
- parse USFM/USFX/VPL and any other selected format independently;
- normalize to `bookId + chapter + verse + text + marker metadata`;
- compare book/chapter/verse coverage and text;
- separately inspect headings, poetry, paragraph markers, footnotes and cross-references;
- document differences caused by each format's representational limits.

Do not assume EPUB/PDF output is a lossless source representation. Do not compare binary package hashes as a proxy for textual parity.

## 4. Explicit non-actions

- No changes to production Reader/Print source, CSS, JS, workflow or content.
- No new runtime dependency from BCV Parser, BibleQL, Scripture Forge, AQuA or translationCore 4.
- No replacement of the exact 66-book registry or RUSSYN corpus resolver.
- No adoption of the parser's `ona` canon setting or its full Russian alias list.
- No adoption of generic ESV/KJV/NABRE/NRSVUE versification as the RUSSYN scheme.
- No public redistribution of the raw social-media BCV corpus without rights/privacy review.
- No AI-generated draft or quality score treated as final textual approval.
- No automatic acceptance of parser output, word alignment or alignment suggestions.
- No translationCore 4 production dependency while the product is Beta/pre-release and its documentation status is inconsistent.
- No assumption that tC4's PDF export includes footnotes or that plain USFM/PDF preserves alignment data.
- No assumption that all eBible.org translations are public domain because the RUSSYN record is.
- No migration to a new Bible text API or remote passage service.

## 5. Immediate actions

1. Keep PR #2409 research-only and review Waves 4–10 as one evidence base.
2. Keep the merged D9 production result separate from the research PR.
3. If a Russian parser defect is reported, add a small fixture from the actual article corpus and compare parsers before changing production code.
4. If a source-format parity question arises, use the exact RUSSYN edition packages and compare normalized verse records, not rendered screenshots alone.
5. If an editorial QA feature is ever proposed, model reviewer decisions, source versions and unresolved items explicitly; do not make automated scores authoritative.
6. Do not run a POC or add a dependency until a concrete production requirement, rights-cleared input corpus and acceptance criteria exist.

## 6. Reference library — 91 additional unique sources

All 91 URLs below are new relative to Waves 4–9 and the research comments checked for this wave. The parser, data repositories and product documentation are included as comparison material, not endorsements or runtime adoption recommendations.

### A. BCV parser engine and implementation tests — 19

1. [Bible Passage Reference Parser](https://github.com/openbibleinfo/Bible-Passage-Reference-Parser) — main repository and project overview.
2. [BCV Parser README](https://github.com/openbibleinfo/Bible-Passage-Reference-Parser/blob/master/README.md) — parsing model, caveats, OSIS output and versification options.
3. [BCV Parser package.json](https://github.com/openbibleinfo/Bible-Passage-Reference-Parser/blob/master/package.json) — v4.0.0 entry points, runtime and test scripts.
4. [BCV Parser MIT license](https://github.com/openbibleinfo/Bible-Passage-Reference-Parser/blob/master/LICENSE.md) — code license.
5. [bcv_parser.ts](https://github.com/openbibleinfo/Bible-Passage-Reference-Parser/blob/master/src/bcv_parser.ts) — passage extraction and parsing orchestration.
6. [bcv_matcher.ts](https://github.com/openbibleinfo/Bible-Passage-Reference-Parser/blob/master/src/bcv_matcher.ts) — candidate book-name matching and text offsets.
7. [bcv_passage.ts](https://github.com/openbibleinfo/Bible-Passage-Reference-Parser/blob/master/src/bcv_passage.ts) — ranges, sequences, contexts and passage semantics.
8. [bcv_options.ts](https://github.com/openbibleinfo/Bible-Passage-Reference-Parser/blob/master/src/bcv_options.ts) — canon, passage existence, punctuation and versification controls.
9. [bcv_validators.ts](https://github.com/openbibleinfo/Bible-Passage-Reference-Parser/blob/master/src/bcv_validators.ts) — existence and boundary validation logic.
10. [bcv_grammar.pegjs](https://github.com/openbibleinfo/Bible-Passage-Reference-Parser/blob/master/src/bcv_grammar.pegjs) — grammar for chapter, verse, range and sequence expressions.
11. [bcv_translations_manager.ts](https://github.com/openbibleinfo/Bible-Passage-Reference-Parser/blob/master/src/bcv_translations_manager.ts) — translation identifiers and alternate versification registration.
12. [bcv_regexps_manager.ts](https://github.com/openbibleinfo/Bible-Passage-Reference-Parser/blob/master/src/bcv_regexps_manager.ts) — localized book-name and translation pattern handling.
13. [parse.spec.js](https://github.com/openbibleinfo/Bible-Passage-Reference-Parser/blob/master/test/parse.spec.js) — grammar and parsing behavior fixtures.
14. [existence.spec.js](https://github.com/openbibleinfo/Bible-Passage-Reference-Parser/blob/master/test/existence.spec.js) — invalid chapter/verse, one-chapter books and passage policies.
15. [realworld.spec.js](https://github.com/openbibleinfo/Bible-Passage-Reference-Parser/blob/master/test/realworld.spec.js) — noisy user input, ambiguity and known limitations.
16. [apocrypha.spec.js](https://github.com/openbibleinfo/Bible-Passage-Reference-Parser/blob/master/test/apocrypha.spec.js) — deuterocanonical books and Psalm 151 behavior.
17. [translations.spec.js](https://github.com/openbibleinfo/Bible-Passage-Reference-Parser/blob/master/test/translations.spec.js) — translation names and versification-dependent parsing.
18. [compaction.spec.js](https://github.com/openbibleinfo/Bible-Passage-Reference-Parser/blob/master/test/compaction.spec.js) — OSIS reference compaction and output policy.
19. [Bible Passage Reference Parser on npm](https://www.npmjs.com/package/bible-passage-reference-parser) — published package and version metadata.

### B. Real-world parser corpora — 4

20. [10+ mentions](https://a.openbible.info/data/bcv-parser/10plus.zip) — 465,000 unique strings, 4 MB.
21. [3–9 mentions](https://a.openbible.info/data/bcv-parser/3-9.zip) — 818,000 unique strings, 7 MB.
22. [2 mentions](https://a.openbible.info/data/bcv-parser/2.zip) — 743,000 unique strings, 7 MB.
23. [1 mention](https://a.openbible.info/data/bcv-parser/1.zip) — 2.7 million unique strings, 25 MB.

### C. Localized book names and versification data — 16

24. [Bible Passage Reference Parser Languages](https://github.com/openbibleinfo/Bible-Passage-Reference-Parser-Languages) — language/book-name data repository.
25. [Language data README](https://github.com/openbibleinfo/Bible-Passage-Reference-Parser-Languages/blob/main/README.md) — YAML schema, build pipeline, ISO 639-3 codes and generated-test rules.
26. [Language data MIT license](https://github.com/openbibleinfo/Bible-Passage-Reference-Parser-Languages/blob/main/LICENSE.md) — data/code repository license.
27. [Language data package.json](https://github.com/openbibleinfo/Bible-Passage-Reference-Parser-Languages/blob/main/package.json) — build/test scripts and dependencies.
28. [Shared language defaults](https://github.com/openbibleinfo/Bible-Passage-Reference-Parser-Languages/blob/main/data/_defaults.yaml) — normalization, punctuation boundaries and regex behavior.
29. [Russian parser data](https://github.com/openbibleinfo/Bible-Passage-Reference-Parser-Languages/blob/main/data/rus.yaml) — Russian ordinals, connectors, abbreviations and OSIS book aliases.
30. [English parser data](https://github.com/openbibleinfo/Bible-Passage-Reference-Parser-Languages/blob/main/data/eng.yaml) — baseline language patterns and book names.
31. [Default versification dataset](https://github.com/openbibleinfo/Bible-Passage-Reference-Parser-Languages/blob/main/translation_systems/default.yaml) — default book order and chapter/verse maxima.
32. [KJV versification dataset](https://github.com/openbibleinfo/Bible-Passage-Reference-Parser-Languages/blob/main/translation_systems/kjv.yaml) — KJV-specific book/chapter/verse scheme.
33. [NABRE versification dataset](https://github.com/openbibleinfo/Bible-Passage-Reference-Parser-Languages/blob/main/translation_systems/nab.yaml) — Septuagint-influenced numbering scheme.
34. [NRSVUE versification dataset](https://github.com/openbibleinfo/Bible-Passage-Reference-Parser-Languages/blob/main/translation_systems/nrsvue.yaml) — translation-specific reference boundaries.
35. [Preferred Russian book names](https://github.com/openbibleinfo/Bible-Passage-Reference-Parser-Languages/blob/main/book_names/preferred/rus.yaml) — long/short display labels by OSIS code.
36. [All Russian book aliases](https://github.com/openbibleinfo/Bible-Passage-Reference-Parser-Languages/blob/main/book_names/all/rus.yaml) — normalized list used to generate localized parser tests.
37. [Generated Russian parser tests](https://github.com/openbibleinfo/Bible-Passage-Reference-Parser-Languages/blob/main/test/rus.spec.js) — alias-to-OSIS assertions and canon settings.
38. [Language builder](https://github.com/openbibleinfo/Bible-Passage-Reference-Parser-Languages/blob/main/src/build_lang.ts) — compile localized YAML into parser language modules.
39. [Language fuzz tester](https://github.com/openbibleinfo/Bible-Passage-Reference-Parser-Languages/blob/main/src/fuzz_lang.ts) — randomized strings for localized parser robustness.

### D. AI-assisted and human translation QA — 12

40. [SIL AQuA](https://ai.sil.org/projects/AQuA) — Augmented Quality Assessment, anomaly visualizations and human review.
41. [Scripture Forge — Understanding Draft Generation](https://help.scriptureforge.org/understanding-drafts/) — parallel-text learning model and draft limitations.
42. [Scripture Forge — Preparing to Generate a Draft](https://help.scriptureforge.org/preparing-for-ai-drafting/) — source/reference project and language-code setup.
43. [Scripture Forge — Generating a Draft](https://help.scriptureforge.org/generating-a-draft/) — source verification and reviewed training-book selection.
44. [Scripture Forge — Formatting a Draft](https://help.scriptureforge.org/formatting-a-draft/) — paragraph and quotation formatting controls.
45. [Scripture Forge — Using a Draft](https://help.scriptureforge.org/using-a-draft/) — preview, compare, import and replacement semantics.
46. [Scripture Forge — Improving Draft Quality](https://help.scriptureforge.org/improving-draft-quality/) — human judgment, paired data and automated warning limitations.
47. [Scripture Forge FAQ](https://help.scriptureforge.org/faq/) — training-source consistency, quality warnings and truncation limits.
48. [Scripture Forge — New Testament Draft Generation](https://help.scriptureforge.org/new-testament-drafting/) — sequencing and incremental-draft constraints.
49. [Scripture Forge — Enable Community Checking](https://help.scriptureforge.org/enable-community-checking/) — project-admin and review-workflow setup.
50. [Scripture Forge — Adding Questions](https://help.scriptureforge.org/adding-questions/) — verse-scoped comprehension-check questions.
51. [Scripture Forge — Managing Collected Answers](https://help.scriptureforge.org/managing-answers/) — review, resolve and export decisions.

### E. translationCore 4 workflow and implementation evidence — 26

52. [translationCore Desktop](https://translationcore.com/desktop/) — v4 Beta product overview and offline workflow.
53. [translationCore 4 Help](https://translationcore.com/tc-help/) — documentation home and pre-release status notice.
54. [Choose a checking tool](https://translationcore.com/tc-help/ck-tool-picker) — Translation Notes, Words, Align and Community Checking.
55. [Check with Translation Notes](https://translationcore.com/tc-help/ck-translation-notes) — review difficult translation decisions.
56. [Check with Translation Words](https://translationcore.com/tc-help/ck-translation-words) — term consistency across a book.
57. [Decide on a check item](https://translationcore.com/tc-help/ck-decide) — valid/invalid/to-do decision state.
58. [Community Checking preview](https://translationcore.com/tc-help/ck-community-checking) — printable review and page setup.
59. [Align a phrase](https://translationcore.com/tc-help/al-phrases) — merge/split cards for multiword translation alignment.
60. [Alignment suggestions](https://translationcore.com/tc-help/al-suggestions) — model-assisted suggestions still require confirmation.
61. [Source tabs](https://translationcore.com/tc-help/tr-source-texts) — gateway texts and original-language source text.
62. [Export a book as PDF](https://translationcore.com/tc-help/bp-export-pdf) — documented output constraints and missing footnotes.
63. [Export a book as USFM](https://translationcore.com/tc-help/bp-export-usfm) — aligned/plain differences and stale-alignment handling.
64. [Export a project as Scripture Burrito](https://translationcore.com/tc-help/bp-export-burrito) — complete project package.
65. [What comes with the app](https://translationcore.com/tc-help/rs-whats-included) — pinned versions of ULT/UST, UGNT/UHB and helps.
66. [Features not built yet](https://translationcore.com/tc-help/ts-not-yet) — explicit product-scope limitations.
67. [Release notes](https://translationcore.com/tc-help/section-whats-new) — beta/RC progression and shipped behavior.
68. [translationCore4 source repository](https://github.com/unfoldingWord/translationCore4) — Rust rebuild, architecture and test suite.
69. [translationCore4 AGENTS](https://github.com/unfoldingWord/translationCore4/blob/main/AGENTS.md) — project invariants, Scripture Burrito validity and proof requirements.
70. [translationCore4 CONTRIBUTING](https://github.com/unfoldingWord/translationCore4/blob/main/CONTRIBUTING.md) — contributor workflow and acceptance rules.
71. [translationCore4 Architecture](https://github.com/unfoldingWord/translationCore4/blob/main/docs/ARCHITECTURE.md) — crate boundaries and core design.
72. [translationCore4 Plan](https://github.com/unfoldingWord/translationCore4/blob/main/docs/PLAN.md) — product promises and scope.
73. [translationCore4 Funnel](https://github.com/unfoldingWord/translationCore4/blob/main/docs/FUNNEL.md) — enforcement order from code invariants to tests and prose.
74. [translationCore4 corpus tests](https://github.com/unfoldingWord/translationCore4/tree/main/crates/tc-corpus/tests) — Scripture corpus fixtures and corpus operations.
75. [translationCore4 USFM tests](https://github.com/unfoldingWord/translationCore4/tree/main/crates/tc-usfm/tests) — parser/import test fixtures.
76. [translationCore4 versification tests](https://github.com/unfoldingWord/translationCore4/tree/main/crates/tc-versification/tests) — scheme and reference-boundary tests.
77. [translationCore4 alignment tests](https://github.com/unfoldingWord/translationCore4/tree/main/crates/tc-align/tests) — alignment invariant tests.

### F. eBible RUSSYN cross-format artifacts — 9

78. [eBible.org — About and source intake](https://ebible.org/about.php) — rights, metadata and distribution formats.
79. [eBible.org copyright and permissions catalogue](https://ebible.org/Scriptures/copyright.php) — translation-specific rights metadata.
80. [RUSSYN USFM package](https://ebible.org/Scriptures/russyn_usfm.zip) — Paratext-oriented source representation.
81. [RUSSYN USFX package](https://ebible.org/Scriptures/russyn_usfx.zip) — XML source representation.
82. [RUSSYN read-aloud package](https://ebible.org/Scriptures/russyn_readaloud.zip) — chapter-oriented plain text.
83. [RUSSYN VPL/SQL package](https://ebible.org/Scriptures/russyn_vpl.zip) — verse-per-line and SQL interchange data.
84. [RUSSYN XeTeX package](https://ebible.org/Scriptures/russyn_xetex.zip) — typesetting source representation.
85. [RUSSYN EPUB 3 package](https://ebible.org/epub/russyn.epub) — independently rendered publication artifact.
86. [RUSSYN CrossWire module package](https://ebible.org/sword/zip/russyn1876eb.zip) — SWORD distribution artifact.

### G. BibleQL parser/API comparator — 5

87. [BibleQL — Bible References](https://docs.bibleql.org/guides/references) — normalization, abbreviations and range support.
88. [BibleQL — Localized Book Names](https://docs.bibleql.org/guides/localized-book-names) — canonical IDs versus translation-specific labels.
89. [BibleQL — Errors](https://docs.bibleql.org/reference/errors) — parse failures versus valid-but-empty verse results.
90. [BibleQL — API Reference](https://docs.bibleql.org/api-reference) — generated GraphQL schema reference.
91. [BibleQL — Quickstart](https://docs.bibleql.org/getting-started/quickstart) — API key and response contract.

## 7. Source/status notes

- The BCV Parser's MIT license applies to the parser code. The separate language repository has its own MIT license; the large social-media corpus is a separate dataset and should not be assumed to inherit either code license.
- The parser is intentionally permissive. Its own README documents false positives, ambiguous punctuation and configurable existence policies.
- The 4.7-million-string corpus is English-only, self-selecting, context-free and weak on misspellings/deuterocanonical references.
- The Language repository has over 2,000 language datasets; its README says the code is mostly AI-generated but the source data is not. Generated modules are not the source of truth.
- The Russian generated tests use `testaments: "ona"`; this includes apocrypha and is not equivalent to the site's 66-book registry.
- BCV parser versification defaults to an ESV-style scheme; the existence of KJV/NABRE/NRSVUE/Vulgate data does not establish a correct RUSSYN scheme.
- BibleQL is a comparator only. Localized references cannot span chapters; out-of-range verses can return an empty list rather than an error; its API requires a key.
- SIL describes AQuA as complementary to human QA. Its visualizations are review aids, not an automatic translation-approval decision.
- Scripture Forge says drafts contain errors and must be reviewed. Automated draft-quality warnings estimate usefulness and can differ from human judgment.
- translationCore 4 is presented as Beta. Its help site has an RC.1/pre-release banner while its release-notes page lists later releases; verify the exact build before a hands-on pilot.
- tC4 PDF export documentation says footnotes are not printed yet. Aligned USFM excludes alignments that need review; plain USFM and PDF do not carry alignments.
- eBible.org's RUSSYN record is public domain and dated 2022-11-25. Other eBible translations have their own rights/permission statements; inspect each record independently.
- The RUSSYN downloads are different representations of the named source record. A matching book title/date is not by itself proof of byte-identical or semantically identical exports.
- tC4's bundled ULT/UST/UGNT/UHB versions are pinned product resources; they are not substitutes for the site's own authorized text sources.

**Final decision:** Wave 10 adds a disciplined parser-comparison and editorial-QA reference set. The production resolver remains the authority because it is tied to the exact book registry, source corpus, rights and publication state. No external parser, remote API, AI score or alignment tool is authorized to replace those checks.
