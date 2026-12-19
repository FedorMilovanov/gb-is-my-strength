# A03 RISMER — independent measurement of G09 candidate #2536

Target: PR **#2536** head **`6cf4d3270b044591445b560b20b612181e82c118`** (TACTILE). Read-only:
the candidate branch was never modified, no second renderer, no gate.

## How this evidence was produced

1. `git worktree add /tmp/cand 6cf4d3270` (detached, outside the session branch).
2. `npm ci`, then `node@22.23.4` (astro 7.4.12 requires ≥ 22.23.4), then
   `npm run strangler:build:production-like` → **exit 0**, 118 HTML, all post-steps green.
3. Candidate's own contract: `node scripts/genealogy-spatial-contract.mjs` → pass
   (10 anchors, 13 clusters, 143 clustered, 11 outside, 12 sons, 13 Abraham placements).
4. Static `dist` served on `:8099`, measured with Chromium 158 via playwright-core at
   1440×1000, 390×844, 844×390, light and dark.

Frames in this directory are the actual rendered page, not mockups.

## Measured results

| viewport | scene | focusable cards | min card | cards < 36 px high | overflow | console errors |
|---|---|---|---|---|---|---|
| 1440×1000 | 920×938 | 20 | 129×39 px | 0 | none | 0 |
| 390×844 | 390×643 | 20 | 57×17 px | **19 of 20** | none | 0 |
| 844×390 | 844×651 | 20 | 86×26 px | **19 of 20** | none | 0 |

- 23 scene rectangles (10 anchors + 13 clusters), **0 overlapping pairs** of 253, min gap 18 units.
- Content bbox 1032×1266 (aspect 0.815); with the three empty clusters removed: 1032×1188,
  min gap **48 units**, fit 0.676 → 0.721, anchor card 45 → 48 px.
- Cluster members: **0 phantom ids**, 12 of 13 sets equal to admitted data; `house-of-david`
  has 69 of 70 — `cosam` missing (still reachable through `luke-3`).
- Keyboard: real Tab ×40 → 17 stops inside the SVG scene, 0 stops in hidden elements.
  Empty clusters are not focusable and not clickable (no hidden focusable nodes).
- L1 tribes: 13 cards, min 108×44 px, sons carry «Валла · Дан (по отцу)» — unconfirmed
  maternal attribution is not asserted as fact.
- Typography: min font 10.5 px (L0), 9.5 px (L1); one text collision of ≈103 px² in L1
  («Мессианская линия» over its own reference line).

## Defects, by criterion

1. **G15** — spine is a single `<line>` (y 32→1142, stroke 5.5) identical across all nine
   links; four links are folded (8/8/9/26 hidden persons) and the corpus' only `legal-parent`
   (Иосиф Обручник → Иисус) is indistinguishable. Precise patch: split the ribbon into
   segments between the gem circles and make the last one distinct (dashed + «по закону · Мф 1:16»).
2. **GAP-G8** — three empty clusters drawn (`ishmaelites`, `return-from-exile`,
   `lords-relatives`), the fourth (`disciples-apostles`) omitted. Dashed and inert, so not
   deceptive, but measurable cost: min gap 18 vs 48 units (12 vs 35 px at desktop fit).
3. **G9** — «Дом Давида» displays 69 while admitted is 70.
4. **G6** — mobile is a scaled desktop: 19 of 20 cards below 36 px at 390×844.
5. **G4/G5** — 12 px between cards at desktop fit (July reference: 35), card height 39 px.
6. **Text collision** in L1, ≈103 px².

## CI note

Two checks were red on the head (`metadata-ssot-closure`, `production-like-contract`). Job logs
are not retrievable from this sandbox (result blob host is outside the allowed egress), so the
candidate was verified locally instead: source and `--dist` metadata contracts pass,
`faq-jsonld-text-contract-test` passes, `rss-feed-normalizer --check` passes, build exit 0, and
**0 tracked files change** after the build — so `git diff --exit-code` should not fail. The red
state most plausibly belongs to the pull-request merge ref against a newer `main`, or to the runner.

## Boundaries

Measurement only. No aesthetic verdict, no acceptance, no merge recommendation. Print/PDF and
vector export of the candidate were **not** exercised in this pass.

## Second pass — head `b4ebe32779812a866abbe5952c00bc80559d4278` (2026-12-11T12:02Z)

Re-measured after the candidate added `scripts/genealogy-browser-contract.mjs`, mobile panel
auto-collapse and L1 label compaction.

Fixed, verified: L1 text collisions **103 px² → 0**; mobile stage 390×643 → **390×699** with
panels auto-closed below 960×520; production-like build **exit 0** (the two red checks of the
previous head no longer reproduce locally).

Still open, same numbers: spine remains one `<line>` `strokeWidth 5.5` with no legal marker
(0 matches for "по закону/legal/Мф 1:16" in the view); 13 clusters drawn of which 3 empty
(min gap 18 units, bbox 1032×1266); `house-of-david` 69 of 70 (`cosam`); mobile 57×17 px,
19 of 20 cards under 36 px; landscape 86×26, same ratio.

Print and vector export (new in this pass):
- scene SVG 57 KB: **50 `<text>`, 208 `<path>`, 33 `<rect>`, 158 `<circle>`, 0 `<image>`,
  0 `<foreignObject>`, 0 data-URI rasters** — genuinely vector, viewBox `0 0 920 938`;
- at A4 content width (794 px) the scene scales to exactly 794, `clippedBy = 0`, no overflow;
- printed height 1019 px against ≈1024 px usable A4 height — fits by ~5 px;
- PDF 4 pages, 181 636 B, scene visible (`display:block`);
- **defect:** print media keeps interactive chrome (topbar buttons «Эпохи / Навигатор / Мф / Лк /
  Тур», «Классический граф», theme and search icons). A `@media print` rule should hide controls
  and give the atlas its own page.

Frames: `cand-b4ebe327-print-a4.png`, `cand-b4ebe327-mobile.png`; numbers:
`cand-b4ebe327-measure.json`.
