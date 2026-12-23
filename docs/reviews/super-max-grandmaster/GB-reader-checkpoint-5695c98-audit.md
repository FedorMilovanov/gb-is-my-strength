# GB Reader — read-only audit of MAX checkpoint `5695c98b`

**Mode:** read-only auditor; no product edits, PR/branch mutation, comments, or push.
**Subject:** the three new Reader commits available on `checkpoint/max-gb-reader-2525-2583-20261222`, not the stale PR #2583 head alone.

## Exact refs and status

- PR #2583 is **OPEN / Draft / CLEAN**, base `lane/system-reader-selection-safety-20261210@7fd57bba81f1bdf2329fd9a54ba673fdead7a05b`, head `arena/f4bdf44c-gb-is-my-strength@78a85d0dcd3736ba21739001ca435b2a57a72d69`. Its current check readback is **20 PASS, 2 SKIPPED, 0 FAIL**; the reviews and review comments APIs returned none. These checks apply to `78a85d0`, not the later checkpoint.
- MAX's checkpoint ref exists remotely at `5695c98b55e9135238b72a8b04366b366a58f5ff`; `78a85d0` is an ancestor and six commits follow it. The three new commits are `68af8195`, `4afe564e`, and `5695c98b`; each carries `Writer-Lease: max-gb-solo-reader-20261219@4`. The checkpoint is not PR #2583's head.
- Exact checkpoint has **0 check runs and no status contexts**; `gh run list` returned no runs for that SHA. The GitHub green state for PR #2583 cannot be transferred to this tree.
- PR #2525 is still OPEN/Draft at `7fd57bba` and is the base lane; its checks are separate evidence. PR #2561 is OPEN/Draft/BLOCKED at `6685a32e`; its current checks include a `guard` failure. PR #2575 is OPEN/Draft/BEHIND at `f373e901`; its current checks also report a `guard` failure. No branch or PR was changed.
- Session checkout remains `arena/92044a4b-gb-is-my-strength` at local `3f8f9d9d`; remote ref is already `1d0f7098`. Existing local changes remain `M docs/atlas/README.md` and `?? docs/reviews/super-max-grandmaster/`. I did not push this stale checkout.

## Source and test-contract review at `5695c98b`

### Supported progress (source assertions, not a replay)

1. **Mobile Analytics hit ownership:** `GillSeriesMobileBar.astro` clamps the shifted ink to the Analytics button's own right edge. The updated a11y contract evaluates its visible bounds and `elementFromPoint`, then actually taps the last visible letters and asserts the Analytics TOC opens while the speed control remains collapsed. The source matrix includes the requested 375, 390, 414 and 430 widths (plus intermediate widths).
2. **Quiz no longer shares the card scroller:** `reader-analytics-study.js` now moves the single `#gbAnalyticsStudy` to `#npUResearch` itself; it is a sibling of `.np-u-right-scroll`. W57 styling reverses the quiz details' flex order so the summary remains at the bottom and the drawer grows upward. The source-handoff contract checks dock separation and bottom position, upward opening, drawer bounds/scrolling, then scrolls to the last visible source/accordion and verifies its center is actually hit and the card toggles while Quiz stays open. It repeats the critical reachability witness at 900px and 500px viewport heights.
3. **W127 comparison:** the contract no longer requires a duplicated search inside Analytics. It requires exactly one top-bar search and none in the Marginalia sheet; the quiz's geometry/type is compared with each standalone non-Scripture accordion rather than the Scripture group that has a different adjoining-corner role.
4. **Play/rate visual direction:** checkpoint CSS removes the dark playback halo/pulse and badge shadow, sets a restrained burgundy selected-rate treatment, and requests lining/tabular figures. The Play geometry test source now covers Chromium, Firefox and WebKit at widths 320, 375, 390, 414, 430, 480 and 1440, setting dark mode and checking real Play clicks, ring alignment, no overflow, no Play shadow/filter, and a distinct speed hit target.
5. W57 source tests cover the 1121px rail threshold and 1359→1360 transitions; the visual QA matrix includes 1121×800, 1280×800, 1366×768, and other desktop sizes. The desktop dark Play state is source-tested at 1440 through rest/hover/playing/paused states. These are authored test assertions, not evidence that the checkpoint's browser run executed.

