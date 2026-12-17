# Tenth pass — candidate head `8d09404dd` (after `63c03fcd1` + merge of `main`)

Read-only re-measurement of the head that answers W453 ("visual loop overlaps, REF09 mobile layout,
F-C2 theme chrome clearance"). Built locally: `npm ci` + `npm run strangler:build:production-like`
→ exit 0, Chromium 158, `/rodosloviye/?atlas=svg`.

## Delta against `f0ff9a908`

### 1. Legal-final segment — unchanged and still correct

`data-spatial-hit="true"`, `role="button"`, `tabindex="0"`; 21/21 sampled points along the 40 px
segment reach the legal group; 5/5 real mouse clicks (centre, ±4, ±10 px) open
«Юридическая родительская связь»; `Enter` opens it and `Escape` returns focus to the segment.

### 2. Fan leaves — desktop fixed, tablet still short

| viewport | `f0ff9a908` leaves | `8d09404dd` leaves | below 36 px |
|---|---|---|---|
| 1440×1000 | 93.3×20.6…27.7 | **91×36.6** (min 35.5) | 26/28 → **3/28** |
| 768×1024 | 83.6×18.5…24.8 | **79.7×32.1** (min 31.1) | 27/28 → **25/28** |
| cluster pills 1440 | 128×40.1 | 130.9×41.1 | 0 |
| «+N · всего M» chips | 93.3×27.7 | 91×36.6 | 0 |

### 3. Mobile REF09 (390×844, `l1-abraham-family`) — coverage fixed, type size not

| metric | `f0ff9a908` | `8d09404dd` |
|---|---|---|
| graph bbox | 320×246 | **329×679** |
| share of viewport area | 24% | **68%** |
| nodes in first viewport | 8 | **30 of 32** |
| median card height | — | **78 px** |
| cards below 36 px | 25/31 | **9/32** |
| name text size (min / median / max) | 10 / 11 / — | **10 / 10.8 / 14.5 px** |

So the vertical projection now uses the stage height, but the person names are still 10–10.8 px — the
W457 target "readable names (not 10–11 px)" is **not** met.

### 4. Missing-person footnote — not found in the DOM

At 390×844 in both L0 and L1 the only caveat-like string on the page is the legend
«Перерыв поколений / материнская». No «мать не указана / не записан / нет данных» style footnote
was found in the rendered text (searched `p, li, figcaption, div, span, small`).

### 5. Landscape — structurally unchanged

844×390: stage 844×279, pills 194.4×52.6, persons 188.3×54.7, legal chip 170.1×24.3; content extent
**2879 px** in the 844 px stage, default camera leaves **5/21** nodes fully inside, legal chip at
x≈2450. Pan works (a drag inside L1 moved the camera from `translate(460.00,-216.84)` to
`translate(520.00,-171.84)`), Back restores `translate(460.00, 85.04) scale(0.5548)` exactly.
Per the coordinator's 12‑15 note, the L1 Back focus target (the `house-of-david` cluster group) is
**not** treated here as a regression.

### 6. Print — unchanged, still leaks the injected floating controls

4 pages, **364 764 B**, 14 embedded fonts, scene 1440×869, 0 elements outside the scene box,
**2 printed buttons** — still `#gbFloatingControls` (`.gb-fc-theme`, `.gb-fc-search`), i.e. the
route-level print leak identified in v9 remains open; it belongs to the floating-control owner lane.

## Files

`legal-deep.json`, `card-taxonomy.json`, `offscreen.json`, `camera-focus.json`, `print.json`,
`mobile-ref09.json`, `mobile-l1.json`, `print-4pages.pdf`, harnesses `v6*.mjs`/`mobile_*.mjs`,
screenshots `desktop-1440x1000.png`, `tablet-768x1024.png`, `landscape-844x390.png`,
`legal-inspector-keyboard.png`, `mobile-l1-abraham.png`.
