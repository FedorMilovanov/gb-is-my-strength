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
