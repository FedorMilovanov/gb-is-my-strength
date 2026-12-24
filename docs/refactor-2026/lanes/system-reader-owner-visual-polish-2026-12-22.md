# Lane Report: `system-reader-owner-visual-polish`

**Branch:** `arena/54b0aa0c-gb-is-my-strength` (platform-fixed session branch)
**Mode:** SYSTEM (shared `css/`, `fonts/`, `sw.js` through cache-bust)
**Scope:** Reader visual defects still open after #2583
**Status:** COMPLETE at `08becd362` — final release-readiness sign-off in
the «Final status» section below; awaiting #2583 merge for post-merge
re-verify
**Owner:** Arena Agent Mode session `54b0aa0c`
**Started:** 2026-12-22

Base / rollback SHA: `c0200e456a509fc445cf3243c86ef641698e2123` (`main`).
The branch was fast-forwarded to the #2583 head `8c68656e4` (which contains the
#2525 head). This lane's own diff is `8c68656e4..HEAD`.

## Purpose and bounded scope

1. «1×» rate glyphs drawn by a device fallback font (Source Sans 3 ships Latin
   digits only at weight 400; rate controls ask for 700–800).
2. Desktop research toolbar: «Следует за чтением» collides with «История».
3. Desktop quiz: question and answers crowd the research pane.
4. Tokens: «Писание» card corners, desktop quiz fonts, dark speed list.

Not in scope: the mobile speed picker layout (owner decision, see below), the
Source Sans 3 weight gap for body text
(`GBS-CUSTOM-FONT-MATRIX-MIXED-FAMILY-RENDERING`), W57 layout, Library,
Home, content.

## Allowed files

- `fonts/fonts.css`, `fonts/support-manifest.json`
- `css/floating-cluster.css` — `font-family` / `letter-spacing` of four rate rules only
- `research/reader-w57-pilot/{MANIFEST.json,assets/reader_argon_first.css,assets/reader_editorial_consolidation.css,assets/reader_universal_preview.css,assets/reader_w57.css}`
- `src/components/article-pilots/_shared/ReaderRail.astro`
- `src/components/article-pilots/gill-series/{GillSeriesMobileBar.astro,GillAnalyticsStudy.astro,GillMobileMarginalia.astro}`
- `src/styles/reader-mobile-canonical.css`
- contracts that encode the changed behaviour (`scripts/reader-*`,
  `scripts/series-reader-facade-regression-test.js`,
  `scripts/gill-canonical-chrome-guard.js`)
- cache-bust output (`sw.js`, `src/lib/asset-version.js`, `404.html`)

## Adjacent work / overlap (open PRs, checked 2026-12-22)

| File | Also changed by |
|---|---|
| `css/floating-cluster.css` | #2575, #2525, #2583 |
| `reader_argon_first.css`, `MANIFEST.json`, Gill mobile bar, quiz component, a11y contract, W57 visual QA | #2525, #2583 |
| `reader_w57.css` | #2525 |
| `GillMobileMarginalia.astro`, chrome guard, facade test, quiz handoff contract | #2583 |
| `404.html` | #2525, #2583, #2561 |
| `sw.js`, `asset-version.js` | #2575, #2525, #2583, #2561 |

No open PR touches `fonts/`, `ReaderRail.astro`, the consolidation and universal
preview CSS or the mobile canonical CSS.

