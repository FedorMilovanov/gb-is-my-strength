# E13 — classification of the ten #2448 coordinate discrepancies

Exact #2448 head: `71b2d960af272ab857bd8b0807d5407add1be044`. Re-ran E2 against a temporary archive of that tree and joined route entries to canonical records by `(slug, localId)`. The ten coordinate pairs reproduced exactly.

## Per-record disposition

| Map / place | Route x,y | Registry x,y | Record has geo? | Classification from available evidence |
|---|---:|---:|---|---|
| avraam / sodom | 658,866 | 653,874 | yes (31.20849, 35.449223; 25 km accuracy) | unresolved; no declared offset or provenance for the placement delta |
| avraam / zoar | 652,893 | 650,889 | yes (31.036904, 35.487657) | unresolved; no declared offset or provenance for the placement delta |
| avraam / lahairoi | 524,924 | 534,931 | yes (30.6875, 34.333333) | unresolved; no declared offset or provenance for the placement delta |
| shvatim / ephraim | 601,760 | 616,764 | no | unresolved; record notes region geometry will be generalized in KA-6 |
| shvatim / manasseh_n | 610,726 | 618,730 | no | unresolved; record notes region geometry will be generalized in KA-6 |
| shvatim / benjamin | 624,812 | 633,791 | no | unresolved; record notes region geometry will be generalized in KA-6 |
| shvatim / naphtali | 640,628 | 646,643 | no | unresolved; record notes region geometry will be generalized in KA-6 |
| shvatim / reuben | 679,822 | 677,818 | no | unresolved; record notes region geometry will be generalized in KA-6 |
| shoftim / kishon | 600,687 | 612,697 | yes (32.816667, 35.033333) | unresolved; no declared offset or provenance for the placement delta |
| melachim / carmel | 606,688 | 610,693 | yes (32.6725, 35.023333; 5 km accuracy) | unresolved; no declared offset or provenance for the placement delta |

Exact-head records contain no per-placement `manualOffset` field for these ten pairs. That absence does **not** prove the offsets are accidental: the contract describes hand-authored map placements, and `route.json` remains the rendering source until migration. Nor does a canonical record's `geo` field validate the family x/y without a documented projection transform. The five Shvatim entries explicitly represent region-level tribal territories whose geometry is planned for KA-6, so their registry x/y cannot be judged by point geodesy.

## Conclusion

Current classification: **0 confirmed intentional offsets, 0 confirmed erroneous coordinates, 10 unresolved; 5 are explicitly future/generalized region placements.** This replaces any suggestion that simply adding `manualOffset` markers is enough to classify the rest. Resolution requires per-map review against the actual base map and historical route intent; for a migration, preserve existing route positions unless the owner explicitly approves a reviewed replacement. Do not bulk-copy registry placements or fail the current route-first contract on equality.

The evidence establishes the state of the records, not their cartographic correctness. No coordinates were edited.
