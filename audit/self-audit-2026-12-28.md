# Self-audit of the Wave II lane, and the state of the repository (2026-12-28, 14:00–15:00 UTC)

Everything below was re-measured in this session against the current tree. Where
a number repeats an earlier document, the earlier document is cited; where it was
not re-measured, it says so.

## 1. What the repository actually looks like right now

| Fact | Value |
|---|---|
| `origin/main` | `2c0a9bb7c` — unchanged since 2026-12-28T11:40Z |
| Net change on `main` since my last full verification (`fc872aa77`) | 10 files, 1091 insertions |
| Lane HEAD | `c84df7ac3` (rebased-on/merged-with `2c0a9bb7c`) |
| Lane product diff | 4 one-line changes + 3 contract scripts |
| `strangler:build:production-like` on `main` | exit 0 |
| `strangler:build:production-like` on the lane | exit 0 |
| Open PRs | 19, of which 8 are drafts |

There is no large audit wave on `main` that I can detect: one audit document was
added in the last three days (`audit/core-runtime-adversarial-2026-12-20.md`).
Substantial unmerged work does exist on branches without PRs — `arena/a5fb5b75`
(83 files), `arena/a9995426` (80 files), `arena/cc70cc23` (38 files). None of them
touches the four shared-chrome files, and none contains the share-button fix, so
they neither collide with this lane nor make it redundant.

## 2. The defect was re-proven today, not recalled

Built `main` at `2c0a9bb7c`, served it, and drove WebKit at 390×844 with
`hasTouch`:

```
FAIL  webkit mobile-touch /rodosloviye/: touch target 36x36 >= 44x44
OK    webkit desktop-fine /rodosloviye/: desktop geometry unchanged at 36x36
```

The dead rule is still in `main`'s `css/site.css`
(`@media (pointer:coarse){.ss-btn{width:40px;height:40px}}`), the base geometry is
still `36px`, and no other lane has fixed it. Built the lane at `c84df7ac3` the
same way:

```
OK    webkit mobile-touch /rodosloviye/: touch target 44x44 >= 44x44
OK    webkit desktop-fine /rodosloviye/: desktop geometry unchanged at 36x36
[share-touch-target] PASS
```

`dist/css/site.css` hashes to `cb37f614` and `dist/index.html` requests
`site.css?v=cb37f614`, so the cache-bust points at the content it was derived from.

## 3. Sweep for the same bug class across the whole stylesheet set

The bug was a shape, not a typo: **a coarse-pointer rule whose selector loses to a
more specific base rule**. I inventoried every coarse size rule in the built CSS —
17 rules across `site.css`, `mobile-hotfix.css` and `tts-download-notice.css` — and
attacked them two ways.

**Browser sweep.** Every coarse rule that is reachable without interaction, on
`/`, `/rodosloviye/`, `/articles/dzhon-gill-chast-2-uchenyi/`, `/map/`, `/karty/`,
`/izbrannoe/`, `/journal/`, `/app/` at 390×844 touch: all take effect. The share
popup is invisible to this sweep because it only exists after a text selection,
which is exactly why the original bug survived so long.

**Specificity sweep.** A static pass flagged three candidates, including
`body.nagornaya-page .bar-icon-btn { width: 38px }` (specificity 21) beating the
coarse `.bar-icon-btn { width: 44px }` (10). Measured in the browser on
`/nagornaya/chast-1/` and `/nagornaya/chast-2/`: `.bar-icon-btn` is `44x44` and
`.btoc-close` is `44x44` anyway, because `mobile-hotfix.css` sets
`min-width:44px!important;min-height:44px!important`. The `width` declaration loses;
the geometry does not. **No second live instance of the bug class was found.**

That is worth stating precisely: the share popup was the only coarse rule with no
`!important` floor to fall back on, competing against an ID-scoped base rule. One
rule, one real defect.

## 4. Why the lane still cannot land — re-verified, not assumed

`guard` remains the only red check on PR #2613 (41 pass / 2 skip / 1 fail), and it
still names `sw.js`:

```
Lane collision guard failed: an earlier active same-repository PR owns overlapping exclusive file(s).
PR #2575 — fix(reader): restore accessible shared Reader settings touch targets   - sw.js
PR #2591 — fix(nagornaya): keyboard-operable footnote popover markers (refs #2548) - sw.js
```

I tried to engineer around it and the attempt is worth recording as a dead end:

- **Move the fix to JS instead of CSS?** `sw.js` precaches 23 JS entries as well as
  11 CSS entries, and `scripts/asset-revision-consistency-test.mjs` requires
  `sw.js` and `src/lib/asset-version.js` to carry the current content hash of every
  governed asset. Any asset edit, in any language, lands in `sw.js`.
- **Skip the `sw.js` bump?** `asset-revision-consistency` then reports the three
  authorities out of concordance, and that check is green today precisely because
  they agree.

So the dependency is structural: the lane must wait, and the guard is doing its job.
Current queue state, measured: `guard` passes for #2575, #2580 and the dependabot
lanes that do not touch shared chrome; it fails for #2613, #2591, #2582, #2563,
#2404.

## 5. Honest weaknesses in my own work

1. **The PR is two orders of magnitude larger than the fix.** #2613 is 165 files,
   +20 176/−4, of which 99 files are audit artefacts, for a four-line product change.
   The body says the tail can be split out; saying it is not the same as doing it,
   and a reviewer with 165 files will not find the four lines that matter.
2. **The three contracts protect nothing automatically.** They are not wired into a
   workflow, so they run only when someone remembers to run them. Until they gate
   CI, their value is latent. The share contract must land *with* the fix (it is red
   on `main` by design); the route matrix and atlas contract pass on `main` today and
   could be wired immediately.
