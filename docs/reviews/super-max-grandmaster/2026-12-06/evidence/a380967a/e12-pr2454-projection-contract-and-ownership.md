# E12 — direct projection source-contract mismatch and shared-file owner

Supplement to E11, based on exact PR head `dd86e9c1d44e387a9c41a4c0978f2c8df67f7186` and owner comment posted 2026-12-06 05:07 UTC.

## Direct projection contract failure — source-confirmed

The failed Actions step is `Validate direct engine projection contract`. The exact workflow runs `node scripts/map-archaeology-projection-contract-test.mjs`. At the bottom of that test, it asserts that the engine source matches `/version:'0.60.0'/` and `/map-engine\.js v0\.60/`. The same exact-head engine exports `version:'0.61.0',buildDate:'2026-12-05'` (E7/E9). This is an explicit stale-version failure in the direct projection contract, not an inference from the generic GitHub annotation. Other assertions in that test may also fail after the version string is corrected; they have not been executed in isolation here.

The workflow `source-contract` also embeds required source strings `map-engine.js v0.60` and `version:'0.60.0',buildDate:'2026-09-15'`, independently stale against v0.61.0 / 2026-12-05. The earlier browser route assertions are likewise established in E11.

## Shared-file guard — owner confirmation

The #2454 owner confirms the guard names active #2445 as earlier owner of exclusive `src/components/karty/avraam/AvraamMap.astro`. The edits are functionally separable but must be integrated into one file: #2454 adds `mapId="avraam"` to `MapRuntimeFallback`; #2445 changes chronology and uncertainty wording for the authored static projection. Preserve both during sequential integration; neither whole-file version should overwrite the other. This corroborates the separate ownership conflict, not a test-version failure.

## Limits and action

E7's narrow version-expectation proposal is supported for review, but does not touch authorized workflow files in this lane. No PR source was edited, and no geometry assertion has been rerun past the stale version gate. The exact-head issue owner has been informed in #2454; this note records the independently confirmed contract and ownership boundaries.
