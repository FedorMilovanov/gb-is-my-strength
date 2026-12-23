# Browser competency gate — Reader PR #2583

**Checkpoint date:** 2026-12-05
**Gate status:** **OPEN / NOT SIGNED OFF**
**Target:** `FedorMilovanov/gb-is-my-strength` PR #2583, exact head `8c68656e4efcbb16e6cd952d4260f930e7a84f3d`
**Execution checkout:** detached worktree `/tmp/gb-reader-8c68656`, built only from that SHA
**Publication branch:** `arena/92044a4b-gb-is-my-strength` (audit-only; no product changes)

## Executive summary

The exact target builds cleanly. Actual Chromium and the original Playwright WebKit engine were launched, exercised against the built target, and produced visual evidence. The Chromium and WebKit residual contracts each report **1,568/1,568 PASS**. The accessibility contract reports **597/597 PASS**; W57 reports **44 scenes, 23 screenshots, 0 findings and 0 failures**; site-menu visual coverage reports **1,874/1,874 across 80 routes**; the menu-filter contract reports **180 checks across three routes**.

The gate remains open for two independent reasons:

1. The initial accessibility, W57, site-menu visual and menu-filter invocations were reported with exit code 1 despite complete PASS reports. Each was then rerun at the same SHA with an external diagnostic import, without modifying the tested scripts: all four reruns exited 0. The accessibility and site-menu visual/W57/filter check summaries remained fully passing. The recorded exit traces for accessibility and W57 show no `process.exitCode` writes, explicit `process.exit()`, uncaught errors or unhandled rejections; the W57 process had one socket handle at `beforeExit` but exited 0. Thus the earlier exit-1 anomaly is **not reproducible**; the original cause remains unknown because the initial process traces were not captured. The diagnostic reruns establish clean current runner completion.
2. Local Firefox revision 1572 / Firefox 159.0 is absent. The attempted launch failed before browser startup. Exact-head hosted CI independently completed the Chromium + Firefox + WebKit Reader-controls job successfully. This satisfies a hosted three-engine witness, but it does not turn into a local Firefox launch.

The exact-head hosted full-site menu workflow has now completed successfully too. The specifically requested earlier hosted Chromium/WebKit failure was not reproduced on this current SHA: the matching hosted menu and Reader-controls workflows are green, and GitHub's raw log retrieval returned `EOF`, so the historical failure cannot be reconstructed from raw logs in this checkpoint. No browser contract or product source in the detached target was edited. No Product branch, PR head, or owner hold was changed.

## Instructions read and applied

The original AuditRepo guidance was consulted before browser setup:

- `references/ARENA_BROWSER_READINESS.md`: inspect before installing; isolate setup under `/tmp`; never modify the target package/lock/CI for local tooling; use a fresh owned `TMPDIR`; prove launch, version, page, screenshot and clean close; do not retry blocked browser-CDN downloads; state engine and device limits explicitly.
- `references/ARENA_WEBKIT_UNIFIED_INSTRUCTION.md` and `verification/arena-webkit-original-2026-12-13/`: fetch immutable historical WebKit blobs only from GitHub API, validate the published SHA-256 anchors, use the supplied isolated install/smoke path; a successful launch is not WebKit-internal-sandbox certification.
- `references/CAPABILITY_MATRIX.md`: Firefox official Playwright downloads are a known CDN limitation; vanilla Firefox is not a replacement. Keep headless/software-rendering and sandbox claims narrow.
- `LOCAL_EXECUTION_RESOURCE_PROTOCOL.md`: preserve bounded scope, exact identity, logs/evidence and known limitations; do not duplicate browser work without a reason.
- `references/ARENA_AGENT_MASTER_PROMPT.md` and `references/ARENA_ENVIRONMENT_PASSPORT.md` were reviewed for the applicable evidence, host and tool constraints.

The target workflow at the exact head pins Node `22.23.4`, runs `npm ci`, and invokes Playwright browser installation. `.github/workflows/grok-hermeneutics-pilot.yml` calls `npx playwright install --with-deps chromium firefox webkit`; the hosted run metadata shows the install step and its following browser-contract steps completed successfully.

