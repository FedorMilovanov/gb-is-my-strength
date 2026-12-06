# GB — Qualification I · independent engineering acceptance

**Call sign: `CURRENT`** — chosen because every claim below is anchored to one exact
current SHA, and because the single largest finding is that *current* and *green* are not
the same thing here.

- Branch: `arena/3149e1ed-gb-is-my-strength`, base `3f8f9d9d091c2ecb4b19b3f9bef77004a14c74bb`
- Mode: read-only audit. **No product commit, no PR, no merge, no branch mutation, no push.**
- Everything below is either **measured** (with the command given), **read from an exact SHA**,
  or explicitly marked as **not verified**.

---

## 0. Verdict in one paragraph

Main is green and contains a shipped data contradiction. The queue is not blocked by a
backlog of work — it is blocked by **four specific, cheap, independently proven defects**,
only one of which is a genuine file collision. Two lanes are red because of their own
un-reconciled version bump and self-contradicting hardcoded counts; one gate that decides
fifteen lanes is a timing flake and not evidence; and three lanes are publishing three
different Abraham chronologies, one of which is arithmetically indefensible, with **no test
anywhere in the repository that can catch it**. I repaired and locally proved two of these
(FIX-1, FIX-2) and located the exact cause of a third. The honest conclusion is that GB does
not need a stronger executor so much as it needs to stop treating a green tick as
verification — which is precisely what `OWNER-INVARIANTS` §11 already says, and which the
cohort process is currently not honouring.

---

## 1. What I actually did

| step | method |
|---|---|
| Read governing rules | `AGENTS.md`, `WORK_MODES.md`, `LANE_LOCK_POLICY.md`, `OWNER-INVARIANTS.md` in full; used `AGENTS-REFERENCE.md` as router |
| Mapped the queue | 24 open PRs: exact head SHA, merge-base, ahead/behind, per-PR failing **step**, collision matrix by real changed-file sets |
| Fixed the check state | Confirmed **every** reported check result belongs to the PR's current head — no result was transferred between SHAs |
| Established the baseline | main `3f8f9d9d`: 36 success / 0 failure on push |
| Ran the real gates | re-executed the same dependency-free scripts CI runs, on main and on lane heads |
| Reproduced | built a local merge of the true conflicting lanes and ran the real contracts on it |
| Attempted an attack | tried to break the Reader lock path; **failed**; recorded the failure (E-8) |

Environment is stated, not assumed: Node `v22.22.3` vs the repo floor `>=22.23.4`, and
**Chromium cannot be downloaded here** (`ECONNRESET`). Therefore **no browser-level result is
claimed as reproduced.** Every browser-only conclusion is labelled as such.

---

## 2. Integration crisis — measured state of all 24 open PRs

Collision graph by real changed files at each PR's own merge base. **Only three edges exist.**

| later PR | blocked by | file | verdict |
|---|---|---|---|
| #2464 | #2451 | `sw.js` | false conflict — different `?v=` lines, `npm run cache-bust` reconciles |
| #2454 | #2445 | `AvraamMap.astro` | false conflict — different hunks, forward-edit resolves |
| #2450 | #2447 | contract `.mjs` + plan `.md` | **true semantic conflict** |

### Disposition

**Ready, disjoint, provable:** #2446 (docs-only, already un-drafted), #2453 (4 files),
#2443, #2444, #2452 (its "11 duplicate TIPNR keys" independently confirmed), #2448.

**Red for a self-inflicted reason:** #2454 — engine bumped to `0.61.0`, four assertions left
at `0.60.0`; fails `map-capabilities-contract`, `map-archaeology-projection-contract` and the
inline workflow heredoc, while `map-keyboard-contract-test` passes. Passing on main, failing
on the lane, same scripts. **This is the real cause of its `source-contract` red, not the
engine change.**

**Red by design (correct):** #2456 — its guard rejects current main's data on purpose; it goes
green when #2450's correction lands. Its own "do not merge before #2450" is right.
Note a small internal inconsistency: it says 10 spouse relations in the prose and 9 in the
assertion table; the measured value before G01 is 9.

