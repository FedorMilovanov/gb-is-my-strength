# Branch Lifecycle v4

**Policy version:** 4.4
**Status:** current  
**Effective since:** `da72713c550c83591ff7c4630b0cead65a8930e0` (2026-07-28; initial Worktree/Lifecycle v4 merge)  
**Last policy revision:** 2026-12-06 — autonomous PR completion and merge authority
**Goal:** preserve useful work without turning remote refs into an unreviewed archive.

## 1. Safety invariant

No branch is closed, rewritten or deleted because of its name, age, closed PR state, inactivity or the word `superseded` alone.

Deletion requires an explicit disposition based on actual content, PR history and current `main`.

## 2. Active work remains protected

Treat a branch as protected when any condition is true:

- it has an open PR;
- it belongs to a current owner instruction or active task;
- it was recently updated and ownership has not been resolved;
- its unique delta is still unknown.

Do not rename, rebase, force-push, close or delete active branches merely to satisfy newer naming or workflow guidance.

## 3. Canonical lane rule

One independently mergeable lane has one owner, one canonical remote branch and one PR.

A larger initiative may use multiple explicit non-overlapping lanes when each lane has its own bounded scope, checks and rollback. Do not create duplicate refs for the same lane.

| Category | Remote | Condition |
|---|---:|---|
| Product PR lane | yes | bounded independently mergeable scope |
| Hotfix | yes | owner-approved emergency transaction |
| Release | rarely | actual release process requires it |
| Forensic archive ref | exception | owner-approved after content classification |
| Diagnostic/probe/snapshot | no | detached worktree or Actions artifact |
| Temporary CI trigger | no | use `workflow_dispatch` or an exact PR/SHA |

Publication and checkpoint mechanics live in [GIT_WORKTREE_POLICY.md](GIT_WORKTREE_POLICY.md). A remote product branch should normally gain a draft PR with its first meaningful pushed commit; an empty branch is not created merely to reserve a name.

## 4. Healthy remote state

There is no arbitrary repository-wide cap on active product branches. Healthy state is defined by accountability:

```text
every active product branch has an owner, bounded lane and visible PR or declared short exception
0 remote diagnostic branches created for disposable work
0 unknown branches left without protected investigation
0 abandoned branches silently accumulating without owner or disposition
```

Concurrency is limited by real ownership and file overlap, not a fixed number.

## 5. When review is needed

Review a branch when:

- it has no visible owner or PR;
- its PR was closed without merge;
- a successor or recovery is proposed;
- cleanup is requested;
- its content or relationship to `main` is unknown.

These are investigation triggers, never deletion authority. A scheduled report is not required: run the read-only inventory manually when a real review or cleanup decision exists. Its pull-request trigger only self-tests changes to the report itself.

## 6. Disposition classes

Final disposition uses one of:

```text
ACTIVE_OR_IN_FLIGHT
FULLY_REPRESENTED_BY_ANCESTRY
SQUASH_OR_PATCH_EQUIVALENT
DIAGNOSTIC_DISPOSABLE
SUPERSEDED_VERIFIED
UNIQUE_EVIDENCE
SELECTIVE_RECOVERY
UNKNOWN_PROTECTED
```

| Classification | Action |
|---|---|
| `ACTIVE_OR_IN_FLIGHT` | do not touch |
| `FULLY_REPRESENTED_BY_ANCESTRY` | record replacement SHA, then owner-approved delete |
| `SQUASH_OR_PATCH_EQUIVALENT` | prove patch/file equivalence, then owner-approved delete |
| `DIAGNOSTIC_DISPOSABLE` | verify evidence and cleanup, then owner-approved delete |
| `SUPERSEDED_VERIFIED` | record exact replacement before delete |
| `UNIQUE_EVIDENCE` | preserve in AuditRepo, bundle/patch or approved archive ref |
| `SELECTIVE_RECOVERY` | rebuild justified delta from fresh `main` |
| `UNKNOWN_PROTECTED` | keep and investigate |

The hygiene report emits **preliminary review queues**, not final disposition. Fresh unresolved branches are protected for owner review before ancestry-based cleanup labels are considered. Every report row remains deletion-blocked.

## 7. Successor rule

Machine writer-lease retirement is narrower than branch disposition: retiring a Writer Lease only ends mutation authority. It never proves a branch safe to close, rewrite or delete; the classifications below remain authoritative.

A successor may replace an older lane only when the record identifies:

```md
Predecessor PR and head SHA:
Successor PR and head SHA:
Unique predecessor material:
Transferred:
Rejected with reason:
Preserved as evidence:
Final predecessor disposition:
```

Do not close an actively used predecessor until the successor is real and the owner accepts the replacement boundary. When the lane has an active Writer Lease v1, the same explicit handoff rotates the opaque owner token, increments generation by exactly one and binds the successor acquisition SHA to the exact handoff head; there is no timestamp-based takeover.

### 2026-12-11 — Bible history and archaeology first-release branch replacement

Predecessor PR and handoff head SHA: #2541 / `4aa32f935b8763ba9aa3b8bcdd7881e7c5a00a36` (`system/bible-history-archaeology-first-release-20261211`); final observed predecessor head before closure: `417f7cc952f06e3a62bfbf1c180f8a78ce019196`.