`js/floating-cluster-controller.js` (#2561, #2583) is not edited.
A pull request from this branch into `main` will fail `Shared Files Guard`
(lane collision) until the earlier PRs merge, close or are declared superseded.

## Source of truth

- `GBS-READER-OWNER-VISUAL-BATCH` (AuditRepo `arena/737f99e6`).
- `docs/OWNER-INVARIANTS.md`, existing Reader contracts.

Known trade-off: the pinned Latin face is narrower than the bold system fonts
that painted rates before, so rate labels look a little smaller at the same
CSS size. Size is left as designed.

Recorded conflicts:

- Mobile speed picker: the slot shows 1–3 of 6 rates. A 2×3 grid
  (AuditRepo `playember-speed-morph.md` §2) would reverse «Mobile speeds slide
  sideways … not down» (`reader-mobile-canonical.css`, 2026-11-12), the in-slot
  rule (#83439219) and contract `-slot-27`. Left unchanged for the owner.
- «Писание»: `1afaf4591` removed the card's own top border; the heading rule
  still drew a square-cornered line in its place.

## Checks (sandbox, at `a63450bbf`; Chromium 153 only)

- [x] 17 Reader contracts and guards, 7 more from `reader-controls-a11y.yml`,
      font/search/semantic/facade unit contracts: all pass
- [x] `reader-mobile-canonical-browser-contract.cjs`: route cases 72/72; its
      Gill TOC progress cases time out here **and on `8c68656e4`** (#2583 hides
      that bar on purpose; CI only syntax-checks this contract)
- [x] `npm run strangler:build:production-like` + Pagefind (build needs Node
      ≥22.23.4; sandbox system Node is 22.22.3, so the build ran on
      `nodejs-wheel-binaries` 24.19.0 from PyPI — satteri contract PASS,
      `astro check` 0 errors, guards G-1…G-8 PASS)
- [x] `npm run validate:static-publication`
- [x] `verify-font-assets.mjs`, W57 `verify.mjs`, `cache-bust.js` (synchronized)
- [x] `git diff --check`, `guard:shared-files` (also with `--base` = `main`)

### Independent visual acceptance (2026-12-24, rebuilt candidate)

- Matrix 8 widths × 2 themes: 16/16, console errors 0, overflow 0.
- Play ring: identical across play/pause/loading/speed states, 4 widths ×
  2 themes — button 44×44, svg 32×32, track 3 px (`rgb(125,90,47)` light /
  `rgb(238,208,147)` dark @0.58), no overflow.
- Rates: 6 rates × (430/390/320/1440/1188) — `700 9px/15px "GB Sans Digits"`,
  ink top 4 / bottom 4.5 / dy −0.25, list rows `800 12px "GB Sans Digits"`,
  hit-testing true; desktop list `800 12px`, w44 h26.
- Highlights (accept4, all three themes): selection
  light `rgb(184,147,106)`+white, dark `rgb(212,165,116)`+`rgb(14,17,22)`,
  sepia `rgb(155,112,69)`+`rgb(255,248,232)`; markers amber/blue/sage
  `rgb(242,217,138)`/`rgb(207,224,242)`/`rgb(207,224,195)`; long marker
  light/sepia `rgb(204,228,196)`, dark `rgb(76,100,68)`; library panel
  744×648 quote+note; console errors 0.
- Optical Play-centring delta at 320 px (−14.6 px) reproduced **identically on
  the baseline 8010** at 320/360/390/430 → pre-existing, observation only
  (A07 band 375–460 all ≤9).
- Quiz (research + study open): question 266.8×81.2, 4 options with real
  rects; the last option needs a scroll at 900 px height — by design.
- Library on desktop opens through the FAB `#gb-hl-fab` (panel 744×648);
  `#npULibraryButton` is hidden until the research panel is open.
- Spot routes (herm, nagornaya, novoe-serdce) render content in all four
  captures; herm 1440 light pixel-identical to the baseline 8010.

### Fix after acceptance: dark list in inline-header mode (`a63450bbf`)

Opening the research panel adds `np-u-inline-header-actions` to `<body>`.
The W38 popup rule in `reader_argon_first.css` then re-painted the floating
speed list with `#1b1d21`/`#46444a` (`!important`) — the same navy the owner
rejected. Surface and border now follow `--np-u-white` / `--np-u-rule`
(`#272421` / `#47403a`) in both states; verified: panel closed →
`rgb(39,36,33)`, panel open → `rgb(39,36,33)` (was `rgb(27,29,33)`), light
states unchanged, console errors 0. The W38 native red active chip and the
gold numerals are left as they are. MANIFEST entry updated for the changed
file.

## Coordination (checked 2026-12-24)

- Integrator branch `arena/f4bdf44c-gb-is-my-strength` (PR #2583) moved from
  the verified `8c68656e4` to `f762a5274` (2 commits: mobile rate target
  contract floor, History drawer vs follow controls).
- Intersection since `8c68656e4`: `reader_argon_first.css`,
  `reader_editorial_consolidation.css`, `MANIFEST.json`,
  `scripts/reader-w57-browser-visual-qa.mjs`.
- Semantic collision: this lane's `82182aa22` («Следует за чтением» vs
  «История», consolidation CSS) vs the integrator's `f762a5274` (same follow
  row, moved to argon CSS with a wrap band). At merge time prefer the
  integrator's newer layout and drop this lane's hunk; the argon warm-surface
  hunk (`a63450bbf`) sits in a different region and merges cleanly; MANIFEST
  must be regenerated after any merge.
- His new breakpoint (native series rail ≥1360 px) is not on this branch —
  rail measurements at 1188 px in this report describe this branch only and
  need re-verification after #2583 merges.

Browser coverage update (2026-12-24, after ARENA instruction review):
**WebKit 27.2 / Playwright revision 2388 is now available locally** via the
approved path (`ARENA_WEBKIT_UNIFIED_INSTRUCTION`: material from
api.github.com historical blobs, clean install at
`/home/user/arena-webkit-clean3`, acceptance 10/10 PASS, interaction smoke
13/13 PASS, `DISABLE_SANDBOX_FLAG: ABSENT`). The five-group control harness
(`rc-postmerge.mjs`) run on WebKit against the control dist `30209e30f`:
**G1–G5 all PASS**, identical colour/geometry values to Chromium; X-section
overflow 0 at8 widths; console shows only WebKit-specific noise
(`interactive-widget` viewport-key warning ×34, blocked
`mc.yandex.ru` preconnect TLS ×17) — 0 product errors. Firefox remains
BLOCKED (Playwright CDN ECONNRESET, recorded); physical devices not
available. Owner visual acceptance still open.

## Final status (release-readiness pass, 2026-12-24 ~17:30Z)

**Branch:** `arena/54b0aa0c-gb-is-my-strength` at `08becd362`, tree clean,
in sync with origin (verified `git fetch` → identical SHAs).

**PR:** none — declared short exception under `docs/BRANCH_LIFECYCLE_V4.md`
§4 («visible PR **or declared short exception**»): this lane was handed to the
integrator for inclusion into PR #2583 per the coordination instruction (no
PR without necessity). Opening a PR now would enter `Shared Files Guard`
against the open release PRs; precedence marks the newer PR, but the lane's
files deliberately overlap #2583, so the exception is recorded here instead.
A draft PR can be opened on owner request in one step.

