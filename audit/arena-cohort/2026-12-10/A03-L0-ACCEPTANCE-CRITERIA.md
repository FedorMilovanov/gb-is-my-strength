# A03 RISMER — L0/L1 acceptance criteria (durable copy)

**Status: measurement and review protocol.** Not a renderer, not a design proposal, not
visual acceptance, not merge admission, not a mandatory gate. Every number below is
recomputed from repository data by `a03-l0-geometry-measure.mjs` in this directory.

**Harness v2 (2026-12-10).** MAX ATLAS review `7603377355` reproduced false passes in the
v1 predicates (an empty sons array, a dropped son, a duplicated son id at unchanged
coordinates, empty or duplicated spine ids, and re-pointed golden edges all satisfied
`every(id in canonical) && overlaps === 0`). v2 derives exact expected sets from admitted
data, requires finite positive dimensions and per-scene id uniqueness, and ships
`--selftest` which corrupts fixtures in memory and fails if any corruption escapes. See §8.

Purpose: convert the July (pre-strangler) L0/L1 geometry into thresholds a successor
candidate can be reviewed against by criterion number, so review argues about a measured
number rather than an impression. Written under G09 owner direction of 2026-12-10
(`#2520` `7581036452`) and coordinator handoffs `7581484726`, `7581522425`, `7581654244`.

## 1. Provenance (verified on main `43fc2d9`, also identical on `87d00bc` and `2f8d81bcd`)

| artifact | blob | bytes |
|---|---|---|
| `data/genealogy/v2/build/layout-l0.json` | `ab042205784cc9f732c243e65fc50501e948798e` | 9422 |
| `data/genealogy/v2/build/layout-l1-tribes-12.json` | `8207513b9b24cfd62ec1be8a5e82a93758f632b8` | 5020 |
| `data/genealogy/v2/publishable/persons.json` | `18a746e0cec96f8f0d0f5468fc6fd23532900a65` | 117103 |
| `data/genealogy/v2/publishable/relations.json` | `a7a9ba0b9790b679508275c541bc1c95c7fb0fb9` | 112360 |
| `data/genealogy/v2/groups.json` | `4c03c44e2ed98632874ef01190cfb542c91bbd93` | 73940 |

`persons.json` changed in `#2519` (blob `978365795e27` → `18a746e0cec9`) but the **id set is
identical**: 154 ids before and after, 0 added, 0 removed; exactly 9 records changed and only
the `ref` field (e.g. `naggai--luk-3-25`: «Лк 3:26-30» → «Лк 3:25»). Therefore earlier counts
remain valid, but UI references must be read from the current blob.

## 2. What the July layout actually draws

- 24 rectangles: **10 spine** (168×64 at `x = −84`) + **14 cluster** (210×76 at `x = −510` and `x = +300`).
- 23 links: 9 `golden` + 14 `cluster-link`; 6 era bands with 22-unit gutters.
- 276 rectangle pairs, **0 overlaps**, minimum gap **46** units.
- Declared `bbox` = content bbox + 40 units padding on all sides
  (declared 1360×1388 vs content 1280×1308). Always state which bbox is meant.
- Cluster rectangles sit at `y = anchor.y − 6`, so each cluster belongs to exactly one anchor row.

### Drop the empty clusters before measuring

| cluster | July raw | admitted today |
|---|---|---|
| `abraham-descendants` | 764 | 102 |
| `luke-3` | 76 | 76 |
| `house-of-david` | 173 | 70 |
| `matthew-1` | 42 | 42 |
| `nations-of-noah` | 63 | 25 |
| `antediluvian-patriarchs` | 25 | 14 |
| `tribes-12` | 12 | 12 |
| `levites` | 266 | 10 |
| `priests` | 61 | 3 |
| `esau-edom` | 17 | 1 |
| `ishmaelites` | 19 | **0** |
| `return-from-exile` | 583 | **0** |
| `lords-relatives` | 4 | **0** |
| `disciples-apostles` | 14 | **0** |

Corpus: 154 persons; 10 non-empty clusters; **355 occurrences / 143 distinct persons**;
**11 persons outside clusters** remain discoverable via search.

Removing the four empty clusters yields a clean **ladder of 10 anchor rows**: at most 2
clusters per row (left / right), no row overflow, no cluster without its anchor, three
deliberate pauses (Сим, Иуда, Соломон). The only two rectangles off the grid
(`x = −105`, `x = +560`) are exactly two of the four that are now empty — they were late
additions that never fit the ladder.

