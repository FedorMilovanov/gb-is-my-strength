# Browser readiness evidence — hosted GitHub Actions

Updated 2026-12-12 UTC from the observed run logs and MAX W62 evidence.

## Verified capability

The hosted CI runner can provision Playwright browsers on demand and execute a real browser contract. This is **verified in hosted CI**, not inferred from local installation behavior:

- Run: [49113058792](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/49113058792)
- Job: `151077042134`, **Home Chromium WebKit contract**
- Provisioning command in that job: `timeout 25m npx playwright install --with-deps chromium webkit`
- Provisioned: Playwright Chromium revision `v1234` / Chrome for Testing `151.0.7922.34`; Chromium headless shell `v1234`; Playwright WebKit revision `v2336` / WebKit `26.5`; FFmpeg `v1011`.
- The same job then completed production-like build and Pagefind, and executed `node scripts/home-browser-contract.mjs` in a real browser. The contract **failed** at its then-current `#hScrollTop` interaction assertion (button remained hidden); browser provisioning and execution succeeded, product/browser acceptance did not.
- Hosted evidence artifact: `home-browser-contract-49113058792` (artifact ID `16676376935`).

## How to use this evidence

Prefer the repository's existing hosted Chromium/WebKit workflow as the browser recovery path for acceptance. A local download failure such as `ECONNRESET` from `cdn.playwright.dev` is a local-session/network constraint; it is not evidence that hosted browser provisioning is unavailable.

A run on an old PR SHA only proves the runner can provision browsers and execute that old contract. It does **not** certify uncommitted or later local changes. For W60, publish/review the authorized non-shared delta on the current PR branch, then require the Chromium/WebKit jobs on that exact new SHA. Record job IDs, exact test command, reached assertion markers, exit codes, browser versions, and uploaded artifacts. Keep W57 geometry-derived clear-state acceptance distinct from W54's second hide→show lifecycle evidence.

## Current disposition

- Hosted browser provisioning: **VERIFIED** (run `49113058792`).
- Old Home interaction contract: **FAILED** in browser on the old candidate.
- Current local W60 browser assertions: **NOT TESTED** on a reviewable exact SHA.
- Local Playwright browser download: **BLOCKED** in this session by `ECONNRESET`; this does not supersede the hosted evidence above.

## Consent and counter identity for #2517 and #2561 (2026-12-26)

Only `https://gospod-bog.ru` may start Metrika counter `108779157` after an explicit analytics grant. Webvisor requires its own opt-in. The old GitHub Pages counter `108353327` remains historical. This rollout does not change either account, delete historical data or migrate browser grants between origins. Mirrors, previews, local builds and nonstandard ports must start no provider, even with a grant in their own storage.

Build with `npm run strangler:build:production-like`. Run `node scripts/site-consent-browser-contract.mjs` and, after `npm run pagefind:build:dist`, `node scripts/home-browser-lifecycle-contract.mjs` with a display. Playwright serves the build from loopback under the canonical browser origin, blocks service workers in the intercepted contexts and intercepts the SDK. No live visits are needed. The consent contract also exercises inactive origins, refusal, revocation, cross-tab state and separate Webvisor choices. The service worker has its own release checks.

After deployment, verify the published asset revision and inspect natural traffic in the authorized provider reports. Record delivery and actual receipt separately. Keep private measurements out of public evidence.
