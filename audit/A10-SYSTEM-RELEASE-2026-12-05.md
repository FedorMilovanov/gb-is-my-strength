# A10 / SYSTEM–RELEASE — anchored read-only report

- **Date:** 2026-12-05 (UTC)
- **Auditor call sign:** A10-QUARTZ-731
- **Repository:** `FedorMilovanov/gb-is-my-strength`
- **Investigated Product HEAD:** `132dcbbeae7bf5d3182d69a8594bd897cca673f6`
- **Mode:** SYSTEM evidence review; read-only against Product source and release state.
- **Disposition:** partial confirmation / HOLD — not a terminal zero.

> This report is bound to the Product tree at `132dcbbe…`. During final handoff, GitHub reported current `main` at `642b615fe0de2976af3238c75151c97799fd4426`. That later head was not re-audited, in accordance with the instruction not to restart the audit. Do not use findings below as an assertion about `642b615…` without a targeted recheck.

No Product source, Service Worker, cache baseline, workflow, or AuditRepo file was changed during the investigation. This file preserves the anchored result in the authorized GB repository; the full report is also being delivered in Arena chat. No merge or deployment was performed.

## Executive result

1. **Current-at-anchor release bytes are independently witnessed live.** The canonical Pages deployment and both generic and TTS live contracts passed for Product SHA `132dcbbe…`. The TTS live contract fetches `/sw.js` and verifies its SHA-256 against the exact release candidate manifest. The candidate source has `CACHE_VERSION=gb-v263-reader-w419-candidate-20261127`.
2. **The SW baseline is stale at that release boundary.** `migration/sw-cache-version-baseline.json` still says `currentDistProductionCacheVersion=gb-v201-reader-measure-premium-20261029` and describes v263 as not deployed. This conflicts with the exact live-byte witness. The readiness audit compares `CACHE_VERSION` to `currentExpectedCacheVersion`; it does not reconcile `currentDistProductionCacheVersion` with a completed live deployment, so PASS does not catch this metadata drift.
3. **The Pagefind freshness question is still open.** The Chromium A07 witness exercises Pagefind bootstrap/offline availability and byte identity for data already visited online. It does not test same-URL static Pagefind freshness across an update, nor the active controller/CacheStorage state in a production browser.
4. **The source-identity fix PR is not merged and has advanced since its earlier green runs.** PR #2419’s old head had several relevant exact-head checks pass. Its current head is `f5b36ef5…`; current checks are mostly pending and the PR is draft/blocked. The fix’s current diff still does not include the Grok Reader caller or Search Index inventory producers identified below.

## Release and SW evidence

