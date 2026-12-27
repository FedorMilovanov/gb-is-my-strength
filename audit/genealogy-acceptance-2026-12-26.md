# Genealogy — first-pass acceptance on `main` (`01dda685`)

Route: `/rodosloviye/` ("От Адама до Христа"), the only genealogy route in the built site (one 334 KB document).
WebKit 27.2, light + dark, 1440×900 and 390×844, DPR 1, real dist build (`strangler:build:production-like` exit 0).
Scripts: `/tmp/audition/gene.mjs`, `gene2.mjs` (same selectors as the Reader certification harness).

## 1. What the section actually is

| Measure | 1440 | 390 | 390 dark |
|---|---|---|---|
| load (ms, `waitUntil: load`) | 397 | 346 | 335 |
| page errors | 0 | 0 | 0 |
| DOM nodes | 1546 | 1546 | 1547 |
| visible `<svg>` | 23 | 25 | 25 |
| `<canvas>` | 0 | 0 | 0 |
| body text | 2087 chars | 2089 | 2089 |
| document height | 2758 px | 3989 px | 3989 |
| horizontal overflow | 0 | 0 | 0 |
| focusables | 40 | 44 | 44 |
| landmarks (`main`/`header`/`nav`) | 3 | 3 | 3 |

Verdict on the product shape: this is a **reading page**, not an explorable tree. The genealogy is rendered as
static markup with thin decorative SVG rules; there is no canvas, no per-person interactive node graph, no pan
surface. Loading is fast and the dark theme is geometry-identical to light. For the brief's framing («central entity
is the biblical genealogy, not a story collection») the section currently satisfies the *content* half and not the
*exploration* half — and the exploration half is exactly what #2536 (G09 SVG-first spatial atlas, 78 files,
currently `BLOCKED`) proposes. That PR is the right next deep engagement; it should not be judged by the current
page's limitations.

## 2. Defects found (all small, all site-wide components, none genealogy-specific)

| Target | Size | Where | Note |
|---|---|---|---|
| `heading-anchor` «Скопировать ссылку на раздел» | 14×14 | article headings, incl. this page | worst offender; the control is a real button with an accessible name but a 14 px hit box |
| `ss-btn` «Скопировать цитату» | 36×36 | selection surface | 8 px short of the 44 px floor used everywhere in Reader |
| `gb-fc-btn` (theme, search) | 38×38 | floating cluster | same cluster the Reader contracts already police at ≥43.9 px |
| `sd-close` «Закрыть» | 42×42 | sheet header | 2 px short |

Because these are shared chrome, they are a **site-wide** a11y gap rather than a genealogy regression: the Reader
work fixed the Reader's own 44 px floor and left the older floating cluster and heading anchors at 36–42 px.
Reviewed together they are one cheap change (three CSS rules), and they affect every article, not just this page.

Visible SVGs without `aria-hidden`, `role` or `<title>`: **7**. They are decorative rules; screen readers normally
ignore an unlabelled `svg`, so the impact is small, but the Reader's own convention is an explicit `aria-hidden="true"`
and these should follow it rather than rely on default behaviour.

## 3. Not verified

- Data accuracy and sourcing of the genealogy itself (the page's own truth claims) — editorial work, not a browser
  check; the sources block and per-person citations need a human domain read.
- Relationship navigation, character↔map links, chronology switching: **do not exist on this route**, so there is
  nothing to exercise. That capability lives in #2536 and in the map section, not here.
- Firefox.

## 4. Recommendation

1. Land #2536's spatial atlas (or a slice of it) before spending more acceptance effort on `/rodosloviye/` — the
   page is fine at what it does; the missing capability is elsewhere.
2. A single a11y patch for the four shared chrome targets (14/36/38/42 px → 44 px) plus explicit `aria-hidden` on
   decorative SVGs would raise the floor for every article page. It is not Reader-scoped, so it should be its own
   small PR, not folded into Reader work.
