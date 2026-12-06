# E20 — coordinate-family consumers are not yet one renderer input

Cross-checked the exact #2448 snapshot `71b2d960af272ab857bd8b0807d5407add1be044` and exact #2454 snapshot `dd86e9c1d44e387a9c41a4c0978f2c8df67f7186`; read-only.

## FACT: sheet renderer uses family `baseGeo`

In #2448, `scripts/lib/atlas-sheet-inputs.js` resolves `coordinateSpaces.forMap(slug)` and reads `space.baseGeo` from disk; `sheet-engine.js` receives that SVG and the family's scale status. This is the family-registry-authoritative build-time sheet path.

## FACT: interactive MapEngine uses route-supplied background URL

In #2454, `MapRuntimeFallback.astro` serializes the coordinate registry with the requested `mapId`. `MapEngine.resolveCoordinateSpace` normalizes family, `viewBox`, camera fields and scale, but the normalized return value does **not** contain `baseGeo`. Both live strict-native components (`AvraamMap.astro`, `IshodMap.astro`) pass a route-owned `baseGeoUrl: 'base.svg'` to `GBMapRuntime.bootEngineRoute`.

At those exact heads, the Levant family registry `baseGeo` points to `karty/_engine/base-geo.svg`; Avraam's actual interactive path loads `karty/avraam/base.svg`, while Ishod's route-local `base.svg` is a wrapper embedding Avraam's. The files are distinct and share nominal viewBox `0 0 1900 1430`; their differing contents alone do not prove a coordinate mismatch. No landmark-by-landmark visual parity test was performed.

## Impact / boundary

This is a **consumer-authority split**, not a reproduced renderer defect: print-sheet geography is selected by family registry, while live interactive geography is selected by route component. Current live MapEngine routes are both in the same Levant family and use their existing route-owned assets. The data registry's `baseGeo` should not be described as controlling the interactive background on these heads. Before claiming one canonical family background across renderers, owners need an explicit map/landmark parity witness or should document that sheet and interactive backgrounds are separate representations.

This also keeps #2448's `scaleStatus`/`baseGeo` additions distinct from #2454's existing MapEngine compatibility behavior; do not infer that a sheet-side update automatically changes runtime backgrounds. No source files or map geometry changed.
