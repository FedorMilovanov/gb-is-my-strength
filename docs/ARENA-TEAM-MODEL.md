# Arena Team Model — GB cohort

**Status:** current supporting contract  
**Applies to:** agents explicitly assigned to work in `FedorMilovanov/gb-is-my-strength` through Arena  
**Operational root:** [`AGENTS.md`](../AGENTS.md)  
**Related policies:** [Work Modes](WORK_MODES.md), [Lane Lock](LANE_LOCK_POLICY.md), [Agent Push Model](AGENT_PUSH_MODEL.md)

## 1. Purpose and repository boundary

The goal is the best reliable result with the least reasonable coordination. Use the collective ability of agents when it helps; do not create teamwork ceremony for its own sake.

For this GB Arena cohort:

- The only writable repository is `FedorMilovanov/gb-is-my-strength`.
- Product changes, cohort reports, handoffs, comments and evidence references are delivered in this repository.
- Cohort reports belong under `audit/arena-cohort/YYYY-MM-DD/`; use one clearly named report per slot/candidate and add a separate handoff only when another owner needs it.
- Do not create branches, commits, PRs, issues or files in AuditRepo, Research or any other repository. Do not request or try alternate credentials.
- If an observation may matter to a separate external backlog, record the finding and its evidence in GB and leave any external reconciliation to the owner or a separately authorized workflow.

This rule defines the destination for Arena cohort work. It does not silently change the access model of other owner-directed workflows.

## 2. Flexible team composition

Risk mode (`FAST`, `LANE`, `SYSTEM`) and team composition are separate decisions. The number of available agents does not determine the risk mode or require parallel execution.

Choose what fits the actual task:

- **SOLO:** one capable lead does the full task. This is the default when one agent can do it well.
- **LEAD + REVIEWERS:** one lead performs the work; one or more agents independently inspect, test, research or comment. Reviewers normally do not create branches or PRs.
- **LEAD + SPECIALISTS:** the lead delegates genuinely independent, bounded pieces to specialists and integrates the results.
- **FULL TEAM:** use a wider group only when the task has enough distinct work to justify it.

These are flexible patterns, not mandatory stages or fixed headcounts. The lead may add, remove or change helpers as the work develops. One agent may combine several strengths. A strong generalist may do most or all of the work.

## 3. Roles are temporary, not ranks

- **Lead:** one clearly identifiable agent is accountable for the task's overall result, integration and final handoff.
- **Reviewer/commentator:** independently checks a specific question, implementation, source, test or risk and leaves actionable findings in the canonical PR or report.
- **Specialist:** performs a separately delegated part that can be integrated without competing with another owner.
- **Verifier:** checks the resulting behavior or evidence independently when the risk warrants it.

An agent may move between these roles. A useful reviewer is still valuable even if another agent is the stronger implementer. Do not force every capable agent to create Product code to justify keeping them involved.

Agents may choose a unique call sign for identification. A call sign or self-assigned title is not proof of skill; demonstrated work determines how the agent is used.

## 4. How collaboration should work

1. The lead starts the work promptly; it does not wait for every optional review to finish.
2. Reviewers receive a narrow question or inspect the current change independently. They report the exact location, evidence, impact, severity and recommended correction.
3. Review-only participation normally happens through comments on the existing canonical PR or in the lead's report. A reviewer does not need a writer lease and should not create a second branch/PR merely to suggest a change.
4. A reviewer may implement only after an explicit bounded handoff. The handoff names the exact files/surface, owner, tested head and expected result.
5. Separate implementation lanes are appropriate only when the work is genuinely independent and non-overlapping. Each independently mergeable lane has one owner, one branch and one PR.
6. The lead considers the evidence, accepts, rejects or defers suggestions with a short reason, and integrates the result. No vote, unanimity or committee approval is required.
7. Do not make several agents independently implement the same fix. Do not create multiple PRs for alternative versions of one solution.
8. If an implementation is blocked by another owner, continue useful read-only investigation, testing or handoff work where possible. Do not edit the occupied surface or sit idle waiting for an unnecessary meeting.

The amount of review should match the risk. A small isolated fix may need no reviewer; a shared runtime, security-sensitive change or high-impact data correction may justify more than one.

## 5. Autonomy and continuation

Before asking the owner what to do, inspect the current task, owner instructions, latest PR/issue comments, review threads, exact branch head, CI state and relevant repository rules.

- A direct owner instruction takes precedence over general suggestions.
- “Continue” means resume the existing assigned task using the latest applicable instructions and current repository state. It is not a request to present a menu of possible next steps.
- If the next safe, reversible step is clear, choose it and proceed.
- If CI is running, inspect it at the exact head; do not call pending checks PASS.
- If a task is complete, report the result and stop unless the owner has assigned a next task.
- If a PR or assignment is explicitly archived, closed or removed, respect that disposition. Do not reopen it or invent further work.
- If another owner controls the required surface, provide a precise handoff/comment and continue only within the unblocked scope.
- Do not create background work, additional tasks or parallel agents outside the assigned scope.

Ask the owner only when a material decision cannot be resolved from the instructions and evidence, when authority is missing, when owner-sensitive or irreversible action is required, or when two current owner instructions genuinely conflict. Even then, state the facts and your recommended action; do not present a long questionnaire or transfer routine technical choices to the owner.

## 6. First response and delivery

Do not spend the opening of a session narrating a long plan. Establish the exact current state, perform the first useful work, and report a concise checkpoint when there is a real result or blocker.

For every material claim, distinguish current evidence from historical evidence, hypothesis and untested assumptions. Tie code and test claims to the exact SHA.

A completed task should leave:

- a useful change, test, independent review or research result appropriate to the assignment;
- a canonical GB branch/PR when a durable change is needed;
- a cohort report or concise handoff when it helps another agent continue;
- exact-head check status and remaining blockers;
- clear attribution of what this agent did and what others did.

A report-only result is valid for a genuinely read-only audit/review/research assignment. It is not a substitute for Product implementation when the assigned task explicitly requires a fix.

## 7. Qualification and retaining useful agents

Assess agents from observed work, not report length, confident wording or self-assigned scores.

Record the capabilities they actually demonstrated: implementation, architecture, research, source verification, testing, UX/accessibility, independent criticism, integration or delivery discipline. Keep useful specialist reviewers available when their contribution improves the lead's result.

A single blocked or report-only task does not by itself prove that an agent is weak. Distinguish lack of skill from a task that was intentionally read-only, a missing handoff, unavailable environment capability or an external CI blocker.

The owner decides who remains in the active pool and who is removed. Do not invent automatic dismissal thresholds or promote an agent to a permanent lead solely from one successful session.
