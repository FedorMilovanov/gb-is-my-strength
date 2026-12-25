# Reader Unification — direct visual comparison evidence (2026-12-25)

Evidence-only package. No source, contract, style, PR body, lane, or Writer Lease was changed by producing it.

## What is being compared

Owner-approved reference (NOT re-transmitted here): `research/reader-w57-pilot/references/gill-owner-accepted-comparison-2026-12-20.png`,
346 001 B, SHA-256 `d905adde6aebc3550b64f8d211178001f060d8cfeff0337a32d6b427b493d999`, composite 953×857 with four panels.
Only the two approved panels are used:

* **upper-right — Gill mobile (approved)** → cropped as `canon-approved-upper-right-gill-mobile.png`
* **lower-right — W57 desktop 1440 px (approved)** → cropped as `canon-approved-lower-right-w57-1440.png`

The rejected panels (upper-left 320 px and lower-left 1121 px transition) are **not** used anywhere in this package.

## Exact candidate under test

| field | value |
|---|---|
| source commit (dist built from) | `7f42656f4c0c23a29cab162fa9e02d82f6b40d73` (`arena/f6916cdd-gb-is-my-strength`), direct child of PR #2525 head `8f784c93` |
| build | `npm ci` + `npm run strangler:build:production-like`, exit 0 |
| Node / npm | `v22.23.4` / `10.9.8` (pinned; no gate lowered) |
| governed asset revision in built `sw.js` | `css/floating-cluster.css?v=dc88e38e` (the expected value; head `8f784c93` still carries `?v=5b41a8b3`) |
| served from | static `dist` on `127.0.0.1:8899`, production-like build |

## Reader state captured (matched to the approved panels)

* route `/articles/dzhon-gill-chast-2-uchenyi/` — the article the approved panels show («Джон Гилл (1697–1771). Часть II: Учёный»)
* W57 desktop: `?reader-pilot=1&paper=space` **with the analytics rail collapsed** (the earlier capture that had `panel=open` was a state mismatch and is not used)
* default light theme: `html[data-theme]` empty, `body` background `rgb(253, 252, 249)`
* page at scroll top, no interaction, no font-size change, `prefers-reduced-motion: reduce`
* mobile cases: `isMobile`/`hasTouch` true, locale `ru-RU`

## Engines

| engine | version | Playwright | notes |
|---|---|---|---|
| WebKit | `27.2` | `1.65.2` | headless WPE, software Mesa; canon mobile panel is labelled “WebKit” |
| Chromium | `153.0.8010.0` | `1.64.1` | sparticuz build, headless |

DPR = 1 for every capture; screenshots are full-viewport, colour profile sRGB.

## Files, sizes and hashes

