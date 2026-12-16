# W06 — Native Music Reader proof

A **disposable local native Astro experiment**, not a production route. The checked-in files do not register or publish a route and do not alter any canonical Reader component. The earlier Arena preview remains intact.

## What this proves

- The article uses the real SeriesReaderChrome, ReaderPreferencesHead and defineSeriesConfig from GB MAIN 7de3dfafc06a7b47a8902dd52b565997db2fbcff.
- The prototype content is extracted from the current music/history/iustin.html at staging time; no fork of article prose, no duplicated Reader runtime.
- series-cantus.css changes presentation only. The canonical rail's hardcoded brown gradient needed a narrowly scoped paint override. Geometry and interaction owners remain untouched.
- The prototype PSALMVS and OT hubs are navigation destinations, not numbered, supposedly published articles. The only demonstration article is Iustin.

## Reproduce

1. Prepare a separate disposable clone of the exact MAIN SHA above. Install the existing lockfile using Node >=22.23.4 (Astro 7.4.12).
2. From this Arena checkout run: python music-worship-arena/native-preview/stage.py --disposable-checkout PATH_TO_DISPOSABLE_MAIN
3. Run: python music-worship-arena/native-preview/verify.py PATH_TO_DISPOSABLE_MAIN EVIDENCE_DIR PATH_TO_NODE_EXE. Python Playwright and Chromium/WebKit must be installed. The test starts a localhost-only dev server and terminates it in finally.
4. Evidence contains report.json, astro.log and 16 screenshots (4 widths × 2 engines × light/dark). The verifier checks 8 combinations and light/dark/sepia preference transitions. Exit status is nonzero for failed conditions.

The temporary astro.music-preview.config.mjs retains MDX/React but excludes the production-only desktop projector. On this Windows environment the normal dev config failed at scripts/lib/reader-desktop-contract.js with require is not defined. This experiment does not certify the production build.

## Remaining production work

Native route selection, registry ownership, series registry, editorial metadata, authenticated historical media, normal typed editorial content, engine contracts, engine guard, full interaction/visual and release certification. Keep noindex until editorial approval. Do not copy preview scripts to production. Coordinate with the separate Reader system PR #2525 before touching shared files.

## W07 — musical paper / CANTUS EDITION

Compared five local CSS directions: ghost score, manuscript margins, codex watermark, book fibre, and combined edition. Selected the combination of quiet paper grain and peripheral decorative staff silhouettes; these are original decorative abstractions, not historical notation or playable music. Mobile (<900px) retains only grain; prose has an opaque paper surface with no staff images at any width. Print removes all decorative paper layers. Scoped theme selectors preserve the design through canonical sepia/dark transitions. No shared geometry or Reader runtime changes.

Final native dev verification: 40/40 across Chromium/WebKit, 320/390/834/1440/1920, all three themes, nominal ink/paper contrast, no overflow, no preview controller, and print background removal. Reproduce after staging: python music-worship-arena/native-preview/verify-paper.py PATH_TO_DISPOSABLE_MAIN EVIDENCE_DIR PATH_TO_NODE_EXE. The report binds the tested CSS SHA-256. Native production build is still not certified. Full browser evidence stays in the external temporary directory; see evidence/w07-paper-desktop.jpg and evidence/w07-paper-mobile.jpg for selected real renders. No claim that motif is historical or that physical PDF export was tested; print media emulation only.

## W08 — quieter musical imprint and canonical article hierarchy

Transfer the CANTUS visual-lane W01 editorial decision (title before artwork, no duplicated title, correct 1376x768 intrinsic dimensions, true figcaption) to native preview. W08 changes only native-preview; no merge or mutation of CANTUS's branch. Replace equal repeated staff bands and diagonal fibre stripes with varied ornamental staff fragments and fine layered paper dots. Introduce double-rule cadence ornament; not a historical score or playable notation. Keep opaque reading lane and print-media protection.

Final native dev verification 98/98 on exact MAIN base: Chromium/WebKit, seven widths (320/390/768/834/1024/1440/1920), three themes, editorial order and intrinsic image size, print CSS, canonical preference clamping at 125%, and independent non-persistent CSS token stress at 160%. The legacy site.css @media(max-width:360px) rule .article-body p,.article-main p {font-size:16px} blocks text scaling at 320px (both engines); local scoped CANTUS remedy preserves the preference multiplier without changing shared files. The 160% stress probe measures actual paragraph font-size increase, not merely the stored preference. Evidence/report and screenshot boards w08-390.jpg and w08-1440.jpg. Production build and actual PDF export remain unverified.

