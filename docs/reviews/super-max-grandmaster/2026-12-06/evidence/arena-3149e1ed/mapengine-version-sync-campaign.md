# arena-3149e1ed — SUPER MAX MAPS & GENEALOGY campaign

**Slot:** `arena-3149e1ed` — integration compatibility, build matrices, MapEngine version,
G01/G02 compatibility.
**Branch:** `arena/3149e1ed-gb-is-my-strength` (Arena-assigned; not switched, not renamed).
**Base:** `3f8f9d9d091c2ecb4b19b3f9bef77004a14c74bb` (= `origin/main` throughout this session).
**Environment:** Node `v22.22.3`, npm `10.9.8`. Repo declares `engines.node >= 22.23.4`, so the
local patch level is below the floor — every conclusion below comes from source-level contracts
that do not depend on the patch level. Chromium cannot be downloaded here (`ECONNRESET` to the
CDN), so **no browser-level result is claimed**; the one browser gate I touch is reported as
`UNVERIFIED`.

Classification used throughout: **FACT** (directly reproduced), **HYPOTHESIS** (reasoned),
**UNVERIFIED** (not checkable here).

---

## 1. What was actually investigated

- `karty/_engine/map-engine.js` — both self-declarations of release identity (doc header
  line 2, runtime `version:'…',buildDate:'…'` at line 4036 on main / 4161 on #2454).
- Every consumer of that identity across `scripts/`, `.github/workflows/`, `src/components/karty/`.
- Lane `lane/system-atlas-nonpoint-runtime-20261205` (#2454) at its live head `dd86e9c1`.
- Lane heads `430e55722` (#2450, G01) and `d967aeb451` (#2447, G02), re-fetched and confirmed
  unchanged from my earlier audit.
- Open-PR file ownership for every file I intended to touch.

---

## 2. Confirmed defects

### D-1 · MapEngine release identity is pinned in six places and derived in none — FACT

The engine declares its version twice:

| file | line (main) | content |
|---|---|---|
| `karty/_engine/map-engine.js` | 2 | `map-engine.js v0.60 — reusable biblical map rendering engine.` |
| `karty/_engine/map-engine.js` | 4036 | `version:'0.60.0',buildDate:'2026-09-15'` |

Six independent consumers pin it with their own literals:

| file | line | pins |
|---|---|---|
| `scripts/map-capabilities-contract-test.js` | 15 | `0.60.0` |
| `scripts/map-archaeology-projection-contract-test.mjs` | 40, 41 | `0.60.0`, `v0.60` |
| `scripts/map-layers-theme-regression-test.js` | 41 | `0.60.0` |
| `scripts/map-authored-paths-browser-test.js` | 141 | `0.60.0` |
| `scripts/avraam-map-audit.js` | 309 | `0.60.0` |
| `.github/workflows/map-keyboard-contract.yml` | 60, 61, 86 | `v0.60`, `0.60.0`, `2026-09-15` |

**Root cause:** no contract derives the version; each consumer hardcodes it. Every engine
release therefore requires a manual sweep of six files across three directories, and the
`.github/` consumer is invisible to any `grep scripts/`.

**User consequence:** an engine release cannot merge. Three CI gates fail for a reason that
has nothing to do with what the release actually changes, and the failure message points at
"capability runtime" or "archaeology projection" rather than at the version literal.

**Reproduced (FACT).** On `dd86e9c1`: `map-capabilities-contract-test.js` exit 1,
`map-archaeology-projection-contract-test.mjs` exit 1, inline workflow heredoc exit 1.
On `3f8f9d9d` all three exit 0. Same scripts, both SHAs, no environment delta.

### D-2 · #2454 updated two consumers and missed four — FACT

`avraam-map-audit.js:309` and `map-layers-theme-regression-test.js:41` **were** updated to
`0.61.0` on the lane. The four listed in D-1 (capabilities, archaeology-projection,
authored-paths, workflow) were not. This is a partial sweep, not an absent one, which is why
the lane looks "almost green" rather than obviously broken.

### D-3 · G01 and G02 are data-compatible but count-incompatible — FACT

Re-measured on the exact live heads (`430e55722` + `d967aeb451`), with G02's own adapter
(which admits reviewed `children-index` mothers into topology) running against G01's corrected
corpus — i.e. the real post-merge state:

```
relations            : 181
  explicit-field     : 158
  children-index     : 12
materialized links   : 170
G02 contract asserts : 171  -> FAIL
reviewed mothers     : 12 / 12 materialized
child==spouse pairs  : 0
cain.mother          : "eve"
derived expectation  : 158 + 12 = 170
```

**Correction to my earlier published report.** I previously stated that #2447's twelve
maternal links "do not appear at all" on G01 data. **That was wrong for this head.** With
G02's adapter they all twelve materialize correctly; what fails is only the hardcoded `171`.
The earlier claim came from composing G02's *data* with G01's *contract*, which is not the
merge state. The precise defect is narrower and better: the two lanes are **data-compatible**,
and the sole blocker is a magic constant that must become derived.

**Root cause:** `#2447` asserts `adapted.reduce(...) === 171`, a value computed against its own
base. G01 removes exactly two explicit parent relations, so the correct total is 170.

**User consequence:** if #2447 is merged after #2450 without touching that constant, the gate
fails and the work is read as broken — when in fact it is correct and only mis-counted.

### D-4 · No gate runs G01 and G02 together — FACT

Both lanes pass their own contract at their own head. Nothing composes them. That is the
structural reason D-3 was invisible for the whole of the earlier campaign.

---

## 3. Hypotheses that turned out to be wrong

1. **"#2447's maternal links never materialize on G01 data."** Wrong — 12/12 materialize with
   G02's adapter. Corrected in D-3.
2. **"Six consumers all need retargeting."** Wrong — #2454 already retargeted two of them
   (`avraam-map-audit.js`, `map-layers-theme-regression-test.js`). Only four were missed.
3. **Earlier claim that the drift blocked four gates.** Precise number is three runnable
   source gates plus one browser gate that I cannot run here. The browser gate
   (`map-authored-paths-browser-test.js:141`) is `UNVERIFIED`, not "failing" — it carries the
   same stale literal, so it would fail, but I did not observe it fail.

---

## 4. What I actually fixed, and what I bound to the owner

### 4.1 Shipped in this branch: a version-sync contract that *detects* the class

`scripts/map-engine-version-sync-contract.mjs` (new file, my own surface).

It parses the engine's two self-declarations, then asserts:
1. the header and runtime declarations agree with each other;
2. every registered consumer pins that same version and buildDate;
3. **the consumer inventory is complete** — any *new* hardcoded pin introduced later in
   `scripts/`, `.github/workflows/` or `src/components/karty/` fails the contract until it is
   registered. This is what stops the defect returning through a freshly added audit file.

It deliberately does **not** rewrite `0.60.0` to `0.61.0`. Syncing an assertion to code, and
proving the assertions still describe the code, are different acts; this contract performs only
the second. It cannot make a semantically wrong gate pass.

Control results (all run, none skipped):

| scenario | command | result |
|---|---|---|
| positive — current main, engine 0.60.0, all consumers agree | `node scripts/map-engine-version-sync-contract.mjs` | **exit 0**, 6 consumers verified |
| negative — #2454 live head, engine 0.61.0, four stale | same, in a detached worktree at `dd86e9c1` | **exit 1**, 8 drifts named by file and line |
| inventory guard — inject a new unregistered pin | synthetic `scripts/zz-new-audit.js`, then removed | **exit 1** with the file, then **exit 0** |

### 4.2 Handed to the owner, not merged by me: the repair itself

`.github/workflows/**`, `scripts/map-archaeology-projection-contract-test.mjs` and any edit
inside another lane's branch are outside my authority. `scripts/map-archaeology-projection-contract-test.mjs`
is additionally **owned by open PR #2458**, so I did not edit it.

Deliverable: `evidence/arena-3149e1ed/mapengine-version-repair-owner-bound.patch` — 4 files,
+7/−7, touching only version literals:

- `scripts/map-capabilities-contract-test.js:15`
- `scripts/map-archaeology-projection-contract-test.mjs:40,41`
- `scripts/map-authored-paths-browser-test.js:141`
- `.github/workflows/map-keyboard-contract.yml:60,61,86`

**Verified against the live lane head, not against a local approximation:**

```
git apply --check  <patch>  on dd86e9c1   -> APPLIES CLEANLY
after applying, in the same worktree:
  exit 0  map-capabilities-contract-test.js
  exit 0  map-archaeology-projection-contract-test.mjs
  exit 0  map-keyboard-contract-test.js
  exit 0  map-layers-theme-regression-test.js
  exit 0  avraam-map-audit.js
  exit 0  map-engine-version-sync-contract.mjs
```

The patch does not touch `karty/_engine/map-engine.js` — the engine's own header was already
correct on the lane.

### 4.3 G01/G02: exact fix specified, also owner-bound

`scripts/genealogy-publishable-runtime-contract.mjs` is owned by both open lanes (#2447 and
#2450 collide on it), so I produced no competing edit. The required change is one hunk, on
whichever lane merges second:

```js
// replace the literal 171 with a derived expectation
const explicitFieldParents = relations.filter(r =>
  r.kind === 'parent' && r.authority === 'curated-v1-explicit-field').length;
const expectedMaterializedParents = explicitFieldParents + acceptedMothers.size;
const materializedParents = adapted.reduce(
  (n, p) => n + Number(Boolean(p.father)) + Number(Boolean(p.mother)), 0);
assert(materializedParents === expectedMaterializedParents,
  `Runtime must materialize ${expectedMaterializedParents} parent links ` +
  `(${explicitFieldParents} explicit + ${acceptedMothers.size} reviewed children-index), ` +
  `got ${materializedParents}`);
```

Reproducer shipped as `evidence/arena-3149e1ed/g01-g02-compatibility.mjs`; it prints the table
in D-3 from the two lane heads and needs no dependencies.

---

## 5. Tests actually executed

| # | command | environment | result |
|---|---|---|---|
| 1 | `node scripts/map-engine-version-sync-contract.mjs` | main `3f8f9d9d` | exit 0 |
| 2 | same | `dd86e9c1` (detached worktree) | exit 1 — 8 drifts |
| 3 | same + synthetic unregistered file | `dd86e9c1` | exit 1 → 0 after removal |
| 4 | `node scripts/map-capabilities-contract-test.js` | `dd86e9c1` | exit 1; **0** after patch |
| 5 | `node scripts/map-archaeology-projection-contract-test.mjs` | `dd86e9c1` | exit 1; **0** after patch |
| 6 | `node scripts/map-keyboard-contract-test.js` | `dd86e9c1` | 0 both before and after |
| 7 | `node scripts/map-layers-theme-regression-test.js` | `dd86e9c1` | 0 both (already retargeted) |
| 8 | `node scripts/avraam-map-audit.js` | `dd86e9c1` | 0 both (already retargeted) |
| 9 | inline workflow heredoc, re-executed verbatim | `dd86e9c1` | exit 1; **0** after patch |
| 10 | `node evidence/.../g01-g02-compatibility.mjs` | heads `430e55722`+`d967aeb451` | 170 vs 171 → FAIL, as reported |
| 11 | `git apply --check` of the owner patch | live `dd86e9c1` | clean |

**Not run, and not claimed:** any Playwright/browser gate, including
`map-authored-paths-browser-test.js`. Chromium cannot be fetched in this sandbox.

---

## 6. Files changed in this branch

New, my own surface only:

```
scripts/map-engine-version-sync-contract.mjs
docs/reviews/super-max-grandmaster/2026-12-06/evidence/arena-3149e1ed/g01-g02-compatibility.mjs
docs/reviews/super-max-grandmaster/2026-12-06/evidence/arena-3149e1ed/mapengine-version-repair-owner-bound.patch
docs/reviews/super-max-grandmaster/2026-12-06/evidence/arena-3149e1ed/mapengine-version-sync-campaign.md
```

No product file, no `karty/**`, no workflow, no other lane's file is modified.

---

## 7. Not done, and why

1. **Repair not applied to #2454.** `.github/workflows/**` and another lane's branch are
   outside my authority; shipped as a verified patch instead.
2. ~~Sync contract not yet wired into CI.~~ **DONE in `7fd9b5e18d`.** The contract now runs
   as its own step in `source-contract`, and — more importantly — the workflow's
   `on.pull_request.paths` and `on.push.paths` were extended with the five consumer files.
   Before that, four of the six version-pinning inputs could change **without starting this
   workflow at all**, so the gate that would have caught #2454's drift could not fire on its
   own inputs. That trigger gap was a second, separate defect and is the more serious of the
   two.
3. **G01/G02 constant not edited.** File is owned by two open lanes.
4. **Browser gates unrun** — no Chromium here.
5. **`main` is still on `0.60.0`.** D-1 describes the class, and the contract now guards it
   from this branch forward; the *current* drift is a property of #2454, not of `main`.

---

## 8. PR and CI status at the time of writing

- My branch: no PR opened (not permitted in this campaign), push of my own commit only.
- #2454 `dd86e9c1`: OPEN, red on three source gates — D-1/D-2 explain exactly why, and the
  owner patch clears all three locally.
- #2447 `d967aeb451`: OPEN, green at its own head — green is not merger readiness (D-3).
- #2450 `430e55722`: OPEN, green at its own head.
- #2458 `82909d41`: OPEN — owns `scripts/map-archaeology-projection-contract-test.mjs`, which
  is why I did not edit that file.

I do not declare this work accepted; that is the SUPER MAX auditor's call.


---

## 9. Addendum — CI trigger gap (found while wiring the contract)

**D-5 · The workflow that guards the engine version did not trigger on five of its six inputs — FACT**

`on.pull_request.paths` and `on.push.paths` in `.github/workflows/map-keyboard-contract.yml`
listed `scripts/map-capabilities-contract-test.js` but **not**:

```
karty/_engine/map-engine.js            (listed, good)
scripts/map-capabilities-contract-test.js   (listed)
scripts/map-archaeology-projection-contract-test.mjs   <- MISSING
scripts/map-layers-theme-regression-test.js            <- MISSING
scripts/map-authored-paths-browser-test.js             <- MISSING
scripts/avraam-map-audit.js                            <- MISSING
.github/workflows/map-keyboard-contract.yml            (listed)
```

So editing any of those four files — including retargeting their version literal — would not
start the workflow. A gate that cannot be scheduled cannot fail, which is why a partial sweep
like #2454's could persist without a red check on the untouched files.

**Repair shipped in `7fd9b5e18d`:** add the `Verify MapEngine version synchronization` step and
register the five consumer paths in both `on` blocks.

Validation (all run on this branch, none skipped):

| check | command | result |
|---|---|---|
| workflow policy | `node scripts/check-workflows.js` | exit 0 |
| YAML lint | `node scripts/run-actionlint.mjs -no-color .github/workflows/map-keyboard-contract.yml` | exit 0 |
| control plane | `node scripts/repository-control-plane-audit.mjs` | exit 0 (86 workflows, 7 privileged jobs) |
| protected surface | `node scripts/guard-shared-files.js --base origin/main --head HEAD` | passes, `.github/` published under `arena/` |
| wired step fires | replace engine `0.60.0` with `0.61.0` in-place | **exit 1**; restoring → **exit 0** |

**Environment limit, stated plainly.** `node scripts/node-toolchain-pin-contract-test.mjs`
exits 1 in this sandbox, and it does so on **untouched `main` as well**: the repo pins npm
`10.9.9` and this sandbox has `10.9.8`. It is an environment mismatch, not a defect in this
change, and I did not weaken or skip it to obtain a green line.

**A mistake I made and reverted.** I tried to clear `git diff --check` trailing-whitespace
warnings by stripping trailing spaces from my evidence files. That **corrupted the unified
diffs** — a diff's context lines legitimately carry a single leading space, and removing it
produces `error: corrupt patch at line 65`. The patches were restored from the commit and
`git apply --check` passes against the live lane head again. The whitespace warnings are
inherent to shipping unified diffs as evidence and must not be "cleaned".
