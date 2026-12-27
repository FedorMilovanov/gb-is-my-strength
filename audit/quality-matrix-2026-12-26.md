# Route quality matrix — slice at the two layout breakpoints

Product `origin/main = b52713ce7`, `strangler:build:production-like`, served on
`http://127.0.0.1:8911`, WebKit, touch context. Six routes that carry real
interactive chrome, two tablet widths (768×1024 portrait, 1024×768 landscape).

Why a slice and not a combinatorial sweep: the layouts switch at these widths,
and the routes cover the four different kinds of surface in the product — a
marketing home, a long-form article, a graph app, a map app, a listing page, a
curated index. Engine × viewport × theme combinations that cannot change the
measured properties were not run.

## Result

| Width | Route | Status | Load | Overflow | Controls | Small | AA 2.5.8 failures | Page errors |
|---|---|---|---|---|---|---|---|---|
| 768 | `/` | 200 | 973 ms | 0 | 65 | 8 | **0** | 0 |
| 768 | `/articles/dzhon-gill-chast-2-uchenyi/` | 200 | 1 230 ms | 0 | 87 | 14 | **0** | 0 |
| 768 | `/rodosloviye/` | 200 | 368 ms | 0 | 36 | 3 | **0** | 0 |
| 768 | `/map/` | 200 | 204 ms | 0 | 85 | 4 | **0** | 0 |
| 768 | `/karty/` | 200 | 157 ms | 0 | 7 | 0 | **0** | 0 |
| 768 | `/izbrannoe/` | 200 | 181 ms | 0 | 17 | 0 | **0** | 0 |
| 1024 | `/` | 200 | 1 014 ms | 0 | 65 | 8 | **0** | 0 |
| 1024 | `/articles/dzhon-gill-chast-2-uchenyi/` | 200 | 1 151 ms | 0 | 87 | 15 | **0** | 0 |
| 1024 | `/rodosloviye/` | 200 | 297 ms | 0 | 33 | 3 | **0** | 0 |
| 1024 | `/map/` | 200 | 179 ms | 0 | 85 | 4 | **0** | 0 |
| 1024 | `/karty/` | 200 | 165 ms | 0 | 4 | 0 | **0** | 0 |
| 1024 | `/izbrannoe/` | 200 | 213 ms | 0 | 22 | 6 | **0** | 0 |

Twelve route/viewport combinations: **no horizontal overflow, no page errors,
no WCAG 2.2 AA 2.5.8 failures**.

## How "small targets" were classified

A naive `width < 24 || height < 24` sweep reports 8–15 "problems" per route.
Each was then classified the way 2.5.8 actually works:

- `/` — nav links 96×12, 89×12, 43×12 … all **inline text links** (inside
  `p`/`li`, `display: inline`), and 45–106 px away from the next target.
- `/izbrannoe/` — same pattern, 14 px tall inline links, 65–86 px apart.
- `/map/` — filter checkboxes are 16×16 physically, but their nearest
  neighbour is **44 px** away, so the 24 px circles never intersect.
- article — «Об авторе →» 18 px and «экземпляр Британской…» 23 px are inline
  links inside running text, 23 and 307 px wide.

Zero of them fail all three routes of the criterion. The measured matrix is
clean; a report that stopped at "small targets found" would have been wrong.

## Notes and limits

- `/rodosloviye/` reports >100 elements wider than the viewport. Those are the
  transformed React Flow nodes inside the pannable canvas; document
  `scrollWidth === clientWidth`, so there is no page overflow. The script
  prints this as a note rather than a failure.
- Chromium and Firefox were not run in this environment (no launchable build);
  CI covers them. Only one engine × two viewports × light theme was measured
  here.
- Dark theme and mobile widths were covered separately in the atlas and
  genealogy passes, not in this slice.

## Reusable

`scripts/route-target-size-matrix.mjs` reproduces the table:

```
MATRIX_BASE=http://127.0.0.1:8911 GB_MATRIX_ENGINE=webkit node scripts/route-target-size-matrix.mjs
MATRIX_ROUTES=/Products/... node scripts/route-target-size-matrix.mjs      # any subset
```

It exits non-zero on a non-2xx route, overflow, page error, or a target that
fails size, inline exemption and spacing simultaneously.