## W09 — owner direction: one continuous reading plane

No elevated central article sheet, side shadows, framing or separate central paper stripe. The rail and right controls remain canonical; paper grain belongs to the whole viewport canvas, all central wrappers are transparent. Only faint musical ink fades into the wide outer margins (>=1360px), with a 1000px protected central zone. Smaller widths retain continuous grain only. The article measure, shared Reader files, and control geometry are untouched. Independent computed-style diagnostics on native CANTUS and local Gill at MAIN confirmed inherited page-wrap shadows; no claim that all production routes exhibit the same issue. W09 native dev matrix 98/98 across seven widths, both engines, all three themes, transparent/flat central wrappers, protected reading lane, text scaling and print CSS. See evidence/w09-flat-paper.jpg and evidence/w09-report.json. Production not yet certified.

## W10 candidate — canonical chrome palette (NOT CERTIFIED)

Scoped presentation-only delta on W09 `3aca246`: rail highlight and shadow, settings surface and selection tint, both canonical TOC sheets, right-corner ink and mobile bottom bar. Uses the real IDs `partTocOverlay` and `seriesTocOverlay`; the latter replaces the invalid experimental `seriesOverlay` selector. No changes to the common Reader or the flat central reading plane. 

The initial local W10 run stopped after one mobile settings screenshot, without a complete report. Device communication timed out; the local dev log also contained 404s for /nagornaya/tw.min.css/, /404/ and /pagefind/pagefind.js/. The first QA version tried a nonexistent data-overlay-close control in the article TOC. The revised verify-chrome.py checks real controls, records each result immediately, uses isolated contexts, preserves all HTTP and runtime errors and continues after interaction exceptions. Those missing resources are **not waived**. The production-only dev configuration limitation from W06 still applies.

Reproduce on exact MAIN after staging this candidate: `python music-worship-arena/native-preview/verify-chrome.py DISPOSABLE_MAIN_CHECKOUT EVIDENCE_DIR NODE_EXECUTABLE`. Also rerun the unchanged W09 verify-paper.py (98 checks). Do not merge this lane or report W10 PASS until fresh browser results and screenshots are reviewed. The last certified Arena HEAD remains W09. This isolated branch is only a durable candidate, not an additional Reader implementation or production route.

### W10.2 — faithful test surface

Fresh W10.1 browser run reproduced mobile click interception by Astro's development-only toolbar in both engines and all three themes at 390px. Desktop settings and rail checks proceeded. The isolated dev configuration disables the toolbar (not a production UI change). Do not use forced clicks, DOM removal, or waive resource failures. Rerun the same browser contract on the exact candidate before integration.

### W10.2 certification — native preview only

Exact candidate fee5bb6106a12056335db780266ac8e161368d8c on MAIN 7de3dfafc06a7b47a8902dd52b565997db2fbcff: 114/114 real panel lifecycle, palette, fold, flat-plane and page-observed resource checks across 18 engine/viewport/theme cases; unchanged W09 paper regression 98/98. Compared real mobile settings, mobile article TOC and desktop settings screenshots. No forced clicks or waived browser errors. The isolated dev toolbar was the cause of the six earlier click interception failures. The Astro dev server log still contains requests returning 404 for production-only resources (Pagefind, legacy CSS and /404); these did not appear as failures in the browser contract, and production resource availability and search remain uncertified. Evidence is bound to the exact CSS/config/QA hashes in evidence/w10-chrome-report.json. No shared Reader files changed; no production route or deploy. W10 candidate can now be integrated into the Arena preview branch.

## W11 — single native article staging (static checkpoint)

Mode LANE; owner MAX MUSIC; base Arena `3aa736d2662f5cb8af673d2f5d9dcd0ea715eaa0`, local MAIN/rollback `7de3dfafc06a7b47a8902dd52b565997db2fbcff`. Scope only native-preview staging and template. Adjacent CANTUS visual lane and shared Reader PR #2525 untouched. Authority: AGENTS.md, SEARCH_INDEX_POLICY.md, page-ownership guard, canonical SeriesReaderChrome. No production registry or runtime edits.

