# A06 KONTUR — Reader / Print independent audit

## A. Identity and ownership

| Field | Value |
|---|---|
| Agent slot | **A06 — READER / PRINT** |
| Call sign | **KONTUR** |
| Assigned specialization | Independent Reader/Print audit: canonical reading-time and progress carriers, ReaderState/resume identity and persistence, print/PDF lifecycle, browser contracts and honest evidence boundaries. |
| Actual repository | `FedorMilovanov/gb-is-my-strength` — the only repository written to |
| Actual branch | `arena/9959183f-gb-is-my-strength` |
| Report PR | **#2463 (Draft)** — https://github.com/FedorMilovanov/gb-is-my-strength/pull/2463 |
| Branch base / rollback SHA | `132dcbbeae7bf5d3182d69a8594bd897cca673f6` |
| Current Product main at publication | `642b615fe0de2976af3238c75151c97799fd4426` |
| Audited implementation head | `5db098adb74d43ae43244dec9518d93a1d1a31b1` — final head of PR #2455 |
| Report head | See the exact head shown by this report's PR; a file cannot contain its own final commit hash without changing that hash. |
| Own work vs others | The audit, local verification, analysis and this report are mine. The Product implementation in PR #2455 belongs to **SYSTEM MAX SOLO**; I did not author or modify it. No Product runtime/source file is changed by this report-only lane. |

### Publication pre-flight

- Confirmed the remote is `FedorMilovanov/gb-is-my-strength`; the active branch is `arena/9959183f-gb-is-my-strength`; the working tree was clean before this report.
- The branch began at `132dcbbe…`. Current `origin/main` is `642b615…`, the merge commit of PR #2455. The branch is therefore one commit behind current main and has no unique Product delta.
- The target report path did not exist on current main. No equivalent A06/KONTUR report or PR was found.
- PR #2456 (A05 BASALISK) is active in the same dated audit directory but changes a different report and different Product surfaces. There is no file or semantic collision with A06.
- Read the root agent contracts and current policy documents: `AGENTS.md`, `AGENTS-REFERENCE.md`, `docs/WORK_MODES.md`, `docs/LANE_LOCK_POLICY.md`, `docs/AGENT_PUSH_MODEL.md`, `docs/GIT_WORKTREE_POLICY.md`, `docs/BRANCH_LIFECYCLE_V4.md`.
- No direct `main` push, merge, deploy, force-push, branch switch, or write to `AuditRepo` was performed.

## B. Assignment and actual work

### Assigned

Continue the existing A06 Reader/Print investigation without restarting it; turn the completed research into a durable, reviewable GB report with exact evidence boundaries. A report-only PR is appropriate because the audit did not prove a new current Product defect requiring a code change.

### Personally investigated

The canonical carrier chain across source configuration, route wrappers, built output and search metadata:

- Heart book: `hardTextsSeriesConfig.ts`, `heartSeriesData.ts`, the 24 native wrappers, and the hard-texts source/dist gates.
- Diotrophes: `PASTOR_SERIES.pages.diotrophes`, the native route wrapper, `DiotrophesPageHead.astro`, `DiotrophesDraft.astro`, Pagefind metadata, visible byline and search manifest.
- Tma: route profile/source authority, `HARD_TEXTS_SERIES` native page data, PageHead, Pagefind/byline, search manifest, and the reference-only MDX copy.
- ReaderState: `js/reader-state.js`, path identity, reading range/progress, completion threshold, snapshot restore, explicit-hash handling, bookmark/resume integration and persistence.
- Print: `reader-actions.js` print-lock transaction, reversible print lifecycle, cold-font behavior, direct/menu PDF paths, terminal markers and extracted-text parity.
- Open owner issues #2349 (cold first PDF for «Анатомия падения») and #2290 (owner visual stop-ship).

### Actual work performed

1. Inspected PR #2455 and its final diff: 10 existing files, no new runtime engine or dependency.
2. Ran a production-like build, Pagefind indexing and source→dist carrier gates at the audited head.
3. Ran an independent carrier audit rather than trusting only the new guards.
4. Ran Chromium print/cold-PDF, print-lock, resume-inline, mobile canonical, controls/a11y, identity and persistence checks at the audited head.
5. Ran independent PDF extraction/parity checks and two built-artifact negative controls.
6. Re-ran the dependency-free ReaderState and hard-texts source contracts at the exact audited head during publication; both passed.
7. Recorded findings and limitations here without changing Product code.
8. Completed the owner-requested narrow #2349 follow-up on current main `642b615…`: cold direct/menu first/repeat PDFs, independent text/geometry analysis, native-OS limitation and durable Actions artifact (section G).