Successor PR and handoff head SHA: #2542 / `4aa32f935b8763ba9aa3b8bcdd7881e7c5a00a36` (`lane/bible-history-archaeology-first-release-20261211`; exact initial handoff head). Successor content now also includes the later citation correction transferred in commit `402d82e5ab453038bbf1e922eed61400226e2de9`.

Unique predecessor material: the complete first-release implementation across the 14 original paths — the canonical article, department landing page, local BM 114789 original and attribution, route-local presentation, route profiles, page ownership and route-search policy — plus the later Mitchell 1991 citation correction in the article.

Transferred: all 14 original paths and their content at the exact handoff head, without content loss or generated-output edits. The additional four-line MDX citation correction from predecessor commit `417f7cc952f06e3a62bfbf1c180f8a78ce019196` was also transferred into successor commit `402d82e5ab453038bbf1e922eed61400226e2de9`. The successor adds this required lifecycle record.

Rejected with reason: no article, evidence, image, route or implementation delta was rejected. The predecessor's `system/` branch namespace was rejected by Shared Files Guard because it is not a canonical product-lane prefix; the route/feature lane is now on the canonical `lane/` namespace.

Preserved as evidence: predecessor PR #2541 is closed and its branch remains intact at final observed head `417f7cc952f06e3a62bfbf1c180f8a78ce019196`. Its PR body retains the retired lease record at the recorded handoff boundary `4aa32f935b8763ba9aa3b8bcdd7881e7c5a00a36`; the later citation-only commit was reconciled into the successor. No branch ref was deleted or rewritten.

Final predecessor disposition: `SUPERSEDED_VERIFIED`.

### 2026-12-21 — Gill W57 desktop/mobile follow-up stacked on Reader predecessor

Predecessor PR and observed head SHA: #2525 / `7fd57bba81f1bdf2329fd9a54ba673fdead7a05b` (`lane/system-reader-selection-safety-20261210`). The predecessor remains OPEN, Draft/HOLD.

Successor PR and handoff head SHA: #2583 / `ca45f0d3caf0a240e7d3aefb3b67641762d2aa18` (`arena/f4bdf44c-gb-is-my-strength`), stacked on the exact predecessor branch. PR #2583 is OPEN and Draft; it does not replace or close #2525.

Unique predecessor material: the observed 38-path Reader/W57 implementation delta (route-gated static desktop delivery and rollback, source-backed ARGON composition and annotation behavior, shared native/mobile Reader chrome and quiz ownership, supporting accessibility/runtime changes, cache/version alignment, contracts and browser evidence scripts). At the transfer boundary this was 1,298 insertions and 291 deletions against `c0200e456a509fc445cf3243c86ef641698e2123`.

Transferred: preserved the real W57 desktop implementation on eligible Reader routes and native Gill mobile at the 1121px boundary; this follow-up aligns Gill Search/Save/Analytics quiz behavior, accessible question count, library book glyph, and owned regression contracts. Current production-like build confirmed W57 at 1188/1440 and native mobile at 390, with no horizontal overflow or first-party page errors. Generated `dist` and the unrelated MAX SOLO handoff file were not committed.

Rejected with reason: no accepted visual target was rejected; the user's 19071 W57 desktop and 19062 mobile previews are the visual/source references. No blanket route enrollment is accepted; protected/excluded routes remain governed by the canonical route contract.

Preserved as evidence: PR #2525 and its predecessor branch remain intact. PR #2583 is stacked on #2525 and remains Draft/HOLD. Chromium W57 and Gill checks passed locally; WebKit executable and owner visual sign-off remain outstanding. Do not merge either PR or close #2525 until the required exact-head browser matrix and owner acceptance are recorded.

Final predecessor disposition: `ACTIVE_OR_IN_FLIGHT`; PR #2583 is a successor follow-up but does not yet replace the predecessor.

## 8. Decomposition signals

Split a change when it contains independently mergeable or reversible units, unrelated purposes, different owners, or mixed product and governance/workflow changes.

File count and line count are review signals, not automatic gates. A large mechanical diff may be one coherent unit; a five-file change may contain two unrelated transactions.

When a safe split is not practical, document review order, rollback units, tests and why the transaction remains together.

## 9. Autonomous PR completion and merge authority

A lane owner is responsible for completing the lane, not merely producing a branch or asking the repository owner to perform routine integration. Once the readiness conditions below are satisfied, the owner of the PR is expected and authorized to complete the ordinary merge of that PR, subject to GitHub permissions and the repository's active protections. No additional owner confirmation is required for a routine, in-scope merge.

This authority applies only to the owner's canonical PR. It does not authorize merging another agent's PR, taking over another lane, bypassing branch protection, changing protected owner decisions or merging work outside the assigned scope.

### 9.1 Readiness gate

Before marking a PR ready, verify implementation readiness and applicable pre-review evidence. Before direct merge, verify all merge requirements below. For a required merge queue, satisfy its admission requirements first; checks that only run on the queued merge candidate must pass before integration, not before queue entry.