The W10 staging copied the legacy Justin page alongside the native article and placed a raw .html body under src/pages, which the route ownership guard treats as a page source. W11 moves the raw fragment to src/components/music-native-preview, excludes the old Reader HTML and its isolated JS/CSS from the disposable public mirror, redirects the three overview pages' article links to the native route (exact source counts: {"index.html":5,"psalms/index.html":5,"ot/index.html":3}), retains source HTML unchanged, and gives test pages noindex plus Pagefind ignore markers. No data-pagefind-body marker added. The unit test `python music-worship-arena/native-preview/verify_routing.py` exercises the staging helper on fixtures. These safeguards do not prove Pagefind index exclusion in a real build; preview assets in public must NOT be copied into production. Build-only route registration alone would not prove asset exclusion. The existing stage.py remains explicitly disposable; do not run the standard production build from this staged tree.

Required next gate: fresh exact MAIN disposable staging, native navigation/browser checks, unchanged paper/chrome contracts, and a production-like route and search audit before any actual public registration. Commander offline during W11; no new native browser PASS claimed. Last browser-certified checkpoint remains `3aa736d2662f5cb8af673d2f5d9dcd0ea715eaa0` (212/212). No production route published.

## W12 — verified single native route and preview search exclusion

Fresh disposable checkout of exact MAIN 7de3dfafc06a7b47a8902dd52b565997db2fbcff, staged exact Arena 32caf21dd088f156275156e0d81fc1540886e0d2. Verified package-lock bytes against previous exact-base test checkout. Python routing fixture tests 5/5. Navigation/index contract 79/79 (24 actual entry/back scenarios: three overview pages x two widths x Chromium/WebKit x JS on/off; 13 rewrites and no duplicate HTML/runtime; native article serves HTTP 200). Actual Pagefind v1.5.2 on a five-document snapshot (four rendered preview pages and a positive control without data-pagefind-body): exactly one indexed page, positive control searchable, no preview result for the three Russian query probes. First run had 75/77 due to caller passing package directory rather than CLI file; exact CLI rerun 79/79. Existing paper and chrome contracts rerun unchanged: 98/98 and 114/114. Combined W12 browser/index results 291/291, plus 5 fixture tests. No production search inclusion, build, deployment or new live route is claimed. Astro dev still has legacy resource 404s not observed as failures by page contracts; actual site resource availability remains an open production gate. Run after stage.py with a fresh empty evidence directory: python verify-navigation.py DISPOSABLE_MAIN_CHECKOUT EVIDENCE_DIR NODE_EXE PAGEFIND_CLI (the actual Pagefind 1.5.2 lib/runner/bin.cjs path, not its package directory). Report binds exact source and script hashes.

## W13 integration candidate — CANTUS W08 + native Reader

Mode LANE; owner MAX MUSIC. Arena rollback `0f55c15f736209ce23dd3ab6e1f162fe3b4d1e1d`; current MAIN base `7d98a58c11479c8e4a1f8c440b31a2ebb5bcc47f`; exact CANTUS source `ad1622845a8d99958511abd881dc7a567d2a1d03`. Preserve the CANTUS tree (music, QA, evidence and its README) byte-for-byte; keep native-preview separate. Only staged overviews are transformed: canonical first-paint/runtime owner, canonical theme selectors, no preview preference or bookmark store, revision suffixes for transformed local assets. CANTUS standalone design and QA remain intact. Navigation contract now covers actual native Reader two-way theme transfer, stale preview-key isolation, font scale/line height preservation, cross-tab, back/reload and two source fragments. All browser contracts must be run again on current MAIN. This is an isolated preview integration, not a production route. Shared Reader PR #2525 and MAIN untouched. Production registry and publication remain separate gates.

### W13 verification — combined native preview

Exact integration candidate c894ee92df13155c8f3630dae99341e67c00db75 on exact MAIN 7d98a58c11479c8e4a1f8c440b31a2ebb5bcc47f, incorporating CANTUS ad1622845a8d99958511abd881dc7a567d2a1d03. Fresh sparse checkout; package-lock bytes match W12. Verified staged body, CSS, config and navigation hashes, exact canonical runtime bytes and one preference owner. Routing fixture 5/5, navigation/index/theme 199/199 (120 added assertions covering actual SeriesReaderChrome, three overviews, stale preview storage, two-way tab sync, reload/back, source anchors), paper 98/98, chrome 114/114. Total 416/416. Actual Pagefind 1.5.2 indexed only the positive control. CANTUS standalone source/QA/evidence retained byte-for-byte; source standalone browser matrix was not rerun by MAX. No production publication or full production build is claimed; local Astro logs still include legacy resource 404s. Report: evidence/w13-integration-report.json. No shared source or production registries changed.