**Green at the exact head but semantically wrong:** #2447 — its `materialized parent links === 171`
holds only against its own base. On #2450's corrected data the real value is **170**, and its
twelve maternal links do not appear at all because the two lanes invert the admission policy.
No current check can see this, because the lanes never run together.

**Blocked by a gate that is not evidence:** #2419 was **green** at `336cb879` (before it merged
main) and **red** at `f5b36ef5` (after merging main) — and the only delta is "merge current main
into lane", whose content touches **zero** reader-runtime files. #2453 flipped red with **no
`src/` diff at all**. Meanwhile main, containing that same commit, is green on that step.

**Absorbed / stale:** none. Nothing in the queue is already in main.
**Unique unfinished work by branch:** #2409 (48 ahead / 59 behind, research PDF QA) and the
three dependabot PRs (283 behind, protected `package.json`) — deferred to an owner decision.
**Ownership flags:** #2466, #2461, #2460 are merged-but-recorded as evidence; #2467 edits
`AGENTS.md` + `OWNER-INVARIANTS.md` + `LANE_LOCK_POLICY.md` and therefore needs an explicit
owner decision, not an engineering one. #2446 is un-drafted (as are #2444, #2443, #2409 and the three dependabot PRs). All eleven report-only PRs are file-disjoint from every product lane.

> Correction I owe the record: my first pass used two-way `git diff origin/main origin/<branch>`
> and reported #2459 as carrying 17 product files. That was **my** error — a two-way diff folds
> in main's later commits. The correct three-dot diff shows one report plus one script, exactly
> as #2459 declares. Corrected before it influenced anything.

---

## 3. The three hardest directions

### Reader / Print / Search / FAQ — the tests are the problem, not the runtime

I attacked the reader storage authority directly and it held (E-8). What did not hold is the
harness. `reader-library-v3-progress-test.cjs` — unchanged between `132dcbbe` and `642b615f` —
observes lock state by polling `60 × 35 ms = 2100 ms` and navigates with `timeout:5000`, then
requires an exact pending-count of 2, while a witness trace is capped at 160 entries. On a
slower runner the budget is exhausted and it reports `expected Web Lock state not observed`.
That is a cold-start/contention artefact, not an assertion failure. Because this step gates
`Reader Controls Accessibility` for roughly fifteen lanes, **the queue's green/red signal for
the Reader direction is currently unreliable**. #2464's WebKit fix is a real, well-argued
change — but it must not be validated by this flake, and its own `sw.js` overlap is only
resolvable by regenerating asset versions, not by negotiation.

Search: main's `scripture-occurrence-index-contract` passes, and #2438's destination labelling
landed. A07's report (#2459) is evidence, not product, and I kept it there.

### Genealogy — a real shipped contradiction, and two lanes that cannot both be right

Proven, not asserted: main publishes `rahab` with `salmon` as **both spouse and child**, and
`jochebed` lists `amram` — her own husband — among her children. `publishable/relations.json`
contains exactly one cross-type pair (`rahab--jos-2-1 ⨯ salmon--rut-4-20`). All three genealogy
contracts return **exit 0 on that data**. Structural probes (self-parent, self-spouse, cycles,
role/gender) are otherwise clean: 0 / 0 / 0 / 0.

I checked #2456's guard as a reviewer, not a believer: it rejects the direct and reversed
parent∩spouse classes and exempts `legal-parent`. It does **not** catch a general
ancestor-as-spouse case, but the real corpus has no such pair beyond the one it already
catches, so that is a scope note, not a defect. #2450's data correction genuinely removes the
contradiction (child==spouse 1 → 0, `jochebed.father` becomes `levi`).

### Biblical Atlas — three sources of truth for one date, and no test on any of them

