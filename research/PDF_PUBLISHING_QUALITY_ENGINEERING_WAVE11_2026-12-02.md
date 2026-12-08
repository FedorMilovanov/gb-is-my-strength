# Door43 Content Validation & Offline Scripture Pack Integrity — Research Wave 11

**Date:** 2026-12-02  
**Scope:** Door43 resource validation, TSV/USFM/Markdown integrity, Resource Container schema compatibility, Catalog v3 metadata, signed offline language packs and pinned translation-resource releases  
**Repository:** `FedorMilovanov/gb-is-my-strength`  
**Status:** research only; no production implementation authorized

## 1. Executive result

Wave 11 adds **88 new, unique reference URLs**. The URLs were normalized and checked against Waves 4–10 and research comments on PR #2408 and PR #2409. Exact URL overlap: **0**.

| Research lane | New references | Engineering value |
|---|---:|---|
| Door43/unfoldingWord content validator | 28 | TSV7/TSV6, USFM, original-language quotation, link, YAML, Markdown and package checks |
| Resource Container specification/schema | 8 | Manifest structure, resource types, linking, UBXF and the current public v0.2 schema |
| Door43 Catalog and API | 13 | Resource discovery, metadata, API versioning and deprecated endpoint avoidance |
| Language Pack v3 specification/client | 19 | Deterministic CBOR segments, CDDL schemas, transfer files, integrity, signature code and conformance tests |
| Language Pack staging implementation | 7 | Current staging worker, offline browser demo, deployment bindings and opt-in tests |
| Cryptographic/format standards | 4 | CBOR, CDDL, DEFLATE and Ed25519 normative references |
| Versioned Door43 resource releases | 9 | Stable TN/TWL/TQ/TA/TW/ULT/UST/UHB/UGNT package versions and coverage evidence |
| **Total** | **88** | |

The wave prioritizes concrete validators, schemas, tests and versioned source artifacts. It does not recommend adopting the Door43 stack as a production dependency; it identifies what can be learned from it and where its current public documentation leaves unresolved compatibility questions.

## 2. Executive findings

### 2.1 uw-content-validation is the strongest newly identified resource-QA reference

The `unfoldingWord/uw-content-validation` library contains reusable JavaScript checks for Door43/unfoldingWord resource packages. Its documented coverage includes:
- USFM Bible content, including original-language text and aligned translation text;
- legacy Translation Notes TSV9;
- new TN2/TQ/SN/SQ TSV7 tables;
- Translation Words Links TSV6;
- Translation Academy/Translation Words/Translation Questions Markdown;
- plain text and YAML manifests;
- links to TA/TW/lexicon resources;
- original-language quotation and occurrence checks;
- Strong's identifiers and lexicon-entry checks;
- book-package consistency.

The result model is useful: checks return a `successList` plus structured `noticeList` entries with priority, repository, filename, book, chapter, verse, row, field, character offset and excerpt. This is more actionable than a single PASS/FAIL string.

**Boundary:** this is a Door43 resource validator, not a general semantic Bible-proofing engine. Its TSV schemas, repository assumptions, original-language sources and remote-link rules must match the exact resource being checked. It does not certify the theological meaning of a translation or the correctness of a Russian Synodal reference.

### 2.2 A fast validation run can silently omit important checks

The validator README documents that setting `disableAllLinkFetchingFlag=true` stops it from fetching linked Translation Academy/Translation Words articles and also skips checks for extra files such as `LICENSE.md`. The README explicitly warns that major errors may remain.

It also documents:
- notices may be duplicated for one underlying mistake;
- false-positive notice types are suppressed by default in demonstrations;
- the caller can reveal disabled notices;
- priority thresholds are configurable and somewhat arbitrary;
- the `cutoffPriorityLevel` feature is only partially implemented;
- disabling lexicon fetching is a separate speed/coverage trade-off.

**Acceptance rule:** a final validator run must record all options, keep required link checks enabled, expose suppressed notices for review, and distinguish “checks executed” from “no notices displayed”. A fast run with link fetching disabled is a partial scan, not a full validation PASS.

### 2.3 The validator's own README lists unfinished checks and known failure modes

The project's README identifies outstanding work and known deficiencies, including:
- keeping up with repositories moving to newer TSV formats;
- differences between Door43-Catalog repositories using legacy Markdown and unfoldingWord repositories using newer TSV;
- incomplete checks for general Markdown and bare links;
- file caching that can return stale content;
- no Scripture Burrito check yet;
- incomplete ULT/UST quote checks inside Translation Academy;
- uncertainty around the distinction between `RepoCheck` and `ResourceContainerCheck`.

