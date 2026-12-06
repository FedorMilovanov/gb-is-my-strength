# BLOCKING: #2456 ships a gate that fails on its own head

**Reported by:** lane `arena-3149e1ed` · **Date:** 2026-12-06
**Subject:** PR #2456 `[A05 BASALISK] Genealogy: fail closed when a pair is both parent and spouse`
**Head:** `24ea14b21b40458da633a2c6740a8f2b4e6fad5c`
**Status:** FINDING — not fixed by me; files belong to #2456.

---

## 1. What was measured

Checked out `24ea14b2` in a detached worktree and ran the contract **the PR itself
adds**, with no modification:

```
$ node scripts/genealogy-v2-relation-type-contract.mjs
Error: Published relation type conflict (a pair is both parent and spouse):
       rahab--jos-2-1|salmon--rut-4-20
    at file:///tmp/p2456/scripts/genealogy-v2-relation-type-contract.mjs:46

$ echo $?
1
```

The PR adds this step to `.github/workflows/genealogy-v2-publishable-contract.yml`
(line 64) and adds `node --check` for its library. The workflow triggers on
`data/genealogy/v2/**` (line 9), which is exactly where the offending rows live.

**So: merging #2456 makes `Genealogy v2 Publication Safety` red on its own
commits, and red on any subsequent PR touching that data — including the
unrelated genealogy lanes #2443, #2444, #2447, #2450, #2452.**

## 2. Why it fails — it is not a bug in the gate

The gate is correct. The data is wrong.

`git diff --name-only origin/main...HEAD` shows **no data files changed by
#2456** — it is 5 files: one workflow, one report, two libraries, one contract.
It adds an assertion without removing the condition that violates it.

`data/genealogy/v2/publishable/relations.json` on this head still contains both:

```json
{"kind":"parent","from":"rahab--jos-2-1","to":"salmon--rut-4-20",
 "role":"mother","authority":"curated-v1-explicit-field"}
{"kind":"spouse","from":"rahab--jos-2-1","to":"salmon--rut-4-20",
 "authority":"curated-v1-reciprocal-spouse"}
```

Rahab recorded as both Salmon's mother and his wife. Scripturally (Mt 1:5,
Rt 4:20-21) she is his **wife**, so the `parent` row is the wrong one. Both rows
carry `refsStatus: "relation-level-review-pending"` — neither has been reviewed.

This is the same pair my own G01/G02 composition contract reports independently
(`rahab -> salmon`, 1 cross-type contradiction on the same tree), so two
independent instruments agree.

## 3. Ownership of the actual repair

The fix is not to relax the gate — the gate is right. The bad `parent` row must
go. **G01 (#2450) already removes it**: at `430e55722` the composition contract
prints `PASS` with 0 cross-type contradictions.

Therefore #2456 and #2450 are **coupled**: #2456's new gate cannot pass until
#2450's data correction lands (or #2456 carries that data change itself).

## 4. What the owner of #2456 can do

Any one of:

1. **Land #2450 first**, then #2456 — the gate then passes because the bad row is
   gone. Simplest, and respects both lanes' ownership.
2. **Rebase #2456 onto #2450** and include the data correction in #2456.
3. Fix the specific row inside #2456 (remove the `parent` row for
   `rahab--jos-2-1 → salmon--rut-4-20`) and keep the gate as written.

What should **not** happen: weakening the gate, marking the step
`continue-on-error`, or excluding the pair from the check. That would leave the
contradiction in production data and make the "fail closed" claim false.

## 5. Classification

- **FACT** — `genealogy-v2-relation-type-contract.mjs` exits 1 at `24ea14b2`.
- **FACT** — #2456 changes no data file; the contradicting rows are untouched.
- **FACT** — #2456 wires the failing contract into CI (workflow line 64).
- **FACT** — the contradicted pair is `rahab--jos-2-1 | salmon--rut-4-20`,
  both rows `relation-level-review-pending`.
- **FACT** — G01 (#2450) removes the contradiction; contract passes there.
- **HYPOTHESIS (unverified)** — that #2456's author intended the data fix to
  arrive from #2450. The diff does not say so; if that was the assumption, it
  needs to be written down, because merging #2456 alone is red.

## 6. Reproduction

```bash
git fetch origin 24ea14b21b40458da633a2c6740a8f2b4e6fad5c
git worktree add --detach /tmp/p2456 24ea14b21b40458da633a2c6740a8f2b4e6fad5c
cd /tmp/p2456
node scripts/genealogy-v2-relation-type-contract.mjs ; echo "exit=$?"   # exit=1
grep -c '"rahab--jos-2-1"' data/genealogy/v2/publishable/relations.json
```

No file in #2456 was modified to produce this report.

---

## 7. UPDATE — the coupling was tested, not assumed

Section 4 offered "land #2450 first" as a hypothesis. It was then **executed**.

Took #2456's tree at `24ea14b2` and replaced only
`data/genealogy/v2/publishable/{relations,persons}.json` with #2450's
(`430e55722`) versions. Nothing else changed:

| check | #2456 alone | #2456 + #2450 data |
|---|---|---|
| `genealogy-v2-relation-type-contract.mjs` | **exit 1** | **exit 0** |
| `genealogy-g01-g02-composition-contract.mjs` | FAIL (1 contradiction) | **PASS** |

Also verified on #2450's head directly: the `rahab--jos-2-1 → salmon--rut-4-20`
rows go from **2** (parent + spouse) to **1** (spouse only). The parent row is
removed, not re-labeled, and the surviving row is the scripturally correct one.

So the resolution is confirmed by experiment, not inference: **#2450 must merge
before, or together with, #2456.** After that, #2456's gate passes with no change
to the gate itself.

Correction to section 6 note: running #2456's contract on a #2450-only worktree
returns exit 1 because the *file does not exist there* (it is #2456's own script),
not because of a data conflict. The data-level check above is the valid one.
