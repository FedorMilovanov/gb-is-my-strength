# Reader MAX checkpoint review — `5695c98`

**Diagnostic ID:** `GB-READER-CHECKPOINT-5695C98`
**Mode:** read-only source/CI audit; this note is the only change on the auditor branch.
**Auditor branch/base:** `arena/ac9548a2-gb-is-my-strength` / `c0200e456a509fc445cf3243c86ef641698e2123` (clean at review start).
**Candidate:** `checkpoint/max-gb-reader-2525-2583-20261222` at `5695c98b55e9135238b72a8b04366b366a58f5ff`.
**Adjacent work:** #2583, #2525, #2561 and #2536 checked for current exact heads; no branch was modified.

## Current delivery state

- The checkpoint ref exists at `5695c98…`; GitHub reports no PR with that head branch and no status checks/check runs on that commit. This means the candidate’s reported local browser results are not yet independently represented by hosted checks.
- #2583 remains an open draft at `78a85d0dcd3736ba21739001ca435b2a57a72d69` on `lane/system-reader-selection-safety-20261210`. Its current hosted checks pass (two optional autofix jobs skip), but these results cover `78a85d…`, not `5695c98…`.
- GitHub compare `78a85d…` → `5695c98…` reports 6 commits, 27 changed files, 0 commits behind. The candidate is therefore a distinct later state, not the tested #2583 head.
- The local checkout stayed on `c0200e4…`; no product files or remote refs were changed by this audit.

## Source-level review of the requested Reader fixes

### Mobile Analytics / speed control

The checkpoint narrows the Gill speed badge to `--rate-width: clamp(24px, 50vw - 184px, 44px)` for 375–460px while keeping its height 44px (`GillSeriesMobileBar.astro`, candidate lines 357–359, 423–428). At the requested widths this yields a 24px width at 375, 390 and 414px, and about 31px at 430px. The tests explicitly accept a 24px minimum in this range; the height remains at least 44px. This is an intentional geometry change, not by itself a demonstrated WCAG failure. Exact browser evidence for the checkpoint is still pending.

The new alignment logic clamps the visible Analytics ink to the button’s right edge (`GillSeriesMobileBar.astro`, candidate lines 279–318); the updated contract measures whether the whole label remains inside its button and taps the right edge (`reader-controls-a11y-browser-contract.mjs`, candidate diff around lines 931–960). This is a materially stronger assertion than checking only a control’s center.

**Not filed as a defect:** the selected-rate chip is explicitly an aria-hidden visual echo over the Play arc, with `pointer-events:none`; the independent 44px-tall speed button is the rate-menu owner (`ReaderMobileSpeedBadge.astro`, lines 10–17; `ReaderMobilePlayGroup.astro`, lines 12–15; Gill CSS lines 433–443). The updated contract explicitly expects the chip to pass pointer hits through to Play. Do not report that deliberate design as an accidental Play-vs-rate collision without new owner direction.

### Quiz dock / source reachability

The checkpoint adds a separate-row check for the collapsed quiz dock, opens it, scrolls the research content to its final source card, verifies the card is above the open drawer, clicks it while the drawer stays open, repeats at 900px and 500px viewport heights, then checks that collapsing releases the space (`series-quiz-source-handoff-browser-contract.mjs`, candidate diff around lines 222–317). This is relevant interaction evidence, not only a drawer-geometry assertion. The script change itself has not been run by this auditor against `5695c98…`.

### Desktop series rail / dark Play / speed presentation

The candidate updates the W57 checks for the single native rail at 1121/1359/1360px and extends Play geometry checks across multiple mobile widths, dark theme, and post-click state. These are useful test additions. They do not substitute for a run on `5695c98…` or owner visual acceptance of the actual integrated product.

## Disposition

**Status:** `PARTIAL / CANDIDATE NOT EXACT-HEAD VERIFIED`. No source defect is confirmed by this read-only pass; no visual acceptance is inferred. The new checkpoint contains substantial relevant work and should be preserved. The next owner action is to carry this exact candidate into its canonical PR/check path (or otherwise attach exact-head checks), run the relevant browser contracts there, and present the integrated product frames for owner review before any merge/publication claim.

**Evidence boundary:** this review inspected GitHub refs, commit metadata, compare patches, test source and component source. It did not run a browser against `5695c98…`, inspect the reported 136-frame local gallery, or verify a live deployment.
