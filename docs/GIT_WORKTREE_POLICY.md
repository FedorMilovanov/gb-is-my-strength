# Git Worktree Policy

**Policy version:** 1.4
**Status:** current  
**Effective since:** `da72713c550c83591ff7c4630b0cead65a8930e0` (2026-07-28; initial Worktree/Lifecycle v4 merge)  
**Last policy revision:** 2026-12-06 — autonomous execution, publication and escalation rules
**Scope:** local execution by humans and agents, diagnostics, experiments and product work.

## 1. Principle

Risk mode and execution mode are separate decisions.

- `FAST`, `LANE`, `SYSTEM` describe risk and verification.
- `LOCAL_WORKTREE`, `DETACHED_DIAGNOSTIC`, `REMOTE_PR`, `RECOVERY` describe execution.

A worktree isolates files; it is not durable storage. A remote branch and draft PR preserve useful work and make ownership visible.

## 2. Default productive path

In Arena or another branch-bound environment, use the existing assigned branch and worktree; the branch creation example below applies only to unassigned, authorized local work. For that local work, create one named branch in a dedicated worktree:

```bash
git fetch origin main --prune
git worktree add \
  -b lane/<scope>-YYYY-MM-DD \
  ../gb-wt-<scope> \
  origin/main
```

Before substantive edits, record only the minimum needed to prevent collisions:

```md
Owner:
Lane / scope:
Base and rollback SHA:
Allowed files or surfaces:
Adjacent active PRs and overlap decision:
Expected checks:
```

Work locally without stopping for publication after every edit. When the first coherent and recoverable unit exists:

```bash
git add <bounded-files>
git commit -m "wip(<scope>): first recoverable checkpoint"
git push -u origin HEAD
```

Open one draft PR immediately after that first meaningful push. Do not create an empty remote branch that still equals `main` merely to reserve a name.

Continue working after a checkpoint; do not wait for full CI after every intermediate push. Exact-head checks matter before ready-for-review and merge.

## 2.1 Agent autonomy and routine execution

A task assignment delegates the ordinary engineering decisions required to complete that bounded task. The assigned agent is accountable for carrying the work through implementation, verification, publication and handoff. Do not turn routine execution into a sequence of permission requests.

Within the assigned scope, the agent is expected to do all of the following without asking the owner for approval each time:

- create or use the one canonical branch for the lane; if Arena or another execution platform has already assigned a unique branch, that exact branch is canonical — do not create a replacement branch, switch to another agent's branch, or push to `main`;
- make meaningful commits and push recoverable checkpoints;
- open one draft PR after the first meaningful push, then continue on that same branch and PR;
- run the checks applicable to the changed files, inspect failures and logs, fix defects within scope, and rerun the relevant checks;
- update the PR description only when scope, ownership, blocker, handoff, readiness or other material state changes;
- update its own branch from the current base only when required by repository policy, strict status checks or a real merge conflict, using the repository's writer-lease / compare-and-swap rules where applicable;
- mark its own PR ready for review when the readiness conditions in `BRANCH_LIFECYCLE_V4.md` are met;
- complete the ordinary merge of its own PR when all merge conditions and repository protections are satisfied.

A push is a normal publication step, not a request for permission. A green check is evidence for one exact commit, not a request for permission to continue. The agent must verify that the remote branch actually contains the pushed commit; a local commit alone is not a published checkpoint.

### Arena-assigned branch rule

When Arena supplies a unique branch for the session, the agent must stay on that branch for the assigned lane. The branch name may contain a session identifier and need not match a preferred naming convention. Do not rename it, create a second branch for the same work, push to a branch suggested by another agent, or treat a failed push as permission to try a different destination.

If publication fails, diagnose the exact cause (authentication, branch binding, non-fast-forward update, lease mismatch, network or repository policy). Preserve the local commit, do not bypass the platform boundary, and report the exact error and the smallest required owner/platform action. Never claim the result was published until the remote ref and SHA confirm it.

### CI and review failure handling

When a check fails or remains pending, the agent must inspect the run attached to the exact PR head and classify the result before acting:

- **Code or test failure:** inspect the failing assertion/log, identify the root cause, fix it within scope and rerun the relevant checks.
- **Flaky or transient infrastructure failure:** establish that it is infrastructure rather than a product defect; retry the affected job or workflow a bounded number of times. Do not repeatedly rerun an unchanged deterministic failure.
- **Pending, queued or in-progress:** inspect the exact-head run and continue independent verification or other assigned work where possible. If the run cannot finish within the current session, leave the durable checkpoint and resume from the live CI state on the next continuation. Do not report PASS or ask whether to wait.
- **Stale head/base or strict up-to-date requirement:** update only the agent's own lane using the approved branch mechanics, then verify the new exact head.
- **Shared Files Guard or ownership collision:** do not retry blindly, edit the occupied surface, or create another branch. Continue useful non-overlapping work and provide the owning PR, exact path and required handoff.
- **Permission, approval, merge-queue or platform restriction:** do not bypass it. State the exact GitHub/platform requirement and the single action that must be supplied by an authorized person.