3. **I already published one wrong claim in this session** — that `.gitattributes`
   could exempt the audit captures — and had to retract it in public. The rest of the
   numbers in `audit/post-merge-verification-2026-12-28.md` were re-measured above and
   hold, but that mistake is the right reason to distrust any claim of mine that has
   not been re-measured.
4. **The evidence trail has duplicated pixels.** `audit/evidence` holds 113 PNGs,
   26.9 MB, of which 80 are unique: 33 copies waste 7.5 MB. I did **not** delete
   them, because identical pixels do not mean identical evidence — `main-390-webkit.png`
   and `cmp-mobile-upper-right-vs-candidate-390.png` are the same image making two
   different arguments, and silently collapsing them would falsify the record. The
   duplicate-heavy pattern is still a fair criticism of how I captured evidence.

## 6. What should happen next, in order

**P0 — release `sw.js` (owner decision, one line either way).** Merge #2575 (green
draft since 2026-12-16, 41 pass), or add `superseded by #2613` to its body, or rebase
#2591 out of the way. That single action unblocks both #2613 and #2591.

**P1 — wire the contracts.** Route matrix and atlas contract first: both pass on
`main` now. Share contract together with the fix, never before it.

**P2 — split #2613.** Four lines and three scripts in one PR; the audit tail in
another. This needs either a second branch (owner's call, since this session is
pinned to one branch) or a squash that keeps the tail out.

**P3 — evidence hygiene.** Decide whether 26.9 MB of screenshots belong in git at
all, and whether the duplicated captures should be kept as distinct arguments or
collapsed.

**P4 — the owner-decision defects that are not mine to change:** atlas M-1/M-2,
genealogy G-1 (P2)/G-2/G-3, and the 32×32 card arrows.

## 7. Question back to the owner

You said an audit ran and made many changes. `main` has not moved since
2026-12-28T11:40Z (`2c0a9bb7c`), so either those changes are on the unmerged
branches listed in §1 (which have no PRs and therefore cannot be reviewed or
landed), or they are in a different repository or session. If it is the former,
the next step is opening PRs for `arena/a5fb5b75`, `arena/a9995426` and
`arena/cc70cc23` — and every one of them that needs a cache-bust will join the same
`sw.js` queue as this lane.

## 8. Contract hardening pass — what the three contracts now prove

This pass did not add product code. It made the three gates honest, and every
number below was measured on the lane build, not recalled.

### 8.1 `route-target-size-matrix.mjs` — the `ovf === 0` question, answered

The old check read `documentElement.scrollWidth - clientWidth` only. On this site
`html, body { overflow-x: clip }`, so the root element never reports content that
overflows its child — the number was structurally 0 and the check could not fail
for the reason it existed. Probes on a deliberately broken build
(`/tmp/dist-ovf`, a 2000 px block injected into `/karty/`):

```
as served                documentElement 0      body 1232   ← the old check: green
with overflow-x disabled documentElement 1232   body 1232   ← the truth
/karty/ unmodified       documentElement 0      body 0
/map/                    html visible, body hidden, both 0
```

The check is now `max(docSW - docCW, bodySW - bodyCW)` and reports both terms.
Positive control: no baseline → exit 1 `unbaselined clipped control(s)`; injected
overflow → exit 1 `overflow 1232 (doc 0 / body 1232)`; lane build → PASS, 12/12
routes, `overflow 0`. Strictness went up, not down.

### 8.2 `reader-share-touch-target-contract.mjs` — three outcomes, not two

`PASS` / `FAIL` / `INCOMPLETE` (exit 0/1/2). A scenario that never opened is a
failure, not a skip; a skip must be declared through `GB_SHARE_OPTIONAL_ROUTES`
and is printed in the verdict. Verified by negative control: an unreachable engine
gives exit 2 with zero certified scenarios, a disabled popup gives exit 1 after
three bounded attempts.

**Correction to my own default route list.** The article route
`/articles/dzhon-gill-chast-2-uchenyi/` was in the defaults and failed on every
run with "popup not mounted". It is not a bug and not a skip — it is a different
feature:

```
/rodosloviye/                        drag-select → #selection-share-popup, 4 .ss-btn
/articles/<article>/                 drag-select → .gb-hl-selbar ("Цитата / Заметка"),
                                     window.GBHighlights.libraryVersion = 2,
                                     #selection-share-popup is never created
```

Article pages load the highlighter, which owns selection there; the share popup
belongs to static prose pages. The default route list is now `/rodosloviye/`, and
the measurement is recorded in the contract header so the next person does not
re-derive it.

### 8.3 `atlas-interaction-contract.mjs` — rewritten, phase-based

~30 assertions per engine per profile. The first version failed four times for
reasons that were entirely its own: it ran zoom, pan, selection and keyboard
checks against one long-lived page state. Each phase now reloads, so a
measurement can only describe the state it set up.

Errors I made and fixed here, kept because they are the reason the file looks the
way it does:

1. `'#atlasCanvas, .atlas-canvas, svg'` returns the **first** match in document
   order — a header icon, not the canvas. Every pan point landed on chrome, and
   dragging from that point collapsed all 61 nodes to zero size. Fixed by an
   explicit preference chain.
2. Dragging from the graph centre grabs a **node**, not the viewport. "Drag does
   not pan on desktop" was my harness, not the product.
3. Index-based selection (`.atlas-node` nth(2)) is not stable across zoom states.
4. A self-hosted static server without `unref()` kept the Node process alive, so
   the contract printed PASS and then hung until the CI timeout.

Measured facts the contract now asserts or reports:

```
mobile 390 px   overview min 23.0 px, 25 pairs < 24 px
                one step in min 34.7 px, 0 pairs
                zoom-out floor min 16.8 px, 81 pairs (clamped after 3 clicks)
                fit control restores the overview (23.0 px)
desktop 1440    overview min 37.7 px, 0 pairs, floor 27.0 px
zoom controls   44x44, «Приблизить» / «Отдалить» / «Показать всю карту»
keyboard        ArrowRight/ArrowLeft move the roving stop (not a round trip),
                Tab leaves the graph (no trap), Enter opens, Escape closes and
                returns focus to the opening node
panning         touch: drag empty canvas (69,580 → 130,628)
                desktop: wheel (948,756 → 942,714); dragging does not pan
deep link       ?focus= writes on select and restores the same panel on reload
```

Owner decision, now quantified instead of implied: the worst **reachable** target
is 16.8 px at the zoom-out floor, not the 23 px default the old warning quoted,
and a single zoom-in already satisfies 2.5.8 on both counts. The cheap fix is a
minimum-zoom clamp at the cluster scale, not a mobile layout redesign.
`--strict-target-size` turns the warning into a failure; exit 2 means nothing was
measured.

### 8.4 CI: steps in the workflows that already exist

No new workflow, no new service container, no second server process. All three
contracts now serve the already-built `dist` themselves through
`scripts/lib/dist-static-server.mjs` (ephemeral port, path containment, 404
instead of a source-tree read). An explicit `*_BASE` still wins for local runs.

- `atlas-focus-state.yml` → one step `Run Atlas interaction contract` after the
  focus-state contract; triggers extended to the two new files.
- `interactive-audit.yml` → two steps (`route matrix`, `share touch targets`) in
  the existing `home-browser-contract` job, after the dist is built; triggers
  extended to the three contracts, the helper and the clipping baseline.

`node scripts/check-workflows.js` and `node scripts/run-actionlint.mjs` both pass
with the edits.

### 8.5 Evidence rationalisation

The lane's own screenshot set was hashed: 41 PNGs, 7 byte-identical duplicates.
Four of those are referenced by acceptance documents and were restored; three
unreferenced duplicates were removed (`head-3563d070-390-webkit.png`,
`main-2026-12-26/main-1440-webkit.png`, `webkit-gill-369x844.png`). The remaining
captures are unique. No new bulk evidence was added by this pass — the contracts
print their measurements, which is cheaper to review and cannot rot.

### 8.6 Same three gates, two different trees — this is the point

