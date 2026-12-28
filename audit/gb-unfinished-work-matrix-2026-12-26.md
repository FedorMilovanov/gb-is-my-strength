# GB unfinished-work matrix — 2026-12-26

Snapshot taken with GraphQL `pullRequests(states: OPEN)` plus per-PR reads; `main` was `01dda685` when the sweep
started and `b52713ce7` after the integration in row 1. 105 remote branches, 21 open PRs.

Legend: **CI** = rollup of the head commit; **state** = `mergeStateStatus`. Recommendation is mine, based on reading
the diff, not on the PR text.

## Integrated during this sweep

| PR | What it does | Why it was safe |
|---|---|---|
| **#2609** | Reader projection: a collapsed «Коротко» panel is no longer treated as a publication exclusion, so summaries stay in print and search; new browser-contract case | 3 files, `CLEAN`, CI `SUCCESS`, and the runtime change is narrowly gated to the canonical disclosure (`data-gb-summary-owner="1"`, matching `aria-controls`), while nested/other hidden ancestors stay excluded. Verified the diff myself, un-drafted, merged → `b52713ce7` |

## Ready to integrate, needs one verdict each

| PR | Size | State / CI | Assessment |
|---|---|---|---|
| #2598 glossary recovery | 3 f against `01dda685` | `CLEAN` / CI running | **Unique and needed.** Resets `R.promise` on reject/empty/array dictionary, so a failed load no longer poisons the promise forever; adds a browser test; bumps `js/glossary.js`. Merge first. |
| #2592 editorial slide roles | 16 f against `01dda685` | `CLEAN` / CI running | **Unique.** Drops invalid `role="group"` from `<article>` slides, adds chip-row edge fade, focus-ring padding; 10 of the 16 files are historical `audit/arena-cohort/2026-12-05/` evidence. |
| #2594 unicode readable surfaces | 1 f against `01dda685` | `CLEAN` / CI running | **Unique.** Mixed-script detector now covers `input[type=button|submit|reset].value` and `option/optgroup[label]`, parses with `scriptingEnabled:false` (the actual fix), and adds 6 positive + 4 negative assertions. Marked ready. |
| #2575 Gill settings touch targets | +2230/−117, 36 f | `CLEAN` / SUCCESS, draft | Reader-adjacent and green; plausible follow-up to Reader settings a11y. Worth finishing next. |
| #2444 genealogy etymology identity | +1097/−467, 8 f | `CLEAN` / SUCCESS, draft | Small, green genealogy data-integrity fix (reject ambiguous person matches). Needs domain review of the match rules, then merge. |
| #2403 dependabot @astrojs/react 7.1.9 | +159/−739, 2 f | `BEHIND` / SUCCESS | Rebase onto main and merge; nothing else blocks it. |

## Blocked — real work, real blocker

| PR | Size | State / CI | Blocker |
|---|---|---|---|
| #2536 genealogy G09 SVG-first atlas | +12926/−361, 78 f | `BLOCKED` / FAILURE | The largest genealogy candidate; red checks. This is the P1 genealogy direction — the right next deep engagement, not a merge candidate. |
| #2591 nagornaya footnote popovers | +4893/−65, 53 f | `DIRTY` / FAILURE | Merge conflict + red. Rebase is mandatory before any judgement. |
| #2610 konfessii 3D asset revisions | +6/−6, 2 f | `BLOCKED` / FAILURE | Tiny, probably a stale asset-revision literal (the same class of break that stalled the Reader lane). Cheap win once the failing check is read. |
| #2582 dependabot actions group | +192/−192, 82 f | `BEHIND` / FAILURE | Rebase + re-run; touches 82 workflow files, so it deserves a read, not a reflex merge. |
| #2563 dependabot npm non-major | +512/−512, 2 f | `BEHIND` / FAILURE | Rebase + re-run. |
| #2579 npm audit report integrity | +80/−10, 2 f | `BEHIND` / FAILURE | Security evidence rule; rebase and re-run. |

## Historical / low priority — do not merge as-is

| PR | Why |
|---|---|
| #2573 music Reader W16 | +30400/−1 across 208 files, draft, red. A feature branch dumped whole; needs to be re-cut into reviewable slices before it can be judged. |
| #2580 pastor summary disclosure | +11117/−1239, 141 f, green but draft — same bundle problem. |
| #2507 / #2508 / #2509 visual loops (pastor, heart book, bio archive) | 3–7 files each, CI green, `BEHIND`. They are small and self-contained; each needs a fresh visual check against the current owner references before merging, since their references predate the Reader canon that just landed. |
| #2581 christmas research corpus | +594/−0, 43 f, green, draft — research material, needs an editorial decision, not an engineering one. |

## Duplicate clustering — RETRACTED, the hypothesis was wrong

**This section previously claimed** that #2592, #2594 and #2598 were "one batch with three titles" and recommended
picking one carrier and closing the others.

**That was wrong, and it was wrong because it read line counts instead of files.** Measured against merge-base
`01dda685` by listing each PR's files and comparing blob SHAs:

| PR | files vs `01dda685` | union | shared files with the other two | verdict |
|---|---|---|---|---|
| #2598 | 3 | — | **0** | glossary promise recovery — unique |
| #2594 | 1 | — | **0** | mixed-script detector — unique |
| #2592 | 16 | 20 | **0** | ARIA/chip-row/focus-ring + historical evidence — unique |

Zero pairwise overlap, zero shared blobs, and no file common to all three. The ~100-file footprint came from each PR
being **behind** main, so every PR diff carried the same replayed history — not the same content. All three were
`BEHIND`; they were updated with `PUT /pulls/{n}/update-branch` and are merging independently, in the order
#2598 → #2594 → #2592.

Lesson recorded because it is the exact failure the standing instructions warn about: the numbers looked like a
pattern, and a pattern is not a measurement.

## Corrected status of the other lanes (2026-12-26)

| Item | Finding |
|---|---|
| A11y of shared chrome | `heading-anchor` is 28×28 at 1440 (not 14) and 44×44 at 390; `gb-fc-btn`/`sd-close` are 44×44 on mobile. Only `.ss-btn` was genuinely small — and for a specific reason: its coarse-pointer rule was dead code, beaten on specificity. Fixed and guarded by a new contract. |
| Atlas `/map/` | Real product: 61 nodes, wheel zoom, drag pan, minimap, `?focus=` deep link, keyboard open/close. Two mobile defects measured (2.5.8 target size; list fallback clipped to 0×0). |
| Genealogy `/rodosloviye/` | My first pass was also wrong ("no pan/zoom"): the tree is a React Flow graph at `#genealogy-tree` with zoom buttons 44×44, pan, search camera travel and +2 435 chars of person detail. Real gaps: 5 of 154 nodes reachable, search combobox never expands. |
| Etymology data | First-match-wins attaches 65 of 213 research entries to the wrong homonym; «Enoch» quotes Gen 5:24 but lands on Cain's son in the shipped artifact. Fix exists in #2444, owner's lane. |
| Static contracts | 8 static contract scripts run on main: all pass. The one apparent failure (`article-native-contract-audit.js`) was my 120 s timeout — it needs ~193 s. Not a stale contract. |

## What is missing from nearly all of these PRs

Evidence. Same failure mode as the Reader lane: none of the 21 PRs carries committed frames or receipts, so a
session that dies takes its proof with it. The Reader certification I just published
(`audit/evidence/reader-unified-2026-12-25/CERTIFICATION.md` + `main-2026-12-26/`) is the pattern worth copying:
frames, SHA-256, raw measurement JSON, and a one-page verdict next to a named commit.
