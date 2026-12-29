# Scripture Text QA & Versification Engineering — Research Wave 9

**Date:** 2026-12-02  
**Scope:** Bible-reference correctness, verse mapping, Russian Synodal variants, translation QA workflows, Paratext version boundaries and publication-stage review  
**Repository:** `FedorMilovanov/gb-is-my-strength`  
**Status:** research only; no production implementation authorized

## 1. Executive result

Wave 9 adds **73 new, unique primary-source URLs**. The links were normalized and checked against Waves 4–8 and the research comments on PR #2408 and PR #2409. Exact URL overlap: **0**.

| Research lane | New sources | Engineering value |
|---|---:|---|
| Paratext editorial/manual QA workflows | 22 | Practical checks for spelling, characters, punctuation, notes, key terms, parallel passages and final publication |
| Paratext feature and training references | 12 | Current product scope and official demonstrations of the checking tools |
| Version boundaries and project QA plans | 7 | Avoid adopting an incomplete release or an overcomplicated workflow |
| Copenhagen Alliance versification model | 18 | Machine-readable mapping schema, Russian Synodal variants and mapping semantics |
| CrossWire alternate versification | 13 | Independent Synodal/SynodalProt/Orthodox definitions and conversion-loss warnings |
| eBible source metadata | 1 | Original public-domain RUSSYN source edition and provenance |
| **Total** | **73** | |

The wave is deliberately narrower than a generic Bible-software catalogue. Its central purpose is to prevent reference errors, lost verses, wrong canon assumptions and false confidence from automated checks.

## 2. Executive findings

### 2.1 The most important discovery: two separate Russian Synodal mappings exist

The Copenhagen Alliance Versification Working Group maintains separate machine-readable mapping files:

- **`rsc.json`** — the mapping for the “Canonical” (Protestant) edition of the Russian Synodal Bible.
- **`rso.json`** — the mapping for the Orthodox (or “non-canonical”) edition of the Russian Synodal Bible.

These are explicit labels in the working group's own standard-mappings README. The project is not a casual list of Bible references: its members include Mark Howe (United Bible Societies), David Instone-Brewer (Tyndale House), Chris Vaughn (YouVersion), Andi Wu (Global Bible Initiative), Tim Steenwyk and Jonathan Robie (SIL International).

The working group describes the problem precisely: the same reference may not point to the same text across manuscripts, critical editions and translations. Its mapping format was created by Mark Howe of UBS and is based on the VRS versification format used in Paratext.

**Why this matters:** a site that stores only a book/chapter/verse string can accidentally treat two different versification systems as identical. The correct internal identity must preserve the scheme as well as the reference.

The mapping files are not Bible texts and do not determine textual content or theology. They describe relationships between book/chapter/verse coordinates. Their labels “canonical” and “non-canonical” are the dataset's technical naming; they are not a theological verdict.

### 2.2 The base mapping is itself a defined scholarly choice

The working group's `org.json` is described as:
- BHS versification for the Old Testament, following Masoretic order;
- UBS Greek New Testament / Nestle-Aland versification for the New Testament.

The repository separately provides LXX and Vulgate mappings. Its Russian Synodal mappings are therefore relationships to a defined base system, not an assertion that all editions share the same book order or verse boundaries.

A mapping must be treated as a versioned data artifact:
- record the exact mapping file and commit;
- retain its checksum;
- record the mapping's license;
- preserve the source text's own scheme;
- never silently remap or merge verses in the canonical source.

### 2.3 CrossWire independently confirms that “Russian Synodal” is not a sufficient scheme identifier

CrossWire distinguishes:
- **Synodal** — the versification of the Russian Synodal Bible and related Bibles;
- **SynodalProt** — the Paratext Synodal Protestant versification used by IBT for Bibles containing protocanonical books only;
- **Orthodox** — based on the LXX versification, with a different book order and fewer books than the full LXX system.

This means that a source label saying only “Russian Synodal” is not enough to select a mapping. The exact book list, order, chapter/verse maxima and any deuterocanonical material must be inspected.

