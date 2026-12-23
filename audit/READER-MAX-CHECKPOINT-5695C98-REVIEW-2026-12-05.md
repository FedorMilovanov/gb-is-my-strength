# Reader MAX checkpoint review — `5695c98`

**Diagnostic ID:** `GB-READER-CHECKPOINT-5695C98`
**Mode:** read-only source/CI audit; this note is the only change on the auditor branch.
**Auditor branch/base:** `arena/ac9548a2-gb-is-my-strength` / `c0200e456a509fc445cf3243c86ef641698e2123` (clean at review start).
**Candidate:** `checkpoint/max-gb-reader-2525-2583-20261222` at `5695c98b55e9135238b72a8b04366b366a58f5ff`.
**Adjacent work:** #2583, #2525, #2561 and #2536 checked for current exact heads; no branch was modified.

## Initial checkpoint snapshot

These statements describe the first readback, not the current PR state:

- The checkpoint ref existed at `5695c98…`; there was no PR with that branch and no status checks/check runs on the checkpoint commit itself.
- #2583 was then an open draft at `78a85d0…`; its green checks applied to that old head only.
- Compare `78a85d…` → `5695c98…` reported 6 commits and 27 changed files.
- The original review did not modify Reader product files.

## Current readback before merging this note

- Remote `main` is still `c0200e456a509fc445cf3243c86ef641698e2123`.
- The checkpoint is no longer isolated from the active Reader PR: #2583 remains open/draft and its current head is `8c68656e4efcbb16e6cd952d4260f930e7a84f3d`. Compare from checkpoint `5695c98…` to that head shows three follow-up commits: `1fc27564` (restore a 28px-wide mobile rate target), `b9f10dd8` (keep that target usable and tune Analytics centring), and `8c68656e` (align a rail action stability contract). The checkpoint is therefore an ancestor of a newer PR candidate, not the final PR head.
- At current #2583 head `8c68656…`, the hosted Reader Controls Accessibility check passes, but `Chromium + WebKit full-site menu contract` fails. Other listed checks pass; two optional autofix jobs skip. The failed job log could not be retrieved in this environment (GitHub log download returned EOF), so the failure’s cause and relation to the Reader changes remain unclassified. Do not call #2583 merge-ready or transfer its old green status.
- The owner’s latest #2583 comment records local evidence on `8c68656…`: 41/41 Chromium share/print interaction checks after adjusting the native-rail hit-size floor, and separately confirms the full-site menu failure remains unexplained. The comment explicitly says this is not WebKit/Firefox/device acceptance and leaves W57/mobile speedrail and owner visual acceptance open. This is owner-reported evidence; I did not rerun that local harness.
- The 24px rate width identified in the checkpoint was raised to a fixed 28×44px at 375–460px in the current PR head. Contracts now require at least 28px and bound the Analytics optical delta. This remains narrower than a square 44×44 target; no owner visual verdict or explicit acceptance of that compromise is recorded in the reviews read here.
- #2525 is still open/draft at `7fd57bba…`; #2561 remains open/draft and blocked at `6685a32…`; #2575 remains open/draft and behind at `f373e901…`. These are separate lanes and were not modified.
- The latest GitHub Pages deployment record is a successful deployment of `main@c0200e4…` to `https://gospod-bog.ru/`. This is GitHub deployment evidence only; direct live-byte/browser verification was not performed here.
- This auditor branch contains only this report. No Reader product files or another agent’s branch were changed.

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

**Status:** `PARTIAL / NEWER PR HEAD HAS ONE UNCLASSIFIED HOSTED FAILURE`. No source defect is confirmed by this read-only pass; no visual acceptance is inferred. The checkpoint is preserved as an ancestor of #2583’s newer `8c68656…` head. The current PR head has a passing Reader Controls Accessibility check but a failing Chromium/WebKit full-site menu contract whose logs were unavailable; classify and resolve that failure on the active owner branch. Keep #2583 and #2525 unmerged per owner restriction, and obtain explicit visual acceptance separately before any Reader release.

**Evidence boundary:** this review inspected GitHub refs, commit metadata, compare patches, test source and component source. It did not run a browser against `5695c98…`, inspect the reported 136-frame local gallery, or verify a live deployment.