This is important: the library is useful, but a green result from its current demonstrations is not a complete resource-package certification. The exact branch/tag, link-fetch mode, cache behavior, suppressed notices and resource type must be recorded.

### 2.4 Manifest validation has a material Resource Container version gap

The validator's `manifest-text-check.js` embeds a copy of the Resource Container v0.2 JSON schema and includes a TODO to load the latest schema dynamically. The public `unfoldingWord/rc-schema` repository and its `rc.schema.json` still identify the schema as Resource Container v0.2.

The separate Door43 Catalog v3 documentation recommends `conformsto=rc2.0` for current translation-app resource formats. However, that same public Catalog documentation includes older `rc0.2` examples, while the public Resource Container docs and schema repository still expose v0.2.

This does **not** prove that every current Door43 resource uses RC2.0, nor that RC2.0 is invalid. It proves that the public materials inspected here do not provide one unambiguous, current, versioned schema contract covering both labels.

**Decision:** do not call the existing validator an RC2.0 validator. Do not silently substitute the v0.2 schema. Before implementing or certifying RC2.0, obtain the normative v2.0 schema/contract and a set of real current resource fixtures, then build independent conformance tests.

### 2.5 Door43 Catalog v3 and DCS solve different problems

The public Resource Catalog is a read/discovery index for published resources. Door43 Content Service (DCS) is the Gitea-based service that hosts repositories and exposes repository operations through its API.

The Catalog v3 documentation contains useful client requirements:
- resource formats may be recorded at either resource level or project level;
- the `format` field is a media-type-like string with parameters such as `type`, `content` and `conformsto`;
- `resources.modified` and `formats.modified` describe different things and must not be compared as if they were the same timestamp;
- `size` is measured in bytes;
- a `signature` URL may be provided for a downloadable format;
- `source_version` and resource `version` must be preserved;
- new keys can be added without incrementing the Catalog API version, so clients must ignore unknown keys rather than reject the entire document.

The documentation also lists deprecated or unavailable APIs:
- translationStudio API v2 is deprecated;
- the old unfoldingWord App Catalog v2 is deprecated in favor of Catalog v3;
- the translationKeyboard API is no longer available.

**Decision:** use Catalog v3 as the resource-discovery contract if a future read-only integration is required. Do not build new code against the deprecated APIs. DCS write endpoints are not needed for a read-only resource audit.

### 2.6 Catalog signatures are metadata until the verifier contract is established

The Catalog documentation exposes a signature URL for downloadable formats, but the page inspected does not define a complete verifier contract: algorithm, key discovery/rotation, signature envelope, canonicalized bytes and failure policy.

A signature field must not be treated as proof merely because a URL exists. A client must know:
- exactly which bytes are signed;
- which algorithm and key identifier are used;
- how trusted public keys are obtained and rotated;
- how the signature is verified;
- how a missing/invalid signature affects installation.

The new Language Pack v3 project contains a much more explicit signature model, but its own spec and implementation status need reconciliation (see below).

### 2.7 Language Pack v3 is a substantial new offline-pack design

The `tc-study` Language Pack v3 specification is a newer design than the old Resource Container v0.2 docs. Its architecture uses:
- deterministic CBOR structures;
- CDDL schemas for catalog, transfer and aligned data;
- compressed segments using raw DEFLATE;
- SHA-256 segment identifiers based on uncompressed body bytes;
- catalogs containing revision, resource/unit metadata, dependencies, source versions and licenses;
- a full/update transfer package (the `.tcpack` extension is still proposed);
- HTTP serving routes for catalogs, segments and complements;
- a client that validates data before installing/activating it;
- Ed25519 publisher-signature code and trusted-key verification.

The design separates a resource's identity from the compressed transport bytes. Recompression can change the stored representation without changing the segment's content identity, provided the uncompressed bytes remain identical.

This is a strong model for reproducible offline distribution, but it is a separate format. Do not conflate Language Pack v3 with Resource Container v0.2, the Catalog's `conformsto=rc2.0` parameter, or Scripture Burrito.

### 2.8 Language Pack v3 has an important spec/implementation status discrepancy

The specification README still states that Phase 3 signatures are not implemented. Yet the same repository contains:
- a `sign.ts` implementation;
- `sign.test.ts` tests;
- a client `verify.ts`;
- an Ed25519 implementation/fallback;
- Python signature tests;
- a staging demo that refers to a trusted publisher key.

This could mean the code exists but the full production protocol/integration phase is not complete. The evidence does not justify choosing one interpretation.

