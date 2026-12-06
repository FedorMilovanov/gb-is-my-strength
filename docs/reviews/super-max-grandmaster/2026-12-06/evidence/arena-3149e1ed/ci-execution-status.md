# CI execution status — what actually ran, and what did not

**Lane:** `arena-3149e1ed` · **Head when measured:** `1a6b62e4c`
**Purpose:** prevent this lane's work from being read as "verified in CI" when it was not.

---

## 1. The uncomfortable fact

**Zero GitHub Actions runs have ever executed against this branch.**

```
$ gh run list --branch arena/3149e1ed-gb-is-my-strength --limit 20
(empty)

$ gh run list --limit 100 --json headSha --jq '[.[]|select(.headSha|startswith("1a6b62e"))]|length'
0
```

This was verified, not assumed, and it is the single most important qualification
on every result this lane has published.

## 2. Why — it is structural, not a failure

All the gates this lane added are reachable only through `pull_request` or a
`push` to `main`:

| workflow | trigger | can fire on my branch? |
|---|---|---|
| `map-keyboard-contract.yml` | `pull_request` + `push: branches: [main]` | **no** |
| `node-toolchain-contract.yml` | `pull_request` + `push: branches: [main]` | **no** |

There is **no open PR from this branch** (by instruction: this lane does not open
PRs on files owned by others) and no direct push to `main` (by instruction). Both
triggers are therefore unsatisfiable for `arena/3149e1ed-gb-is-my-strength`.

**The workflows themselves are healthy.** Both have green runs on other lanes'
branches the same day:

```
Map Keyboard Contract     2026-12-06  arena/cc70cc23  completed/success
Node Toolchain Contract   2026-12-06  arena/cc70cc23  completed/success
Node Toolchain Contract   2026-12-06  arena/d381e0c7  completed/success
```

So this is "not executed here", not "broken". The distinction matters and must not
be collapsed into a PASS.

## 3. What this means for each claim this lane made

| claim | basis | CI-verified? |
|---|---|---|
| version-sync contract passes on main | local execution | **no** |
| version-sync flags #2454 with 8 drifts | local, in a worktree of that head | **no** |
| 25/26 PRs pass version-sync | local, per-head worktrees | **no** |
| matrix integrity passes on 86 workflows | local execution | **no** |
| the contracts are correctly wired into CI | static reading of the YAML | **no** |
| #2456's gate fails on its own head | local, in a worktree of that head | **no** |

Every one of these is a **locally reproducible measurement**, not a CI result.
They are honest measurements — each was produced by running the code, with a
recorded command, against the exact commit named. They are simply not
GitHub Actions results, and must never be written as such.

## 4. What IS verified beyond the sandbox

Push integrity, via the remote:

- every commit this lane published is confirmed present on
  `origin/arena/3149e1ed-gb-is-my-strength`;
- remote HEAD was compared to local HEAD after each push and matched;
- changed files were read back through the GitHub contents API.

That is publication verification, not execution verification. It proves the code
is on the remote. It proves nothing about whether GitHub ran it.

## 5. The environment caveat that compounds this

`node-toolchain-pin-contract-test.mjs` — which runs in the same job as the matrix
contract — exits 1 in this sandbox even on untouched `main` (npm 10.9.8 present,
repo pins 10.9.9). That step runs **before** mine in the job. If the CI runner
reproduces that mismatch, the job stops at the pin test and my matrix contract
never executes there either. This lane did not weaken or skip that test; the
ordering dependency is recorded so nobody mistakes a future green job for proof
that the matrix check ran.

## 6. What would change this

A single `pull_request` run from any branch touching
`scripts/workflow-matrix-integrity-contract.mjs` or
`scripts/map-engine-version-sync-contract.mjs` would exercise both. Until such a
run exists, the correct status for this lane's CI evidence is:

**NOT RUN — locally verified only.**
