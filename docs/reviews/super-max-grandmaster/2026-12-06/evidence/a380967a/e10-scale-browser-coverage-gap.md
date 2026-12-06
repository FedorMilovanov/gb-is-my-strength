# E10 — scale browser coverage gap and exact-head checks

## Exact heads checked on 2026-12-06

- #2448 `71b2d960af272ab857bd8b0807d5407add1be044`, OPEN. Its exact-head checks currently report success for build/audit, production-like contract, pixel diff, metadata closure, secret scan and guards. The only skipped check is the canonical-headline autofix, not a validation test.
- #2454 `dd86e9c1d44e387a9c41a4c0978f2c8df67f7186`, OPEN. Current exact-head checks include passing general browser contract and build, but failing authored-route-geometry in Chromium, Firefox and WebKit, `contract`, `source-contract`, and `guard`. The latter run log downloads failed with EOF, so the failure details remain unverified here.

## Coverage finding

#2454's `map-engine-correctness-browser-test.mjs` reads the interactive scale bar, derives expected screen width from `data-map-km-per-unit`, and checks the approximate status/label and resize convergence. The fixture asserted there is the Levant `avraam` map. It does not assert a Mediterranean `pavel` page reports `data-map-coordinate-family="mediterranean"`, `data-map-scale-status="uncalibrated"`, has no numeric km/unit attribute, displays the unknown-scale label, and disables the numeric measurement control.

The separate `map-engine-p0-regression-test.js` has useful pure-function controls: explicit null/zero/negative/nonfinite/string scales fail closed; `0.92` yields 92 km for 100 units; family membership resolves `avraam` and `pavel`; and the Mediterranean family stays uncalibrated. These are not a substitute for the missing browser assertion at the route/bootstrap boundary.

#2448's browser contracts cover Atlas map interaction, state and layout; grep of all three Atlas browser test files found no scale-status or km-per-unit assertions. The focused SSR probe in E9 is the available positive route-level evidence for the print-sheet family path, not browser/PDF evidence.

## Assessment / requested owner follow-up

The source paths are internally consistent, and no current live wrong-scale display was reproduced. Classify as **browser regression coverage gap**, not a reproduced product defect. Ask the #2454 owner to add a pavel browser control (ideally positive avraam and negative pavel together) on a later non-conflicting head, and add print-sheet scale assertions to #2448 if that output is in scope. Do not edit either PR's files in this lane.

Full test suites were not run locally: available Node is `v22.22.3`, below repository requirement `>=22.23.4`, and the checkout has no `node_modules`. GitHub check statuses above are read-only observations of the named exact heads, not local reruns or acceptance.