### Deliberately left unchanged

- All Product implementation files: PR #2455 already owns the carrier corrections and is now merged.
- Issue #2349: not closed by this audit; native OS Save-as-PDF and the specific older-head cold-font reproduction remain outside the proven result here.
- Issue #2290: not closed; owner visual approval remains mandatory.
- Resume drift: recorded as an observation, not silently “fixed” without defined acceptance semantics.
- No workflow, permission, release or control-plane file was changed.

## C. Root causes, reproduction and findings

### C1. Heart book used two different progress authorities

**Root cause.** Six core wrappers called the older core-only `heartProgress(...)` helper, whose total was 228 minutes. The canonical `HARD_TEXTS_SERIES.pages` owner already described the full 24-page, 727-minute book, and the 18 satellite wrappers already used it. The same book therefore exposed different totals depending on which wrapper rendered the page.

**Correction in PR #2455 (not mine).** The six core wrappers now read `HARD_TEXTS_SERIES.pages[...]` and emit `readingProgressDoneMin`, `readingProgressPartMin` and `readingProgressTotalMin` from that single owner. Per-article minutes were not changed.

**Verified cumulative sequence at `5db098a…`:**

| Page | Done before page | Total |
|---|---:|---:|
| prolog | 0 | 727 |
| krajne | 39 | 727 |
| rimlyanam | 216 | 727 |
| novoe | 396 | 727 |
| serdce-duh | 564 | 727 |
| spravechnik | 704 | 727 |

Final page: `704 + 23 = 727`. Independent carrier audit: **24/24 wrappers**, Heart total **727**.

### C2. Diotrophes route hardcoded 15 while every authority said 35

**Root cause.** `PASTOR_SERIES.pages.diotrophes`, PageHead, Pagefind metadata, visible byline and search manifest already said 35 minutes. The route body alone hardcoded `0/15/15`.

**Correction in PR #2455 (not mine).** The wrapper imports the existing page config and derives all three body progress attributes from it.

**Verified at `5db098a…`:** built body **0/35/35**, Pagefind `readTime=35`, visible byline **35 мин**, search manifest **35**.

### C3. Tma reference-only MDX contradicted the native authority

**Root cause.** The route profile explicitly identifies `contentSourceMode=astro-native-entry`, `metadataSourceMode=astro-head-import`, `hasMDX=false`, and `mdxStatus=reference-only`. Native series config, PageHead, Pagefind/byline and search manifest agreed on 34. The reference-only MDX frontmatter still said 26.

**Correction in PR #2455 (not mine).** The MDX reference copy was aligned to 34; the live native value was not changed to 26. The hard-texts guard now asserts native ownership and search-manifest 34.

**Verified at `5db098a…`:** Tma native/search/reference authority **34**.

### C4. ReaderState identity and restore behavior

At `5db098a…`, `js/reader-state.js` establishes these contracts:

- `normalizePath()` removes query, hash and terminal `index.html`, then normalizes trailing slashes.
- Storage identity is site + normalized route; series/page identity is detected separately.
- `COMPLETE_AT` is **97**, not 100.
- `restoreSnapshot()` returns `false` when an explicit URL hash is present unless `ignoreHash` is set.
- The module owns one canonical scroll listener and publishes `gb:reader-state-change`.

The dependency-free regression suite passed again during publication:

```text
ReaderState regression: core geometry, phases, migration and single-owner contracts passed.
```

### C5. Persistence drift is real but not established as a defect

At `5db098a…`, the persistence scenario saved **45% / scrollY 23872** and restored **43% / scrollY 22913** after 650 ms: a **959 px** difference. No page error was observed. Section-anchored restoration is a plausible explanation, and the audit did not establish the owner's acceptance semantics for exact pixel restoration.

Disposition: **observation / follow-up**, not a Product defect claim.

### C6. Print/PDF results at the audited head

Chromium `158.0.8127.0` against the local production-like `5db098a…` dist:

| Scenario | Result |
|---|---|
| Cold A4, direct `page.pdf()` vs menu path | **13 → 13 pages**; terminal markers preserved; extracted text identical |
| Print lifecycle / scroll-lock transaction | **8/8 passed** |
| Additional PDF parity | Baptists book **6/6**; Nagornaya TOC/menu **18/18**; Gill **27/27**; Hermenevtika **33/33**; Baptists **13/13** |
| Resume-inline browser contract | **10/10 passed** |
| Controls/a11y browser contract | **572/572 across 79 cases passed** |
| Canonical mobile browser contract | **39/39 passed** |

No cross-engine claim is made: system Chromium, Poppler, WebKit and Firefox were unavailable in the local audit environment. The local Chromium result is not a substitute for native OS Chrome → «Сохранить как PDF».

### C7. Negative controls proved the artifact gates discriminate

- Heart built total was mutated **727 → 228**. The hard-texts gate exited **1** as intended; restoring the artifact returned it to pass.
- Diotrophes built carrier was mutated **35 → 15**. The publication audit exited **1** as intended; restoring the artifact returned it to pass.

These controls show that the gates detect the audited defect classes in built output; they do not prove every possible future regression class.

### C8. Reproduction commands

The following commands were re-run during publication in a detached worktree at the exact audited implementation head:

```bash
git fetch --no-tags origin 5db098adb74d43ae43244dec9518d93a1d1a31b1
git worktree add --detach /tmp/a06-recheck 5db098adb74d43ae43244dec9518d93a1d1a31b1
cd /tmp/a06-recheck
node scripts/reader-state-regression-test.js
node scripts/hard-texts-visual-parity-audit.js
git rev-parse HEAD
```

Observed:

```text
HEAD = 5db098adb74d43ae43244dec9518d93a1d1a31b1
ReaderState exit = 0
Hard-texts source audit exit = 0
Hard-texts source audit = 100 success markers, 0 failure markers
```

Relevant exact source-audit output:

```text
✅ all 24 heart-book pages have canonical integer minutes
✅ book sequence contains 24 unique pages and no chapter headings
✅ full heart-book reading total is exactly 727 minutes
✅ last page completes progress exactly at 727 minutes
✅ all 24 book wrappers use the canonical progress owner
✅ tma canonical series time is 34 minutes
✅ reference-only Tma MDX mirrors the canonical 34-minute duration
✅ tma route reads progress from canonical series page data
```

The production-like built-output path used by the audit is:

```bash
npm run strangler:build:production-like
npm run pagefind:build:dist
node scripts/dist-publication-audit.js --require-pagefind --forbid-dev
```

The original local Chromium/PDF runs used one-off `/tmp/a06-*.cjs` and `/tmp/a06-*.py` harnesses. Those harnesses and raw artifacts were outside the persisted Git checkout and were not present when the publication workspace resumed. I do not invent their exact command lines. Their measured results above are labeled **self-verified historical evidence**; the two dependency-free commands above are the exactly reproducible publication recheck.

## D. Verification evidence and exact-head boundaries

### D1. Local publication recheck — exact head `5db098adb74d43ae43244dec9518d93a1d1a31b1`

| Command | Exit | Result | Evidence boundary |
|---|---:|---|---|
| `node scripts/reader-state-regression-test.js` | 0 | Core geometry, phases, migration and single-owner contracts passed | Exact detached head above |
| `node scripts/hard-texts-visual-parity-audit.js` | 0 | 100 success markers, 0 failures; 24 Heart pages / 727; Tma native/reference 34 | Source carriers only; built parity is covered by the original audit and exact-head CI |
| `git rev-parse HEAD` | 0 | `5db098adb74d43ae43244dec9518d93a1d1a31b1` | Confirms the tested object |

The publication recheck logs were temporary; their SHA-256 values were:

```text
15a7ac5db1fa352b7b82ea497db8b9849f56adbd8788f17061dc417a22094932  ReaderState output
f1235377a0f680cd5660ebb0b131ec3df876e5382bd5502c80eeeccf2637745a  hard-texts source-audit output
```

### D2. Original local audit — exact head `5db098adb74d43ae43244dec9518d93a1d1a31b1`