Never make a failing check green by weakening coverage, deleting a meaningful assertion, hiding errors with `|| true`, adding unjustified `continue-on-error`, skipping a required job or changing a threshold without an authorized reason.

### When to involve the owner

Ask the owner only when the next action requires a decision or authority that the assignment and current repository policy do not already provide, including:

- a material change to product scope, architecture, public behavior or a protected owner-sensitive surface;
- an irreversible/destructive action, external publication or consequential operation not already authorized;
- a genuine conflict between current owner instructions or between two lane owners that cannot be resolved by a bounded handoff;
- missing credentials, permissions or a required human approval that only the owner can provide;
- an evidence-based ambiguity whose alternatives materially change correctness, doctrine, editorial meaning, data integrity or user-visible behavior.

Do not ask whether to commit, push the assigned branch, open/update its PR, run or rerun applicable checks, fix an in-scope defect, continue a clearly assigned task, or squash-merge an eligible owned PR. Do not ask broad questions such as "what next?" while assigned work remains. If blocked, report the exact blocker, evidence, work already completed and one recommended owner action.

Progress updates are event-driven. Report meaningful results, changed blockers, handoffs and completion; do not send repeated status narration or ask for confirmation after each routine step.

## 3. Economical checkpoints

Checkpoint pushes are event-driven, not time-driven. Push when at least one condition is true:

- a coherent, reviewable implementation unit is complete;
- a handoff, pause, environment change or session boundary is approaching;
- a destructive or state-changing operation is next;
- the current unpushed delta would be materially expensive to reproduce.

A long-running read-only build or test is not by itself a reason to create a checkpoint. Small related edits should be grouped. Do not push after every file or command, and do not create empty or near-empty commits to signal activity.

Checkpoint commits may use `wip(...)`; the final PR is normally squash-merged. A checkpoint may be incomplete, but it must stay inside the declared scope and must not contain secrets, credentials, unrelated files or accidental generated bulk.

GitHub already records the PR head SHA, commits, diff and checks. Update the PR progress summary only when useful state changes, such as:

- scope or owner changes;
- the lane becomes blocked or unblocked;
- a handoff or pause occurs;
- a material test failure changes the plan;
- the PR becomes ready for review.

Do not manually rewrite the status block after every push merely to copy information GitHub already shows.

If an agent stops unexpectedly, pushed commits and the draft PR remain recoverable. Uncommitted or unpushed changes are not assumed recoverable.

## 4. Detached diagnostics

Use detached HEAD only for reproduction, comparison, old-SHA inspection, CI diagnosis, screenshots, temporary builds and disposable hypotheses:

```bash
git fetch origin main --prune
git worktree add --detach ../gb-diag-<scope> origin/main
```

Detached diagnostics do not need a remote branch. Capture short-lived evidence in an Actions artifact or a local patch:

```bash
git status --porcelain=v1 > status.txt
git diff --binary > experiment.patch
```

When the work produces useful product material or evidence expensive to reproduce, promote it before further substantive work. In Arena, transfer the bounded change into the assigned branch and publish there; the branch creation example below is only for authorized local work without an assigned branch:

```bash
git switch -c lane/<scope>-YYYY-MM-DD
git add <bounded-files>
git commit -m "wip(<scope>): promote useful diagnostic result"
git push -u origin HEAD
```

Then open the canonical draft PR.

## 5. Lane and initiative boundaries

One **independently mergeable lane** has one owner, one canonical branch and one PR.

A broader initiative may have several explicit, non-overlapping lanes when they can be reviewed, tested, rolled back and merged independently. This is safe decomposition, not branch proliferation.

Do not create parallel branches for the same lane. Do not continue another owner’s branch without an explicit handoff or owner decision.

Normal canonical PR namespaces:

```text
lane/**
agent/**
hotfix/**
release/**
```

Diagnostic labels such as `diag/**`, `probe/**`, `snapshot/**`, `witness/**`, `tmp/**`, `materializer/**` and `experiment/**` are not normal remote branches.

Existing in-flight branches remain grandfathered. Do not rename, rebase, close or delete them merely for policy conformity.

## 6. Worktree cleanup

Inspect before removal:

```bash
git worktree list --porcelain
git status --porcelain=v1
git log --oneline origin/main..HEAD
git diff --stat origin/main...HEAD
git worktree prune --dry-run
```

Remove only after uncommitted changes and unique commits are accounted for:

```bash
git worktree remove ../gb-wt-<scope>
git worktree prune
```

Use `git worktree lock --reason "<reason>" <path>` for a worktree stored on a temporarily unavailable drive or share. `--force` is forbidden until unique work is preserved or explicitly rejected with evidence.

## 7. Minimum diagnostic record

```md
Diagnostic ID:
Base SHA:
Command and environment:
Result:
Artifact or evidence:
Product impact: none | candidate
Disposition: removed | promoted to <branch>
```
