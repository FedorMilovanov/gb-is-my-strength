# Third pass — candidate head `86074e0d1b53f0c1c023997a9c502e1e6b937eb8`

Measured after TACTILE's polish update. Build `strangler:build:production-like` exit 0,
then Chromium at 1440×1000, 390×844, 844×390, light and dark.

## Closed since `b4ebe327` (verified)

| item | before | after |
|---|---|---|
| G15 spine | one `<line>` 5.5 | 9 typed segments: `multi-gen`×3, `direct`×5, `legal-final`×1 (`solomon-jesus`); labels «8 поколений», «8 поколений», «9 поколений», «по закону · Мф 1:16» — matches the independent path audit 8/8/9/26 |
| GAP-G8 | 13 clusters, 3 empty | 10 clusters, 0 empty; min gap 18 → **64 units** (12 → 42 px at fit) |
| G9 | house-of-david 69 | **70** with `cosam` |
| G6 (portrait) | 57×17 px, 19/20 under 36 | **265×59.4 px, 0/20 under 36** (separate compact composition) |

Vector and keyboard intact: 56 KB SVG, 48 `<text>`, 0 `<image>`, 0 `<foreignObject>`, 0 raster
data-URIs, viewBox `0 0 920 938`; Tab ×40 → 17 stops in scene, 0 in hidden nodes.

## Open

1. **Legal segment is not interactive.** `SpatialAtlasView.tsx:236` resolves
   `r.kind === 'parent' && r.from === 'joseph_nt' && r.to === 'jesus'`; the runtime array holds
   the edge as `legal-parent` (kinds `{legal-parent: 1, parent: 170, spouse: 10}`, role
   `legal-father`), so `legalFinalRelation === null`, `data-spatial-hit` is absent and a real
   mouse click at (708, 751) opens nothing. One-class fix: `r.kind === 'legal-parent'`.
   Visually the segment is still honest (dashed, own colour, «по закону» label) — the dead path
   is the evidence interaction, not the claim.
2. **Desktop legibility regressed**: card height 39.3 → **33.6 px**, 7 of 20 under 36 px,
   because bbox grew 1266 → 1300 (note pills) and fit fell 0.676 → 0.658 (zoom shows 54%).
3. **Landscape regressed**: 844×390 → 72×22 px, 20 of 20 under 36 px (compact stage keys on
   width only).
4. **Print chrome**: 10 buttons print («Эпохи», «Навигатор», «Мф / Лк», «Тур», «Классический
   граф», era rail); no `@media print` rule in `SpatialAtlasView.css`; PDF 4 pages, 236 877 B.

Frames: `v3-desktop.png`, `v3-mobile.png`, `v3-legal-real-click.png`; numbers: `measure.json`.