| Check | Result |
|---|---|
| Production-like build | PASS |
| Pagefind | **104 pages indexed** from 118 HTML files |
| Source→dist Heart carriers | **24/24**, total **727** |
| Diotrophes built carrier / Pagefind / byline | **0/35/35**, **35**, **35 мин** |
| Tma native/search/reference | **34** |
| Cold A4 direct/menu PDF | **13 → 13**, identical extracted text |
| Print lifecycle | **8/8** |
| Resume-inline | **10/10** |
| Controls/a11y | **572/572 across 79 cases** |
| Canonical mobile | **39/39** |
| Heart negative control | expected FAIL, then restored PASS |
| Diotrophes negative control | expected FAIL, then restored PASS |

These are **self-verified** local results, not second-party human verification.

### D3. GitHub Actions — PR #2455 exact head `5db098adb74d43ae43244dec9518d93a1d1a31b1`

PR #2455 is **MERGED**. Its merge commit is `642b615fe0de2976af3238c75151c97799fd4426`. At inspection, the exact-head rollup contained **26 SUCCESS** and **5 SKIPPED** checks, with **no failed or pending check**. The PR body records **19/19 required workflow runs successful**.

Key durable runs:

| Workflow / check | Conclusion | Run |
|---|---|---|
| Build and audit production-like candidate | SUCCESS | [47546933790](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47546933790) |
| Native owners + Chromium WebKit | SUCCESS | [47546933750](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47546933750) |
| Print Paper Contract (`a4-paper`) | SUCCESS | [47546933842](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47546933842) |
| Public surfaces — Chromium touch/scroll | SUCCESS | run `47546933741`, job `145757631680` |
| Public surfaces — WebKit touch/scroll | SUCCESS | run `47546933741`, job `145757631423` |
| Consent UI and reader-route browser contract | SUCCESS | [47546933726](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47546933726), job `145757639074` |

This CI verifies the **implementation head** `5db098a…`. It does not certify this later report-only commit. This report PR must be checked at its own exact head before delivery is called complete.

### D4. Main and live boundary

- `5db098a…` is the audited PR head.
- `642b615…` is the resulting Product main merge commit.
- The PR body stated that deployment promotion was still queued when inspected and that an earlier live-release contract verified `0eaa3355f4dada32373a91ef1c2bf8e3d20632d5`.
- This audit does **not** claim that `642b615…` is live. No production/live verification was performed here.

## E. Remaining work and blockers

1. **Report-PR exact-head CI:** the final pushed head must show completed required checks; see PR #2463 checks. Pending is not PASS.
2. **Issue #2349 remains open:** the specific «Анатомия падения» cold-font first-PDF reproduction was reported on older main `9edef94e`; this audit did not re-prove or close it at `5db098a…`. Native OS Save-as-PDF remains required evidence.
3. **Issue #2290 remains open:** owner visual stop-ship. Matched reference/candidate/real-production screenshots and explicit owner approval are still required; CI success is not visual sign-off.
4. **Resume acceptance semantics:** the observed 959 px restore drift needs an owner decision before it can be classified as a defect.
5. **Cross-engine coverage:** local WebKit/Firefox/Poppler evidence was unavailable. GitHub WebKit CI is useful machine evidence but not the same as the missing local matrix.
6. **Raw local artifact retention:** the original evidence directory and one-off harnesses were outside the persisted checkout and were absent on workspace resume. This report preserves results, exact reproducible repo commands, log hashes and durable CI links, but does not pretend the raw screenshots/PDFs are attached to this PR.

No blocker prevents merging this report-only documentation lane. The open items above prevent broader Reader/Print release or visual-zero claims.

## F. Honest self-assessment

**Independently completed by me:** the Reader/Print source-chain audit; root-cause analysis of the Heart, Diotrophes and Tma carrier mismatches; design and execution of the local carrier/browser/PDF checks; negative-control experiments; the publication recheck; and this report.

**Independently verified by a second person:** none. All local measurements are **SELF-VERIFIED**. GitHub Actions is independent machine verification of the exact implementation head, not second-party human review.

**Machine-verified:** PR #2455 exact-head build, publication, browser and print workflows listed above.

**Proposed, not performed:** native OS Save-as-PDF follow-up for #2349; owner screenshot acceptance for #2290; a formal resume pixel/section acceptance rule; additional cross-engine local coverage if the owner requires it.