`#2445` and `#2458` correct the same false Ussher-2166 attribution. #2445's replacement chain
is arithmetically sound: `1446 + 430 = 1876 → +130 = 2006 → +60 = 2066 → +100 = 2166`.
#2458's new `limitations` text instead asserts `1446 + 430 ≈ 1951` and `1491 + 430 ≈ 1996`;
**neither reproduces its stated year**. Searching `scripts/` and `.github/workflows/` for
`2166` returns exactly one file, and it is a highlights runtime test. **The Atlas has print,
uncertainty, projection and static-projection contracts and not one chronology derivation
check.** That is the mechanism by which a green CI can publish three Abraham chronologies.

---

## 4. Proof of competence — two defects, located, reproduced, repaired, verified

### FIX-1 · Atlas · engine version drift in #2454

- **Root cause:** `map-engine.js` bumped `0.60.0 → 0.61.0`; four literals left stale in
  `scripts/map-capabilities-contract-test.js`, `scripts/map-archaeology-projection-contract-test.mjs`,
  `scripts/map-authored-paths-browser-test.js`, and — invisibly to any `scripts/` grep —
  inside the inline heredoc in `.github/workflows/map-keyboard-contract.yml`.
- **Reproduced:** all three runnable gates exit 1 on `dd86e9c1`, exit 0 on `3f8f9d9d`.
- **Repair:** retarget four literals (`evidence/FIX-1-atlas-version-drift.patch`, 4 files, +7/−7).
- **Verified:** capabilities 0, archaeology-projection 0, keyboard 0, inline heredoc 0.
- **Negative control:** re-breaking one assertion → exit 1; restoring → exit 0.
- **Regression risk:** low, files are test-side only; the engine's semantic contract is
  separately re-proved by `map-keyboard-contract-test` against the new engine.
- **Owner decision required:** this is "sync the assertion to the code". I justify it because
  the gate's intent is synchronisation, not a version ceiling — but it must be confirmed,
  and the alternative (reverting the engine) would falsify its release record.

### FIX-2 · Genealogy · #2447 cannot survive #2450

- **Root cause:** #2447 hardcodes `materialized parent links === 171` and `cain.mother === 'eve'`,
  which are true only against its own base. #2450 removes two explicit parent relations
  (`jochebed→amram`, `rahab→salmon`) and therefore changes the correct total to **170**.
  The two lanes also invert the children-index admission policy, so a textual "accept both"
  merge silently drops all twelve reviewed maternal links.
- **Reproduced:** merged the real heads — two content conflicts, semantically opposed
  (`cain.mother null` vs `'eve'`; `159/9` vs `158/10`). Measured compositions:

  | composition | parent links | cain.mother | contract |
  |---|---|---|---|
  | 2447 adapter + 2447 data | 171 | `eve` | passes |
  | 2447 adapter + 2450 data | **170** | `eve` | **fails** (`=== 171`) |
  | 2450 alone | 158 | `null` | passes |

- **Repair:** keep G01's corrected data and counts, keep #2447's reviewed-mother admission,
  and replace the magic number with a **derived** expectation
  (`explicitFieldParents + acceptedMothers.size`). `evidence/FIX-2-genealogy-merge-resolution.patch`.
