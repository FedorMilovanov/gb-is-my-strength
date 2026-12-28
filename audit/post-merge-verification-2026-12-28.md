# Post-merge verification — main `8d88d3849` (#2592) and `fc872aa77` (#2598)

## Round 2 — main `fc872aa77`, #2598 (glossary recovery) landed

- `dist/js/glossary.js` now carries `R.promise=null` in both recovery paths —
  the fix is in the shipped asset.
- The user-visible behaviour is **unchanged**: with the first `glossary*.json`
  request aborted, the page still hydrates 1 of 37 terms and never recovers,
  exactly as before the merge, because nothing calls `load()` again. The reset
  makes a retry possible; no code path asks for it.
- Recorded as a follow-up in a comment on the merged PR, with a concrete
  one-attempt trigger proposal. `audit/glossary-recovery-probe-2026-12-26.md`
  holds the A/B table.
- The `ss-btn` dead coarse rule is still present in `css/site.css`, so my patch
  remains unlanded and the share contract still fails by design.

## Round 1 — main `8d88d3849` (#2592 landed)

Reference tree `/tmp/wt-main` reset to `origin/main`, rebuilt with
`strangler:build:production-like` (exit 0), served on `http://127.0.0.1:8911`.
Engine: WebKit.

## The merge is live in the product

| Check | Result |
|---|---|
| `<article … role="group">` on `/` | **0** (was 2 before the merge) |
| `aria-roledescription="слайд"` on `/` | 2 — the slide semantics survive on the implicit `article` role, as the PR intended |
| `@media (pointer:coarse){.ss-btn{…}}` (my fix) | still the old dead rule — **not merged**, as expected |

## The three contracts, run against real main

| Contract | Result on `8d88d3849` |
|---|---|
| `scripts/route-target-size-matrix.mjs` | **PASS** — 12 route/viewport combinations, no overflow, no page errors, 0 AA 2.5.8 failures |
| `scripts/atlas-interaction-contract.mjs` | **PASS with 1 owner-decision warning** (mobile 2.5.8: 23 px node, 25 pairs inside 24 px) |
| `scripts/reader-share-touch-target-contract.mjs` | **FAIL by design**: `webkit mobile-touch /rodosloviye/: touch target 36x36 >= 44x44` |

The third line is the important one: the guard produces the exact failure the
CSS fix removes, on a fresh build of real main. That is the negative control for
the fix, reproduced independently of my patched dist.

So the state is: tests exist and are honest on main, one product fix is ready
(`audit/patches/ss-btn-coarse-44.patch`) and deliberately not merged, and the
contract that guards it will stay red until both land together.

## Reproduction

```
git -C /tmp/wt-main reset --hard origin/main
cd /tmp/wt-main && npm run strangler:build:production-like
cd /home/user/gb-is-my-strength
GB_WEBKIT_EXECUTABLE=/tmp/arena-webkit-clean3/launcher.sh GB_ATLAS_BROWSERS=webkit \
  node scripts/atlas-interaction-contract.mjs
GB_WEBKIT_EXECUTABLE=/tmp/arena-webkit-clean3/launcher.sh GB_SHARE_BROWSERS=webkit \
  GB_SHARE_ROUTES=/rodosloviye/ node scripts/reader-share-touch-target-contract.mjs
```

---

# Round 3 — the branch's own fix, verified on its own build (2026-12-28)

Round 1 (#2592) and round 2 (#2598) measured `main`. This round measures the
lane itself, so the red-until-fix contract has a recorded green state and not
just a documented red one.

## Build

`/tmp/wt-main` checked out at the lane merge commit, then
`npm run strangler:build:production-like` — **exit 0**. The distinguishing
detail: `dist/css/site.css` is byte-identical to the source file
(`md5[0:8]` = `cb37f614`, the same value `asset-version.js`, `sw.js` and
`404.html` now declare), so the cache-bust introduced by the fix points at the
content it was derived from. No drift, no stale `v=` parameter.

```
grep -o 'site.css?v=[0-9a-f]*' dist/index.html   ->  site.css?v=cb37f614
md5sum dist/css/site.css | cut -c1-8             ->  cb37f614
```

## Share touch-target contract — FAIL becomes PASS

| Profile | Measured |
|---|---|
| `mobile-touch` | `44x44 >= 44x44`, no overflow with 4 buttons, no page errors |
| `desktop-fine` | desktop geometry unchanged at `36x36` (expected 36) |

`[share-touch-target] PASS`. The same script on `main` reports
`36x36 >= 44x44` — that single number is the whole difference the four-line
patch buys.

## Route matrix on this build

Twelve combinations (six routes × 768/1024), all `200`, overflow `0`,
desktop 2.5.8 failures `0`, page errors `0`. `/rodosloviye/` again reports many
elements wider than the viewport — the transformed React Flow nodes inside a
pannable canvas, not document overflow (`scrollWidth == clientWidth`).

## Reproduction for this round

```
cd /tmp/wt-main && git checkout <lane merge commit> && npm run strangler:build:production-like
cd /tmp/wt-main/dist && python3 -m http.server 8911 --bind 0.0.0.0 &
cd /home/user/gb-is-my-strength
ln -sfn /tmp/arena-webkit-clean3/node/node_modules node_modules
GB_WEBKIT_EXECUTABLE=/tmp/arena-webkit-clean3/launcher.sh \
  GB_SHARE_BROWSERS=webkit GB_SHARE_ROUTES=/rodosloviye/ \
  GB_SHARE_BASE=http://127.0.0.1:8911 node scripts/reader-share-touch-target-contract.mjs
```

The playwright under `/tmp/wt-main/node_modules` cannot drive the sandbox WebKit
build (`Emulation.setAuthCredentials` protocol error); the launcher under
`/tmp/arena-webkit-clean3` can. Run the contract from the lane root with the
symlink, and remove the symlink afterwards so it never gets committed.