**Integrator head at audit close:** latest observed
`7a82da4cff12057d0519ab5da1317547e7251327` (chain `8c68656e4 → b9f10dd8c
→ f66beff26 → f762a5274 → 2aa43a924 → 4a28a196f → 92b0b4de9 → 8545562cf
→ 7a82da4cf`); PR #2583 OPEN, integration into `main` NOT yet performed
(main `1a9b1ecc4` at last check). Control tree for post-merge comparison
remains `30209e30f` (= `4a28a196f` + this branch + MANIFEST recompute).

**Merge recipe for this branch (verified on `4a28a196f`; re-verified on
`7a82da4cf` — see the third conflict added below):**

1. `git merge arena/54b0aa0c-gb-is-my-strength` → conflicts:
   - `research/reader-w57-pilot/MANIFEST.json` → take either side, then
     recompute `sha256`+`bytes` for all 12 `files[]` entries against
     `assets/` (contract `scripts/lib/reader-desktop-contract.js:46` fails
     the build on drift);
   - `research/reader-w57-pilot/assets/reader_editorial_consolidation.css`
     → **integrator's version wins** (`git checkout --ours`), this lane's
     follow-row hunk (`82182aa22`) is dropped;
   - `research/reader-w57-pilot/assets/reader_w57.css` (since integrator
     `8545562cf`) → **integrator's version wins**: his hunk is the same
     dark rule as this lane's `cb3a68297` (byte-identical selector +
     `var(--np-u-white)`/`var(--np-u-rule)`) plus an extra light rule
     (`#fdfbf7`/`#ded8cf`) — a strict superset, zero loss.
