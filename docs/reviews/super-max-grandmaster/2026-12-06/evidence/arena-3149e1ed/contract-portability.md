# Contract portability — what these gates need to run

**Lane:** `arena-3149e1ed` · **Head:** `2854777de0`

A gate that only runs in its author's environment is not a gate. This records the
dependency surface of the three contracts this lane ships, and checks it by
execution rather than by reading the imports and hoping.

---

## 1. Dependency surface

| contract | imports | needs `npm ci`? | needs network? |
|---|---|---|---|
| `map-engine-version-sync-contract.mjs` | `node:fs`, `node:path`, `node:url` | **no** | no |
| `workflow-matrix-integrity-contract.mjs` | `node:fs`, `node:path`, `node:url` | **no** | no |
| `genealogy-g01-g02-composition-contract.mjs` | `node:fs`, `node:path`, `node:url` | **no** | no |

All three resolve the repository root from their own location via
`fileURLToPath(import.meta.url)`, not from `process.cwd()`.

## 2. Verified by execution, from a foreign working directory

```
cd /tmp
node /home/user/gb-is-my-strength/scripts/map-engine-version-sync-contract.mjs        -> exit 0
node /home/user/gb-is-my-strength/scripts/workflow-matrix-integrity-contract.mjs      -> exit 0
node /home/user/gb-is-my-strength/scripts/genealogy-g01-g02-composition-contract.mjs  -> exit 1
```

The third exits 1 because the rahab/salmon contradiction is present on this
corpus — the expected result, not a portability failure. The point of the test is
that all three **ran** from `/tmp` and read the correct tree.

## 3. Where the steps actually run

Neither workflow sets `working-directory` on these steps, so both run at the
repository root — consistent with the cwd-independence above, and not relying on
it either.

## 4. Ordering hazard in `node-toolchain-contract.yml` (recorded, not changed)

The job `exact-pins` runs, in this order:

```yaml
run: |
  node scripts/check-workflows.js
  node scripts/workflow-matrix-integrity-contract.mjs
  node scripts/node-toolchain-pin-contract-test.mjs
  node scripts/run-actionlint-contract-test.mjs
```

The matrix contract runs **second**, before the pin test. That matters: the pin
test fails in this sandbox on untouched `main` (npm 10.9.8 present vs 10.9.9
pinned). If CI reproduces that, the job stops at step 3 — but my step has already
executed and its own failure would have stopped the job first. The reverse
ordering would have hidden the matrix result behind an unrelated environment
mismatch.

No `npm ci` step exists in this job, which is why a dependency-free contract is
the correct design for it. A contract needing `js-yaml` or `yaml` would have had
to add an install step and slow the job.

## 5. What this does NOT establish

Portability is not execution. **No GitHub Actions run has ever executed on this
branch** (see `ci-execution-status.md`). Section 2 proves the scripts are
cwd-independent and dependency-free in this sandbox; it does not prove the CI job
reaches them.
