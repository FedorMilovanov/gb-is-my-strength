# Fifth pass — candidate head `8524d8868d4dcd89b2307e2fcc70a2fc72439e77`

Read-only browser observations. Head unchanged from pass 4 (`8524d886`), `main` = `05c111b2f`.
Built locally with `npm ci` (exit 0) + `npm run strangler:build:production-like` (exit 0),
served as static `dist/` and driven in Chromium 158 (`/rodosloviye/?atlas=svg`).

Purpose: the remaining acceptance list asks for a browser witness of the legal segment, and an
independent reviewer (BASALISK, PR comment `20:24:49Z`) explicitly did **not** test keyboard
navigation, Back/Forward camera restore or `?atlas=svg` in a browser. This pass fills exactly that
gap and refines my own earlier evidence.

## 1. Legal segment (`solomon-jesus`) — three independent obstructions

| # | Obstruction | Measurement |
|---|-------------|-------------|
| 1 | predicate | `data-spatial-hit`, `role`, `tabindex` all **absent** on the `<g data-g09-legal-spine>`; `SpatialAtlasView.tsx:236-237` selects `kind === 'parent'` while runtime holds `legal-parent` |
| 2 | occlusion | `elementFromPoint` sampled at 21 points along the segment: **21/21 covered** by later-painted geometry (`path`×13, `ellipse`×7, `rect`×1), 0 points reach the spine line |
| 3 | input | real mouse click at the segment centre, plus 5 offsets (0/±1/±3 px): relation inspector `[data-genealogy-relation-details]` **never opens** |

The segment is 40 px long with a 3.4 px stroke and is the first-painted layer of the L0 scene, so even
a corrected predicate would be unreachable by pointer until the decoration above it stops capturing
events (or a dedicated hit stroke is painted above).

**Correction of my own pass-4 evidence:** the `insp: true` field there came from a generic
`div[role="dialog"]` unrelated to the relation inspector. The correct probe is
`[data-genealogy-relation-details]`. Substantive conclusion (no inspector) is unchanged; the probe
name was wrong.

## 2. Reference behaviour the fix must reproduce (already works in L1)

Entering `12 колен Израиля` → `l1-tribes-12`, the biological mid-edge dot (`circle`, 8.9×8.9 px,
`<title>Основание связи: Иаков → Рувим</title>`, `data-spatial-hit="true"`):

- click → `[data-genealogy-relation-details]` opens, kind **«Отец → ребёнок»**, head «Иаков → Рувим»;
- focus moves to the close button (`genealogy-relation-close`) — correct;
- `Escape` → inspector closes, camera unchanged `translate(377.34, 449.00) scale(0.6358)`;
- focus after `Escape` falls to `BODY` — the return-to-trigger half of the owner's requirement is not
  implemented anywhere, not just for the legal edge.

## 3. Keyboard

- `Tab` × 45 at 1440×1000 → 20 stops inside the scene, all cluster pills; the legal segment is not
  reachable (no `tabindex`, no `role`).
- `Tab` → `Enter` on «Допотопные патриархи» enters `l1-antediluvian-patriarchs`, but focus lands on
  `BODY` (no focus move into the new scene).
- `Escape` in L1 does **not** return to L0; the only way back is the `[data-g09-back]` button.

## 4. Camera

`L0 translate(460.00, 61.12) scale(0.5425)` → `L1-house-of-david translate(460.00, -216.84) scale(0.2800)`
→ `[data-g09-back]` → **`translate(460.00, 61.12) scale(0.5425)`**, exact restore. Focus after Back is
`BODY`. (Auto-fit restore proven; restore after a manual pan was not exercised — the drag gesture did
not move the camera.)

## 5. Positive controls (so small size is not confused with broken input)

- Touch tap on a 75.7×23.7 px pill at 844×390 → `l1-antediluvian-patriarchs`, 14 hit nodes: hit-testing
  works at 24 px height; the landscape problem is legibility and target size, not a dead handler.
- 149 `<circle>` in the L0 scene: **0** non-round (w≈h within 0.6 px) at 1440×1000 and 844×390 → the
  scene scales uniformly, no `preserveAspectRatio="none"` distortion.
- Card text: **0/40** text boxes escape their card rect at both viewports; labels are truncated by
  `compactSvgLabel()`, not clipped by CSS.

## 6. Method warnings for whoever re-measures

- Landscape stage height is scroll-dependent: `svg` 650.7 px right after load vs 598.7 px after
  `scrollIntoView`; min card height 22 → 19.9 px (my pass-4 number was 72.4×22 because it was taken
  before the fit). A min-target assertion must fix the scroll position first.
- `main@05c111b2f` contains **no** `SpatialAtlasView`/`?atlas=svg` at all, so there is no baseline to
  call the desktop card size (110.7×33.6, 7/20 < 36 px) a regression — it is a property of a new
  surface, i.e. a Visual Reference Loop decision.

## Files

`v5*.json` raw measurements, `v5*.mjs` the exact harnesses (playwright-core + `@sparticuz/chromium`),
`screenshots`: `desktop-1440x1000.png`, `landscape-844x390.png`, `l1-relation-inspector.png`,
`landscape-tap-inview.png`.