2. Everything else auto-merges: `reader_argon_first.css`, 
   `reader_universal_preview.css`,
   `GillMobileMarginalia.astro`,
   `GillAnalyticsStudy.astro`, `fonts/fonts.css`, `css/floating-cluster.css`.
3. Scratch proof (never pushed): merge `4a28a196f` + this branch →
   `7da98199d`, then MANIFEST recompute → `30209e30f` (acceptance head);
   `strangler:build:production-like` BUILD_EXIT=0, Pagefind built,
   `astro:check` 0 errors.

**Independent acceptance on that merged scratch (2026-12-24):**

- accept5, 15 scenarios: **PASS 13 + PASS-with-notes 1, FAIL 0**
  (play/forcing, 6 rates real-click, list hover open/close, search
  «Гилл»→12 results→navigate, settings `#railSettingsBtn`→`#npUFontPanel`,
  print via export menu (`window.print` spy=1), copy=1, highlights seed
  survives reload, library tabs, research 3-state + quiz 4 options,
  History drawer overlap(follow,history)=0 px² at 1440 and 1280 (his
  `f762a5274` fix verified), mobile nav, themes День/Сепия/Ночь, reload
  restores rate 1.5 + dark + saved=1, 15 routes 200 + missing→404,
  overflow 0 at 8 widths).
- accept1: 16 matrix keys, errors 0, no overflow.
- accept2: play 8 / rates 30 (bad 0) / highlights 3, non-TTS errors 0.
- accept4: errors 0 across all three themes.
- Console budget: only headless `synthesis-failed` (TTS) and share
  `NotAllowedError` (Web Share/clipboard) — environment, not defects.
  Selection popup after synthetic drag NOT TESTED (headless limitation).

**Not re-fixed (already the integrator's / already reported):** A07 rate
target contracts (`f66beff26`), History/follow overlap (`f762a5274`),
midrange series actions + share/print contract (`2aa43a924`), W38 popup warm
in inline header (`4a28a196f` — overlaps this lane's `a63450bbf` intent;
post-merge check for redundancy), fail-closed exact-head QA (`92b0b4de9`),
W38/W57 popup surface stabilization (`8545562cf` + `7a82da4cf` — subsumes
this lane's `cb3a68297`, see recipe), stale 44px comment
`GillSeriesMobileBar.astro:637` (A07), share/print drift comment on #2583
(2026-12-24T15:28:42Z).

**Expected deltas after integrating heads ≥ `8545562cf` (intentional, not
regressions):** dark+inline idle rate-label colour `rgb(238,208,147)` →
`#efe5d5` `rgb(239,229,213)` (his `4a28a196f`/`92b0b4de9` rule); light
folded speed list `rgba(0,0,0,0)` → `#fdfbf7` (his `8545562cf` light rule).

**Evidence:** AuditRepo branch `arena/54b0aa0c-release-readiness` commit
`c1762e6` (`projects/gb-is-my-strength/incoming/arena-54b0aa0c/2026-12-24/`
— readiness report + four accept JSONs + run log) — **local only: push to
`FedorMilovanov/AuditRepo` returns 403 with the session token (repo not in
the token's scope)**; raw artifacts also at `/tmp/evidence/release/` in the
sandbox. This section is the durable copy inside the Product branch.

**Still open (not this lane's action):** merge of #2583 (integrator's
exclusive PR), post-merge re-verify + final `main` sign-off (waits on that
merge), owner visual acceptance, mobile speed-picker 2×3 owner decision,
Source Sans 3 weight gap (other lane), WebKit/physical device (CI + owner).

## Rollback

`git revert` of this lane's commits, or return to `8c68656e4`.