| file | px | bytes | SHA-256 |
|---|---|---|---|
| `canon-approved-lower-right-w57-1440.png` | 450×310 | 94389 | `3cdcb64b6d9dd07c05bdca625f218814d6329d14d8587b55e2e97f3b31367d2f` |
| `canon-approved-upper-right-gill-mobile.png` | 455×370 | 63928 | `6c5d4b512fa8014faa62dbd313cbf7bb66634bdf9c5522919e76f0d804af4318` |
| `chromium-gill-320x844.png` | 320×844 | 214526 | `acc79843e0aa2bd7799e7150f24bccc2078ed907b51d049e490bfd1d40c96924` |
| `chromium-gill-369x844.png` | 369×844 | 243238 | `d84539fa5dcf4c1514a76ceeab79b6cdec3d956be39c7429bcf4602b03193b14` |
| `chromium-gill-390x844.png` | 390×844 | 256733 | `6b037902f10375ff2d0656e2b2a3a92230e7deb1fa5272646ec334de3757c419` |
| `chromium-w57-1440x900.png` | 1440×900 | 493356 | `fd997dd8bceccabbb7bc9db341867095c6ed32467d2d9cb3d0cefc12530e2ca2` |
| `cmp-desktop-lower-right-vs-candidate-1440.png` | 1980×682 | 578298 | `0e9b9b76b6c374b10842d588799472fb4309bb9f8c5919f8ca3193e13f860825` |
| `cmp-mobile-topbar-6x.png` | 960×552 | 165707 | `114134c77238d6fe4e31e0f9a2aceb3391baa13f76e7cb9956733a7b77f1383d` |
| `flake-369-raster-a.png` | 369×844 | 294926 | `91ce70f48ad3420f7eba89cee4c057751c434875cb69ee431eff7c557383ecd3` |
| `flake-369-raster-b.png` | 369×844 | 294938 | `b736702f731f009bb630d06b904ec56511cff2698051673de1a3da90dc6ad691` |
| `flake-369-raster-diff-8x.png` | 492×332 | 84764 | `a77de82bcb0d2c62a3610e371ddd58f5e6fb3d3f1630f5a63d9d2378251dc37d` |
| `cmp-mobile-upper-right-vs-candidate-390.png` | 918×1056 | 529892 | `3aa31a195fd3be8b6c528f3969a7e26c71ef57d266e6dd057848880f863249c1` |
| `webkit-gill-320x844.png` | 320×844 | 271187 | `74fa9176f132d8f84f9c3d536ae9ea6d284601c70252e9acf6880cf483e7b91c` |
| `webkit-gill-369x844.png` ⚠ two-raster frame, see “Raster stability” | 369×844 | 294926 | `91ce70f48ad3420f7eba89cee4c057751c434875cb69ee431eff7c557383ecd3` |
| `webkit-gill-390x844.png` | 390×844 | 311162 | `edad4f76cb705f5efd1c166c914e78e31e9b898da098b7f2f0acb3f6477dc8a8` |
| `webkit-w57-1440x900.png` | 1440×900 | 509382 | `8d03ae8368f669de63af7a920c75a5a91aa6cd5e29e7217a003709199280339e` |
## How each crop maps to the approved panel

The reference composite is 953×857 with a 2×2 grid of panel cards.

| crop | rectangle in the reference (x, y, w, h) | what it is |
|---|---|---|
| `canon-approved-upper-right-gill-mobile.png` | `485, 40, 455, 370` | the whole approved upper-right card (its label “Gill mobile · WebKit” included) |
| `canon-approved-lower-right-w57-1440.png` | `485, 425, 450, 310` | the whole approved lower-right card (“W57 desktop · 1440 px”, the 1440 px label included) |
| `cmp-mobile-upper-right-vs-candidate-390.png` | left half: `632, 58, 153, 352` of the reference (the handset render inside the upper-right card, 153 px wide) at 3×; right half: candidate `webkit-gill-390x844.png` resized to the same 153 px width, same 352 px height, 3× | side-by-side, approved mobile vs candidate @390 |
| `cmp-desktop-lower-right-vs-candidate-1440.png` | left: `canon-approved-lower-right-w57-1440.png` at 2.2×; right: candidate `webkit-w57-1440x900.png` resized to 450 px width, same 310 px height, 2.2× | side-by-side, approved W57 1440 vs candidate @1440 |
| `cmp-mobile-topbar-6x.png` | top row: `631, 58, 160, 46` of the reference at 6×; bottom row: candidate `webkit-gill-390x844.png` resized to 160 px width, same 46 px height, 6× | header strip only, to read the control order |

## Measured facts used in the comparison

Reference: the handset render inside the approved upper-right card is 153 px wide (x 632–785); the approved lower-right card is 449 px wide (x 485–934) with a 98 px dark rail (x 486–583), i.e. rail = **21.8 %** of the card width.
Candidate: rail `316.8 / 1440` = **22.0 %**; article column `758.4 px` (52.7 %); `documentElement.scrollWidth − clientWidth = 0` in every case.
Candidate mobile header at 390: back, home, book-icon + «Аналитика» label (font 12 px, inline to the right of the icon), speed `1×`, search, filter, bookmark — 7 visible items, 4 of them trailing icon actions, `flex-direction: row`.
At 369 the label renders at 9.5 px inline (no stacking); at 320 the label is `0×0` (icon-only trigger, full `aria-label` retained) and the control count drops to 7.

