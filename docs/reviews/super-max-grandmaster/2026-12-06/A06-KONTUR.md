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

## Standalone SVG defect and exact-HEAD PR #2448 runtime check

The two tracked `.svg` exports remain invalid standalone XML: both contain `&nbsp;` references (for example, `images/atlas-export/avraam.svg:425`) without a DTD declaring the entity. Python's strict XML parser rejects them at line 425; `@resvg/resvg-js` 2.6.2 rejected `avraam.svg` with `unknown entity reference 'nbsp'`. They also have no embedded `<style>` element: class styling is in the HTML `<head>` outside `#sheet-svg`, while the earlier exporter serialized only the SVG element. These are findings against the tracked artifacts, not the candidate output below.

I executed the exporter and renderer from the exact open draft PR #2448 HEAD `71b2d960af272ab857bd8b0807d5407add1be044` in an isolated copy under `.cache/a06-pr2448-run/tree/`, using Node `v22.23.4`, Playwright Core, and Chromium `158.0.0`. No PR-owned renderer/exporter files were changed. The exporter completed successfully for **all 11 registered sheets** (`avraam`, `early-church`, `ishod`, `maccabim`, `melachim`, `nachalo`, `pavel`, `revelation`, `shoftim`, `shvatim`, `yeshua`), producing each SVG, a 1536×960 preview PNG, and a 6144×3840 hires PNG. The candidate exporter’s own standalone reopen/paint validation completed without error on every sheet. Python `xml.etree.ElementTree` also parsed all 11 candidate SVGs successfully, and each contained one embedded `<style>` element. This is positive direct runtime evidence that the candidate resolves the earlier entity/style/standalone parsing failures across the current registered sheet set. Candidate files and previews remain untracked under `.cache/a06-pr2448-run/tree/images/atlas-export/`.

The runtime check did **not** establish full visual correctness. Browser-rendered previews of Shvatim, Melachim, and Yeshua all show the oversized, left-cropped “ВЕЛИКОЕ МОРЕ” label visibly intruding behind/through the upper-left cartouche. In the exact input base map, the source label is `karty/_engine/base-geo.svg:302` (`class="sea-label"`, `x="360"`, `y="672"`, `font-size="26"`); each generated sheet viewBox crops its western part, and the cartouche plate is translucent. A separately inspected `revelation` preview shows the rotated “ЭГЕЙСКОЕ МОРЕ” label cropped at the left edge. Its source is `data/atlas/base/base-geo-mediterranean.svg:161` (`x=1008`, `y=505`, `font-size=15`, `rotate(-52)`); the sheet viewBox starts at x=984. In a Chromium measurement against the candidate-generated sheet, the transformed label bounds extend roughly 137 CSS px left of the SVG viewport. These labels predate standalone serialization, so the visuals do not indicate that the embedded-style or XML fix failed; they indicate a separate unresolved map-viewport/label-layout issue, observed in at least these four candidate previews. This does not establish the issue on all 11 sheets. Root cause/fix ownership should be confirmed with PR #2448, not changed in this audit. Previews: `.cache/a06-pr2448-run/tree/images/atlas-export/{shvatim,melachim,yeshua,revelation}-preview.png`; Shvatim detail: `.cache/a06-pr2448-run/shvatim-top-left-2x.png`.

The independent legend/scale intersections documented above remain confirmed in the exact PR #2448 renderer geometry; successful export does not remove those collisions. W241 also remains relevant: none of the eight successful CI jobs in its audit invoked sheet/export commands, so generic CI success alone was not exporter validation. This manual runtime run supplies direct execution evidence for all 11 registered sheets, but is not a CI regression job or a substitute for future automated coverage.

No print paper size or effective DPI is specified in the current contract, so these checks make no claim about missing `pHYs` metadata or a particular physical print size.