Do not assume that CrossWire's `Synodal` or `SynodalProt` identifiers are byte-for-byte equivalent to Copenhagen Alliance's `rso` or `rsc`. Compare the mapping data before asserting equivalence.

### 2.4 Canon and versification are different dimensions

CrossWire's definition is useful:
- **Canon** answers which books are included.
- **Versification** describes book naming/order and chapter/verse numbering.

A translation may share most of its text with another edition while differing in book inclusion, book order, Psalm numbering, verse splits or chapter boundaries. A correct reference resolver must represent both dimensions.

The same reference string can therefore be ambiguous unless it is bound to:
1. a book identifier;
2. a versification scheme;
3. a canon/book-set profile;
4. the exact source edition/version.

### 2.5 A conversion utility can silently lose reference information

CrossWire documents a dangerous behavior in OSIS2MOD when source content falls outside the selected versification:
- extra verses may be appended as text to the previous canonical verse;
- extra chapters may be appended to the last assigned verse of the previous chapter;
- non-canonical books may be ignored or cause an error;
- appended material can lose its own reference.

This is acceptable only as a documented compatibility behavior in a conversion tool. It is not acceptable as a silent transformation of a canonical source text.

**Rule:** preserve the original source and its reference map before any conversion. After conversion, compare every book/chapter/verse boundary and all unmatched material. Never treat a successful import as proof of lossless conversion.

### 2.6 Automated reference validation is not semantic reference validation

The Paratext Basic Checks training page says the References check validates reference details in Parallel Passage and Cross References against the project's Scripture Reference settings. This is a syntactic/configuration check.

The SIL and BI project plans make the distinction explicit:
- automated checks can confirm that a reference is formatted correctly and exists in the configured canon;
- a human must still verify that the cited verse(s) actually address the topic claimed in the footnote, cross-reference, book introduction or parallel-passage note.

The BI Base Plan explicitly lists manual reference verification separately from automated Paratext checks. The SIL Base Plan likewise says that the final reference review is **not** the automated check for format/existence.

This is a critical rule for our own editorial system: do not show a green “reference verified” state when only the syntax has been checked.

### 2.7 Parallel-passage checks require reading, not merely a green status

The SIL Base Plan warns that the Parallel Passages task is not simply checking whether passages have check marks. Reviewers must read the passages and decide whether the appropriate words and meanings align.

The BI Base Plan gives a stronger criterion for cases where the Hebrew or Greek is identical: ensure the translation is identical where appropriate, while retaining editorial judgement for legitimate differences.

The correct workflow is:
1. identify candidate parallel passages;
2. align the source-language text;
3. compare receptor-language wording;
4. inspect differences in context;
5. record whether the difference is intentional, required or erroneous;
6. retain the reviewer decision.

A similarity score or matching marker is a discovery aid, not a verdict.

### 2.8 The SIL Base Plan itself warns against using the full plan unchanged

The official SIL Base Plan page explicitly says that, due to practical implementation problems, users are encouraged to consider the greatly simplified SIL Compact Plan.

The Compact Plan is therefore the better starting reference for a bounded workflow comparison. The BI Base Plan is a separate organization-specific model with its own staged consultant and publication approval process.

None of these plans should be copied wholesale into our repository. Their value is the distinction between:
- drafting and exegesis;
- team comprehension/naturalness review;
- basic technical checks;
- key-term and parallel-passage review;
- consultant/community review;
- final formatting and publication approval.

### 2.9 Paratext release boundaries are important

The current Paratext 10 page describes **Partner Release 1**, not a full replacement:
- it is intended for basic exegesis, drafting, commenting and AI checks;
- the official page says most translators should continue using Paratext 9.5;
- the release lacks basic checks, wordlist, source-language tools, parallel passages, project plans, interlinear and other important features;
- it does not support USFM 3.1 or Study Bible projects.

Paratext 9.6 Beta supports USFM 3.1 and Study Bible Additions changes, but those features are opt-in. All team members must upgrade, and enabling them changes project data so the project is no longer backward-compatible with 9.5 or earlier.

