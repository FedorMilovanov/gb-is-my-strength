# A09 TACTILE — UX / Accessibility Audit & `/app/` 320px Reflow Fix

## A. Identity and ownership

| Field | Value |
|---|---|
| Agent slot | **A09 — UX / ACCESSIBILITY** |
| Call sign | **TACTILE** |
| Assigned specialization | End-to-end UX, WCAG 2.0/2.1/2.2 A/AA accessibility, mobile reflow, theme contrast (Light / Dark / Sepia), keyboard focus & screen-reader semantics, touch-target sizing, and cold browser performance across production-like built surfaces. |
| Actual repository | `FedorMilovanov/gb-is-my-strength` (`https://github.com/FedorMilovanov/gb-is-my-strength`) — the only repository written to. |
| Actual branch | `arena/42638379-gb-is-my-strength` (working branch assigned by Arena session; never switched, rebased, or force-pushed). |
| PR number and URL | **#2465 (Draft)** — https://github.com/FedorMilovanov/gb-is-my-strength/pull/2465 |
| Base SHA | `132dcbbeae7bf5d3182d69a8594bd897cca673f6` (`main` at session start; `origin/main` later advanced to `642b615fe0de2976af3238c75151c97799fd4426` via `#2455`, checked for overlap and disjoint). |
| Implementation commit SHA | `ebc9c16dc23a2e4cfcc754fc840207bbd80768d0` |
| Report commit SHAs | `c1fa6ef` (initial report) + current PR head at https://github.com/FedorMilovanov/gb-is-my-strength/pull/2465/commits |
| Own work vs others | **100% own work.** No edits to adjacent open PRs or `AuditRepo` (only read-only pre-flight inspection of `AuditRepo` `6f6dc1c1` and GB open PRs `#2402`–`#2459`). |

---

## B. Assignment and actual work

### Assigned
Conduct an independent browser-first UX and accessibility audit of `FedorMilovanov/gb-is-my-strength` on the production-like build (`npm run strangler:build:production-like`), verify/challenge existing UX & a11y assumptions against exact current code and rendered DOM, and deliver a bounded, verified repair without duplicating active lanes or mutating `SYSTEM`-protected shared files unnecessarily.

### Personally investigated
Audited the production-like `dist/` build (118 HTML pages + 104-page Pagefind index, postbuild drift = `0`) at exact SHA `132dcbbeae7bf5d3182d69a8594bd897cca673f6` in headless Chromium `153.0.8010.0` + `axe-core` + `PerformanceObserver`:
- **184-profile census** across non-excluded routes × `320×667`, `390×844`, `768×1024`, `1024×768`, `1280×800`, `1440×900`, `1600×1000` × `light`/`dark`/`sepia`;
- **9 interactive scenario suites** (Command Palette + Pagefind, `/izbrannoe/` localStorage + removal, `/map/` sidebar drawer + list view, Home mobile drawer -> search -> Escape, `skip-link` traversal on 22 routes, Sepia reader/catalog contrast, `javaScriptEnabled: false`, `forcedColors: 'active'`, `/konfessii/russkij-baptizm/_app/`);
- **WCAG 2.5.8 `target-size`** across 23 routes and **cold local load metrics** (`CLS`, `LCP`, `FCP`, `LongTasks`, transfer bytes, DOM node count) across 12 routes × `390×844` and `1440×900` (+ Home `1600×1000`);
- **False-positive controls** after `1500ms` settle (JS) and `3500ms` settle (No-JS) to filter transient hero fade-up animation frames.

### Implemented / corrected (bounded `LANE` fix — `OBS-TACTILE-08`)
| File path | Change summary | Commit SHA |
|---|---|---|
| `src/pages/app/index.astro` | Added `.app-section h2` to the `@media (max-width: 720px)` `font-size: clamp(27px, 8vw, 34px)` rule alongside `.app-bridge h2`, eliminating `+7px` horizontal overflow of `#how-title` at `320px`. | `ebc9c16dc23a2e4cfcc754fc840207bbd80768d0` |
| `scripts/bible-app-browser-contract.mjs` | Tightened `layout:no-horizontal-overflow` threshold from `facts.overflow <= 8` to `facts.overflow <= 1` so genuine `320px` reflow failures fail closed instead of passing silently. | `ebc9c16dc23a2e4cfcc754fc840207bbd80768d0` |
| `audit/arena-cohort/2026-12-05/A09-TACTILE.md` | Persistent cohort audit and delivery report. | `c1fa6ef` + PR #2465 head |

