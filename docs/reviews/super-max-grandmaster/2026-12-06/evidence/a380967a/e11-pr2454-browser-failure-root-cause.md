# E11 — #2454 authored-route browser failures stop at stale version assertion

## Exact evidence

PR #2454 is still OPEN at `dd86e9c1d44e387a9c41a4c0978f2c8df67f7186` (checked 2026-12-06). Its failing authored-route jobs are run `47538792316`; the failed step in Chromium, WebKit, and Firefox is `Verify authored and fallback route geometry`.

Read the exact-head sources (fetched by commit SHA without checking out or editing the PR):

- `scripts/map-authored-paths-browser-test.js` obtains `window.MapEngine.version` immediately after page load, then asserts `report.engineVersion === '0.60.0'` before collecting fallback geometry or mounting the authored Avraam fixture.
- `karty/_engine/map-engine.js` at that same PR head exports version `0.61.0` (build date `2026-12-05`).
- `scripts/map-capabilities-contract-test.js` also starts with `assert.equal(MapEngine.version, '0.60.0', ...)`, while exact-head engine is `0.61.0`.

Therefore the browser jobs' observed failure is explained by a deterministic stale version assertion, shared across all three browser engines. The browser jobs **do not reach their geometry assertions** at this exact head. This supersedes E7's earlier phrasing that stale version was only a plausible common cause. It does not establish whether the geometry assertions pass once the expectation is corrected.

The `.github` source-contract annotations also correspond to contract files whose stale v0.60 assumptions were already identified in E7. The #2454 `contract` run is reported by GitHub as failing `Validate direct engine projection contract`; however its actual script output was not retrievable, so do not claim the same specific assertion without seeing that script's failing line. Guard failures remain separate ownership/shared-file conflicts, including `AvraamMap.astro` collision with active #2445.

## Scope

This is a verified test-contract/version drift, not proof that the 15 authored paths render correctly. The narrow proposal in `fix-d-map2454-version-contracts.patch` remains appropriate for updating version/date expectations without weakening route geometry assertions. The protected workflow expectation still needs its owning workflow lane. No PR files were edited here. Local browser reruns were not performed (Node available is below repository minimum and dependencies are absent).
