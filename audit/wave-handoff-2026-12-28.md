# Handoff — lane `arena/a7200f4c`, PR #2613 (state at `85cdb474c`)

One screen. Everything here was measured, not recalled; the commands to re-measure
are at the bottom.

## Where the repos are

| Repo | Ref | Note |
|---|---|---|
| Product `gb-is-my-strength` | `main` `4c46b1693` | +139 commits since `475e575d3` (#2591, #2618, #2620 merged) |
| This lane | `85cdb474c` | 0 commits behind `main`; merged, never rebased |
| Research | `main` `a26467163` | HF-001 (PR #704); no product-source paths |
| AuditRepo | `main` `951e8c590` | read-only from this lane: the token cannot write there |

## What PR #2613 carries

1. **Product, 4 lines**: `@media (pointer:coarse){#selection-share-popup .ss-btn{width:44px;height:44px}}`
   replacing a dead `.ss-btn` 40 px rule that never applied (specificity) and would
   still have been under the floor. Plus the mandatory cache-bust trio.
   Verified unique: #2580 does **not** contain this fix — its `css/site.css` still
   ships the dead 40 px rule.
2. **Three contracts**, each with a negative control that proves it can fail:
   `route-target-size-matrix.mjs`, `reader-share-touch-target-contract.mjs`,
   `atlas-interaction-contract.mjs`.
3. **CI wiring**: one step in `atlas-focus-state.yml`, two in `interactive-audit.yml`.
   No new workflow, no new container — the scripts serve the built `dist`
   themselves through `scripts/lib/dist-static-server.mjs`.

## What is proven right now

```
                        main 4c46b1693        this lane (merged head build)
share .ss-btn @390      36x36 -> FAIL          44x44 -> PASS (AA + house rule)
matrix, 8 routes x 3    390 coarse / 768 / 1024 — PASS, overflow 0
atlas /map/ 390 + 1440  PASS with 3 owner warnings (geometry unchanged)
nagornaya 8 chromes     #menuBtn 44x44, overflow 0 (re-verified, not trusted)
```

The share contract now reports **two** thresholds separately, because they are two
different conversations: `24 px` is WCAG 2.2 AA 2.5.8 (the law), `44 px` is this
repository's coarse-pointer standard (the house rule). Negative control at 36 px
prints exactly that: "passes the law, fails the house rule".

## What blocks the merge, by name

`guard` fails on **earlier** open PRs, not on #2616 (the guard pulls candidates only
when `Number(pr.number) > prNumber`). Overlap with my changed files:

| PR | files | resolution |
|---|---|---|
| #2582 (dependabot) | `atlas-focus-state.yml`, `interactive-audit.yml` | merge or close dependabot; then this lane needs nothing |
| #2580 (lane) | `css/site.css`, `404.html` | **does not contain the fix**; it only needs to land first, then this lane rebases |
| #2575 (lane) | `404.html`, `sw.js` | cache-bust only; `asset-version.js` is a derived projection (warning, not ownership) |

Whichever lands first, the other is: merge `main`, `node scripts/cache-bust.js --write`,
push. `cache-bust` currently reports the merged tree synchronized (`cb37f614`),
so there is no hidden drift waiting.

### The Atlas job also fails on its own, and its two evidence channels are dead

`Run Atlas interaction contract` fails on webkit alone, so the engine hypothesis was
wrong: the per-engine baseline (§9.5 of the self-audit) fixed a real defect in the
gate but not this. Do not retry that hypothesis.

Reading the failure is the actual problem. The job log endpoint returns `EOF` **and**
so does artifact download — both are served from a blob host this environment cannot
reach. That is why the workflow now writes its transcript to
`reports/atlas-focus-state/interaction-contract.log` (published as an artifact for
anyone who can download it) **and** republishes the failing lines as check-run
annotations, which travel over the REST API:

```
gh api repos/FedorMilovanov/gb-is-my-strength/commits/<sha>/check-runs \
  --jq '.check_runs[] | select(.name=="Chromium WebKit Atlas focus lifecycle") | .id' \
  | xargs -I{} gh api repos/FedorMilovanov/gb-is-my-strength/check-runs/{}/annotations
```

If the annotations are empty on the next failing run, the contract crashed before it
printed anything, and the next move is to make the step echo its own exit path, not
to guess at geometry again.

## Open owner decisions (deliberately not taken by me)

1. **Atlas zoom range.** Worst reachable target is 16.8 px at the zoom-out floor;
   the default overview is 23 px, one step in is 34.7 px. `COMPACT_WORLD.max` is the
   only number involved: `850 -> 594` gives 24.0 px at every reachable zoom, zero
   warnings, all 61 nodes still on screen (framing cost 4.2 %). Patch ready and
   verified to apply: `audit/patches/atlas-min-zoom-594.patch`.
2. **`#hMobileMenuBtn` on coarse pointers.** Cause found: `css/mobile-hotfix.css`
   forces `display:inline-flex!important` on the burger inside its
   `@media (pointer:coarse)` size hotfix, so it appears at widths the layout never
   reserved room for (a fine pointer gets `display:none`). Clipped from ~941 to
   1055 px, clean at 900 and from 1056 up. Phone chrome is intact 390–760. Patch
   ready and verified: `audit/patches/home-navbar-coarse-band-1055.patch` hides the
   burger above 760 on coarse pointers (measured: nothing clipped 761–1100, 44x44
   still shown at 390/600/760). Not applied — whether a tablet gets a burger is a
   navigation decision, and the nav links it duplicates are already visible there.
3. **`/map/` @390 `.atlas-node`.** One node at 23x27 with a 23 px neighbour: fails
   both routes of 2.5.8 by 1 px. Recorded as an `aa-size` baseline entry, closed by
   the same one-number patch as (1).

## Re-measure

```bash
npm run strangler:build:production-like
GB_ATLAS_BROWSERS=webkit node scripts/atlas-interaction-contract.mjs
GB_MATRIX_ENGINE=webkit  node scripts/route-target-size-matrix.mjs
GB_SHARE_BROWSERS=webkit node scripts/reader-share-touch-target-contract.mjs
```

Exit codes: `0` pass (warnings allowed and counted), `1` failure with the offender
named, `2` incomplete — nothing was measured, so nothing is certified. An explicit
`ATLAS_BASE` / `MATRIX_BASE` / `GB_SHARE_BASE` still wins over the self-served build.

## Boundaries respected

No branch protection touched, nothing marked `superseded`, no forced CI, no write
attempt to AuditRepo beyond the one that reported `Resource not accessible by
integration` (recorded, not retried). The lane stayed rebase-free throughout.
