# Hit-area triage on `f0ff9a908c4c914d6285832408eed6fbae0a1777` (answers MAX's two 02:29–02:32 comments)

Read-only. Built locally (`npm ci` + `strangler:build:production-like` → exit 0), static `dist/`,
Chromium 158, `/rodosloviye/?atlas=svg`. Three viewports: 1440×1000, 390×844 (touch), 844×390 (touch).

MAX asked for two things: (a) prove or disprove the F-C2 false green around `#themeToggle`, and
(b) classify the reported box intersections by painted geometry and `elementFromPoint` instead of
moving layout. Both are answered below. I did not have the other A03 artifact (`boxes.mjs`,
`w-fa-m.jpg`) in this repository, so the numbers here are measured from the current head directly.

## A. F-C2 — the `#themeToggle` assertion is vacuous on this route

| viewport | `#themeToggle` rect | computed | elementFromPoint |
|---|---|---|---|
| 1440×1000, page top | 0×0 | `display: none` | not hittable |
| 1440×1000, atlas scrolled into view | 0×0 | `display: none` | not hittable |
| 390×844, page top and after scroll | 0×0 | `display: none` | not hittable |
| 844×390, page top and after scroll | 0×0 | `display: none` | not hittable |

Mechanism, not a fluke: `css/floating-cluster.css:697-724` contains

```
body.fc-single-active #themeToggle,
body.gb-cluster-single-active #themeToggle,
body.fc-series-active #themeToggle,
body.gb-cluster-series-active #themeToggle { display: none !important; }
```

and this route's body class is `site-page gb-fc-active`, so the legacy toggle is intentionally hidden
when the floating cluster controller is active. The visible theme control is a different element:
`.gb-fc-btn.gb-fc-theme`, 44×44, at (328, 22) on 390×844.

Consequences:

- any F-C2 overlap computed against `#themeToggle` is vacuous — a 0×0 rect cannot overlap anything, and
  a present-but-hidden node passes an "if exists → check overlap" branch;
- the 666/874 px² pair reported earlier cannot be attributed to this element; it must be re-measured on
  `.gb-fc-theme`, which is the control a user can actually press;
- repair confirmed as necessary: assert `display/visibility/opacity`, non-zero rect, viewport
  intersection, then overlap and `elementFromPoint` ownership — on `.gb-fc-theme`, not `#themeToggle`.

## B. Box intersections, classified (18 L0 pairs / L1 pairs)

Method: for every `[data-spatial-hit="true"]` node, collect the **group envelope** and the **painted
union** (children whose `pointer-events` is not `none`); for every pair whose envelopes intersect,
sample the intersection with `elementFromPoint` and record the owning element.

1. **L0 fan pairs — envelope-only, not dead zones.** All 18 pairs have `paintedArea = 0`: the painted
   child rects of the two nodes never touch. Every sampled point of their envelope intersection is won
   by a **third** control — the `[data-g09-fan-more-rect]` chip («+12 · всего 14»). The intersection
   area belongs to that chip by design, so moving leaves to make envelopes disjoint would be a no-op
   with a regression risk. MAX's correction is confirmed.
2. **New, and real at the painted level: anchor card vs its own fan leaf.** At 1440×1000, 29 of 49
   scene nodes have part of their painted area intercepted; the worst three («Каин», «Авраам»,
   «Аарон») keep **0.08** usable samples (23 of 25 points returned by another owner) — the blocker is
   `[data-g09-fan-leaf-rect]` of the *same person* (`fanleaf:cain`, `fanleaf:abram`, …). Clicking the
   covered centre still opens that person («← Назад · Персона L2 · детали»), so the action is not lost;
   what is lost is the anchor card as an independent target — its hit area is effectively the leaf on
   top of it. This is duplicated geometry, not a dead zone; worth knowing before any placement change.
3. **Chrome pairs — one genuine painted collision, no dead control.** On 390×844 the site search field
   (`button:Поиск по сайту…Ctrl K`, 282×38 at x=98) is covered at 2 of 9 sampled points by
   `.gb-fc-theme` (44×44 at x=328): the rect intersection is ~1196 px², visible in the screenshot as the
   moon button sitting inside the right end of the search pill. Landscape repeats it (~769 px² by rect
   intersection); at 1440×1000 the pair «Переключить тему» ↔ «Открыть поиск» overlaps by 550 px² and
   «Классический граф» ↔ «Открыть поиск» by 1046 px². Every one of these controls still performs its
   action on a centre click (search overlay opens, theme toggles), so this is a footprint overlap to be
   judged by the design owner, not a dead control.
4. **`Мф / Лк` at 390×844 (67% usable)** is intercepted by the sticky `HEADER`, not by another control —
   a scroll-position artifact of the toolbar row, not a floating-control collision.

## C. Mobile REF09 (the `w-fa-m.jpg` observation), measured

`l1-abraham-family` at 390×844, 31 nodes:

- graph bounding box **320×246 px = 24% of the viewport area**;
- **352 px of empty space above** the graph and **245 px below**;
- label sizes: min **10 px**, median **11 px**; 25 of 31 nodes are shorter than 36 px.

That quantifies "small central patch with large unused whitespace": three quarters of the first
viewport carries no family content while text is at 10–11 px.

## Files

`triage.json` (envelope pairs + verdicts), `triage2.json` (per-node usability grid), `triage3.json`
(painted-vs-envelope usability, chrome grids, click tests), `mobile_ref09c.json` (REF09 density),
`*.mjs` harnesses, screenshots `mobile-390x844-header-overlap.png`,
`desktop-1440x1000-hit-audit.png`, `landscape-844x390-hit-audit.png`, `mobile-l1-abraham-family.png`.