### Deliberately left unchanged and why
Per `AGENTS.md` §4.1 (*«Не смешивай независимые кластеры в один «починим все баги» PR»*) and §7 (*Protected paths*), the remaining 9 confirmed findings (`OBS-TACTILE-01`–`07`, `09`–`10`) were documented with root causes and source references rather than bundled into this PR:
- **`OBS-TACTILE-04` (`js/search.js`, `css/command-palette.css`):** Active PR `#2438` (`lane/system-scripture-destination-2026-12-05`) already modifies `js/search.js`, `css/site.css`, `src/lib/asset-version.js`, and `sw.js`. Modifying `js/search.js` here would trigger `lane-collision-guard.mjs`.
- **`OBS-TACTILE-01`, `02`, `07` (`src/layouts/BaseLayout.astro`, `src/styles/tokens.css`, `src/components/ui/Header.astro`, `src/pages/izbrannoe/index.astro`):** `src/layouts/**` is a `SYSTEM`-protected surface affecting all Astro-migrated layouts (`BaseLayout` CSS cascade order, prefetch hints, shared header navigation), requiring its own dedicated `SYSTEM` lane.
- **`OBS-TACTILE-03`, `05`, `06`, `09`, `10`:** Separate route/component lanes (`/map/`, `research/reader-w57-pilot`, `G3Dossier.astro`, `GillSeriesRail.astro`, `Updates.astro` / `/updates/`) intentionally kept separate from `/app/`.
- **`/karty/*` and `/rodosloviye/*`:** Excluded per campaign scope rules.

---

## C. Engineering and research quality

### C1. Fixed defect (`OBS-TACTILE-08`): `/app/` `320px` Reflow Overflow & Loose Contract Threshold

1. **Root cause:**
   In `src/pages/app/index.astro:562`, `.app-section h2` sets `font-size: clamp(34px, 4.8vw, 60px)`. In the mobile breakpoint `@media (max-width: 720px)` (`src/pages/app/index.astro:838-846`), `.app-title` (`clamp(40px, 12.5vw, 72px)`) and `.app-bridge h2` (`clamp(27px, 8vw, 34px)`) were scaled down for narrow screens, but `.app-section h2` was omitted. On a `320px` viewport (`.app-shell { width: min(100% - 24px, 680px); }` = `296px` content box), `#how-title` («Не механический тест, а четыре **последовательных** действия.») stayed at `34px`, where the single word «последовательных» measured `315.2px` > `296px`, pushing `document.documentElement.scrollWidth` to `327px` (`+7px` horizontal overflow, violating WCAG 1.4.10 Reflow).
   Meanwhile, `scripts/bible-app-browser-contract.mjs:225` already tested `mobile-320` on `/app/`, but accepted `facts.overflow <= 8`, masking the `+7px` defect.
2. **Reproduction procedure (on base `132dcbbe`):**
   - Run `npm run strangler:build:production-like` and `GB_APP_BROWSER=chromium node scripts/bible-app-browser-contract.mjs`.
   - Inspect `reports/bible-app-browser/bible-app-browser-chromium.json` for `viewport === "mobile-320"` and `route === "/app/"`: `layout:no-horizontal-overflow` reports `detail: "7px"` with `ok: true`.
