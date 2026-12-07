# E26 — current-head Ishod composition recheck after transaction handoff updates

2026-12-07 source pins:

- #2448 product HEAD `71b2d960af272ab857bd8b0807d5407add1be044` (still unchanged).
- #2466 HEAD `5d48e51d9f19fff25aa07bd10e154f7bda2c6ef8`; `etham=0`, `pihahiroth=1`, order Etham then Pihahiroth.
- #2462 current handoff HEAD `c761ab104830eb222a6939b59a831d2315edad85`.

The route-gap candidate resolver source blob in current #2462 is byte-identical to its source blob in prior #2462 head `bcb2d97a8c4f17b2dab6636d6091469b541b4c56` (`16d5e035cf494e49c70dc52dad59ac3fc636e187`); newer changes are in export transaction/recovery, not the route-gap guard. I ran the exact current #2466 route through that latest resolver in the actual #2448 `renderCurrentSheet('ishod')` composition:

```text
PASS — 11 places, 3 uncertainty corridors, family levant
```

E24/E25's positive/negative route-gap controls still apply because the resolver source is identical. This current exact-head recheck confirms the stage/order composition against the updated transaction handoff. It remains SSR only, not browser or exported SVG/PNG. Product #2448 is still on the original failing guard, so the successful candidate is not yet integrated. No product files changed.
