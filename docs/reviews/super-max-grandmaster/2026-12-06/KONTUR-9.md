# Super Max Grandmaster — independent engineering intake

## Identity and evidence boundary

- **Candidate ID:** KONTUR-9 (the call sign used in this session).
- **Model:** no model identifier is exposed to me; I will not guess or claim one. Arena Agent Mode may use different models.
- **Repository:** `FedorMilovanov/gb-is-my-strength` only.
- **Source/base SHA checked:** `3f8f9d9d091c2ecb4b19b3f9bef77004a14c74bb`.
- **Checked HEAD:** `3f8f9d9d091c2ecb4b19b3f9bef77004a14c74bb` (`arena/92044a4b-gb-is-my-strength`).
- **Evidence produced:** local source/test inspection and disposable `/tmp` prototypes. No product source, tests, data, workflow, production file, or another candidate's branch was changed. No result below is claimed as a committed product fix.
- **Publication note:** the Arena branch for this session is `arena/92044a4b-gb-is-my-strength`; the requested text also named `arena/a380967a-gb-is-my-strength`. I did not switch branches. Work and publication stay on the Arena-assigned current branch.

## Repository and PR scope inspected

Read `AGENTS.md`, `AGENTS-REFERENCE.md`, `.github/CODEOWNERS`, `docs/WORK_MODES.md`, `docs/LANE_LOCK_POLICY.md`, `docs/READER-PLATFORM-ARCHITECTURE-2026-07-21.md`, `docs/GENEALOGY-DEVELOPMENT.md`, `docs/GENEALOGY-ARCHITECTURE-2026-06-19.md`, `docs/MAPS-ARCHITECTURE.md`, and `docs/MAPS-FLAGSHIP-ARCHITECTURE-2026-06-18.md`. Inspected source, data, targeted tests, workflows and GitHub PR metadata/check rollups. Exact-head PR/run references below are GitHub evidence, not runs executed in this environment.

At the checked main SHA, 27 PRs were open. Each PR head had at least one commit not in main; no current PR tip was fully absorbed by main at the commit-ancestry level. This does not prove every hunk is unique or non-overlapping.

| PR | Ahead / behind current main | Observed current head status |
|---|---:|---|
| #2467 | 10 / 1 | No recorded failure; protected governance paths, Draft |
| #2466 | 2 / 1 | No recorded failure; A08 report only, Draft |
| #2465 | 4 / 0 | 22 PASS, 4 SKIP; CLEAN, Draft |
| #2464 | 3 / 0 | 37 PASS, 1 FAIL (`guard`); BLOCKED, Draft |
| #2463 | 8 / 2 | No recorded failure; A06 report only, Draft |
| #2462 | 4 / 2 | Some checks cancelled; A03 evidence report, Draft |
| #2461 | 4 / 2 | No recorded failure; A04 report only, Draft |
| #2460 | 2 / 2 | No recorded failure; A01 report only, Draft |
| #2459 | 11 / 2 | No recorded failure; includes Scripture-index contract change, Draft |
| #2458 | 4 / 2 | No recorded failure; Abraham chronology/source registry, Draft |
| #2456 | 6 / 0 | 8 PASS, 1 FAIL (`Build and audit curated projection`), Draft |
| #2454 | 14 / 2 | 33 PASS, 7 FAIL, 3 CANCELLED, Draft |
| #2453 | 1 / 1 | 2 FAIL and cancelled checks, Draft |
| #2452 | 3 / 4 | No recorded failure; etymology dedup, Draft |
| #2451 | 12 / 0 | 52 PASS, 1 FAIL (Reader Controls/real-asset browser job), Draft |
| #2450 | 5 / 2 | 16 PASS, 1 FAIL (`guard`), 1 CANCELLED; 21-file diff, Draft |
| #2448 | 4 / 5 | 9 PASS; behind main, Draft |
| #2447 | 3 / 4 | 1 FAIL (production-like candidate), Draft |
| #2446 | 2 / 6 | No recorded failure; Atlas docs only, ready-for-review but behind |
| #2445 | 4 / 6 | No checks recorded on current head |
| #2444 | 2 / 4 | 1 FAIL (`guard`), marked ready |
| #2443 | 3 / 6 | 1 FAIL (`guard`), marked ready |
| #2419 | 2 / 1 | 1 FAIL (Reader Controls/real-assets browser job), Draft |
| #2409 | 48 / 59 | No failure in displayed rollup; research/docs PR far behind |
| #2404 | 1 / 888 | 1 FAIL (`guard`), Dependabot |
| #2403 | 1 / 888 | 2 FAIL, Dependabot |
| #2402 | 1 / 888 | 19 FAIL, Dependabot bundle |

### Relevant ownership and sequencing evidence