3. **Expected vs actual:**
   - *Expected:* `0px` horizontal overflow on `/app/` at `320px` (matching `/`, `/hard-texts/duhi-v-temnice-noi-kreshchenie-pobeda/`, and `/hard-texts/blagovestie-mertvym-1-petra-4-5-6/`), and `bible-app-browser-contract.mjs` fails when overflow exceeds `1px`.
   - *Actual before fix:* `7px` overflow on `mobile-320 /app/`, masked by `<= 8`.
   - *Actual after fix (`ebc9c16`):* `0px` overflow across all 12 `(viewport, route)` pairs (`320×760`, `390×844`, `1440×900` × 4 routes), and `#how-title` / `#inside-title` / `#bridge-title` / `#faq-title` all compute uniformly to `27px` at `320px` (`rectW: 296px`), `31.2px` at `390px`, and `60px` at `1440px`, with `0` `axe-core` WCAG 2.0/2.1/2.2 A/AA violations.
4. **Architectural reasoning & alternatives considered:**
   - *Alternative A (`overflow-wrap: anywhere` / `hyphens: auto`):* Would awkwardly hyphenate or mid-word break «последовательных» on narrow mobile viewports.
   - *Alternative B (chosen):* Share the exact existing `@media (max-width: 720px)` scale (`clamp(27px, 8vw, 34px)`) already used by `.app-bridge h2` on the same page. Because `clamp(27px, 8vw, 34px)` hits `34px` at `425px` width (`34 / 0.08 = 425`), it connects seamlessly (`34px` → `34px`) to `.app-section h2`'s desktop `clamp(34px, 4.8vw, 60px)` at the `720px`/`721px` boundary with zero layout jump and consistent typographic hierarchy across all `<section>` headings on `/app/`.
5. **Potential regressions & side effects:**
   - Tightening `facts.overflow <= 8` to `<= 1` applies to all 4 routes in `bible-app-browser-contract.mjs` (`/`, `/app/`, chapter 3, chapter 4) across Chromium and WebKit. Verified `0px` across all 12 pairs in Chromium locally; WebKit execution awaits GitHub Actions `Bible App Deep Browser Contract`.

---

### C2. Complete Catalog of Remaining Confirmed Findings (Investigated at `132dcbbe`, Left Unchanged)

#### `OBS-TACTILE-01` [Critical] — `BaseLayout` dark canvas `#0e1116` overrides `site.css` in Light mode on `/updates/` and `/hard-texts/genesis-6/`
- **Root cause & sources:** `src/layouts/BaseLayout.astro:9-10,185`, `src/styles/tokens.css:1-18` (`:root { --astro-color-bg: #0e1116; --astro-color-muted: #57534e; }`), `src/styles/global.css:8-22` (`html, body { background: var(--astro-color-bg); }`). Astro bundles `tokens.css` + `global.css` into `/_astro/BaseLayout.*.css` and emits it in `<head>` **after** `/css/site.css` (verified in `dist/updates/index.html:232`). Pages on `BaseLayout` that do not explicitly repaint `body` (unlike `body.page-izbrannoe`) keep `#0e1116` behind light-mode foreground colors when `localStorage.theme='light'`.
- **Reproduction & measurements:** Set `localStorage.setItem('theme', 'light')` and load `/updates/` or `/hard-texts/genesis-6/` at `1440×900`.
  - `/updates/` (Light): `#themeToggle` `rgb(0,0,0)` on `#0e1116` (**`1.11:1`** — moon icon virtually invisible); `.astro-header__nav a` & `.astro-footer` `rgb(87,83,78)` on `#0e1116` (**`2.48:1`**); `.astro-footer a` `rgb(106,106,106)` (**`3.50:1`**); `#hCpBtnNav` `rgb(120,113,108)` (**`3.94:1`**).
  - `/hard-texts/genesis-6/` (Light): `.genesis6-hub` uses transparent backdrop over `#0e1116` `body`; `.genesis6-method h2` `rgb(75,53,36)` on `#0e1116` (**`1.65:1`**); `.genesis6-hub__breadcrumb a` & `.genesis6-method li p` `rgb(116,88,59)` on `#0e1116` (**`2.88:1`**); plus 6 `axe` `color-contrast` violations in header.

