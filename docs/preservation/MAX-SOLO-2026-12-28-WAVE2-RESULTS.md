# MAX SOLO wave2 results — 2026-12-28

Status: isolated evidence only. No PR mutation, merge, deployment, production recovery, or owner-approved integration.

## Assigned workspace

- Branch: `arena/df1fa29c-gb-is-my-strength`; HEAD at wave2 start: `01dda685ebaa8abc6a92c77ceb59936e562314d1`.
- Original tracked modifications: 19. Original untracked paths: 36. After the six additive results files in this record, current untracked paths: 42; tracked modifications remain 19.
- Current main before this results record: `475e575d387399f5a846abfe44b98f1610378f2d`.
- These documents and JSON sidecars are additive evidence. They do not replace or certify restoration of the vanished old backup.
- Original wave2 tracked patch: `audit/patches/max-solo-wave2-tracked-2026-12-28.patch`, 127065 bytes, SHA-256 `5bde418cbda89684854517830a29760f13c9ced7b430dcc98e2522b85739bed9`.
- Preservation recheck: `git -c core.abbrev=7 diff --binary` is byte-identical to that patch (`cmp` PASS). Plain `git diff --binary` uses 9-character object IDs and hashes to `fc57c64a35023fc04e78031590606dbaef98d1d8fc48702a1cba11d1ad808a45`; the 76-byte difference is index-line formatting only, not a working-tree content change.
- Original wave2 inventory: `docs/preservation/MAX-SOLO-2026-12-28-WAVE2.json`; final SHA-256 `1950f2cc709008722cb85722c65bc2e5f47a7f97dbc950880aced02c695205c8`.

## Exact #2404 manifest overlay on current main

- Detached base worktree: `/tmp/max-wave2-base` at `475e575d387399f5a846abfe44b98f1610378f2d`.
- Exact PR head: `6183b59f75fec1ffe09c83b53cf09622b403e80a`; its current recorded base is `18500079d6ff7b0379485121f669efbd39d6fbb3`, not the local main used for this overlay.
- Only PR `package.json` and `package-lock.json` were overlaid into this detached worktree; no assigned-checkout source file was changed. This is a dependency-overlay probe, not an exact-PR-head build.
- Pinned `node@22.23.4`, `npm@10.9.9`; `npm ci --no-audit --no-fund`: PASS, 378 packages. A repeated install left the lock SHA-256 unchanged.
- Overlay `npm run strangler:build:production-like`: PASS, 115 pages; legacy copy 1088 files / 77049 KB; post-build guards passed.
- `npm audit --json`: exit 1, 8 findings = 5 moderate + 3 high, 0 critical. Names: `@astrojs/mdx`, `astro`, `css-select`, `css-what`, `domutils`, `parse5`, `semver`, `svgo`.
- Key exact versions: `@xyflow/react 13.0.3`, `@xyflow/system 1.0.1`, React/ReactDOM `19.3.1`, Astro `7.4.12`, `@astrojs/react 6.0.4`, parse5 `7.3.0`.
- Evidence patch: `audit/patches/max-solo-pr2404-exact-2026-12-28.patch`, 6371 bytes, SHA-256 `6c5a521543e16a3c68f3eed28eabb62e376dbca17eb6fb6bace0399993b08c42`.
- Overlay package SHA-256: `da9563f48ad7c3e5426cc5f203047ab003df3d28456c359a603f1ed49605ee38`; lock SHA-256: `e17e5de30d0336665936f7dddf335a1498a11e04e3e6ccce8c206f7dc7de1a0b`.
- Log: `/tmp/max-wave2-pr2404-build.log` (temporary, not durable preservation).

## Exact #2563 manifest overlay on current main

- Detached base worktree: `/tmp/max-wave2-2563` at `475e575d387399f5a846abfe44b98f1610378f2d`.
- Exact PR head: `8945fa43f382bcbefa2a5ff702b204921031f55d`.
- Only PR manifests were overlaid. Pinned `npm ci`: PASS, 378 packages.
- Exact `npm audit --json`: exit 1, 8 findings = 5 moderate + 3 high, same eight names as above.
- Overlay production-like build: FAIL at the existing guard, exit 1, before Astro check/build:
  `ASTRO 7 SATTERI CONTRACT: FAIL — @astrojs/mdx must support native Satteri 0.4.x`.
- Cause verified from installed metadata, not assumed: `@astrojs/mdx 8.2.1` declares Satteri peer `^0.5.0` and Astro peer `^7.5.0`; `astro 7.5.3` depends on Satteri `^0.5.1`; installed Satteri is `0.5.1`. The repository guard explicitly requires native Satteri `0.4.x`. The guard was not changed or bypassed.
- Exact PR versions include Astro `7.5.3`, MDX `8.2.1`, Satteri `0.5.1`, RSS `4.0.20`, sitemap `3.7.8`, dagre `3.1.5`, Playwright `1.66.1`; parse5 remains `7.3.0`.
- Evidence patch: `audit/patches/max-solo-pr2563-exact-2026-12-28.patch`, 98488 bytes, SHA-256 `5d1938789b0f85fc1c0086d1962664bcbf7cf2717675353a30b7f787f8d65a60`.
- Overlay package SHA-256: `3b8ce572676995774f245887444f21d6102871caa42249c25752f9f7f61d6b1f`; lock SHA-256: `4d7f14f00d681db0f93777d8abce45a327770c0d21df6b78e9311bbbc6030519`.
- Log: `/tmp/max-wave2-pr2563-build.log` (temporary).