`main` moved to `475e575d3` (#2610) while this pass was running, so the contracts
were re-run against a fresh build of **current main** (`/tmp/wt-main`, rebuilt at
`475e575d3`) and against the lane build:

```
                          main 475e575d3          lane (this PR)
share .ss-btn @390 touch  36x36 -> FAIL           44x44 -> PASS 2/2 certified
atlas 390/1440            PASS, 3 warnings        PASS, 3 warnings
route matrix 12 routes    PASS, overflow 0        PASS, overflow 0
```

The share geometry is the one real product delta: current main still ships
`#selection-share-popup .ss-btn` at 36 px with only a dead `.ss-btn` 40 px
coarse rule. The 44 px, ID-scoped rule lives on this branch — which is exactly
what the contract was written to detect, and the reason its CI step must travel
with the fix, not before it.

Also closed here: the "`#hMobileMenuBtn` no longer clips" report in
`audit/clipped-controls-baseline.json` was an artefact of measuring a copy of the
tree (`/tmp/dist-ovf`). Against the real main build the entry still clips and the
baseline reports no stale rows, so the entry stays.

`origin/main` was merged into the lane (10 commits, no conflicts) rather than
rebased, per the lane rule.

### 8.7 Atlas 2.5.8: what the clamp actually buys, measured, plus a correction

My earlier sentence — "the cheap fix is a minimum-zoom clamp at the cluster
scale" — was half right and I am correcting it here.

**Correction to the contract first.** WCAG 2.5.8 is a disjunction: a target
passes if it is at least 24×24 CSS px **or** keeps 24 px of distance from its
neighbours. The contract required *both*, which over-states the requirement and
would fail a graph that already complies. `reportTargetSize` now decides on size
and prints spacing as context. This is a loosening of the gate that is justified
by the standard, not by convenience — the numbers below show it does not hide the
real debt.

**Measured on the 390 px profile (WebKit), one number changed at a time.** Only
`COMPACT_WORLD.max` moves; nothing is rebuilt, the built bundle is patched so the
measurement is of behaviour, not intent:

```
compact max   view.w  smallest node   pairs < 24 px   on-screen nodes
850 (current)   850       16.8 px          81            61/61
620 (default)   620       23.0 px          25            61/61
594             594       24.0 px          14            61/61
560             560       25.5 px          11            61/61
```

Node size scales as `23 × 620 / view.w`, so the whole question is one number:
`max: 850` is what allows the 16.8 px floor, and the default 620 sits 1 px under
the floor itself.

**The clamp passes the whole contract.** With `max: 594` on a patched copy of the
built site:

```
OK  mobile overview:          smallest node 24 px — 2.5.8 met, 14 pairs nearer than 24 px
OK  mobile one step in:       smallest node 36.2 px — 2.5.8 met
OK  mobile zoom-out floor:    smallest node 24 px — 2.5.8 met, 14 pairs nearer than 24 px
OK  mobile: zoom-out is clamped (24 px at overview, unchanged after one more step)
OK  mobile: the fit control restores the overview (24 px -> 24 px)
OK  desktop overview:         37.7 px — 2.5.8 met
```

Zero owner warnings, exit 0. Cost, measured: the initial view is framed 594 wide
instead of 620, so the right edge is cropped by 26 world units (4.2 %) — every
one of the 61 nodes is still on screen at load, so the cost is framing, not
reachability. The patch is `audit/patches/atlas-min-zoom-594.patch` (one line in
`src/runtime/atlas-runtime.js`, applies cleanly, **not applied here**: the zoom
range a reader gets is a design decision, not mine to make).

Two facts the owner should weigh:

1. `max: 594` does not remove zoom-out convenience — it removes the *worst* end of
   it. Panning and the fit control are unaffected; only the last three zoom-out
   steps collapse into one clamp point.
2. If the owner would rather keep the full 620 framing, the alternative is the
   other direction: node radius/label budget at overview so 23 px becomes 24 px
   without changing the camera. That is layout work, and the contract will report
   it either way — `--strict-target-size` turns the warning into a failure, so the
   decision cannot silently drift back.

## 9. Re-sync after MAX's wave — what changed and what it means

`origin/main` moved from `475e575d3` to `4c46b1693`: 139 commits, including #2591
(one of the two owners of the `guard` blocker), #2618/#2620 (nagornaya chrome) and
a batch of reader/calendar/atlas-data fixes. `origin/main` merged into this lane
with no conflicts, the lane was rebuilt from the merged head and all three
contracts still pass on that build.

### 9.1 MAX's nagornaya claim, checked rather than trusted

#2618/#2620 state that the mobile menu trigger reaches 44x44 on all eight
nagornaya page chromes. Measured independently at 390 px coarse, on a build of the
merged head:

```
/nagornaya/                  #menuBtn 44x44   overflow 0
/nagornaya/chast-1..5/       #menuBtn 44x44   overflow 0
/nagornaya/istochniki/       #menuBtn 44x44   overflow 0
/nagornaya/nakhodki/         #menuBtn 44x44   overflow 0
```

Confirmed. The same sweep also found plenty of controls under 44 px on those pages
(copy-link buttons at 28x28, breadcrumbs at 40x28, tag chips at 22 px high). That
is **not** a 2.5.8 failure: the AA floor is 24 px, and 28x28 passes it, while the
44 px figure is this repository's own touch convention for coarse pointers. Two
different thresholds, and conflating them would have produced a false finding —
worth stating because I nearly filed one.

### 9.2 The matrix now covers the class of defect MAX just fixed

Extended, not rebuilt: the route set gained `/nagornaya/` and `/nagornaya/chast-5/`,
and the viewport set gained 390x844 coarse (`hasTouch` + `isMobile`, without which a
390 px context is just a narrow desktop window and the coarse CSS never applies).
That is 8 routes x 3 viewports.

The 390 px profile immediately failed on `/map/`, and the gate could not name the
offender — the same defect I had already fixed in the atlas contract. Now it does:

```
FAIL 390px /map/ | overflow 0 | controls 70 | small 1 (AA fail 1)
     AA 2.5.8 23x27 at 23px from its nearest neighbour: "Верные и неизвестн"
     — #atlasCanvas > #atlasWorld > #atlasNodes > g.atlas-node
```

That is the same 1 px deficit the atlas contract reports as an owner warning. The
fix is not to loosen the gate: the baseline file gained a second **kind** of entry,
`aa-size`, which excuses exactly one control with a written reason, and the run now
prints it as `known …` with that reason attached. Proof that it is not a mute
button, run with the entry removed:

```
[route-matrix] 1 unbaselined 2.5.8 failure(s):  → exit 1
```

### 9.3 Guard: it is not #2616 that blocks me

Reading `scripts/lane-collision-guard.mjs` rather than guessing at the red check:
candidates are pulled only when `Number(pr.number) > prNumber`, so blockers are
**earlier** open PRs. Computing the overlap directly against my changed files:

```
#2582 (dependabot, actions)  .github/workflows/atlas-focus-state.yml, interactive-audit.yml
#2580 (lane)                 404.html, css/site.css
#2575 (lane)                 404.html, src/lib/asset-version.js, sw.js
#2616 (lane)                 the same three contract scripts and the same CSS line
```

`src/lib/asset-version.js` is a declared derived projection, so that overlap alone
is a warning, not ownership. The others are real: #2580 holds `css/site.css`, which
is the product half of this PR, and #2575 holds `404.html` + `sw.js`, which are the
mandatory cache-bust consequences of it. None of this is resolvable by me — it is
sequencing between lanes, and the guard is doing its job. `cache-bust` reports the
merged tree synchronized (`cb37f614` still matches the CSS), so whichever lands
first, the other lane's regeneration is one command.

### 9.4 `#hMobileMenuBtn`: the cause, the band, and a fix measured on a patched build

The baseline entry for `/` @1024 said "pre-existing, owner decision" without a
cause. Found it, and it changes the shape of the problem.

**The button is invisible to a mouse.** At 1024 px a fine-pointer context renders
`#hMobileMenuBtn` with `display:none` — the mobile chrome row is simply not there.
It appears only under `(pointer:coarse)`, because `css/mobile-hotfix.css` forces it:

```css
@media (pointer:coarse){ … ,.h-mobile-menu-btn, … {
  min-width:44px!important; min-height:44px!important; width:44px!important;
  height:44px!important; padding:0!important; display:inline-flex!important; … } }
```

A size hotfix is also overriding `display`, so on touch laptops and tablets the
burger appears at widths where the layout never reserved room for it — while the
nav links it duplicates are already visible above 760 px.

**Measured band, coarse pointer, WebKit** (button left..right vs viewport):

```
 900  820..864   ok       1040  1009..1053  CLIPPED
 960  996..1040  CLIPPED  1052  1011..1055  CLIPPED
1000 1003..1047  CLIPPED  1056  1012..1056  ok
1024 1007..1051  CLIPPED  1080  1016..1060  ok
```

So the defect is every coarse-pointer viewport from roughly **941 to 1055 px**, and
474 px of that range is invisible to any check that does not enable `hasTouch` —
which is exactly why the matrix runs touch contexts.

**Candidate fix, measured on a patched copy of the built CSS:**

```css
@media (pointer:coarse) and (min-width:761px){body .h-mobile-menu-btn{display:none!important}}
```

```
390 / 600 / 760   button visible, 44x44, not clipped   (phone chrome intact)
761 .. 1100       button hidden                        (no clip anywhere in the band)
```

Without the patch, 761 px still shows the redundant burger, and the band clips as
above. Patch stored as `audit/patches/home-navbar-coarse-band-1055.patch` and
verified to apply, **not applied here**: whether a tablet gets a burger at all is a
navigation decision, and the nav links it duplicates are already on screen at those
widths. The baseline entry stays until the owner decides.

### 9.5 CI caught a real defect in my own gate: I gated an engine I never measured

The first hosted run of the new step failed:

```
Run Atlas interaction contract   failure      (the repository's own
Run Atlas focus-state contract   success       atlas contract passed in
                                               the same job)
```

Logs are unavailable from here (`EOF` from the results endpoint, the same
infrastructure fault that hides the deploy failures), so the cause had to come from
reading my own step. It was this line:

```yaml
GB_ATLAS_BROWSERS: chromium,webkit
```

Every number behind the atlas contract — 23 px at the overview, 34.7 px one step
in, 16.8 px and 81 pairs at the zoom-out floor — was measured on **WebKit**, because
that is the only engine installed in this sandbox (chromium's executable is absent,
so no local run could ever have covered it). The regression floor then applied to
chromium as well, and SVG text metrics and node layout are not identical across
renderers: an engine whose geometry was never taken was failing against another
engine's numbers. That failure would have described my harness, not the product.

Two fixes, both structural rather than a green-button:

1. The baseline moved out of a constant and into
   `audit/atlas-target-size-baseline.json`, keyed by engine and profile, with the
   date it was taken. An engine with **no entry warns** — "no recorded baseline for
   engine X, nothing to regress against yet" — while an engine with an entry is
   enforced. Verified both ways: with the webkit entry, `OK … (16.8 px / 81 pairs vs
   16.8 px / 81 pairs, 2026-12-28)`; with the entry removed, the same run warns and
   still exits 0 instead of inventing a failure.
2. The CI step now runs `GB_ATLAS_BROWSERS: webkit`, the engine the contract is
   proven on, with a comment saying that adding chromium requires a chromium
   baseline taken from a real run. `check-workflows` and `actionlint` pass.

The general lesson is worth more than the fix: a gate may only enforce what it has
measured, and "it runs on two engines" is a claim about coverage that costs a
measurement per engine — not a line in a YAML file.

### 9.6 The negative controls are now a command, not folklore

Every gate in this lane was proven with a negative control at some point, but those
runs lived in a sandbox and left nothing behind. `scripts/contract-can-fail.mjs`
turns them into one command: it copies the real build, breaks exactly one thing per
copy, runs the corresponding contract and asserts both the exit code and the
message — then checks that the untouched build still passes, because a negative
control that never returns to green proves nothing about the positive case.

```
OK  share gate notices a 30 px coarse target (AA ok, house rule broken) — exit 1
OK  matrix notices a 2000 px block (body scrollWidth, not the blind root) — exit 1
OK  matrix fails on the atlas node once its aa-size entry is removed — exit 1
OK  atlas gate fails strict mode when every node halves — exit 1
OK  share gate still passes on the untouched build — exit 0
```

Three claims that were previously true only because I said so are now executable:
the coarse-rule gate notices a target that satisfies the law and breaks the house
rule, the matrix sees overflow that the root element structurally cannot report, and
the atlas contract fails in strict mode when the rendered node size collapses. It is
not wired into CI on purpose — it is a diagnostic to run after touching a contract,
not a per-push cost.
### 9.7 Both evidence channels were dead, so the gate now speaks through a third

The webkit-only rerun still failed at `Run Atlas interaction contract`, which
falsified my engine hypothesis: the per-engine baseline fixed a real defect in the
gate (§9.5) but not this failure. The transcript commit (`f2f391004`) then produced
an artifact — and downloading it returned `EOF`. The archive, like the job log, is
served from a blob host that this lane cannot reach. Two channels, both dead, and I
had spent a run on each.

The third channel is the one the REST API serves itself: check-run annotations. A
step now runs only after a failure, lifts the contract's own failing lines out of
the transcript (falling back to the last ten lines if the run crashed before it
printed any), and re-emits them as `::error::` workflow commands, capped at the ten
GitHub keeps. The step always exits 0 and the contract still decides the job, so the
gate is unchanged — only the reporting path is.

The reusable rule: when a harness cannot see its own failure, fix the reporting
before spending another run on a hypothesis. I had a transcript before I could read
it, which is the same amount of information as no transcript.
### 9.8 The failure was a build difference, and my own gate said the opposite of its result

The annotation channel worked on the first try, and it paid for itself immediately:

```
  - webkit mobile: worst reachable geometry is no worse than the recorded baseline
    (16.6 px / 81 pairs vs 16.8 px / 81 pairs, 2026-12-28)
[atlas-interaction] 1 failure(s)
```

Two defects in one line. The obvious one is the measurement: CI's pinned WebKit
reports **16.6 px** where the desktop WebKit build I took the baseline on reports
**16.8 px**, with the pair count identical at 81. That is font hinting, not layout.
The floor was keyed by engine *name*, but geometry depends on the engine *build* —
the same class of mistake as §9.5 one level deeper: I fixed "which engine" and left
"which build of it" unmodelled.

The second defect is worse, because it hid the first. The assertion was written
`check(!worse, '… is no worse than the recorded baseline …')`: the message was a
constant, so a failed comparison reported the sentence for a passed one. For three
runs this gate described the opposite of its own verdict, and I read "no worse than
the recorded baseline" inside a failure list as a harness artifact instead of as a
0.2 px regression. A check whose failure text does not depend on the outcome is not
a message, it is a decoration that survives exactly the case it was written for.

What changed, and why this is not "loosen the gate until it is green":

1. The tolerance is a **property of the baseline entry** (`tolerancePx: 0.6`,
   `tolerancePairs: 2`), in a reviewed file, not a constant in code and not an
   environment variable. A regression that matters moves the floor by whole pixels,
   so 0.6 px covers build-to-build rendering without covering a layout change.
2. The message states the verdict and the delta: within tolerance it prints the
   slack, past it, `regressed past the recorded baseline by 1.6 px / 0 pairs`.
3. The baseline entry now records **where** it was taken (CI run
   `52430607241`, image `playwright:v1.62.1-noble`, WebKit mobile 390×844), so the
   next person knows which build the number belongs to.
4. Two new negative controls defend the tolerance from itself: 0.4 px of drift
   passes with `within tolerance`, 1.6 px fails with `regressed past the recorded
   baseline by`. All seven controls in `scripts/contract-can-fail.mjs` pass.

And a trap worth writing down, because it cost a run: for `pull_request` events the
workflow `paths` filter is evaluated against the **whole diff of the PR**, not the
pushed commit. A documentation-only push to this branch therefore started the Atlas
job again and, with `cancel-in-progress`, killed the run that was already executing.
Do not push to this branch while its Atlas run is in flight.
### 9.9 After merging main: the floor did not move, but one trigger was missing

`main` moved 13 commits while this lane was closing the atlas failure — #2621 and
#2623, including "reconcile 10 stale Levant placements to the route truth" and a new
`atlas-placement-browser-contract.yml`. That is exactly the class of change my atlas
floor depends on, so the merge was not housekeeping: it was a re-measurement
obligation.

Merged `077097203` with no conflicts (zero file overlap), `cache-bust` reports the
merged tree synchronized, and rebuilt `dist` from the merged tree. Re-measured on
that build:

```
atlas /map/ 390     16.8 px / 81 pairs  — unchanged by the placement reconciliation
matrix 8 routes x 3 PASS, overflow 0, AA 2.5.8 0
share 2/2           PASS, mandatory + certified
can-fail 7/7        every gate still fails for its own defect
```

So the upstream placement work did not move the worst reachable geometry — a result
worth having rather than assuming, because the alternative was discovering it as a
red CI job after the merge.

**The gap that this merge exposed.** `atlas-focus-state.yml` triggered on the runtime,
the map components, the scripts and `package.json` — but not on `data/atlas/**`, the
data the atlas actually renders. Reconciling ten placements on `main` changed the
geometry in silence and no job would have re-measured it. Both trigger lists now
include `data/atlas/**` and `audit/atlas-target-size-baseline.json` — a gate that can
be moved by editing its own baseline has to re-run when that baseline edits, or the
floor is unenforced exactly when someone touches it.

**The guard, reproduced instead of guessed.** The job log is unreadable here, so the
previous state of this section named the blockers from the PR list. The guard is a
script, and it can be run locally; three things were needed, and each was a false
start worth recording:

1. `NODE_EXTRA_CA_CERTS=/etc/ssl/certs/ca-certificates.crt` — this sandbox intercepts
   TLS, and Node's bundled CA store does not trust the interceptor, so `fetch` fails
   with `unable to verify the first certificate` while `curl` and `gh` succeed.
2. **Full 40-character SHAs.** The guard compares the checked-out merge parents to
   the effective range; a 10-character SHA silently becomes "parents do not match".
3. The checkout must *be* the merge of base into head, **in that parent order**. The
   guard runs `git rev-list --parents -n 1 HEAD` and requires
   `git merge-base parent1 head == effective base`. A local `git merge origin/main`
   has the parents the other way round, so the exact reproduction is a throwaway
   commit: `git commit-tree <tree> -p <base> -p <head>`.

With that, the answer is exact and no longer a guess:

```
Lane collision guard failed: an earlier active same-repository PR owns overlapping exclusive file(s).
PR #2575 — fix(reader): restore accessible shared Reader settings touch targets
  - sw.js
PR #2582 — ci(deps): bump the github-actions group across 1 directory with 5 updates
  - .github/workflows/atlas-focus-state.yml
  - .github/workflows/interactive-audit.yml
```

Both are owner decisions, not defects in this lane: #2582 is a dependabot bump over
the two workflow files this PR also edits, and #2575 is another lane's cache-bust.

Note what is **not** on the list any more, and why the reason matters. The GitHub
file list for #2580 still reports 141 files including `404.html`, `css/site.css`,
`sw.js` and `src/lib/asset-version.js`, but the guard does not read that list: it
computes each candidate's ownership from the git range
`merge-base(main, head)..head`, fetching the head when it is absent locally. That
range for #2580's current head (`b4c552611`) is **11 files**, none of them shared.
So the row is closed by the branch being rewritten, while the API's file list still
describes the old diff. Triage of ownership from `pulls/N/files` would have
produced both a false blocker and a wrong explanation of why it disappeared.
### 9.10 One fixture, two implementations: which contract is actually stronger

#2616 merged with its **own** versions of the three contracts, at the same three
paths. Two implementations of one gate is a defect in itself — the next PR hits the
guard and a third appears — so the coordinator asked this lane to classify each
difference as stricter / equal / weaker and to name the deciding mutation. A reading
comparison would have been an opinion; the answer here is a measurement, because both
versions can be run against the same fixture.

Method: one build, three mutations, both implementations, same engine (WebKit),
`--strict-target-size` where relevant, every run reproduced below from the actual
output.

| Mutation | Lane (this PR) | #2616 (merged) |
|---|---|---|
| 2000 px out-of-flow block on `/karty/` | **FAIL** `overflow 1232 (doc 0 / body 1232)`, exit 1 | **PASS** `overflow 0`, exit 0 |
| Two adjacent 20×20 targets, phone-only (`max-width:430px`) | **FAIL** `2 unbaselined 2.5.8 failure(s)` at 390, exit 1 | **PASS** (768/1024 only), exit 0 |
| Atlas: `Tab` prevented on the graph (a focus trap) | **FAIL** ×2 viewports, `Tab leaves the graph (the roving tabindex is not a focus trap)`, exit 1 | **PASS** `2/2 combinations`, exit 0 |
| `.ss-btn` forced to 30 px on coarse pointers | **FAIL** `30x30 >= 44x44 … passes the law, fails the house rule`, exit 1 | **FAIL** `every touch target 30x30 … >= 44x44`, exit 1 |

Read precisely:

- **`route-target-size-matrix.mjs` — this lane is strictly stronger, two independent
  reasons.** #2616 measures overflow as `documentElement.scrollWidth - clientWidth`,
  and `html, body { overflow-x: clip }` makes that number structurally zero for child
  overflow — the same blindness I removed here, left in place there. And its viewport
  set is 768/1024, so the phone profile that caught the nagornaya class of defect is
  absent. Neither claim needs a line count: both mutations are above.
- **`atlas-interaction-contract.mjs` — strictly stronger on focus management.** The
  merged version asserts Enter/Escape with focus return, `?focus=`, and 44 px zoom
  controls, but it never checks that `Tab` can leave the graph, so a roving-tabindex
  focus trap passes it. That is the single most common way this widget breaks for
  keyboard users, and the mutation is one line of JavaScript.
- **`reader-share-touch-target-contract.mjs` — equal detection, finer verdict.** Both
  fail the 30 px mutation. Ours separates the 24 px law from the 44 px house rule and
  says which one broke, and it distinguishes "measured nothing" (exit 2, INCOMPLETE)
  from "passed"; #2616 reports one threshold. That is reporting quality, not
  detection, and I am not going to call it a supersession argument.

So the merge resolved the three add/add conflicts in this lane's favour — by
measurement, on the two where the difference is decisive — while taking `main`'s
`sw.js` (generation v265) and letting `cache-bust` regenerate the revision literals
rather than hand-carrying them. What did **not** happen: no `superseded by` marker was
written into this PR, no guard rule was bent, and nothing was closed. The precedence
holders are still #2575 and #2582, and that is an owner decision.

Re-verified after the merge on a fresh build of the merged tree: atlas floor 16.8 px /
81 pairs (unchanged), matrix 8×3 PASS, share 2/2 certified, can-fail 7/7.
### 9.11 The lane was closed by its owner; three measured gaps survive as a patch

At 17:01Z on 2026-12-29 the coordinator closed #2613 unmerged, under the disposition
already recorded in its body (superseded by #2616), after verifying that #2616 is
merged (`63c832e92`), that the deploy of that head is green, and that the donor PRs
#2575 and #2580 were closed by their own lanes. I checked those three facts rather
than taking them: #2575, #2580 and #2582 are `closed/unmerged`, #2616 is
`closed/merged`, and the deploy workflow on `63c832e92` reports success. The guard
blockers that held this PR for two days dissolved because the PRs holding them closed,
not because anything was waived — which is what the diagnosis said all along.

That decision is the owner's, so nothing here reopens it, and no `superseded by`
marker was ever written into this PR by me. What should not be lost is the measurement
in §9.10: the canonical contracts pass three violations their own purpose covers.
Those are now a 27-line patch against current `main` instead of an argument:
`audit/patches/gate-gaps-after-2616.patch`, verified to apply cleanly to `63c832e92`,
`node --check` clean on both files, whitespace clean.

| The patch adds | Verified against |
|---|---|
| `max(document, body)` overflow, both terms printed | 2000 px block: `FAIL … overflow 1232 (doc 0 / body 1232)`; was `OK overflow 0` |
| a 390×844 `isMobile` profile | phone-only pair of 20×20 targets: `FAIL … small 2 (AA fail 2)` at 390; was `OK` (no phone row existed) |
| "Tab leaves the graph" | one injected line that traps `Tab`: `FAIL` on both viewports; was `PASS 2/2` |

No false positives: on the untouched build the patched atlas contract still reports
`PASS (2/2 combinations)`, and the patched matrix passes every other route. One thing
the 390 profile *does* surface is the known `23×27` atlas node — and it is not papered
over here. Measured: with `COMPACT_WORLD.max` `850 → 594` (the already-prepared
`audit/patches/atlas-min-zoom-594.patch`) the same row reads
`OK 390px /map/ … small 5 (AA fail 0)`. So the patch and that owner decision go green
together, which is the honest packaging: a gate that catches real defects, plus the
one design change that lets it be satisfied.

The lane's other unique pieces — `scripts/contract-can-fail.mjs` (seven negative
controls), `scripts/lib/dist-static-server.mjs` (a contract that serves its own build
instead of requiring a workflow-level server) and the two workflow steps — remain on
the branch, unmerged and unargued.

## 9.12 Wave after #2613 closed — the three gate defects, fixed in place

The closure of #2613 does not make a proven defect go away, and three of the defects
were mine, not the harness's. All three are fixed in the canonical scripts on this
branch, and each is now proven by a negative control in `scripts/contract-can-fail.mjs`
(seven controls became fourteen).

### 9.12.1 What was wrong, and what replaced it

| Defect (confirmed by reading the code, not by report) | Fix | Proof |
|---|---|---|
| `atlas-interaction-contract.mjs` printed "2.5.8 met" from `minSide >= 24` alone, dropping the spacing half of the criterion | verdict is now the WCAG disjunction `sizeMet \|\| spacingMet`, the message names which leg carried it, and `--strict-spacing` enforces the spacing leg as a repository house rule | same build, two flags: overlapping-but-large nodes `PASS … 2.5.8 met by size`, and `FAIL … house rule: neighbours closer than 24 px` |
| `reader-share-touch-target-contract.mjs` measured `popup.querySelector('.ss-btn')` and then asserted "every control" | every `.ss-btn` is measured with name, box, visibility, viewport containment and hit-testing; failures name the offender and what covered it | only the second control broken (`#ss-tg` 30 px): `FAIL … ss-tg` |
| `route-target-size-matrix.mjs` filtered controls by visibility/opacity/`[inert]`/`[aria-hidden]`, giving 25/24/24 against 36/33 in CI | control set is the canonical rendered definition; excluded elements are counted, named, and *asked* whether they can take focus | see 9.12.2 — the difference is exactly the excluded set |

Two more defects surfaced while proving these: a missing engine baseline was a warning
("we measured and decided nothing"), and the atlas keyboard phase used fixed sleeps and
accepted `body` as "focus left the graph". The baseline gap is now `INCOMPLETE` (exit 2,
overridable with `ATLAS_ALLOW_UNMEASURED=1`), and the escape test requires a real
focused control outside `#atlasMain`, in both directions (`Tab` and `Shift+Tab`), waiting
on DOM facts instead of sleeping.

### 9.12.2 The control-count difference, reconciled to the element

At 390/768/1024 on `/rodosloviye/` this branch reports 28/27/24 controls and 9 excluded
elements; 27 + 9 = 36 and 24 + 9 = 33 — the canonical figures. The 9 are `aria-hidden`
(8) and `inert` (1) members of a closed share dialog, and asking the engine whether they
can take focus (focus it, check `document.activeElement`) returns false for all of them.
50 `Tab` presses on `/`, `/map/` and `/rodosloviye/` at 390 and 1024 never land inside an
`aria-hidden` subtree. So the canonical set counts elements that cannot be operated; the
difference is a definition, and it is now printed on every row instead of being silent.

### 9.12.3 Geometry: the 390 px atlas can be made compliant without shrinking the map

Measured on the real build (WebKit, 390×844, 61 nodes):

| stage | min side | median side | min centre distance | nodes with a neighbour nearer than 24 px | nodes whose centre is ≥24 px from every other |
|---|---|---|---|---|---|
| overview | 23 px | 27.1 px | 19.7 px | 37 | 24 / 61 |
| one step in | 34.7 px | 37.9 px | 26.5 px | 0 | 61 / 61 |
| zoom-out floor | 16.8 px | 20.1 px | 14.3 px | 60 | 1 / 61 |

Two consequences.

1. **One zoom step in already satisfies 2.5.8 on both legs** (34.7 ≥ 24 and centres
   26.5 ≥ 24), so the map has a compliant state that is one gesture away. The defect is
   the *reachable* floor, not the design.
2. **A spacing relaxation fits in the same viewport.** Pushing crowded pairs apart with
   a weak anchor to the original positions (400 iterations, 16 px margin), starting from
   the measured centres, reaches a 25.6 px minimum with **no crowded node, median
   displacement 2 px** (p95 8 px, max 10 px) from the overview, and 25.1 px with median
   displacement 8 px (p95 17, max 19) from the floor. So legal spacing costs a couple of
   pixels of layout nudge, not 30 % of the world's scale.

`COMPACT_WORLD.max 850 → 594` therefore remains **not approved**: it is one way to make
the number green by making the artefact smaller, and the measurement above shows the
geometry does not require it. The recorded baseline entry for the 390 px `23×27` node now
names the alternative directions (adaptive geometry at coarse pointers, invisible
hit-area expansion to the 24 px floor, or an owner-approved zoom-range change) instead of
recommending the reduced world.

### 9.12.4 Width profile, decided by measurement

Document overflow is 0 at 320/360/375/390/412/430 on `/`, `/map/` and `/rodosloviye/`;
controls extending past the viewport are 2/14/1 at 375, 390, 412 and 430 — the band is
flat, so one representative suffices. 360 differs only by having fewer cut controls
(`/rodosloviye/` 0 vs 1), so it hides nothing; 320 differs on `/` (3 vs 2) and is the
supported floor. Default stays at three viewports; `MATRIX_WIDTH_PROFILE=extended` adds
the full band for a release sweep, and prints which profile ran.

### 9.12.5 Negative controls (8 new, 14 total)

| Control | Expectation |
|---|---|
| only the second share control undersized | exit 1, message names `ss-tg` |
| overlapping but large atlas nodes, WCAG disjunction | exit 0, `2.5.8 met by size` |
| same build, `--strict-spacing` | exit 1, `house rule: neighbours closer than 24 px` |
| injected `Tab` trap | exit 1, `Tab leaves the graph` |
| injected focus loss (`blur` on `Tab`) | exit 1, `focus never landed outside the graph` |
| content clipped inside `overflow:hidden` | exit 0, `clipped content inside containers` |
| same build with `MATRIX_GATE_NESTED=1` | exit 1, `MATRIX_GATE_NESTED=1` |
| missing engine baseline | exit 2, `INCOMPLETE` (not exercised in the harness: it needs an engine without a recorded baseline) |

Full run: `[can-fail] every gate failed for its own defect and returned to green
afterwards`, 14/14.
