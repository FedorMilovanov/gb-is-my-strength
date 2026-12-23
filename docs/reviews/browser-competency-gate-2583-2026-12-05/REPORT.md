# Browser competency gate — Reader PR #2583

**Checkpoint date:** 2026-12-05
**Gate status:** **OPEN / NOT CERTIFIED** — attempt-1 root cause is UNKNOWN / evidence unrecoverable; Firefox acceptance boundary remains undecided.
**Target:** `FedorMilovanov/gb-is-my-strength` PR #2583, exact head `8c68656e4efcbb16e6cd952d4260f930e7a84f3d`
**Execution checkout:** detached worktree `/tmp/gb-reader-8c68656`, built only from that SHA
**Publication branch:** `arena/92044a4b-gb-is-my-strength` (audit-only; no product changes)

## Executive summary

The exact target builds cleanly. Actual Chromium and the original Playwright WebKit engine were launched, exercised against the built target, and produced visual evidence. The Chromium and WebKit residual contracts each report **1,568/1,568 PASS**. The accessibility contract reports **597/597 PASS**; W57 reports **44 scenes, 23 screenshots, 0 findings and 0 failures**; site-menu visual coverage reports **1,874/1,874 across 80 routes**; the menu-filter contract reports **180 checks across three routes**.

The gate remains open pending two explicit acceptance decisions:

1. The hosted full-site menu attempt-1 failure is now classified **UNKNOWN / UNRECOVERABLE EVIDENCE**: the available API metadata and generic annotation do not reveal the failing browser assertion, and raw logs/artifact contents cannot be retrieved from this environment. Attempt 2 passed on the same head, but does not resolve attempt 1 or justify a PASS claim. The owner’s handoff explanation remains only a hypothesis.
2. Local Firefox revision 1572 / Firefox 159.0 is absent. The attempted launch failed before browser startup. Exact-head hosted CI independently completed the Chromium + Firefox + WebKit Reader-controls job successfully. The gate owner must decide whether this hosted witness satisfies Firefox acceptance or local Firefox is mandatory; hosted coverage is not local launch evidence.

Separately, the initial accessibility, W57, site-menu visual and menu-filter invocations once reported exit code 1 despite complete PASS reports. Same-SHA diagnostic reruns for all four exited 0 without modifying the scripts; traces found no explicit exit, unhandled exception, or rejection. This earlier runner anomaly is **not reproducible** and its original cause remains unknown; it is documented but does not add a reason to repeat those tests now.

