# Lane Report: `system-reader-owner-visual-polish`

**Branch:** `arena/54b0aa0c-gb-is-my-strength` (platform-fixed session branch)
**Mode:** SYSTEM (shared `css/`, `fonts/`, `sw.js` through cache-bust)
**Scope:** Reader visual defects still open after #2583
**Status:** candidate pushed, awaiting owner visual review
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

## Checks (sandbox, at `cb3a68297`; Chromium 153 only)

- [x] 17 Reader contracts and guards, 7 more from `reader-controls-a11y.yml`,
      font/search/semantic/facade unit contracts: all pass
- [x] `reader-mobile-canonical-browser-contract.cjs`: route cases 72/72; its
      Gill TOC progress cases time out here **and on `8c68656e4`** (#2583 hides
      that bar on purpose; CI only syntax-checks this contract)
- [x] `npm run strangler:build:production-like` + Pagefind
- [x] `npm run validate:static-publication`
- [x] `verify-font-assets.mjs`, W57 `verify.mjs`, `cache-bust.js` (synchronized)
- [x] `git diff --check`, `guard:shared-files` (also with `--base` = `main`)

Not covered: WebKit, Firefox, physical device; owner visual acceptance.

## Rollback

`git revert` of this lane's commits, or return to `8c68656e4`.
