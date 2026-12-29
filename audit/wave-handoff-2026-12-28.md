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

**Re-derived on 2026-12-29 after #2616 merged (`main` `63c832e92`).** Two rows, both
owner decisions:

| PR | overlapping files | resolution |
|---|---|---|
| #2582 (dependabot) | `.github/workflows/atlas-focus-state.yml`, `.github/workflows/interactive-audit.yml` | merge or close the dependabot PR |
| #2575 (lane) | `sw.js` | that lane lands first, or its cache-bust is dropped here |

`src/lib/asset-version.js` is a **derived projection** — warning, not ownership, by rule.

The guard is reproducible locally rather than guessed from the PR list (three
ingredients: `NODE_EXTRA_CA_CERTS=/etc/ssl/certs/ca-certificates.crt`, because this
sandbox intercepts TLS and Node's CA store does not trust it; **full 40-character**
SHAs; and a checkout that *is* the merge of base into head in that parent order —
`git commit-tree <tree> -p <base> -p <head>`):

```
NODE_EXTRA_CA_CERTS=/etc/ssl/certs/ca-certificates.crt \
GITHUB_TOKEN=$(gh auth token) GITHUB_REPOSITORY=FedorMilovanov/gb-is-my-strength \
PR_NUMBER=2613 PR_BASE_REF=main \
EFFECTIVE_BASE_SHA=<merge-base> EFFECTIVE_HEAD_SHA=<lane head> \
node scripts/lane-collision-guard.mjs
```

Never triage ownership from `pulls/N/files`: #2580's API list still shows 141 files
including `404.html` and `css/site.css`, while its git range is 11 files with none
shared — the branch was rewritten and the list lags.

## #2616 merged with its own contracts — resolved by measurement

`main` `63c832e92` contains #2616, which shipped **different** implementations of the
same three gates at the same paths. Two implementations of one gate is a defect, so the
conflicts were resolved on evidence, not on line count (§9.10 of the self-audit has the
runs): on one fixture, the merged versions **pass** a 2000 px overflow block and a
phone-only pair of 20×20 targets that this lane's matrix fails, and **pass** an atlas
`Tab` focus trap that this lane's atlas contract fails. On the share popup both fail the
30 px mutation — equal detection, finer verdict here (law 24 px vs house rule 44 px).

So the three files were kept from this lane; `sw.js` and the revision literals came
from `main` (generation v265) and were regenerated with `cache-bust`, never hand-edited.
No `superseded by` marker was written and nothing was closed — precedence still belongs
to #2575 and #2582.

Re-verified on a fresh build of the merged tree: atlas 16.8 px / 81 pairs unchanged,
matrix 8×3 PASS, share 2/2 certified, can-fail 7/7.

### The Atlas job's own failure: cause found, evidence channel fixed

**Resolved 2026-12-29 — §9.8 of the self-audit has the full measurement.** The failing
assertion was the atlas floor, and it was two defects at once: CI's pinned WebKit
measures **16.6 px** where the desktop build the baseline came from measures
**16.8 px** (font hinting — geometry is build-dependent, not just engine-dependent),
and the assertion's message was a constant, so the failure list printed "no worse
than the recorded baseline". The floor now carries a published tolerance
(`tolerancePx: 0.6`, `tolerancePairs: 2`) inside
`audit/atlas-target-size-baseline.json`, the message states the verdict and the
delta, and two new controls prove 0.4 px passes while 1.6 px still fails. Do not
retry the chromium/engine hypothesis.

If the Atlas job fails again, read it this way — the job log returns `EOF` and so
does artifact download (both served from a blob host this environment cannot
reach), so the workflow republishes the failing lines as check-run annotations,
which travel over the REST API:

```
gh api repos/FedorMilovanov/gb-is-my-strength/commits/<sha>/check-runs \
  --jq '.check_runs[] | select(.name=="Chromium WebKit Atlas focus lifecycle") | .id' \
  | xargs -I{} gh api repos/FedorMilovanov/gb-is-my-strength/check-runs/{}/annotations
```

If the annotations are empty on a failing run, the contract crashed before it
printed anything, and the next move is to make the step echo its own exit path, not
to guess at geometry again. One trap, already paid for: for `pull_request` events
the workflow `paths` filter is evaluated against the whole PR diff, so *any* push to
this branch restarts the Atlas job and, with `cancel-in-progress`, kills the run
that is executing. Never push here while an Atlas run is in flight.

### Re-measured on the merged tree (main `077097203`, 2026-12-29)

`main` reconciled 10 atlas placements and this lane had to prove its floor survived
that, because the floor is a number taken from rendered geometry:

```
atlas /map/ 390     16.8 px / 81 pairs — unchanged by the upstream reconciliation
matrix 8 routes x 3 PASS, overflow 0, AA 2.5.8 0
share 2/2           PASS, mandatory + certified
can-fail 7/7        every gate still fails for its own defect
```

That merge also exposed a trigger gap, now closed: `atlas-focus-state.yml` saw the
runtime and the map components but not `data/atlas/**`, so a placement change could
move the geometry with no job re-measuring it. Both trigger lists now include
`data/atlas/**` and `audit/atlas-target-size-baseline.json`.

Local rebuild recipe, if the floor must be re-measured again (three things that cost
time to rediscover):

- **Node ≥ 22.23.4** is a hard requirement of the Astro contract: the sandbox ships
  22.22.3, and `npm i --prefix /tmp/node22 node@22.23.4` then
  `PATH=/tmp/node22/node_modules/.bin:$PATH` is enough.
- **Playwright must match the WebKit build.** The arena WebKit (`webkit-2388`) comes
  with playwright 1.65.2; running the contracts with a 1.62.1 `node_modules` fails at
  `browserContext.newPage` with `Emulation.setAuthCredentials`.
- Build first, then point every contract at that build with `DIST_DIR=dist` and
  `GB_WEBKIT_EXECUTABLE=/tmp/arena-webkit-clean3/launcher.sh`.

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
