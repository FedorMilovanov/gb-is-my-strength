# E19 — exact-head family resolver positive/negative controls

Snapshot: #2448 `71b2d960af272ab857bd8b0807d5407add1be044`. I ran the actual `scripts/lib/atlas-coordinate-spaces.js` in a temporary extraction containing the exact manifest and helper; no product files changed.

## Positive controls

All 11 declared map IDs resolved exactly once to the expected family:

- Levant / `approximate`, `0.92`: `avraam`, `ishod`, `shvatim`, `shoftim`, `melachim`, `maccabim`, `yeshua`, `early-church`.
- Mediterranean / `uncalibrated`, `null`: `pavel`, `revelation`.
- Urheimat / `approximate`, `0.854`: `nachalo`.

## Negative controls

The real compiler/resolver rejected each malformed manifest/input:

1. duplicate `avraam` membership in Mediterranean (two active families for one map);
2. Levant declared `scaleStatus="uncalibrated"` while retaining numeric `kmPerUnit=0.92`;
3. Mediterranean `baseGeo` containing a `..` path segment;
4. lookup for unregistered map `not-a-map`.

Output was `PASS: 11 map assignments; negative controls reject duplicate family, inconsistent scale status, baseGeo traversal, unknown map`.

## Boundary

This verifies the **build-time Atlas family resolver**, not browser rendering or geographic calibration. Its normalized family record contains family, base geography, viewBox, km/unit and scale status; it does not expose the MapEngine camera fields. Accordingly, `nachalo`'s active sheet family must not be treated as an interactive MapEngine-ready declaration solely because this build-time helper accepts it. Existing exact-head page wiring only mounts strict-native MapEngine on Avraam and Ishod; both are Levant. No runtime defect was reproduced.

Diagnostic Node version was `v22.22.3`, below the repository minimum `>=22.23.4`; no full project/CI rerun is claimed.
