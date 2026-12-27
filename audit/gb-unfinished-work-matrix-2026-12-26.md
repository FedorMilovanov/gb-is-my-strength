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
| #2598 glossary recovery | +4995/−1114, 105 f | `CLEAN` / SUCCESS | Green and mergeable, but the size is far larger than «recover after temporary dictionary failures». Needs a file-level split check before merge; likely carries bundled lane work. **Do not merge blind.** |
| #2592 editorial slide roles | +7138/−1162, 120 f | `CLEAN` / SUCCESS | Same shape as #2598 — a small titled fix on top of a large branch. Split first. |
| #2594 unicode readable surfaces | +5004/−1120, 105 f | `CLEAN` / SUCCESS, draft | Third PR with the same ~105-file footprint: almost certainly the same base batch re-cut three ways. Pick **one** carrier, close the duplicates with a pointer. |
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

## Duplicate clustering — the one structural finding

#2592, #2594 and #2598 all sit at ~105–120 files and ~+5000/−1110. Three open PRs of the same shape are not three
independent fixes; they are one batch with three titles. The cheapest correct action is to pick the carrier with the
best CI and the narrowest stated intent, land it, then close the others with an explicit «content landed in X» note
so no unique work is lost. I did not do this yet because the file-level comparison needs more than the summary
counts, and a wrong pick would silently drop someone's work.

## What is missing from nearly all of these PRs

Evidence. Same failure mode as the Reader lane: none of the 21 PRs carries committed frames or receipts, so a
session that dies takes its proof with it. The Reader certification I just published
(`audit/evidence/reader-unified-2026-12-25/CERTIFICATION.md` + `main-2026-12-26/`) is the pattern worth copying:
frames, SHA-256, raw measurement JSON, and a one-page verdict next to a named commit.
