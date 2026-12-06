# E17 — sheet exporter already checks scale metadata; CI does not execute it

Exact #2448 source `71b2d960af272ab857bd8b0807d5407add1be044`.

Correction/refinement to E16's residual coverage wording:

- `scripts/lib/sheet-engine.js` emits `data-scale-status` on both `#sheet-svg` and `.scale-furniture`; for uncalibrated families it omits `data-km-per-unit` and emits the text `Масштаб условный` instead of a numeric bar.
- `scripts/atlas-export-sheet.js` has an exact scale assertion before SVG serialization: SVG `data-scale-status` must match the resolved family; if `kmPerUnit === null`, `data-km-per-unit` must be absent, otherwise it must exactly match the family value. It subsequently serializes that same checked SVG as standalone XML.
- That exporter source check does not explicitly assert the user-facing text label. The renderer currently supplies it, but a regression changing/removing the label could still pass the scale-specific condition (subject to other checks).
- Per the exact-head check/workflow inventory and owner W69, CI does not call `atlas-export-sheet.js`, so these source assertions are not currently executed by the PR's green matrix. This is an **unexecuted existing artifact contract** plus a small assertion gap, not absence of all exporter checks.

For the route-first print-sheet boundary, useful acceptance work is narrow: wire the current exporter contract into a bounded CI job and add one assertion that an uncalibrated output visibly contains the conditional-scale label and no numeric value, then inspect the actual exported standalone SVG. This is separate from the withdrawn request to test `/karty/pavel/` as a live MapEngine page. No files in #2448 changed.
