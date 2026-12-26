# Read-only audit of lane head `3563d070` (MAX SOLO run)

Date: 2026-12-26 (UTC). Mode: **read-only** — nothing was pushed to `lane/system-reader-selection-safety-20261210`,
PR #2525 body/comments untouched, no lease edit, no CI re-run. All numbers below come from `gh api` reads,
`git` fetches and local builds in `/tmp`.

## 1. Did the pushes land? Yes — code only, no evidence

| Ref | Value |
|---|---|
| PR #2525 head | `3563d070c5b249b4181238dffb1c2fe787fef432` (pushed 2026-12-25T23:36:42Z) |
| base | `main` @ `0c89d3e2764e07ad3c704a8a37c846dc2fad1b17` |
| state | `open`, **`draft: true`**, `mergeable: true`, `mergeStateStatus: BLOCKED`, `reviewDecision: null` |
| size | 82 commits, 68 files |

Every SHA the run reported is present on the remote, in order:
`f959e069` (Save 364 boundary test) → `65bb3084` (comment fix) → **`98f238d8` (real merge commit: lane × main, parents
`65bb3084` + `0c89d3e2`)** → `7a9ed3da` (375 containment, narrow-zoom toolbar) → `5b17435a` (sources heading through
reflow) → `3563d070` (rate focus, real 1120↔1121 remount). History is honest: a merge, **not** a rebase, no rewrite
signature; the three post-merge commits are linear on top.

What those five commits actually touch — 7 files, no images:

```
.github/dependabot.yml (merge resolution)   scripts/gill-canonical-chrome-guard.js
scripts/lib/reader-desktop-delivery.js      scripts/reader-controls-a11y-browser-contract.mjs
scripts/reader-desktop-delivery-regression-test.js   scripts/reader-w57-browser-visual-qa.mjs
src/components/article-pilots/gill-series/GillSeriesMobileBar.astro
```

**No frames, no receipts, no report JSON.** The claimed 18 frames with SHA-256, the geometry series, the 435
engine checks — none of it is in the repository. It lived on the machine that hit the usage limit, so it is gone.
That is the precise answer to "did she manage to push": the code, yes; the evidence, no.

## 2. Quality of the change: tests strengthened, canon breached

Strengthened (good, keep):

- `labelRightOfSvg` now proves geometry (`label.left >= icon.right`, same row ±1.5 px), not just equal centres.
- 43.5 px target floor applied at every width (was 28 px in the 375–460 band).
- The 1120/1121 boundary test now asserts the real owners on **both** sides (native bar + no `np-w57-ready` at
  1120; `np-w57-ready` + rail + opened research at 1121) instead of reusing a stale element handle.
- `#istochniki` restoration carries negative cases (already-visible heading, hidden, `back_forward`, 1120).

Breached (blocks acceptance):

- The `@media(max-width:339px)` icon-only rule was **deleted**; the guard line and the assertion
  `labelVisible === (width>=340)` were rewritten to require the word at every width. Measured at head:
  **320 px → trigger 56×44, word 41 px at 8.61 px, gap 1 px** (WebKit and Chromium agree).
- The PR body still documents the opposite as canon: «320–339 | icon only, 44×44, complete `aria-label`»,
  with the reasoning «no inline word fits without shrinking a target or the padding». Code and PR description now
  contradict each other, and the shipped 8.61 px word is exactly the "shrink the word to fit" the owner rejected.

## 3. The product itself, built from the exact head

`npm ci` + `npm run strangler:build:production-like` at `3563d070`: **exit 0**, «dist asset, CSP, Atlas, relation,
editorial metadata, reader semantic projection and sitemap image drift → 0», G-1…G-8 passed, Astro 7 Satteri PASS.

Geometry (WebKit 27.2 and Chromium 153, WebKit measured at DPR 1):

| vw | painted | trigger | svg | word | label right of SVG | overflow |
|---|---|---|---|---|---|---|
| 320 | 7 | 56×44 | 13 | 41.0 @ 8.61 px | yes (gap 1) | 0 |
| 329 / 339 | 7 | 65 / 75 ×44 | 13 | 45.2 @ 9.5 px | yes | 0 |
| 340 / 360 / 363 | 7 | 64 / 84 / 87 ×44 | 14 | 45.2 @ 9.5 px | yes | 0 |
| 364 | 8 | 56×44 | 13 | 41.0 @ 8.61 px | yes | 0 |
| 369 / 375 | 8 | 61 / 67 ×44 | 13 / **15** | 45.2 / 50.9 | yes | 0 |
| 390 | 8 | 82×44 | 19 | 58.2 @ 12 px | yes | 0 |

Minimum target 44 px at every width; nothing truncated; SVG inside its button (the 0.94 px overflow at 375 is
fixed by 16→15 px).

**390 px frame is pixel-identical to the approved-matching candidate frame**: 0 changed pixels of 1 316 640,
`ImageChops` bbox `None`. So all five commits leave the owner-approved mobile composition untouched — the delta is
confined to ≤374 px.

Remount premise verified in WebKit: 1121→1120 reloads the document; owners flip (rail + `np-w57-ready` at 1121,
native bar at 1120).

