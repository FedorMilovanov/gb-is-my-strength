# PDF Publishing & Quality Engineering — Research Wave 8

**Date:** 2026-12-02  
**Scope:** reproducible publishing builds, artifact provenance, cross-browser print tests, PDF pixel regression and release evidence  
**Repository:** `FedorMilovanov/gb-is-my-strength`  
**Status:** research only; no production implementation authorized

## 1. Executive result

Wave 8 adds **67 new, unique primary-source URLs**. The links were normalized and checked against Waves 4–7 and the research comments on PR #2408 and PR #2409. Exact URL overlap: **0**.

| Research lane | New sources | Engineering value |
|---|---:|---|
| Reproducible builds and artifact comparison | 19 | Identify build nondeterminism, compare binary/PDF artifacts and record the actual build environment |
| Provenance and supply-chain attestations | 21 | Bind release artifacts to source revisions, build workflows, toolchain inputs and verified attestations |
| Browser/CSS regression testing | 17 | Build minimal reference tests for layout, pagination, line breaking and cross-browser behavior |
| PDF renderer regression and visual comparison | 10 | Compare output pages across renderer versions and independent PDF engines |
| **Total** | **67** | |

The wave deliberately avoids another catalogue of renderers. It focuses on how to prove that a publication artifact was built from the intended source and that a layout change did not silently damage the final pages.

## 2. Executive findings

### 2.1 Reproducible build means bit-for-bit identity under a defined environment

The Reproducible Builds definition is precise: the same source, build environment and build instructions should allow an independent party to recreate bit-for-bit identical specified artifacts.

That definition has an important consequence for book/PDF builds: first define which environment inputs are part of the build contract. These can include:
- renderer and dependency versions;
- fonts and font-subsetting configuration;
- locale and character encoding;
- timezone and timestamp policy;
- stable ordering of files and content inputs;
- build path and generated metadata;
- configuration flags and source revision.

The project should not claim a build is reproducible merely because two runs have the same page count or look similar. Conversely, if the renderer embeds timestamps, random IDs or platform-specific metadata, byte-level identity may require explicit support from that renderer.

### 2.2 SOURCE_DATE_EPOCH is useful only when the build tools actually honor it

The SOURCE_DATE_EPOCH specification defines a deterministic timestamp to replace build-time "now" values. Reproducible Builds documentation also explains how locale, timezone, filesystem ordering and archive metadata create nondeterministic outputs.

For publication pipelines this matters because:
- timestamps in PDF metadata may vary;
- generated ZIP packages may differ because of file order or mtime;
- sorting source files can vary by locale;
- timezone-dependent date strings can change;
- absolute build paths can leak into generated artifacts.

**Boundary:** do not set SOURCE_DATE_EPOCH and assume the PDF renderer respects it. Verify the resulting metadata and compare output bytes. If the renderer does not support deterministic IDs/timestamps, record that limitation and use semantic/visual regression rather than making a false bit-reproducibility claim.

### 2.3 diffoscope is a strong diagnostic for structural/binary differences, not a visual PDF proof

diffoscope recursively unpacks and compares many formats, including PDFs, and produces text/HTML reports that explain why two artifacts differ. It can reveal embedded timestamps, changed metadata, reordered objects, different compression streams or changed resources.

It does **not** answer whether the PDF visually renders correctly. Use it as the structural layer in a three-part comparison:
1. byte hash — are the files identical?
2. structural/text comparison — what changed inside the PDF?
3. rendered page comparison — did the visible output change, and is that change acceptable?

diffoscope 340 was released on 27 November 2026 and is current in this research snapshot.

### 2.4 reprotest is useful for discovering environmental nondeterminism

reprotest builds the same source in multiple environments while varying factors such as build path, file order, locale and hostname. This is a way to discover hidden dependencies rather than guessing which environment variable might be responsible.

For a PDF build, a narrow pilot could vary:
- checkout path;
- locale (including `C.UTF-8` versus a project locale);
- timezone (UTC versus another timezone);
- source-file enumeration order;
- build timestamp;
- runner image or OS only after the fixed-environment baseline is stable.

If outputs differ, the first task is to identify whether the difference is harmless metadata, a real text/layout change, or a renderer/platform difference.

### 2.5 SLSA v1.2 and in-toto define provenance for release artifacts