| anchor row | y | clusters |
|---|---|---|
| Адам | 6 | Допотопные патриархи (−510) |
| Ной | 128 | Быт 10–11 (300) |
| Сим | 244 | — |
| Авраам | 360 | Потомки Авраама (−510) |
| Исаак | 482 | Исав / Едом (300) |
| Иаков | 604 | 12 колен (−510) + Левиты (300) |
| Иуда | 720 | — |
| Давид | 836 | Священники (−510) + Дом Давида (300) |
| Соломон | 958 | — |
| Иисус | 1080 | Матфей (−510) + Лука (300) |

Practical consequence: **July coordinates are reusable for the 20 rectangles as they are**;
rows do not need re-emission, only the four empty rectangles are dropped and bounds recomputed.

## 3. Why mobile cannot be a scaled desktop (numbers, not taste)

Fit-to-bbox of the 20-rectangle layout (24 px margin, chrome subtracted):

| viewport | scale | spine card | cluster | min gap |
|---|---|---|---|---|
| 1440×1000 | 0.744 | 125×48 px | 156×57 px | 34 px |
| 390×844 | 0.335 | 56×21 px | 70×25 px | 15 px |
| 844×390 | 0.186 | 31×12 px | 39×14 px | 9 px |

Desktop: all 20 rectangles legible in a single frame. Mobile and landscape: physically
illegible, so desktop and mobile must be composed independently (owner direction E1).

## 4. Criteria

| # | criterion | metric / how measured | threshold |
|---|---|---|---|
| G1 | compactness | content bbox area (20 rects) | ≤ 1.3M (July 1.17M) |
| G2 | proportion | aspect w/h | 0.85–1.05 (July 0.887) |
| G3 | no collisions | overlapping rect pairs, all C(n,2) | 0 |
| G4 | separation | minimum rect-to-rect gap | ≥ 32 world units; ≥ 32 px at desktop fit |
| G5 | desktop overview | rectangles visible in one frame at 1440×1000 | 20/20, spine card ≥ 120×46 px |
| G6 | mobile | independent composition at 390×844 and 844×390 | card ≥ 96×36 px at its own scale; not a scaled desktop |
| G7 | anchors | 10 spine ids present, labelled, resolvable | 10/10 |
| G8 | clusters | non-empty clusters drawn | 10 (not 14) |
| G9 | count honesty | number on each cluster = admitted | 102/76/70/42/25/14/12/10/3/1 |
| G10 | empty clusters | 4 with zero admitted | not drawn as clickable; raw 19/583/4/14 never displayed |
| G11 | spine links | golden edges | 9/9, chain Адам→…→Иисус unbroken |
| G12 | eras | 6 bands, gutters, anchor in its band | 6 bands, gutter ≥ 20 units |
| G13 | labels | label width at 210 units | no ellipsis/truncation on desktop |
| G14 | identity boundary | `id` ↔ `v1Id` round-trip | 154/154, 0 collisions, no prefix joins |
| G15 | edge honesty | type of each spine link | 8 genealogical; Соломон→Иисус distinct and labelled «по закону, Мф 1:16» |

Measured today: G1–G5, G7–G11, G14 and the L1 checks all pass on repository data.

## 5. Two facts behind G14 and G15 (verified, not assumed)

**Identity boundary (also the safety proof for the seam proposed in `#2520` `7604294318`).** 154 records, 154 unique canonical ids, 154 unique `v1Id`, 0 missing,
**0 pairs where canonical == v1**, 0 duplicates. Traps: `israel--gen-25-26`→`jacob` while
`jacob--mat-1-15`→`jacob_mt`; `joseph--gen-30-24`→`joseph`, `joseph--mat-1-16`→`joseph_nt`,
`joseph--luk-3-24`→`joseph_lk2`, `joseph--luk-3-30`→`joseph_lk`. All 10 anchors and all 12
sons resolve in canonical space, so July geometry fits the scene, not the inspector directly.

Cross-space collision check, which matters for the recommended single-pass normalisation
`Map(publishablePersons.map(p => [p.id, p.v1Id]))`: **canonical ∩ v1 = ∅ (0 values)**, no `v1Id`
contains the `--` separator that canonical ids use, and every `v1Id` is non-empty. So the
one-directional map cannot silently re-resolve a canonical id through the v1 space, and the
reverse map is equally unambiguous. The seam is safe; what it must not do is join by string
prefix, which the corpus explicitly punishes (`jacob` vs `jacob_mt`, five distinct Josephs).