#### `OBS-TACTILE-02` [High] — `Header.astro` hides navigation at `<=900px` without a mobile menu button
- **Root cause & sources:** `src/components/ui/Header.astro:14,138-140` (`@media (max-width: 900px) { .astro-header__nav { display: none !important; } }`) omits any mobile drawer trigger.
- **Actual vs expected:** On `390×844` (and `1440px` zoomed 200% = `720px`) on `/updates/`, `/izbrannoe/`, and `/hard-texts/genesis-6/`, `visibleNavLinks = []` and `menuBtns = []`, stranding header navigation to `/articles/`, `/biografii/`, `/hard-texts/`, `/karty/`, and `/about/`.

#### `OBS-TACTILE-03` [High] — `/map/` hides List View switch at `<=980px`, lacks modal semantics on `#atlasSidebar`, and fails `scrollable-region-focusable` at `320px`
- **Root cause & sources:** `src/components/map/MapStyles.astro:397,439,457`, `src/components/map/AtlasBody.astro:37-81,111`.
- **Facts:**
  1. `MapStyles.astro:397` sets `@media (max-width: 980px) { .atlas-view-switch { display: none; } }`, making `#atlasListView` («Список») unreachable on `390×844`, `768×1024`, and zoomed desktop, leaving only the `role="application"` SVG graph.
  2. `#atlasFilterTrigger` opens `#atlasSidebar` without `role="dialog"`, `aria-modal="true"`, background `inert`, or focus trap.
  3. At `320×667`, `.atlas-overview-stats` becomes `overflow: auto; white-space: nowrap` (`MapStyles.astro:439,457`) with no `tabindex="0"` or focusable children (`axe` `scrollable-region-focusable`).

#### `OBS-TACTILE-04` [High] — Command Palette (`js/search.js`, `css/command-palette.css`): `label-content-name-mismatch` on all `#cp-option-*` items & Light contrast failures
- **Root cause & sources:** `js/search.js` builds `<div class="cp-item" id="cp-option-..." role="option" aria-label="${F(e.title)}">`, overriding the visible card text (subtitle, `.cp-item-meta`, `.cp-item-tag`) so `axe` flags `label-content-name-mismatch` on `#cp-option-0..4` and all 12 Pagefind results (query `"сердце"`). In Light mode (`1280×800`), 6 classes fail `color-contrast`: `#cp-status` (**`1.89:1`**), `.cp-preview-time > span` (**`2.30:1`**), `.cp-author-label` / `.cp-preview-reading > span` (**`2.32:1`**), `.cp-item-meta` (**`2.40:1`**), `.cp-hint` (**`2.55:1`**), `.cp-loading` (**`2.59:1`**). `scripts/search-modal-browser-contract.mjs` does not run `axe` inside `.cp-backdrop.is-open`.

#### `OBS-TACTILE-05` [High] — Uncovered `label-content-name-mismatch` on desktop W57, 21 G3 `<summary>` elements, and `_app` brand button
- **Sources & facts:**
  1. `research/reader-w57-pilot/assets/reader_universal_preview.js:218-219` renders `<button class="np-u-type-open" aria-label="Настройки чтения">Аа · Настройки</button>` at `>=1121px` on canonical articles (`/articles/dzhon-gill-chast-1-chelovek/`, `chast-3-nasledie/`, `/articles/lot-i-sodom/`) across all 3 themes; `scripts/chrome-label-focus-traversal-contract.mjs` only tests `390px` mobile.
  2. `src/components/journal/G3Dossier.astro:517`: 21 `<summary aria-label="Локатор и доступ: ...">Локатор и доступ к документу</summary>` fail `label-content-name-mismatch` across `320px`, `390px`, `1440px` × Light/Dark/Sepia.
  3. `/konfessii/russkij-baptizm/_app/`: `<button aria-label="Перейти на главную">РУССКИЙ БАПТИЗМ КАРТА ИСТОРИИ</button>` (`320/390/1440` × Light/Dark).

