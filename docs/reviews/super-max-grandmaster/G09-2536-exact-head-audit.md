# G09 / TACTILE #2536 — exact-head read-only audit

**Scope:** independent audit of the isolated G09 candidate against original REF04/06/09, canonical relation semantics, and the latest browser evidence. This is not product acceptance.  
**PR:** [#2536](https://github.com/FedorMilovanov/gb-is-my-strength/pull/2536), Draft, OPEN.  
**Current PR head:** `b4ebe32779812a866abbe5952c00bc80559d4278`.  
**Base status:** relative to `main@a4de36d9a6de68cc9164edd9d20207e0944e661a`, candidate is ahead 7 / behind 4, merge base `43fc2d9af2229fcc2e4fcf87094b7977142d3179` (diverged).  
**Workspace impact:** no product or MAPS files changed; no branch switch, commit, push, or PR action. The only new local deliverable is this audit note.

## Evidence checked

- The current head adds a Playwright browser contract and small responsive/label refinements after `6cf4d327…`. The code diff does not change the L0 cluster definitions, synthetic cluster fans, continuous spine line, SVG root role, or desktop L1 callout layout reviewed below.
- Exact-head Actions run [`48776089278`](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/48776089278) produced Chromium screenshots and passed the **Home Chromium WebKit contract**. The added test exercises classic → spatial L0 → 12 tribes L1 → Judah detail L2 → Back → Abraham family L1 on desktop; it also captures mobile L0/L1 in light/dark and short-landscape L0. It asserts node counts, overlaps, no horizontal overflow, and no page errors. It uses Playwright clicks; it does not exercise touch gestures or keyboard navigation.
- At latest check readback: **16 PASS, 3 SKIPPED, 2 PENDING** (`interactive-audit`, `Build and audit production-like candidate`), no failures. The run also has `pixel-diff` PASS and `a4-paper` PASS. These checks establish browser execution and candidate-specific assertions, not owner visual acceptance.
- The exact-head Actions screenshot archive is listed by the owner in the [#2520 update](https://github.com/FedorMilovanov/gb-is-my-strength/issues/2520#issuecomment-7619724721). I attempted `gh run download`; GitHub's artifact blob endpoint returned `EOF`, so I could not inspect those exact-head PNGs locally.
- I did inspect the separately published [A03 measurement report and screenshots](https://github.com/FedorMilovanov/gb-is-my-strength/tree/a98263df5/audit/evidence/a03-candidate-2536-2026-12-11). They are genuine browser captures of **earlier head `6cf4d327…`**, not the current head. They therefore inform, but do not replace, exact-head review. That read-only measurement reports: 0 desktop scene overlaps; no horizontal overflow; 19/20 L0 cards below 36 px high at 390×844; 19/20 below 36 px at 844×390; `house-of-david` 69/70; three empty clusters drawn; and a text collision in the desktop messianic callout. The later code diff modestly changes L1 compact geometry and the mobile top bar, but no exact-head measurements for these visual issues were available here.

## Direct reference comparison — visual, not pixel parity

The original selected images were inspected alongside the available candidate browser captures and code:

- **REF04:** the three-region information architecture (era rail / central field / navigator) and restrained parchment/gold palette are recognizable. But the candidate's endpoint dots are not members placed from data: `clusterFanPaths()` generates 6–14 curves and dots from `admittedCount` plus fixed lengths. This is decorative count-driven geometry, not person-level evidence, and is close to the dot-cloud treatment the owner rejected in W44. Treat as **unaccepted visual direction** until TACTILE either makes it data-mapped/clearly illustrative or obtains an explicit owner verdict. The candidate also displays three of four empty groups as dashed inert pills; A03 measured the spacing penalty on `6cf4d327…`, while the fourth empty group is omitted.
- **REF06:** the twelve-person radial composition is present and the lineage scene uses runtime persons. The candidate replaces Jacob's portrait with a ladder icon and omits the reference's geographic map panel; the era rail remains but is simplified. Map omission is not automatically a defect because MAPS is a separate lane. The earlier actual L1 screenshot shows a messianic-callout text collision; the current code diff does not touch its desktop layout, but the exact-head capture was not available locally to confirm persistence.
- **REF09:** generation-linked cards are recognizable, but flat name cards replace portrait/evidence-rich cards and the scene is a 13-person core rather than the full reference. The candidate explicitly notes Hagar, Ishmael, Bilhah, Zilpah, and Dinah as absent from its certified 154-person slice rather than inventing them. That is a responsible data boundary; it remains a material parity difference to surface during owner review.

The added `pixel-diff` check passed, but the new browser-contract source saves screenshots and asserts behavior/geometry; it does not load the original REF04/06/09 images as visual baselines. I found no exact-head evidence of a direct comparison against those originals.

## Findings for owner resolution / explicit acceptance

1. **High — the continuous gold spine is not typed relationship evidence.** L0 draws one continuous line through the ten authored anchor nodes. It is not assembled from canonical relation records. The current source-semantics handoff notes the sole `legal-parent` relation is Joseph → Jesus, while the visible last spine segment is Solomon → Jesus. If this line is an editorial/messianic route, label it as such; if it may be read as parentage, visually distinguish the final segment and preserve the canonical legal/non-biological distinction. This is a semantics issue, not an aesthetic verdict.
2. **High — pending Jacob→sons father relations have no visual status distinction.** The candidate draws all twelve spokes uniformly. The publishable data reviewed for this candidate has Judah as `editorially-reviewed`; the other eleven `jacob → son` father rows are `relation-level-review-pending` with no refs. The current evidence handoff says those eleven remain pending and text-level only. The “twelve sons” grouping can be stated as scriptural, but the spokes read as typed parent edges. Before acceptance, disclose the pending status in the rendering/inspector or resolve it through the evidence owner; do not imply biological certainty.
3. **High — the visible `House of David` count is short by one.** Candidate metadata and its quick link show 69, while the independent data comparison reports 70 admitted people; `cosam` is omitted from this cluster but remains reachable in Luke 3. The scene membership code was not changed in the later candidate diff. Reconcile the member set and count before treating L0 coverage as exact.
4. **Medium — mobile L0 may remain a scaled desktop scene.** A03's real 390×844 screenshot at `6cf4d327…` measured 19/20 cards below 36 px high. The latest candidate changed rail initialization/top-bar behavior and compact L1 geometry, not L0 scene coordinates/card sizing. Because the exact-head screenshot archive could not be retrieved here, this is a strong carry-forward concern, not a newly measured `b4ebe327…` result. Inspect the exact-head mobile capture for usable labels and touch targets; “no overflow” does not establish legibility.
5. **Medium — three empty groups and synthetic fan decoration affect L0 density.** The empty groups are dashed and inert (not falsely clickable), but the independent `6cf4d327…` measurement found them inconsistent (three drawn, the fourth omitted) and measurably tighter spacing. Recheck on the exact head and decide whether this intentionally supports REF04 hierarchy or is unwanted decorative density; do not equate count-derived dots with actual relatives.
6. **Medium — desktop L1 text collision needs exact-head confirmation.** The earlier browser capture shows “Мессианская линия” overlapping its own reference list. The desktop callout markup is unchanged in the `6cf4d327… → b4ebe327…` diff. Confirm against the current run's screenshot and fix if still present.
7. **Low / unresolved — assistive-technology semantics.** The SVG root still has `role="img"` while focusable descendants use `role="button"`. A03's real Tab test did reach 17 stops inside the scene, so this is **not** evidence of hidden/unreachable keyboard controls. The accessibility tree/screen-reader exposure of those descendants was not tested; verify that separately before closing accessibility review.

## Disposition

**Browser route witness: VERIFIED on exact head. Visual Reference Loop: NOT VERIFIED; owner acceptance: NOT GIVEN.** The screenshots/checks demonstrate that the opt-in route runs and the specified path can be exercised. They do not demonstrate direct visual parity against original REF04/06/09, resolve the semantic/data concerns above, or constitute the owner's explicit visual verdict. Keep classic as default and TACTILE as the sole G09 UI owner. MAPS remains separate. Reassess after exact-head screenshot review against the originals, resolution or explicit disposition of the findings, and an explicit owner verdict.

## Exact-head follow-up — `86074e0d1b53f0c1c023997a9c502e1e6b937eb8`

This addendum supersedes the earlier head/status fields above only for the live PR status. It does **not** turn the older screenshots or measurements into evidence for this SHA.

### Live status and sync boundary

- Read-only `gh pr view 2536`: PR #2536 is still **OPEN / Draft**, base `main`, head `86074e0d1b53f0c1c023997a9c502e1e6b937eb8`.
- Read-only `gh pr checks 2536`: **19 PASS, 3 SKIPPED, 0 FAIL**. `Browser contract`, `Build and audit production-like candidate`, `Candidate Merge Gate`, `interactive-audit`, `a4-paper`, and `pixel-diff` are PASS at this head. This is CI evidence, not owner visual acceptance.
- Current reported MAIN is `05c111b2f609813a24c53299e037d214a87ad23c`. GitHub compare reports **10 ahead / 8 behind**, merge base `43fc2d9af2229fcc2e4fcf87094b7977142d3179`, status `diverged`. The integration comment requests normal synchronization of the existing PR branch and a fresh exact-head suite. No synchronization, PR mutation, commit, or push was performed here.
- **Clock anomaly:** GitHub returned PR/comment timestamps on 2026-12-11, later than the system-provided date 2026-12-05. The commit SHAs and live API statuses above were recorded as returned, but that timestamp ordering cannot be reconciled in this audit; do not infer a valid chronology from it.

### Exact-head source / contract check (not an independent visual measurement)

I retrieved the candidate source at the exact PR SHA and inspected its browser-contract source. The source now contains `cosam` in the House of David membership, nine typed spine segments including a `legal-final` Solomon→Jesus segment labeled `по закону · Мф 1:16`, ten populated L0 clusters, and the unpopulated-group footnote. The browser contract asserts desktop L0 non-overlap, 390×844 mobile L0 cards at least 40 CSS px high with pairwise non-overlap and no horizontal overflow, and mobile L1 non-overlap. The green exact-head browser-contract job is consistent with these assertions passing.

These are **source assertions plus CI execution**, not independently collected DOM measurements or reviewed screenshots. In particular, the candidate contract does not assert topbar/button hitbox collision geometry or mobile search-versus-H1 clearance. The prior A03 screenshots/measurements are from older heads, so those three integration-review questions remain open on `86074e0d1`.

The candidate `SpatialAtlasView.css` has responsive rules but no `@media print` or `@page` rule. `a4-paper` is green, but no exact-head exported PDF was downloaded/inspected in this continuation, and no separate canonical print path was demonstrated. The requested print composition (controls removed, vector scene retained, intentional page sizing) therefore remains unverified, not accepted by that check alone.

The current-MAIN `genealogy-g09-spatial-model-contract.mjs` still reads `semanticGraph.ts` for cluster markers and requires the old `COSMIC_ANCHORS`/overlap-culling path. It does not inspect the candidate's `spatialScene.ts` / `SpatialAtlasView.tsx` scene model; its ABSENT result can therefore contradict a delivered spatial route. The candidate's replacement `genealogy-spatial-contract.mjs` tests the new scene, but does not by itself update or document the separate MAIN diagnostic's intended scope. This consistency handoff remains open for coordination; it is not evidence that the candidate route is absent.

### Disposition

**Route/source changes and CI: verified at reported head. Exact-head independent Visual Reference Loop: incomplete. Print/PDF composition: unverified. G09 diagnostic alignment: unresolved. Owner visual acceptance: not given.** Keep Classic as default and MAPS separate. Next owner-directed steps remain: synchronize the existing PR branch with current MAIN; rerun checks on the resulting SHA; obtain exact-head DOM/browser evidence for intersections, header hitboxes, and mobile search/H1 clearance; inspect an exact-head PDF; resolve/document diagnostic scope; then obtain an explicit owner verdict against REF04/06/09.

### Additional read-only verification

- Attempted to retrieve the exact-head `deploy-candidate-contract-48782705766` artifact (listed at 102,228,703 bytes); GitHub's artifact blob request returned `EOF`. No screenshots or PDF from that archive were therefore reviewed.
- Compared `src/components/genealogy/semanticGraph.ts` at MAIN `05c111b2…` and candidate `86074e0d…`: the files are byte-identical (SHA-256 `09a23ead989be6591f7924fca00223d4a4ac6b95073428c1c6940df92b104888`). Both still expose the old `COSMIC_ANCHORS` projection and overlap-culling path, while the candidate's spatial scenes live in the separate `spatialScene.ts` / `SpatialAtlasView.tsx` path. This confirms the diagnostic-scope mismatch is real at these two exact refs, not just a stale comment in the diagnostic.

## New exact-head follow-up — `8524d8868d4dcd89b2307e2fcc70a2fc72439e77`

The live PR moved again after the `86074e0d1` review. This follow-up records the newer head only; earlier SHA-specific evidence remains historical.

### PR / synchronization / checks

- PR #2536 remains **OPEN / Draft**, now at head `8524d8868d4dcd89b2307e2fcc70a2fc72439e77`.
- Exact comparison against MAIN `05c111b2f609813a24c53299e037d214a87ad23c` now reports **12 ahead / 0 behind**, merge base equal to MAIN. Thus the requested existing-branch synchronization has occurred; no further update-branch action is indicated by this comparison.
- The head commit adds three files: `SpatialAtlasView.tsx`, `SpatialAtlasView.css`, and `genealogy-browser-contract.mjs`; its message identifies print composition and F-C1/F-C2/F-C3/PDF DOM assertions.
- At latest `gh pr checks` read: **17 PASS, 3 SKIPPED, 1 PENDING, 0 FAIL**. `Build and audit production-like candidate` is still pending; `Browser contract`, `interactive-audit`, `a4-paper`, and `pixel-diff` are PASS. Treat this as an in-progress exact-head CI result, not a completed suite.
- CI artifacts `home-browser-contract-48858423068` (37,657,608 bytes) and `runtime-interactive-audit-48858423068-1` (24,637,194 bytes) are listed. A download attempt for the former again failed with GitHub blob-storage `EOF`, so no exact-head image/PDF was independently opened here.

### What changed and what remains, checked at `8524d886`

**Progress now present in source/contract:**

- Print CSS now has an `@media print` composition, hides spatial rails/actions/legend, and lays out the SVG stage. The browser contract checks print-mode visibility for spatial controls and `#themeToggle`, SVG bounds, and PDF size. The integration owner explicitly recognizes the mobile/desktop clearance checks and print DOM/PDF smoke as real progress.
- The contract now checks desktop L0 anchor/card intersections, desktop topbar collisions with `#themeToggle`, Jesus/legend clearance, and mobile topbar/mobile-chrome/theme-toggle plus Navigator-search versus H1/title clearance. These are authored browser assertions and the corresponding job is PASS; the exact artifact was not available for independent review in this workspace.
- Portrait compact scene has positive evidence in the independent report: A03 reports 390×844 cards at 265×59.4 px, 0/20 below 36 px. Attribute this numeric measurement to A03; it was not remeasured here.

**Remaining exact-head acceptance findings, supported by source inspection:**

1. **P1 legal-final remains inert.** `SpatialAtlasView.tsx` resolves `legalFinalRelation` by searching `r.kind === 'parent'` for Joseph→Jesus. The exact-head canonical relations JSON contains the sole row as `kind: "legal-parent"`; the adapter also lists `legal-parent` as a non-topological kind. The SVG segment has a click handler, but the relation lookup is null for that canonical row, so the legal-spine click cannot open the inspector. The browser contract's legal-parent interaction exercises the classic ReactFlow drawer, not `[data-g09-legal-spine="solomon-jesus"]`; no exact spine-click / Escape focus-and-camera witness exists.
2. **P1 short landscape remains non-compact by height.** The source still defines `isCompactStage = stageSize.width < 680`. At 844×390, compact mode therefore stays off. The contract only checks stage height ≥240 and no horizontal overflow, and takes an element screenshot; it does not assert landscape node dimensions or hit targets. A03 reports 72×22 px cards, all 20 below 36 px, and an 844×760 screenshot element. This independent measurement is reported, not locally reproduced.
3. **P1 L0 fan is still count-generated decoration.** `clusterFanPaths()` computes 6–14 curves from `admittedCount` and draws dots without identity/member mapping. The scene nodes have actual member IDs, but the fan itself does not. A03 reports one-person “Esau / Edom” producing six dots. The remaining owner disposition calls for an identified partial slice with honest `+N`, or removing the fan; no such source change is present at this head.
4. **P2 membership remains duplicated without an exact-set parity guard.** `spatialScene.ts` stores `curatedV1Members` arrays. The spatial contract verifies broad totals and the House of David count 70, but does not compare every copied set against the canonical group sets. The owner/A03 report says 10/10 currently match, with 355 copied IDs; this audit confirms the hard-coded arrays and absence of a per-set comparison in that contract, but did not independently recompute the 10 set differences.
5. **P2 print remains smoke-only.** The new test verifies hidden selectors, an SVG rectangle minimum, and PDF bytes >10 KB. It does not inspect PDF page count, clipping, or preservation of SVG text/path content. A03 reports a four-page 415,495-byte PDF and two remaining global floating controls; that is the independent author's measurement, not a locally inspected PDF. The new print CSS is progress, but the owner's requested pagination/content assertions are still open.

### Current disposition

The PR has caught up with MAIN and new CI/browser/print smoke checks are materially stronger. The exact-head code still contains the legal edge bug, height-blind landscape mode, decorative fan, copied membership SSOT, and incomplete PDF assertions. One required CI check remains pending. **Candidate is not owner-ready; Visual Reference Loop / explicit owner visual acceptance remains separate and ungranted.** Keep Classic default and MAPS separate. Do not create another job or gate; the integration owner explicitly asked for the bounded remaining fixes in the existing lane.

**Clock note:** GitHub currently returns 2026-12-11 timestamps although the session date supplied to this audit is 2026-12-05; temporal ordering is anomalous. SHA, compare and check states above are recorded as returned, not used to revise the session date.

## Latest exact-head follow-up — `f0ff9a908c4c914d6285832408eed6fbae0a1777`

A subsequent live PR read supersedes `8524d886` as the current candidate. This follow-up is read-only and source/CI-based; it is not an independent screenshot review or acceptance.

### Live state

- PR #2536 remains **OPEN / Draft**, head `f0ff9a908c4c914d6285832408eed6fbae0a1777`.
- MAIN remains `05c111b2f609813a24c53299e037d214a87ad23c`; compare is **15 ahead / 0 behind** (merge base is MAIN). No additional sync request is indicated.
- Exact commit-check API: **23 success, 3 skipped, 0 pending, 0 failure** (26 check runs). The relevant `Browser contract`, `Build and audit production-like candidate`, `Candidate Merge Gate`, `Home Chromium WebKit contract`, `interactive-audit`, `a4-paper`, and `pixel-diff` jobs all report PASS.
- The latest owner comment says the remaining v6 findings were addressed and requests an **A03 delta-only recheck**. The latest issue-comment read contains that handoff but no subsequent A03 delta receipt or owner visual verdict.
- Listed exact-head browser artifacts could not be fetched: `gh run download` again ended with GitHub blob-storage `EOF`. Therefore these are exact-source and hosted-contract results, not locally inspected current-head frames/PDF.

### Source and contract delta since `8524d886`

The exact candidate source now shows these material changes, and the hosted contracts pass:

1. **Legal relation:** `legalFinalRelation` now selects `kind === 'legal-parent'` from Joseph→Jesus. The legal spine is a named keyboard button and pointer target with a transparent 32-unit hit band, rendered after the other scene layers. The browser contract checks center-point hit ownership, click → non-biological legal inspector → Escape, retained L0 level, and focus restored to the spine. Landscape also tests jump-to-Jesus then legal-spine activation.
2. **Dedicated short-landscape mode:** stage selection now has desktop / portrait / landscape modes, including `height < 480` when width is not portrait. The existing 844×390 browser contract requires all 20 L0 cards, rendered card dimensions ≥140×42 CSS px, no pairwise overlap, no horizontal overflow, and a truthful visible subset; it checks a negative drag on a hit node, positive pan in an empty SVG corridor, then jump and inspect the Jesus legal edge. This is a passing browser contract, not a native-touch-device measurement.
3. **Fan meaning and legibility:** the fan now draws up to two actual member identities plus an explicit remaining-count affordance, with member names, roles, and hit targets. Leaf boxes are 148×38 scene units; the browser contract checks at least 10 real leaves, at least 5 `+N` chips, leaf rendered height ≥17 px, and no intersections with other measured L0 boxes. This resolves the earlier count-only decoration finding at source/contract level.
4. **Membership parity:** the spatial contract now loads canonical `groups.json`, projects through publishable-person IDs, and asserts exact set equality for each spatial cluster, tracks unpopulated groups, and rejects unaccounted canonical groups. That closes the previous missing-parity-contract concern at code/CI level.
5. **Print evidence:** the current browser contract now checks hidden controls/theme toggle, retained SVG text and path/line counts, anchor containment in the print stage, and a generated A4 PDF with 2–4 pages and >10 KB. The source-level gap identified at `8524d886` is materially narrowed; no exact-head PDF was downloadable here to verify rendered pagination/content independently, and no A03 delta print receipt is present yet.
6. **Accessibility/focus:** SVG uses group semantics; the contract checks named buttons. It checks focus restored to legal spine after Escape, focus moved to Back on L1 entry, relation-inspector focus restoration, and Back restoring focus to the cluster opener.

### Disposition

**Code/source corrections: verified at `f0ff9a9`; exact-head CI: all check-runs complete and green; independent delta Visual Loop: requested but not yet received; owner visual acceptance: not given.** This is a materially stronger candidate than the preceding heads, but do not carry the older A03 receipt forward as proof of these changes. Await the requested delta-only A03 review of changed items and explicit owner verdict. Keep Classic as default and MAPS separate.

**Clock anomaly continues:** GitHub returns dates on 2026-12-11/12 while the session date supplied to this audit is 2026-12-05. Status/SHA/check results are recorded as returned; timestamp chronology remains unresolved.

### Continuation check (same exact head)

A fresh PR/API read still reports head `f0ff9a908c4c914d6285832408eed6fbae0a1777`; the aggregate is unchanged at 23 success / 3 skipped / 0 pending / 0 failed. Gmail search for that exact SHA returned a complete empty result. A direct Actions job-log retrieval for the production-like candidate also failed with `EOF` from the GitHub log-storage endpoint, so no runner log could be used as a substitute for the unavailable artifact. No A03 delta receipt appeared in the latest issue comments.

## Independent A03 delta receipt — `f0ff9a908` (AuditRepo #748, Addendum 3)

This is the requested seventh-pass, exact-head A03 receipt, not a predecessor-head replay. I read the merged [AuditRepo #748 evidence package](https://github.com/FedorMilovanov/AuditRepo/blob/825bd89dbcc3511e1f888ce08110621d79e86c41/projects/gb-is-my-strength/incoming/ce1a1eed/2026-12-10/evidence/visual-loop-tactile2536-2026-12-11.txt), the product evidence bundle at commit `a5205830fcd75fa8c2a2a8859bc69b77f1a8f262`, its JSON measurements, and opened the exact-head L0 desktop/light+dark, mobile L0/light+dark, REF06 desktop/mobile light+dark, REF09 desktop/mobile, landscape, and legal-inspector captures. A03 describes a local production-like build and Chromium 158 run. This is independent evidence about behavior/geometry, not the owner's final aesthetic verdict.

### Reconciled closures on this SHA

- **Legal-final P1: closed by A03's direct witness.** 21/21 sampled points reach the legal segment; 5/5 pointer clicks open the legal-parent inspector; Enter opens it; Escape restores focus. The exact source now selects `legal-parent`, exposes a named `role=button`, and the legal layer is painted above the fan. This agrees with the passing exact-head browser contract.
- **Landscape P1 (pan and readable card size): closed narrowly.** A03 reports 844×390 stage 844×279; cards/pills are about 190–196×53–55 px; empty-corridor drag and touch swipe pan. The initial camera has only 5/21 nodes inside a 2903 px-wide scene, and the legal chip begins around x=2470. There is a “К Христу” jump, but no fit/zoom/minimap or start/end navigator in landscape. This is an explicit horizontally pannable composition choice in the current owner direction, not a failed pan contract; the remaining overview/navigation affordance is a product choice, not grounds to regress its proven sizing.
- **Fan identity and honesty: feature closed, legibility not closed.** The displayed leaves are actual member identities and the chip reports remaining/total counts. However A03 measured the rendered desktop leaves at 93.3×20.6–27.7 px (26/28 below 36 px) and tablet leaves at 83.6×18.5–24.8 px (27/28 below 36 px); the overflow chips are also under 36 px. The browser assertion only requires leaf height ≥17 px. Thus identity semantics are repaired, while rendered-size/readability remains an open delta. Do not confuse 38 scene units with 38 rendered CSS px.
- **Membership parity: contract present and green.** The current contract compares each copied spatial member set against `groups.json` projected through publishable IDs. A03 notes that a mutation-drift test was not rerun in CI form; the exact-set assertion itself is wired into the passing contract.
- **Print: strong structural evidence, two floating controls remain.** A03's exact-head JSON reports a 355,994-byte, four-page A4 PDF, 14 embedded fonts, scene SVG 1440×869 with 76 text and 122 path elements, zero scene images, and zero scene elements outside its measured stage. It also reports two global floating buttons (“Переключить тему”, “Открыть поиск”) in print. This improves on the earlier smoke-only state; whether those global controls are acceptable in the canonical PDF remains for owner disposition. The artifact was not opened locally, so these PDF internals are attributed to A03's saved measurement.

### Residuals and evidence-quality limits

1. **L0 desktop title/reference text:** four intersections are reported in both light and dark: «Лев от Иуды»×«Быт 29:35» (53 px²), «Израиль»×«Быт 25:26» (51), «Мессия»×«Ис 7:14 · Мф 1» (45), and one ≤45 px². The exact candidate screenshots show this is a distinct label-layout concern; preserve the references and actionable cards.
2. **Fan pair boxes: provisional, not yet proven pointer dead zones.** A03's group-envelope probe reports 18 fan/overflow-chip pairs at about 456 px² each. The owner later clarified that a whole SVG `<g>` rectangle includes `pointerEvents="none"` stems. The current contract separately checks the actual fan `<rect>` pair geometry and passes it. Therefore do not reposition the fan based on those broad envelopes alone: sample actual intersection points with `elementFromPoint` and verify whether an intended action is covered. The small rendered label sizes above are independently measured and remain open regardless.
3. **L1 chrome↔scene box pairs: provisional.** A03's broad envelopes report 6 tribes and 12 family intersections, but do not establish painted hit ownership/action outcomes at those points. The owner explicitly classifies them as candidates. The exact-head browser contract has no per-pair `elementFromPoint`/action witness for these control-card pairs. Triage actionable child bounds and sampled hit targets before layout changes; do not call every group-envelope intersection a dead zone.
4. **F-C2 theme-toggle witness has a false-green gap.** I independently checked the exact-head browser-contract source: it reads optional `#themeToggle.getBoundingClientRect()` and only asserts collision when the element exists. It never first asserts the theme control is visible, non-zero-sized, and in the viewport. A 0×0 rectangle therefore passes; A03 reports seeing that state once and reports header overlaps of 666 px² desktop / 874 px² mobile. Those overlaps are not yet proven user-visible defects, but the contract is inconclusive. Require visible/non-zero/in-viewport checks after scroll/reveal and theme change, then test sampled hit ownership.
5. **REF09 family on mobile: directly visible residual.** I opened the exact current `w-fa-m.jpg` capture (390×844; Git blob SHA `8e65c283ce4e46859802516597f5a32121d581b0`). The family graph occupies a small central patch with substantial unused vertical space; node labels are too small to make the first viewport useful. The dark counterpart shows the same scale issue. This corroborates the owner's separate visual note; keep the certified subset and missing-person caveat, but mobile family framing still needs a bounded correction.

The A03 seventh-pass matrix reports zero text-leaf collisions for L1 tribes and family in desktop/mobile light/dark, and zero for L0 mobile light/dark. Its exact-head L0 desktop text overlaps are the exception. A03's own disposition leaves art/visual verdict owner-only; no explicit owner visual acceptance has been recorded.

### Current exact-head disposition

The current candidate has independently verified closures for legal-final interaction, responsive landscape sizing/pan, fan member identity, and data-set parity. The delta still contains true L0 desktop label collisions, undersized rendered fan leaves, mobile REF09 framing weakness, and an unvalidated theme-toggle F-C2 witness. Fan and L1 chrome box-envelope intersections need precise point-hit triage before any redesign. CI remains green, but **green CI + A03 receipt are not owner acceptance**. Keep #2536 Draft, preserve Classic default and MAPS separation, and follow the existing bounded W453 lane (no extra workflow/PR).

## Scope correction / W456–W457 follow-up (same `f0ff9a908`)

A fresh read of the owner comments and exact-head source changes the classification of several W453 overlap reports. **Do not use A03 v8's `29/49 painted-blocked` or `52 partial-block` figures as Product defects until its owner-resolution bug is corrected.** The owner traced the false positive: `triage3.mjs` classifies a painted child fan `<rect>` before its ancestor `[data-spatial-hit="true"]` group, even though the child has no independent handler and the parent owns the action. The existing Product contract separately checks the actual fan rects; those checks pass. This also corroborates the earlier caution about whole-group bounds including `pointerEvents="none"` stems. Preserve the candidate geometry pending a corrected owner-resolved rerun.

### Exact shared-control source and authorized boundary

I fetched the exact `f0ff9a908` Git object without switching branches and checked the route, mobile chrome, and global `js/site.js` source:

- `/rodosloviye/` mounts `MobileChromePage` (`.mcp-search`) and the G09 topbar/Navigator search. That mobile component does **not** declare `[data-fc-root]` or `[data-gbs2-theme]`.
- The global script injects `#gbFloatingControls` when `.breadcrumb` exists and neither an existing `#gbFloatingControls` nor `[data-fc-root],[data-gbs2-theme]` is present. Its actual controls are `.gb-fc-theme` and `.gb-fc-search`.
- The previous F-C2 witness checked optional `#themeToggle`; that is not the active injected control and can be 0×0. So the green overlap assertion was false-green for this route. The genuine target is `.gb-fc-theme` / `.gb-fc-search`, and these duplicate/overlap the MobileChromePage/G09 controls. The print capture also reports the global floating controls as visible.
- Exact owner disposition is **SYSTEM-owned handoff**, not a TACTILE local workaround. Do not edit shared `css/site.css` / `js/site.js`, suppress injection with a route-local marker, hide/reposition/remount the canonical cluster, or rebuild shared theme/search in G09. Keep the measured evidence and hand off the global owner boundary for a coordinated design. No such issue/PR was opened from this audit branch.

### Remaining TACTILE-scope work and precise adjudications

- **Confirmed visual residuals:** L0 desktop still has four title/reference collisions (light/dark); rendered fan leaves remain 20.6–27.7 px on desktop and 18.5–24.8 px on tablet, despite 38 scene-unit leaf height and the contract's weak 17 px floor. The exact REF09 mobile screenshot `w-fa-m.jpg` corroborates an underfilled first viewport. A03/owner report quantifies its graph at about 320×246 px (24% of 390×844), with roughly 352 px above, 245 px below, and 10–11 px labels. Keep actual IDs/relations, the admitted subset and missing-person note; use the AuditRepo #738 specimen only as art/structure reference, not as production code or its 12-person fixture.
- **Do not redesign on broad overlap counts.** Corrected owner resolution is required for fan children. For L1 chrome/card candidates, compare actionable child geometry, sample actual intersection points with `elementFromPoint`, record nearest action owner, and verify what action fires. A group envelope alone is not a dead-zone proof.
- **F-C2 must test the real controls.** Assert `.gb-fc-theme` / `.gb-fc-search` are visible, non-zero, in-viewport and stable after scroll/theme change; then record point-hit ownership against both mobile chrome and G09 toolbar. The owner reports «Мф / Лк» at 390×844 as 67% usable with 3/9 samples returning `HEADER`; this is unresolved until exact sample coordinates, top element, nearest header/button, computed `pointer-events`, and intended action outcome are recorded. Do not presume those samples are covered by a distinct overlay.
- **Landscape chrome/navigation witness:** the current actions (`К Христу`, `Эпохи`, `Навигатор`, `Мф / Лк`, `Тур`, `Классический граф`) are real wired controls; the latest 844×390 screenshot shows them. Verify Era/Navigator toggles via `aria-expanded` and actual rail/minimap/zoom visibility, then confirm no node remains under an active control. At mobile width, verify horizontal scroll/swipe to «Тур» and «Классический граф» and that the final action is discoverable; do not add a duplicate start/end action. The owner also asked for three exact «Мф / Лк» sample-point reports because a center click alone does not prove its full hit area.
- **Print/global chrome belongs to the same SYSTEM handoff.** The PDF/vector scene evidence remains strong, but global floating theme/search controls are still reported in print. Do not suppress or restyle the shared cluster from the G09 component lane.

### Fresh status and disposition

Latest `gh pr view` and check read still report PR #2536 at `f0ff9a908c4c914d6285832408eed6fbae0a1777`, **OPEN / Draft**; the last exact check aggregate remains **23 success / 3 skipped / 0 pending / 0 failed**. Remote refs still show MAIN `05c111b2f609813a24c53299e037d214a87ad23c` and PR branch `f0ff9a908…`; prior compare remains 15 ahead / 0 behind. No product or shared-control files were changed. A corrected v8 owner-resolution rerun and explicit owner visual acceptance are still absent. Keep the existing PR Draft; proceed only with bounded TACTILE items and the separately owned SYSTEM handoff.

## Live continuation — exact remote state `8d09404d` (latest API read)

This entry supersedes the preceding `f0ff9a908` status for current-remote questions; all older measurements remain SHA-scoped historical evidence.

### Remote ref and checks

- `gh pr view 2536`: **OPEN / Draft**, remote head `8d09404dd0119806e7b0df6c3c035716f684048a`, source branch `arena/42638379-gb-is-my-strength`; latest API `updatedAt` was `2026-12-17T11:56:20Z`.
- `git ls-remote` confirmed remote `main=b17c05666f3c4479781d4f6b7f8e73eab228b5f7`, PR source `8d09404d…`. GitHub compare reports the PR **17 ahead / 22 behind**, merge base `517289d1ab1d12e783ab130841e7040060617c50`, `diverged`. This is materially different from the earlier caught-up report; do not repeat that older comparison as current.
- Latest `gh pr checks 2536`: **23 pass, 3 skipped, 0 pending, 0 failed** (including Browser contract, production-like candidate, interactive audit and a4-paper). Green checks do not resolve visual acceptance or source-level untested paths.
- As recorded earlier, remote timestamps continue to exceed the system date supplied for this session. Treat returned SHAs/statuses as observations; do not infer a reliable chronology from timestamps.

### Owner disposition and updated review scope

The current owner comments materially change the product direction: actual screenshots of `63c03fcd` were explicitly reviewed and judged visually inadequate (small flowchart at 55% fit, tiny secondary labels, heavy rails; under-scaled radial scene; conventional REF09 org chart; mobile heading/chrome and landscape clipping). The follow-up directs one coherent art-directed pass on current head `8d09404d`: stage-first hierarchy, editorial title/type and differentiated historic scenes, larger legible initial L0/REF06/REF09 with progressive disclosure, compact portrait/landscape composition, and real desktop/portrait/landscape before/after images. Keep canonical facts and known legal/pan closures; only use provenance-approved portraits. MAX ATLAS owns final art direction; TACTILE is sole writer; no parallel renderer/PR/workflow or new audit matrix. Shared chrome remains outside the G09 local lease.

This is an explicit **negative visual product verdict**, not visual acceptance. It also retires any suggestion to spend another wave on geometry-only observations without demonstrated visual or interaction impact. However, this audit continuation itself did not receive user authorization to alter Product code or the PR; no such edit or PR operation was performed.

### Independently rechecked deterministic L0→L2 scene-loss defect

At exact remote `8d09404d`, I read `spatialScene.ts` and `SpatialAtlasView.tsx` directly from the Git object (without checkout or branch switch):

- `pushPersonNav` sets `level: 'l2'` and carries the current `clusterId` through unchanged. From the initial L0 state that remains `null`.
- The L0 SVG branch is gated by `nav.level === 'l0'`; the relevant L1 branches need a resolved cluster. Thus a direct L0 person open selects neither scene while L2 details are active. L0 anchors disappear; the minimap also leaves the overview branch on L2. The same navigation helper is used by direct fan-leaf and search opens.
- This source trace independently confirms owner comment `7643626499`; it is deterministic code-path evidence, not a new browser run. The existing green browser contract does not currently prove this direct route. The separate L1→L2 path remains distinct and should stay covered.
- Later owner comments report a small existing isolated patch and desktop/portrait/landscape interaction differentials, but state that it has **not** been applied to the remote PR head. Those are owner-reported handoff evidence, not local product source or independent exact-head validation. Expected bounded acceptance must preserve the right parent scene, camera/minimap and return focus for direct L0→L2 and L1→L2, on keyboard/pointer/touch, including Back and Escape; do not conflate it with the visual redesign.

### Branch / workspace boundary

The active local branch remains `arena/92044a4b-gb-is-my-strength`, HEAD `3f8f9d9d091c2ecb4b19b3f9bef77004a14c74bb`; it is not the PR writer branch. Local status remains only `M docs/atlas/README.md` and `?? docs/reviews/super-max-grandmaster/`. Exact PR source was inspected via Git object reads only. No checkout/switch, product-source change, commit, push, PR edit, synchronization, or shared-control change was made. `git diff --check` passes. Preserve this boundary unless the user explicitly authorizes broader product work on this branch.

## Latest exact-head continuation — `90c1e973` (live read)

The remote advanced after the preceding `8d09404d` entry. This is the new current remote snapshot; older notes remain scoped to their recorded SHAs.

### Current refs and CI

- PR #2536 remains **OPEN / Draft**, head `90c1e973141b3f0af9ebe491de1d0e012ef67e52` (`feat(genealogy): stage-first G09 art direction, L0->L2 canvas/focus preservation, REF06/09 polish`). `main` is `e86fac109c7d6888d60c0e4c47925e387daf42ca`; compare reports **19 ahead / 1 behind**, merge base `b17c05666f3c4479781d4f6b7f8e73eab228b5f7`.
- Latest `gh pr checks`: owner readback reports **22 pass / 2 fail / 3 skipped**. `Genealogy full browser release gate` passes; `Genealogy reduced-motion release gate` fails; `Candidate Merge Gate` fails as a consequence of the production-like failure. Other listed checks include Browser contract, production-like contract, pixel diff, a4-paper, interactive audit, and source/data contracts. This head is not green, despite the earlier all-green status on `8d09404d`.
- The check-run annotation gives the specific failing assertion: `Legal spine center point must belong to [data-g09-legal-spine="solomon-jesus"]`, with `{cx:701, cy:1600.5161, ownsHit:false, hitTag:null}`. In the test's `getBoundingClientRect` coordinate space, y≈1600 is beyond both configured reduced-motion heights (390×844 and 1440×1000), and `elementFromPoint` returns null. It is **not** evidence that another painted element occluded the spine. The annotation does not identify the browser/viewport iteration, so do not assign it to 1440×1000 or any particular browser. The same assertion is after earlier direct L0→L2 / fan tests and does not first report the target/stage rect or scroll state. Exact cause (product reachability/framing versus harness sequence/timing) remains unadjudicated; do not weaken the assertion without evidence.
- The preceding `gh run view --log-failed` still fails with `EOF`; Checks API annotations give a stable SHA-specific failing assertion but no runner trace. Owner's latest readback explicitly confirms the failing assertion is the legal spine hit test, **not** the preceding reduced-motion `running animations === 0` assertion. Reproduce/inspect the actual legal target position at both reduced-motion viewports before assigning root cause.

### Exact source progress and residual evidence

At `90c1e973`, source contains the described stage-first editorial L0 bands/headers, thinner 204/242 px desktop rails, the enlarged desktop fan, larger REF06 radial/card layout, REF09 maternal group frames (with `v2-draft` markers), derived `sceneLevel` retaining the L0/L1 canvas at L2, and capture of the person opener for return focus. It removes the route-local CSS overrides for `#gbFloatingControls` / `.mcp-top`; no shared-control stylesheet/script edit is in the commit. This is substantive product progress and addresses the previously source-confirmed L0→L2 scene-loss path. It is source evidence, not independent frame review.

The owner/A03 exact-head report on predecessor `8d09404d` documented further not-yet-closed issues that this commit intends to improve: REF09 mobile label fonts remained median 10.8 px (explicitly below the owner readability request); a missing-data caveat was absent in rendered L0/L1 DOM; landscape remains a wide horizontal scene; print still contains the global shared floating buttons. Those numeric results are predecessor-head observations only. The new commit claims stronger REF06/REF09 and new caveat/provenance tags, but no exact-head independent A03 visual readback was returned in the latest data I checked. Treat them as **retest required**, not current pass/fail.

### Disposition

The new commit implements the bounded direct L0→L2 preservation direction and a coherent visual pass, but has a concrete failing exact-head gate. Because the fail coordinate is outside the 1440×1000 viewport, classify it first as a reachability/framing-or-harness-sequencing failure, not occlusion. The test should report stage rect, page `scrollY`, legal target rect, viewport dimensions, and active scene/camera after Back; then establish visible target location before `elementFromPoint` and real click. Existing owner instruction says not to spend another geometry-only wave: prioritize correcting this failed witness and reviewing the actual final desktop/portrait/landscape frames for the requested art direction. PR remains Draft; no user visual acceptance is recorded.

Workspace boundary is unchanged: local branch `arena/92044a4b-gb-is-my-strength` at `3f8f9d9d…`; no checkout, source write, PR mutation, push, or shared-control change. Only this audit file was extended in this turn; `git diff --check` passes.

## Fresh documentation + current-head readback — `3160388a`

This entry supersedes all earlier live-status fields. Older observations remain attached to their original candidate SHA.

### Current remote state

Live readback repeated on 2026-12-05: `gh pr view 2536`, full `gh pr checks 2536`, and `git ls-remote` for PR branch and `main`.

- PR #2536 is still **OPEN / Draft**, head `3160388aa2968dfa5eb05b6f6d980019f69a17c6`, branch `arena/42638379-gb-is-my-strength`; `main=e86fac109c7d6888d60c0e4c47925e387daf42ca`. The candidate's merge commit has `e86fac109…` as its second parent; GitHub reports `mergeStateStatus=CLEAN`.
- Fresh live `gh pr checks`: all required active checks pass, including `Build and audit production-like candidate`, `Candidate Merge Gate`, Browser contract, Home Chromium/WebKit, `interactive-audit`, `a4-paper`, and `pixel-diff`; 24 pass, 3 autofix checks are skipped, 0 fail. This matches the owner readback's **24/24 active PASS, 3 skipped, 0 fail**.
- A fresh retry of `gh run download 50126126646 --name home-browser-contract-50126126646` still fails with blob-host `EOF`; the artifact is unavailable for frame inspection in this environment.
- No GitHub review is submitted (`reviewDecision` empty; reviews API returned none). Clean mergeability + CI is not the owner visual verdict. Keep the existing PR Draft.

### `90c1e973` reduced-motion failure: correction and closure on current head

The latest owner readback identifies the former failure's root cause, and exact `3160388a` source contains the correction:

- The `1440×1000` run had allowed prior interactions to leave `[data-g09-spatial]` starting near y≈770; the legal-spine hit rect then had `cy≈1600.5`, outside the viewport, and `elementFromPoint` returned null. Three `assertSpatialAtlasBrowserContract` contexts also failed to receive `GENEALOGY_REDUCED_MOTION=1`.
- Current contract forwards the selected reduced-motion mode to the desktop, portrait and landscape spatial contexts; it scrolls the spatial region to block-start with instant behavior, settles on two animation frames, and scrolls the legal segment into view before sampling. It retains the positive `ownsHit === true` and click/inspector assertions (no threshold/assertion was weakened), and records `innerHeight` / `spatialTop` diagnostics.
- Current CSS disables smooth scrolling under reduced motion, and rail opening/overlay behavior now uses the 1200 px threshold. This source is consistent with the green current exact-head full and reduced-motion gates.

The previous `90c1e973` report should not be treated as current red status. The earlier run failed the coordinate probe, not the `getAnimations().running === 0` assertion. The latest A03 author reports a successful local reduced-mode rerun on the 316 head's predecessor chain; the exact current workflow pass is independently confirmed by GitHub checks. Its runner artifact still could not be downloaded here (new `gh run download` attempt returned blob-host EOF); no local screenshot/PDF inspection is claimed.

### Latest A03 findings and exact-source carry-forward

The newest independent visual/geometry report is pass 11 on predecessor `90c1e9731`, not `3160388a`. It explicitly reports:

- improvements at `90c1`: fan leaves 0/28 below 36 px at both 1440×1000 and 768×1024; portrait REF09 21 cards with 14.5 px names and 0/21 cards below 36 px; L0 stage fills 99.9%; legal-final works in the reported 1440/768 witnesses; and a separate landscape mode with controls unclipped.
- unresolved REF09 landscape 844×390: 21 cards, reported minimum height 13.4 px and 21/21 under 36 px; names are unreadable in the report's actual frame.
- SYSTEM-owned floating-control residual: reported `.gb-fc-theme`/`.gb-fc-search` cluster collides with `.mcp-top` (1364 px²) and `.mcp-search` (1012 px²); both global buttons remain visible in print. The report's PDF/geometry numbers belong to `90c1`, not a local `316` artifact review.
- A concern that the browser contract suppresses the cross-owner `.mcp-*` versus global floating-cluster pair.

I inspected the exact source delta `90c1e9731 → 3160388a` without branch checkout. `spatialScene.ts` is unchanged; `SpatialAtlasView.tsx` changes only rail initialization/closure thresholds; CSS moves the same overlay-rail rule to 1199 px and adds reduced-motion scroll behavior; the browser contract adds deterministic scroll/settle logic and reduced-motion forwarding. Accordingly:

1. **REF09 landscape is a high-confidence carry-forward, not yet a new numeric 316 measurement.** At exact `3160388a`, `stageMode` recognizes landscape by stage height, but `isCompactStage` still means width `<680`; `buildAbrahamFamilyScene` is still passed only `isCompactStage`. At 844×390 its scene therefore uses the wide/non-compact family placements and camera fit, not the portrait layout. The 90c measured 13.4 px result is likely unchanged by the 316 delta because family geometry is byte-identical and the rail was already overlayed at 844 px, but no same-SHA image/DOM readback was available. Retest this already identified P1 at the existing 844×390 witness; do not create a new matrix.
2. **F-C2 coverage still skips the actual shared pair.** The exact 316 browser contract still has `if (isMcpControl(audit.globalControls[i]) !== isMcpControl(audit.globalControls[j])) continue;`. This intentionally omits `.mcp-*` ↔ `#gbFloatingControls` from the pairwise global-control collision assertion. The 1012/1364 px² measurements are at 90c, but the exclusion is present on 316. Do not reintroduce a route-local workaround; this remains the bounded SYSTEM handoff for shared Floating Cluster ownership.
3. **Print leakage is an owner-reported 90c finding; exact 316 visual/PDF confirmation was unavailable.** The 316 PR delta contains no shared `js/site.js` / `css/site.css` changes, and G09 print CSS only owns atlas composition. Treat shared buttons in print as an unresolved SYSTEM handoff pending coordinated evidence, not as permission for local suppression.
4. **Data provenance caveat is present in exact source:** the REF09 scene emits a `v2-draft` note naming Hagar→Ishmael, Keturah, Dinah and Bilhah/Zilpah maternal links outside the 154-person slice; the component renders it as `data-g09-family-footnote`. This source trace addresses the older “no missing-data note in DOM” observation; it is not a browser/visibility proof, particularly in landscape.

### Documentation and authority state read for this continuation

I refreshed the active repo entrypoints and the current-main versions, rather than treating this old branch's prose as current:

- `AGENTS.md`, `AGENTS-REFERENCE.md`, `OWNER-INVARIANTS.md`, `OWNER-REQUIREMENTS.md`, `WORK_MODES.md`, `LANE_LOCK_POLICY.md`, `GIT_WORKTREE_POLICY.md`, and `BRANCH_LIFECYCLE_V4.md`.
- `GENEALOGY-DEVELOPMENT.md`, the REF04/06/09 `GENEALOGY-INTERFACE-SPEC`, `GENEALOGY-FOUNDATION`, `GENEALOGY-ENGINE-CONTRACT`, `REFERENCE_TRANSFER_POLICY`, local `docs/atlas/README.md`, and this accumulated exact-head report.

Material current-main deltas: the router points genealogy continuation to the living plan; `AGENTS.md` now has the delegated MAX GB mission/resource-protocol entry; worktree policy clarifies the Arena-assigned branch is canonical and requires exact-head failure triage; branch lifecycle delegates routine completion/merge only for one's own canonical PR under protections; `LANE_LOCK_POLICY` records one appointed main integrator and no unsanctioned main merge while a candidate is being certified. These do not make the independent visual verdict equivalent to a green CI run, and they do not authorize switching from this Arena branch or taking another lane. The living G09 plan specifically says one writer, no second PR/renderer/test matrix, and read exact-head desktop/mobile interaction/visual evidence before acceptance. Dated interface/foundation/engine documents remain design intent where current owner instructions or source differ; the current owner art direction takes precedence.

The repository inventory contains hundreds of Markdown files and historical evidence; I did **not** claim to read every unrelated/archive document. I read the current governance stack and the surface-specific G09/visual contracts that route this task. The separate global MAX project intake (AuditRepo CORE/NEXT_AGENT_PROMPT plus MASTER/PROGRAM across every department) was not silently substituted for this #2536 read-only continuation.

### Current workspace / disposition

The active branch remains `arena/92044a4b-gb-is-my-strength` at `3f8f9d9d091c2ecb4b19b3f9bef77004a14c74bb`, not the PR writer branch. Local status remains `M docs/atlas/README.md` and `?? docs/reviews/super-max-grandmaster/`; I did not change Product files, switch branches, edit/push the PR, or touch shared controls. Artifact retrieval for `home-browser-contract-50126126646` returned EOF. The exact 316 source and hosted checks are read; the actual final images/PDF were not locally viewed. `git diff --check` passes.

**Disposition:** previous reduced-motion CI blocker is closed on exact head 316; current candidate CI is green and synchronized, but PR stays Draft because independent exact-316 frame inspection and owner visual acceptance are still outstanding. The next useful independent action is to inspect the final artifact if a permitted retrieval becomes available, focusing on the existing 844×390 REF09 residual and the reported desktop/portrait/landscape final art direction. Preserve the SYSTEM handoff for shared controls and do not treat the contract's cross-owner collision skip as evidence those pairs are clear.

## Newest exact-head visual witness — A03 pass 12 / TACTILE readback

This addendum follows the live PR update and owner-authored comments through `7818916430` on exact head `3160388aa`. It supplements, and materially sharpens, the landscape carry-forward above. It does **not** mean I locally inspected the linked evidence bundle or its image files.

### Independent exact-head report (owner-posted pass 12)

The newest independent A03 report says the author rebuilt exact `3160388aa` (`npm ci` + production-like build) and ran a reduced-motion/runtime probe. It reports the previous hit-target failure closed: reduced-motion is active, running animations are zero, and legal-spine hit testing resolves to its owned text at 1440, 1024 and 768. The current hosted PR check confirms the corresponding exact-head CI remains green.

The same report supplies two **new exact-head visual residuals** that were not quantified in the earlier 90c-only witness:

1. **1024×768 L0 legibility regression caused by the rail threshold:** same-scene comparison reports zoom 1.06 at `90c1e9731` versus 0.4151 at `3160388aa`; anchor card 303.2×61.5 versus 88×27.4; rendered name 36×18 versus 16×8 px; and all 28 fan leaves below 36 px on 316. This is an independent author's exact-head measurement, not a frame I viewed locally. Source read corroborates the mechanism: stage mode is `desktop` whenever width ≥680 and height ≥480; the 1200 px rail threshold does not create a 1024-specific composition. L0 therefore takes generic whole-bounds `fitBoundsToViewport` at desktop, while the special portrait/landscape branches are not used. The exact source explains the fit behavior; the reported zoom/text measurements still belong to the author's witness.
2. **844×390 REF09/L1 short-landscape failure:** pass 12 reports the 21-card scene at matrix scale 0.28, 52.1×23.5 px cards and 14×5 px rendered names, versus 0.9133 and 157.1×73.1 px cards in portrait. It reports L0 at 1.08 in the same landscape viewport, a 3.9× discrepancy. Source read corroborates the structural path: 844×390 is `landscape`, but `isCompactStage` is true only for `portrait`; `buildAbrahamFamilyScene` receives that false value, and L1 goes through generic fit instead of a bounded readable landscape composition. This upgrades the previous 90c 13.4 px observation into an exact-316 owner-reported witness, while the geometry/caption numbers have not been independently reproduced in this checkout.

The same pass 12 report says on exact `3160388aa`: floating cluster at (328.5,22), 44×90, overlaps `.mcp-top` by 1364 px² and `.mcp-search` by 1012 px²; the A4 output is four pages with two `#gbFloatingControls` buttons visible in print. The PR browser contract still excludes MCP/non-MCP pairs from the global-control collision loop. These are now reported as same-head independent findings, not merely historical 90c carry-forward; shared Floating Cluster ownership remains with SYSTEM. No route-local control changes are authorized by this evidence.

### Evidence classes and disposition update

- **Exact source:** `stageMode`, `isCompactStage`, L0 fit policy and the cross-owner collision `continue` were checked directly in `3160388aa` source.
- **Independent exact-head visual/geometry witness:** A03 pass 12 comment `7818916430` reports the 1024 and 844×390 numbers, floating-control overlap and print leakage. It points to `audit/evidence/a03-candidate-2536-2026-12-11/v12-3160388aa/`, but that path is from the reporter's evidence bundle, not a file fetched into this workspace.
- **CI:** fresh `gh pr checks 2536` remains 24 pass / 3 skipped / 0 fail; PR is OPEN/Draft, CLEAN, with no submitted review decision. This says nothing about owner acceptance.
- **Frames / PDF:** neither the local workspace nor this audit has directly viewed the exact-head frame or PDF. `gh run view --log` and `gh run download` both failed at the GitHub results/blob host with EOF, including artifact `home-browser-contract-50126126646` (39,358,136 bytes). Runtime Interactive Audit run also lists `runtime-interactive-audit-50126126646-1` (24,788,715 bytes). The deploy candidate artifact is listed as 117,296,874 bytes. Artifact metadata is accessible; payload is not in this environment.
- **Owner acceptance:** still absent. Latest PR state remains Draft, and A03 explicitly says technical PASS does not replace visual acceptance.

**Updated disposition:** reduced-motion blocker is closed, but the candidate has two substantive exact-head responsive legibility failures (1024×768 L0 and 844×390 REF09/L1) plus shared-chrome collision and print leakage. These are evidence-backed reasons not to accept/open the Draft. Keep Classic default and MAPS separation; do not “solve” the two geometry issues using the disallowed broad bounding-box relayout, and keep F-C2 within the bounded SYSTEM handoff. Next valid read-only step is to obtain/view the reporter's already-existing exact-head evidence through an allowed channel; do not spin another viewport matrix or infer closure from green checks.

### Contract coverage check prompted by pass 12 (exact `3160388aa`)

I inspected `assertSpatialAtlasBrowserContract` in `scripts/genealogy-browser-contract.mjs` to separate the new measurements from what the green check actually exercises:

- The hard-coded spatial contexts are 1440×1000, 390×844 and 844×390. There is no 1024×768 spatial context in this release-gate function. Its 844×390 branch asserts the **L0** timeline: stage mode/height, 20 L0 anchors+clusters, visible subset, card dimensions ≥140×42, overlap, pan and legal-spine hit target. It does not navigate to REF09/L1 at landscape.
- The 390×844 branch does navigate REF09/L1 and asserts 21 cards with width ≥135 and height ≥58, plus relation-hit overlap and SVG text-collision checks. It does not set/assert rendered name font size. Thus a card-box threshold is not proof that names are comfortably legible.
- No assertion in these branches gives the 1024×768 L0 leaf/card/name legibility floor measured by A03. The configurable general `VIEWPORTS` loop defaults to 390×844 and 1440×1000; its generic visibility assertions do not substitute for a 1024 spatial-composition contract.
- The landscape L0 call to `assertVisibleGlobalControlsClear` still uses the predicate that intentionally skips cross-owner MCP/Floating Cluster pairs; it cannot prove the measured F-C2 clearance.

This explains how the current browser contract can pass while missing the pass-12 1024 L0 and landscape REF09/L1 residuals. It is a coverage/source conclusion, not evidence that I replayed the browser or inspected its frame output. No new viewport matrix is proposed: these are the two already-witnessed sizes.
