# E9 — correction: family-aware scale paths work in the open Atlas candidates

This supplements D2 in `a380967a.md`; it does not rerun the broad Atlas audit. I tested only the exact scale-resolution paths in current Atlas PR snapshots, using temporary archives and no repository source modifications.

## FACT: PR #2448 print-sheet path resolves scale by family

At #2448 head `71b2d960af272ab857bd8b0807d5407add1be044`, `scripts/lib/atlas-sheet-inputs.js` resolves `coordinateSpaces.forMap(slug)` and passes the resulting `space` to `buildSheetHtml`. `scripts/lib/sheet-engine.js` derives `km100` from `space.kmPerUnit`; when it is `null`, the sheet emits `Масштаб условный` and `data-scale-status="uncalibrated"` without a numeric km/unit.

I rendered the exact PR source in a temporary archive with `renderCurrentSheet`:

```text
avraam: family=levant, kmPerUnit=0.92, scaleStatus=approximate
pavel: family=mediterranean, kmPerUnit=null, scaleStatus=uncalibrated,
       unknown label present=true
```

This is positive evidence for the sheet path, not a browser/PDF/print proof.

## FACT: PR #2454 interactive engine geometry API fails closed for uncalibrated family

At #2454 head `dd86e9c1d44e387a9c41a4c0978f2c8df67f7186`, I loaded the exact MapEngine and coordinate registry in a temporary directory and called its pure API:

```text
avraam: family=levant, kmPerUnit=0.92, scaleStatus=approximate,
        distance(100 units)=92, label=≈ 92 км
pavel: family=mediterranean, kmPerUnit=null, scaleStatus=uncalibrated,
       distance=NaN, label=Масштаб условный
```

This proves `resolveCoordinateSpace` + `distanceKm` + `formatApproximateDistance` behave coherently for supplied family data. It does not prove the page bootstrap in a browser; #2454 CI has other failures and its runtime/payload owners must complete integration.

## Corrected impact classification

The old main engine's hard-coded `DEFAULTS.kmPerUnit = 0.92` is a source fact. But my earlier D2 phrasing that this established a current wrong numeric scale for the Mediterranean product overstates user impact. The #2448 print path already honors `scaleStatus`; #2454 adds family resolution and fail-closed distance behavior. The Mediterranean routes examined were on a visual hold/holding page in the relevant snapshot. No current browser-visible false kilometre label was reproduced.

Status: **legacy/runtime integration risk, not a verified live-user defect in these candidate paths.** The changes are not accepted or merged: #2454 exact-head CI includes source-contract and authored-route failures and the shared-file guard collision with #2445. Continue to require exact-head browser evidence before claiming the live route is corrected.

**Environment boundary:** Node `v22.22.3` (below project requirement `>=22.23.4`); these were focused pure-function/server-render diagnostics, not full CI or browser runs.