**Performed by others:** the Product fix in PR #2455 and its merge; the base policy change in PR #2435; the issue reports and owner decisions in #2349/#2290.

**Corrections and non-claims recorded rather than hidden:**

- An early persistence run's apparent missing resume toast was superseded: the toast appears and restoration runs.
- Resume drift is observed but not established as a defect.
- No new current Product defect was conclusively proven on `5db098a…`.
- The missing raw local evidence bundle is disclosed; no artifact availability is claimed.
- No merge, deploy, live-release verification, visual sign-off or issue closure is claimed by this report.

## G. Owner-requested #2349 follow-up — current main cold-font recheck

This section records the narrow follow-up requested in PR #2463 comments. It is not a repeat of the broad Reader/Print audit and it does not change Product code.

### G1. Exact source and environment

| Field | Value |
|---|---|
| Tested Product source | `642b615fe0de2976af3238c75151c97799fd4426` — current `origin/main` at the start of the follow-up |
| Source tree | Clean detached worktree at that exact SHA; production-like dist built from it |
| Node | `v22.23.4` |
| Local browser | Chromium `158.0.8127.0`, headless |
| Local OS | Debian GNU/Linux 12 (bookworm), x86_64 |
| Viewport / context | 390×844, mobile + touch, reduced motion, light, service workers blocked, fresh context per mode |
| Route | `/articles/anatomiya-padeniya-pyat-stadiy/?reader-pilot=0` |
| Build command | `npm run strangler:build:production-like` — exit 0 |
| Browser witness command | `A06_EVIDENCE_DIR=/tmp/a06-2349-evidence node /tmp/a06-2349-cold.cjs` — exit 0 |
| PDF analysis command | `PYTHONPATH=/tmp/a06-py python3 /tmp/a06-2349-analyze.py /tmp/a06-2349-evidence` — exit 0 |

The one-off local harness and PDF analyzer were temporary files outside the Product tree. Their measured output is supplemented by the durable Actions artifact below.

### G2. Cold-font state before the first PDF

In both fresh direct and menu contexts:

- `document.fonts.check('500 14px "Source Sans 3"', 'Писание выше личности и системы')` was **false** before the first PDF.
- The Source Sans 3 weight-500 face was **unloaded**.
- No `sourcesans3-cyrillic-500.woff2` request occurred in either mode.
- Screen breadcrumb weight was **500**; print-media weight was **400**; after returning to screen it was **500** again.
- No page error or console error was recorded.

This is a genuine cold state for the formerly implicated print-only face, not a preloaded warm control.

### G3. First/repeat PDF result on current main

| Mode | First PDF | Repeat PDF | Extracted text / layout | Final markers |
|---|---:|---:|---|---|
| Direct `page.pdf()` | **13 pages** | **13 pages** | Exact per-page parity | All present in both |
| Reader export menu → intercepted `window.print` → `page.pdf()` | **13 pages** | **13 pages** | Exact per-page parity | All present in both |

The four asserted terminal markers were `SOLI DEO GLORIA`, `Telegram`, `Email`, and `Нашли неточность`. Direct first/repeat PDFs were byte-identical with SHA-256:

```text
9319119592d9905f488383405ff3de28f8f2e90bbeb4dce931190e1fe1e78272
```

Menu PDF byte hashes differed between copies, but every page's extracted text hash and normalized text hash matched; PDF metadata bytes are not used as the content-parity authority.

Final page 13 geometry was identical in all four copies:

```text
page size: 595.92 × 842.88 pt
words: 39
characters: 310
content bounds: x0 85.43, top 101.55, x1 510.63, bottom 354.39
```

`Нашли неточность?` was present on the final page, followed by the feedback sentence, Email, Telegram and `SOLI DEO GLORIA`.

**Disposition:** the historical 12→13 cold-font defect **did not reproduce** on current main `642b615…` in this Chromium 158 headless environment. This is a negative result for the tested conditions, not proof for every browser/OS combination.

### G4. Native OS «Save as PDF» — explicit HOLD

Native OS Save as PDF was **not performed** and is not replaced by the menu result above.

The Arena sandbox has:

- no `DISPLAY`;
- no `WAYLAND_DISPLAY`;
- no `XDG_SESSION_TYPE`;
- no foreground browser session;
- no available OS print dialog or system print tool.

