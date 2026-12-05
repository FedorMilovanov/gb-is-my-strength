# A01 — ATLAS-A01 — Maps Runtime investigation of PR #2454

## A. Identity and ownership

- **Agent slot / call sign:** A01 / ATLAS-A01.
- **Assigned specialization:** Maps Runtime (A01).
- **Repository:** `FedorMilovanov/gb-is-my-strength` (`origin` = `https://github.com/FedorMilovanov/gb-is-my-strength.git`). This is the only repository changed for this delivery.
- **Delivery branch:** `arena/e2e30cda-gb-is-my-strength`, the active Arena-assigned branch. No branch switch, rename, or competing lane was made.
- **Delivery PR:** report-only Draft PR **#2460**: <https://github.com/FedorMilovanov/gb-is-my-strength/pull/2460>. Its exact current/final head SHA is exposed in the PR metadata; the initial report commit is `0582565` (the report is subsequently amended to record this PR URL). The audited product PR is **#2454**: <https://github.com/FedorMilovanov/gb-is-my-strength/pull/2454>.
- **Product PR exact head researched:** `dd86e9c1d44e387a9c41a4c0978f2c8df67f7186`. This is the findings' evidence anchor and is distinct from the delivery PR head.
- **PR #2454 declared base/rollback SHA:** `4d7e4ee23777ea5da37dbfa1ac34497d80d59b8e` (from its PR description). The earlier Arena checkout/base was `132dcbbeae7bf5d3182d69a8594bd897cca673f6`.
- **GB main at delivery preflight:** `642b615fe0de2976af3238c75151c97799fd4426`.
- **Ownership:** this is independent read-only investigation and reporting. PR #2454 and its implementation belong to its existing author; I did not take ownership of, modify, or continue that lane.
- **Preflight:** confirmed clean working tree and assigned branch before this report change. Open map-related PRs were inspected. #2454 (shared MapEngine + Ishod/Avraam adapters), #2448 (Atlas coordinate authority/sheet pipeline), and #2445 (Avraam route/content/index) are active adjacent work. This report adds only a separately owned cohort Markdown file; it does not edit their files. The current operational `AGENTS.md`, `AGENTS-REFERENCE.md`, `docs/WORK_MODES.md`, `docs/LANE_LOCK_POLICY.md`, and `docs/AGENT_PUSH_MODEL.md` were read before writing. The report is a bounded FAST docs-only delivery; required checks are whitespace/link/path review and the PR's applicable Shared Files Guard, not map/browser suites.

## B. Assignment and actual work

**Assignment:** continue the already-started independent audit of PR #2454 and deliver the verified findings; do not restart the broad audit or modify product code.

**Personally investigated:** MapEngine non-point routing and base-map readiness, Ishod Pihahiroth capability fallback, corridor pointer interaction, Timeline stage mapping, no-JS Ishod projection, route ownership, relevant exact-head CI results, and related Research/Product authority projections. Findings below distinguish source facts, CI evidence, reviewer claims, and untested hypotheses.

**Implemented or corrected:** no product implementation. The only persistent change in this lane is this evidence report. No new test suite, code fix, registry change, production deployment, or merge was made.

**Changed file:** `audit/arena-cohort/2026-12-05/A01-ATLAS-A01.md`.

**Deliberately left unchanged:** all product sources and PR #2454's branch; CI workflows; other agents' branches/PRs; main; AuditRepo. The reviewed lane is owned elsewhere, and the reported issues need targeted negative browser tests and/or owner decisions before they are repair-ready.

### Findings and root-cause analysis

#### A01-F1 — Missing `uncertainty` capability does not fail closed (source-confirmed conditional failure mode)

