# Arena production recovery and browser-contract handoff

Date: 2026-12-27 (UTC session date). Branch: `arena/7c22acbb-gb-is-my-strength`.

## Production root cause

The last live pointer still names release `67426ef82a6058baed056f3bee00da08af93f7d5`.
Its immutable manifest and live `/sw.js` agree on a 12,377-byte worker with SHA-256
`fb20732b52a41d5c8fac1a23b9bd64913ea8ac65e4af4df52f1c9b38ea60dcce`.
The failed candidate at `2c0a9bb7c91ed7cb1173c8488177877aeb79373b` had different
worker bytes but reused `gb-v264-reader-w57-candidate-20261217`.

Running the actual `inspectTransition` function with those captured inputs reproduced
`changed worker reuses live generation`. This is the protective preflight stopping
promotion, not a reason to remove or weaken it. Commit `7069eaa5b3ae17748e7ef5a47201130211bd5544`
advances the governed generation to `gb-v265-production-recovery-20261227` in the
worker, baseline, and offline matrix.

The fixed candidate replay returned `PASS` / `forward`. The release-pipeline contract,
cache-bust authority check, production-like build, SW dist readiness, and dist
publication audit with Pagefind passed in the isolated candidate. Remote merge and
live deployment remain pending owner disposition and remote verification.

## Browser contract evidence

PR #2613 head `1f4e4bb593bf4749f843c283053a1c3be200a081` was checked directly; its
three contract blobs matched the tested originals. The handoff patch is
`audit/patches/pr2613-browser-contract-hardening.patch`; it applies cleanly to that
head and does not change product CSS. Its empty context rows are written without a
trailing indicator space so the repository-wide whitespace gate remains intact;
`git apply --check` and byte-for-byte comparisons were rerun after that normalization.

The original popup contract returned exit 0 / PASS when WebKit could not launch.
The hardened contract returned exit 1 / no PASS with only 2/4 combinations measured.
With Chromium, the hardened candidate contract passed both combinations using real
selection, visible non-inert popup state, and hit-testing of every button (44x44
on touch and 36x36 on desktop).

The original route matrix failed `/izbrannoe/` solely for signed overflow `-15`.
The hardened matrix passed all 12 rows while still failing a positive-overflow
fixture (1232 and 976 pixels). The atlas hardening passed 2/2 combinations with its
existing owner-decision warning preserved.

See `sw-transition.json`, `browser-contracts.json`, and `logs/` for the exact
machine-readable results and captured command output.

## Owner coordination

PR #2616's protective lane-collision guard identified earlier owners #2575, #2580,
and #2591. Coordination requests were left on those PRs and on #2616. No ownership
claim was changed and no protective check was bypassed.
