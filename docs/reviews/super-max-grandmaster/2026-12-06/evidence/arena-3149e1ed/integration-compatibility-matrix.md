# Integration compatibility matrix — MapEngine version-sync contract

**Lane:** `arena-3149e1ed` · **Scope:** integration compatibility / build matrices / G01–G02
**Head at time of measurement:** `5b3993a7dd82cb9fffcf0555131eabdad72f70d7`
**Base:** `main` = `3f8f9d9d091c2ecb4b19b3f9bef77004a14c74bb` (untouched)

Every number below was produced by running the contract inside a detached
worktree of the exact PR head. No result is transferred between SHAs.

---

## 1. The question this answers

My lane introduced `scripts/map-engine-version-sync-contract.mjs`. A gate that
nobody can satisfy is worse than no gate: it converts every unrelated PR red and
gets disabled. So before anything else the contract has to be measured against
**every open PR**, not just `main`.

## 2. Measured result — 10 open PRs

| PR | head | contract exit | drift lines | verdict |
|---|---|---|---|---|
| #2443 | `6e20891f0d` | **0** | 0 | compatible |
| #2444 | `a464f0f46e` | **0** | 0 | compatible |
| #2445 | `ceb11aff8d` | **0** | 0 | compatible |
| #2447 | `d967aeb451` | **0** | 0 | compatible |
| #2448 | `71b2d960af` | **0** | 0 | compatible |
| #2450 | `430e557221` | **0** | 0 | compatible |
| #2452 | `cbabcd2e17` | **0** | 0 | compatible |
| #2456 | `a670a766c8` | **0** | 0 | compatible |
| #2458 | `a1c37bbbf0` | **0** | 0 | compatible |
| **#2454** | `dd86e9c1d4` | **1** | 8 | **blocked — real defect** |

**9 of 10 pass. #2454 is the only PR the contract blocks, and it is blocked for
a genuine reason**: it bumps the engine to `0.61.0` but leaves four consumers and
the workflow header on `0.60.0`/`v0.60`/`2026-09-15`.

This is the intended behaviour, not collateral damage: the contract exists to
make exactly that state visible. But it must be stated plainly — **merging
#2454 without the repair turns the Map Keyboard Contract workflow red.** That is
a new, deliberate consequence of my change and the owner of #2454 needs it up
front, not after the fact.

### Why 9 pass and it is still worth shipping

The nine passing PRs do not touch the engine version. The contract is silent on
them. Only a PR that *changes* the version can trip it — and then it should.

## 3. Merge simulation (my tip + #2454)

`git merge` refuses these two histories locally ("unrelated histories") — that
is a **shallow-clone artefact, not a fact about the PR**. Retracted after
checking the real graph through the API:

```
compare main...dd86e9c1d4 → status: diverged, ahead 14, behind 2
merge-base: 132dcbbeae7bf5d3182d69a8594bd897cca673f6
```

After fetching the true merge-base, the merge was simulated with
`git apply --3way` (1015-line diff, all files applied cleanly), then validated:

| check | result |
|---|---|
| `map-engine-version-sync-contract.mjs` | **1** — 8 drifts, 0 unregistered |
| `workflow-matrix-integrity-contract.mjs` | 0 |
| `check-workflows.js` | 0 |
| `repository-control-plane-audit.mjs` | 0 |

No new conflict is introduced by my work; the only red is the pre-existing
#2454 drift.

## 4. The repair still applies to the live head

Applied `mapengine-version-repair-owner-bound.patch.txt` at `dd86e9c1d4`:

```
apply-check CLEAN ✓
version-sync     after patch: exit=0
capabilities                  exit=0
layers                        exit=0
avraam                        exit=0
```

The patch remains valid against the current head. It is **not applied by me** —
the four literals live in files owned by open lanes and in `.github/`, which
this lane does not edit. Handoff stands.

## 5. Build matrices — separate finding

`node-version` is `22.23.4` in **all** workflows (single value, no divergence);
`package.json` pins the same toolchain. No build-matrix inconsistency exists.

Matrix-axis integrity was previously ungated (actionlint checks syntax, not
whether an axis is consumed). Covered now by
`scripts/workflow-matrix-integrity-contract.mjs`, wired into
`map-keyboard-contract.yml`. All 3 matrix jobs across 17 workflows are sound.

## 6. Classification

- **FACT** — 9/10 PRs pass; #2454 fails with 8 drifts at `dd86e9c1d4`.
- **FACT** — merging #2454 unpatched turns the workflow red; the repair patch
  still applies cleanly and makes it green.
- **FACT** — node-version is uniform; no toolchain matrix defect.
- **HYPOTHESIS, now rejected** — "PR #2454 is on an unrelated history". Caused
  by a shallow clone; API shows merge-base `132dcbbe`.
- **UNVERIFIED** — browser-matrix jobs were not executed here (Chromium cannot
  be downloaded in this sandbox). The contracts that *read* the matrix are
  verified; actual webkit/firefox runs are not.

## 7. Consequence for the owner of #2454

Two acceptable resolutions, owner's choice:

1. apply `mapengine-version-repair-owner-bound.patch.txt` (verified clean today), or
2. land #2454 first, accept one red run, and fix the four literals in a
   follow-up.

There is no third option where the gate is weakened. That is the point.

---

## 8. G01 x G02 composition contract — CI wiring decision

**Wiring is prepared but deliberately NOT applied to main.**