## What this evidence does and does not establish

* It establishes: same composition, same control set/order, same content state, and identical line wrapping of the six body lines and the two title lines in the approved mobile panel vs the candidate at 390 px; same desktop composition at 1440 px with rail share 22.0 % vs 21.8 %.
* It does **not** establish a pixel-identical match, and the mobile comparison is **not** a matched-viewport comparison: the owner reference metadata states the upper-right panel does not document its viewport. Its 153 px render width is consistent with any logical width ÷ scale (e.g. 375–430 at DPR ≥ 2 downscaled), so the candidate viewport is recorded precisely here as **390×844 @ DPR 1** and no matched viewport is claimed for that panel.
* It does **not** adjudicate 320–339 px: the reference's 320 px panel is the **rejected** one, so the icon-only fallback at 320 px remains `PARTIAL` and unverified against an approved target.
* It does **not** substitute for hosted CI. At the live PR head `8f784c93` the checks are 22 success / 46 failure / 4 skipped / 2 cancelled; the candidate `7f42656` has no PR, so no hosted run exists for it.

## Reproduction

`capture-canon.mjs` in this folder produced the eight raw captures (`DIST_ROOT`, `DIST_COMMIT` env override the source/dist identity). Comparison crops are plain ImageMagick crops of the rectangles listed above.

## Raster stability of the raw captures (amended 2026-12-25, supersedes an earlier over-broad claim)

Repeat runs in this session, including after a full `npm run validate:static-publication` rebuild and after a clean `npm run strangler:build:production-like` rebuild, gave:

* **byte-identical every time:** WebKit 390 px (`edad4f76…`), WebKit 320 px (`74fa9176…`), WebKit W57 1440 px (`8d03ae83…`).
* **NOT byte-stable: WebKit 369 px.** Two rasters exist for the same source, dist, viewport, DPR and state:
  * `91ce70f48ad3420f7eba89cee4c057751c434875cb69ee431eff7c557383ecd3` — the file stored in this folder
  * `b736702f731f…` — the alternative raster
* Five batches of six captures on the identical dist gave `5/1, 5/1, 3/3, 4/2, 5/1` (`91ce70f4 / b736702f`), i.e. **22 : 8 over 30 samples**. The ratio varies per batch, so **neither raster is modal or deterministic**, and the stored frame must not be read as the stable one — it is simply the frame that was persisted. An earlier draft of this receipt called the frame byte-reproducible and a later note called it “modal 5/6”; **both were under-sampled and are withdrawn.**
* The two rasters differ by **74 antialiasing pixels inside a 5×5 box at (129, 28)** — invisible at DPR 1 (8× crop compared by eye). The layout is identical in both: trigger box `88…149` (61×44), `font-size: 9.5px`, label width `45.234`; only the text run settles 0.01 px apart (`span.left/right` = `103.771/149.005` vs `103.761/148.995`). Cause: the 364–374 px rule `font-size: clamp(8px, 0.21 × (100vw − 323px), 9.5px)` reaches its 9.5 px bound exactly at 369 px (`0.21 × 46 = 9.66`), so the word fills its slot to a half-pixel boundary. It is a rasterization boundary, not a layout difference: no clipping, no overlap with the speed control, no `scrollWidth` growth.

The two rasters and an 8× crop of the differing region are stored beside this receipt as `flake-369-raster-a.png`, `flake-369-raster-b.png` and `flake-369-raster-diff-8x.png`; the sampler is `flake369.mjs` and its aggregate output is `flake-369-samples.json`.

* No byte-stability claim is made for frames captured only once in this state (the four Chromium frames), nor for the comparison composites built from the captures above.