| Boundary | Evidence at anchor | Result and limitation |
|---|---|---|
| Source/candidate | [Deploy run #47534508810](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47534508810), event `push`, head `132dcbbe…`; candidate verification and upload passed | Exact run/source candidate accepted. |
| Pages deployment | Deployment `8311559457`, SHA `132dcbbe…`, environment `https://gospod-bog.ru/`, status `success` | Deployment recorded for the same SHA. |
| Live release bytes | In #47534508810, `Verify generic live release contract` and `Verify live TTS capability extension` both passed. Generic contract validates the live current pointer, provenance and candidate-critical assets. TTS contract fetches live `/sw.js` and compares it to the candidate manifest. | `verified-live` for published bytes, including the candidate Service Worker; **not** proof of the active worker/cache in every client. |
| Artifact-level ledger | [Deployment Witness Ledger #47540264600](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47540264600) completed successfully after downloading the exact-run generic and TTS artifacts and validating their release/control-plane identity. | Independent exact-run artifact validation. The raw JSON artifacts were not available in this sandbox for local inspection (download attempts ended with Azure blob EOF), so their digest values are not reproduced here. |
| Production-like browser | [Deploy Candidate Contract #47534926156](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47534926156) passed its A07 offline/PWA Chromium witness at PR head `336cb879…`. That PR’s base at the time was exactly `132dcbbe…`; its ten-file diff did not change `sw.js`, the offline matrix, baseline, package lock, or site content/build inputs. | Useful runtime evidence for the same SW/cache inputs, but still a candidate/local-browser run rather than a browser attached to production. |

At the anchor, `sw.js`, `data/offline-route-matrix.json`, and `currentExpectedCacheVersion` agree on v263. The stale field is specifically `currentDistProductionCacheVersion` and the accompanying “not deployed” prose, not a mismatch between the worker and the expected candidate.

`sw-dist-readiness-audit.js` uses `currentExpectedCacheVersion || currentDistProductionCacheVersion` when validating the worker version. Consequently, when `currentExpectedCacheVersion` is present, the stale production field is not compared. The successful deploy-switch gate therefore does not refute the baseline-drift finding.

The A07 harness’s Pagefind scenario checks a precached `/pagefind/pagefind.js`, then verifies that Pagefind data fetched online remains byte-identical offline. It does **not** mutate a same-URL static Pagefind asset between generations. `pagefindStaticCacheFirst()` remains a cache-first source path whose freshness under that transition is unmeasured. No `sw.js` change was made.

## Source identity — findings at `132dcbbe…`

On GitHub `pull_request` events, default `GITHUB_SHA` denotes the synthetic merge commit. It is not a reliable way to relabel an exact-head checkout through workflow `env:`. A producer that reads `process.env.GITHUB_SHA` after checking out `pull_request.head.sha` can therefore report the merge SHA rather than the bytes it checked out. The source code and workflow mappings substantiate this mechanism.

### PR #2419: targeted fix, not yet accepted

[PR #2419](https://github.com/FedorMilovanov/gb-is-my-strength/pull/2419) adds `scripts/lib/source-identity.mjs` and tests: resolve the checked-out `git rev-parse HEAD`, ignore reserved `GITHUB_SHA`, and fail on a supplied mismatching `SOURCE_SHA`. At the earlier head `336cb879…`, relevant Reader Controls, Site Sections Menu, Hermenevtika, candidate/offline and resolver-test jobs passed on that exact head.

The PR later moved to head `f5b36ef5b40a1bf589fa67cb657a38618eb73d8b`, base `642b615fe0de2976af3238c75151c97799fd4426`. At the time of this report it remained **open, draft, blocked**; the new candidate, Reader Controls, Site Menu, Hermenevtika, source-metadata and production-like checks were pending. Earlier green checks on `336cb879…` do not transfer to `f5b36ef5…`.

The earlier owner-reported artifact totals were Reader Controls residual `3060/3060`, Site Sections Menu `1822/1822`, and Hermenevtika `132/132` (5014 assertions total). Those old report artifacts were not independently re-downloaded; the counts remain owner-reported, while the source/workflow failure mechanism was independently verified.

### Remaining gaps identified at the investigated HEAD

| Producer/caller | Evidence at `132dcbbe…` | Disposition |
|---|---|---|
| `reader-controls-a11y-browser-contract.mjs` called by `.github/workflows/grok-hermeneutics-pilot.yml` | Grok checks out the exact PR head; this report producer uses `process.env.GITHUB_SHA`; that call has no `SOURCE_SHA`. Its report is uploaded. | Concrete unhandled caller at the anchor. The same producer’s Reader Controls workflow uses inline `GITHUB_SHA="$(git rev-parse HEAD)"`, so that caller is distinct. |
| `search-index-policy-inventory.js` in `search-manifest-policy.yml` | Inventory step at line 156 runs after exact PR-head checkout without `GITHUB_HEAD_SHA`; the later browser step alone sets that variable. Inventory report is included in the artifact. The autofix invocation at line 270 has the same absence. | Concrete exact-head provenance gap at the anchor. |
| `search-index-policy-inventory.js` in `teen-series-release.yml` | Exact PR-head checkout followed by inventory invocation without `GITHUB_HEAD_SHA`; the inventory output is not uploaded by that workflow. | Same metadata gap at the anchor; lower external artifact exposure. |
| `route-registry-validators.yml` inventory step | Explicitly supplies `GITHUB_HEAD_SHA` from `pull_request.head.sha || github.sha`. | Mapping is consistent. |
| Product Research, Diotrophes Wave 12, Search Scripture workflows | These use default checkout for PR events, so `GITHUB_SHA` is the merge tree they build/test. They do not separately record the PR-head SHA. | No false tested-tree identity proven; metadata semantics are ambiguous if consumers expect the PR head rather than the tested merge tree. |

Reader Projection, Favorite Store, the Reader Controls inline invocations, and the `interactive-audit` runner have explicit `git rev-parse HEAD` or propagated `SOURCE_SHA` mappings in the inspected callers. `reader-w57-browser-visual-qa.mjs` reports checked-out SHA separately from its environment SHA.

The current PR #2419 file list still contains only the three target workflows, the resolver/test, and the five targeted producer scripts; it does not include the Grok Reader report producer/caller or the Search Index inventory producer/callers. This is a scope observation about that PR, not a claim that the later base `642b615…` was audited.

## Other checks already completed for this audit

- `node scripts/cache-bust.js` — PASS in read-only mode on `132dcbbe…`; reported synchronized asset revisions and no repository mutation.
- `node scripts/repository-control-plane-audit.mjs --no-report` — PASS on the investigated tree (86 workflows, 158 npm scripts, 2193 local references, 18 governance docs, 7 privileged jobs).
- `node scripts/check-workflows.js` — PASS.
- Dependency Security run [#47466089294](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47466089294) — PASS on `7ca8145334a3e90644644016b7a88b2a87966981`. GitHub compare from that SHA to `132dcbbe…` showed no changes to `package.json`, `package-lock.json`, the dependency-security workflow, its contract/tests, or advisory dispositions.
- The earlier PR #2419 head `336cb879…` had a successful Gitleaks run; after PR head moved to `f5b36ef5…`, the refreshed Gitleaks run was pending at this report boundary.

These results do not establish all workflows or production-browser behavior; no full suite was rerun for this report.

## Corrections to the earlier audit state

- The earlier statement “no live SW witness was obtained” is superseded for **published bytes**: the exact main deployment, live release contract, TTS live contract, and successful deployment-witness ledger now provide that evidence.
- The baseline/work-queue statement that v263 was “not deployed” is stale for the release at `132dcbbe…`.
- An A07 Chromium browser witness did run and pass on `336cb879…`, whose base was `132dcbbe…` and whose diff did not alter SW/cache inputs. It is not an exact-main-head or live-production-browser run.
- These corrections do not prove active client cache state or the Pagefind same-URL freshness hypothesis.

## Limitations and next useful checks

1. Current `main` has advanced to `642b615fe0de2976af3238c75151c97799fd4426`; this report intentionally does not re-audit it.
2. Current PR #2419 head `f5b36ef5…` is not green yet; earlier exact-head results are historical to `336cb879…`.
3. Reconcile the v201 `currentDistProductionCacheVersion`/“v263 not deployed” baseline narrative against the exact live witness before using that field as current production state.
4. Close the remaining source-provenance gaps with targeted exact-head checks when their current applicability is established.
5. For Pagefind freshness, obtain a targeted Chromium lifecycle witness that changes the same static URL across SW generations and records request/cache behavior; do not alter `sw.js` based on the current offline-only check.
6. The raw live report JSON was not locally captured due EOF, although the exact-run GitHub ledger workflow downloaded and validated it successfully.
