# Adversarial destroy-path battery — what it proves and how it was proven (2026-12-30)

**File:** `scripts/map-engine-correctness-browser-test.mjs` (MapEngine correctness contract, runs in CI and locally via `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`)
**Scope:** shared engine (`karty/_engine/map-engine.js`), mounted on the `/karty/ishod/` native page (shared-engine host; Avraam native page pins the frozen W13 export).

## What the contract now covers (beyond the pre-existing 70 checks → 82)

1. **Overlapping mouse holds** share a single hold-to-zoom repeat; one `mouseup` releases it (`_intervals` supersession).
2. **pointercancel** releases a live mouse hold (parity with `touchcancel`).
3. **Destroy before the 800 ms loading chain** frees the loading-progress interval (was: interval survived until the raw timeout fired).
4. **Repeated mount/destroy cycles** (×4) accumulate zero engine-owned timers.
5. **Two live instances are isolated** — teardown of one touches only its own camera/repeat; destroying mid-hold freezes exactly that instance's camera; the other instance stays interactive.
6. **Destroy mid-flight during a `flyTo` animation** — late animation callbacks cannot write the detached viewBox.
7. **Panel open → close → immediate destroy within a task** — the overlay focus-restore timers (0 ms, `_tm`-tracked) cannot force focus onto a dead tree.
8. **Zero leaked engine-owned intervals after the whole battery** (hold-to-zoom 120 ms + progress 150 ms).

## Negative control (tests prove to go red on the old implementation)

| Run | Engine bytes | Result |
|---|---|---|
| Current `main` engine | `karty/_engine/map-engine.js @ 1577c8571` (git blob `84ac02fa…`) | **82/82 ✅ (exit 0)**, twice locally + restored-after-swap run |
| Pre-fix engine (`#2454`, git blob `328ff380d622e9617250365fa817911069a5b6cc`) swapped byte-for-byte into `dist/karty/_engine/map-engine.js` | same 255,179 bytes as Base ASTRO patch input | **71 ✅ / 10 ❌ (exit 1)** — red on: destroy-freezes-camera, touchcancel, overlapping touches, blur/destroy release, both new mouse-hold checks, progress-after-destroy, repeated-cycles accumulation, two-instance isolation, battery-wide leak count |
| Restored `main` engine (byte-identical copy back) | d8d9e09a… | **82/82 ✅ (exit 0)** again |

Raw logs: `/tmp/correctness-w1-4.log` (82/82), `/tmp/correctness-oldengine.log` (10 red), `/tmp/correctness-final.log` (82/82 restored). CI re-verifies on the PR head.

## Design note — why the checks discriminate

The battery tracks **only MapEngine-owned `setInterval` timers (120 ms hold-to-zoom, 150 ms loading progress)**. Page chrome (`js/site.js`, `js/site-utils.js` — emergency watchdog 3000 ms etc.) keeps independent lifetimes and is neither counted nor required to die. Pre-#2627 engine: repeat interval orphaned on double-hold / destroy / blur → counts grow (`2,3,4,…`) while current engine holds the count flat (`2,2,2,1` with the in-flight progress interval).

## Deliberate scope exclusions

- The **frozen W13 bundle** is not exercised here (its engine copy is a build product; after the source rebuild in §4 of `00-SOURCE-OF-TRUTH.md` it must satisfy the same scenarios through the same shared contract path — the Avraam fixture part of this contract stays frozen by design).
- No mock timers; all scenarios run in a real Chromium (158.0.8127.0 headless shell) against the real dist server.
- No new workflow — the contract runs inside the existing `Map Engine Correctness` job.