#### `OBS-TACTILE-06` [Medium] — Light & Sepia contrast failures on `#gbs2Meta`, `<thead> <th>`, and `.gb-accuracy-btn__label`
- **Sources & measurements:** `src/components/article-pilots/gill-series/GillSeriesRail.astro:132` (`#gbs2Meta`: `#9a928c` on `#f4f2ed` = **`2.73:1`** in Light/Sepia on Gill parts 1 & 3); `/articles/lot-i-sodom/` Sepia `<thead> <th>` (`#92604a` on `#eee3c8` = **`4.12:1`**); `/articles/` Sepia `.gb-accuracy-btn--email > .gb-accuracy-btn__label` & `--tg` (`#896020` on `#eee3c8` = **`4.37:1`**).

#### `OBS-TACTILE-07` [Medium] — `/izbrannoe/`: focus loss on card removal, blank No-JS state, and `1.61 MB` / `38` cold requests
- **Sources & facts:** `src/pages/izbrannoe/index.astro:34,177-204`, `src/layouts/BaseLayout.astro:177-179,185`. Removing a favorite drops `document.activeElement` to `<body>`; `javaScriptEnabled: false` shows only 17 characters (`"ЛИЧНОЕ Избранное"`) with hidden `#izbrannoeEmpty`; 5 unconditional `<link rel="prefetch">` HTML documents (`345.1 KB`) plus global CSS/JS pull `38` requests / `1,609.0 KB` on a 175-DOM-node utility page.

#### `OBS-TACTILE-09` [Medium] — ARIA / heading-order / duplicate pointer handlers in `Updates.astro` and `/updates/`
- **Sources & facts:** `src/components/home/HomeSections/Updates.astro:34,367` puts `role="group"` on `<article>` (`axe` `aria-allowed-role` on `/`), keeps `aria-roledescription="карусель"` + `tabindex="0"` on desktop grid, and attaches both `pointerup` and `click` without deduplication; `src/components/editorial/EditorialUpdateCard.astro:20` on `/updates/` skips `<h1>` -> `<h3>` (`axe` `heading-order`).

#### `OBS-TACTILE-10` [Low] — Missing skip links on 6 standalone routes, missing `tabindex="-1"` on legacy `#main-content`, G3 desktop CLS `0.0717`, and `_app` DOM/long-task cost
- **Facts:** `skipLinks: 0` on `/app/`, `/konfessii/`, `/konfessii/russkij-baptizm/_app/`, `/map/`, `/karty/` (plus `#appframe` target on `/konfessii/russkij-baptizm/`); legacy `<main id="main-content">` lacks `tabindex="-1"` on 11 routes; `/journal/dossiers/g3/` `1440px` cold CLS = `0.0717`; `_app` creates `3,140` DOM nodes / `2.29 MB` / `294ms` mobile long task.

---

### C3. Re-verified, Confirmed, and Challenged Prior Findings (on `132dcbbe`)

- **Confirmed current:** `SYS-TOOLTIP-INTERACTION-OWNER-EXCLUSIVITY` (`/articles/krajne-li-isporcheno-serdce/` Tab cycle traps focus on `skip-link -> gb-summary-toggle -> summary -> abbrev.gterm.is-open -> .gtip-expand-btn -> BODY -> skip-link`), `SYS-STRUCTURED-CONTENT-RESPONSIVE-PRESENTATION` / `SYS-READING-TABLE-KEYBOARD-SCROLL` (`.table-scroll` `scrollable-region-focusable` on `/articles/lot-i-sodom/` and `/articles/dzhon-gill-chast-1-chelovek/`).
- **Challenged / narrowed as stale on `132dcbbe`:**
  1. `SYS-REVERSIBLE-CARD-DESCENDANT-ACTIVATION-COLLISION`: `0` `axe` `nested-interactive` violations on `/articles/dzhon-gill-chast-3-nasledie/` (`1440×900`, Light/Dark/Sepia).
  2. `GBS-HOME-AMBIENT-FIRST-PAINT-CLS`: Home cold CLS is `0.0119` (Light `1600×1000`), `0.0122` (Dark `1600×1000`), `0.0398` (`1440×900`), `0.0005` (`390×844`) — well below `0.1`.
  3. `GBS-HOME-MOBILE-SEARCH-FOCUS`: At `390×844`, `#hMobileMenuBtn` -> «Найти материал» closes drawer (`drawerStillOpen: false`), focuses `INPUT.cp-input`, and `Escape` restores focus to `#hMobileMenuBtn`.
  4. **False positives ruled out:** `200ms` transient contrast hits on `.h-title-static`/`.h-title-accent` and early No-JS `scrollW > 390` cleared to `0` violations and `390 === 390` after `1500ms`/`3500ms` settle; WCAG 2.5.8 `axe` `target-size` passed with `0` violations across 23 routes.