- **#2451 ↔ #2464:** both touch `sw.js` and `src/lib/asset-version.js`. Exact #2464 head `be95178fef369e1e8464f8a5012512a74e72805c` failed Shared Files Guard in run [47571951678](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47571951678). The failure is a real ownership collision with the earlier #2451, not permission to bypass the guard. #2464 production-like build passed in [47571951563](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47571951563).
- **#2450 ↔ #2447:** both touch `docs/GENEALOGY-DEVELOPMENT.md` and `scripts/genealogy-publishable-runtime-contract.mjs`; the edits encode competing topology decisions. #2450 also touches Reader projection/export/runtime files, so it is not a genealogy-data-only patch.
- **#2445 ↔ #2454:** both touch `src/components/karty/avraam/AvraamMap.astro`; #2454 has seven exact-head failures and needs source/contract/browser review, not a blanket green claim.
- **#2456:** exact run [47576945966](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47576945966) failed at “Build curated publishable projection”. The relation-type guard correctly rejects the current Rahab/Salmon projection; it is intentionally dependent on source correction, not a reason to weaken the invariant.
- **#2451:** exact head `2d797b7bd4606876d2ec33acfbf99de877071d2f`; its single failing check is `Chromium + Firefox + WebKit Reader controls and real-asset contracts` (run [47576442279](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47576442279)). I did not independently reproduce this browser failure; it remains FAIL.
- **#2465:** exact head `1eaa2a93c8506b0a1c12d704572a587cc956b3f6`, `CLEAN`, 22 successful active checks per PR rollup. It is the strongest current technical candidate, still Draft and not merged.
- No check result was moved between SHAs. PRs behind main require a current merge/admission run after synchronization. `SKIPPED`, `CANCELLED`, and missing runs are not treated as PASS.

## Confirmed findings and local experiments

### 1. Genealogy: incompatible parent and spouse on the same pair

**Confirmed current-main defect.**

- Source: `data/genealogy/genealogy.json`; projection builder: `scripts/genealogy-build/lib/publishable-projection.mjs:196-216, 239-265`; runtime: `src/components/genealogy/publishableAdapter.mjs:152-175`.
- Current `data/genealogy/v2/publishable/relations.json` contains Rahab→Salmon as `parent/mother` and the same unordered pair as `spouse`.
- Root cause: parent and spouse relations are constructed and validated in separate type spaces. The existing publishable audit keys relations by kind/role and the runtime parity contract checks fields against the same source corpus; neither asserts that a pair cannot simultaneously be biological parent and spouse.
- Existing checks still passed: `node scripts/genealogy-v2-publishable-audit.mjs` (154 persons / 181 relations) and `node scripts/genealogy-publishable-runtime-contract.mjs`.
- Local negative/repair prototype: the exact `findCrossTypePairConflicts`/`assertNoCrossTypePairs` module from PR #2456 rejects current main with `rahab--jos-2-1|salmon--rut-4-20`; it rejects an injected synthetic parent+spouse pair regardless of direction; it accepts the exact proposed 181-relation projection from PR #2450 with zero conflicts. Correction is to remove the false mother edge while retaining the marriage and Rahab→Boaz.
- Regression/integration status: prototype only; no product file changed. The data correction is in active PR #2450; guard/test is in active PR #2456. Neither is attributed to this report.

### 2. Genealogy: textual lineage materialized as immediate fatherhood

**Confirmed semantic defect in the active #2450 projection and current runtime policy.**

- Exact relation in #2450 head `430e55722193e1c7364521f9f554df9a1a338342`: Jehoram→Uzziah has `kind: parent`, `role: father`, `assertion: explicit-genealogical-text`, `refs: [Мф 1:8]`. Its own note explicitly says that a textual genealogical step does not prove immediate fatherhood when generations may be skipped.
- `src/components/genealogy/publishableAdapter.mjs:152-164` materializes every admitted `kind: parent` relation into `Person.father`/`mother` without conditioning on the assertion's immediate-parent semantics.
- Executed the real adapter against the exact #2450 persons/relations in a temporary directory: Uzziah's runtime `father` becomes `joram`.
- Cross-checked against the repository's pinned `data/bible/public-domain-russyn.json`: Matthew 1:8 gives the genealogy step; 2 Kings 14:21 and 15:1 identify Amaziah as Azariah/Uzziah's father. This is not a claim that Matthew's genealogy is wrong; it shows that the model/UI overstates a textual ancestor step as direct fatherhood.
- Disposable correction prototype excludes this edge from parent topology and keeps it as a separately labelled non-topological `genealogical-step`, preserving endpoints and textual evidence. The corrected adapter no longer asserts Uzziah.father=Joram. This is a prototype, not a committed type/UI implementation.
- Existing regression risk: tests verify edge counts, evidence shape, and runtime adaptation, but do not reject the contradiction between “not immediate fatherhood” in the annotation and `role: father` in the projected topology.

### 3. Atlas: unresolved Pihahiroth coordinate leaks into runtime geometry

**Confirmed current-main defect.**

