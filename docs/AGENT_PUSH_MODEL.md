# Agent Push Model

**Repository:** `FedorMilovanov/gb-is-my-strength`  
**Updated:** 2026-07-28  
**Policy version:** 4.3  
**Current rule:** one canonical branch and PR per independently mergeable lane; direct `main` push only in an explicit owner-approved emergency.

## 1. Authentication truth

- GitHub repository secrets exist only inside GitHub Actions.
- An external runtime does not inherit `GITHUB_TOKEN`, PAT or repository secrets unless it supplies an authenticated connector or secure environment.
- Never request, paste or store a PAT in chat, files, issues, PR descriptions, commits, gists or sample environment files.
- An authenticated connector may publish directly when it preserves the same branch, PR, ownership and exact-head rules.

## 1.1 Arena cohort repository boundary

For agents assigned through Arena to work in this GB repository:

- `FedorMilovanov/gb-is-my-strength` is the only writable repository.
- The agent's branch, PR, comments, cohort report and durable evidence references stay in GB.
- Cohort reports and handoffs use `audit/arena-cohort/YYYY-MM-DD/`.
- Do not create or push to AuditRepo, Research or another repository; do not ask for credentials or try another account to bypass this boundary.
- If an external backlog may need reconciliation, record the exact finding in GB and leave the external write to the owner or a separately authorized workflow.

## 2. Normal publication path

Execution mechanics and checkpoint criteria live in [GIT_WORKTREE_POLICY.md](GIT_WORKTREE_POLICY.md).

```text
named local branch in dedicated worktree
→ first meaningful recoverable commit
→ push canonical branch
→ open draft PR
→ continue with economical checkpoints
→ exact-head checks
→ squash merge
```

Do not push an empty branch that still equals `main` merely to reserve a name. Do not create multiple remote refs for the same lane.

## 3. Remote branch policy

Normal PR namespaces:

```text
lane/**
agent/**
hotfix/**
release/**
```

`agent/**` is allowed for connector/runtime publication but does not authorize duplicate branches for one lane.

Diagnostic names such as `diag/**`, `probe/**`, `snapshot/**`, `witness/**`, `tmp/**`, `materializer/**` and `experiment/**` are local execution labels, not normal remote branches.

Existing in-flight branches are grandfathered and must not be renamed, force-pushed, closed or deleted for policy compliance.

Protected destinations:

```text
main
gh-pages
release
production
```

## 4. Parallel-agent safety

- one independently mergeable lane has one owner, branch and PR;
- a broader initiative may have several explicit non-overlapping lanes;
- never force-push or move another owner’s branch;
- never close or delete active-agent branches;
- never continue another owner’s lane without explicit handoff or owner decision;
- inspect file overlap before publication;
- use a fresh branch from current `main` for selective recovery.

GitHub already exposes commits, changed files, checks and exact head SHA. Update PR status only when scope, ownership, blocker, handoff or readiness changes.

## 5. Write-capable workflows

Run `npm run control-plane:audit` when the diff changes workflows, permissions, writers or release/control-plane scripts. Do not run it for unrelated prose-only changes.

Any new `contents: write` workflow requires an explicit continuing owner and bounded write path. The branch-hygiene workflow is read-only and must remain unable to close PRs, update refs or delete branches.

## 6. Evidence

Choose checks through [WORK_MODES.md](WORK_MODES.md). A checkpoint preserves work; it is not automatically a green claim.

Trust only:

- the remote branch and PR at an exact head SHA;
- checks associated with that exact head;
- built `dist` when build output is the claim;
- exact Pages/live evidence when production is the claim.

A green check on an earlier commit does not validate a moved head. A merged source commit does not prove production serves the same bytes.

## 7. Emergency direct-main path

Requires all of:

- explicit owner instruction naming the emergency;
- exact pre-push rollback SHA;
- minimal bounded diff;
- immediate exact post-push CI inspection;
- rollback readiness;
- AuditRepo reconciliation only when the owner explicitly assigned that workflow to AuditRepo and the writer is authorized there. For Arena cohort work, update the canonical GB PR/report instead.

This is not a FAST shortcut.

## 8. Cleanup

Follow [BRANCH_LIFECYCLE_V4.md](BRANCH_LIFECYCLE_V4.md). A closed PR or branch age never authorizes deletion by itself.
