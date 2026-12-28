# Maps / Biblical Atlas — independent acceptance, 2026-12-26

Product: `origin/main = b52713ce7`, build `strangler:build:production-like`,
served at `http://127.0.0.1:8911`. Engine: WebKit (Playwright 2388 build via
`/tmp/arena-webkit-clean3/launcher.sh`). Chromium/Firefox: not run (see
non-claims). Every number below is a measurement on the built product, not a
reading of PR titles or design docs.

## Route map (what actually exists)

| Route | Title | Surface |
|---|---|---|
| `/map/` | Атлас исследований | Real interactive graph: `.atlas-app[data-zoom-level]`, one `<svg>`, 61 `.atlas-node` (+halo/core/glint), 85 `.atlas-edge`, `.atlas-zoom-controls` (3×44×44), view toggles graph/list, `.atlas-detail` aside |
| `/karty/` | Библейские карты | Listing page: 1 `<img>`, 3 `<svg>`, 0 buttons, 0 markers, 1 248 chars, `data-karty-published-list` |

So the atlas product lives at `/map/`; `/karty/` is the published-map index.
Findings below are about `/map/`.

## Scenarios executed (real input, real state)

1. **Load** — 217 ms (1440), 245 ms (390 light), 251 ms (390 dark); **0 page errors** in all three.
2. **Zoom by control** — `.atlas-zoom-controls` buttons `Приблизить / Отдалить / Показать всю карту`, each 44×44 at every width. Click scales the graph (first node 89×41 → 121×54).
3. **Zoom by wheel** — over the stage: `data-zoom-level` overview → cluster, node geometry scales accordingly.
4. **Pan by drag** — 120×60 px drag moves the graph (node x 1016 → 896), no jitter, no lost pointer capture.
5. **Object selection** — click/tap a node: `.atlas-detail.is-open` appears, `?focus=<slug>` is written to the URL, `.atlas-app.has-detail` set, detail text 465–512 chars.
6. **Keyboard** — all 61 nodes are `role="button"` with `aria-label`, and the graph uses a **roving tabindex**: exactly one node carries `tabindex="0"` at any time, the other 60 sit at `-1`. Arrow keys move both focus and the tab stop (measured: `ArrowRight` `…chast-2-uchenyi` → `…chast-4-ekzeget`, still one tab stop afterwards); `Tab` leaves the graph; clicking a node moves the tab stop to it. `Enter` opens the detail; `Escape` closes it; **focus stays on the initiating node** (never lost).
7. **Announcement** — `.atlas-detail` is `<aside aria-live="polite">`, so the panel is announced even though focus does not move into it.
8. **Deep link / persistence** — reload with `?focus=dzhon-gill-chast-2-uchenyi` re-opens the same detail with the same 465 chars. Zoom level and pan survive reload.
9. **Reset** — at 1440 `.atlas-reset` returns `data-zoom-level` to `overview`, closes the detail, clears `?focus=`.
10. **List view** — at 1440 renders **61 rows, all focusable**, no overflow.
11. **Extremes** — 6 rapid zoom-ins: no `NaN`/`Infinity` in node transforms, no horizontal overflow, detail stays inside the viewport.
12. **Dark theme** — 390 dark and 1440 dark: identical geometry, 0 overflow.

Screenshots: `map-atlas-390.png`, `map-atlas-390-dark.png`,
`map-atlas-1440-dark.png` in this directory.

## Verdict: the atlas is a working product, with two mobile defects

Verdict **ACCEPTED on desktop** (graph, keyboard, deep-link, reset, list,
performance). **Two mobile issues remain**, both measured: M-1 is an AA failure,
M-2 is a deliberate responsive choice whose accessibility cost should be an
owner decision.

### M-1 (P1) — mobile overview fails WCAG 2.2 AA 2.5.8

390×844, `data-zoom-level=overview`, 61 nodes:

| Metric | 390 | 1440 |
|---|---|---|
| smallest node side | **23 px** | 38 px |
| median node side | 27 px | 40 px |
| nodes below 24 px | **1** | 0 |
| nearest neighbour (centre-to-centre) | **20 px** | 36 px |
| node pairs closer than 24 px | **25** | 0 |
| node pairs closer than 44 px | 117 | 23 |

2.5.8 needs ≥24×24 CSS px **or** the spacing exception (24 px-diameter circles
centred on the targets must not intersect). On mobile both fail: one target is
23 px, and 25 pairs sit inside the 24 px circle. The primary interaction
surface of the atlas is therefore below AA on touch.

Fix options (design decision, not applied unilaterally):
- raise the overview scale on coarse pointers so nearest-neighbour ≥ 24 px, or
- give coarse pointers a larger invisible hit circle **plus** enough separation
  that hit areas do not overlap (117 overlapping pairs must come down), or
- surface the list view on mobile (see M-2), which removes the need to hit a
  node at all.

### M-2 (P2) — the text fallback exists at 1440 and is deliberately absent on phones

The hiding is **intentional responsive design**, not a clip accident:

```css
@media (max-width:1280px){ .atlas-reset{display:none} .atlas-filter-trigger{display:flex} }
@media (max-width:980px){  .atlas-view-switch{display:none} .atlas-filter-trigger{display:flex} }
@media (max-width:680px){  .atlas-zoom-controls{right:12px;bottom:68px}
                           .atlas-zoom-controls button{width:44px;height:44px} }
```

At 390 «Фильтры» opens a real sheet (`aria-expanded="true"`, a «Закрыть фильтры»
button, 7 theme groups with counts: «Все материалы 61», «Джон Гилл 6», «Нагорная
проповедь 5», «Биографии служителей 1», «Баптисты России 10», «Трудные тексты
7», «Библейские карты 2»). So mobile is not left without navigation — it is left
without the *text list*.

The consequence worth an owner decision: at 1440 the list view renders **61 rows,
all focusable**, giving a person who cannot hit a graph node a way to reach every
article. Below 980 that view does not exist at any width, and the remaining paths
are (a) a 23–27 px node in the graph (M-1) or (b) a theme filter that still ends
at those same nodes. The fallback disappears exactly where the targets are
smallest.

Recommendation, not applied: keep `.atlas-view-switch` (or an equivalent text
list) available on phones, or make the filter sheet list the articles of the
selected group. Either removes the dependency on hitting a small node.

## Non-claims

- No Chromium or Firefox run: the sandbox has one working WebKit path and a
  Chromium build that needs sandbox-specific launch flags. No CI run either —
  hosted jobs were queued, not executed, at the time of writing.
- Pinch-zoom not simulated (WebKit multi-touch gestures are not reachable
  through the Playwright API used here); wheel and button zoom cover the
  transform logic.
- Geographic/historical accuracy of the atlas content was **not** assessed —
  this is a geometry, interaction and accessibility acceptance, not a review
  of map scholarship.
- `/karty/` was inspected structurally only (1 image, no interaction surface).

## Reproduction

```
node /tmp/audition/mapfinal.mjs            # scenarios + persistence + list
node /tmp/audition/mapspacing.mjs          # 2.5.8 sizes, nearest-neighbour, panel semantics
node /tmp/audition/mapkbd2.mjs             # keyboard Enter/Escape focus path
node /tmp/audition/mapnode.mjs             # node ARIA inventory, tab sequence
```
