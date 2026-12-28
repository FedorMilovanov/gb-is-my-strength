# Open PR triage — objective pass, 2026-12-26/27

Base: `origin/main = b52713ce7`. Method: fetch every open PR head, then

```
git diff --name-only origin/main...<ref>            # real PR surface (three-dot)
git merge-tree --write-tree origin/main <ref>       # does it still merge?
```

GitHub's `BEHIND` badge is not the same question as "does this still apply":
all but one of these merge cleanly even though every one of them is behind.

| PR | Title (short) | Files vs main | Insertions | Dry merge into main |
|---|---|---|---|---|
| **2591** | nagornaya: keyboard-operable footnote markers | 53 | 4 893 | **CONFLICT** |
| 2573 | music: native Reader preview | 208 | 30 400 | clean |
| 2582 | ci(deps): github-actions group | 82 | 191 | clean |
| 2536 | genealogy G09 atlas (owner lane) | 44 | 12 926 | clean |
| 2581 | christmas research corpus | 43 | 594 | clean |
| 2580 | Pastor summary disclosure consumers | 11 | 184 | clean |
| 2443 | genealogy nations importer | 8 | 467 | clean |
| 2444 | genealogy etymology | 8 | 1 097 | clean |
| 2509 | VISUAL LOOP W04 biography archive | 7 | 275 | clean |
| 2610 | system: Konfessii bundle (NOT my lane) | 7 | 400 | clean |
| 2612 | core: adversarial persistence + SW lab | 6 | 705 | clean |
| 2575 | Reader settings touch geometry | 4 | 51 | clean |
| 2507 | VISUAL LOOP W01 pastoral series | 3 | 60 | clean |
| 2508 | VISUAL LOOP W03 Heart book | 3 | 137 | clean |
| 2403 | bump @astrojs/react | 2 | 159 | clean |
| 2404 | bump @xyflow/react | 2 | 47 | clean |
| 2563 | npm-non-major group | 2 | 512 | clean |
| 2579 | security: npm audit evidence | 2 | 80 | clean |
| 2611 | home brand on narrow screens | 2 | 96 | clean |

## Decisions taken this session

| PR | Decision | Evidence |
|---|---|---|
| 2592 | **MERGED** 2026-12-28T01:00:14Z as `8d88d3849` | 31 checks pass, 4 skipped, `MERGEABLE CLEAN`; verified in a fresh build: 0 `article role="group"`, both slides keep `aria-roledescription="слайд"` |
| 2598 | **MERGED** 2026-12-28T09:15:25Z as `fc872aa77` | 40 checks pass, 2 skipped. Post-merge A/B on a real main build shows the asset contains the fix (`R.promise=null`) but user-visible recovery is unchanged (1 of 37 glossary terms still load after a blocked first attempt) — hardening only, documented in a comment on the merged PR |
| 2594 | **MERGED** 2026-12-28T10:05:50Z as `fcf0510df` | 8 checks pass / 1 skipped. Its contract is genuinely reachable: `assertMixedScriptContract()` is called from `scripts/article-qa.js:37` and `scripts/readable-audit.js:10`, which run in `source-authority-contract.yml` and `shared-files-guard.yml` |
| 2611 | **MERGED** 2026-12-28T11:40:38Z as `2c0a9bb7c` | 31 checks pass / 4 skipped. Defect reproduced at 320 px (140 vs 149 px, 9 px cut) and at 280 px (24 px cut); fix verified by injecting its own rules (156 = scrollWidth, controls 44×44, overflow 0) |
| 2444 | Commented with measured impact, not merged | 65 of 213 etymology entries attach by first homonym; proven on the shipped artifact (Enoch). Owner is `arena-3149e1ed`, coordinator #2456 |
| 2536 | Commented with measurements and a correction, not merged | owner lane; my first numbers were wrong and I corrected them publicly |
| 2591 | Flagged as the only real conflict | `merge-tree` reports CONFLICT; 53 files, 4 893 insertions — needs a rebase by its owner, not a blind merge |
| 2573 | Not touched | 208 files / 30 400 insertions of music lane work; a blind merge is exactly what the standing instruction forbids |
| 2610 | Not touched | explicitly out of my lane (SYSTEM INTEGRITY MAX) |
| dep bumps (2403, 2404, 2563, 2582) | Left to the owner/bot | routine, no unique GB content, and `package.json`/`.github/` are guarded files |

## Notes that matter for whoever picks these up

- **Only #2591 conflicts.** Everything else is mechanically mergeable; the
  blockers are CI queue and ownership, not git.
- **#2575 is a 51-line CSS geometry fix**, scoped with `@layer components` and
  `[data-gill-v16]`, for the settings sheet handle. It is the kind of change
  that can be verified in minutes but sits in the closed Reader lane — worth an
  owner decision rather than a silent merge.
- **#2612 adds two browser test labs and two `package.json` scripts.**
  `package.json` is a guarded file, so it needs the same authority any protected
  file needs; the tests themselves are a real contribution.
- **#2580 touches seven article bodies** plus two Reader contracts. Content
  changes masquerading as a bug fix — an editorial decision, not an engineering
  one.

## What the hosted CI did during this session

The three cluster PRs kept re-running all their jobs after `update-branch`;
runs stayed queued behind another session's pushes (`arena/df1fa29c…`), and the
shared `Deploy Candidate Contract` job ("Build and audit production-like
candidate", 22 steps, two browser installs) needs ~40–60 minutes on its own.
#2594 sat with two jobs queued for over an hour while 2598 went 4 → 35 passing
checks. Nothing in the repository is at fault; the runner capacity is.

## Shared-chrome ownership deadlock (2026-12-28)

`sw.js` is a non-derived file in `scripts/lane-collision-guard.mjs`, so an
earlier open PR that touches it blocks every later cache-bust lane. Two such
lanes are parked: **#2575** (draft since 2026-12-16, 41 pass / 2 skip) and
**#2591** (`CONFLICT` on 53 files). Until one is merged, superseded or rebased,
PR #2613 and anything else that changes shared chrome will show `guard` red.
Full analysis, including why the `.gitattributes` shortcut is forbidden by
`scripts/check-workflows.js:251`, is in `audit/lane-collision-deadlock-2026-12-28.md`.