- the actual diff still matches the declared bounded scope and source of truth;
- the exact current PR head SHA is known; before merge, all checks required for the changed surface cover that exact head (or the exact test-merge / merge-queue candidate when repository protection requires it);
- before merge, every applicable required check has a valid passing result; `success` is passing, while `neutral` or `skipped` is acceptable only when the check's contract explicitly establishes that the gate was not applicable and no required validation was bypassed;
- `failure`, `timed_out`, `cancelled`, `action_required`, `startup_failure`, pending, queued or in-progress required checks are not treated as a green result;
- **Before merge:** required review approvals and required conversation resolution are satisfied; substantive review comments are answered or resolved. Do not require approvals that can only be obtained after the draft becomes ready as a prerequisite for marking it ready;
- Shared Files Guard and semantic lane ownership show no unresolved collision; the PR has no unresolved merge conflict;
- any temporary writer, workflow, trigger, patcher or other automation introduced by the lane is removed;
- the base branch is current when strict status checks, a merge queue or an actual conflict requires it.

Use proportionate checks from `WORK_MODES.md`. Do not run every repository check for every change, and do not infer a production deployment from source CI. A green check from an earlier head does not validate a later commit.

### 9.2 Complete the owned PR without routine approval requests

When implementation readiness is satisfied:

1. The lane owner marks its own draft PR ready for review, without waiting for approvals or checks that can only start after that transition.
2. It obtains any required independent review and completes checks triggered by readiness. It verifies the applicable merge or queue-admission gate and checks GitHub's current mergeability and active repository rules.
3. It uses the repository-required merge queue when one is required; otherwise it performs the permitted merge, normally **squash merge** for one logical lane.
4. The merge request is bound to the exact reviewed head SHA where the API or tool supports an expected-head guard. If the head moves, stop and re-evaluate the new head instead of merging the stale snapshot.
5. It verifies that GitHub reports the PR as merged and records the resulting merge SHA.

Do not wait for unrelated agents or unrelated PRs to finish. An independently ready lane may merge when its own dependencies and ownership boundaries are clear. Wait only for a real dependency, overlapping exclusive file, shared source-of-truth change or repository protection that makes the work unsafe to integrate.

The owner does not need to approve routine commits, pushes, checkpoint publication, applicable test runs, in-scope fixes, draft-to-ready transition or a normal merge that satisfies this policy. These are delegated execution responsibilities, not separate owner decisions.

### 9.3 Protection and blocked-merge handling

GitHub branch protection, rulesets and repository permissions remain authoritative. They may require status checks, approving reviews, resolved conversations, an up-to-date base, a merge queue, a deployment or a specific merge method.

- If an approval is required, obtain the required review; do not self-approve, impersonate a reviewer or ask the owner a vague "may I merge?" question. Report the exact approval requirement and request only that review.
- If a merge queue is required, enqueue the PR when permitted and wait for the queue's combined checks. Do not bypass the queue with a direct merge.
- If the agent lacks merge permission, do not bypass protections, push to `main`, change rulesets or seek alternate credentials. Report the exact GitHub denial and the single authorized action needed.
- If strict up-to-date checks fail, update only the lane's own branch using the approved worktree and writer-lease / compare-and-swap mechanics, then rerun the affected checks on the new exact head.
- If Shared Files Guard reports a genuine earlier owner or exact-file collision, do not force the merge, create a duplicate branch, or edit the occupied files. Continue only non-overlapping work and provide a precise handoff.
- If a merge attempt returns a conflict or stale-head error, inspect the live PR and head before any retry. Do not repeat the same failed operation blindly.
- If the change requires an owner-sensitive decision under `OWNER-INVARIANTS.md`, or expands beyond the assigned scope, stop at that decision boundary and provide the evidence and recommended choice.

A blocked merge is not a reason to ask a generic question or abandon the task. State the exact blocker, the relevant PR/head/check/rule, what has already been done, and the smallest next action. Continue all safe, independent work.

### 9.4 Post-merge verification and reporting

After merging:

- confirm the PR is actually merged, not merely closed;
- record the merge commit SHA and verify that the intended change is present on the current base branch;
- run post-merge checks only when the change or repository contract requires them;
- claim production/live success only with separate live evidence;
- leave branch deletion and cleanup to the disposition and owner-approval rules in §§6 and 10; do not enable automatic deletion of merged branches until the existing branch inventory is reconciled and active-agent exceptions are explicit; for old squash-merged branches, prove patch/file equivalence or use PR records when ancestry alone is insufficient.

The completion report should be concise and factual: PR link, final reviewed head SHA, applicable check result, merge SHA, and any remaining production or follow-up work. Do not repeat the full execution diary or ask what to do next when the assigned scope is complete.

## 10. Cleanup

When cleanup is owner-approved:

1. export an inventory;
2. exclude active and unknown work;
3. classify actual content;
4. recover justified unique deltas from fresh `main`;
5. delete only a small verified batch;
6. rerun inventory after the batch;
7. stop on any unexpected ref or mismatch.

The read-only hygiene workflow never deletes, closes, rebases, labels or comments on branches or PRs.