The exact-head hosted full-site menu run `51309712469` had two attempts: attempt 1 failed in the full-site menu behavior contract; attempt 2 passed behavior, visual geometry, and desktop-filter checks on the same exact head. The outcomes differ, but the successful rerun is not a PASS justification for the failed attempt and does **not** identify its cause. Additional available diagnostics were checked: the only check-run annotation is the generic `Process completed with exit code 1`; run/job log routes return `EOF`; the failed-attempt artifact is listed as unexpired but its ZIP redirects to storage outside this environment’s outbound allowlist and cannot be retrieved. Owner comments describe a Chromium-to-WebKit handoff as a hypothesis only. Classification: **ROOT CAUSE UNKNOWN / EVIDENCE UNRECOVERABLE FROM THIS ENVIRONMENT**. No Product source or PR head was changed.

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
- Full-site menu workflow run `51309712469` is a single run with two attempts on the same target SHA. Attempt 1 job `158505454784` concluded **failure** after the “Run full-site menu behavior contract” step failed (310 seconds); the subsequent visual-geometry and desktop-filter steps were skipped. Attempt 2 job `158737359399` concluded **success**: the behavior contract passed (about 12m33s), followed by successful visual geometry and desktop-filter checks. The job snapshots are preserved in [`hosted-menu-attempt-1-jobs.json`](evidence/hosted-menu-attempt-1-jobs.json) and [`hosted-menu-attempt-2-jobs.json`](evidence/hosted-menu-attempt-2-jobs.json); the artifact listing is in [`hosted-menu-artifacts.json`](evidence/hosted-menu-artifacts.json). Attempt-1 artifact `17653552633` (2,168,845 bytes) and rerun artifact `17683766274` (2,288,348 bytes) are listed. Attempt-1 payload retrieval was attempted but failed at the storage redirect; neither artifact payload was inspected.
- Further diagnostics were exhausted without repeating tests: attempt/run/job/check-run metadata and the one annotation are saved in [`hosted-menu-attempt-1-run.json`](evidence/hosted-menu-attempt-1-run.json), [`hosted-menu-attempt-1-jobs-refresh.json`](evidence/hosted-menu-attempt-1-jobs-refresh.json), [`hosted-menu-attempt-1-check-run.json`](evidence/hosted-menu-attempt-1-check-run.json), and [`hosted-menu-attempt-1-annotations.json`](evidence/hosted-menu-attempt-1-annotations.json). The exact retrieval results and limits are documented in [`hosted-menu-attempt-1-retrieval-status.md`](evidence/hosted-menu-attempt-1-retrieval-status.md). The owner’s relevant PR readbacks and their evidentiary limits are summarized in [`hosted-menu-owner-readback.md`](evidence/hosted-menu-owner-readback.md).
- The failed-attempt artifact is **not expired** in metadata, but the ZIP payload was not retrievable from this environment. The check annotation exposes only exit code 1, no browser/route/assertion/output. Thus the cause is now classified **UNKNOWN / UNRECOVERABLE EVIDENCE** here; this is a closed diagnostic search result, not a resolved technical cause. The owner’s Chromium-to-WebKit handoff idea remains an unverified hypothesis. Do not infer it, call the run a general flake, or estimate a failure rate. The successful attempt-2 contract is evidence for attempt 2 only.
- Bounded history snapshots remain in [`hosted-menu-run-history.json`](evidence/hosted-menu-run-history.json), [`hosted-reader-controls-run-history.json`](evidence/hosted-reader-controls-run-history.json), and [`hosted-three-engine-run-history.json`](evidence/hosted-three-engine-run-history.json). Exact-head hosted Reader Controls run `51309712560` is separately successful. Do not conflate the hosted full-site menu attempt-1 failure with local runner exit anomalies, or treat hosted Firefox as local Firefox coverage.

Note: GitHub API metadata returned timestamps on `2026-12-23`, later than this report's system date. They are preserved verbatim in the evidence JSON; the API wall clock is not used to date this checkpoint.

## Artifact inventory and integrity

`evidence/` contains machine-readable contract reports, original command logs, hosted run metadata, the complete 23-image W57 corpus and accessibility/visual captures. [`SHA256SUMS`](evidence/SHA256SUMS) hashes all evidence files except itself. W57's own report independently includes every screenshot byte count and SHA-256.

Important reproducibility boundary: the isolated worktree, browser payloads, temporary adapters and build log live under `/tmp` and are session-local. The committed report preserves results and raw evidence; it does not make those temporary executables durable. The tested scripts themselves are already present at the exact target SHA.

## Final status and exact closure conditions

**Certification result: NOT CERTIFIED / OPEN.** The accessible diagnostic search is complete; no more retries or browser tests are justified by the currently available evidence. The accepted fresh WebKit result remains **1,568/1,568 PASS**, but it does not erase the hosted attempt-1 failure.

To close this Gate, record an explicit decision for each remaining acceptance boundary:

1. **Disposition of the failed hosted attempt:** accept the documented residual risk/UNKNOWN evidence as an unrecoverable historical failure, or identify a materially new source of evidence that can resolve it. A successful rerun alone is not that disposition and must not be represented as attempt-1 success. No new rerun is requested here.
2. **Firefox locality requirement:** explicitly state whether exact-head hosted run `51309712560` satisfies the Firefox requirement, or whether local Firefox launch/contract evidence is mandatory. If local proof is mandatory, it remains unmet; the documented official browser CDN is outside current egress. Do not relabel the hosted witness as local.
3. **Scope acceptance:** retain the explicit limits already recorded: WebKit project contract passed under isolated Playwright 1.65.2; its internal OS sandbox diagnostic was incomplete; no local Firefox launch, headful/GPU, or physical-device proof is claimed. If any of these are mandatory Gate criteria, those criteria remain unmet and must be named before further work.

Once the Gate owner records those decisions (including any explicit waiver), publish the corresponding final certification state. Until then, keep **OPEN / NOT CERTIFIED**. Do not rerun the already passing suites, infer the failed run’s cause, or modify Product code/other PRs.
