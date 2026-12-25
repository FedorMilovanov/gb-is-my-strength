# Merge simulation · candidate × current main

Date: 2026-12-25. Local only — nothing was pushed, no lease was touched, no merge was performed.

The lane is **73 commits behind** current main (`0c89d3e27`, «fix(dependabot): remove missing Actions
labels»), so a real merge would have to survive that drift. This file records the dry run.

## 1. Merge

```
git worktree add --detach /tmp/wt-merge origin/main     # 0c89d3e27
git merge --no-commit --no-ff 7f42656f4                 # candidate
```

- Result: **exit 0, zero conflicts**, 66 files changed.
- Compared with the earlier attempt against the stale local `origin/main` (`1a9b1ecc4`, the candidate's
  own base), which was trivially clean — the number above is against the *real* current main.

## 2. Gates on the merged tree

| Gate | Command | Result |
|---|---|---|
| dependencies | `npm ci` | exit 0, 378 packages |
| production-like build | `npm run strangler:build:production-like` | **exit 0** — «dist asset, CSP, Atlas, relation, editorial metadata, reader semantic projection and sitemap image drift → 0»; pastor-series guards G-1…G-8 all passed; Astro 7 Satteri contract PASS |
| a11y «Syntax and source boundary» | verbatim block, workflow lines 215–256, `bash -e` | **exit 0** |
| asset revisions | `node scripts/cache-bust.js` | exit 0, «Asset revisions are synchronized; repository was not modified» |
| W57 manifests | inside the step above (`verify.mjs`) | 12 assets PASS — main's 73 commits did **not** re-stale the candidate's manifest |

Logs: `acceptance/merge/merged-build.log`, `merged-step6.log`, `merged-cachebust.log`, `merge-into-main.out`.

## 3. Visual result of the merge (WebKit 27.2)

Painted controls on the merged `dist`, route `/articles/dzhon-gill-chast-2-uchenyi/`:

| vw | painted | sizes | Save in header |
|---|---|---|---|
| 320 | 7 | 44×44 ×7 | no |
| 340 / 350 / 360 / 363 | 7 | 44·44·64/74/84/87·44·… | no |
| 364 | 8 | 44·44·**56**·44·44·44·44·44 | yes |
| 369 / 374 / 375 | 8 | 44·44·61/66/67·… | yes |
| 390 | 8 | 44·44·**82**·… | yes |

Identical to the candidate rows in `CROSS-WAVE-45.md`.

Screenshot at 390×844 DPR 2, light theme, scroll top: `acceptance/merge/merged-390-webkit.png`.
Diff against the candidate's `acceptance/gill-mobile-webkit.png`
(780×1688): **0 changed pixels of 1 316 640, bounding box `None`** — byte-identical raster. Main's 73
commits change nothing visible on this route, and the merge does not perturb the approved composition.

## 4. What this does and does not prove

Proves: the candidate merges into current main without conflicts, and the merged tree builds, keeps the
W57/asset-revision/a11y source contracts green, and paints the owner-approved mobile composition
identically to the candidate.

Does not prove: any hosted CI outcome (the merged tree has no hosted run), and it is **not** a merge:
PR #2525 is still `draft`, `mergeable_state` `blocked`/`behind`, the Writer Lease remains at gen 6 with
another holder, and no lease edit, push to the PR branch, publication, or merge was attempted.

## 5. The two change sets are disjoint

`git diff --name-only 1a9b1ecc4..7f42656f4` and `git diff --name-only 1a9b1ecc4..origin/main` have an
**empty intersection**, and none of main's 73 commits mentions reader, analytics or mobile in its subject.
So the candidate neither duplicates nor disturbs anything main did in the meantime: it is an additive
change on a surface main has not touched since the merge-base. That is why the merge is clean, and it
also means the candidate's three commits are still needed after the merge — nothing in main replaces them.
