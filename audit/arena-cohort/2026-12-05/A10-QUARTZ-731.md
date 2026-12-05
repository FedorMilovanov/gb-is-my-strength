# A10-QUARTZ-731 — SYSTEM / RELEASE evidence report

**Cohort:** 2026-12-05 (UTC)
**Disposition:** anchored research delivered; partial confirmation / HOLD, not terminal zero.

## A. Identity and ownership

- **Agent slot:** A10.
- **Call sign:** A10-QUARTZ-731.
- **Assigned specialization:** continue the existing SYSTEM–RELEASE evidence review: release/SW evidence, workflow source identity, and exact-head limitations. This is a continuation, not a restarted general audit.
- **Actual repository / remote:** `FedorMilovanov/gb-is-my-strength` / `https://github.com/FedorMilovanov/gb-is-my-strength.git`.
- **Actual branch:** `arena/b466e95c-gb-is-my-strength`.
- **Existing PR:** [#2457](https://github.com/FedorMilovanov/gb-is-my-strength/pull/2457), the existing report-only Draft PR for this lane. It was OPEN and Draft at preflight; do not create a duplicate PR or merge it.
- **Base / rollback SHA for this lane:** `132dcbbeae7bf5d3182d69a8594bd897cca673f6`, the Product HEAD from which this Arena lane began and the exact tree investigated.
- **Current PR base at preflight:** `main` at `642b615fe0de2976af3238c75151c97799fd4426`. This later Product HEAD was not audited. The branch is intentionally not rebased onto it.
- **Final audited Product HEAD:** `132dcbbeae7bf5d3182d69a8594bd897cca673f6`. No Product source was changed, so this remains the final evidence target.
- **Delivery head:** the canonical-path consolidation commit was `48a3fd7f808ba82aadc3caa1d2a114a4b15057f3`. GitHub's PR metadata is the authority for the current final object ID; a commit cannot encode its own SHA in the file tree it hashes. The earlier report-only head was `ceca74fd8a433e9fb024bc4542fccbb4fa8f3aab`; the final pushed head is also stated in the Arena handoff.
- **Ownership / contributions:** this is the existing lane continued by this Arena session; ownership is established from the explicit task continuity and existing PR, not inferred from Git author, branch name, or slot. The report and source review are this session's work. GitHub Actions runs and the separate PR #2419 are evidence/work by other workflows or lanes, not contributions to this branch.
- **Preflight / bounded mutation:** `SYSTEM` evidence lane; allowed change was the existing A10 report only, consolidated into the required cohort path. Current `main`, this PR, and adjacent open PRs #2419 and #2459 were inspected. No same-path collision was found. Only the report path is changed; no source, workflow, release, or AuditRepo write is authorized or included.

## B. Assignment and actual work

### Assignment

Continue the prior anchored, read-only SYSTEM–RELEASE research without repeating the full audit. Preserve a useful and verifiable result in the authorized GB repository; do not change Product behavior, restart investigation on the newer `main`, or continue another lane without handoff.

### Work completed

- Reconciled the exact live release evidence with the SW version and cache baseline at `132dcbbe…`.
- Rechecked the relevant workflow-to-producer mappings for synthetic merge SHA / checked-out-head provenance.
- Corrected earlier interpretations: a live witness exists for deployed bytes, v263 was deployed at this release anchor, and an A07 Chromium witness did run. These do **not** prove active client worker/cache state or Pagefind same-URL freshness.
- Consolidated the prior report into the required canonical file: `audit/arena-cohort/2026-12-05/A10-QUARTZ-731.md`. The prior path `audit/A10-SYSTEM-RELEASE-2026-12-05.md` is removed from this PR; there is one report, not a duplicate.
- The initial report-only commit `ceca74fd8a433e9fb024bc4542fccbb4fa8f3aab` and canonical-path consolidation commit `48a3fd7f808ba82aadc3caa1d2a114a4b15057f3` are preserved in branch history. This report also records the latest observed status of the separate PR #2419 at `2026-12-05T19:16:59Z`; the final tip of this PR is queryable in GitHub metadata and the handoff.

### Exact change and deliberate non-changes

- **Changed:** one Markdown report, moved/consolidated from `audit/A10-SYSTEM-RELEASE-2026-12-05.md` to `audit/arena-cohort/2026-12-05/A10-QUARTZ-731.md`.
- **Implemented or corrected in Product:** none. No Product code fix is claimed.
- **Deliberately unchanged:** `sw.js`, `migration/sw-cache-version-baseline.json`, workflows, scripts, tests, release/deployment state, and `main`. No AuditRepo content or other repository was written. No merge or production deployment was performed.
- **Why no source repair:** the report confirms metadata drift but does not establish a runtime defect; moreover current `main` has advanced beyond the anchor. Changing the baseline or shared release logic requires a targeted current-head reconciliation and release-owner decision. The Pagefind freshness issue remains a hypothesis without a lifecycle witness. Neither is silently converted into a code change here.

## C. Engineering and research quality

### C1. Published release bytes are witnessed; active client state is not

**Root cause / distinction.** There is no demonstrated failure in the published byte set at the investigated release boundary. The earlier evidence description conflated deployment metadata with live-byte verification. A Pages deployment record alone would be insufficient, but the exact deploy workflow also ran generic and TTS live contracts, and the deployment-witness ledger validated exact-run artifacts.

**Expected vs actual.** Expected: the live release pointer and critical assets correspond to the accepted candidate, and the live `/sw.js` digest matches that candidate. Actual: deploy run #47534508810 and ledger run #47540264600 succeeded for Product SHA `132dcbbe…`; the TTS contract checked live `/sw.js` against the candidate manifest. `sw.js:3` identifies `gb-v263-reader-w419-candidate-20261127`.

**Reproduction / primary references.** Open [Deploy to GitHub Pages run #47534508810](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47534508810), verify `head_sha=132dcbbe…`, and inspect the successful `Verify generic live release contract` and `Verify live TTS capability extension` jobs. Then inspect [Deployment Witness Ledger #47540264600](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47540264600), also with `head_sha=132dcbbe…`, for successful exact-run artifact validation. The Pages record was deployment `8311559457` for the same SHA and `https://gospod-bog.ru/`.

**Architecture / alternatives / regression risk.** Deployed static bytes and a client tab's active ServiceWorker controller, CacheStorage, and activation lifecycle are separate states. Treating the live byte contract as proof of every client's state would overclaim. The chosen evidence chain is stronger than relying on a deployment record alone, while avoiding an unnecessary SW change. No runtime regression was introduced because no runtime code changed. The raw JSON artifacts could not be downloaded locally due Azure blob EOF; the ledger's successful validation is available, but artifact digest values are not independently reproduced here.

### C2. Cache baseline metadata is stale at the anchor

**Root cause.** The baseline maintains both a production field and an expected candidate field, but the exact live deployment was not reconciled into the production field/prose. At `132dcbbe…`, `migration/sw-cache-version-baseline.json:6` says `currentDistProductionCacheVersion=gb-v201-reader-measure-premium-20261029`; line 7 expects v263, while line 8 still says v263 is “not deployed.” That conflicts with the exact live witness above.

**Expected vs actual.** Expected: if the field and prose describe current deployed state, they should agree with the exact live witness. Actual: the live contract verified v263 bytes, while the metadata still describes v201 as current and v263 as not deployed. This is a confirmed metadata drift at this anchor, not proof of a runtime cache defect.

**Reproduction.** From a checkout with the anchor available, run:

```sh
git show 132dcbbeae7bf5d3182d69a8594bd897cca673f6:sw.js | sed -n '3p'
git show 132dcbbeae7bf5d3182d69a8594bd897cca673f6:migration/sw-cache-version-baseline.json | sed -n '6,8p'
git show 132dcbbeae7bf5d3182d69a8594bd897cca673f6:scripts/sw-dist-readiness-audit.js | nl -ba | sed -n '105,116p'
```

Compare `sw.js:3` with baseline lines 6-8 and readiness-audit lines 107-115. The audit selects `currentExpectedCacheVersion || currentDistProductionCacheVersion` and checks the worker against that selected expected value. Because `currentExpectedCacheVersion` is v263, the check does not independently reconcile the stale production field with the completed live deployment. The successful readiness/deploy gate therefore does not refute the drift.

**Architecture / alternatives / regression risk.** Candidate expectation and observed production state are different facts and should not be collapsed. Updating the production field/prose is the likely metadata remedy only after a current exact-head release reconciliation. Changing the Service Worker to “fix” this metadata mismatch would be the wrong layer and could create a new cache generation without evidence. No baseline mutation was made; the later `main=642b615…` was not inspected, so current applicability remains unverified.

### C3. Source-identity gaps remain outside the existing resolver PR

**Root cause.** GitHub's `pull_request` event sets default `GITHUB_SHA` to the synthetic merge commit, while some workflows explicitly check out `pull_request.head.sha`. A report producer that reads `process.env.GITHUB_SHA` can therefore label an exact-head checkout with the merge SHA. Separately, `search-index-policy-inventory.js:224` reads `GITHUB_HEAD_SHA || GITHUB_SHA`; callers that omit `GITHUB_HEAD_SHA` leave the identity dependent on the event's default environment. See the [GitHub `pull_request` event documentation](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#pull_request) and [default environment variables](https://docs.github.com/en/actions/reference/workflows-and-actions/variables#default-environment-variables).

**Concrete callers at `132dcbbe…`.** Reproduce the source mapping without checking out or modifying another branch:

```sh
git show 132dcbbeae7bf5d3182d69a8594bd897cca673f6:.github/workflows/grok-hermeneutics-pilot.yml | nl -ba | sed -n '74,155p'
git show 132dcbbeae7bf5d3182d69a8594bd897cca673f6:scripts/reader-controls-a11y-browser-contract.mjs | nl -ba | sed -n '2290,2300p'
git show 132dcbbeae7bf5d3182d69a8594bd897cca673f6:.github/workflows/search-manifest-policy.yml | nl -ba | sed -n '116,166p;208,273p'
git show 132dcbbeae7bf5d3182d69a8594bd897cca673f6:.github/workflows/teen-series-release.yml | nl -ba | sed -n '53,90p'
git show 132dcbbeae7bf5d3182d69a8594bd897cca673f6:.github/workflows/route-registry-validators.yml | nl -ba | sed -n '224,232p'
git show 132dcbbeae7bf5d3182d69a8594bd897cca673f6:scripts/search-index-policy-inventory.js | nl -ba | sed -n '222,226p'
```

| Caller | Expected vs actual at the anchor | Source references and reproduction |
|---|---|---|
| Grok Reader Controls report | Expected report identity to match the exact PR-head checkout. `.github/workflows/grok-hermeneutics-pilot.yml:78` checks out the PR head; the grouped command at lines 148-152 invokes `reader-controls-a11y-browser-contract.mjs` without a `SOURCE_SHA`. The producer records `process.env.GITHUB_SHA` at `scripts/reader-controls-a11y-browser-contract.mjs:2295`. Other Grok steps set `SOURCE_SHA` for different producers; that does not scope to this grouped invocation. | Inspect the workflow checkout, the named browser-proof step, and the producer's report construction. No workflow or producer was changed. |
| Search Manifest inventory | Expected the inventory's `exactHead` to describe the exact checkout. The inventory runs at `.github/workflows/search-manifest-policy.yml:156` after exact-head checkout (`:118-121`), without `GITHUB_HEAD_SHA`. The later browser step has that variable at `:160-164`, but step-level env does not apply to the earlier inventory. The autofix path checks out the PR head at `:212-217` and runs inventory at `:264-270`, again without the mapping. | Inspect `scripts/search-index-policy-inventory.js:222-225` and the two workflow invocations. The artifact is uploaded by the workflow's inventory artifact step. |
| Teen Series inventory | Expected inventory metadata to match the exact PR-head checkout. The workflow checks out the PR head at `.github/workflows/teen-series-release.yml:54-57` and invokes inventory at `:83-88` without `GITHUB_HEAD_SHA`. | Compare the checkout, invocation, and producer fallback at `scripts/search-index-policy-inventory.js:224`. The output is not uploaded by this workflow, reducing external exposure but not changing the metadata behavior. |
| Route Registry inventory | The workflow maps `GITHUB_HEAD_SHA` from `pull_request.head.sha || github.sha` at `.github/workflows/route-registry-validators.yml:228-231`. | Consistent explicit mapping; no gap found at the anchor. |

**Existing fix lane / alternatives.** [PR #2419](https://github.com/FedorMilovanov/gb-is-my-strength/pull/2419) adds `scripts/lib/source-identity.mjs` and tests to resolve the checked-out `git rev-parse HEAD`, ignore reserved `GITHUB_SHA`, and reject a mismatching supplied `SOURCE_SHA`. That is preferable to manually relabeling GitHub's reserved default, but the current PR's changed-file list does not include the Grok caller/producer or Search Index inventory callers/producer. At an earlier head `336cb879…`, relevant target checks passed; the PR has since moved to `f5b36ef5…` and its exact-head status is reported below. This lane was not modified or continued without handoff.

**Regression risk.** Incorrect provenance can make a valid test artifact appear to attest to the wrong source tree. Conversely, applying a generic resolver without updating all callers may create an incomplete fix. This report only establishes gaps at `132dcbbe…`; it does not assert they remain on `642b615…`.

### C4. Pagefind same-URL freshness remains unresolved

`sw.js:185-194` implements a cache-first path for static Pagefind assets, selected at `sw.js:337-338`. The A07 Chromium witness tested offline bootstrap and previously visited Pagefind data, not freshness of a changed static asset at the same URL across Service Worker generations. It also did not inspect an active production tab's controller and CacheStorage.

**Expected vs actual.** No cross-generation same-URL lifecycle result was obtained. Therefore the freshness concern is an untested hypothesis, not a confirmed defect. The A07 witness did pass; see run #47534926156 below.

**Alternatives / regression risk.** The appropriate next step is a targeted Chromium lifecycle witness that updates the same static URL between SW generations and records request bytes, cache hits, controller version, and CacheStorage. Changing the handler to network-first without that evidence could regress offline behavior or add unnecessary network requests. No SW change was made.

## D. Verification evidence

Checks below are attributed to the exact tree/run that produced them. Historical green checks are not transferred to a newer SHA. “No Actions URL” means the command was run locally; it is not an omitted or implied workflow result.

| Exact command / workflow | Tested HEAD | Result and evidence | What it proves | What it does not prove |
|---|---|---|---|---|
| `node scripts/cache-bust.js` (read-only) | `132dcbbeae7bf5d3182d69a8594bd897cca673f6` | **PASS**; local command, no Actions URL | Asset revision synchronization check completed without repository mutation. | Does not test a production browser, active ServiceWorker, or Pagefind freshness. |
| `node scripts/repository-control-plane-audit.mjs --no-report` | `132dcbbeae7bf5d3182d69a8594bd897cca673f6` | **PASS**; local command, no Actions URL; reported 86 workflows, 158 npm scripts, 2193 local references, 18 governance docs, 7 privileged jobs | The repository control-plane audit completed on the anchored tree. | Not a full workflow execution, release proof, or current-`main` result. |
| `node scripts/check-workflows.js` | `132dcbbeae7bf5d3182d69a8594bd897cca673f6` | **PASS**; local command, no Actions URL | The repository's static workflow check completed on the anchor. | Does not prove every workflow path or external action runtime. |
| **Deploy to GitHub Pages**, run [#47534508810](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47534508810) | `132dcbbeae7bf5d3182d69a8594bd897cca673f6` | **PASS**; completed `success`; generic live contract and TTS live extension passed | Exact deploy source and the live release byte contract for that deployment. | Does not prove active client worker/cache state or every browser. |
| **Deployment Witness Ledger**, run [#47540264600](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47540264600) | `132dcbbeae7bf5d3182d69a8594bd897cca673f6` | **PASS**; completed `success`; exact-run generic/TTS artifacts validated | Ledger workflow accepted and validated its exact-run artifacts. | Raw JSON was not locally retrieved (Azure blob EOF); artifact digest values are not independently reproduced here. |
| **Deploy Candidate Contract**, run [#47534926156](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47534926156) | PR head `336cb879da2ffa0718400883de4925a8fdc3e995`; its base at the time was `132dcbbe…` | **PASS**; completed `success`; A07 Chromium offline/PWA witness | Candidate-browser evidence for the same SW/cache inputs; the ten-file candidate diff did not alter the SW, offline matrix, cache baseline, lockfile, or site/build inputs. | Not an exact-main-head run or production-attached browser; not same-URL Pagefind freshness or active production CacheStorage. |
| **Dependency Security**, run [#47466089294](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47466089294) | `7ca8145334a3e90644644016b7a88b2a87966981` | **PASS**; completed `success`; GitHub compare from that SHA to `132dcbbe…` found no changes to the dependency/security files examined | The security workflow passed at its exact SHA, and the compared security inputs were unchanged through the audit anchor. | Does not prove a scan on `132dcbbe…` or on the later `642b615…`. |
| PR #2419 exact-head checks, [PR #2419](https://github.com/FedorMilovanov/gb-is-my-strength/pull/2419) | Current observed head `f5b36ef5b40a1bf589fa67cb657a38618eb73d8b`; base `642b615fe0de2976af3238c75151c97799fd4426`; snapshot `2026-12-05T19:16:59Z` | **MIXED:** Reader Controls + real assets **FAIL** ([run #47551622672](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47551622672)). `interactive-audit`, `Build and audit production-like candidate`, source metadata, Site Menu, Hermenevtika, Home, `production-like-contract`, Gitleaks, guard, actionlint, exact pins, and metadata-SSOT closure **PASS**; canonical headline autofix **SKIPPED**. | Only the listed jobs on the exact PR head; earlier green results at `336cb879…` are not substituted. | Does not establish the cause of the Reader Controls failure; this report did not inspect its logs or modify that PR. |
| PR #2457 checks on pre-consolidation report head [#2457](https://github.com/FedorMilovanov/gb-is-my-strength/pull/2457) | `ceca74fd8a433e9fb024bc4542fccbb4fa8f3aab` | **PASS:** source metadata, Gitleaks, and guard; canonical headline autofix **SKIPPED**. Exact jobs: [source metadata](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47552678388/job/145775709278), [Gitleaks](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47552678519/job/145775709385), [guard](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47552678384/job/145775709335), [skip](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47552678388/job/145775710719). | These checks covered the first report-only commit. | They do not validate later path/content changes. |
| PR #2457 canonical-path consolidation checks [#2457](https://github.com/FedorMilovanov/gb-is-my-strength/pull/2457) | `48a3fd7f808ba82aadc3caa1d2a114a4b15057f3`; snapshot `2026-12-05T19:16:59Z` | **IN_PROGRESS:** Gitleaks **PENDING** ([run #47558592660](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47558592660)), guard **PENDING** ([run #47558616696](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47558616696)), source metadata **PENDING** ([run #47558592672](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47558592672)); canonical headline autofix **SKIPPED** in #47558592672. Run metadata confirmed the exact head SHA. | Status of the canonical-path commit on that exact SHA. | Does not validate any later report edit/commit; pending is not PASS. |
| `git diff --check HEAD` for this report update | Pre-commit base `48a3fd7f808ba82aadc3caa1d2a114a4b15057f3`; working-tree report change | **PASS** before staging; local command, no Actions URL. The post-commit `git show --check HEAD` result is recorded in the final handoff. No Product behavior checks are required by this Markdown-only diff. | Whitespace / patch integrity for the candidate report update. | Does not attest to Product behavior or make unrelated CI green. |

## E. Remaining work

### Confirmed blockers / missing evidence

1. **Newer Product `main`:** `642b615fe0de2976af3238c75151c97799fd4426` was current at preflight and remains outside this report's audited scope. Any claim that the source-identity gaps or baseline drift persist there requires targeted verification on that exact head.
2. **PR #2419 is a separate active lane:** at the `2026-12-05T19:16:59Z` snapshot its head was `f5b36ef5…`; Reader Controls + real-assets failed, while `interactive-audit` and the other listed checks passed. The failure cause was not investigated here. No handoff was provided, so do not edit or continue that PR.
3. **Baseline reconciliation:** the v201/v263 production metadata conflict is confirmed at `132dcbbe…`; its current status and any metadata repair require an exact current release witness and release-owner decision.
4. **Client runtime state:** no production-client observation of active controller, CacheStorage, or cross-generation cache cleanup was obtained.
5. **Pagefind freshness:** the same static URL has not been tested across SW generations; this remains a hypothesis.
6. **Artifact availability:** raw generic/TTS live JSON was not locally captured because artifact downloads ended with Azure blob EOF; the exact-run ledger passed, but local digest review remains unavailable.
7. **This report PR:** final-head CI must cover the consolidated report commit. Do not treat checks from `ceca74f…` as evidence for the updated head. The PR remains Draft until owner acceptance; this agent did not merge it.

### Conditions for further closure

- If the owner wants the product metadata reconciled, first verify the exact current `main` release and live witness; then make a separately scoped, owner-approved change with checks on that change's exact head.
- If the provenance fix is to be accepted, wait for PR #2419's exact-head checks and separately decide whether the uncovered Grok/Search Index callers are in scope. Do not copy or duplicate its implementation.
- To test Pagefind, add/run a targeted lifecycle witness that mutates a static URL across SW generations and records browser/cache state; do not change cache strategy based only on the offline bootstrap witness.
- For this report lane, verify PR #2457 points to the pushed final report commit and inspect its exact-head checks. Merge and production remain owner-controlled.

## F. Self-assessment

- **Independently completed:** anchored evidence synthesis, correction of prior release/SW interpretations, source-to-workflow identity mapping, and consolidation into the required GB report path. No full repository audit was repeated.
- **Independently verified:** remote identity, active branch/PR, exact main/base/head metadata, no canonical-path collision on current main, relevant open-PR file lists, and exact run head/conclusion metadata via GitHub. Static source references were read from the exact `132dcbbe…` tree.
- **Self-verified:** the report's local diff/whitespace integrity is checked as stated in the handoff; previously run read-only repository checks are listed with their exact anchor.
- **Proposed, not performed:** current-main retest of the findings, baseline metadata reconciliation, a Pagefind lifecycle test, or changes to any source/workflow.
- **Performed by other workflows/lanes:** deployment/live contracts, deployment ledger, A07 candidate-browser witness, dependency-security run, and PR #2419 implementation/checks. They are cited as external evidence, not claimed as this lane's code or test execution.
- **Assessment:** the concrete contribution is a bounded, reproducible evidence report with corrected evidence boundaries and explicit unknowns. It is not a Product fix, not proof of active client cache behavior, and not a terminal resolution of the remaining hypotheses.
