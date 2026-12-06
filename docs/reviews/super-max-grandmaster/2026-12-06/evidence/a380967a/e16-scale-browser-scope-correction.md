# E16 — correction to E10: `pavel` has no live interactive MapEngine page

I withdraw E10's request to add a `pavel` **interactive browser-page** scale assertion to #2454. I checked the actual Astro route and component wiring at exact #2454 head `dd86e9c1d44e387a9c41a4c0978f2c8df67f7186`:

- `src/pages/karty/pavel/index.astro` renders only `<KartyHoldingPage slug="pavel" />`; `shvatim` and `melachim` do the same.
- `KartyHoldingPage.astro` is an audit placeholder, not a map renderer. It rejects any route whose `publication.hub` is not `withheld` and states the map is temporarily not shown pending visual review.
- Repository-wide component references show `MapRuntimeFallback` is used for the two strict-native interactive MapEngine routes, Avraam and Ishod. Both are Levant-family routes. `pavel` is not wired to `MapEngine` on this exact head.
- `map-engine-correctness-browser-test.mjs`'s Avraam scale browser test therefore exercises the live engine family among the two live MapEngine pages. The pavel/uncalibrated case is already covered at MapEngine pure-function/registry level; demanding that behavior on a non-map holding page would be a false boundary.

## Corrected scale-coverage status

There is **no demonstrated missing pavel interactive-browser control** at the current publication boundary. E9's pure MapEngine API and #2448 sheet-render SSR probe show fail-closed uncalibrated behavior, but do not establish browser/export behavior of the sheet artifact.

The meaningful remaining evidence gap is specifically the generated **print-sheet artifact** path: the #2448 CI matrix does not run the sheet exporter/round-trip/raster contract (also independently noted by the PR owner in W69). If sheet scale output is an acceptance surface, test `pavel`'s generated SVG/round-tripped artifact for `data-scale-status="uncalibrated"`, no numeric kilometre scale and its unknown-scale label; do this in the sheet exporter/browser contract, not by navigating `/karty/pavel/` as if it were an active interactive map.

This supersedes E10's pavel browser-page recommendation. No product files changed.