- Authority: `karty/ishod/pihahiroth-authority.json` says `exactCoordinateStatus: UNRESOLVED`, `renderSinglePoint: false`, 3 schematic corridors, 0 authoritative points.
- Route still has a point at `karty/ishod/route.json:161-194`, `(360,970)`. Current `src/components/karty/ishod/IshodMap.astro:140-160` adapts content and sets `place.stage = null` but leaves `x/y` intact.
- `karty/_engine/map-engine.js:356-369` computes story viewport from every story place with numeric `x/y`, without considering point authority.
- Reproduction on actual route: current `MapEngine.getStoryViewport(route,'departure')` returns `[285,925,422.5]`; removing the unresolved point from the candidate geometry yields `[270,910,420]`.
- The current `node scripts/pihahiroth-uncertainty-release-contract.mjs` passes and reports 0 authoritative points, demonstrating a coverage gap: it verifies the authority record, not that runtime geometry excludes its coordinate.
- Loaded #2454's exact candidate `map-engine.js` and `IshodMap.astro` into `/tmp`, not the checkout. The candidate marks `renderSinglePoint:false`, deletes x/y, and filters non-point places; its `getStoryViewport` produces `[270,910,420]`. This proves the targeted correction in isolation; it does not make #2454 merge-ready, since its exact head currently has seven failures.
- Candidate/prototype only; no Product files changed. Browser-level proof was not run here.

### 4. Atlas: fabricated scale when calibration is absent

**Confirmed current engine behaviour; geographic impact is inferred from authored route metadata.**

- `karty/_engine/map-engine.js:34,65-68` defaults to `kmPerUnit: 0.92` and falls back to that value for invalid/missing scale. `:3642` uses it for map measurement.
- Both `karty/avraam/route.json` and `karty/ishod/route.json` have no numeric `meta.km_per_unit`; Ishod has no numeric scale declaration. The paths use artistic SVG coordinates, not a declared universally calibrated coordinate system.
- Executed actual exported `MapEngine.distanceKm` with 100 map units and no scale: it returns 92 km.
- Disposable replacement returns no numeric distance for absent/invalid scale and still returns 92 for an explicit `.92` scale. This is a prototype; no map code changed.
- #2448 proposes coordinate-family/scale authority but is five commits behind main. Do not call the current scale output geographically calibrated.

## Commands and local results

`npm ci --ignore-scripts --no-audit --no-fund` completed. Environment warning: Node was `v22.22.3`; package and several dependencies require `>=22.23.4`. No lockfile change was retained.

Executed successfully on the checked tree:

```text
node scripts/genealogy-v2-publishable-audit.mjs
node scripts/genealogy-publishable-runtime-contract.mjs
node scripts/genealogy-geometry-contract.mjs
node scripts/genealogy-gospel-contract.mjs
node scripts/genealogy-runtime-data-boundary.mjs
node scripts/genealogy-v2-publication-audit.mjs
node scripts/map-engine-p0-regression-test.js
node scripts/map-uncertainty-area-contract-test.js
node scripts/map-archaeology-projection-contract-test.mjs
node scripts/reader-search-handoff-unit-contract.mjs
node scripts/reader-print-preflight-contract.cjs
node scripts/faq-jsonld-text-contract-test.js
node scripts/reader-w57-annotations-regression-test.mjs
npm run maps:validate
node scripts/pihahiroth-uncertainty-release-contract.mjs
```

The raw genealogy publication audit returned the expected `draft-blocked`, 2,814 Russian labels pending, and `strictPublish:false`; the runtime boundary independently confirmed the published v2 subset is the runtime source. This is a safety status, not a CI failure.

`node scripts/pihahiroth-uncertainty-browser-contract.mjs` did not reach a product assertion: harness reported `dist missing; run production-like build first`. No production-like build or full local Chromium/Firefox/WebKit matrix was run. The local geometry prototypes used Node APIs/functions, not a browser screenshot.

Before this report was written, `git diff --check` passed and working tree was clean. No PR/run log downloaded through the Actions log endpoint is claimed as independently inspected; where the endpoint was unavailable, only API check metadata, workflow/job names and source were used.

## Unresolved decisions / handoffs

1. Owner-authorized writer handoff is required before taking any active lane. Exact file guard/lease must remain in force.
2. Resolve #2451 first, then release the shared cache files before #2464. Re-run current exact-head checks; do not inherit older green SHA results.
3. Resolve #2450/#2447 ownership and the relation-type policy before #2456 can be integrated; preserve fail-closed tests.
4. Decide whether Matthew/Luke textual genealogy is represented as biological immediate parenthood, non-topological ancestry, or a separately rendered textual sequence. The evidence itself must not contradict the UI kind/role.
5. Resolve #2445/#2454 ownership; fix the seven #2454 failures and rerun browser geometry before any Atlas runtime acceptance.
6. Establish one coordinate-family authority and explicit calibration status; suppress numeric distances without calibration.
7. Full live production state, visual acceptance, printable PDF bytes, and full local browser matrix remain unverified.
