# E22 — #2466 Etham stage correction breaks exact #2448 sheet input resolution

Cross-lane, read-only composition test; no route file edited.

## Exact sources

- #2448 resolver / baseline: `71b2d960af272ab857bd8b0807d5407add1be044`
- #2466 KANON route: `b912374c927505cbcd27eb27822a1c2161ad5e0d`

The exact #2448 `scripts/lib/atlas-effective-route.js` handles Ishod's governed Pihahiroth authority with `breakAfter: 'etham'`. Its boundary guard requires `etham.stage === historicalPihahiroth.stage`. Exact source route stages:

```text
#2448 baseline: etham=1, pihahiroth=1 → guard true
#2466 KANON:    etham=0, pihahiroth=1 → guard false
```

## Reproduction through actual sheet input function

I assembled a temporary minimal tree with the exact #2448 `atlas-sheet-inputs`, `atlas-effective-route`, `atlas-coordinate-spaces`, `sheet-engine`, registry, base SVG and Pihahiroth authority. Only `karty/ishod/route.json` was swapped between exact snapshots. Ran the real `renderCurrentSheet('ishod')`:

```text
#2448 baseline route → SHEET PASS, 11 places, levant
#2466 KANON route    → SHEET FAIL: Atlas effective route: route gap boundary is no longer valid
```

The #2466 source correction is therefore blocked in a composed #2448 print-sheet build by the equality guard. This is stronger than checking the predicate alone; it exercises the real sheet resolver/render entrypoint before browser/export. It is **not** a full SVG export, a visual failure, or a conclusion that the #2466 chronology edit is wrong. The observed failure is the interaction between an exact-stage equality invariant and the corrected stage timeline.

## Integration boundary

Do not revert the chronology correction or bypass the authority guard. The owner should replace accidental numeric-stage equality with a route-gap contract grounded in authored stop identity/order and intended non-interpolation semantics, while keeping fail-closed controls. Preserve the #2448 resolver ownership and #2466 route ownership; no files were edited in either PR.

Diagnostic ran under Node `v22.22.3` (below repository minimum `>=22.23.4`); this focused code-path test does not claim supported-runtime CI or browser acceptance.