**Decision:** treat the status as unresolved. Before trusting signatures for production installation, require a versioned spec, a complete signed catalog/transfer fixture, a known-key/unknown-key/rotated-key test, tamper tests, downgrade tests, and an end-to-end test against the actual deployed origin.

### 2.9 The Language Pack v3 sample measurements are not full-corpus proof

The v3 spec reports promising size reductions for sample content, including:
- a small es-419 Titus sample reduced from approximately 297 KB to 35 KB;
- an English Psalms sample reduced from approximately 11.1 MB to 1.17 MB;
- common-map plus es-419-map data of approximately 0.73 MB.

However, the same specification states that the current sample is incomplete: 399 of 595 English parts are missing, including Translation Notes/Words Links coverage for several books and front matter.

These numbers demonstrate the encoding approach on selected samples. They do not prove full-Bible completeness, complete linked-resource closure, full multilingual coverage or end-to-end production performance.

### 2.10 The public tc-language-packs site is explicitly staging-only

The `tc-language-packs` README describes a staging Worker, R2 bucket, offline browser demo and a format-3 try page. Its deployment configuration still includes placeholder values such as a KV namespace ID and a Turnstile test key, and the README says production has not been touched.

The staging client test is opt-in and is not part of the default test run. The separate Language Pack client E2E test is also explicitly opt-in. The existence of a staging route and trusted-key demo is not evidence of a production release.

**Decision:** use the project as an active research reference only. Do not point the live Bible Reader or production build at the staging service.

### 2.11 Stable resource release pages expose real coverage differences

The stable release pages reviewed show different checked-book coverage:
- `en_tn` v92: 34 Old Testament + 27 New Testament book packages (61 total); Numbers and Ecclesiastes are first included in this release.
- `en_twl` v92: 34 Old Testament + 27 New Testament book packages (61 total); the same two books are first included.
- `en_tq` v91: 32 Old Testament + 27 New Testament book packages (59 total); Daniel, Amos and Zechariah are first included.
- `en_ult` v91 and `en_ust` v91: 32 Old Testament + 27 New Testament book packages (59 total).

The release pages describe the listed books as those that passed a Book Package consistency check and are included in that release. These lists are coverage evidence for that tagged release; they are not a claim that the resource's intended canon is only 59 or 61 books.

**Decision:** any future resource import needs a per-book coverage manifest. A successful download, valid package or matching resource version is not proof of complete 66-book coverage.

### 2.12 Original-language resource versions must be pinned explicitly

The stable `hbo_uhb` v3.0.0 release states that its Hebrew text matches the Open Source Hebrew Bible except Nehemiah 7:68, places Qere readings in footnotes and Ketiv readings in the main text, and adjusts specific 2 Samuel readings/vocalization to match the Leningrad Codex/OSHB.

The stable `el-x-koine_ugnt` v0.34 release is dated 2023-09-27 and has one commit to master since that release. Its release notes mention a footnote in Matthew 23:14 and restoration of Acts 24:6–8.

These are not interchangeable with another Greek/Hebrew edition simply because they share the same book/chapter/verse reference. A `Quote`/ `OrigQuote` check must pin the exact original-language source version.

### 2.13 Version numbers are resource-specific, not a shared compatibility clock

The release pages inspected include TN/TWL v92, TA/TW/TQ v91, ULT/UST v91, UHB v3.0.0 and UGNT v0.34. Their numbers cannot be compared as if they were versions of one combined product.

Some repository headers show a newer catalog/default branch while the inspected stable release tag remains v91. This is another reason to pin the exact stable tag and commit hash rather than trusting a repository badge or an unqualified “latest” label.

The tC4 help page's bundled ULT/UST v91, UGNT v0.34 and UHB v3.0.0 correspond to the stable source tags inspected here. That is a useful version-pinning pattern, not proof that those resources are complete or suitable replacements for the site's own source corpus.

## 3. Architecture decisions for our stack

### A. Keep the existing source corpus and resolver authoritative

No Door43 resource, validation library or Language Pack should replace the exact RUSSYN/Kassian corpus, current book registry, source-version metadata, rights state or resolver.

The site currently consumes its own source data model. The Door43 tools are useful only where their resource types and contracts match a real requirement.

### B. Treat validation as separate evidence layers

If a future resource-import or source-QA feature is required, keep these checks independent:

1. **Package integrity** — archive structure, manifest, file inventory and checksums.
2. **Schema validity** — exact manifest/schema version, USFM/TSV/Markdown/YAML grammar.
3. **Cross-resource integrity** — `rc://` links, Translation Notes/Words/Academy/lexicon targets.
4. **Scripture reference validity** — book/chapter/verse boundaries against the selected edition.
5. **Textual alignment** — Quote/OrigQuote/Occurrence and word/phrase alignment against pinned UGNT/UHB.
6. **Coverage** — exact list of books, chapters, verses and required resource types.
7. **Rights/provenance** — source version, license, copyright/permissions, attribution and transformation history.
8. **Editorial acceptance** — human decision, unresolved notices and publication approval.

A pass at one layer must not imply a pass at the next.

### C. If using uw-content-validation, pin and run it conservatively

A bounded pilot should:
- pin the exact npm tarball version and source commit separately;
- compare the published package to GitHub master before relying on newer code;
- keep link fetching enabled for the final run;
- show disabled notices and review suppression rules;
- record cache state and source branch/tag;
- include all book-package and resource-level checks required by the target;
- retain raw notices and `successList` in CI artifacts;
- fail on unreviewed errors and keep warnings visible.

Do not use the validator's fast mode as the only release gate. Do not call it a full RC2.0 validator until the schema gap is resolved. Do not treat its current lack of Scripture Burrito checking as a package certification.

### D. Require a normative Resource Container 2.0 contract before implementation

The public v0.2 docs/schema and Catalog v3 `rc2.0` guidance do not provide a single, fully reconciled schema contract in the sources reviewed here.

Before implementing a validator or importer:
- obtain the authoritative RC2.0 specification and schema;
- identify whether the Catalog's `conformsto` parameter refers to a format revision, schema revision or other profile;
- capture current real packages with each supported format value;
- add version-pinned conformance fixtures;
- verify how signatures, dependencies, licenses and media-type parameters are represented.

Do not infer compatibility from similar field names.

### E. Keep Catalog v3 clients forward-compatible

If a future read-only catalog client is needed:
- parse `format` as a media-type plus parameters;
- accept formats at either project or resource level;
- ignore unknown keys but preserve them where practical;
- distinguish translator `resources.modified` from DCS `formats.modified`;
- treat `size` as bytes;
- retain resource version, source version, license and signature URL;
- verify any signature using an explicit algorithm/key contract;
- use exact stable resource tags/commit hashes for downloads;
- avoid the deprecated translationStudio/App Catalog/translationKeyboard APIs.

The public `catalog.json` endpoint returned a gateway error during this research pass, so no complete live catalog snapshot is claimed.

### F. Keep Language Pack v3 as an experimental architecture reference

The design is promising for offline distribution, but before any POC it must demonstrate:
- a versioned and reconciled normative spec;
- complete or explicitly scoped corpus coverage;
- deterministic segment identity and reproducible transfer packages;
- signature verification integrated with the published catalog/transfer path;
- key rotation, revocation and downgrade protection;
- tamper, truncation, replay and partial-update tests;
- a multi-language/multi-book test matrix;
- a production deployment with non-placeholder bindings;
- independently verified licensing and source provenance.

The current staging site and sample dataset do not meet that bar.

### G. Pin resources individually and measure coverage explicitly

For every imported resource, record:
- repository;
- stable tag and commit SHA;
- resource type;
- source corpus/edition;
- manifest version and `conformsto`;
- book coverage;
- source-language dependency versions;
- license and attribution;
- archive digest;
- validation tool version and options.

Do not infer that TN v92, TWL v92, ULT v91 and UGNT v0.34 are one synchronized release. Their version domains are independent.

## 4. Explicit non-actions

- No changes to production Reader/Print source, CSS, JS, workflow or content.
- No new runtime dependency from uw-content-validation, Door43 Catalog, DCS, Resource Container or Language Pack v3.
- No import of Door43 TN/TW/TWL/TQ/TA content into the live site.
- No use of Resource Container v0.2 schema as a substitute for RC2.0.
- No claim that current uw-content-validation fully certifies RC2.0 or Scripture Burrito packages.
- No final PASS from a run with link fetching disabled or suppressed notices unreviewed.
- No assumption that the Catalog signature URL is a verified signature without a complete trust/key contract.
- No production use of the tc-language-packs staging Worker or placeholder Cloudflare bindings.
- No assumption that Language Pack v3 signatures are production-complete while spec and implementation status disagree.
- No use of the v3 sample size measurements as full-Bible performance evidence.
- No assumption that the listed 59/61 book-package counts represent complete canon coverage.
- No source replacement based on UHB/UGNT release tags without an explicit editorial/source decision.
- No AI-generated content or validation score treated as final editorial approval.

## 5. Immediate actions

