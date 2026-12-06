# BLOCKING: #2447 and #2450 cannot both merge as written

**Reported by:** lane `arena-3149e1ed` · **Date:** 2026-12-06
**Subjects:** #2447 G02 `feat(genealogy): materialize reviewed maternal family links` @ `d967aeb45`
#2450 G01 `G01: correct source kinship and qualify direct family evidence` @ `430e55722`

**Status:** FINDING — not fixed by me; both files belong to other lanes.

---

## 1. Method correction first

An earlier attempt in this lane reported scenario results that were **invalid**:
the `git worktree add` calls failed (objects were missing after a workspace
re-clone) and the measurements silently ran in the main tree instead. Those
numbers are withdrawn. Everything below was produced in a worktree whose existence
was asserted before measuring, with the working directory printed.

## 2. The measurement

**Scenario A — #2447 on its own base (main data), worktree `/tmp/sA` @ `d967aeb45`:**

```
parent rows: 171 | explicit: 159
node scripts/genealogy-publishable-runtime-contract.mjs -> exit 0
```

**Scenario B — #2447's code on #2450's data, worktree `/tmp/sB` @ `430e55722`
with G02's contract + adapter checked out over it:**

```
parent rows: 170 | explicit: 158
node scripts/genealogy-publishable-runtime-contract.mjs -> exit 1
Error: Explicit curated parent authority count drift
```

## 3. Root cause — three hardcoded counts, not one

`scripts/genealogy-publishable-runtime-contract.mjs` in #2447 pins:

| line | assertion | meaning |
|---|---|---|
| 123 | `authorityCounts['curated-v1-explicit-field'] === 159` | explicit parent rows |
| 125 | `authorityCounts['curated-v1-children-index'] === 12` | reviewed children-index rows |
| 140 | `adapted.reduce(...) === 171` | materialized parent links |

#2450 removes **one** explicit parent row — the Rahab→Salmon row that
contradicts the spouse row (Rahab is Salmon's wife, Mt 1:5, Rt 4:20-21). That makes
the corpus 158 explicit + 12 children-index = 170 materialized.

So **line 123 and line 140 both go stale** the moment #2450 lands.

## 4. Consequence — merge order is not a preference, it is a constraint

| order | result |
|---|---|
| #2447 then #2450 | #2450's PR turns `genealogy-v2-publishable-contract` **red** (159→158, 171→170) |
| #2450 then #2447 | #2447 arrives already stale against the corpus it is built to check — **red on arrival** |
| both without changes | impossible; the literals contradict #2450's data |

There is no ordering that makes both green with the files exactly as they are now.

## 5. Why this is not the same defect as the `171` already reported

Earlier this lane reported that `171` was wrong because the adapter admitted only
158 and the true total was 170 once children-index links are materialized. That was
correct **for the composition**. This finding is different and worse: #2447 also
pins the *reason* the number changes — the explicit-authority count `159` — so the
stale constant is not one number to correct but two that move together. A fix that
only patches `171 → 170` leaves line 123 failing.

## 6. Recommended resolution (for the owners)

1. **Derive all three**, do not re-guess:
   - `explicitCount = relations.filter(kind === 'parent' && authority === 'curated-v1-explicit-field').length`
   - `childrenIndexCount = relations.filter(... 'curated-v1-children-index').length`
   - `expectedMaterialized = explicitCount + admittedChildrenIndex`
   Then #2450's data change flows through with no edit to #2447.
2. **Merge #2450 first**, then rebase #2447 with derived expectations. This is the
   only order in which #2447 can be green on arrival.
3. Do **not**: relax the assertions, delete them, or mark them
   `continue-on-error`. These are the only checks that notice kinship data drift.

## 7. Classification

- **FACT** — #2447 exits 0 on `d967aeb45` (171 rows, 159 explicit).
- **FACT** — #2447 exits 1 on #2450's data, message `Explicit curated parent
  authority count drift` (170 rows, 158 explicit).
- **FACT** — the assertion is `=== 159` at line 123 and `=== 171` at line 140.
- **FACT** — #2450 removes exactly one explicit parent row (rahab→salmon).
- **DERIVED** — no merge order makes both green unmodified.
- **UNVERIFIED** — whether #2447's author already plans to rebase onto #2450.
  Nothing in the diff says so.

## 8. Reproduction

```bash
git worktree add --detach /tmp/sA d967aeb45113b73d459c226d9a58f8700138e128
( cd /tmp/sA && node scripts/genealogy-publishable-runtime-contract.mjs ); echo "A=$?"   # 0

git worktree add --detach /tmp/sB 430e55722193e1c7364521f9f554df9a1a338342
git -C /tmp/sB checkout d967aeb45113b73d459c226d9a58f8700138e128 -- \
    scripts/genealogy-publishable-runtime-contract.mjs \
    src/components/genealogy/publishableAdapter.mjs
( cd /tmp/sB && node scripts/genealogy-publishable-runtime-contract.mjs ); echo "B=$?"   # 1
```

No file in #2447 or #2450 was modified to produce this report.
