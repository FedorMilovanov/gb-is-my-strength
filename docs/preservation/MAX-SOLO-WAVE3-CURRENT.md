# MAX SOLO wave3 — current-state reconciliation

Status: detached/read-only verification and preservation. No product mutation, PR mutation, merge, deployment, or production claim.

## Authority and safety

- Assigned branch: `arena/df1fa29c-gb-is-my-strength`.
- Assigned HEAD: `01dda685ebaa8abc6a92c77ceb59936e562314d1`.
- Remote `main` at inspection: `4c46b1693e19cc81ee27bc84f00524d5fe154745`.
- Mode: SYSTEM verification only. Assigned-checkout files allowed to change: none. Adjacent active PRs: read-only.
- The Arena branch note says `pr_open`; GitHub readback found no remote ref for that branch and found PR #2610 closed/merged for its head. This metadata discrepancy must be reconciled before any push or PR operation; no remote ref was created or changed.

## Local work versus current main

- All **19/19 tracked working-tree files** are byte-identical to their blobs in current main. `git diff 4c46b169… -- <those 19 paths>` has no content or mode diff.
- **11/42 untracked files** also match files now tracked in current main.
- The remaining **31 untracked files** are unique versus current main: 20 PNGs plus 11 local evidence/patch/preservation files. They remain untouched.
- Therefore there is no unique tracked product delta relative to current main to commit. This is blob/file equivalence, not an ancestry claim: old HEAD `01dda685…` is not an ancestor of current main.
- Do not reset, recommit, or push the old dirty diff. Preserve it as evidence.
- Canonical tracked patch: `audit/patches/max-solo-wave2-tracked-2026-12-28.patch`, 127065 bytes, SHA-256 `5bde418cbda89684854517830a29760f13c9ced7b430dcc98e2522b85739bed9`; current `core.abbrev=7` diff matches it byte-for-byte.
- Pre-report untracked inventory: 42 files / 60896747 bytes; inventory SHA-256 `2e7efaa7ae8b1e9d325330573101a3842afbb661dff558f9db45d348c769f13f`. Full hashes and the main comparison are in `docs/preservation/MAX-SOLO-WAVE3-CURRENT.json`.

## Active collision map

Exact local-path overlaps were found with open PRs #2575, #2580, #2615, #2616, #2619, and #2621. In particular, #2619 overlaps `js/glossary.js`, `scripts/glossary-runtime-browser-test.js`, and `src/lib/asset-version.js`; #2615 overlaps the editorial updates files; #2621 overlaps the Konfessii app HTML. No colliding file was edited.

## Exact current-main verification

Detached worktree: `/tmp/max-wave3-main` at `4c46b1693e19cc81ee27bc84f00524d5fe154745`.

- Pinned Node `22.23.4` / npm `10.9.9`: root `npm ci --no-audit --no-fund` PASS, 378 packages.
- PASS: `scripts/glossary-trust-boundary-source-test.js`.
- PASS: `scripts/glossary-contract-audit.js` — 131 terms, 380 aliases, 907 source files.
- PASS: `scripts/glossary-placement-normalizer-test.js`.
- PASS: `scripts/editorial-updates-contract.mjs` — 2 published meaningful updates / 2 ledger entries.
- PASS: `scripts/reader-projection-source-contract.mjs` — 74/74 checks.
- PASS: `scripts/legacy-reference-inventory-audit-contract-test.mjs`.
- PASS: mixed-script HTML assertion through `scripts/lib/mixed-script-tokens.js`.
- PASS: `scripts/konfessii-historical-evidence-contract.cjs`.
- Existing nested 3D workflow reproduced in the detached tree: nested `npm ci` PASS (209 packages), nested `npm audit --audit-level=moderate` PASS with 0 vulnerabilities, React/Vite build PASS, and `scripts/konfessii-3d-source-repro-contract.cjs` PASS. Parity SHA-256: `906273acee97c360460a0fc1149d3f5331bdf7f42173d940ea014405180149e1`; compiled bytes: 2242095.
- Full `npm run strangler:build:production-like` on current main: PASS — 115 pages, 1088 copied files / 77049 KB, and all post-build guards passed. Log: `/tmp/max-wave3-main-production-like.log`.
- Browser scripts were not run because Playwright Chromium is not installed in the available cache. Full static publication was not run; the production-like build above is not a browser or full-static-publication pass.

## CI and handoff snapshot

- Current-main check-runs first page: 100 entries = 15 success / 84 skipped / 1 cancelled (`Build and validate immutable release candidate`). Latest listed main workflow run `52427103794` is `in_progress`; current main is not certified fully green by this snapshot.
- #2616: 56 success / 4 skipped / 2 failure, including `guard` and full-site menu contract.
- #2617: 8 success / 1 skipped; foreign lane, not taken over.
- #2619: 40 success / 2 skipped / 5 failure.
- #2621 at the inspection head `545758bd…`: 16 success / 2 skipped, but behind; foreign lane, not taken over. Its head later moved, so this result is historical.
- #2622: 33 success / 3 skipped / 3 failure plus checks still in progress; foreign lane, not taken over.
- Final remote refresh: `main` remains `4c46b169…` and the open roster remains 23 PRs. #2613 moved to head `9bde08c58810e3f711f70a3dd8bf005c2de9880a`; #2621 moved to head `cfdc30ea7b3ed215f928f94b4bbb24530622ebcf` with base now `4c46b169…`. Their prior CI results must not be transferred to the new heads.
- Full machine-readable CI summaries, final head changes, collision details, local/main blob comparison, and untracked hashes are in `docs/preservation/MAX-SOLO-WAVE3-CURRENT.json`.

## Next safe block

1. Preserve the 31 unique local evidence/PNG files; do not delete or overwrite them.
2. Reconcile the assigned branch/PR metadata before any remote mutation.
3. Refresh exact heads and CI before evaluating any handoff. Do not take over #2616, #2617, #2619, #2621, or #2622 without explicit ownership/handoff.
4. Run the relevant browser matrix and full publication barrier when a Chromium runtime and an owned scope are available; separately obtain live deploy/SW evidence before any production claim.

Adding this Markdown file and its JSON inventory makes the final untracked count 44; the original 42-file baseline remains unchanged.