1. Keep PR #2409 research-only and review Waves 4–11 as one evidence base.
2. Keep the merged D9 production result separate from the research PR.
3. If a Door43 resource is ever proposed for import, first build a per-resource rights/version/coverage matrix and run a read-only validator pilot outside production.
4. Before any RC2.0 implementation, obtain the authoritative schema and prove compatibility against current package fixtures.
5. Before any Language Pack v3 POC, reconcile the spec/signature status and prove full-corpus, multi-language, signed end-to-end behavior.
6. Do not add a dependency or alter the current Bible Reader until a concrete production requirement and acceptance test justify it.

## 6. Reference library — 88 additional unique sources

All 88 URLs below are new relative to Waves 4–10 and the research comments checked for this wave. Legacy specs and deprecated APIs are included to document incompatibilities and prevent accidental adoption, not as current recommendations.

### A. Door43/unfoldingWord content validator — 28

1. [uw-content-validation](https://github.com/unfoldingWord/uw-content-validation) — repository.
2. [README](https://github.com/unfoldingWord/uw-content-validation/blob/master/README.md) — resource types, checks, public API and warning semantics.
3. [package.json](https://github.com/unfoldingWord/uw-content-validation/blob/master/package.json) — package version, Node engine and dependencies.
4. [MIT License](https://github.com/unfoldingWord/uw-content-validation/blob/master/LICENSE) — code license.
5. [CHANGELOG](https://github.com/unfoldingWord/uw-content-validation/blob/master/CHANGELOG.md) — unreleased changes and last versioned entry.
6. [npm package](https://www.npmjs.com/package/uw-content-validation) — published package artifact/version.
7. [Styleguidist documentation](https://content-validation.netlify.app/) — live demos and interactive check documentation.
8. [wrapper.js](https://github.com/unfoldingWord/uw-content-validation/blob/master/src/core/wrapper.js) — public entry points and notice suppression behavior.
9. [notes-tsv7-table-check.js](https://github.com/unfoldingWord/uw-content-validation/blob/master/src/core/notes-tsv7-table-check.js) — TN TSV7 table-level validation.
10. [notes-tsv7-row-check.js](https://github.com/unfoldingWord/uw-content-validation/blob/master/src/core/notes-tsv7-row-check.js) — per-row TN TSV7 checks.
11. [questions-tsv7-table-check.js](https://github.com/unfoldingWord/uw-content-validation/blob/master/src/core/questions-tsv7-table-check.js) — TQ/SQ TSV7 validation.
12. [twl-tsv6-table-check.js](https://github.com/unfoldingWord/uw-content-validation/blob/master/src/core/twl-tsv6-table-check.js) — six-column Translation Words Links validation.
13. [notes-links-check.js](https://github.com/unfoldingWord/uw-content-validation/blob/master/src/core/notes-links-check.js) — rc:// link, TA/TW article and lexicon integrity.
14. [orig-quote-check.js](https://github.com/unfoldingWord/uw-content-validation/blob/master/src/core/orig-quote-check.js) — Quote/OrigQuote and occurrence checks against UHB/UGNT.
15. [usfm-text-check.js](https://github.com/unfoldingWord/uw-content-validation/blob/master/src/core/usfm-text-check.js) — USFM text/marker checks.
16. [usfm-js-check.js](https://github.com/unfoldingWord/uw-content-validation/blob/master/src/core/usfm-js-check.js) — independent parser-based validation.
17. [BCS-usfm-grammar-check.js](https://github.com/unfoldingWord/uw-content-validation/blob/master/src/core/BCS-usfm-grammar-check.js) — grammar-based USFM validation.
18. [manifest-text-check.js](https://github.com/unfoldingWord/uw-content-validation/blob/master/src/core/manifest-text-check.js) — YAML manifest validation and embedded RC schema.
19. [yaml-text-check.js](https://github.com/unfoldingWord/uw-content-validation/blob/master/src/core/yaml-text-check.js) — YAML syntax/content validation.
20. [markdown-text-check.js](https://github.com/unfoldingWord/uw-content-validation/blob/master/src/core/markdown-text-check.js) — Markdown article structure and field validation.
21. [ta-reference-check.js](https://github.com/unfoldingWord/uw-content-validation/blob/master/src/core/ta-reference-check.js) — Translation Academy support-reference validation.
22. [strongs-field-check.js](https://github.com/unfoldingWord/uw-content-validation/blob/master/src/core/strongs-field-check.js) — Strong's-number validation.
23. [lexicon-file-contents-check.js](https://github.com/unfoldingWord/uw-content-validation/blob/master/src/core/lexicon-file-contents-check.js) — linked lexicon-entry checks.
24. [tn-tsv7-table-row-check.test.js](https://github.com/unfoldingWord/uw-content-validation/blob/master/src/__tests__/tn-tsv7-table-row-check.test.js) — TN TSV7 regression fixtures.
25. [usfm-text-check.test.js](https://github.com/unfoldingWord/uw-content-validation/blob/master/src/__tests__/usfm-text-check.test.js) — USFM validator regression tests.
26. [book-package-check.test.js](https://github.com/unfoldingWord/uw-content-validation/blob/master/src/__tests__/book-package-check.test.js) — whole-book package consistency tests.
27. [wrapper.test.js](https://github.com/unfoldingWord/uw-content-validation/blob/master/src/__tests__/wrapper.test.js) — wrapper/notice-processing tests.
28. [GitHub Actions test workflow](https://github.com/unfoldingWord/uw-content-validation/blob/master/.github/workflows/test.yml) — automated test workflow.

### B. Resource Container specification and schema — 8

29. [Resource Container documentation](https://resource-container.readthedocs.io/en/latest/) — legacy v0.2 specification.
30. [Manifest](https://resource-container.readthedocs.io/en/latest/manifest.html) — metadata, source, relations, rights and version fields.
31. [Container types](https://resource-container.readthedocs.io/en/latest/container_types.html) — book, help, dictionary, manual and bundle types.
32. [Linking](https://resource-container.readthedocs.io/en/latest/linking.html) — rc:// URI resolution and linked-resource rules.
33. [UBXF](https://resource-container.readthedocs.io/en/latest/ubxf.html) — unfoldingWord Bible interchange/alignment format.
34. [rc-schema repository](https://github.com/unfoldingWord/rc-schema) — public JSON Schema repository.
35. [rc.schema.json](https://github.com/unfoldingWord/rc-schema/blob/master/rc.schema.json) — exact Resource Container v0.2 schema.
36. [rc-schema README](https://github.com/unfoldingWord/rc-schema/blob/master/README.md) — identifies the schema as Resource Container v0.2.

### C. Door43 Catalog and APIs — 13

37. [API Information](https://api-info.readthedocs.io/en/latest/) — current/deprecated endpoint index.
38. [DCS API](https://api-info.readthedocs.io/en/latest/dcs.html) — Door43 Content Service and Swagger entry points.
39. [Door43 Resource Catalog v3](https://api-info.readthedocs.io/en/latest/door43.html) — published resources, format metadata and forward-compatible fields.
40. [translationDatabase API](https://api-info.readthedocs.io/en/latest/td.html) — legacy language-name endpoints and IETF code fields.
41. [translationStudio API v2](https://api-info.readthedocs.io/en/latest/ts.html) — explicitly deprecated.
42. [unfoldingWord App Catalog v2](https://api-info.readthedocs.io/en/latest/uw.html) — explicitly deprecated in favor of Catalog v3.
43. [translationKeyboard API](https://api-info.readthedocs.io/en/latest/tk.html) — endpoint marked no longer available.
44. [Catalog v3 JSON endpoint](https://api.door43.org/v3/catalog.json) — public resource catalog.
45. [Catalog subject index](https://api.door43.org/v3/subjects/index.json) — subject index endpoint.
46. [Catalog pivoted subjects](https://api.door43.org/v3/subjects/pivoted.json) — pivoted subject endpoint.
47. [DCS Swagger](https://git.door43.org/api/swagger) — Gitea API contract.
48. [Door43-Catalog repository](https://git.door43.org/Door43-Catalog) — published catalog data.
49. [Door43 Catalog issue queue](https://github.com/unfoldingWord-dev/d43-catalog/issues) — catalog metadata/data issue reporting.

### D. Language Pack v3 specification and client — 19

50. [language-pack-v3 README](https://github.com/unfoldingWord/tc-study/blob/master/packages/language-pack-v3/README.md) — builders/readers and sample-data licensing boundary.
51. [language-pack-v3 package.json](https://github.com/unfoldingWord/tc-study/blob/master/packages/language-pack-v3/package.json) — package version 0.1.0 and MIT code license.
52. [Specification README](https://github.com/unfoldingWord/tc-study/blob/master/packages/language-pack-v3/spec/README.md) — phase status, design and corpus limitations.
53. [Container format](https://github.com/unfoldingWord/tc-study/blob/master/packages/language-pack-v3/spec/container.md) — CBOR header/body, raw DEFLATE and SHA-256 segment identity.
54. [Catalog format](https://github.com/unfoldingWord/tc-study/blob/master/packages/language-pack-v3/spec/catalog.md) — revisions, dependencies, licenses, units and signatures.
55. [Transfer file](https://github.com/unfoldingWord/tc-study/blob/master/packages/language-pack-v3/spec/transfer.md) — full/update .tcpack structure and validation order.
56. [Serving contract](https://github.com/unfoldingWord/tc-study/blob/master/packages/language-pack-v3/spec/serving.md) — HTTP routes, BCP 47 aliases and immutable segment IDs.
57. [Counts](https://github.com/unfoldingWord/tc-study/blob/master/packages/language-pack-v3/spec/counts.md) — encoded column/table size and consistency rules.
58. [Catalog CDDL](https://github.com/unfoldingWord/tc-study/blob/master/packages/language-pack-v3/spec/cddl/catalog.cddl) — machine-readable catalog schema.
59. [Transfer CDDL](https://github.com/unfoldingWord/tc-study/blob/master/packages/language-pack-v3/spec/cddl/transfer.cddl) — machine-readable transfer schema.
60. [Aligned CDDL](https://github.com/unfoldingWord/tc-study/blob/master/packages/language-pack-v3/spec/cddl/aligned.cddl) — machine-readable aligned-phrase index schema.
61. [Conformance test](https://github.com/unfoldingWord/tc-study/blob/master/packages/language-pack-v3/src/conformance.test.ts) — TypeScript reader against frozen format fixtures.
62. [Signing implementation](https://github.com/unfoldingWord/tc-study/blob/master/packages/language-pack-v3/src/sign.ts) — catalog signature code.
63. [Signing tests](https://github.com/unfoldingWord/tc-study/blob/master/packages/language-pack-v3/src/sign.test.ts) — signature regression tests.
64. [Client verify.ts](https://github.com/unfoldingWord/tc-study/blob/master/packages/language-pack-client/src/verify.ts) — trusted publisher keys, signature and downgrade checks.
65. [Client Ed25519](https://github.com/unfoldingWord/tc-study/blob/master/packages/language-pack-client/src/ed25519.ts) — WebCrypto and strict fallback implementation.
66. [Client install.ts](https://github.com/unfoldingWord/tc-study/blob/master/packages/language-pack-client/src/install.ts) — download, validate and activate units.
67. [Staging E2E test](https://github.com/unfoldingWord/tc-study/blob/master/packages/language-pack-client/src/staging.e2e.test.ts) — opt-in revision 1→2 refresh test, not part of default CI.
68. [Python reader signature tests](https://github.com/unfoldingWord/tc-study/blob/master/packages/language-pack-v3/spec/reader-py/test_signatures.py) — cross-language format/signature verification.

### E. Language Pack staging implementation — 7

69. [tc-language-packs](https://github.com/unfoldingWord/tc-language-packs) — developer site and staging pack/catalog demo.
70. [README](https://github.com/unfoldingWord/tc-language-packs/blob/main/README.md) — staging-only status, offline demo, placeholder bindings and deployment gates.
71. [wrangler.jsonc](https://github.com/unfoldingWord/tc-language-packs/blob/main/wrangler.jsonc) — staging R2/KV/service bindings and test configuration.
72. [Worker staging route](https://github.com/unfoldingWord/tc-language-packs/blob/main/src/worker/staging.ts) — staging origin and pack-serving behavior.
73. [Worker language catalog route](https://github.com/unfoldingWord/tc-language-packs/blob/main/src/worker/languages.ts) — language catalog endpoint.
74. [Format 3 try page](https://github.com/unfoldingWord/tc-language-packs/blob/main/public/format-3/try/index.html) — browser IndexedDB install and trusted-key demo.
75. [Staging Worker tests](https://github.com/unfoldingWord/tc-language-packs/blob/main/test/worker/staging.test.ts) — local staging route regression tests.

### F. Cryptographic and format standards — 4

76. [RFC 8949 — CBOR](https://www.rfc-editor.org/rfc/rfc8949.html) — Concise Binary Object Representation.
77. [RFC 8610 — CDDL](https://www.rfc-editor.org/rfc/rfc8610.html) — Concise Data Definition Language.
78. [RFC 1951 — DEFLATE](https://www.rfc-editor.org/rfc/rfc1951.html) — compressed data format.
79. [RFC 8032 — Ed25519](https://www.rfc-editor.org/rfc/rfc8032.html) — Edwards-Curve Digital Signature Algorithm.

### G. Versioned Door43 resource releases — 9

80. [en_tn v92](https://git.door43.org/unfoldingWord/en_tn/releases/tag/v92) — stable release; 34 OT and 27 NT book packages passed consistency checks.
81. [en_twl v92](https://git.door43.org/unfoldingWord/en_twl/releases/tag/v92) — stable release; 34 OT and 27 NT book packages passed consistency checks.
82. [en_tq v91](https://git.door43.org/unfoldingWord/en_tq/releases/tag/v91) — stable release; 32 OT and 27 NT checked book packages.
83. [en_ult v91](https://git.door43.org/unfoldingWord/en_ult/releases/tag/v91) — stable release and checked book-package coverage.
84. [en_ust v91](https://git.door43.org/unfoldingWord/en_ust/releases/tag/v91) — stable release and checked book-package coverage.
85. [en_ta v91](https://git.door43.org/unfoldingWord/en_ta/releases/tag/v91) — stable release with dated A4/Letter PDF and source packages.
86. [en_tw v91](https://git.door43.org/unfoldingWord/en_tw/releases/tag/v91) — stable release with dated A4/Letter PDF and source packages.
87. [hbo_uhb v3.0.0](https://git.door43.org/unfoldingWord/hbo_uhb/releases/tag/v3.0.0) — OSHB parity, Qere/Ketiv policy and Leningrad Codex readings.
88. [el-x-koine_ugnt v0.34](https://git.door43.org/unfoldingWord/el-x-koine_ugnt/releases/tag/v0.34) — stable release dated 2023-09-27; one commit since release.

## 7. Source/status notes

- The validator code and package are MIT-licensed, but the text/resources being validated have independent rights and attribution conditions.
- The npm package manifest reports version 3.2.2. The repository master branch has newer source activity than the last npm publish observed in this research; pin the npm tarball and Git commit separately.
- The CHANGELOG's last versioned release entry is older than the package manifest version. Treat the changelog as incomplete release provenance.
- The validator's README documents known limitations, including disabled link checks, suppressed notices, stale caching, incomplete Markdown/bare-link checks, missing Scripture Burrito checking and incomplete ULT/UST quote checks in TA.
- `disableAllLinkFetchingFlag` skips linked-article existence checks and extra-file checks such as `LICENSE.md`; a run with this flag enabled is not a full package audit.
- The validator's `manifest-text-check` uses an embedded RC v0.2 schema copy and has a TODO to load a newer schema dynamically.
- The public RC documentation and schema repository inspected here are v0.2. Catalog v3 recommends `conformsto=rc2.0` for current translation-app formats, but its examples include RC0.2. The exact RC2.0 normative schema/contract remains unresolved in this research.
- Catalog v3 clients must tolerate unknown keys and format placement at project/resource level. Resource and format modification timestamps are different meanings.
- The Catalog JSON endpoint returned a gateway error during this research pass; no complete live catalog snapshot is claimed.
- translationStudio v2 and the old App Catalog v2 are deprecated; translationKeyboard API is no longer available.
- Language Pack v3 uses a separate CBOR/segment/transfer model; it is not the same format as Resource Container 0.2 or Scripture Burrito.
- Language Pack v3 package code is MIT; sample content/data has separate CC BY-SA 4.0 conditions. Do not treat the code license as a license for all packaged texts.
- The v3 spec's status text says Phase 3 signatures are not implemented, while the repository contains signing/verification code and tests. The staging demo uses a trusted key. This mismatch needs an owner-confirmed status before relying on signatures.
- The v3 client staging E2E test is opt-in and not part of the default CI. The current tc-language-packs site is staging-only and its deployment configuration includes placeholder values.
- The v3 sample corpus is incomplete (399 of 595 English parts absent, plus missing linked-resource coverage); reported size reductions are sample measurements, not full-Bible proof.
- `.tcpack` is still a proposed extension in the spec.
- `en_tn`/TWL v92 checked 61 book packages; TQ/ULT/UST v91 checked 59. These are release-specific checked package lists, not complete canon declarations.
- Repository header/catalog branch versions can be newer than the stable release tag displayed on a release page. Pin the exact stable tag and commit.
- UHB v3.0.0 explicitly changes Qere/Ketiv placement and aligns to OSHB except Nehemiah 7:68; UGNT v0.34's stable release is from 2023-09-27.
- Resource versions are independent; do not compare TN v92, TWL v92, ULT v91, UHB v3.0.0 and UGNT v0.34 as one shared version sequence.

**Final decision:** Wave 11 identifies a strong optional validation library and a promising experimental offline-pack architecture, but also exposes an RC2.0 schema gap, validator coverage limitations and staging/signature readiness issues. The production Reader and exact source resolver remain unchanged.