SLSA v1.2 has separate Build and Source tracks. Its Build track levels distinguish:
- provenance exists;
- provenance is authenticated by a hosted build platform;
- the build platform is hardened against tenant tampering.

Its provenance identifies the builder, build definition, resolved dependencies and output artifacts. The in-toto Attestation Framework binds a subject artifact (identified by digest) to a typed predicate, wrapped in an authenticated envelope/bundle.

This is appropriate when publishing a release artifact that other people download and need to verify. It is not necessary to generate an attestation for every intermediate test PDF or every single documentation file.

### 2.6 GitHub Artifact Attestations are not a security guarantee by themselves

GitHub's documentation makes two important qualifications:
- an attestation links an artifact to its source and build instructions; it does not prove that the artifact is safe or correct;
- an attestation must be verified and evaluated against an explicit policy to provide assurance.

The documentation recommends signing release software, downloadable binaries/packages or manifests containing hashes of detailed contents. It discourages signing frequent test builds and individual files such as documentation files or embedded images.

Availability is plan/visibility-dependent: public repositories can use the current GitHub plans described in the documentation; private/internal repositories require GitHub Enterprise Cloud for artifact attestations.

### 2.7 GitHub Actions dependency lockfiles are stronger than tag-only action references, but plan-gated

GitHub's workflow dependency lockfile records verified commit SHAs for actions, including transitive action dependencies, and verifies repository identity at runtime. GitHub documents this as stronger than pinning only the top-level action tag.

However, the lockfile feature is documented as GitHub Enterprise Cloud-only. For repositories that cannot use it, GitHub still recommends pinning third-party actions to full commit SHAs and verifying that each SHA belongs to the intended upstream repository.

This is a security reference, not an instruction to rewrite the project's workflows in this research PR. Existing action pins and repository policies must be inspected before any change.

### 2.8 WPT print reftests provide a concrete page-by-page rendering test model

The Web Platform Tests documentation describes print reftests that render paginated output and compare each page against a reference image. It also supports:
- selected page ranges;
- per-page fuzzy matching;
- reference pages written without using the feature under test.

This is an unusually strong pattern for book layout regressions: one small HTML/CSS test file plus an intentionally simple reference output.

But there are two caveats:
- WPT's default print-reftest page box is 5 × 3 inches with 0.5-inch margins, not A4/Letter. A project test harness must set its own explicit page size and margins.
- W3C's official CSS test-suite status page still lists CSS Paged Media Level 3 as **Pre-Alpha**. Do not claim that a complete, mature upstream paged-media test suite already exists.

### 2.9 Browser standards tests and project-specific book tests serve different purposes

WPT tests whether browser implementations agree with a web-platform specification. It is useful for identifying engine bugs and interop differences.

A project-specific publication test must instead assert the requirements of our actual book:
- exact A4/Letter page geometry;
- page count and page boundaries;
- running heads and folios;
- verse/paragraph/note integrity;
- widow/orphan rules;
- footnote runover;
- tables and poetry;
- source text extraction and reading order.

WPT is not a replacement for the project's own expected pages and golden fixtures.

### 2.10 PDFium and PDF.js show how serious renderers test rendering changes

PDFium recommends adding a pixel test when a change affects rendering. Its test harness stores a minimal PDF fixture and expected raster output. It also cautions that some pixel tests can differ due to fonts/platforms and says the bot environment is the reliable comparison baseline.

PDF.js has unit, font, integration and reference tests. Its reference tests compare rendered PDF snapshots; separate text-layer and annotation-layer tests catch defects that a page screenshot alone may miss.

The PDF.js comparator is an exploratory multi-engine harness comparing PDF.js against Poppler/Cairo, PDFium, MuPDF, PDFBox, Ghostscript and Xpdf with multiple image-diff algorithms. It is useful for triage and interoperability research, not a universal visual oracle.

### 2.11 Visual diff metrics must be controlled, not interpreted as absolute truth

ImageMagick Compare can produce a difference map and metrics such as RMSE and PSNR. These are useful measurements, but:
- anti-aliasing changes can create pixel differences without a meaningful layout defect;
- font substitution and rasterizer versions can change pixels;
- a small localized difference can matter more than a large low-contrast difference;
- global thresholds can hide a missing glyph or a shifted footnote.