Paratext 9.5's whitespace/invisible-character support is also opt-in and changes project data. Once enabled, all team members must upgrade to 9.5; the project cannot be edited in 9.4 or earlier.

**Decision:** do not adopt a Paratext beta or Partner Release as a production dependency. The version notes are important because they show that the feature set and data compatibility boundaries are changing.

### 2.10 The publication stage needs a real formatted read-through

The SIL and BI plans require a final read-through using a draft produced by Publishing Assistant/InDesign so that the text is close to its final format.

The SIL Base Plan's final checks include:
- parallel passages;
- all Paratext checks and outstanding issues;
- proper names;
- numbers, money, weights and measures;
- key-term consistency;
- manual reference verification;
- footnote/cross-reference formatting;
- section breaks and headings;
- paragraph breaks;
- layout and indents, especially poetry;
- special formatting;
- consultant and community approval;
- final typesetting.

This is a useful QA matrix even when our output is a website/Reader rather than a translation project. The principle is that final content must be reviewed in the actual publication form, not only in a source editor.

## 3. Architecture decisions for our stack

### A. Keep canonical text and versification profile separate

For any Scripture corpus, preserve:
- original source file and checksum;
- exact source edition/version;
- canon/book-set identifier;
- versification scheme identifier;
- book order and aliases;
- chapter/verse boundaries;
- source/license and mapping license;
- mapping file hash and version.

A normalized reference should be a derived lookup value, not a replacement for the source reference.

### B. Do not select rsc/rso until the actual corpus is identified

Before selecting either mapping:
1. inspect the actual book list and order;
2. compare chapter and verse maxima against the source edition;
3. identify whether deuterocanonical/additional books are present;
4. compare Psalm and other known numbering differences;
5. test a sample of known split/merged verses;
6. retain the mapping's CC BY-SA 4.0 attribution and share-alike obligations if reused.

The presence of Russian-language content does not prove which scheme is in use.

### C. Separate syntax, reference existence and semantic correctness

A future reference QA system should have at least three distinct states:
- **Syntax valid:** the string parses under the declared reference grammar.
- **Coordinate valid:** the book/chapter/verse exists in the selected canon/versification profile.
- **Semantically reviewed:** a human has verified that the cited passage supports the editorial statement or is the intended parallel passage.

Only the third state should be displayed as a semantic/content verification.

### D. Use a proportionate editorial QA matrix

| QA layer | Automated discovery | Required human decision |
|---|---|---|
| Source structure | missing/duplicate books, chapters, verses, markers | resolve any source anomaly without altering the canonical text |
| Characters and punctuation | invalid characters, suspicious punctuation, unmatched pairs | approve language-specific character/punctuation rules |
| Spelling | suspicious words, wordlist status, repeated typos | approve corrections in context; no blind global replacement |
| Key terms | inconsistent renderings and term-list differences | document why a rendering is selected or varied |
| References | parse and check coordinate existence | verify that the passage actually supports the note/claim |
| Parallel passages | discover and align candidate passages | read source and translation; approve appropriate consistency/variation |
| Notes and cross-references | marker, syntax and formatting checks | verify wording, reference target and displayed format |
| Final publication | page/layout/heading/indent/footnote checks | review the rendered artifact in its final format |

### E. Keep Paratext as a workflow reference, not a website dependency

The manual and plans are written for Bible translation teams and Paratext projects. They provide excellent QA categories and release-boundary evidence, but they do not justify adding Paratext, translationCore or SWORD libraries to the website runtime.

The only potentially reusable data artifact from this wave is the versification mapping — and only after the actual source edition and license have been verified.

## 4. Explicit non-actions

- No changes to production Reader Print source, CSS, JS, workflow or content.
- No migration of the site to Paratext, translationCore, SWORD or OSIS.
- No automatic selection of `rsc`, `rso`, `Synodal` or `SynodalProt` without inspecting the actual source corpus.
- No copying of Copenhagen Alliance mapping data into the repository without recording CC BY-SA 4.0 attribution/share-alike requirements and obtaining a compatibility/legal review.
- No automatic verse merging, appending, dropping or re-numbering during import.
- No treating a syntactically valid reference as a semantically verified citation.
- No treating a Parallel Passages check mark as proof that the passages are correctly aligned.
- No bulk spelling/term replacement without contextual review.
- No adoption of Paratext 9.6 Beta or Paratext 10 Partner Release 1 as a production dependency.
- No assumption that the SIL Base Plan should be adopted unchanged; its own page recommends the Compact Plan due to practical implementation problems.
- No automatic AI checking as a substitute for exegetical, editorial or consultant review.

