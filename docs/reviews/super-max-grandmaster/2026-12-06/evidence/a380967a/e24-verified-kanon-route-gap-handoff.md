# E24 — independently verified current KANON route against latest route-gap handoff

After E23, the owner revised the #2462 handoff at `d97634d498902484b6bd06575516b5be66c8a8d4`; #2466 advanced to `097a417213d20f9c008f4302ac1031584c82d1da`. #2448 product source remains exact HEAD `71b2d960af272ab857bd8b0807d5407add1be044`.

I repeated the composition test in a disposable tree using the **actual latest candidate resolver**, actual #2448 sheet inputs/renderer/authority, and exact old/current route bytes:

| Source route | `renderCurrentSheet('ishod')` | Places | Uncertainty corridors |
|---|---|---:|---:|
| #2448 legacy route (`71b2d960`) | PASS | 11 | 3 |
| #2466 current KANON route (`097a417`) | PASS | 11 | 3 |

Against the current KANON route, four malformed mutations were independently rejected through the same actual renderer entrypoint:

- Pihahiroth moved before Etham without matching the legacy stage semantics;
- Etham changed to the wrong stage;
- duplicate Etham stop;
- missing Etham stop.

Output: all four `REJECTED`. This confirms the latest handoff accepts both exact authored legacy bytes and exact current KANON bytes while rejecting these malformed variants. It corroborates, but does not replace, the owner's wider 9-fixture and browser/export tests.

## Remaining boundary

This was actual sheet **input/HTML render** composition only. I did not run Playwright or the standalone SVG/PNG exporter locally. The candidate remains in #2462 handoff; #2448 itself has not integrated it, so its exact current product route guard still rejects the #2466 stage/order correction. Acceptance requires the owner to integrate the authorized patch and rerun the exporter/browser composition on the resulting exact product head. No product files changed.

Diagnostic environment: Node `v22.22.3`, below repository minimum `>=22.23.4`.
