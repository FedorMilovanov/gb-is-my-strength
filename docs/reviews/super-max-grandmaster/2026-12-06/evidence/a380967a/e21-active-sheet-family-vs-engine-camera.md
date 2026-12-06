# E21 — active sheet family `urheimat` is intentionally not MapEngine-ready

Exact #2454 head `dd86e9c1d44e387a9c41a4c0978f2c8df67f7186`. I invoked the actual exported `MapEngine.resolveCoordinateSpace()` against that head's own `data/atlas/coordinate-spaces.json` in a temporary archive.

```text
avraam → PASS, levant / approximate / 0.92
ishod   → PASS, levant / approximate / 0.92
pavel   → pure resolver PASS, mediterranean / uncalibrated / null
nachalo → throws “invalid coordinate-space camera contract”
```

The reason is deterministic: `nachalo` is listed in the active `urheimat` family, but that family declares only a `viewBox`; it has no `W0`, `H0`, `pad`, or `zoom` values required by MapEngine's interactive camera normalization. #2448's exact family data likewise lacks those camera fields for `urheimat`. The build-time sheet resolver accepts it, as the map is a sheet-family use. Exact #2454 page wiring has only Avraam and Ishod using `MapRuntimeFallback`; `nachalo` is not a live MapEngine page.

## Classification

This is **not a current user-facing runtime failure**: no current interactive page requests `nachalo`, and the MapEngine correctly fails closed rather than inventing camera values. It is a schema-capability ambiguity for future wiring: `status: active` currently means active in the sheet resolver, but does not mean valid for every renderer. Do not infer MapEngine eligibility from family activity alone. A renderer capability flag or separately typed statuses would make this boundary machine-readable; alternatively, continue to keep sheet-only families out of interactive route wiring and test that exclusion.

This corroborates the already raised cross-lane compatibility concern; no family data or runtime files changed. Diagnostic used Node `v22.22.3` (below repository minimum), without browser/full CI.