Use a fixed renderer, fixed fonts, fixed DPI, fixed color space and fixed crop for baseline comparisons. Add a small allowed tolerance only where the source of the noise is understood. Human inspection remains required for high-impact pages.

## 3. Recommended publication proof model

A publication release should have independent evidence layers:

| Layer | Evidence | What it proves |
|---|---|---|
| Source identity | repository commit, content manifest, source checksums | Which source revision was used |
| Build identity | renderer, fonts, dependencies, locale, timezone, flags | Which controlled build environment produced the output |
| Artifact identity | SHA-256 digest, PDF metadata, package manifest | Which exact output file is under review |
| Structural proof | diffoscope, PDF validation, text extraction, page tree/metadata checks | What changed inside the PDF and whether structural invariants hold |
| Visual proof | page-by-page raster comparison and screenshot review | Whether visible pages changed and whether those changes are acceptable |
| Provenance proof | SLSA/in-toto/GitHub attestation, when releasing a distributable artifact | Which trusted build platform/source produced the artifact |
| Human acceptance | reviewer, date, exact artifact digest, recorded exceptions | Who accepted the final publication and what they actually inspected |

These layers are complementary. A passing signature/attestation does not prove the text is correct. A passing PDF validator does not prove visual quality. A pixel-perfect image does not prove the PDF has selectable/searchable text or accessible structure.

## 4. Proposed post-D9 test architecture

This is a proposal for a future, isolated QA pilot — not an instruction to change the current production engine.

### A. Small synthetic print fixtures

Create a handful of source fixtures with explicit expected outcomes:
- one-page and multi-page A4;
- one page with long footnotes and note runover;
- long headings and running heads;
- tables spanning pages;
- poetry and indented lines;
- Greek/Hebrew text with combining marks;
- intentional widow/orphan and forced-break cases;
- blank/empty and near-empty pages.

Every fixture should specify the exact browser/engine version, fonts, page size, margins, DPI and expected page range.

### B. Three-stage PDF regression

