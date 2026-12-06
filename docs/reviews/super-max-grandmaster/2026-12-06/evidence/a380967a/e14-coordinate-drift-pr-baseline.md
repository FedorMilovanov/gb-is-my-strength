# E14 — ten route/registry mismatches predate #2448

Compared `3f8f9d9d091c2ecb4b19b3f9bef77004a14c74bb` (main base) to exact #2448 head `71b2d960af272ab857bd8b0807d5407add1be044`.

The PR diff changes `data/atlas/coordinate-spaces.json` and adds/changes Atlas processing code, but does **not** change any `data/atlas/places/*` record or any of these route files: `karty/avraam/route.json`, `karty/shvatim/route.json`, `karty/shoftim/route.json`, `karty/melachim/route.json`. Thus all ten exact route/canonical coordinate disagreements reproduced by E2/E13 already existed at the PR's base; #2448 neither introduced them nor reconciled the existing values. The family registry is modified in the PR, so its relationship to legacy coordinate divergence still deserves an explicit migration note, but the ten data deltas themselves are baseline state.

Classification remains E13's: 0 confirmed intentional, 0 confirmed incorrect, 10 unresolved, including five future/generalized tribal-region placements. No source data changed.
