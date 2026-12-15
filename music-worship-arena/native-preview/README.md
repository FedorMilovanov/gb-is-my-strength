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
