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

## Third slice — six more routes, same two viewports

`/app/`, `/journal/`, `/konfessii/`, `/hard-texts/`, `/biografii/`,
`/bible-history-archaeology/` at 768 and 1024, same checks:

| Width | Route | Status | Load | Overflow | Controls | Small | AA 2.5.8 failures |
|---|---|---|---|---|---|---|---|
| 768 | `/app/` | 200 | 194 ms | 0 | 9 | 0 | 0 |
| 768 | `/journal/` | 200 | 145 ms | 0 | 16 | 0 | 0 |
| 768 | `/konfessii/` | 200 | 123 ms | 0 | 9 | 0 | 0 |
| 768 | `/hard-texts/` | 200 | 401 ms | 0 | 39 | 5 | 0 |
| 768 | `/biografii/` | 200 | 390 ms | 0 | 52 | 0 | 0 |
| 768 | `/bible-history-archaeology/` | 200 | 230 ms | 0 | 21 | 6 | 0 |
| 1024 | `/app/` | 200 | 129 ms | 0 | 9 | 0 | 0 |
| 1024 | `/journal/` | 200 | 199 ms | 0 | 13 | 0 | 0 |
| 1024 | `/konfessii/` | 200 | 118 ms | 0 | 6 | 0 | 0 |
| 1024 | `/hard-texts/` | 200 | 372 ms | 0 | 36 | 5 | 0 |
| 1024 | `/biografii/` | 200 | 389 ms | 0 | 53 | 5 | 0 |
| 1024 | `/bible-history-archaeology/` | 200 | 248 ms | 0 | 21 | 11 | 0 |

Coverage is now 12 routes × 2 viewports = 24 combinations, all 200, no overflow,
no page errors, and zero 2.5.8 failures after the same size/inline/spacing
classification. The "small" counters are the inline citation and archive links
those pages carry, not controls.

## Second slice — GB's internal 44 px floor at 390 px

WCAG AA asks for 24 px, and the matrix above shows AA passing everywhere. GB's
own touch contracts (the Reader lane) ask for 44. Measured at 390×844, touch
context, inline text links excluded:

| Route | Controls | Below 44 px | Worst offenders |
|---|---|---|---|
| `/` | 60 | 12 | sacred-word buttons 43×44, 36×34, 31×34; brand link 210×28 |
| `/articles/dzhon-gill-chast-2-uchenyi/` | 90 | 12 | card arrows «Предыдущая/Следующая карточка» **32×32**; «Читать Часть N →» 214×28 |
| `/rodosloviye/` | 37 | 11 | mobile chrome «Назад»/«На главную» **38×38**, search 282×38 |
| `/map/` | 85 | 65 | 61 graph nodes 26×28 (see atlas M-1), 4 filter checkboxes 16×16 |
| `/karty/` | 7 | 6 | «Назад»/«На главную» 38×38, breadcrumb links 33 px tall |
| `/izbrannoe/` | 15 | 2 | brand link 176×28, «gospod-bog.ru» 86×25 |

Two readings are possible and they are not the same finding:

- The shared mobile chrome is **38×38 on every route** — that consistency looks
  like a design token, i.e. a sanctioned decision, not six independent slips.
- The Reader lane explicitly requires 44 px. Either the standard is
  lane-specific, or the shared chrome sits below it.

What is unambiguous and measured: the article card arrows are **32×32** and the
home sacred-word buttons go down to **31×34** — primary touch interactions on a
phone, smaller than the shared chrome around them. Those are worth a decision
regardless of which number wins.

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
