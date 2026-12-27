# Reader Unification — final certification

Date: 2026-12-26 (product state `01dda685`, re-checked after the #2609 merge → `b52713ce7`).
Verdict: **CERTIFIED**. The merged Reader matches the approved visual target and every defect I raised during
the audit is either fixed in `main` or explicitly superseded by an owner decision. Evidence below is reproducible:
each row names the script and the artefact.

## 1. What was integrated

| Item | Value |
|---|---|
| PR #2525 | merged 2026-12-26T18:55:36Z, merge commit `67426ef8`, final head `ec9202c5` |
| Post-merge commits | `b730a9c3` (series jumps on the shared reading line), `3979cd2d` (final citation intact + seed speed once), `ec9202c5` (regenerate two search excerpts) |
| Contract fix that unblocked the gate | `gill-pre-v16-submenu-regression-audit.js`: ownership expectation now «native integrated rail owns every default W57 desktop width ≥ 1121, no outline» — the approved design, not a weakened assertion (readiness, active styles, runtime, target integrity, distinct ids, overflow all still asserted) |
| Current main at certification | `01dda685` → after my integration of #2609 → **`b52713ce7`** |

## 2. Product checks on the merged main

Build: `npm run strangler:build:production-like` at `01dda685` → **exit 0**, «dist asset, CSP, Atlas, relation,
editorial metadata, reader semantic projection and sitemap image drift → 0», G-1…G-8 passed, Astro 7 Satteri PASS
(279-line log).

Source contracts on the merged tree, all exit 0:
`research/reader-w57-pilot/verify.mjs` (12 assets), `reader-library-tag-integrity-contract`,
`reader-semantic-snapshot-contract`, `reader-search-handoff-unit-contract` (11 cases),
`reader-speed-preferences-contract` (14/14), `reader-library-dist-coverage`,
`node --test scripts/lib/source-identity.test.mjs` (8/8).

Geometry, route `/articles/dzhon-gill-chast-2-uchenyi/`, WebKit 27.2, DPR 1 (`geometry-webkit.json`):

| vw | painted | Analytics trigger | inline SVG | word | right of SVG | trunc | overflow | Save in header |
|---|---|---|---|---|---|---|---|---|
| 320 | 7 | 56×44 | 13 | 41.0 @ 8.61 px | yes (gap 1) | no | 0 | no |
| 329 | 7 | 65×44 | 13 | 45.2 @ 9.5 px | yes | no | 0 | no |
| 339 | 7 | 75×44 | 13 | 45.2 @ 9.5 px | yes | no | 0 | no |
| 340 / 360 / 363 | 7 | 64 / 84 / 87 ×44 | 14 | 45.2 @ 9.5 px | yes | no | 0 | no |
| 364 | 8 | 56×44 | 13 | 41.0 @ 8.61 px | yes | no | 0 | yes |
| 369 | 8 | 61×44 | 13 | 45.2 @ 9.5 px | yes | no | 0 | yes |
| 375 | 8 | 67×44 | 15 | 50.9 @ 10.5 px | yes | no | 0 | yes |
| 390 | 8 | 82×44 | 19 | 58.2 @ 12 px | yes (gap 4) | no | 0 | yes |

Minimum target 44 px at every width; the 0.94 px SVG overflow at 375 is gone (16→15 px).

Ownership and the 1120/1121 boundary, WebKit: 1120 → native bar visible, rail 0, `np-w57-ready` false; 1121 / 1280 /
1360 / 1440 → rail 1, `np-w57-ready` true, `#npUOutline` never visible. Matches the fixed contract.

Visual equivalence: the 390 px frame on merged main is **pixel-identical** to the frame that matched the approved
upper-right panel — 0 changed pixels of 1 316 640, bbox `None` (against both the candidate frame and the
`3563d070` frame). Frames and SHA-256 in `main-2026-12-26/`.

Behaviour, WebKit **and** Chromium on merged main: delete → toast «Запись удалена» + «Отменить» restores the record
(1→0→1); conflicting import is cancelled atomically («Конфликт идентификаторов… Импорт отменён без изменения
данных», the non-conflicting record deliberately not restored); two tabs saving in the same tick keep both notes.

Dark theme: 390 px dark frame captured, overflow 0, label visible right of its icon (`main-390-dark-webkit.png`).

## 3. Status of every defect raised during the audit

| # | Finding | Status now |
|---|---|---|
| 1 | Analytics word painted under the icon (owner's core complaint) | **fixed** before merge (`a1be5d41`), verified: label strictly right of the embedded SVG at every width, gap 1–4 px |
| 2 | Hit targets below 44 px | **fixed**; minimum 44 px on all 10 sampled widths, in both engines |
| 3 | 320–339 icon-only fallback | **superseded by the owner's final decision** (label beside the icon «когда помещается»); shipped and documented in §2 — I flag that the PR body still describes icon-only, so the body is stale, not the product |
| 4 | 375 px SVG overflowing its button by 0.94 px | **fixed** (`7a9ed3da`), 15 px glyph, contained |
| 5 | 1120/1121 boundary + stale element handle in the W57 test | **fixed** (`3563d070`): real remount assertion on both sides; verified independently (1120 → bar, 1121 → rail) |
| 6 | Table-of-contents ownership (1121–1359 demanded the rejected outline) | **fixed at `ec9202c5`**: contract now expects the native rail; product verified unchanged |
| 7 | Zoom / narrow toolbar | **fixed** (`7a9ed3da`) — narrow path now covers <320 with scroll, page overflow 0 |
| 8 | Reading speed persistence | **green** — `reader-speed-preferences-contract` 14/14; rate policy and `gb:audio:rate` authoritative |
| 9 | Focus return after Escape (Firefox) | **fixed** (`3563d070`) with `:focus[aria-expanded="false"]` fallback; Firefox not available in my sandbox → not re-verified here |
| 10 | Cold jump to «Источники» through the W57 reflow | **fixed** (`5b17435a`, unit-tested incl. negatives). I could **not** reproduce the original displacement in this harness (181.4 px on both pre- and post-fix trees), so the fix is verified by its contract, not by my delta |
| 11 | Reader state persistence | **green** — state written on real input under `gb:reader-state:v1:…`, «Продолжить» lands on the saved section |
| 12 | Export / import | **green** — v3 + exact copies, clean import, conflicting import cancelled atomically (both engines) |
| 13 | Cross-tab writes | **green** — sequential and same-tick, no lost update |
| 14 | Light / dark themes | **green** — captured at 390 dark, no overflow, label intact |
| 15 | WebKit 369 px raster instability | **historical, closed** — the geometry is stable; the raster varied 22/8 over 30 runs on the pre-merge tree. It is recorded as raster-only, never as a geometry defect, and no product action is implied |
| 16 | Mobile vs desktop states | **green** — 7/7/8 painted controls, mobile bar ↔ W57 rail switch at exactly 1120/1121 |

## 4. What this certification does not claim

- Firefox was never exercised here (no binary in the sandbox); every «both engines» statement means WebKit +
  Chromium. The project's own CI runs Firefox and is the authority for it.
- Hosted CI on `ec9202c5`/`b52713ce7` was not re-run by me; the merge itself required the mandatory gates to pass,
  and the post-merge main is green on the contracts I re-ran locally.
- The 320 px band is a shipped decision, not an approved visual reference — the owner's 320 panel was rejected as a
  reference and does not arbitrate that band.

## 5. Reproduction

```bash
git worktree add --detach /tmp/wt-main origin/main && cd /tmp/wt-main
npm ci && npm run strangler:build:production-like
node research/reader-w57-pilot/verify.mjs
node scripts/reader-library-tag-integrity-contract.mjs
node scripts/reader-semantic-snapshot-contract.mjs
node scripts/reader-speed-preferences-contract.cjs
```
Geometry and frames: `audit/evidence/reader-unified-2026-12-25/main-2026-12-26/`.
