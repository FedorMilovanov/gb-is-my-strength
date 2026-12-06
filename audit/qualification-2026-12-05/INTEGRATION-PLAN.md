# Integration plan — how one executor takes command of GB

Written against measured state, not PR prose. Main = `3f8f9d9d` = **green**
(36 success / 0 failure / 109 skipped on push). Nothing in the open queue is blocked by main.

## 0. The four facts that decide the plan

1. **Only one of the 24 open PRs is genuinely blocked.** Three file overlaps exist; two are
   regenerate/resolve-trivial (`sw.js` between #2464/#2451, `AvraamMap.astro` between
   #2454/#2445). Only **#2450 ↔ #2447** is semantically opposed.
2. **Two reds are self-inflicted and cheap.** #2454 has an unreconciled engine-version bump
   that fails three gates (E-2). #2456 is red *by design* until #2450's data lands — it is
   correct, not broken.
3. **One gate is not evidence right now.** `Reader Controls Accessibility` fails on lanes
   that cannot affect it, flips at identical step histories, and goes green on main
   containing the same commit (E-4). Until that is fixed, neither red nor green on that
   workflow may be used as a merge argument.
4. **Three separate lanes are fixing the same Abraham chronology** (#2445, #2458, and
   indirectly #2454's route data) and **the new text is wrong in a new way** (E-7). This is
   the highest-risk direction because it is factual, user-visible, and unguarded.

## 1. Control handoff without bypassing protections

The repository already has the correct primitive: `LANE_LOCK_POLICY` §2/§5 (handoff record,
same branch, no second branch) plus Writer Lease v1 for machine writers. **Do not** create a
"super owner" role, a blanket merge permission, or a temporary workflow that merges.

Concretely:

1. **Declare one lane owner per surface, not one owner for the repo.** The failure mode of
   the current cohort is 24 parallel lanes and 11 report-only PRs, not a lack of authority.
2. For each lane being assumed, post the existing §5 handoff block on the PR
   (`Current owner / New owner / Exact head SHA / Completed / Known failures / Next action`).
   That is already the sanctioned mechanism; nothing new is needed.
3. **Reports land, lanes close.** The eleven report-only PRs (#2459–#2467 cluster) should be
   merged as evidence *after* the code they describe, not before, so the record points at
   what actually shipped.
4. Keep independent auditors as **comment-only reviewers** on the surfaces they audited.
   They already found real defects (#2456, #2445/#2458 chronology). Their value is
   adversarial review, not merge rights.
5. **No force-push, no branch deletion, no rebase of someone else's lane.** Where two lanes
   collide semantically (#2450/#2447) the resolution belongs on the *later* lane, as a
   normal forward commit — which is what FIX-2 demonstrates.

## 2. Integration order

Order is driven by (a) whether the lane touches data that other lanes assert against,
(b) whether its gate is trustworthy yet.

### Wave 0 — restore trustworthy signal (do first; everything else depends on it)
| # | action | why |
|---|---|---|
| 0.1 | Fix `reader-library-v3-progress-test.cjs` flake: replace the 60×35 ms lock poll with an event-driven wait on a generous bounded deadline; keep the failure witness. | E-4. Without this, "green" and "red" both mean nothing for ~15 lanes. |
| 0.2 | Land the engine-version reconciliation (FIX-1) **inside #2454**, not as a separate PR. | It is #2454's own inconsistency; a separate PR would create a second owner of the same version contract. Owner must confirm the "sync, not loosen" reading first. |

### Wave 1 — disjoint, low-risk, provably done
Merge in PR order; none touch shared runtime.
`#2446` (docs-only, already un-drafted) → `#2453` (4 files, reading-time) →
`#2443` (portability, 5 files) → `#2444` (one script) → `#2452` (etymology dedup; 11 dups
independently confirmed).

### Wave 2 — Atlas, in dependency order
`#2445` (avraam route text) → then `#2458` (archaeology registry) → then `#2448`
(coordinate authority) → then `#2454` (non-point runtime, with FIX-1 applied).
Resolve the `AvraamMap.astro` overlap by forward edit on #2454.
**Gate:** do not merge #2445 or #2458 until E-7's arithmetic defect is corrected and a
derivation test exists — otherwise three lanes will publish mutually inconsistent dates
with a green CI.

### Wave 3 — Genealogy, one lane at a time
`#2450` (G01 data) **first** — it is the data authority. Then `#2447` rebased forward onto
it with the derived-expectation contract (FIX-2). Then `#2456` (A05 guard) — it goes green
*naturally* once G01's data lands, and its "do not merge before #2450" is correct.
Finally `#2451`, `#2464` (resolve the `sw.js`/`asset-version.js` overlap by running
`npm run cache-bust` on whichever lands second).

### Wave 4 — reports
`#2459`, `#2460`, `#2461`, `#2462`, `#2463`, `#2466`, `#2467` — evidence for work that is by
then merged. `#2467` needs an explicit owner decision because it edits `AGENTS.md`,
`OWNER-INVARIANTS.md` and `LANE_LOCK_POLICY.md`, which are protected and owner-exclusive.

### Wave 5 — deferred
`#2409` (48 ahead / 59 behind, research PDF QA) and the three dependabot PRs (283 behind).
`package.json` is protected and the repo does **not** update dependencies without an
explicit request — that is an owner decision, not an engineer decision.

## 3. What must be fixed before the queue can honestly close

| id | defect | where | proof |
|---|---|---|---|
| GB-1 | Engine version drift fails 3 gates | #2454 | E-2, FIX-1 |
| GB-2 | #2447 count `171` is wrong after #2450 (real value 170); lanes merge-conflict semantically | #2447/#2450 | E-3, FIX-2 |
| GB-3 | Cross-tab progress gate is flaky; decides 15 lanes | `reader-library-v3-progress-test.cjs` | E-4 |
| GB-4 | Chronology derivation unguarded; #2458 propositions don't reproduce 2166 | #2458, #2445 | E-7 |
| GB-5 | `AvraamMap.astro` / `sw.js` overlaps are regenerate-only but block by exact-file rule | guard design | E-5 |

## 4. What I recommend **not** doing

- Do **not** give one agent blanket merge rights. Give one agent, per surface, the
  responsibility for its own forward commits — the protections are what kept 24 lanes from
  corrupting main, and main is simultaneously *green and factually wrong* in one place.
  Removing the guard removes the only thing that has been working.
- Do **not** merge the report-only PRs first to "clear the queue". Evidence that precedes
  the fix becomes a second, stale source of truth — exactly the failure `OWNER-INVARIANTS`
  §15–19 was written to prevent.
- Do **not** treat #2456's red as a defect. It is the guard working.