The menu mode deliberately intercepts `window.print`; it proves the Reader export-menu lifecycle and content parity only. It is **not** a native OS dialog witness.

**Missing operation:** on a real desktop OS, open the same exact route in ordinary Chrome/Chromium with a fresh profile and cold font cache, invoke the browser menu → Print → Save as PDF, and compare the first and second native PDFs for page count, terminal text and final-page geometry.

**Issue disposition:** #2349 remains **OPEN / HOLD for native OS evidence**. It is not closed by this follow-up.

### G5. Durable artifact handoff

A temporary GitHub Actions workflow ran the same cold direct/menu witness against a separate checkout of exact main `642b615…`, built the production-like dist, extracted text/geometry and uploaded the PDFs plus JSON evidence. The temporary workflow and scripts were then removed from the final Product tree; no PDF or screenshot is committed.

| Field | Value |
|---|---|
| Workflow run | [47565608731](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47565608731) — **SUCCESS** |
| Workflow head | `f34cf862bf43392d58184f453f0f4612b111bb47` (temporary evidence runner; tested Product checkout remained `642b615…`) |
| Artifact | [`a06-2349-cold-font-642b615-47565608731-1`](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47565608731/artifacts/15952450457) |
| Artifact ID | `15952450457` |
| Artifact size | 3,408,734 bytes |
| Retention | 30 days |
| Contents | Four PDFs, `browser-evidence.json`, `pdf-analysis.json`, `README.md`, `SHA256SUMS` |

### G6. Follow-up self-assessment

**Independently completed:** exact-main clean build, cold-font state capture, direct/menu first/repeat PDF generation, independent text extraction, per-page parity, final-page geometry, negative-result classification, native-environment limitation and durable artifact workflow.

**Machine-verified:** Actions run 47565608731 completed successfully and uploaded the artifact at the tested Product SHA.

**Not performed:** native OS Save as PDF, foreground desktop Chrome, live production verification, Product patch, issue closure, merge or deploy.

**Remaining blocker:** native OS dialog evidence requires an environment with a real desktop browser and print dialog. Until then #2349 stays on HOLD.

### G7. Successor-main source readback — `3f8f9d9…`

After the artifact run, `origin/main` advanced to `3f8f9d9d091c2ecb4b19b3f9bef77004a14c74bb` through PR #2438 (search/scripture destination work). A narrow source-equivalence readback was performed rather than repeating the broad audit:

| File | Blob at `642b615…` | Blob at `3f8f9d9…` | Equal |
|---|---|---|---|
| `src/runtime/reader-export.css` | `8354dbdc4661b2e260741efe555fc9299d6d77fd` | same | yes |
| `src/runtime/reader-actions.js` | `47aeb71366c6d240dea75d3c20a35b66acb48a0c` | same | yes |
| `js/reader-state.js` | `10d65a267f867150bb7e03252009958db955f5f2` | same | yes |
| `scripts/reader-mobile-print-lock-browser-contract.cjs` | `fbae82f35e904d991a07c927a32cb656052eb841` | same | yes |
| `fonts/fonts.css` | `fbe3cde919b0901db72bf83c9fd4e56fabfd1515` | same | yes |
| `data/route-profiles/articles-anatomiya-padeniya-pyat-stadiy.json` | `a22132842feb27645e8297dd6eb672c7c679f15c` | same | yes |
| `src/content/articles/anatomiya-padeniya-pyat-stadiy.mdx` | `49ecc5d34b92eb11600dc22c230212f189b3382b` | same | yes |
| `src/pages/articles/anatomiya-padeniya-pyat-stadiy/index.astro` | `41093b52e8192fcbedea30db4491aef663259707` | same | yes |

The only shared-style delta relevant to the route is in `css/site.css`: `html:has(:target){scroll-behavior:auto}` inside `@media (prefers-reduced-motion: no-preference)`. The #2349 witness used `reducedMotion: 'reduce'`, so that branch was not active; no print rule, font face, route content, ReaderState or print owner changed.

**Boundary:** this is a source-equivalence readback, not a new runtime/PDF witness for `3f8f9d9…`. The durable PDF artifact remains anchored to tested main `642b615…`. Native OS evidence remains HOLD.
