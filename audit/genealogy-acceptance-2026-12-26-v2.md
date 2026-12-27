# Genealogy — independent acceptance, second pass (corrections + measurements)

Product: `origin/main = b52713ce7`, `strangler:build:production-like`, served at
`http://127.0.0.1:8911`. Engine: WebKit. Supersedes
`audit/genealogy-acceptance-2026-12-26.md` where the two disagree.

## Why this is a second pass

The first pass (`genealogy-acceptance-2026-12-26.md`) measured only the first
viewport of `/rodosloviye/` and concluded "reading page, no canvas, no
pan/zoom, exploration lives elsewhere". **That conclusion was wrong**, and the
error was mine: the interactive tree is at `#genealogy-tree`, 1 967 px down the
page, and its controls do not use the class names I guessed at
(`.react-flow__controls`). This document replaces those statements.

## What is actually there

| Element | Fact |
|---|---|
| Page | landing hero «От Адама до Христа» + embedded React Flow tree (`#genealogy-tree`, 1 440×595) + methodology section; total height 2 758 px |
| Tree | **154 `react-flow__node`**, 154 in view at `data-zoom-level` fit, minimap present |
| Zoom controls | `.atlas`-style toolbar: **«Приблизить» 44×44, «Отдалить» 44×44** at both 1440 and 390, plus a fit control and «Сбросить» in the graph footer («Фокус: 149 из 149 · Сбросить») |
| Wheel zoom | works: `translate(589.115676px, 26.402973px) scale(0.035878)` → `translate(556.521545px, -173.835716px) scale(0.062468)` |
| Drag pan | works at 1440 and with touch drag at 390 (viewport transform changes, no jitter) |
| Search → camera | typing «Иаред» moves the viewport to `translate(-3792px, -1089.7px) scale(1.2)`; clearing shows the family in view (Енос/Каинан/Малелеил/Иаред at x≈617) |
| Node → detail | clicking «Адам» adds **+2 435 characters** of detail content (body text 2 087 → 4 522) and keeps focus on the node |
| Keyboard open | `Enter` on a focused node does the same (2 087 → 4 522) |
| Dark theme / overflow | 0 horizontal overflow at 390 and 1 440, 0 page errors in every run |

So the tree is a real explorable product with zoom, pan, minimap, search-driven
camera travel and person details. That is a materially better result than my
first pass reported.

## Defects that survive measurement

### G-1 (P1) — 149 of 154 person nodes are unreachable without a mouse

At both widths: `154` nodes, **`5` with `tabindex="0"` and `aria-label`**, `149`
with no role, no tabindex and no accessible name (measured after full mount,
2.5 s, twice). The five named ones read like
«Адам: открыть сведения и семью», «Ной: …», «Авраам: …».

Consequence: a keyboard or screen-reader user can open the details of five
people out of one hundred and fifty-four. The rest exist only as mouse targets.
This is the single largest accessibility gap in the section and it matches what
the blocked exploration work is meant to fix.

### G-2 (P2) — the person search is a combobox that never opens

The input is `role="combobox" aria-autocomplete="list"`. After typing
«Давид» / «Авраам» / «Иаред»: `aria-expanded` stays **`false`**, no
`aria-controls`, no `aria-activedescendant`, and **no `[role=listbox]` or
`[role=option]` ever appears**. The only user-visible effect is that the camera
travels to the matching person. A screen-reader user therefore gets no result
list and no announcement; a sighted keyboard user cannot see or pick a match
other than by watching the canvas move.

### G-3 (P2) — link-sized targets below the 24 px floor

At 1440: «Скопировать ссылку на раздел» is **14×14** (two instances), and
«Открыть древо →» / «К сравнению →» / «Понять статусы →» are 20–23 px tall. At
390 the same three CTA links are 20 px tall. Nothing here is a toolbar button —
they are standalone links, so the inline-text exception of WCAG 2.5.8 does not
 apply to the 14×14 icon buttons; the CTA links need a spacing check before
being called a violation.

## Corrections to the first pass, item by item

| First pass said | Measured now |
|---|---|
| "no canvas, no pan/zoom surface" | React Flow tree with 154 nodes, wheel zoom, drag pan, minimap, zoom buttons 44×44 |
| "4 shared-chrome targets below 44 px" | two are `Приблизить/Отдалить` at 44×44; the real small ones are the 14×14 copy-link buttons and 20–23 px CTA links |
| "7 unlabeled decorative SVGs" | not re-measured in this pass; the dominating issue is G-1 (149 unnamed person nodes), not decorative SVGs |

## Disposition

Nothing here is fixed in this pass. G-1/G-2 are the substance of the blocked
exploration rework (#2536, ASTRO MAX's lane): editing the tree in parallel is
exactly what the standing instruction forbids. The measurements are posted to
the PR so the owner can prioritise with numbers, and G-3 is a small, separable
target-size fix in shared chrome.

## Non-claims

- WebKit only in this environment; Chromium/Firefox not run here (CI does).
- Pinch-zoom on touch was not simulated; touch drag-pan was.
- Person-detail *content* correctness was not reviewed; only that it opens.
- `Escape` does not dismiss the opened detail, but the detail may be a page
  section rather than a dismissible panel, so this is recorded as an open
  question rather than a defect.

## Reproduction

```
node /tmp/audition/gentree.mjs     # zoom buttons, wheel, pan, in-view nodes
node /tmp/audition/genctrls.mjs    # control sizes, focusable/named counts, small targets
node /tmp/audition/genenter.mjs    # Enter opens the detail, Escape does not close
node /tmp/audition/genflow4.mjs    # 5 of 154 nodes focusable, search camera travel
node /tmp/audition/genclick.mjs    # node click adds +2435 chars of detail
```