**Sources:** [IshodMap.astro at audited head](https://github.com/FedorMilovanov/gb-is-my-strength/blob/dd86e9c1d44e387a9c41a4c0978f2c8df67f7186/src/components/karty/ishod/IshodMap.astro), [MapEngine at audited head](https://github.com/FedorMilovanov/gb-is-my-strength/blob/dd86e9c1d44e387a9c41a4c0978f2c8df67f7186/karty/_engine/map-engine.js), [Pihahiroth browser contract](https://github.com/FedorMilovanov/gb-is-my-strength/blob/dd86e9c1d44e387a9c41a4c0978f2c8df67f7186/scripts/pihahiroth-uncertainty-browser-contract.mjs).

The Ishod adapter returns the unmodified route when `uncertainty` capability is absent. Its `afterCreate` guard skips corridor creation, but it does not prevent `createMap` from consuming the raw route. In the PR snapshot, Pihahiroth's raw route point is `x: 360, y: 970, stage: 1`; the point remains renderable to shared MapEngine consumers. A missing capability can therefore leave the historical point available to marker/minimap/camera consumers rather than withholding the affected dossier or presenting a recovery state.

**Reproduction:** remove/omit `uncertainty` from the Ishod runtime capability payload and evaluate the adapter's transform; the returned route retains Pihahiroth's raw x/y. Apply the shared `hasRenderablePoint` predicate to that route: the raw point passes. This is a source-level, conditional scenario, not a reproduction against the current valid route in a browser.

**Expected:** a required capability missing should prevent the map from mounting the affected representation, or fail visibly into recovery; a guard that only suppresses corridor drawing is insufficient if raw data still feeds spatial consumers. **Actual:** the adapter returns the route unchanged and permits normal map creation. The current valid route has the required capability and its positive-path witness passes.

**Alternative considered:** classify the current route as broken. Rejected: present source data carries the capability and successful CI validates the authority-present path. Finding is narrowly a fail-open boundary for malformed/incomplete input. The suitable next step is an explicit negative contract asserting rejection before `createMap` plus a user-visible fallback, not a speculative product patch in another owner's PR.

**Risk/side effects:** fail-closed handling could hide the whole map when only an optional projection is absent; the adapter must decide whether `uncertainty` is truly required or whether a safe fallback projection exists. That policy is not established by the current positive witness.

#### A01-F2 — Map `ready` is decoupled from base geography load (source-confirmed conditional failure mode)

**Source:** [MapEngine at audited head](https://github.com/FedorMilovanov/gb-is-my-strength/blob/dd86e9c1d44e387a9c41a4c0978f2c8df67f7186/karty/_engine/map-engine.js).

The base SVG fetch is detached from the synchronous map mount path. The reviewed loader does not check `response.ok`; missing SVG root is silently skipped. `mountRoute()` can mark the stage ready after `createMap`/`afterCreate` without awaiting the geography insertion. On a 404, HTML response, or malformed SVG, readiness can therefore describe a mounted route without its base geography, and no explicit asset failure state is guaranteed by this path.

**Reproduction procedure:** serve a valid route with `baseGeoUrl` returning 404, HTML, or SVG without the expected root; observe whether the map stage reaches `ready` before/without usable geography. This exact negative browser procedure was **not run** in this investigation. Positive-path CI checks did load geography.

**Expected:** base geography is either present before `ready`, or its failure produces a visible/retryable error state. **Actual source behavior:** asynchronous fetch is not a readiness prerequisite and malformed/missing root is not surfaced as a mount failure.

**Alternative considered:** infer an active production outage from source. Rejected: the positive route/browser checks passed, and no live deployment was inspected. This is conditional asset-failure risk only.

**Risk/side effects:** making all geography failures fatal may unnecessarily prevent an otherwise useful route view; error policy should match the route's progressive-enhancement contract.

#### A01-F3 — Corridor `pointerdown` can bypass the map's pan initializer (interaction hypothesis)

**Sources:** [IshodMap.astro at audited head](https://github.com/FedorMilovanov/gb-is-my-strength/blob/dd86e9c1d44e387a9c41a4c0978f2c8df67f7186/src/components/karty/ishod/IshodMap.astro), [MapEngine at audited head](https://github.com/FedorMilovanov/gb-is-my-strength/blob/dd86e9c1d44e387a9c41a4c0978f2c8df67f7186/karty/_engine/map-engine.js).

The corridor path stops propagation of `pointerdown`, while the MapEngine pan initializer is attached to the canvas and creates its drag state there. A drag initiated over a corridor may therefore not enter map pan. CI confirms corridor click behavior, not drag behavior. This is a source-derived interaction risk, **not a browser-reproduced defect**.

**Next discriminating test:** use pointer down/move/up beginning inside a rendered corridor; verify the map viewBox moves and dossier activation does not fire on the completed drag. If the corridor is intentionally an exclusive click target, document that interaction and provide an alternate pan gesture.

#### A01-F4 — Timeline event lookup conflates entries sharing `stage` (source/data risk; user impact unproven)

Timeline lookup chooses a place by stage rather than a stable event/place identity; active-state synchronization also compares stage only. Census of the 10 route files with Timeline found 91 entries; 24 stage-groups contain multiple entries (69 entries in those repeated-stage groups). Examples from the source comparison: Revelation's eight `stage:0` events resolve to the first place for stage 0; in Ishod, multiple distinct events at stage 3 resolve to the same stage place. In `shoftim`, stage 5's Eli/Samuel entries had no corresponding renderable point in the reviewed route data.

**Important limitation:** the Timeline controls/classes were hidden by the CSS in the audited snapshot. Thus the data/lookup ambiguity is verified, but current reader reachability and actual visible misnavigation are not. Do not treat this as an established public-facing defect until visibility/ownership is resolved. Existing auditor note W87 about a sea-crossing transition mapping to Etham is treated as an auditor-reported scenario, not independently browser-verified here.

**Suitable direction:** if Timeline is intended to be reader-facing, use stable event identity with explicit place association and define behavior for events without a renderable point. Avoid inferring identity from a shared ordinal stage.

#### A01-F5 — Positive Pihahiroth witness is real, but narrower than the failure-mode concerns

The production-like Pihahiroth uncertainty release workflow ran for a `pull_request` event on the audited head and passed. Its witness covers the valid authority-present route, the non-point corridor, click/dossier navigation, no-JS projection and the expected camera behavior. This disproves the assertion that this positive witness never ran for PR #2454. It does not cover missing `uncertainty`, base-SVG failure, or dragging from a corridor. The claimed total of 174 browser checks in review W82 was not independently counted from logs.

#### A01-F6 — Static and live Ishod projections have different policy scope (confirmed source difference; owner decision needed)

[Static projection](https://github.com/FedorMilovanov/gb-is-my-strength/blob/dd86e9c1d44e387a9c41a4c0978f2c8df67f7186/src/components/karty/ishod/IshodStaticProjection.astro) applies its `forbiddenRuntimeClaims` filter across fields of all places; the live adapter applies Pihahiroth authority specifically to Pihahiroth. Static Ishod text projection is imported in a screen-reader section, and [shared fallback styles](https://github.com/FedorMilovanov/gb-is-my-strength/blob/dd86e9c1d44e387a9c41a4c0978f2c8df67f7186/src/components/karty/_shared/MapRuntimeFallbackStyles.astro) expose text fallback when JavaScript is unavailable. Source wiring exists; browser parity was not tested here. The global-vs-place-specific difference may remove Sinai text as well; whether this is an intended global restriction requires an owner decision.

#### A01-F7 — Authority provenance mismatches are not automatically product defects

Read-only Research/Product comparison established that Research authority commit `bd1617782796dc9a56b2791b3d07351dc42a245e` records `defaultCandidate: PH-CAND-BALLAH` and `defaultCandidateIsCertain: false`, while Product authority does not project those fields. Product's `researchRegistrySnapshot` points to `a0bc169f735444da661a9a7348c99e467a715991`; the research root registry appears in later commit `b1bf88e653245155b8d6d3f04c99217b126e9a86`. These are provenance/projection facts requiring owner intent, not an established runtime error.

Live corridor validation checks the source-ID array length (at least five); release contract checks IDs against the expected PH-S01…PH-S09 set. The data inspected was valid; uniqueness and parity with the print adapter were not established. A referenced print adapter path was not found in the snapshot, so no parity claim is made.

#### A01-F8 — Non-live coordinate families and routes were excluded from active-runtime defect claims

Source inspection found `nachalo` coordinate-space resolution fails its camera contract and `urheimat` lacks camera fields, but those routes are not current active public MapRuntime surfaces. Shvatim's Astro page is `KartyHoldingPage` placeholder; its reviewed production-dist snapshot `karty/shvatim/index.html` had a temporary noindex visual-audit placeholder even though the ownership registry marks `/karty/shvatim/` Astro-owned `production-dist`. Source evidence cannot establish which bytes are currently deployed. Consequently, neither was reported as a live MapEngine outage.

### C. Engineering and research quality

- **Approach:** exact-commit source inspection plus targeted route-data census and exact-head CI/status inspection. No code changes were made to avoid crossing the existing Maps Runtime lane owner.
- **Primary evidence hierarchy:** PR #2454 source at `dd86e9c…`; route JSON and route-ownership sources at that snapshot; run/check metadata tied to the same SHA; reviewer statements kept explicitly separate from independent source confirmation.
- **Reproducibility:** source lookup can be repeated at the pinned GitHub blob URLs above. Timeline counts can be rederived by grouping every timeline record by `stage` across the 10 route JSON files. Capability fail-open can be checked by removing `uncertainty`, evaluating adapter transformation and applying the shared renderable-point predicate. Base geography and corridor drag need browser-level negative witnesses to move beyond source risk.
- **Alternatives:** no speculative fix was applied. Each finding is kept at the narrowest status justified by evidence. A positive witness is not treated as proof of negative error handling; source-level possibility is not described as live breakage.
- **Potential regressions:** fail-closed map bootstrap could suppress useful maps; waiting for basemap could delay readiness; pointer propagation changes can break corridor click/dossier activation; stable Timeline identity requires route-data/schema and accessibility decisions; changing static claim filtering can alter no-JS/screen-reader facts. These require tests and owner review.
- **Contributions by others:** PR #2454 implementation, CI workflows, and auditor comments are authored by others. I independently reviewed source and run metadata and did not implement those changes.

### D. Verification evidence

All product evidence below is explicitly pinned to PR #2454 head `dd86e9c1d44e387a9c41a4c0978f2c8df67f7186`; it is not evidence for this report-only PR's later head.

| Check / command | Exact tested SHA | Result and link | What it proves | Does not prove |
|---|---|---|---|---|
| `node scripts/avraam-map-audit.js` (targeted local snapshot audit; recorded result 57/57) | `dd86e9c…` snapshot | **PASS**, 57/57 | The audited Avraam-specific invariant set passed against snapshot source. | Ishod failure modes, live production, or browser UX outside covered assertions. |
| `node scripts/map-engine-p0-regression-test.js` | `dd86e9c…` snapshot | **PASS** | Existing P0 MapEngine regression contract passed for the tested source. | Missing capability, base geography negative response, or corridor drag unless explicitly covered (not shown in the reviewed witness). |
| `node --check karty/_engine/map-engine.js` and `node --check scripts/map-engine-correctness-browser-test.mjs` | `dd86e9c…` snapshot | **PASS** | JavaScript syntax parses. | Runtime behavior or browser rendering. |
| Capability source contract (local) | `dd86e9c…` snapshot | **FAIL**: expected `0.60.0`, source reports `0.61.0`. A temporary diagnostic copy with the stale expectation updated passed; repository files were not changed. | Exposes stale test expectation and confirms the diagnostic assertion mismatch. | Product runtime defect; the diagnostic copy is not a repository check or fix. |
| Map archaeology projection contract (local) | `dd86e9c…` snapshot | **FAIL** on stale engine-version assertions; diagnostic copy with version assertions updated passed (`avraamPlaces:9`, `runtimeScopes:13`, `runtimeCards:13`, `sources:40`). | Separates stale test-version pin from its remaining projection assertions. | That the original test passes or that all archaeology semantics are correct. |
| [Pihahiroth uncertainty release, run 47538792237](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47538792237) | `dd86e9c…` | **PASS**, `pull_request` event | Production-like positive-path desktop/mobile and no-JS witness for valid Ishod authority/corridor behavior. | Missing `uncertainty`, basemap error, corridor drag, live deployment. |
| [Route Registry Validators, run 47538792224](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47538792224) | `dd86e9c…` | **PASS**; public-surface Chromium matrix and Chromium/WebKit touch/scroll jobs passed | Registered-route checks and covered production-like public-surface browser paths. | All route families, all failure modes, or every check on the PR. |
| [Map Keyboard Contract, run 47538792316](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47538792316) | `dd86e9c…` | **FAIL** overall. `source-contract` failed; Authored route geometry Chromium/WebKit/Firefox failed; panel viewport Chromium/WebKit and `chromium-contract` passed. | Exact-head CI contains concrete failures and passes on distinct jobs. | The precise failure cause: raw logs/artifacts were unavailable (EOF in earlier log retrieval). No unlogged causal claim is made. |
| [Map Archaeology Projection, run 47538792304](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47538792304) | `dd86e9c…` | **FAIL** overall: `contract` failed; direct-projection lifecycle Chromium/Firefox/WebKit passed. | Separates failing contract from successful browser lifecycle jobs. | Why the contract failed beyond the stale-version evidence reproduced locally; no other cause is inferred. |
| [Shared Files Guard, PR run 47539712570](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47539712570) and [push run 47538787214](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47538787214) | `dd86e9c…` | **FAIL** | Guard failed on exact-head workflow runs. | Exact guard cause; logs were unavailable. PR #2445 also touches `src/components/karty/avraam/AvraamMap.astro`, an overlap visible from changed-file lists, but no guard-log cause is asserted. |
| Source lookup / route JSON Timeline census / `hasRenderablePoint` evaluation | `dd86e9c…` snapshot | **PASS as source inspection**: 10 maps, 91 records, 24 repeated-stage groups / 69 records; raw Pihahiroth point remained renderable in the no-capability transform. | Data shape and source mechanisms as present in snapshot. | Browser visibility, user impact, or production behavior. |
| Negative browser tests for missing capability, base SVG failure, drag from corridor | — | **SKIP / NOT RUN** | Nothing; explicitly absent. | These hypotheses remain unverified in browser. |
| Live deployment check / Actions artifact review | — | **NOT RUN / UNAVAILABLE** | No production claim. | Current deployed bytes or screenshots. |

**Log limitation:** exact job logs and artifacts for failures were not obtained; previous `gh run view … --log` calls returned EOF. The exact CI conclusions above come from GitHub run/check metadata. Do not infer specific causes for `contract`, `source-contract`, geometry browser failures or guard failures beyond the independently reproduced stale-version assertion and visible PR overlap.

### E. Remaining work

1. Add a negative browser test that removes the required `uncertainty` capability and asserts either pre-mount rejection with a visible fallback or a documented safe alternative; confirm no marker/minimap/camera consumer sees the raw Pihahiroth point.
2. Add a base geography test for 404, non-SVG HTML, and malformed/no-root SVG. Define whether the intended state is failure, retry, or explicitly geography-free readiness.
3. Add a pointer test that starts drag inside corridor geometry and verifies both map pan and non-activation semantics.
4. Resolve whether Timeline is meant to be exposed. If yes, give events stable identities and explicit place associations; test repeated stages and no-point events with keyboard and pointer.
5. Ask the Product/Research owner whether Ballah default-candidate certainty should be projected, and whether static Ishod's global forbidden-claims filter is intended to affect non-Pihahiroth places.
6. Recover Actions logs for the exact failed jobs if GitHub artifact access becomes available; determine exact geometry/guard failure causes rather than guessing.
7. Do not claim completion of the product issue until the negative witnesses run on the repaired/accepted exact head and applicable CI passes. The investigation/report lane is complete once this report is pushed and its Draft PR head/checks are verified.

### F. Self-assessment

- **Independently completed:** targeted Maps Runtime source investigation, Timeline census, route-ownership narrowing, provenance comparison, separation of owner/auditor assertions from source facts, and this report.
- **Independently verified:** stale `0.60.0` test expectation against `0.61.0` source; positive Pihahiroth release workflow's event/head/result; relevant exact-head job conclusions; source-level capability and readiness mechanisms.
- **Self-verified only (no negative browser witness):** missing-capability point preservation, base-geography readiness race/failure mode, corridor drag propagation, and Timeline identity misrouting. These are labeled conditional or hypotheses accordingly.
- **Proposed, not implemented:** negative tests and owner decisions in §E.
- **Performed by another owner/agents:** PR #2454 product changes and CI workflows. Their implementation is not claimed as my contribution.
- **Assessment:** useful independent triage and source-grounded report, but not a product fix, not a production audit, and not sufficient to close the conditional failure-mode questions. The failed CI logs remain a material limitation.
