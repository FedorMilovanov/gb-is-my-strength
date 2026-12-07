# E23 — current #2466 route order still fails the patched #2448 resolver

Follow-up to E22 against the current exact heads reported 2026-12-06:

- #2448 remains `71b2d960af272ab857bd8b0807d5407add1be044`.
- #2466 is `39a65aec07748b8ab4ca6f32a1ed2ea022e5e784`.
- The #2462 candidate resolver is from `69ddb8b437264b3b0f9976edf4cf2ca84362709c` (`atlas-effective-route.patched.js`).

The candidate intentionally replaces stage equality with a stricter authored-place order condition: Pihahiroth must be the unique corridor-bearing place immediately before `breakAfter` Etham in `route.places`. That is consistent with its harness fixture, which changes only Etham's stage on the old route while preserving Pihahiroth-before-Etham order.

## Real current-head composition test

Using the exact #2448 sheet inputs/renderer and authority, substituting the #2462 candidate resolver, I passed the **whole current #2466 route.json** to `renderCurrentSheet('ishod')`:

```text
current #2466 route (etham stage 0, array order Etham then Pihahiroth):
  FAIL Atlas effective route: route gap boundary is no longer valid

same current route/stages, only reorder Pihahiroth immediately before Etham:
  PASS, 11 places, 3 corridors
```

So E22's stage-equality blocker is addressed by the candidate for a stage-only KANON fixture, but **the current full #2466 route is still rejected** because its `places[]` ordering has not yet been corrected. This matches the #2466 owner note that the Pihahiroth-before-Etham order correction remains pending. The reordering was only an in-memory negative/positive control, not a proposed edit from this lane.

## Status

No claim that #2462's candidate patch is wrong: its explicit order invariant currently disagrees with current #2466 route bytes, and the owner has identified route order as a separate pending correction. Before calling the cross-PR composition green, run the real sheet/export witness on the corrected exact #2466 head (preserving chronology, no-interpolation and three-corridor constraints). This run only exercised the actual sheet input render, not browser/export. No product files changed.
