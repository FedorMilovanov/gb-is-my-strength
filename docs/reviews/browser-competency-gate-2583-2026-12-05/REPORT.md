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

The exact-head hosted full-site menu run `51309712469` had two attempts: attempt 1 failed in the full-site menu behavior contract, then attempt 2 passed behavior, visual geometry, and desktop-filter checks on the same exact head. The successful rerun establishes that the failure was not persistent across those attempts; it does **not** identify a root cause, prove a general flake, or establish a failure rate. GitHub raw-log retrieval returned `EOF`, and the attempt artifacts have not been inspected, so the cause remains unknown. No browser contract or Product source in the detached target was edited. No Product branch, PR head, or owner hold was changed.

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
- Earlier exact-target residual contract: WebKit **1,568/1,568 PASS**, desktop + mobile; report: [`evidence/reader-contract-webkit.json`](evidence/reader-contract-webkit.json).
- Fresh refresh rerun against the recreated exact-SHA worktree: the project Playwright `1.62.1` first failed at WebKit page creation with `Emulation.setAuthCredentials` protocol incompatibility, before contract execution. The same project contract was then run with isolated Playwright / playwright-core `1.65.2` and the approved WebKit 27.2 / revision 2388 runtime: **1,568/1,568 PASS**, exit 0. Results and runtime qualification: [`evidence/reader-contract-webkit-1652-refresh.json`](evidence/reader-contract-webkit-1652-refresh.json), [`evidence/reader-contract-webkit-1652-refresh.md`](evidence/reader-contract-webkit-1652-refresh.md), [`evidence/reader-contract-webkit-1652-refresh-runtime.md`](evidence/reader-contract-webkit-1652-refresh-runtime.md); the pre-contract compatibility failure is separately recorded in [`evidence/reader-contract-webkit-1621-compatibility-probe.log`](evidence/reader-contract-webkit-1621-compatibility-probe.log).
- Only ignored `node_modules` links were temporarily redirected to the isolated `1.65.2` package for the fresh run; they were restored to the exact project lockfile version `1.62.1`. No target source, lockfile, workflow, or contract script changed. The install's internal-sandbox diagnostic remained incomplete; contract success does not establish WebKit's internal process sandbox, GPU rendering, headful behavior, or physical-device coverage.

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
| Residual WebKit contract | 1,568 / 1,568 (original + fresh 1.65.2 rerun) | [`reader-contract-webkit.json`](evidence/reader-contract-webkit.json); fresh rerun [`reader-contract-webkit-1652-refresh.json`](evidence/reader-contract-webkit-1652-refresh.json) and `.log` | exit 0; pinned 1.62.1 probe failed before contract |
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
- Full-site menu workflow run `51309712469` is a single run with two attempts on the same target SHA. Attempt 1 job `158505454784` concluded **failure** after the “Run full-site menu behavior contract” step failed (310 seconds); the subsequent visual-geometry and desktop-filter steps were skipped. Attempt 2 job `158737359399` concluded **success**: the behavior contract passed (about 12m33s), followed by successful visual geometry and desktop-filter checks. The job snapshots are preserved in [`hosted-menu-attempt-1-jobs.json`](evidence/hosted-menu-attempt-1-jobs.json) and [`hosted-menu-attempt-2-jobs.json`](evidence/hosted-menu-attempt-2-jobs.json); the artifact listing is in [`hosted-menu-artifacts.json`](evidence/hosted-menu-artifacts.json). Attempt-1 artifact `17653552633` (2,168,845 bytes) and rerun artifact `17683766274` (2,288,348 bytes) are listed but were not downloaded or inspected.
- Raw log retrieval for the failed attempt via the GitHub Actions attempt-log API returned `EOF`. Therefore the actual failure details and root cause remain unavailable. Report only the observed fail-then-pass sequence; do not infer a cause, call it a general flake, or estimate a failure rate from these two attempts. The successful rerun is evidence for the exact-head hosted contract on attempt 2, not evidence that attempt 1 passed.
- Bounded history queries (the latest 100 runs for each of “Site Sections Menu Contract”, “Reader Controls Accessibility”, and “Grok Hermeneutics Product Pilot”) each returned exactly one run at the target SHA; the first two menu attempts belong to the same workflow run. The history snapshots remain in [`hosted-menu-run-history.json`](evidence/hosted-menu-run-history.json), [`hosted-reader-controls-run-history.json`](evidence/hosted-reader-controls-run-history.json), and [`hosted-three-engine-run-history.json`](evidence/hosted-three-engine-run-history.json). Exact-head hosted Reader Controls run `51309712560` is separately successful. Do not conflate the hosted full-site menu attempt-1 failure with local runner exit anomalies, or treat hosted Firefox as local Firefox coverage.

Note: GitHub API metadata returned timestamps on `2026-12-23`, later than this report's system date. They are preserved verbatim in the evidence JSON; the API wall clock is not used to date this checkpoint.

## Artifact inventory and integrity

`evidence/` contains machine-readable contract reports, original command logs, hosted run metadata, the complete 23-image W57 corpus and accessibility/visual captures. [`SHA256SUMS`](evidence/SHA256SUMS) hashes all evidence files except itself. W57's own report independently includes every screenshot byte count and SHA-256.

Important reproducibility boundary: the isolated worktree, browser payloads, temporary adapters and build log live under `/tmp` and are session-local. The committed report preserves results and raw evidence; it does not make those temporary executables durable. The tested scripts themselves are already present at the exact target SHA.

## Remaining gate work — do not close before these items

1. The previously unresolved hosted failure is now identified as attempt 1 of run `51309712469` (job `158505454784`); attempt 2 of that same run passed at the same exact head. Raw attempt-1 logs remain unavailable and the failure cause is unknown. This evidence is recorded; do not retry the hosted workflow solely to explain the unobserved cause.
2. Preserve the Firefox distinction: local executable launch remains blocked by the documented official-CDN egress limit; the exact-head hosted three-engine workflow is successful. Treat hosted Firefox as a real hosted witness, not as a local Firefox launch. Confirm this scope satisfies the gate's local-vs-hosted acceptance boundary before final sign-off.
3. The fresh exact-head local WebKit contract has now passed with the isolated Playwright `1.65.2` runtime; the pinned Playwright `1.62.1` compatibility probe failed before contract execution. With the hosted failure accurately characterized and local Firefox still unavailable, keep the gate **OPEN / NOT SIGNED OFF** until the Firefox acceptance boundary is explicitly settled. Do not declare the competency gate complete or start unrelated Product changes.
