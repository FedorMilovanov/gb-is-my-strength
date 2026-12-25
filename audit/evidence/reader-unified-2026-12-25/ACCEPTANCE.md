# Reader acceptance package — candidate `7f42656f`, 2026-12-25 (evening)

Independent acceptance prepared by a session that does **not** hold the lane. Read-only relative to the lane; the only writes are this evidence folder on `arena/a7200f4c-gb-is-my-strength`.

## 0. Canon, fixed

* historical reference: **PR #2583** (closed; head commit `5291caf9b76a`, merged by containment, not into `main`)
* carrier: **PR #2525**, live head `8f784c93b5bff4505de124427e7f0034fb3d3e00`
* final visual standard: the **upper-right and lower-right panels** of the owner-approved composite `gill-owner-accepted-comparison-2026-12-20.png` (SHA-256 `d905adde…493d999`)
* no new design, no 2026-11-21 variants, no third composition. Nothing in this package proposes one.

## 1. Candidate under acceptance

| field | value |
|---|---|
| SHA | `7f42656f4c0c23a29cab162fa9e02d82f6b40d73` (`arena/f6916cdd-gb-is-my-strength`, no PR) |
| position | direct descendant of the live #2525 head `8f784c93` — publishing it is a **fast-forward** (`git merge-base --is-ancestor 8f784c93 7f42656` = true) |
| commits above head | 3: `aa3e5bb50` manifest/asset revisions, `a1be5d41e` Analytics word beside its mark, `7f42656f4` four actions in the header |
| files changed | 6: `src/components/article-pilots/gill-series/GillSeriesMobileBar.astro`, `research/reader-w57-pilot/MANIFEST.json`, `src/lib/asset-version.js`, `sw.js`, `scripts/gill-canonical-chrome-guard.js`, `scripts/reader-controls-a11y-browser-contract.mjs` |
| build | `npm ci` + `npm run strangler:build:production-like` → exit 0; `sw.js` carries `css/floating-cluster.css?v=dc88e38e` (head still has `?v=5b41a8b3`) |
| toolchain | Node `v22.23.4`, npm `10.9.8` (pinned, no gate lowered) |

## 2. Roster verdict — there is **no extra button**; my earlier “extra TTS” claim is withdrawn

The mandated sequence is eight controls: Назад → Главная → Аналитика → 1× → Play → Поиск → Настройки → Сохранение.

Evidence that the candidate has exactly those eight and no ninth:

1. **Original implementation is identical.** `GillSeriesMobileBar.astro` header markup at `5291caf9` (#2583) and at `7f42656` differ only inside the CSS block; the slots are the same:
   `top-leading` = `mobBackBtn` + `ReaderMobileHome`; `top-primary` = `ReaderMobileMenuTrigger` + `ReaderSpeedOptions`; `top-playback` = `ReaderMobilePlayGroup`; `top-trailing` = search button + `ReaderMobileSettingsButton` + `SaveButton`.
2. **DOM owners.** The element I called “extra TTS” is `ReaderMobilePlayGroup`, whose own source comment states: *“One compact Play + rate badge assembly… PlayEmber stays the sole TTS transport; the badge only operates the shared horizontal rate menu.”* It renders `ReaderMobileSpeedBadge` (the `1×`) + `PlayEmber` (aria-label «Озвучка») — i.e. the **1×** and **Play** items of the required sequence, drawn as one visual assembly.
3. **Functional proof (WebKit 27.2, 390 px).** Clicking Play sets `aria-label` → «Пауза», `aria-pressed=true`, and `speechSynthesis.speaking = true`. Clicking the badge opens the rate rail (126×44) with exactly six options — `0.75 / 1 / 1.25 / 1.5 / 1.75 / 2`, each `role=radio`, 44×44. Two different functions, two different controls, both required.
4. **Why the pixel count misled me.** In the approved panel the badge and the play glyph overlap into one ~17 px cluster at the panel's 0.375 scale, so I counted four glyph groups where the DOM has five controls. Glyph-group counting on a downscaled composite is not a control inventory; the DOM + interaction are.

Consequence: **do not remove Play or the narration.** Nothing in the header is redundant.

## 3. Analytics at 320–339 px — measured impossibility, one proposed solution

Approved placement is the word **to the right of** the book mark. That holds everywhere the word is shown: `flex-direction: row` at every width 320…430, label 45.23 px @ 9.5 px at 340–374, 40.98 px @ 8.61 px at 364 (clamp floor), 58.20 px @ 12 px at 390+. **No stacked/vertical variant exists anywhere in the build.**

At 320–339 the word is currently hidden (icon-only). Measured at 320:

| quantity | value |
|---|---|
| painted header controls | 7 × 44 px = 308 px |
| free gutter | 12.0 px |
| word needs (9.5 px, smallest readable inline size in use) | 45.23 px |
| **deficit** | **≈ 33 px** |

So “seven 44 px controls + visible word in the same row” is arithmetically impossible below 340 px: the gutter is 12 px, the word needs 45. The three options that exist are (a) shrink the word to ~2.5 px — rejected, unreadable; (b) stack it under the icon — rejected by the owner; (c) free one 44 px slot.

**Proposed single solution (c): at ≤ 339 px move Настройки (Settings) into the lower action row**, which at these widths already carries Save. Simulated in the live page (no repo change) at 320 / 330 / 339:

| width | header after | trigger | word | lower row | overflow |
|---|---|---|---|---|---|
| 320 | 6 controls, 308 px used, 12 px gutter | 88 px (44 icon + 45.23 word) | visible, 45.23 × 9.5 px | 5 × 44 px | 0 |
| 330 | 6 controls | 96 px | visible | 5 × 44 px | 0 |
| 339 | 6 controls | 103.25 px | visible | 5 × 44 px | 0 |

Every target stays 44×44, the word appears to the right of its mark at every width, the two-row composition is unchanged — only which row holds Settings differs below 340 px. Screenshots: `analytics-320-current-icon-only.png` (today), `analytics-320-optionA-inline.png` (option c), `analytics-320-compare.png` (both, 3× crop); numbers in `analytics320-measure.json`.

Trade-off to decide: the header drops from 7 to 6 controls below 340 px, and the lower row gains Settings (4 → 5). **This needs the owner's decision; I have not changed any code.**

## 4. Acceptance matrix — per engine, this SHA only

No result is carried across SHAs; WebKit and Chromium are reported separately; Firefox is `NOT_TESTED` (no Firefox material can be obtained through the allowed channels in this session).

| scenario | WebKit 27.2 | Chromium 153.0.8010.0 | evidence |
|---|---|---|---|
| Play (narration) | PASS — aria «Пауза», `aria-pressed=true`, `speechSynthesis.speaking=true` | PARTIAL — control reacts (aria «Повторить озвучку») but headless Chromium has no audio device, `speaking=false` | `acceptance/func-*.json` |
| Six speeds (1×) | PASS — rail opens, six radios 0.75…2, 44×44 each | PASS — same rail, same six | `acceptance/func-*.json` |
| Analytics | PASS — `aria-expanded=true`, `toc-sheet` opens | PASS | `acceptance/func-*.json` |
| Search | PASS — palette opens | PASS | `acceptance/func-*.json` |
| Settings | PASS — settings sheet opens | PASS | `acceptance/func-*.json` |
| Save | PASS — `aria-pressed` false→true, `is-saved`, storage written | PASS | `acceptance/func-*.json` |
| Lower action row | PASS — 4 × 44 px at 390 (Save in header), 5 × 44 px below 364 | PASS | `acceptance/final-*.json` |
| Series carousel | PASS — «Предыдущая/Следующая карточка» (32×32 arrows), card advances | PASS | `acceptance/final-*.json` |
| Part II route/state | PASS — `/articles/dzhon-gill-chast-2-uchenyi/`, title and six-line body identical to the approved panel | PASS | `RECEIPT.md`, `BANDS.md` |
| ReaderState | PASS — `gb:reader-preferences:v1` persisted; progress ring `stroke-dashoffset` 100.53 → 78.54 on scroll | PASS | `acceptance/final-*.json` |
| Selection / notes | PASS — highlight runtime loaded, note UI present, selection styling active | PASS | `acceptance/final-*.json` |
| Dark theme | PASS — `html.dark`, body `rgb(20,19,18)`, text `rgb(230,225,215)`, `color-scheme: dark` | PASS — identical values | `acceptance/dark-theme-webkit-390.png` |
| Desktop rail continuity | PASS — rail starts at exactly 1121 px (292.0 / article 489.0), grows continuously to 1440 (316.8), `#npUOutline` never visible | PASS — identical | `BANDS.md` |
| Analytics 320–339 | OPEN — icon-only; see §3 | OPEN | §3 |
| Overlaps | none — label/speed gap ≥ 0 at every width, `scrollWidth − clientWidth = 0` | none | `BANDS.md` |

Observation, not a defect: the series-carousel arrows are 32×32 px (above the 24 px WCAG 2.5.8 minimum, below the 44 px used by header actions). Flagged for the owner, not changed.

## 5. What the integrator must do (exact action)

1. Fast-forward the lane to the candidate:
   `git fetch origin arena/f6916cdd-gb-is-my-strength && git push origin FETCH_HEAD:refs/heads/lane/system-reader-selection-safety-20261210`
   (this moves `8f784c93` → `7f42656f`; no conflicts possible, it is an ancestor move).
2. Record the Writer-Lease handoff generation 6 → 7 **on that new head** with `handoff.atHead` = the new SHA, so `assertLeaseTransition` passes (`acquisitionSha === currentHead`).
3. Re-run the hosted checks on the new head — they are the only gate that has never run for this SHA. Locally, every reproducible class already passes (§6), so a build-stage or revision failure would now indicate something environment-specific and worth reading, not a known defect.
4. Only then merge normally.

## 6. Local gate state for this SHA (unchanged from the CI-triage comment)

`strangler:build:production-like` exit 0 (twice), `validate:static-publication` exit 0 (7m14s, whole chain), `cache-bust`, `head-asset-authority` (45 governed assets), `editorial-metadata-registry --check`, `page-ownership:dist`, `dist-publication-audit --require-pagefind` (after `pagefind:build:dist`), `contract:extract/compare:dist`, `dist:jsonld:audit`, `schema:rich-results:audit:dist`, `audit:premium-controls`, `gill-context` audit, `article-headline-contract`, the workflow's `Syntax and source boundary` step (39/39), 10 reader source contracts, Chromium reader-controls contract 91/615/0, and the stricter 65ab gate 615/615.

## 7. Remaining blockers (both outside this session's authority)

1. **Hosted CI has never run on `7f42656`.** The lane head it would replace has 46 failing checks; local green does not substitute.
2. **No valid Writer Lease for the candidate.** `assertLeaseTransition` requires `acquisitionSha === current head`, and this session may not write to the lane; the handoff therefore belongs to the lane writer.
3. **Owner decision on the 320–339 Analytics placement** (§3, option c) if the visible word is to be restored there.
