# MAX SOLO wave4 — current delta and read-only atlas audit

Status: detached/read-only verification and preservation. No product edit, PR mutation, merge, deployment, or production claim.

## Preflight delta

- Assigned branch/HEAD unchanged: `arena/df1fa29c-gb-is-my-strength` / `01dda685ebaa8abc6a92c77ceb59936e562314d1`.
- Remote `main` unchanged: `4c46b1693e19cc81ee27bc84f00524d5fe154745`.
- Assigned preservation baseline unchanged: 19 tracked modifications; current `core.abbrev=7` diff still matches the canonical wave2 patch, SHA-256 `5bde418cbda89684854517830a29760f13c9ced7b430dcc98e2522b85739bed9`.
- Open PR count increased from 23 to 24: new #2623. #2613 and #2619 heads changed; #2619 base is now current main. The assigned remote ref is still absent; PR #2610 remains the only head-branch PR readback and is merged. Arena `pr_open` metadata still needs reconciliation before remote mutation.
- Full local/main reconciliation and original untracked hashes remain in `docs/preservation/MAX-SOLO-WAVE3-CURRENT.json`; this addendum does not duplicate that inventory.

## Read-only exact-head audit: #2623

- PR: #2623, `atlas: reliability package (finite guards, invariants, placement browser CI) + reconcile 10 stale Levant placements`.
- Exact head audited: `775d5a8620e582a58056238cc5602b55d24660d9`; base: `4c46b1693e19cc81ee27bc84f00524d5fe154745`.
- Scope: 25 files, +1464/-60, including atlas reliability guards, data reconciliation, and a new browser workflow. No assigned-checkout file was edited and no lane ownership was taken.
- Detached worktree: `/tmp/max-wave4-pr2623`; pinned Node `22.23.4` / npm `10.9.9`; `npm ci --no-audit --no-fund` PASS, 378 packages.
- PASS: `scripts/atlas-gate-g2-contract.mjs` (positive and negative controls).
- PASS: `scripts/atlas-inventory-write-guard-contract.mjs`.
- PASS: `scripts/atlas-label-audit-model-contract.mjs`.
- PASS: `scripts/atlas-labels-freshness-contract.mjs`.
- PASS: `scripts/atlas-marker-pile-contract.mjs`.
- PASS: `scripts/atlas-placement-invariant-contract.mjs` — 113 single-map and 14 multi-map placements checked.
- PASS: `scripts/atlas-labels-freshness-check.mjs`.
- PASS: `scripts/atlas-placement-consistency.js --check` — 123 places / 127 placements, 0 hard and 0 soft drift.
- PASS: `scripts/atlas-inventory.js --check` — 11/11 maps, content parity preserved; read-only mode.
- The new `scripts/atlas-placement-browser-contract.mjs` was not run: it requires dist plus Playwright Chromium, which is unavailable in the current cache. Remote CI for this head was still queued/in_progress at inspection (15 check runs: 4 success, 1 skipped, 10 pending); the final readback confirmed the same head and counts. These local passes are not a substitute for that CI or browser witness.

## Preservation and next safe block

- Before adding this addendum: 19 tracked / 44 untracked. Adding this Markdown file and its JSON sidecar makes 46 untracked paths; the original bytes and wave3 manifest remain intact.
- Next: refresh #2623 exact-head CI, then run its placement browser contract when Chromium and an owned verification scope are available. Do not edit #2623 or other foreign lanes without explicit handoff.
- Browser/full-static-publication and live deploy/SW evidence remain separate outstanding gates.

Machine-readable delta, exact commands, logs, CI snapshot, and hashes: `docs/preservation/MAX-SOLO-WAVE4-CURRENT.json`.
