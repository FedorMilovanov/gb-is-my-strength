# E25 — latest #2466 route passes latest #2462 route-gap candidate

Rechecked after PR movement on 2026-12-07:

- #2448 product base remains `71b2d960af272ab857bd8b0807d5407add1be044`.
- #2466 current head is `a26db03055fb2eddeb68b5f9c649508e636c3aa1`.
- #2462 current route-gap/transaction candidate is `bcb2d97a8c4f17b2dab6636d6091469b541b4c56`.

The current #2466 Ishod `route.json` has stage/order `Etham(0) → Pihahiroth(1)`; it remains `places[]`-ordered with Etham first, Pihahiroth second. Using the latest #2462 `atlas-effective-route.patched.js` with exact #2448 sheet inputs, authority and renderer in a disposable tree:

```text
current #2466 route: PASS renderCurrentSheet, 11 places, 3 corridors
negative control (move Pihahiroth before Etham without changing stages): REJECTED
```

Thus the latest route-gap candidate accepts the current chronology/order and still rejects an inconsistent neighboring-place order. This revalidates the SSR integration after both PRs advanced; it does not claim a browser or exported SVG/PNG run.

## Remaining ownership state

The candidate is still a handoff under #2462; #2448 exact product head still contains the older equality guard until its owner integrates a route-gap change. The current route appears compatible with the latest candidate, but no combined product commit exists yet. Full acceptance remains an exact-head exporter/browser witness on the integrated product tree. Diagnostic used Node `v22.22.3`, below project minimum; no product files changed.
