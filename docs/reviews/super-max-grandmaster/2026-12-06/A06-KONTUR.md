# A06 KONTUR — Shvatim export legend/scale collision

**Classification:** confirmed artifact defect; source fix not made because the renderer is owned by active PR #2448. Focused evidence was handed to that PR in [comment #7449231419](https://github.com/FedorMilovanov/gb-is-my-strength/pull/2448#issuecomment-7449231419).

## Evidence and reproduction

The tracked `images/atlas-export/shvatim-preview.png` visibly shows the bottom-right scale panel covering the end of the bottom-left legend entry “локализация спорна”. This legend key explains the candidate/localization marker; covering it weakens interpretation of the map.

Reproduce the generated SVG in memory (no files need to be written): load `karty/shvatim/route.json` and `karty/_engine/base-geo.svg`, then call `buildSheetHtml(route, { family: 'levant', baseSvg, slug: 'shvatim', sheetNo: route.meta?.sheet_no, spine: [] })` from `scripts/lib/sheet-engine.js`. Extract the first `.plate` rectangle under `.legend` and `.furn`.

On branch HEAD `a2a45ced90c583581c05e415e943e7e6ea59827f`, the measured boxes are:

- Legend plate: `(x=428, y=888.667, w=207.3, h=10)`
- Scale plate: `(x=577.942, y=886.667, w=226.725, h=13.333)`
- Intersection: **57.358 × 10 user-space units** (non-zero in both axes).

A Node `v22.23.4` geometry assertion regenerated all 11 sheet SVGs in memory. On the assigned-branch engine it found overlaps on **Shvatim** (`57.358×10`, area `573.580` SVG²), **Melachim** (`9.358×13`, area `121.654` SVG²), and **Yeshua** (`49.391×10.5`, area `518.609` SVG²); the other eight had zero intersection. Assertions passed for this exact positive/negative set. I then repeated the 11-map calculation using the exact #2448 head engine, coordinate registry, and effective-route modules with current route/base data: the same three maps intersect, and the other eight do not. Only Shvatim has a tracked preview artifact here; the Melachim/Yeshua intersections are geometry-confirmed but not visually verified in a browser.

## Root cause

`scripts/lib/sheet-engine.js` independently anchors both furniture panels to the bottom edge: scale placement at lines 713–718, legend width/placement at lines 754–765. There is no bounds/intersection check or responsive reflow. I reran the 11-map assertion on active PR #2448 head `71b2d960af272ab857bd8b0807d5407add1be044` using that head's renderer/coordinate/effective-route modules and current route/base inputs; Shvatim, Melachim, and Yeshua still intersect there. This proves the geometric collision at the PR head, but is not a browser screenshot or print-PDF witness for Melachim/Yeshua.

## Owner handoff / bounded acceptance

PR #2448 is open, draft, and owns `scripts/lib/sheet-engine.js`; I did not edit it or add a parallel test in an owned area. Recommended fix: lay out the legend and scale as measured furniture, reflow/stack or relocate one when their boxes intersect, and retain a minimum gap. Add a regression assertion over all generated sheets, with `shvatim` as the failing fixture, requiring zero legend/furniture intersection and preserving every legend label/marker. Re-render and inspect the actual PNG/SVG at the intended print scale before accepting the change.

## Standalone SVG defect in tracked exports

The two tracked `.svg` exports are not valid standalone XML: both contain `&nbsp;` references (for example, `images/atlas-export/avraam.svg:425`), but have no HTML DTD declaring that entity. Python's strict XML parser rejects both at line 425; `@resvg/resvg-js` 2.6.2 rejects them with `unknown entity reference 'nbsp'`. They also contain no `<style>` element: class styling is placed in the HTML `<head>` at `scripts/lib/sheet-engine.js:1239`, outside `#sheet-svg`, while `scripts/atlas-export-sheet.js:83` serializes only the SVG element. Thus the standalone asset loses authored paint/typography as well as failing strict XML parsing.

The active #2448 exporter diff now appears to address both problems: it clones the SVG, embeds the sheet stylesheet, uses `XMLSerializer`, and reopens the exact SVG bytes for a standalone paint check. That candidate path was not executed here; the existing exact-head CI audit W241 reports that none of the eight successful jobs invoked the sheet/export commands. Chromium/Playwright are unavailable locally, so candidate runtime behavior remains unverified.

No print paper size or effective DPI is specified in the current contract, so these are confirmed artifact defects, not a claim about missing `pHYs` metadata or a particular physical print size.
