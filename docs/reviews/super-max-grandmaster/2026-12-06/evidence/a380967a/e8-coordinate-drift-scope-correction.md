# E8 — correction: coordinate drift is a migration risk, not a proven live-map defect

**Anchor rechecked:** PR #2448 head `71b2d960af272ab857bd8b0807d5407add1be044`.

I re-ran the already-published E2 comparison against this exact tree. It still reports 10 `route.json` versus `data/atlas/places/*:placements.levant` differences (maximum calculated displacement 21.0 km); the data therefore genuinely diverges. I am correcting the earlier D3 conclusion that the live map was consequently rendering stale coordinates.

## Evidence that changes the impact classification

- `docs/ATLAS-CONTRACT-2026-07-10.md:18` states the Atlas is a data layer **over** `route.json`, and canonical registries are introduced gradually; a map migrates to the registry only with its return-to-display wave.
- The same contract `:82` defines family placements, fixed projections and `manualOffset`; `:104` keeps `route.json` as each map's view while adding `placeId` references gradually.
- `scripts/atlas-extract-places.js:17` says it does not change `route.json`; `:151–160` builds a draft placement from the first occurrence in a family and records sufficiently different occurrences as conflicts for manual review.
- In #2448, `scripts/lib/atlas-sheet-inputs.js` reads the map's `karty/<slug>/route.json` and passes that route to the sheet renderer. The interactive MapEngine route also consumes route data. The inspected sheet-input boundary does not replace those coordinates from registry `placements`.
- `scripts/atlas-data-check.js` validates registry family membership and route coverage; it does not assert equality of the two representations. That omission is a real migration guard gap, but the contract does not yet require equality at this stage.

## Corrected classification

**FACT:** ten route/registry coordinate pairs differ in this exact #2448 snapshot.

**Not established:** that any active interactive or print surface renders the wrong coordinates because of these differences. The current contract retains route-local rendering until a given map migrates; `atlas-extract-places` is read-only. So the prior claim “the live map is stale because the registry is canonical” was too strong and is withdrawn for the current release boundary.

**Remaining risk:** when a map migrates to registry-driven rendering, the migration must resolve each mismatch, preserve any intentional map-specific offsets, and compare the before/after rendered map. A blanket equality assertion or blind copy would be premature: it could erase authored route positioning. The missing future migration gate should require an explicit decision per divergence (same coordinate, declared offset, or reviewed route-specific placement) before the registry becomes runtime authority.

## Reproduction boundary

Ran the existing `e2-atlas-scale-and-drift.mjs` against a temporary archive of the exact #2448 tree. It printed the ten differences listed in the earlier E2 report and exited 0. This proves comparison output, not visual error or historical coordinate accuracy. The earlier minimal archive invocation of `atlas-data-check.js` is not counted as a full dataset validation: it omitted unrelated atlas datasets and returned zero counts for them.