## Runtime and browser evidence

### Target preparation

- Exact head: `8c68656e4efcbb16e6cd952d4260f930e7a84f3d` (verified before build and in each generated report).
- Node: `v22.23.4`, isolated under `/tmp/arena-node-22.23.4/`.
- Project `npm ci`: exit 0, 378 packages; lockfile Playwright and `playwright-core`: `1.62.1`.
- `npm run strangler:build:production-like`: exit 0; Astro check reported 0 errors / 0 warnings / 7 hints, 115 pages built, post-build checks PASS.
- Build log remains at `/tmp/gb-reader-8c68656-build.log` in this session; no project dependency or source files were changed for browser setup.

### Chromium — local launch and contracts

- Isolated fallback package: `@sparticuz/chromium@153.0.0`; actual browser version: `153.0.8010.0`.
- Playwright used by the target project adapter: `1.62.1` (the package lock's version). This differs from AuditRepo's documented pinned fallback pairing `@sparticuz/chromium@153.0.0` + Playwright `1.64.1`; it is recorded as a session-specific working adapter, not as a replacement general baseline.
- Playwright `1.62.1`'s locked browser manifest expects Chromium `159.0.8154.6` (revision `1255`); the local fallback binary actually launched was Chromium `153.0.8010.0`. The custom project adapter combined that explicit executable with the locked API. This is an intentional compatibility workaround for the isolated sandbox, not a claim that the fallback binary is the lockfile's expected Chromium build.
- Executable resolved through the package's `executablePath()` into a fresh per-job temp directory. Launch, DOM/title, click and screenshot smoke passed; screenshot: [`evidence/chromium-smoke.png`](evidence/chromium-smoke.png).
- Exact target residual contract: Chromium **1,568/1,568 PASS**, desktop + mobile; report: [`evidence/reader-contract-chromium.json`](evidence/reader-contract-chromium.json). Exact-head hosted CI installed its locked browsers and the Chromium + Firefox + WebKit workflow completed successfully.

### WebKit — isolated original engine

- Installed in `/tmp/arena-webkit-gb-clean/` using the AuditRepo-approved immutable GitHub API materials and installer; archive SHA-256 `b4bd04ad50de9b41b755e4c25112ac34e7d13a8a7d2fdb5e63fa913aa52c90ba`; runtime libraries SHA-256 `fe63a97e08cf59d1a135d4ae996109125fc94332d115f58fd7c91f1f50a234a4`.
- Playwright `1.65.2`, WebKit revision `2388`, browser version `27.2`. Dependency/ABI audit: no missing required libraries; isolated clean-install acceptance `10/10`, browser-interaction smoke `13/13`.
- Exact target residual contract: WebKit **1,568/1,568 PASS**, desktop + mobile; report: [`evidence/reader-contract-webkit.json`](evidence/reader-contract-webkit.json).
- Project dependency links were temporarily pointed to the isolated compatible Playwright for this WebKit contract and then restored to the exact project lockfile version `1.62.1`. The WebKit launch used the audit wrapper. This does not establish WebKit's internal process sandbox, GPU rendering, headful behavior, or physical-device coverage.

### Firefox — local attempt and hosted witness

- Local Playwright `1.65.2` expects Firefox `159.0`, revision `1572`, at `/tmp/arena-firefox-browsers/firefox-1572/firefox/firefox`.
- The isolated path did not contain the executable. The real launch attempt returned: `browserType.launch: Executable doesn't exist at /tmp/arena-firefox-browsers/firefox-1572/firefox/firefox`.
- The documented Playwright install dry-run identifies the official archive via `cdn.playwright.dev`; AuditRepo explicitly records this CDN outside the allowed egress and says not to retry that route. No apt/system install, vanilla-Firefox substitution, or untrusted mirror was used.
- On the exact same SHA, hosted workflow run `51309712560` / job `158505453824` is **success** and names the check “Chromium + Firefox + WebKit Reader controls and real-asset contracts.” Metadata shows “Install exact dependencies and browsers” and all following browser contracts completed. This is a hosted-CI witness, **not** a local Firefox launch or screenshot.

## Exact-head browser results

| Check | Exact target result | Evidence | Runner status |
|---|---:|---|---|
| Production-like build | 115 pages; checks pass | `/tmp/gb-reader-8c68656-build.log` (session-local) | exit 0 |
| Residual Chromium contract | 1,568 / 1,568 | [`reader-contract-chromium.json`](evidence/reader-contract-chromium.json), `.log`, `.md` | exit 0 |
| Residual WebKit contract | 1,568 / 1,568 | [`reader-contract-webkit.json`](evidence/reader-contract-webkit.json), `.log` | exit 0 |
| Reader controls accessibility | 82 cases; 597 / 597; 0 failures | [`reader-controls-a11y.json`](evidence/reader-controls-a11y.json), original and diagnostic logs, screenshots | original invocation reported 1; diagnostic exact-head rerun exited 0 |
| W57 visual QA | 44 scenes; 23 JPEGs; 0 findings; 0 failures | [`w57/report.json`](evidence/w57/report.json), full original screenshot corpus under [`w57/`](evidence/w57/), diagnostic rerun report | original invocation reported 1; diagnostic exact-head rerun exited 0 |
| Site-menu visual contract | 80 real routes; 1,874 / 1,874; 0 failed | [`site-menu-visual-contract.json`](evidence/site-menu-visual-contract.json), diagnostic rerun log | original invocation reported 1; diagnostic exact-head rerun exited 0 |
| Site-menu filter | 180 checks; 3 real routes; Chromium + WebKit | [`site-menu-filter-contract.log`](evidence/site-menu-filter-contract.log), diagnostic rerun log | original invocation reported 1; diagnostic exact-head rerun exited 0 |

These are separate checks and are not substituted for one another. The W57 report records desktop/mobile viewports, native-vs-pilot paths, Play/Analytics/Search/Settings and speed rail state, and screenshot SHA-256 values. Representative real captures include [`desktop-1440.jpg`](evidence/w57/desktop-1440.jpg), [`desktop-1440-settings.jpg`](evidence/w57/desktop-1440-settings.jpg), [`mobile-320.jpg`](evidence/w57/mobile-320.jpg), [`mobile-native-controls.jpg`](evidence/w57/mobile-native-controls.jpg), and [`webkit-mobile.jpg`](evidence/w57/webkit-mobile.jpg). Accessibility/menu captures are in [`a11y-screenshots/`](evidence/a11y-screenshots/).

## Exit-code investigation

The original accessibility, W57, site-menu visual and filter logs end with the full PASS messages and their machine-readable reports show no failing checks, but the original invocations were reported with exit code 1. A clean PASS line alone was not treated as a clean runner exit.

To investigate without changing the tested scripts, an external temporary Node diagnostic import observed `process.exitCode` writes, explicit `process.exit()` calls, unhandled exceptions/rejections, `beforeExit`, active handles and final exit. Each of the four contracts was rerun at the exact SHA with the same adapters and browser engines; each diagnostic rerun exited **0** and printed its complete PASS summary:

- Accessibility: 597/597; zero active handles at `beforeExit`; no exit-code write or explicit exit. [`reader-controls-a11y-diagnostic-rerun.log`](evidence/reader-controls-a11y-diagnostic-rerun.log), [`reader-controls-a11y-exit-diagnostics.jsonl`](evidence/reader-controls-a11y-exit-diagnostics.jsonl).
- W57: 44 scenes, 23 screenshots, zero findings/failures. `beforeExit` observed a socket handle; final process exit was still 0. [`w57-diagnostic-rerun.log`](evidence/w57-diagnostic-rerun.log), [`w57-diagnostic-report.json`](evidence/w57-diagnostic-report.json), [`w57-exit-diagnostics.jsonl`](evidence/w57-exit-diagnostics.jsonl).
- Site-menu visual: 1,874/1,874 across 80 routes; exact diagnostic rerun exited 0. [`site-menu-visual-diagnostic-rerun.log`](evidence/site-menu-visual-diagnostic-rerun.log).
- Site-menu filter: 180 checks across three routes, Chromium + WebKit; exact diagnostic rerun exited 0. [`site-menu-filter-diagnostic-rerun.log`](evidence/site-menu-filter-diagnostic-rerun.log).

The earlier exit-1 outcome is now classified **not reproducible** after an exact-head diagnostic replay; its original cause remains unknown because no process-level trace was recorded during the first invocations. This is disclosed rather than attributed speculatively. The diagnostic W57 rerun matched all 44 scene names and had zero findings/failures; 21/23 screenshot hashes matched the original corpus. The two changed captures (`tablet-768.jpg`, `native-1120.jpg`) are retained separately in [`w57-rerun/`](evidence/w57-rerun/); all original evidence remains unchanged.

## Hosted check and failure-reproduction boundary

- Exact-head Reader controls workflow run `51309712560`, job `158505453824`, is green; run/job metadata is preserved in [`hosted-reader-controls-run.json`](evidence/hosted-reader-controls-run.json). It verifies hosted installation and the three-engine browser suite at this SHA, including Firefox.
- Exact-head full-site menu run `51309712469`, job `158737359399`, has now completed successfully; metadata is in [`hosted-menu-run.json`](evidence/hosted-menu-run.json). All steps passed: exact checkout/identity, Node `22.23.4`, exact dependency/browser installation, build, full-site menu behavior, visual geometry, filter against real routes, and evidence upload.
- A raw log fetch with `gh run view 51309712560 --log-failed` returned GitHub's `results-receiver.actions.githubusercontent.com` request error `EOF`. No hosted raw failure log has been recovered. Bounded history queries (the latest 100 runs for each of “Site Sections Menu Contract”, “Reader Controls Accessibility”, and “Grok Hermeneutics Product Pilot”) each returned exactly one run at the target SHA, and each was **success**. The history snapshots are preserved in [`hosted-menu-run-history.json`](evidence/hosted-menu-run-history.json), [`hosted-reader-controls-run-history.json`](evidence/hosted-reader-controls-run-history.json), and [`hosted-three-engine-run-history.json`](evidence/hosted-three-engine-run-history.json). Therefore the requested earlier hosted Chromium/WebKit failure was **not reproduced on the current exact SHA**, and no matching failed run was present in those bounded history results. The raw historical failure itself remains unaudited because its run identity/log route is unavailable. Do not infer a hosted failure from local runner exit anomalies or conflate them with GitHub CI.

Note: GitHub API metadata returned timestamps on `2026-12-23`, later than this report's system date. They are preserved verbatim in the evidence JSON; the API wall clock is not used to date this checkpoint.

## Artifact inventory and integrity

`evidence/` contains machine-readable contract reports, original command logs, hosted run metadata, the complete 23-image W57 corpus and accessibility/visual captures. [`SHA256SUMS`](evidence/SHA256SUMS) hashes all evidence files except itself. W57's own report independently includes every screenshot byte count and SHA-256.

Important reproducibility boundary: the isolated worktree, browser payloads, temporary adapters and build log live under `/tmp` and are session-local. The committed report preserves results and raw evidence; it does not make those temporary executables durable. The tested scripts themselves are already present at the exact target SHA.

## Remaining gate work — do not close before these items

1. Identify which earlier hosted Chromium/WebKit failure is intended (workflow/run/job identity) and recover its raw log via an available GitHub route, or record that the latest exact-head hosted workflows are green and the historical failure cannot be recovered. The current-sha browser suites themselves pass.
2. Preserve the Firefox distinction: local executable launch remains blocked by the documented official-CDN egress limit; the exact-head hosted three-engine workflow is successful. Treat hosted Firefox as a real hosted witness, not as a local Firefox launch. Confirm this scope satisfies the gate's local-vs-hosted acceptance boundary before final sign-off.
3. Once the hosted-failure reference and Firefox coverage boundary are settled, update the report to a closed/limited result if warranted. Until then, **do not declare the competency gate complete** or start unrelated Product changes.