### Residuals / audit cautions

1. **Mobile speed hitbox was deliberately narrowed:** at 375–430px, the actual speed button is 24–31px wide by 44px high (the CSS clamps its width; the new tests lower the old 44px-width expectation to 24px for 375–455px). The six choices in the opened speed rail remain tested at ≥43px, but the closed trigger's width is now a product/accessibility trade-off, not a 44×44 target. The tap witness checks the button center/ownership and the Analytics edge, not the full usable edge of the narrower speed target. Owner should accept this explicitly after seeing the frame; do not call it a test-only adjustment.
2. At 375–389px the Analytics label is explicitly reduced to `10.5px`. The contract asserts full text/containment and the edge tap, but it does not impose a text-size/legibility floor. The user asked for centered, legible mobile Analytics; the source implements bounded centering but this visual criterion still requires a frame/owner check.
3. The exact repository does not contain the described 136-frame gallery or a report keyed to `5695c98b`; the Windows path from the transferred chat is not accessible in this workspace. I did not see the images. The source tests cover pieces of the requested light/dark, viewport and route matrix, but do not by themselves prove owner visual acceptance of the full matrix.
4. **Keep #2561 telemetry:** the exact checkpoint's `js/floating-cluster-controller.js` still contains the old `ym(108353327, …, {reason})` events. #2561's separate patch changes this same file's TTS telemetry to counter `108779157` and categorized failure data. The checkpoint modifies the series-rail reading-line logic in a different function, so this is not evidence that the new hunk removed the telemetry; it is a concrete final-tree integration requirement. #2561 is still blocked and must remain a separate lane.
5. **Keep #2575 controls:** #2575 and the Reader checkpoint both touch `css/floating-cluster.css`; #2575 adds the settings handle/font-step targets, while the checkpoint changes Play emphasis, rate badge and W57 rail settings visibility. The reviewed CSS hunks are separate, but no combined tree has been built. Both also affect generated asset-version/service-worker references, so the final integrated tree must regenerate and validate the cache versions rather than selecting either branch's old values.

## Checks I could run here

- Exact source-only syntax checks passed for nine modified `.mjs`/`.cjs`/`.js` files (`node --check`).
- `git diff --check 78a85d0..5695c98` passed.
- This environment has no `node_modules` or installed Chromium/Firefox/WebKit, and the checkpoint has no hosted run. I therefore did **not** claim a production build, browser replay, 136-frame inspection, or visual acceptance.

## Disposition

The three checkpoint commits have credible source-level fixes and stronger targeted test contracts; the user-reported local outcomes are plausible but are not independently verified on `5695c98b` here. The two narrow mobile design trade-offs and the inaccessible gallery still need exact-head frame review/owner acceptance. Before any combined PR-ready tree, run checks on a head that includes the checkpoint and preserve #2561 telemetry plus #2575 settings behavior. Keep #2525, #2561, #2575 and #2583 as separate work/ownership lanes; this audit does not authorize cherry-picking, merging, pushing, or taking MAX's Writer Lease.

**AuditRepo note:** the canonical `verified/MASTER_BUG_MATRIX.md` belongs to the separate AuditRepo, which is not mounted/connected in this workspace. This GB-repo note records the evidence and dispositions locally; it does not claim that the AuditRepo matrix was updated.

**Clock note:** live GitHub objects returned commit/update timestamps of 2026-12-22, later than the session date supplied to this audit (2026-12-05). Ref SHAs and current API statuses were used; those timestamps are not treated as reliable chronology.
