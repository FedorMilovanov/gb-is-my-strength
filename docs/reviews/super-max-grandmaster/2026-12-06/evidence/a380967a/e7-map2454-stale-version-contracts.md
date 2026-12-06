# E7 — PR #2454 stale MapEngine version contracts

**Anchor:** PR #2454 head `dd86e9c1d44e387a9c41a4c0978f2c8df67f7186`. Read-only inspection and isolated temporary copies only; no product or workflow source changed.

## FACT: one source-contract failure is reproducible from an outdated version assertion

At the anchor, `karty/_engine/map-engine.js` declares `version:'0.61.0',buildDate:'2026-12-05'` (line 4161; header line 2). But:

- `scripts/map-capabilities-contract-test.js:15` requires `MapEngine.version === '0.60.0'`;
- `scripts/map-authored-paths-browser-test.js:141` also requires `'0.60.0'`;
- `scripts/map-archaeology-projection-contract-test.mjs:40–41` matches `0.60.0` and `v0.60`;
- `.github/workflows/map-keyboard-contract.yml:60–61,86` still requires/reports v0.60 and build date `2026-09-15`.

The CI run for this exact SHA reports `source-contract` FAILURE and authored route geometry FAILURE in Chromium, WebKit and Firefox: [run 47538792316, source-contract job 145732134179](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47538792316/job/145732134179), [Chromium job 145732134062](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47538792316/job/145732134062), [WebKit job 145732134129](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47538792316/job/145732134129), [Firefox job 145732134216](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47538792316/job/145732134216). Check-run annotations only say exit code 1; full Actions log download failed with `EOF` from the log host.

**Isolated reproduction:** archived the exact PR tree into `/tmp` and ran `node scripts/map-capabilities-contract-test.js`. It failed immediately with `0.61.0 !== 0.60.0`. Applied the version-only proposal from `fix-d-map2454-version-contracts.patch` in that temporary tree; then `map-capabilities-contract-test.js` passed (`11 governed routes + fail-closed runtime projection`) and `map-keyboard-contract-test.js` passed. In a separate temporary tree, after synchronizing the archaeology contract's two version tokens, `node scripts/map-archaeology-projection-contract-test.mjs` passed (9 Avraam places, 13 runtime scopes, 13 runtime cards, 40 sources).

This supports the stale pin as the direct cause of `map-capabilities-contract-test.js` failure. The browser jobs likely encounter the same stale `0.60.0` assertion at line 141, but without Actions output I cannot claim it is their only failure; the browser jobs were not run locally. The CI `guard` failure is a separate failure and not explained by this version mismatch.

## Proposed handoff

`fix-d-map2454-version-contracts.patch` changes only contract/version expectations to match the exact engine version and build date; it does not remove or relax geometry, capability, or accessibility assertions. It includes `.github/workflows/map-keyboard-contract.yml`, a protected SYSTEM surface. I did not apply it to product/workflow files. The lane owner and authorized workflow owner must review/port it, then re-run all checks on a new exact head.

**Environment:** tests ran with Node `v22.22.3`; repository requires `>=22.23.4`. These isolated script outcomes are diagnostic evidence, not a full lane acceptance or CI replacement.