For each baseline/candidate pair:
1. compute SHA-256 and compare byte identity;
2. run structural/text comparison (diffoscope plus the project's existing PDF checks);
3. rasterize at a pinned DPI and compare page-by-page.

If stage 1 differs but stage 2/3 are identical, investigate metadata/timestamps/IDs. If stage 2 differs but stage 3 is identical, inspect internal PDF structure/text extraction. If stage 3 differs, inspect the affected page and determine whether the change is intended.

### C. Cross-engine proof

Use Chromium/PDFium as the primary production path if that remains the actual deployment target. Use an independent renderer only as a secondary compatibility signal. Do not fail a release solely because two different renderers produce small anti-aliasing differences.

### D. Reproducibility experiment

Before claiming byte-for-byte reproducibility:
- pin the renderer and dependencies;
- use a fixed source commit;
- set/verify timestamps and locale;
- use stable file ordering;
- build twice in the same environment;
- rebuild from a second checkout path;
- compare outputs and inspect any differences.

Only expand to different OS/runner images after the same-environment test is deterministic.

### E. Release attestation

If a distributable package or final publication artifact is released publicly, consider an attestation that binds:
- source commit;
- build workflow identity;
- toolchain and dependency versions;
- artifact digest;
- build invocation/parameters.

Verify the attestation after generation. Do not sign every test run or claim that an attestation certifies editorial correctness.

## 5. Explicit non-actions

- No changes to production Reader Print source, CSS, JS, workflow or content.
- No new runtime dependency from diffoscope, reprotest, SLSA, in-toto, Sigstore, WPT, PDFium, PDF.js comparator, diff-pdf, visualpdfdiff or ImageMagick.
- No attempt to force byte-for-byte PDF identity until the renderer's timestamp/ID behavior is measured.
- No adoption of the draft BUILD_PATH_PREFIX_MAP proposal as a production standard.
- No GitHub Actions lockfile migration without confirming plan availability, existing action pins and repository policy.
- No signing of every CI test PDF or individual documentation file.
- No automatic acceptance of a pixel-diff metric without human review.
- No use of the WPT CSS Paged Media suite as a mature, complete conformance oracle.
- No replacement of the project's exact A4/Letter fixtures with WPT's default 5 × 3-inch print-reftest page box.
- No adoption of inactive diff-pdf as a core dependency.

## 6. Immediate actions

1. Keep PR #2409 research-only and review Waves 4–8 as one evidence base.
2. Keep the merged D9 production result separate from the research PR.
3. If another print regression occurs, create a minimal PDF/HTML fixture before changing layout code.
4. Add a page-by-page raster proof only when a specific rendering regression needs it; pin renderer, font and DPI.
5. For a final downloadable publication/package, consider a manifest plus SHA-256 first; add SLSA/GitHub attestation only if there is a real distribution/verification need.
6. Do not add a new build-system feature until an actual nondeterministic artifact difference has been reproduced and attributed.

## 7. Reference library — 67 additional unique sources

All 67 URLs below are new relative to Waves 4–7 and the research comments checked for this wave. Version and status labels are intentional. Inactive projects and draft specifications are included only as comparison/monitoring references, not as production recommendations.

### A. Reproducible builds and artifact comparison — 19

1. [Reproducible Builds — Definition](https://reproducible-builds.org/docs/definition/) — formal definition of byte-identical builds under a defined environment.
2. [Reproducible Builds — Documentation](https://reproducible-builds.org/docs/) — complete guidance for deterministic build inputs/outputs.
3. [SOURCE_DATE_EPOCH](https://reproducible-builds.org/specs/source-date-epoch/) — timestamp normalization specification.
4. [Timestamps](https://reproducible-builds.org/docs/timestamps/) — handling volatile date/time values.
5. [Locales](https://reproducible-builds.org/docs/locales/) — deterministic encoding and sort order.
6. [Timezones](https://reproducible-builds.org/docs/timezones/) — timezone-independent build metadata.
7. [Stable Inputs](https://reproducible-builds.org/docs/stable-inputs/) — stable file ordering and locale-independent sorting.
8. [Archive Metadata](https://reproducible-builds.org/docs/archives/) — archive member timestamps, owners, groups, permissions and ordering.
9. [Deterministic Build Systems](https://reproducible-builds.org/docs/deterministic-build-systems/) — stable inputs, outputs and minimized environmental influence.
10. [Recording the Build Environment](https://reproducible-builds.org/docs/recording/) — separate buildinfo artifact describing the environment.
11. [Cryptographic Checksums](https://reproducible-builds.org/docs/checksums/) — byte-level verification of independent builds.
12. [Adding Build Variance](https://reproducible-builds.org/docs/adding-build-variance/) — use reprotest to discover nondeterministic environmental inputs.
13. [Reproducible Builds Tools](https://reproducible-builds.org/tools/) — authoritative index of comparison and reproducibility tools.
14. [Commandments of Reproducible Builds](https://reproducible-builds.org/docs/commandments/) — concise checklist for nondeterministic inputs.
15. [System Images](https://reproducible-builds.org/docs/system-images/) — filesystem metadata and timestamp pitfalls.
16. [BUILD_PATH_PREFIX_MAP](https://reproducible-builds.org/specs/build-path-prefix-map/) — draft path-reproducibility proposal; do not treat as stable.
17. [diffoscope](https://diffoscope.org/) — recursive structural comparison of PDFs, archives and many other formats.
18. [diffoscope Releases](https://salsa.debian.org/reproducible-builds/diffoscope/-/releases) — versioned releases; 340 was current on 27 November 2026.
19. [reprotest](https://github.com/reproducible-builds/reprotest) — automated rebuild under varied environment conditions.

### B. Provenance and supply-chain attestations — 21

20. [SLSA v1.2](https://slsa.dev/spec/v1.2/) — approved current specification.
21. [SLSA Tracks](https://slsa.dev/spec/v1.2/tracks) — separate Build and Source trust models.
22. [SLSA Build Track Basics](https://slsa.dev/spec/v1.2/build-track-basics) — Build L0–L3 levels and guarantees.
23. [SLSA Build Requirements](https://slsa.dev/spec/v1.2/build-requirements) — completeness, authenticity and accuracy of provenance.
24. [SLSA Build Provenance](https://slsa.dev/spec/v1.2/build-provenance) — predicate describing the builder, build definition, inputs and outputs.
25. [SLSA Source Requirements](https://slsa.dev/spec/v1.2/source-requirements) — source revision history and source provenance.
26. [SLSA Provenance Model](https://slsa.dev/spec/v1.2/provenance) — source and build provenance concepts.
27. [SLSA Requirements Index](https://slsa.dev/spec/v1.2/requirements) — build/source requirement entry point.
28. [in-toto Attestation Framework v1.2](https://github.com/in-toto/attestation/blob/main/spec/README.md) — envelope, statement, predicate and bundle model.
29. [in-toto Statement v1](https://github.com/in-toto/attestation/blob/main/spec/v1/statement.md) — binds immutable subject digests to typed predicates.
30. [in-toto Predicate v1](https://github.com/in-toto/attestation/blob/main/spec/v1/predicate.md) — typed metadata about an attested artifact.
31. [in-toto Attestation Releases](https://github.com/in-toto/attestation/releases) — versioned framework releases; v1.2.0 is current in this snapshot.
32. [Sigstore — Verify Signatures](https://docs.sigstore.dev/cosign/verifying/verify/) — signature and transparency-log verification.
33. [Sigstore — Verify in-toto Attestations](https://docs.sigstore.dev/cosign/verifying/attestation/) — verify attestation predicates.
34. [GitHub Artifact Attestations](https://docs.github.com/en/actions/concepts/security/artifact-attestations) — trust model and limits.
35. [GitHub — Generate Artifact Attestations](https://docs.github.com/en/actions/how-tos/secure-your-work/use-artifact-attestations/use-artifact-attestations) — workflow generation and verification.
36. [actions/attest](https://github.com/actions/attest) — GitHub Actions for signed in-toto attestations.
37. [Workflow Dependency Lockfiles](https://docs.github.com/en/actions/concepts/security/workflow-dependency-lockfiles) — verified commits for direct/transitive action dependencies.
38. [Locking Workflow Dependencies](https://docs.github.com/en/actions/how-tos/secure-your-work/lock-workflow-dependencies) — lockfile creation and maintenance; Enterprise Cloud availability caveat applies.
39. [GitHub Actions Secure Use](https://docs.github.com/en/actions/reference/security/secure-use) — full-SHA pinning and action-source verification.
40. [GitHub — Verify Artifact Attestations](https://docs.github.com/en/actions/how-tos/secure-your-work/use-artifact-attestations) — online/offline verification and lifecycle.

### C. Browser/CSS regression testing — 17

41. [Web Platform Tests](https://github.com/web-platform-tests/wpt) — official cross-browser standards test suite.
42. [WPT Writing Tests](https://web-platform-tests.org/writing-tests/) — test type selection and authoring guidance.
43. [WPT Reftests](https://web-platform-tests.org/writing-tests/reftests.html) — pixel-identical rendering assertions and fuzzy thresholds.
44. [WPT Print Reftests](https://web-platform-tests.org/writing-tests/print-reftests.html) — page-by-page paginated rendering comparisons.
45. [WPT Rendering Test Guidelines](https://web-platform-tests.org/writing-tests/rendering.html) — robust visual test design.
46. [WPT Local Test Runner](https://web-platform-tests.org/running-tests/from-local-system.html) — run browser tests and export machine-readable results.
47. [WPT Web Runner](https://web-platform-tests.org/running-tests/from-web.html) — browser-runner capabilities and limitations.
48. [WPT Test Harness](https://github.com/web-platform-tests/wpt/blob/master/docs/writing-tests/testharness.md) — JavaScript assertions and harness behavior.
49. [WPT Testdriver](https://github.com/web-platform-tests/wpt/blob/master/docs/writing-tests/testdriver.md) — automated interaction for reftests, print-reftests and manual steps.
50. [CSS Strict Hyphenation Test](https://github.com/web-platform-tests/wpt/blob/master/css/css-text/line-break/line-break-strict-hyphens-003.html) — line-break strictness with hyphen characters.
51. [CSS Normal Hyphenation Test](https://github.com/web-platform-tests/wpt/blob/master/css/css-text/line-break/line-break-normal-hyphens-002.html) — interaction between line-break and word-break.
52. [CSS hyphens:auto Test](https://github.com/web-platform-tests/wpt/blob/master/css/css-text/hyphens/hyphens-auto-004.html) — language-tag-dependent automatic hyphenation.
53. [CSS hyphens:manual Test](https://github.com/web-platform-tests/wpt/blob/master/css/css-text/hyphens/hyphens-manual-011.html) — explicit soft-hyphen opportunities.
54. [W3C CSS Test Suites](https://www.w3.org/Style/CSS/Test/) — official suite status; Paged Media Level 3 is still pre-alpha.
55. [WPT CSS Break Tests](https://github.com/web-platform-tests/wpt/tree/master/css/css-break) — fragmentation and page-break fixtures.
56. [WPT CSS Page Tests](https://github.com/web-platform-tests/wpt/tree/master/css/css-page) — page boxes, margin boxes and paged-media fixtures.
57. [WPT CSS Hyphenation Tests](https://github.com/web-platform-tests/wpt/tree/master/css/css-text/hyphens) — auto/manual hyphenation fixtures.

### D. PDF renderer regression and visual comparison — 10

58. [PDFium Pixel Test Runner](https://pdfium.googlesource.com/pdfium/+/main/testing/tools/run_pixel_tests.py) — reference-image regression for PDF rendering changes.
59. [PDFium Corpus Test Runner](https://pdfium.googlesource.com/pdfium/+/main/testing/tools/run_corpus_tests.py) — parser/renderer corpus regression.
60. [PDFium Pixel Resources](https://pdfium.googlesource.com/pdfium/+/main/testing/resources/pixel/) — minimal PDF fixtures and expected renderings.
61. [PDF.js Testing Guide](https://github.com/mozilla/pdf.js/wiki/Testing) — unit, font, integration and reference screenshot tests.
62. [PDF.js Comparator](https://github.com/mozilla/pdf.js.comparator) — multi-engine PDF render comparison and image-diff harness.
63. [diff-pdf](https://github.com/vslavik/diff-pdf) — page-level visual PDF difference; repository says it is not actively developed.
64. [diff-pdf Releases](https://github.com/vslavik/diff-pdf/releases) — release history, latest stable version in this source is 0.5.2.
65. [visualpdfdiff](https://github.com/vokimon/visualpdfdiff) — Python/CLI PDF visual regression and unittest assertions.
66. [ImageMagick Compare](https://imagemagick.org/compare/) — RMSE/PSNR metrics and annotated pixel-difference maps.
67. [qpdf Test Suite](https://github.com/qpdf/qpdf/blob/main/manual/installation.rst) — optional rendered-image comparison tests in the PDF library test suite.

## 7. Source/status notes

- The Reproducible Builds definition is stricter than "same page count": it requires bit-identical artifacts under a defined source/environment/instructions contract.
- SOURCE_DATE_EPOCH only helps when the specific renderer/build tools honor it; verify output metadata rather than assuming support.
- diffoscope compares internal file structure and metadata; it is not a substitute for raster page inspection.
- reprotest varies build environments to reveal nondeterminism; it does not decide whether a PDF's visual change is acceptable.
- BUILD_PATH_PREFIX_MAP is explicitly a draft proposal and should remain a monitoring reference.
- SLSA v1.2 is approved; the Build and Source tracks make different claims.
- GitHub Artifact Attestations must be verified and policy-evaluated. They do not prove editorial correctness or artifact safety.
- GitHub's workflow dependency lockfile feature is documented as Enterprise Cloud-only; otherwise use full-SHA pinning and verify repository identity.
- WPT print reftests compare page-by-page but default to a 5 × 3-inch page box with 0.5-inch margins; define project-specific A4/Letter geometry.
- The W3C CSS Test Suites status page lists CSS Paged Media Level 3 as Pre-Alpha. This is a major reason to keep project-owned print fixtures.
- PDFium warns about platform/font-sensitive pixel-test results; use a pinned bot environment for baseline comparisons.
- PDF.js comparator is a research harness across multiple engines, not an authoritative standard.
- diff-pdf is explicitly inactive; do not make it a production dependency.
- ImageMagick metrics are numerical signals only. Anti-aliasing, font and rasterizer changes can produce pixel noise without a semantic defect.
- qpdf's image-comparison tests are optional and disabled by default; they are an additional check, not the sole correctness test.

**Final decision:** Wave 8 defines a disciplined way to prove a final publication: reproducible inputs, traceable artifact provenance, structural comparison, page-by-page visual regression and recorded human acceptance. It does not justify changing the current Reader/Print engine or adding new tooling until a real defect or release requirement calls for it.