---

## D. Verification evidence

### D1. Pre-fix audit & baseline reproduction (`132dcbbeae7bf5d3182d69a8594bd897cca673f6`)

| Check / command | Tested SHA | Conclusion | Details — what it proves / does NOT prove |
|---|---|---|---|
| `npm run strangler:build:production-like` (Node `v22.23.4`) | `132dcbbe` | **PASS** | Built 118 HTML files + 104-page Pagefind index (`0` postbuild drift). Proves clean deterministic build; does not prove runtime UX. |
| 10-wave Playwright + `axe-core` + `PerformanceObserver` audit (`184` profiles, `9` scenarios, `23`-route `target-size`, `12`-route perf) | `132dcbbe` | **PASS (audit complete)** | Produced `OBS-TACTILE-01`–`10` and challenged 4 stale assumptions in headless Chromium `153.0.8010.0`. Does not cover WebKit, Firefox, or physical Windows HCM / mobile devices. |
| `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/tmp/chromium GB_APP_BROWSER=chromium node scripts/bible-app-browser-contract.mjs` | `132dcbbe` | **PASS (`325/328`; 3 sandbox telemetry errors on `/`)** | Proved baseline `mobile-320 /app/ layout:no-horizontal-overflow = 7px` (`ok: true` solely because `facts.overflow <= 8`), while `/`, `ch3`, `ch4` measured `0px`. |

### D2. Post-fix verification (`ebc9c16dc23a2e4cfcc754fc840207bbd80768d0` and report head)

| Check / command | Tested SHA | GitHub Actions Run URL | Conclusion | Details — what it proves / does NOT prove |
|---|---|---|---|---|
| `node --check scripts/bible-app-browser-contract.mjs && node --check scripts/bible-app-browser-adjudicate.mjs` | `ebc9c16` | N/A (local) | **PASS** | Syntax validity of edited contract & adjudicator. |
| `npm run strangler:build:production-like` (Node `v22.23.4`) | `ebc9c16` | N/A (local) | **PASS** | Rebuilt 118 HTML pages (`0` asset/CSP/heading/pastor-series drift). |
| `LD_LIBRARY_PATH=/tmp/arena-browser/libs/lib PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/tmp/chromium GB_APP_BROWSER=chromium node scripts/bible-app-browser-contract.mjs` | `ebc9c16` | N/A (local) | **325/328 PASS (`0` non-telemetry failures)** | Proves `layout:no-horizontal-overflow = 0px` across **all 12** `(viewport, route)` pairs (`mobile-320`, `mobile-390`, `desktop-1440` × `/`, `/app/`, `ch3`, `ch4`) under the tightened `<= 1px` guard, plus all `/app/` CTA/focus/popup/target checks (`3` `ERR_CONNECTION_CLOSED` failures on `/` are `mc.yandex.ru` blocked by sandbox egress proxy). Does not cover WebKit. |
| Inline Playwright + `axe-core` check on `/app/` (`320×760`, `390×844`, `1440×900`, external requests aborted) | `ebc9c16` | N/A (local) | **PASS** | Proves `scrollW === clientW` (`320`, `390`, `1440`), uniform heading sizes (`27px` / `31.2px` / `60px`), and `0` `axe` WCAG 2.0/2.1/2.2 A/AA violations on `/app/`. |
| `node scripts/cache-bust.js` & `npm run control-plane:audit` | `ebc9c16` | N/A (local) | **PASS** | `cache-bust` read-only (`12/12` checks, `0` drift); control-plane (`86` workflows, `158` scripts, `18` governance docs) PASS. |
| `npm run workflows:check` | `ebc9c16` | N/A (local) | **PARTIAL / ENV-MISMATCH** | `check-workflows.js`, `ci-browser-print-stability`, and `github-actions-global-pin` (`304` pins) **PASS**; `node-toolchain-pin-contract-test.mjs` failed only because sandbox `/usr/local/bin/npm` is `10.9.8` vs pinned `10.9.9` (`node` itself was `v22.23.4`). |
| GitHub Actions PR workflows (`Bible App Deep Browser Contract` Chromium+WebKit, `Shared Files Guard`, `Deploy Candidate Contract`, `Secret scanning`, `Metadata & IndexNow Readiness`) | PR #2465 head | https://github.com/FedorMilovanov/gb-is-my-strength/pull/2465/checks | **IN_PROGRESS** | Triggered on PR #2465; required for independent WebKit verification and exact-head CI confirmation. |

