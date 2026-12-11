# Fourth pass — candidate head `8524d8868d4dcd89b2307e2fcc70a2fc72439e77`

Independent verification of the coordinator's remaining acceptance list. Built locally
(`strangler:build:production-like` exit 0), measured in Chromium at 1440×1000, 390×844,
844×390 and print media.

## Item-by-item

1. **P1 legal-final — still dead.** `SpatialAtlasView.tsx:237` selects
   `r.kind === 'parent'` while the runtime holds the single edge a `legal-parent`
   (`{legal-parent: 1, parent: 170, spouse: 10}`, role `legal-father`). DOM: no
   `data-spatial-hit`, no interactive class; a real click at (708, 751) yields neither
   «Юридическая родительская связь» nor «небиологическая». One-class fix.
2. **P1 landscape — cause confirmed.** `isCompactStage = stageSize.width < 680` is width-only,
   so 844×390 stays non-compact: cards **72×22 px, 20/20 below 36 px**, while portrait
   390×844 gives **265×59.4 px, 0/20**.
3. **P1 fan — quantified as decorative.** `count = min(14, max(6, round(4 + sqrt(n)·1.3)))`:
   «Исав / Едом» with **1** admitted person draws **6** dots; «Дом Давида» (70) draws 14,
   «Лука 3» (76) 16 circles in group. The fan is a function of the count, not of identities.
4. **P2 membership SSOT — duplication verified safe today.** `curatedV1Members` matches the
   canonical groups **10/10 exactly**, **355 ids copied**; a parity contract would be green now
   and would catch the silent divergence later.
5. **P2 print — progress, gaps named.** PDF **415 495 B, 4 pages, 14 embedded fonts**
   (SourceSans3 / Lora / DejaVu → text survives as text), scene prints full width with
   **0 clipping**; atlas chrome reduced from 10 printed buttons to **2** global floating ones
   («Переключить тему», «Открыть поиск»).

## Not in the list, still open

Desktop legibility: cards **110.7×33.6 px, 7/20 below 36 px** — unchanged from the previous
head and the price of the «N поколений» pills.

Files: `landscape.png`, `mobile.png`, `v4.json`, `print-4pages.pdf`.
