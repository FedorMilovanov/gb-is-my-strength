# E15 — Atlas data gate accepts plausible coordinate drift (negative control)

Exact snapshot: #2448 `71b2d960af272ab857bd8b0807d5407add1be044`. I extracted the **full** repository tree to a temporary directory, ran the actual `scripts/atlas-data-check.js`, changed only canonical `data/atlas/places/sodom.json` `placements.levant.x` by `+1` (leaving it finite and near the map's actual positions), and reran the same gate.

Both runs exited 0 with the same complete summary:

```text
✅ ATLAS DATA CHECK: 123 мест + 14 эпох + 3 дорог + 77 персон + 40 событий + 66 книг валидны; покрытие карт полное (144 вхождений в 11 картах)
```

This is a direct negative control: the gate verifies family membership, map/route occurrence coverage, and placement presence, but does not detect even a one-unit coordinate change relative to the route. It explains why the ten pre-existing mismatches can coexist with a green gate; it does **not** prove that equality should be unconditional. E8/E13 still govern impact and ownership: route-first is the documented pre-migration contract and every existing discrepancy remains unresolved.

## Recommended migration-aware contract

At the current route-first phase, do not fail on equality. Add an explicit per-map authority/migration marker (or equivalent owned metadata) so the gate can distinguish: (1) legacy route-authoritative maps, where drift is reported for review but allowed; (2) registry-authoritative maps, where every route/canonical difference must be reconciled as equal or explicitly documented as an approved map-specific offset. A future migration should fail on unreviewed deltas without forcing accidental overwrites today. This is a proposed design, not an implemented change.

**Scope:** no repository data was changed; the `+1` edit existed only in a temporary archive. Full gate ran with the available Node `v22.22.3` (below project baseline `>=22.23.4`), so this is a deterministic focused diagnostic, not a supported-runtime CI rerun.