---

## E. Remaining work

1. **GitHub Actions CI verification on final PR head:** Confirm `Bible App Deep Browser Contract` passes on **both** `chromium` and `webkit` (proving `<= 1px` overflow holds in WebKit and without sandbox `mc.yandex.ru` proxy closure).
2. **Separate follow-up lanes (out of scope for this PR):**
   - `SYSTEM` lane for `OBS-TACTILE-01`, `02`, `07` (`BaseLayout.astro` CSS cascade order + Light theme tokens, `Header.astro` mobile menu, `/izbrannoe/` focus/No-JS/prefetch);
   - Wait for PR `#2438` resolution before fixing `OBS-TACTILE-04` (`js/search.js`, `css/command-palette.css`);
   - Route-local lanes for `OBS-TACTILE-03` (`/map/`), `05` (`W57` desktop / `G3Dossier` / `_app`), `06` (Light/Sepia contrast), `09` (`Updates.astro` / `/updates/`), `10` (skip-links / G3 CLS).
3. **Environment limitations:** No local WebKit, Firefox, physical Windows High Contrast Mode, or physical iOS/Android hardware in this Linux sandbox.

---

## F. Self-assessment

- **Independently completed work:**
  - Full 10-wave Chromium + `axe-core` + `PerformanceObserver` audit across `184` profiles and `9` interactive flows at `132dcbbe`, including settle-time false-positive controls and source-line root-cause attribution (`OBS-TACTILE-01`–`10` + 4 challenged claims).
  - Bounded root-cause fix (`src/pages/app/index.astro`) and regression guard tightening (`scripts/bible-app-browser-contract.mjs`, `<= 8px` -> `<= 1px`) in `ebc9c16`.
  - Pre-mutation governance & open-PR collision check across `#2402`–`#2459` and `642b615f`.
- **Self-verified work:**
  - Production-like build, Chromium `bible-app-browser-contract.mjs` (`0px` overflow across all 12 pairs), `axe-core` on `/app/` (`0` violations at `320`/`390`/`1440`), `cache-bust.js`, and `control-plane:audit` on `ebc9c16`.
- **Independently verified work (pending):**
  - GitHub Actions PR CI (`Bible App Deep Browser Contract` Chromium + WebKit, `Shared Files Guard`, `Deploy Candidate Contract`, etc.) — not yet completed locally because WebKit is absent in sandbox and remote CI runs upon PR creation.
- **Proposed work (not implemented here):**
  - Fixes for `OBS-TACTILE-01`–`07`, `09`–`10` (deliberately deferred to avoid mixing independent clusters or colliding with `#2438` and `SYSTEM`-locked `BaseLayout.astro`).
- **Work performed by another agent:**
  - None inside this branch/PR. Adjacent PRs (`#2438`, `#2451`, `#2453`, `#2455`, etc.) belong to their respective owners and were inspected read-only.
