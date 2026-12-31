# W13 (Avraam native) — decision package: destroy-path lifecycle of the frozen bundle

> **SUPERSEDED by the 2026-12-30 wave package:** provenance, authoritative source, export chain and a rebased ASTRO patch are byte-verified in [`w13-handoff/00-SOURCE-OF-TRUTH.md`](w13-handoff/00-SOURCE-OF-TRUTH.md) (verifier: `w13-handoff/01-verify-provenance.sh`; results: `w13-handoff/evidence.json`). The owner selected Option A direction (2026-12-30 mission); the actual engine-study rebase is prepared, and the adversarial battery now ships with the MapEngine correctness contract (`w13-handoff/03-ADVERSARIAL-CONTRACT.md`).

**Date:** 2026-12-30 · **Author lane:** Atlas Runtime Reliability · **Base:** `main @ 1577c8571` (post-#2631) · **Status:** decision-support record (Option A confirmed by owner as preferred direction on 2026-12-30).

## Summary in one line

Everything in the shared Atlas engine is fixed and deployed (#2627, merge `58fc13ca1`); the frozen W13 bundle that serves `/karty/avraam/` still contains the same destroy-path defects and none of them is reachable from `main` without an owner-governed W13 sync. This document inventories the residual exposure and offers the decision options.

## What is deployed on main right now (evidence)

| Item | Evidence |
|---|---|
| #2627 merged `58fc13ca1` — 5 destroy-path defects fixed in `karty/_engine/map-engine.js` + tracked-channel sweep (`61ecdb4aa`) | PR #2627: 39 pass / 1 skipping / 0 fail, CLEAN; merge 2026-12-30 (UTC) |
| `Map Engine Correctness` on `main` @ `58fc13ca1` | run `52646614658` — success (~4.6 min) |
| `Deploy to GitHub Pages` on `main` @ `58fc13ca1` | run `52646614684` — success |
| Fresh baseline on `main` @ `1577c8571` (this branch re-verified locally 2026-12-30) | production-like build exit 0; correctness-contract **70/70 ✅**; Atlas placement **288/288 ✅** (Chromium 158.0.8127.0 / `@sparticuz/chromium@158.0.1`, NSS/NSPR built locally) |
| Frozen bundle SHA-256 | `sha256sum public/karty/avraam/atlas-w13/66c6ad36a9d15d33-map-engine.js` ⇒ `66c6ad36a9d15d338217880b73a085e981f66bc50d88b9984a6b795b90eb7024` — matches `integrity.json` exactly |

## Why the /karty/avraam/ page did NOT pick the fixes up

`AvraamMap.astro` imports the hash-named frozen artifact `atlas-w13/66c6ad36a9d15d33-map-engine.js` directly; `integrity.json` pins every file's SHA-256. Per `docs/atlas/avraam-release.md` the selected editor for the route is **ASTRO W13** (owner decision 2026-12-12) and **the assembled W13 variant contains its own build of MapEngine with the ASTRO changes — edits of the shared engine and of `route.json` do not reach it automatically; when they change, the export must be reconciled and updated**. The generated JS must not be hand-edited; the hash-named file and `integrity.json` define the deployed truth.

## Inventory of residual defects in the frozen bundle (verified 2026-12-30)

Method: byte-indexed inspection of `66c6ad36a9d15d33-map-engine.js` (starts at fixed offsets; contexts collapsed to one line). “Occurrences” = raw `String.count`.

| # | Site (offset, symbol) | Defect | Fixed in main by |
|---|---|---|---|
| 1 | `@113083` `startZoomRepeat` → `zoomRepeatTimer = setInterval(…)`; `@113074` declaration | Single-variable timer; `startZoomRepeat()` unconditionally overwrites `zoomRepeatTimer`, orphaning a prior interval. (Insance destroyed or double-gesture ⇒ interval keeps firing `zoomOnce`.) | #2627 fix 5 (`_intervals` Set, `_stopInterval()`, supersession) |
| 2 | `@113121` + zoom button bindings ~`@113130–113190` | Buttons bind `mousedown/mouseup/mouseleave/touchstart/touchend`; **no `pointercancel`/`touchcancel` handler** and **`touchend` reads `stopZoomRepeat` which only clears the last instance**. Cancel mid-gesture leaks the repeat. | #2627 fix 1 + fix 2 |
| 3 | `@41647` `_cleanupAll()` | Teardown clears `_listeners`, `_timers`, `tourTimer`, `scaleResizeObserver` — **`zoomRepeatTimer` is never cleared**, so `destroy()` does not stop an active hold-to-zoom repeat. | #2627 fix 1 |
| 4 | `@122476` `legendObserver` | `legendObserver = new MutationObserver(…)` + `.observe(legend, {attributes, attributeFilter:['class']})`; **no `.disconnect()` anywhere** (2 occurrences, 0 calls), not in `_cleanupAll()`. Observer pins the detached legend subtree after destroy. | #2627 fix 3 |
| 5 | `@245523` `progressInterval = setInterval(…)` | Loading-progress interval; cleared only **inside** untracked nested `setTimeout` chain (`800 → 300 → 400 ms`, ~`@245610+`), themselves raw (see #6). A destroy before the chain ends leaves a live interval against a wiped tree. | #2627 fix 4 (`_tm` chain + `fill` null-guard + tracked intervals) |
| 6 | `@245610..245720` `setTimeout` chain (×3, 800/300/400 ms) | Nested progress **fade-out + DOM removal** timers are raw, never enter `_tm`/`_timers`, and fire after `destroy()` unconditionally. | #2627 fix 4 / `61ecdb4aa` |
| 7 | `~@1f3341`* `setTimeout(() => focusSpecialTarget(options.focusTarget), 0)` (special overlay open) | Raw 0 ms focus-restore; can steal focus back after unmount / after a close tears the tree down. | `61ecdb4aa` (tracked `_tm`) |
| 8 | `…closeSpecialOverlay…` `setTimeout(() => focusSpecialTarget(opener), 0)` | Same class; superseded/stale opener focus may fire post-destroy. | `61ecdb4aa` |
| 9 | `…panel close…` `setTimeout(()=>focusSpecialTarget(markersG.querySelector(\`[data-place-id=…\`)),0)` | Raw 0 ms; `markersG` detached post-destroy ⇒ focus restore against dead node / wrong root. | `61ecdb4aa` |
| 10 | Share button: `setTimeout(()=>shareBtn.textContent='↗',1500)` | Raw label restore; writes to button detached by destroy. | `61ecdb4aa` |
| 11 | Toast: `setTimeout(() => toastEl.classList.remove('me-toast--visible'), duration)` | Raw auto-hide; classList write on detached node after destroy. | `61ecdb4aa` |
| 12 | Filter/loading re-layout: `setTimeout(()=>{delete layer.dataset.moving;layout()},110)` and `setTimeout(layout,240)` | Raw re-layout after DOM move/ResizeObserver bookkeeping; not lifecycle-critical but same class; fires post-destroy against wiped tree. | Not fixed in main engine at these exact sites — nearest analog is the `_tm` rework; **needs owner call on whether to port or accept** |
| 13 | Whole bundle: `pagehide` occurrences = **0**, `visibilitychange` = **0**, `blur` = only CSS-filter strings (no handler) | **No pointer-leaves-window/background-tab release for an active zoom repeat.** Switching windows mid-hold keeps flying the map. | #2627 fix 5 (`blur`/`pagehide` release, `303c1733b`) |

\* The bundle is minified; offsets for items 7–11 are indicative and grouped inside `closeSpecialOverlay`-class code paths (`focusSpecialTarget`: 5 occurrences; `closeSpecialOverlay`: 5; `shareBtn`: 8; `me-toast`: 5 — all byte-verifiable). `searchTimer` occurs **0** times: the frozen W13 reimplements search inline; its inner timers are declared and cleared inside the search closure and are **not** verifiable from here — they need the ASTRO source to audit (see option A).

Additional observation: the bundle **also embeds a second, standalone interactive view** (own SVG camera, `.me-panel`/`.me-layers` observers ~`@1155551` — `const obs = new MutationObserver(schedule)` never disconnected; re-layout timers 110/240 ms; relief watchdog `setTimeout(…20000)` which, to its credit, **is** cleared in `finish()` together with `observer.disconnect()`). Whether `obs` is disconnected on the standalone view's teardown could not be verified from bytes alone; flag as audit-with-source item.

### Honest severity assessment

These are **lifecycle hygiene defects**, not data corruption: no persistence writes are lost, no console exceptions are expected in the common “full document load → navigate away” path (the browser tears the page down wholesale). They bite in:

- SPA-style mount/unmount of the Avraam map (test harness, visual-regression runner, possible future Astro view-transition mount),
- background-tab hold-to-zoom on touch (interval continues `flyTo` while returning),
- long-lived sessions with panel focus churn (stale focus restore),
- JS-driven failure paths before decision (progress chain unloads a bar against a removed subtree).

**Exposure summary:** low-to-medium; silent; no witness reported yet. **Cost of leaving it:** accumulation risk next time someone wires Avraam into view-transitions or the harness mounts it repeatedly.

## Decision options

### Option A — source rebuild (recommended, the clean path)
Port the fix set into the ASTRO W13 source (the exported package; `docs/atlas/avraam-release.md` names the source commit `cf112e05…` in AuditRepo `projects/gb-is-my-strength/prototype/atlas-avraam`), re-export W13/W14, regenerate hash-named assets and `integrity.json`, update `AvraamMap.astro` import paths and any edition witness, re-run the bricks (`verify-avraam-edition`, data-atlas-edition witness, deep links, no-JS page, print/PDF, swipe gallery against the #2557 expected SHA `66c6ad36a9d15d33-map-engine.js`/`66c6ad36…` provenance).

- **Pros:** keeps “generated JS is never hand-edited”, fixes the *source*, keeps byte-traceability, future edits stop re-biting.
- **Cons:** requires ASTRO W13 toolchain + owner GO; the #2557 photo-index transform (`scripts/export-avraam-w13-photo-index.mjs`, expected SHA `66c6ad36…`) must be re-derived or ported into the source — do **not** re-apply it blindly to new hashes (the script itself refuses unknown inputs).
- **Gate:** owner acceptance + full W13 regression (routes, swipe gallery photo index #2557, `#2570` candidate pipeline input integrity).

### Option B — one-time deterministic transform of the frozen bundle
Extend the approved #2557-style pattern: a new scripted transform (explicit expected input SHA, explicit expected output SHA, `integrity.json` regenerated from the new bytes, `AvraamMap.astro` re-pointed). Example command scaffold is already in `docs/atlas/avraam-release.md` (`git show d004be63…:public/… | node scripts/export-avraam-w13-photo-index.mjs`).

- **Pros:** fast, reviewable, small diff, keeps the ASTRO source untouched.
- **Cons:** is exactly the kind of “edit generated JS by hand” the W13 selection rules discourage; must be owner-approved explicitly per the release doc ("не переиспользовать преобразование на другом хеше"), and every later W13 edit re-inherits the forked engine.
- **Gate:** owner GO for a *new* approved transform with before/after SHA audit; then same regression battery as A.

### Option C — document and defer (accept residual risk explicitly)
Retain the frozen bundle as-is; record this package’s inventory as the accepted risk; revisit when Avraam is next re-exported anyway (e.g., any planned W13→W14 edition change, the #2446/#2570 pipeline, or a witness failure).

- **Pros:** zero risk to the accepted edition right now.
- **Cons:** keeps a known lifecycle leak class in the flagship Atlas route; every spontaneous re-export silently re-inherits it unless the option-A port lands; no fix “for free” later.
- **Gate:** owner sign-off on residual risk.

## Annex — raw-timer triage OUTSIDE the shared engine (2026-12-30, read-only)

| File:line | Pattern | Verdict |
|---|---|---|
| `js/site.js` | minified shipped bundle; tooltip/toc/document-lifetime timers (e.g. 320 ms hover revert, 2200 ms anchor restore) | **No action.** Document-global, no instance lifecycle; editing requires source at `src/` + authoritative rebuild with its own lane. |
| `js/site-utils.js:190` | `emergencyTimer = setInterval(emergencyCheck, 3000)` | **No action needed now.** Has a paired clear at `:195`; page-lifetime health watchdog by design. |
| `js/site-utils.js:455,457,585` | transient `attempt`/`scrollTo` timers | **No action.** 0–60 ms transient; no detach/pin semantics. |
| `js/vosk-tts-engine.js:708-709` | `state.heartbeatTimer = setInterval(…)` | **Verified OK:** cleared at `:475` and before (re)assign at `:708`; singleton TTS owner. |
| `js/vosk-tts-worker.js:782` | `setInterval(pruneClients, 60000)` | **OK by design** — worker keeps nobody alive; bounded set. |
| `src/runtime/print-pagination-geometry.js:403` | `installTimer = window.setInterval(install/check, …)` | **Verified OK:** cleared on success/timeout at `:405, :408` and pre-cleared at `:397-398`. |

No new defects found outside the engine; all observed sites either have paired clears or are document-lifetime globals owned by other lanes.

## Questions for the owner (needed to proceed)

1. **Which option for `/karty/avraam/`: A (source rebuild), B (approved one-time transform), or C (accept residual risk, revisit at next W13 re-export)?**
2. For A/B: is the #2557 photo-index transform to be **ported into the ASTRO source** (preferred) or re-run against the new bundle SHA (only after the new artifact exists)?
3. For A: confirm the authoritative ASTRO source location (`AuditRepo cf112e05…`, `projects/gb-is-my-strength/prototype/atlas-avraam`) and the export/verify commands I should use.
4. For A/B: who owns the final regression witness on the live route — this lane runs the battery and reports to you, or hand off to the MAX ATLAS lane?
5. Regardless of outcome: keep the shared engine’s correctness contract in CI as the model for future map editions (it now gates `main`)?