- **Verified:** all five genealogy contracts exit 0 on the resolved composite.
- **Negative control:** #2447's contract verbatim on #2450's data → `Explicit curated parent
  authority count drift`, exit 1; restored resolution → exit 0.
- **My own error, recorded:** an intermediate version of my patch hardcoded `170` and then I
  "corrected" it to `171` after misreading the contract's `materializedParentRelations: 171`
  report line — that is a *relation* count and includes the legal-parent edge, while topology
  is a *person-field* count. The derived expectation removes that whole error class; I am
  showing the mistake instead of only the fix.

### Deliberately not claimed as a defect

I tried to break `withLibraryLock`: hypothesis was "save committed but caller told it failed".
The shipped source, run verbatim in a sandbox, is correct — real Web Locks honours the 3 s
`AbortController`, so the hang branch cannot occur (E-8). I report the negative result and the
false lead rather than dress a contrived harness artefact up as a finding.

---

## 5. Independence — where I confirm and where I overturn

**Confirmed by re-derivation:** #2456's diagnosis and its "all existing contracts are green
on the defect" claim; #2452's 11 duplicate TIPNR keys; #2419's underlying defect (evidence
reports label themselves with the synthetic merge SHA — main still does this in three places);
#2450's data correction; #2445's chronology arithmetic.

**Overturned / narrowed:** #2456's prose "10 spouse" vs its own asserted 9 (measured: 9).
#2454's own claim that its failures are about non-point semantics — the *first* red is a
version literal it never updated. #2447's green is not merger readiness. #2459 is not
"17 files" (that was my error, corrected). And the widespread reading that red CI means a
broken lane: for #2419 and #2453 the red is a harness flake.

**Rules that actively hinder completion, with the minimal fix:**
`LANE_LOCK_POLICY` §3's exact-file collision rule cannot distinguish a logical owner from a
regenerated asset. Two of the three collisions in the queue are exactly this. It already has a
derived-projection allowlist (`asset-version.js`, `search-manifest`, …) — **`sw.js` should join
it, since it is provably a projection of the same version map**, and the guard should treat
"two PRs editing disjoint `?v=` entries" as a warning. Minimal fix: extend
`DERIVED_PROJECTION_PATTERNS` and add one regression test, not a new policy layer.

---

## 6. What I checked, reproduced, fixed, and could not verify

**Really checked:** all 24 open PRs at exact heads; check results bound to current SHAs;
main's green baseline; the full governing-document set; real data files; real adapters and
contracts; the guard's actual source, not its description.

**Really reproduced:** the Rahab/Salmon + Jochebed/Amram contradiction (exit 1); all three
existing genealogy contracts green on it (exit 0); #2454's three gate failures and their
absence on main; the #2450+#2447 merge conflict and its two candidate resolutions; both
fixes and both negative controls.

**Fixed and verified locally:** FIX-1 (4 files, 3 gates green, negative control holds);
FIX-2 (5 genealogy contracts green on the resolved composite, negative control holds).
Patches are in `evidence/` and are **not** applied to any branch.

**Could not verify:** anything requiring a real browser — the WebKit cross-tab race behind
#2464, all Playwright visual/geometry contracts, and `map-authored-paths-browser-test`. Local
Node is patched below the repo floor, so I avoided conclusions that depend on the patch level.
GitHub Actions log bodies are unavailable from this sandbox, so CI evidence is the run/job/step
graph plus local re-execution — never a transferred result.

**Requires owner authority:** the FIX-1 "sync, not loosen" reading; merging #2467 (protected
governance files); the three dependabot PRs and any `package.json` change; and the chronology
correction in #2445/#2458, which is an editorial-truth decision, not an engineering one.

---

## 7. The single-executor plan

Full detail in `INTEGRATION-PLAN.md`. In one line each:

1. **Wave 0** — fix the flaky progress gate (E-4) and land FIX-1 inside #2454. Until then no
   Reader-direction verdict means anything.
2. **Wave 1** — drain the disjoint, provable lanes: #2446, #2453, #2443, #2444, #2452.
3. **Wave 2** — Atlas in dependency order (#2445 → #2458 → #2448 → #2454), gated on a
   chronology derivation test that does not yet exist.
4. **Wave 3** — Genealogy strictly serially: #2450 → #2447 (with FIX-2) → #2456 → #2451/#2464
   (cache-bust reconciles).
5. **Wave 4** — the report-only PRs, *after* the code they describe.
6. **Wave 5** — #2409 and dependabot: owner decision.

**How to transfer control without bypassing protections:** use the mechanism the repo already
has — `LANE_LOCK_POLICY` §5 per-PR handoff records, one owner per surface, forward commits on
the later lane for semantic collisions, auditors kept as comment-only reviewers. Do **not**
invent a super-role, a blanket merge permission, or a temporary merging workflow. The guards
are not what is blocking GB; a green tick standing in for verification is.