## 5. Immediate actions

1. Keep PR #2409 research-only and review Waves 4–9 as one evidence base.
2. Before any Scripture reference engine is changed, identify the exact Bible source edition and its book/chapter/verse profile.
3. Compare the candidate Russian Synodal source against `rsc.json` and `rso.json`; record the evidence for the selected scheme rather than guessing from the label.
4. If the mapping data are considered for reuse, review the CC BY-SA 4.0 terms and required attribution/share-alike behavior before copying them.
5. Add no “reference verified” status unless syntax, coordinate existence and semantic review are distinguished.
6. Keep the final publication review separate from source-level checks and inspect the actual rendered Reader/Print output.

## 6. Reference library — 73 additional unique sources

All 73 URLs below are new relative to Waves 4–8 and the research comments checked for this wave. The Paratext manual/feature/video pages are workflow references; the Copenhagen Alliance and CrossWire sources are the primary technical evidence for versification.

### A. Paratext manual and editorial QA workflows — 22

1. [Basic Checks 1](https://manual.paratext.org/5.BC1/) — chapter/verse and marker integrity.
2. [Spell Checking and Wordlist](https://manual.paratext.org/8.SP/) — wordlist status and spelling review.
3. [Glossary](https://manual.paratext.org/9.GL/) — glossary entries and linking.
4. [Biblical Terms](https://manual.paratext.org/10.BT/) — key terms and documented renderings.
5. [Compare a Word or Phrase](https://manual.paratext.org/11.MP/) — compare a selected word/phrase across project resources.
6. [Basic Checks 2](https://manual.paratext.org/12.BC2/) — characters, punctuation and language-specific inventories.
7. [Formatting Checks](https://manual.paratext.org/13.FC/) — headings, paragraph markers and special formatting.
8. [Printing Drafts](https://manual.paratext.org/14.PD/) — print-draft review and publication output.
9. [Using Notes](https://manual.paratext.org/15.UN/) — project/consultant notes and team communication.
10. [Back Translation](https://manual.paratext.org/16.BT1/) — prepare and review a back translation.
11. [Interlinearize a Project](https://manual.paratext.org/17.BT2/) — align source and receptor-language text.
12. [Compare Text](https://manual.paratext.org/18.CT/) — compare text revisions/versions.
13. [Basic Checks 3](https://manual.paratext.org/19.BC3/) — references, quotations, numbers and unmatched pairs.
14. [Progress Report](https://manual.paratext.org/21.PPR/) — project progress and outstanding work.
15. [Biblical Key Terms Report](https://manual.paratext.org/22.BTR/) — review key-term renderings and status.
16. [Compare Parallel Passages](https://manual.paratext.org/23.PP/) — compare parallel Scripture passages.
17. [Finalising for Publication](https://manual.paratext.org/24.FFP/) — final review and publication stages.
18. [Creating a Study Bible](https://manual.paratext.org/25.StudyBibles/) — study content and publication-specific structure.
19. [Stage 3 — Preparing for Consultant Check](https://manual.paratext.org/Stage-3/) — pre-consultant review.
20. [Stage 4 — Consultant Visit](https://manual.paratext.org/Stage-4/) — consultant feedback and revision.
21. [Stage 5 — Community Review](https://manual.paratext.org/Stage-5/) — audience/community review.
22. [Stage 6 — Finalising for Publication](https://manual.paratext.org/Stage-6/) — final publication approval and typesetting.

### B. Paratext features and official training — 12

23. [Checking Tools](https://paratext.org/features/checking-tools/) — official scope of basic and advanced checks.
24. [Spell Check and Wordlist](https://paratext.org/features/spell-check-and-wordlist/) — custom spelling dictionary and orthography review.
25. [Biblical Key Terms](https://paratext.org/features/biblical-key-terms/) — consistent term renderings and notes.
26. [Parallel Passages](https://paratext.org/features/parallel-passages/) — align repeated/parallel passages.
27. [Custom Interlinears](https://paratext.org/features/custom-interlinears/) — align source and receptor-language text.
28. [Project Sharing — Send/Receive](https://paratext.org/features/project-sharing-send-receive/) — synchronization, backups, roles and editing rights.
29. [Project Plans and Progress](https://paratext.org/features/project-plans-progress/) — staged tasks and review.
30. [Translation Resources](https://paratext.org/features/translation-resources/) — vetted model texts, handbooks and original-language resources.
31. [Paratext 9 Training Videos](https://paratext.org/videos/en/paratext-9/) — official training-video library.
32. [Basic Checks Training Videos](https://paratext.org/videos/en/paratext-features-training-videos/basic-checks-training-videos/) — characters, punctuation, references, quotations and other checks.
33. [Wordlist and Spell Check Training Videos](https://paratext.org/videos/en/paratext-features-training-videos/wordlist-and-spell-check-training-videos/) — contextual spelling and wordlist workflow.
34. [Parallel Passages Training Videos](https://paratext.org/videos/en/paratext-features-training-videos/parallel-passages-training-videos/) — align passages and review changed text.

### C. Version boundaries and project QA plans — 7

35. [Paratext 10 Partner Release 1](https://paratext.org/whats-new/whats-new-in-paratext-10/) — explicit feature gaps and non-replacement status.
36. [Paratext 9.6 Beta](https://paratext.org/whats-new/whats-new-in-paratext-9-6-beta/) — USFM 3.1 and Study Bible changes; opt-in and backward-incompatible.
37. [Paratext 9.5](https://paratext.org/whats-new/whats-new-in-paratext-9-5/) — whitespace/invisible-character support and compatibility boundary.
38. [SIL Base Plan](https://paratext.org/tutorial-article/sil-base-plan/) — comprehensive staged translation QA; the page explicitly recommends considering the Compact Plan due to practical implementation problems.
39. [SIL Compact Plan](https://paratext.org/tutorial-article/sil-compact-plan/) — simplified alternative, revision 2.
40. [BI Base Plan](https://paratext.org/tutorial-article/bi-base-plan/) — translation, consultant, community and publication approval stages.
41. [Applying a Base Plan](https://paratext.org/tutorial-article/applying-a-base-plan/) — customizing organization workflows for an existing project.

### D. Copenhagen Alliance versification — 17

42. [Copenhagen Alliance Versification Working Group](https://github.com/nida-institute/versification) — cross-scheme Scripture reference mapping.
43. [Project README](https://github.com/nida-institute/versification/blob/master/README.md) — working-group members, scope and mapping/sniffing deliverables.
44. [License Overview](https://github.com/nida-institute/versification/blob/master/LICENSE.md) — Apache 2.0 for code; CC BY-SA 4.0 for data/documentation.
45. [Versification Mappings](https://github.com/nida-institute/versification/tree/master/versification-mappings) — JSON mapping format and design.
46. [Versification Mappings README](https://github.com/nida-institute/versification/blob/master/versification-mappings/README.md) — mapping model based on Paratext VRS.
47. [Versification JSON Schema](https://github.com/nida-institute/versification/blob/master/versification-mappings/json-schema/versification_schema.json) — formal mapping structure.
48. [Standard Mappings README](https://github.com/nida-institute/versification/blob/master/versification-mappings/standard-mappings/README.md) — BHS/UBS GNT, LXX, Vulgate and Russian Synodal variants.
49. [rsc.json](https://github.com/nida-institute/versification/blob/master/versification-mappings/standard-mappings/rsc.json) — Russian Synodal “Canonical” (Protestant) mapping.
50. [rso.json](https://github.com/nida-institute/versification/blob/master/versification-mappings/standard-mappings/rso.json) — Russian Synodal Orthodox mapping.
51. [org.json](https://github.com/nida-institute/versification/blob/master/versification-mappings/standard-mappings/org.json) — BHS Old Testament and UBS GNT/Nestle-Aland New Testament base.
52. [lxx.json](https://github.com/nida-institute/versification/blob/master/versification-mappings/standard-mappings/lxx.json) — Septuagint versification.
53. [vul.json](https://github.com/nida-institute/versification/blob/master/versification-mappings/standard-mappings/vul.json) — Latin Vulgate versification.
54. [Versification Sniffing](https://github.com/nida-institute/versification/tree/master/versification-sniffing) — rules-based identification of a text's versification.
55. [Versification Sniffing README](https://github.com/nida-institute/versification/blob/master/versification-sniffing/README.md) — input formats and rule model.
56. [merged_rules.json](https://github.com/nida-institute/versification/blob/master/versification-sniffing/rules/merged_rules.json) — current sniffing rule corpus.
57. [sniffer.py](https://github.com/nida-institute/versification/blob/master/versification-sniffing/python/sniffer.py) — Python implementation.
58. [usx2versification.py](https://github.com/nida-institute/versification/blob/master/versification-sniffing/python/usx2versification.py) — infer versification from USX input.

### E. CrossWire alternate versification — 10

59. [Alternate Versification](https://wiki.crosswire.org/Alternate_Versification) — canon/versification distinction and supported systems.
60. [OSIS2MOD](https://wiki.crosswire.org/Osis2mod) — OSIS-to-SWORD conversion and transformation behavior.
61. [System Identification](https://wiki.crosswire.org/Alternate_Versification/System_Identification) — identify an alternate versification system.
62. [SWORD .conf Files](https://wiki.crosswire.org/DevTools:conf_Files) — module metadata and Versification setting.
63. [sword-tools/versification](https://www.crosswire.org/svn/sword-tools/trunk/versification/) — canon files and validation utilities.
64. [canon.xsd](https://www.crosswire.org/svn/sword-tools/trunk/versification/canon.xsd) — XML schema for canon definitions.
65. [validate_v11n.py](https://www.crosswire.org/svn/sword-tools/trunk/versification/validate_v11n.py) — validation of versification definitions.
66. [OSIS Book Abbreviations](https://wiki.crosswire.org/OSIS_Book_Abbreviations) — book identifiers across canons.
67. [Locale Files](https://wiki.crosswire.org/DevTools:Locale_Files) — localized book names and display strings.
68. [SWORD Library Versions](https://wiki.crosswire.org/Sword_library_versions) — API/version compatibility history.

## 7. Source/status notes

- The Copenhagen Alliance project explicitly names `rsc` as Russian Synodal Protestant and `rso` as Russian Synodal Orthodox. The source text must be inspected before choosing one.
- The Copenhagen Alliance repository uses **Apache 2.0 for code** and **CC BY-SA 4.0 for data/documentation**. Reusing the JSON mapping files is not the same as reusing the Python code; the data license must be honored.
- The mapping format is based on Paratext VRS. The base `org.json` is BHS for OT and UBS GNT/Nestle-Aland for NT; LXX and Vulgate are separate mapping files.
- CrossWire distinguishes `Synodal` and `SynodalProt`; its page says `SynodalProt` is the Paratext Synodal Protestant versification used by IBT. Do not assume these identifiers are identical to `rsc`/`rso` without comparing actual data.
- CrossWire says canon means which books are included; versification concerns book names/order and chapter/verse numbering.
- CrossWire's OSIS2MOD conversion can append extra verses to a previous canonical verse or ignore/error on non-canonical books when the source lies outside the selected scheme. Preserve the source and verify every boundary.
- Paratext 10 Partner Release 1 is explicitly not a replacement for Paratext 9.5. It lacks basic checks, wordlist, source-language tools, parallel passages and project plans; it does not support USFM 3.1 or Study Bible projects.
- Paratext 9.6 Beta supports USFM 3.1 and Study Bible Additions changes only when opted in; enabling them changes project data and breaks backward compatibility with 9.5 or earlier.
- Paratext 9.5's whitespace/invisible-character feature is opt-in and breaks backward compatibility with 9.4 or earlier once enabled.
- The SIL Base Plan page recommends the Compact Plan because of practical implementation problems in the full plan.
- The Paratext Basic Checks References check verifies format/settings/existence. The SIL/BI plans explicitly require a separate manual review that the referenced verse actually supports the topic.
- A Parallel Passages check mark does not prove the translation is correct; reviewers must read the passages and judge the appropriate consistency/variation.
- The final read-through should use a draft close to final publication layout. Source-level checks alone do not prove final typography/layout.

**Final decision:** the repository's public-domain RUSSYN source has now been compared against `rsc` and `rso`. Neither is an exact drop-in mapping. The existing build-time resolver correctly uses the actual corpus keys and fails closed on missing verse bounds; keep it unchanged. If cross-scheme conversion is ever required, build a reviewed custom mapping for this exact source edition rather than importing `rsc` or `rso` wholesale.

## 8. Wave 9.1 — direct compatibility audit against the actual repository corpus

This follow-up was performed against the live main branch of FedorMilovanov/gb-is-my-strength, not inferred from the research notes.

### 8.1 Exact source and runtime boundary

The repository's data/bible/public-domain-russyn.json metadata identifies the public reference projection as **eBible.org RUSSYN, 2022-11-25**, with 66 books and 31,169 verses. Its source URL is [eBible RUSSYN details](https://ebible.org/find/details.php?id=russyn).

The repository keeps two different concepts separate:
- data/bible/books.json uses Synodal as the default translation for OT and Bishop Kassian's translation for NT display data.
- src/lib/public-synodal-reference.mjs is a build-time-only projection of the independently sourced public-domain RUSSYN corpus. Its code explicitly rejects anything other than PUBLICATION_ELIGIBLE, PUBLICATION_APPROVED and Public Domain (eBible RUSSYN).

The public Synodal reference projection is therefore not a claim that the site's normal NT display text is Synodal. It is a separate, rights-approved reference/preview corpus.

### 8.2 Actual chapter-maximum comparison

The repository's 66-book RUSSYN corpus was compared chapter-by-chapter with the source maxVerses arrays in Copenhagen Alliance rsc.json and rso.json. This is a screening comparison of verse boundaries, not yet a full text-equivalence proof.

| Book/chapter | Actual RUSSYN | rsc source maxima | rso source maxima | Result |
|---|---:|---:|---:|---|
| Joshua 24 | 36 | 33 | 36 | matches rso, not rsc |
| Proverbs 4 | 29 | 27 | 29 | matches rso, not rsc |
| Proverbs 13 | 26 | 25 | 26 | matches rso, not rsc |
| Psalm 114 | 9 | 9 | 8 | matches rsc, not rso |
| Proverbs 18 | 24 | 24 | 25 | matches rsc, not rso |
| Daniel 3 | 33 | 33 | 100 | matches rsc, not rso |

The pattern is decisive:
- rsc has the same 66 book identifiers as the actual corpus, but three chapter maxima differ.
- rso has 79 books (13 more than the repository's 66-book corpus) and differs in three other chapter maxima among the shared books.
- The actual corpus therefore matches neither mapping exactly.

### 8.3 CrossWire documents five passage-remapping exceptions

CrossWire's canon_synodalprot.h explicitly describes SynodalProt as the Synodal system with deuterocanonical passages removed. The listed removals include:
- Joshua 24:34–36;
- Proverbs 4:28–29;
- Proverbs 13:14;
- Proverbs 18:8;
- Daniel 3:24–90.

The repository's RUSSYN corpus contains Joshua 24:34–36 and Proverbs 4:28–29. It also has 26 verse keys in Proverbs 13, while rsc has 25 and rso maps PRO 13:15-26 to PRO 13:14-25. Conversely, the repository's Proverbs 18 and Daniel 3 maxima match rsc, not rso.

This is a **66-book RUSSYN corpus whose chapter maxima match neither mapping exactly**. These maxima are not proof that identical verse labels identify identical passages, nor that renumbered material is present or absent. In particular, Proverbs 18:8 and Daniel 3:24–33 must not be declared absent simply from CrossWire's removal list. Verify exact source keys and text alignment separately before defining passage-level expectations.

### 8.4 The current resolver already uses the safest source of truth

The live createPublicSynodalResolver:
- resolves references against the actual RUSSYN corpus's own book/verse keys;
- validates that the requested start and end verse keys actually exist;
- returns null for missing bounds rather than fabricating a passage;
- preserves verse identity in multi-verse ranges;
- does not import or assume rsc/rso.

The existing scripts/public-synodal-regression.mjs locks:
- 66 books;
- 31,169 verses;
- the corpus ZIP SHA-256;
- a large reference/occurrence coverage baseline;
- same-chapter and cross-chapter range behavior;
- fail-closed behavior for invalid references and unapproved rights metadata.

This is a sound architecture. The mapping mismatch does **not** establish a current production defect in the resolver because the resolver uses the exact source corpus rather than an external mapping.

### 8.5 Required future regression fixtures — if reference mapping changes

Before any future mapping/normalization change, add explicit fixtures for:
- positive: Joshua 24:34–36;
- positive: Proverbs 4:28–29;
- positive: Proverbs 13:14–26;
- Proverbs 18:8: check actual RUSSYN key and verse text; compare with the remapping source's intended passage, not label equality;
- Daniel 3:24–33: check actual RUSSYN keys and text individually; distinguish renumbered verses from additions in the other edition;
- negative-boundary candidate: Daniel 3:34 and a range ending at 90 (outside the observed chapter maximum 33); verify exact keys and resolver behavior before recording executed test evidence.

These proposed fixtures must assert exact returned verse counts and text boundaries after independently verifying the expected keys and edition-specific text. Do not treat the five CrossWire exceptions as five already-adjudicated product tests. They should be tested against the current source corpus, not against a presumed Protestant/Orthodox scheme.

### 8.6 Additional primary sources for the compatibility finding

69. [Copenhagen Alliance VersificationMappings notebook](https://github.com/nida-institute/versification/blob/master/versification-mappings/VersificationMappings.ipynb) — explains that mappedVerses maps from a standard mapping into the org.json base system.
70. [CrossWire canon_synodal.h](https://www.crosswire.org/svn/sword/trunk/include/canon_synodal.h) — full Synodal book order and source notes; its comment says the data were compared against rusbible.ru, BFBS Synodal and a printed 1900 Synodal edition.
71. [CrossWire canon_synodalprot.h](https://www.crosswire.org/svn/sword/trunk/include/canon_synodalprot.h) — exact list of passages removed from the Synodal Protestant system.
72. [CrossWire canon_orthodox.h](https://www.crosswire.org/svn/sword/trunk/include/canon_orthodox.h) — Orthodox system based on LXX with a different book order and selected omissions.
73. [eBible RUSSYN source record](https://ebible.org/find/details.php?id=russyn) — upstream source edition and provenance for the repository's public-domain RUSSYN projection.

### 8.7 Repository evidence inspected

- [Current book registry](https://github.com/FedorMilovanov/gb-is-my-strength/blob/main/data/bible/books.json) — 66-book registry; normal display defaults to Synodal OT and Kassian NT.
- [Public RUSSYN corpus](https://github.com/FedorMilovanov/gb-is-my-strength/blob/main/data/bible/public-domain-russyn.json) — exact 66-book/31,169-verse public reference corpus.
- [Public Synodal resolver](https://github.com/FedorMilovanov/gb-is-my-strength/blob/main/src/lib/public-synodal-reference.mjs) — build-time resolver using actual corpus keys and fail-closed range checks.
- [Public Synodal regression contract](https://github.com/FedorMilovanov/gb-is-my-strength/blob/main/scripts/public-synodal-regression.mjs) — current corpus checksum, reference coverage and range regression checks.

**Decision:** do not replace the current resolver with either rsc or rso. Keep source-key resolution. Any future cross-scheme mapping must be custom, rights-reviewed, and validated against the exact RUSSYN edition, including the five exceptional passage fixtures above.