**Spine path audit** (`relations.json`: 170 `parent`, 10 `spouse`, 1 `legal-parent`).
Shortest parent/legal-parent path between adjacent spine anchors:

| link | intermediates | direct? |
|---|---|---|
| Адам → Ной | 8 (Сиф … Ламех) | folded |
| Ной → Сим | 0 | direct |
| Сим → Авраам | 8 (Арфаксад … Фарра) | folded |
| Авраам → Исаак, Исаак → Иаков, Иаков → Иуда | 0 | direct |
| Иуда → Давид | 9 (Фарес … Иессей) | folded |
| Давид → Соломон | 0 | direct |
| Соломон → Иисус | 26 (Ровоам … Иаков (Мф) → **Иосиф (Обручник)**) | folded |

The single `legal-parent` edge in the whole corpus is **Иосиф (Обручник) → Иисус**, inside
the last link, which also contains 8 Matthew-only «(Мф)» persons. A single continuous
solid gold stroke would assert biological descent across a legal edge.

## 6. L1 (sons of Israel)

13 rectangles (12 sons + centre), 0 overlaps, bbox 902×826, 12 distinct angles, **minimum
gap 11 world units** — four times tighter than L0; require ≥ 24 units or an explicit
decision that the tightness is intended. Grouping uses four mothers (Валла, Зелфа, Лия,
Рахиль) while only Лия→6 and Рахиль→2 are corroborated (REF06): if maternal grouping ships,
8 of 12 must be marked unconfirmed.

## 7. How to reproduce

```bash
node audit/arena-cohort/2026-12-10/a03-l0-geometry-measure.mjs            # checks, gaps, advisory
node audit/arena-cohort/2026-12-10/a03-l0-geometry-measure.mjs --json      # machine-readable
node audit/arena-cohort/2026-12-10/a03-l0-geometry-measure.mjs --selftest  # mutations must be caught
```

Exit 0 = every check passes and every mutation is caught; 1 otherwise. Snapshot of today's
run: `l0-geometry-measure.json` in this directory.

## 8. Harness hardening after review (v2)

| v1 predicate | corruption it accepted | v2 predicate |
|---|---|---|
| `every(son.id in canonical) && overlaps === 0` | empty sons array; one son dropped; duplicated son id at unchanged coordinates; any unknown id that happens to exist in canonical | `C-L1`: son set **equals** the set of admitted father edges of Israel (12), ids unique, no extras, no missing, overlaps 0 |
| `every(spine.id in canonical)` | empty spine array; duplicated spine id; wrong order | `C-G7`: exactly 10 ids **in golden-chain order**; `C-IDS`: ids unique within each scene |
| `golden.length === 9` | re-pointed / duplicated pairs | `C-G11`: the 9 pairs **equal** the chain's adjacent pairs in order |
| `overlaps === 0` only | zero / NaN / negative width or height | `C-G3`: overlaps 0 **and** finite positive dimensions on every rectangle |
| cluster rule as a pass | empty clusters drawn; unknown cluster ids | `C-CLUST` (check): unknown ids = 0; `GAP-G8` (gap): only the 10 non-empty clusters drawn |
| `G10` unconditional `ok: true` | counted as a pass | moved to `advisory`, never in the verdict |
| counts unchecked | July raw counts drawn as labels | `GAP-G9`: per-cluster drawn vs admitted, all 11 mismatches listed |

Statuses are now explicit: **CHECK** (can fail), **GAP** (divergence of the July reference the
successor must fix), **ADVISORY** (reported only). Observed values and asserted thresholds are
printed as separate fields.

`--selftest` currently catches **14/14** mutations: dropped son, duplicated son, empty sons,
unknown son, removed anchor, duplicated spine id, re-pointed golden edge, zero width,
non-finite height, unknown cluster id, empty-but-known cluster, spine array emptied, persons
array emptied, canonical/v1 collision. Measured state of the reference artifacts:
`C-*` all PASS, `GAP-G8` and `GAP-G9` open, verdict `CHECKS_PASS`.

Cross-scene id repetition is expected and is advisory only: `israel--gen-25-26` (L0 spine,
L1 centre) and `judah--gen-29-35` (L0 spine, L1 son). Per-scene uniqueness holds: L0 24/24,
L1 13/13.

## 9. Boundaries

- No renderer code, no second engine, no edits to `layout-l0.json` or `layout-l1-*.json`.
- Not a PASS for any candidate PR: no successor exists yet, so G5/G6/G13 are thresholds,
  not measurements; G14 is verified at data level, not through the live inspector.
- Existing runtime must not be removed on the strength of this document.