`genealogy-v2-contract.yml` is unowned by any open PR (checked: only
`genealogy-v2-publishable-contract.yml` is owned, by #2456), so this lane is
allowed to edit it. The wiring was written, validated
(`check-workflows` 0, `actionlint` 0) and then **reverted**, because:

**The composition contract is red on `main`.** Wiring it today would turn the
Genealogy v2 Publication Safety workflow red on every push, for a defect this
lane does not own and did not introduce.

### The defect it catches (FACT, data level)

`data/genealogy/v2/publishable/relations.json` on `main` contains **both** of:

```
{kind: parent, from: rahab--jos-2-1, to: salmon--rut-4-20, role: mother,
 authority: curated-v1-explicit-field}
{kind: spouse, from: rahab--jos-2-1, to: salmon--rut-4-20,
 authority: curated-v1-reciprocal-spouse}
```

Rahab is simultaneously recorded as Salmon's **mother** and his **wife**.
Scripturally (Matthew 1:5, Ruth 4:20-21) Rahab is Salmon's wife, so the `parent`
row is wrong. Both rows are `relation-level-review-pending` — i.e. unreviewed —
which is how the contradiction survived.

**This is already fixed by G01.** At #2450 head `430e55722` the same contract
prints `PASS: composition is consistent` — G01 removes the bad parent row
(materialized 158, cross-type contradictions 0). The fix is therefore not mine
to write; it lands with #2450.

### Handoff

`g01-g02-ci-wiring-owner-bound.patch.txt` (34 lines) is committed under
`audit/qualification-2026-12-05/evidence/handoff-patches/` (the `audit/` tree is
exempt from the junk-file guard; `.patch` files elsewhere are rejected as
throw-away helpers by `scripts/audit-pro.js`).
It adds the `Verify G01 x G02 composition consistency` step and the three
trigger paths to `genealogy-v2-contract.yml`. Verified: `git apply --check`
CLEAN against this branch tip, and re-applies cleanly from the committed copy.

**Apply it after #2450 merges**, not before. Applying it first is what would
make `main` red.

### Classification

- **FACT** — main carries a Rahab/Salmon parent+spouse contradiction, unreviewed.
- **FACT** — G01 (#2450) removes it; contract passes at `430e55722`.
- **FACT** — wiring the contract before #2450 turns main red; wiring after is safe.
- **DECISION** — wiring withheld; patch handed off rather than forced.

---

## 9. REFRESHED — all 26 open PRs, both contracts

The matrix in §2 covered 10 PRs and one contract. It went stale the same day:
new PRs opened and existing heads moved (notably #2456 `a670a766 → 24ea14b2`,
#2458 `a1c37bbb → db57235f`, #2451 `2d797b7b → bf7fbf81`, #2462 `f2782133 → 421822d9`,
#2465 was closed while #2456 stayed open). Re-measured from scratch, every result
produced by running the script inside a detached worktree of that exact head.

Two contracts now: MapEngine version-sync, and the G01×G02 composition.

| contract | pass | fail | which fail |
|---|---|---|---|
| `map-engine-version-sync-contract.mjs` | **25** | **1** | #2454 |
| `workflow-matrix-integrity-contract.mjs` | **26** | **0** | — |
| `genealogy-g01-g02-composition-contract.mjs` | **1** | **25** | everything except #2450 |

### Reading the third row honestly

25 of 26 failing is **not** 25 broken PRs. The composition contract is red on all
of them because **every one carries the same `main` defect**: the
`rahab--jos-2-1 → salmon--rut-4-20` parent row that contradicts the spouse row.
Only **#2450 (`430e55722`)** removes it, and there the contract passes.

So the row measures `main`'s debt, not each lane's work. It is still the correct
result to publish: it shows that **every currently open genealogy-touching PR
would inherit the contradiction**, which is exactly why #2456's new gate (§7)
fails on its own head. A contract that only reports the PRs it likes would be
useless.

### The one genuinely broken PR

**#2454** is the only PR failing `version-sync` (8 drifts). Unchanged since §2 and
still repaired by `mapengine-version-repair-owner-bound.patch.txt`. No other PR is
blocked by either of my gates.

### Consequence for ordering

Merge order is not free:

1. **#2450 first** — clears the shared data defect; unblocks the composition
   contract and #2456's relation-type gate.
2. **#2454 needs its repair patch** — otherwise red on its own literals.
3. Everything else: green on all three contracts.

Full per-PR table: `.github`-level detail in `/tmp/matrix.tsv` was transient;
the reproducible command is below.

```bash
gh pr list --state open --limit 100 --json number,headRefOid --jq '.[]|"\(.number):\(.headRefOid)"' |
while IFS=: read -r n h; do
  git fetch -q origin "$h"
  git worktree add -q --detach "/tmp/m$n" "$h"
  cp scripts/map-engine-version-sync-contract.mjs \
     scripts/workflow-matrix-integrity-contract.mjs \
     scripts/genealogy-g01-g02-composition-contract.mjs "/tmp/m$n/scripts/"
  ( cd "/tmp/m$n" \
    && node scripts/map-engine-version-sync-contract.mjs >/dev/null; echo "#$n version-sync=$?" \
    && node scripts/workflow-matrix-integrity-contract.mjs >/dev/null; echo "#$n matrix=$?" \
    && node scripts/genealogy-g01-g02-composition-contract.mjs >/dev/null; echo "#$n g01-g02=$?" )
done
```
