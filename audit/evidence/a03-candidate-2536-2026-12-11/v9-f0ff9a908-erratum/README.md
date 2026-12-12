# Erratum + confirmations on `f0ff9a908` (answers W456 / W457 / shared-owner comment)

Read-only. Built locally (`npm ci` + `strangler:build:production-like` → exit 0), Chromium 158,
`/rodosloviye/?atlas=svg`, three viewports (1440×1000, 390×844 touch, 844×390 touch) and print media.

## 1. Erratum — the 29/49 and 52-partial numbers from v8 are withdrawn

Cause, exactly as traced by the coordinator: `triage3.mjs` resolved ownership with a function that
checked `data-g09-fan-leaf-rect` (a marker on a **child** `<rect>`) before walking up to the actionable
parent. In Product (`SpatialAtlasView.tsx:974–1012`) each fan leaf is a single interactive
`<g data-spatial-hit="true" role="button" onClick={handleOpenPerson}>` whose `<rect data-g09-fan-leaf-rect>`
is a non-actionable child, so a hit on that rect was miscounted as "another owner".

Corrected rule: resolve to the nearest **actionable** ancestor (`button`, `[role="button"]`,
`[data-spatial-hit="true"]`), then compare **actions** (accessible name / person id), not markers.

| viewport | nodes sampled in viewport | fully action-usable | intercepted by a different action | partial |
|---|---|---|---|---|
| 1440×1000 | 49 | **48** | **0** | 1 — legal segment, 5/9 samples resolve to *no* action |
| 390×844 | 7 (rest off-stage) | **6** | **0** | 1 — «Исаак», 3/6 samples resolve to *no* action |
| 844×390 | 5 (rest off-stage) | **5** | **0** | 0 |

The single desktop partial is the legal-final segment: its painted union includes the «по закону ·
Мф 1:16» badge, which sits outside the 32 px hit stroke, so badge corners return empty paper. The
segment itself remains clickable (verified in v7: 21/21 sample points reach it, 5/5 clicks open the
inspector). No scene node is blocked by a competing action anywhere.

Consequence: **do not move anchors or fan leaves** because of v8's numbers; the 18 L0 envelope pairs
stay closed as connector/child-geometry false positives.

## 2. `#gbFloatingControls` is the real chrome owner — measured

Present and visible at all three viewports, `position: fixed`:

| viewport | root rect | children |
|---|---|---|
| 1440×1000 | 38×78 at (1280, 42) | `.gb-fc-btn.gb-fc-theme` 38×38, `.gb-fc-btn.gb-fc-search` 38×38 |
| 390×844 | 44×90 at (328, 22) | `.gb-fc-theme` 44×44 at (328,22), `.gb-fc-search` 44×44 at (328,68) |
| 844×390 | 44×90 at (762, 28) | same two controls |

On 390×844 the site search pill is 282×38 at x=98, so `.gb-fc-theme` (x=328) intersects it by
**52×23 = 1196 px²** — the visible "moon inside the search pill" from the v8 screenshot. Both controls
still perform their own action on a centre click, so this is a footprint collision, not a dead control.

## 3. Print leak — mechanism confirmed in CSS

Under `emulateMedia({ media: 'print' })`:

- `#gbFloatingControls` computes `display: flex`, `visibility: visible`, rect **38×78** → it prints;
- `#themeToggle` computes `display: none` → the legacy toggle is correctly hidden (and was already 0×0
  on screen);
- the print cleaning selector list in `css/site.css` is
  `.h-navbar, .theme-toggle, .toc-sidebar, .bottom-bar, .h-mobile-nav, .gb-floater, .gbs-theme-corner,
  .gbs-rail, .gbs2-rail, .hrail, .mobile-chrome, .mobile-top-bar, .mobile-bottom-bar, .toc-overlay,
  .btoc-overlay, .book…`
  — it hides `.theme-toggle` but **not** `.gb-floating-controls`, which is exactly why two control
  buttons reach paper.

Print media has 59 visible interactive elements in total, but only these two are screen chrome; the rest
are document content (breadcrumbs, hero CTAs, scene nodes). "Zero visible screen controls in A4 print"
therefore needs the floating-container fix, not a blanket `a[href]` hide.

## 4. Boundaries respected

No Product file was touched. The control-injection root is route shell + floating-cluster integration
(`#gbFloatingControls` injection in `js/site.js` when no `[data-fc-root]` / `[data-gbs2-theme]` owner is
declared), i.e. the SYSTEM lane; this package is evidence for that handoff, not a route-local workaround.

## Files

`erratum.json` (corrected action-usability grids, floating-control inventory, print audit),
`erratum.mjs` (the exact harness).