**Not verified:** the `#istochniki` fix. Cold `…/articles/chto-bibliya-nazyvaet-serdcem/#istochniki` lands the
heading at **181.4 px on head and 181.4 px on the pre-fix candidate** — the original displacement does not reproduce
in this harness, so the fix's delta is unproven by me (only its unit test covers it).

## 4. Hosted state at the exact head

68 check-runs: **57 success, 8 failure, 1 in progress, 3 skipped**; `statusCheckRollup: FAILURE`.

| Failing check | Job step | Reader? |
|---|---|---|
| `Build and audit production-like candidate` | step 38 «Gill pre-v16 submenu regression audit» | **blocks the mandatory build gate** |
| `live-submenu` (Gill pre-v16 submenu contract) | step 7 «Require full live Gill traversal» | yes |
| `pilot-browser` (Reader W57 pilot browser visual QA) | step 7 «Screenshot and interact with exact W57 pilot» | yes |
| `public-surface-browser-matrix` (Route Registry Validators) | step 10 «Test reader engines and ReaderState R6 in Chromium» | yes |
| `Public surfaces — webkit touch/scroll` (same workflow) | step 7 | public surfaces |
| `a4-paper` (Print Paper Contract) | step 14 «Generate canonical reader PDF» | yes (reader PDF) |
| `Grok flag-ON and flag-OFF real Product browser contract` | step 19 «6 mobile route families, 3 engines, 5 widths» | likely yes |
| `Candidate Merge Gate` | step 2 «Require proven candidate outcome» | circular by design |

Ageing: `Reader W57 pilot browser visual QA` was already **red at `98f238d8`** (the first post-merge commit), and
`Gill pre-v16 submenu` was already red at the **old** head `8f784c93` (01:13Z). Neither is caused by `3563d070`.

## 5. Root cause of the blocking red — a stale contract, not a Reader defect

I reproduced the submenu audit locally (Chromium headless via the pinned Playwright, real dist):

| tree | result |
|---|---|
| head `3563d070` | **1600/1626**, 26 failures |
| candidate `7f42656f4` | **1600/1626**, 27 failures |

Every failure is the same assertion, at 1121 and 1280, light and dark, on all six Gill routes:

```
FAIL … 1121 light … default desktop ownership:
{"ready":true,"modelReady":true,"annotationsReady":true,"runtime":true,
 "nativeRail":1,"outline":0,"overflow":0,...}
```

`isDefaultDesktopOwner` demands, below 1360 px, `nativeRail === 0 && outline === 1` — i.e. the W57 `#npUOutline`
panel must own navigation in 1121–1359. The shipped product does the opposite, and did so before these commits:

| vw | native `.gbs-rail` visible | `#npUOutline` visible |
|---|---|---|
| 1120 | 0 (mobile bar) | 0 |
| 1121 / 1280 / 1359 / 1360 / 1440 | **1** | **0** (present in DOM, never shown) |

The approved visual source (`AuditRepo …/READER-ARGON-CLASSIC-VISUAL-SOURCE-2026-11-21.md`) explicitly records that
1121–1359 **outline mode is not accepted**. So the audit encodes a rejected design and can never pass; it only
became visible now because the build itself used to fail higher up (desktop-reader manifest drift), and that is fixed.

## 6. Verdict and the minimal correct path

The PR cannot be merged, and the reason is **not** the last five commits' code quality. Ordered blockers:

1. **Stale ownership contract** in the mandatory build chain (§5). Fix the expectation to the approved ownership
   (native series rail from 1121 up, no outline), not the product, and re-run `Deploy Candidate Contract` +
   `Gill pre-v16 submenu contract`.
2. **320–339 regression against the documented canon** (§2). Restore the icon-only 44×44 fallback with the full
   `aria-label` (CSS block, the guard line, and `labelVisible === (width>=340)`), keeping all the new geometry
   assertions. If the owner instead wants the word at 320, that is a new decision and must be written into the PR
   body — the body currently says the opposite, so shipping now means shipping code that contradicts its own record.
3. **No evidence in the repo.** Frames, receipts, report JSON must be committed (they are the only artefact that
   survives a dead session). Nothing of that exists at head.
4. **Unexplained Reader reds** (`W57 visual QA`, `canonical reader PDF`, `Grok mobile routes`, `ReaderState R6`).
   Hosted logs and artefacts are unreachable from this sandbox (blob storage `EOF`), Firefox is unavailable here,
   and substituting engines for the W57 script fails on a Playwright/WebKit protocol mismatch — so these must be
   re-read on a machine with working browsers before anyone claims green.
5. Then: review (`reviewDecision` is null), un-draft, mandatory gate, merge.

## 7. Limits of this audit

- Hosted failure *text* is not quoted anywhere above — logs (`/jobs/{id}/logs`) and artefact ZIPs both die at the
  Azure blob with `EOF`. Step names and conclusions are from the API; causes are from local reproduction only.
- The local submenu reproduction used the sparticuz Chromium build substituted for Playwright's chromium/headless
  shell (symlinks under `~/.cache/ms-playwright`), so "26 failures" is a faithful reproduction of the *assertion*,
  not proof that CI counts the same 26.
- Firefox was never exercised; all engine claims are WebKit + Chromium.
- Nothing was changed in the product, the lane, the PR, the lease, or CI.
