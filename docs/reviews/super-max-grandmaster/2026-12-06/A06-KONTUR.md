# A06 KONTUR — Shvatim export legend/scale collision

**Classification:** confirmed artifact defect; source fix not made because the renderer is owned by active PR #2448. This note prepares a focused owner handoff, not a full Atlas audit.

## Evidence and reproduction

The tracked `images/atlas-export/shvatim-preview.png` visibly shows the bottom-right scale panel covering the end of the bottom-left legend entry “локализация спорна”. This legend key explains the candidate/localization marker; covering it weakens interpretation of the map.

Reproduce the generated SVG in memory (no files need to be written): load `karty/shvatim/route.json` and `karty/_engine/base-geo.svg`, then call `buildSheetHtml(route, { family: 'levant', baseSvg, slug: 'shvatim', sheetNo: route.meta?.sheet_no, spine: [] })` from `scripts/lib/sheet-engine.js`. Extract the first `.plate` rectangle under `.legend` and `.furn`.

On branch HEAD `a2a45ced90c583581c05e415e943e7e6ea59827f`, the measured boxes are:

- Legend plate: `(x=428, y=888.667, w=207.3, h=10)`
- Scale plate: `(x=577.942, y=886.667, w=226.725, h=13.333)`
- Intersection: **57.358 × 10 user-space units** (non-zero in both axes).

An ad hoc Node `v22.23.4` geometry assertion regenerated SVGs in memory. **Positive:** Shvatim overlaps (`57.358×10`, area `573.580` SVG²) at `(577.942, 888.667)`. **Negative control:** Avraam has zero legend/scale intersection. Both checks passed their expected outcomes. The PNG screenshot is a tracked artifact, not a browser render from this turn.

## Root cause

`scripts/lib/sheet-engine.js` independently anchors both furniture panels to the bottom edge: scale placement at lines 713–718, legend width/placement at lines 754–765. There is no bounds/intersection check or responsive reflow. In active PR #2448 head `71b2d960af272ab857bd8b0807d5407add1be044`, the corresponding scale and legend placement formulas remain present (around lines 730–807); the PR changes scale authority but not this collision.

## Owner handoff / bounded acceptance

PR #2448 is open, draft, and owns `scripts/lib/sheet-engine.js`; I did not edit it or add a parallel test in an owned area. Recommended fix: lay out the legend and scale as measured furniture, reflow/stack or relocate one when their boxes intersect, and retain a minimum gap. Add a regression assertion over all generated sheets, with `shvatim` as the failing fixture, requiring zero legend/furniture intersection and preserving every legend label/marker. Re-render and inspect the actual PNG/SVG at the intended print scale before accepting the change.

No print paper size or effective DPI is specified in the current contract, so this finding is specifically the confirmed **legend occlusion**, not a claim about missing `pHYs` metadata or a particular physical print size. Browser/PDF output was not reproduced locally because Chromium/Playwright/PDF tools are unavailable.