## Separate compatible-subset probe (not PR #2563)

- Detached base worktree: `/tmp/max-wave2-2563-compatible` at `475e575d387399f5a846abfe44b98f1610378f2d`.
- Purpose: independently test the four other non-major updates while retaining guarded Astro `7.4.12`, MDX `8.1.6`, and Satteri `0.4.10`.
- Tested updates only: RSS `4.0.20`, sitemap `3.7.8`, dagre range `^3.1.5`, Playwright range `^1.66.1`.
- Pinned `npm ci`: PASS, 377 packages; Satteri contract: PASS.
- Production-like build: PASS, 115 pages; legacy copy 1088 files / 77049 KB; post-build guards passed.
- Audit: still exit 1 with the same 8 findings. This probe is not a security remediation and is not a proposed replacement PR.
- Evidence patch: `audit/patches/max-solo-pr2563-compatible-subset-2026-12-28.patch`, 8000 bytes, SHA-256 `11613a2572a066d3e1a7523b3e878d244ba2a18d962db5e154e03006f29f0b8b`.
- Overlay package SHA-256: `d9c583fc4f398247da7823b9add8c58673d14df87403f19bf232ee408cfa5990`; lock SHA-256: `b9bb19003520117ba79baeee992b8faa515c81f80d23cae6018b36d1ec134179`.
- Log: `/tmp/max-wave2-2563-compatible-build.log` (temporary).

## Exact PR-head follow-up

- Fetched the two PR head commits without creating or pushing branches, then used detached worktrees `/tmp/max-wave2-pr2404-head` and `/tmp/max-wave2-pr2563-head`. These are exact-head tests, distinct from the current-main overlays above.
- #2404 head `6183b59f75fec1ffe09c83b53cf09622b403e80a`: pinned `npm ci` PASS (378 packages); lock SHA-256 stayed `e17e5de30d0336665936f7dddf335a1498a11e04e3e6ccce8c206f7dc7de1a0b`; production-like build PASS with 113 pages and 1048 copied files / 76069 KB; raw audit still exit 1 with the same 8 findings. The exact-head security contract exited 1; that head lacks the current dispositions and contract-test files, so the current-main contract result is not transferable to it.
- #2563 head `8945fa43f382bcbefa2a5ff702b204921031f55d`: pinned `npm ci` PASS (378 packages); lock SHA-256 stayed `4d7f14f00d681db0f93777d8abce45a327770c0d21df6b78e9311bbbc6030519`; raw audit still exit 1 with the same 8 findings; production-like build FAIL at `ASTRO 7 SATTERI CONTRACT: FAIL — @astrojs/mdx must support native Satteri 0.4.x`; exact-head security contract also exit 1.
- Curated durable readbacks: `docs/preservation/MAX-SOLO-2026-12-28-WAVE2-READBACKS.json`, SHA-256 `f07bcbcfdfe5d85d46123807ecf9003cf6ca37f0a0d366a28ecc958297062c78`. Temporary build/audit logs remain identified in that JSON.

## PR/CI state

- Fresh open-PR roster saved at `/tmp/max-wave2-open-prs-current.json` contains 23 entries, including #2619. The earlier `/tmp/max-wave2-open-prs.json` is historical.
- #2404 is OPEN at the same head, with recorded base `18500079d6ff7b0379485121f669efbd39d6fbb3`, `mergeable=true`, `mergeStateStatus=BEHIND`; it changes only `package.json` and `package-lock.json`. Its 34 attached check runs are 32 success / 1 skipped / 1 failure (`guard`), with check timestamps on 2026-11-30. The historical `npm-audit` success does not override today's local 8-finding audit; commit status is `pending` with zero statuses.
- #2563 is OPEN at the same head, with recorded base `8d88d38491bf56c19536945b902edeede5272beb`, `mergeable=true`, `mergeStateStatus=BEHIND`; it changes only its two manifests.
- Freshly confirmed additional open PR: #2619, head `8de079ea30206e05ae3548d8bb910ff4c8e46cce`, base `475e575d387399f5a846abfe44b98f1610378f2d`, title `fix(glossary): retry hydration after network recovery`.
- #2619 file inventory saved at `/tmp/max-wave2-pr2619-files.json`: `js/glossary.js`, `scripts/glossary-runtime-browser-test.js`, `src/lib/asset-version.js`; 3 files, +54/-51. No #2619 build/CI validation was performed here.
- Previously read #2616 head remains `6650eeb05501c0586a598be8055734985f9f93f9` in the saved roster; its previous effective diff was reported as 56 files/+2872/-113. No new #2616 validation was performed.
- Deploy run `52339319830`: `completed/failure` at `475e575d…`; secret run `52297692706`: `completed/failure` at `2c0a9bb7…`. No secret classification was obtained.
- Live `https://gospod-bog.ru/deployments/current.json` and SW reads previously failed with TLS EOF. No production/SW transition is certified.

## Limits and next steps

- Full `validate:static-publication` was not passed in this wave. Print/browser testing was not performed. Compatible-subset and production-like results must not be represented as full validation.
- No dependency candidate was pushed or merged. No foreign PR was edited. No secret value was accessed or attempted to be recovered.
- Refresh exact PR heads and CI immediately before any handoff. Obtain authenticated secret-finding metadata or reproduce with verified tooling. Resolve #2563 only through a reviewed dependency-system change, not by weakening its guard. Preserve the assigned dirty checkout before any further worktree or patch operation.
