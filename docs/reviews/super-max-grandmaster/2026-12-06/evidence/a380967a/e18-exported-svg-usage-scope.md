# E18 — stale SVG scale metadata is an artifact-maintenance issue, not active page rendering

Read-only check against exact #2448 head `71b2d960af272ab857bd8b0807d5407add1be044`.

## Facts

- Tracked `images/atlas-export/avraam.svg` and `images/atlas-export/shvatim.svg` exist on this head. Their SHA-256 hashes are respectively `193a60175e194cae866d8f3a9e034b58c99cadf971f7c3ac022b7ff3dd329fe1` and `c243b2efea9bf3260913c55a73291ceb650925065996f0981f84a6a6311d56ba`.
- Grepping those exact files finds zero `style[data-atlas-sheet-style]` tokens and no `data-scale-status` metadata, matching the owner's report that they predate the current standalone-SVG exporter contract.
- A repository-wide source reference search for `atlas-export` finds the exporter, its browser helper and the `audit-pro.js` oversized-image allowlist. It finds no references in `src`, `public`, or route/page source. The allowlist comment explicitly calls the hi-res/preview images intentional archival outputs “не для `<img>`”.

## Impact classification

These are stale tracked output artifacts relative to the current generator contract; they are not consumed by the current site's page/runtime source in this snapshot. Do not describe their missing metadata as an active browser scale-label defect. They may still matter to a person opening/downloading a committed SVG directly or to future publishing, so regeneration/ownership remains an artifact-lifecycle decision for #2448's owner. This is separate from the route/registry coordinate discrepancies (E13/E14) and from the generated sheet test coverage (E17).

No outputs were regenerated and no product files were modified.
