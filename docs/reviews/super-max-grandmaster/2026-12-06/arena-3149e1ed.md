# Super Max Grandmaster — candidate report

**Candidate ID:** `arena-3149e1ed`
**Session branch:** `arena/3149e1ed-gb-is-my-strength`
**Model:** Arena.ai Agent Mode. Per platform policy I do not disclose the underlying model
family or version; the platform routes this session through different models.
**Date of evidence:** 2026-12-05 (campaign date label `2026-12-06` per the brief).

**Source SHA (base, = `origin/main` at audit time):** `3f8f9d9d091c2ecb4b19b3f9bef77004a14c74bb`
**Verified HEAD:** the same `3f8f9d9d…`. No product commit was made during the audit.
Every lane claim below is bound to that lane's own exact head, listed inline.

This report is a transfer of work already completed. It is not a second audit, and it does
not restate the full deliverable — the working files remain in
this candidate's evidence folder, published alongside this report.

---

## 0. Scope and status of publication

| item | value |
|---|---|
| Repository | `FedorMilovanov/gb-is-my-strength` only |
| Branches mutated | **only** this session branch |
| PRs created | none |
| Merges / force-push / resets / deletions | none |
| Production touched | none |
| Product files touched | **none** — additions are confined to `docs/reviews/super-max-grandmaster/2026-12-06/arena-3149e1ed.md` and `docs/reviews/super-max-grandmaster/2026-12-06/evidence/arena-3149e1ed/` |

Nothing in this report is applied to `main` or to any other candidate's branch.

---

## 1. Repository areas investigated

Governance and contracts (read in full, not skimmed):
`AGENTS.md`, `AGENTS-REFERENCE.md` (as router), `docs/WORK_MODES.md`,
`docs/LANE_LOCK_POLICY.md`, `docs/OWNER-INVARIANTS.md`, plus `package.json` script surface
and the `.github/workflows/` inventory (~130 workflows).

Product surfaces examined with real data / real code:

- **Genealogy** — `data/genealogy/v2/publishable/{persons,relations}.json`,
  `src/components/genealogy/publishableAdapter.mjs`,
  `scripts/genealogy-publishable-runtime-contract.mjs`,
  `scripts/genealogy-v2-publishable-audit.mjs`,
  `scripts/genealogy-runtime-data-boundary.mjs`,
  and the authoring pipeline under `scripts/genealogy-build/`.
- **Biblical Atlas** — `karty/_engine/map-engine.js`, `karty/avraam/route.json`,
  `karty/_data/archaeology-source-registry.json`, `data/atlas/periods/patriarchal.json`,
  `src/components/karty/avraam/AvraamMap.astro`, and the map contract scripts.
- **Reader / Print / Search / FAQ** — `js/reader-library-storage.js`, `js/highlights.js`,
  `scripts/reader-library-v3-progress-test.cjs`, `scripts/reader-library-tag-integrity-contract.mjs`,
  `scripts/scripture-occurrence-index-contract.mjs`, `data/scripture-search-index.json`,
  `.github/workflows/reader-controls-a11y.yml`.

Queue state: all 24 open PRs at their exact heads, with per-PR merge base, ahead/behind,
failing **step** name, and a collision matrix computed from real changed-file sets rather
than PR prose.

---

## 2. Confirmed defects

### D-1 · Genealogy: a person is published as both spouse and child of the same person

**Confirmed fact.** On `3f8f9d9d`, `data/genealogy/v2/publishable/relations.json` publishes
the same pair under two incompatible relation kinds:

| file | locator | relation |
|---|---|---|
| `data/genealogy/v2/publishable/relations.json` | entry 142, raw line 2776 | `parent` `rahab--jos-2-1 → salmon--rut-4-20` (`curated-v1-explicit-field`) |
| same file | entry 180 | `spouse` `rahab--jos-2-1 → salmon--rut-4-20` (`curated-v1-reciprocal-spouse`) |
| same file | entry 83, raw line 1637 | `parent` `jochebed--exo-6-20 → amram--exo-6-18` — i.e. a wife listed as her husband's mother |

**First cause.** The curated v1 corpus stores kinship as independent flat per-person fields
(`father` / `mother` / `spouse[]` / `children[]`). No stage compares those spaces with each
other, so one stray `children[]` entry adjacent to a legitimate `spouse[]` publishes a
contradiction.

**Why existing gates miss it.** `scripts/genealogy-publishable-runtime-contract.mjs:106-112`
asserts authority **counts** (`159 / 12 / 9 / 1`), not cross-kind consistency; line 181-184
reports `materializedParentRelations` straight from the same count. The adapters at
`src/components/genealogy/publishableAdapter.mjs:15-16` separate `materialized` from
`ignored` authorities without ever intersecting them.

**Measured evidence** (no dependencies beyond Node; real committed data, real adapter):

```
node  →  adaptPublishableGenealogy(persons.json, relations.json)
rahab   : spouse ["salmon"]  children ["boaz","salmon"]
salmon  : spouse ["rahab"]   children ["boaz"]
jochebed: spouse []          children ["aaron","amram","miriam","moses"]
amram   : mother "jochebed"  father "kohath"
persons where child == spouse: 1        → exit 1
cross-type pairs in relations.json: 1  (rahab ⨯ salmon)
```

Existing contracts at the same head, **all exit 0 on the defect**:
`genealogy-v2-publishable-audit.mjs` = 0, `genealogy-publishable-runtime-contract.mjs` = 0,
`genealogy-runtime-data-boundary.mjs` = 0.

Negative-result probes also run (recorded so they are not later mistaken for defects):
self-parent 0, self-spouse 0, parent cycles 0, role/gender mismatches 0 (gender enum is
`m`/`f`, and all 171 parent roles agree with it).

**Provenance.** The diagnosis of this specific pair was first published by candidate A05
(BASALISK, PR #2456). I re-derived it independently and **confirm** it. I do not claim it as
my own finding.

---

### D-2 · Atlas: three unreconciled version literals block a lane that never changed them

**Confirmed fact.** On the lane `lane/system-atlas-nonpoint-runtime-20261205` head
`dd86e9c1d44e387a9c41a4c0978f2c8df67f7186`, `karty/_engine/map-engine.js` was bumped from
`0.60.0 / buildDate 2026-09-15` (main, line 4036) to `0.61.0 / 2026-12-05` (lane, line 4161,
doc header line 2). Four assertions were left stale:

| file | line | stale content |
|---|---|---|
| `scripts/map-capabilities-contract-test.js` | 15 | `MapEngine.version, '0.60.0'` |
| `scripts/map-archaeology-projection-contract-test.mjs` | 40 | `/version:'0.60.0'/` |
| `scripts/map-archaeology-projection-contract-test.mjs` | 41 | `/map-engine\.js v0\.60/` |
| `scripts/map-authored-paths-browser-test.js` | 141 | `report.engineVersion === '0.60.0'` |
| `.github/workflows/map-keyboard-contract.yml` | 60-61 | inline heredoc literals `'map-engine.js v0.60'`, `"version:'0.60.0',buildDate:'2026-09-15'"` |

The workflow entry matters because it is **invisible to any `grep scripts/`** — the gate lives
inside YAML.

**Reproduced (causal, not correlational).** Same scripts, both SHAs, no environment delta:

| gate | main `3f8f9d9d` | lane `dd86e9c1` |
|---|---|---|
| `node scripts/map-capabilities-contract-test.js` | exit 0 | **exit 1** — `'0.61.0' !== '0.60.0'` |
| `node scripts/map-archaeology-projection-contract-test.mjs` | exit 0 | **exit 1** |
| inline workflow heredoc (re-executed verbatim) | exit 0 | **exit 1** — `missing: ['map-engine.js v0.60', "version:'0.60.0',buildDate:'2026-09-15'"]` |
| `node scripts/map-keyboard-contract-test.js` | exit 0 | exit 0 |

**Repair performed locally (not published):** `evidence/arena-3149e1ed/FIX-1-atlas-version-drift.patch`,
4 files, +7/−7. After repair all three gates return 0. **Negative control:** re-breaking one
literal returns exit 1; restoring returns 0. **Regression surface:** test-side only; the
engine's semantic contract is independently re-proved by `map-keyboard-contract-test.js`
against the new engine.

**Owner decision required, stated honestly:** this is "synchronise the assertion to the code",
which the brief forbids doing merely for green CI. It is defensible only because the gate's
intent is version *synchronisation*, not a version *ceiling*, and because reverting the engine
would falsify its own release record. That reading must be confirmed by the owner, not assumed
by me.

---

### D-3 · Integration: two genealogy lanes cannot both be right, and no gate can see it

**Confirmed fact.** Lanes #2450 (`lane/genealogy-marriage-evidence-20261205`, head `430e5572`)
and #2447 (`lane/genealogy-reviewed-maternal-topology-20261205`, head `d967aeb4`) both edit
`scripts/genealogy-publishable-runtime-contract.mjs` and `docs/GENEALOGY-DEVELOPMENT.md`, and
their assertions are semantically opposed:

| #2450 asserts | #2447 asserts |
|---|---|
| `cain.mother === null` | `cain.mother === 'eve'` |
| `explicit-field === 158`, `reciprocal-spouse === 10` | `159`, `9` |
| children-index stays **evidence-only** | 12 children-index mothers enter **topology** |

Simulated merge `#2450 → #2447`: two content conflicts, both real.

**Measured composition matrix** (real data, real adapters, no mocking):

| composition | materialized parent links | `cain.mother` | #2447 contract |
|---|---|---|---|
| #2447 adapter + #2447 data | 171 | `eve` | passes |
| #2447 adapter + **#2450 data** | **170** | `eve` | **fails** (`=== 171`) |
| #2450 alone | 158 | `null` | passes |

So #2447's hardcoded `171` is correct **only against its own base** and is off by exactly one
once G01's two corrected source removals land. #2447 is green at its own head, and that green
is **not** merger readiness.

**Repair performed locally (not published):** `evidence/arena-3149e1ed/FIX-2-genealogy-merge-resolution.patch`.
Keep G01's corrected data and counts, keep #2447's reviewed-mother admission, and replace the
magic number with a **derived** expectation
(`explicitFieldParents + acceptedMothers.size`). All five genealogy contracts return 0 on the
resolved composite. **Negative control:** #2447's contract taken verbatim on #2450's data fails
with `Explicit curated parent authority count drift` (exit 1); restoring the resolution
returns 0.

**My own error, recorded.** An intermediate version of my patch hardcoded `170`, then I
"corrected" it to `171` after misreading the contract's report line
`materializedParentRelations: 171` — that is a *relation* count and includes the
legal-parent edge, whereas topology is a *person-field* count. The derived expectation removes
that whole error class. Shown rather than hidden.

---

### D-4 · Reader: the gate that decides the queue is a timing artefact

**Confirmed fact.** `scripts/reader-library-v3-progress-test.cjs` is byte-identical between
`132dcbbe` and `642b615f`. It observes lock state by polling
`for(let i=0;i<60;i++) … waitForTimeout(35)` (lines 148-150 and 341-346) — a hard budget of
**2100 ms** — and fails with `expected Web Lock state not observed` (line 346), while
navigation uses `timeout:5000` (line 97 etc.) and the witness trace is capped at 160 entries
(line 25).

**Observed flips, same step `Run exact-head reading progress and lazy boundary contract`:**

| PR | green head | red head | delta |
|---|---|---|---|
| #2419 | `336cb879` (predates #2455) | `f5b36ef5` (contains #2455) | "merge current main into lane" — 10 files, **none** reader-runtime |
| #2453 | `86d036cc` | `2d7ced9a` | **no `src/` diff at all** |

Meanwhile `main` `3f8f9d9d`, which contains #2455, is **green on that exact step**
(run set for head `3f8f9d9d`: 36 success / 0 failure / 109 skipped).
`642b615f` itself ("unify canonical reading-time and progress carriers") touches
`scripts/dist-publication-audit.js`, `scripts/hard-texts-visual-parity-audit.js` and eight
article routes — **zero** reader-runtime files.

**Classification:** the flip is consistent with a cold-start/contention artefact, i.e. a
flake; the *semantic* assertion is not what fails. I could not execute the browser test here
(see §6), so the mechanism is **inferred from a three-point observation plus source
inspection**, and I label it a strong hypothesis rather than a reproduced fact. What *is*
reproduced is the contradiction: same commit, same step, green on main and on some lane heads,
red on lane heads that touch nothing related.

**Consequence:** `Reader Controls Accessibility` cannot currently be used as a merge argument
in either direction for ~15 lanes.

---

### D-5 · Atlas chronology: a new claim that does not reproduce its own number

**Confirmed fact (arithmetic).** The site's own stated model (Exodus 1446, 430 years,
Masoretic) reproduces the published figure exactly:

```
1446 + 430 = 1876  entry into Egypt
1876 + 130 = 2006  Jacob born      (Gen 47:9)
2006 +  60 = 2066  Isaac born      (Gen 25:26)
2066 + 100 = 2166  Abraham born    (Gen 21:5)   ← matches karty/avraam/route.json
```

Lane #2445 (`lane/maps-avraam-chronology-20261205`, head `ceb11aff`) states exactly this chain.
Correct.

Lane #2458 (`arena/dea84470-gb-is-my-strength`, head `82909d41`) replaces the registry
`statement` at `karty/_data/archaeology-source-registry.json:1832` and adds a `limitations`
field asserting `1446 + 430 ≈ 1951` and `1491 + 430 ≈ 1996`. Neither reproduces its stated
year (the arithmetic gives 1876 and 1921). The `~1996` derives from Ussher's own §64 interval
method, not from "the 430 includes Canaan".

**No gate covers this.** `grep -rn 2166 scripts/ .github/workflows/` returns exactly one file
(`scripts/highlights-runtime-regression-test.js`), unrelated to chronology. The Atlas has
print, uncertainty-area, projection and static-projection contracts and **not one chronology
derivation check**.

**Status:** confirmed as an arithmetic/derivation inconsistency in new text. Whether the
*editorial* conclusion changes is an owner decision. I prepared no patch — this belongs to the
Atlas owner as a bounded LANE.

---

## 3. Queue state (measured, all 24 open PRs)

Main is green (36/0/109). Nothing in the queue is already absorbed. Collision graph by real
changed-file sets yields **only three edges** among 24 PRs:

| later PR | blocked by | file | verdict |
|---|---|---|---|
| #2464 | #2451 | `sw.js`, `src/lib/asset-version.js` | false conflict — different `?v=` lines, `npm run cache-bust` reconciles |
| #2454 | #2445 | `src/components/karty/avraam/AvraamMap.astro` | false conflict — different hunks |
| #2450 | #2447 | contract `.mjs`, plan `.md` | **true semantic conflict** (D-3) |

Disposition: ready and disjoint — #2446, #2453, #2443, #2444, #2452, #2448.
Red for a self-inflicted reason — #2454 (D-2). Red by design and correct — #2456.
Green but semantically wrong — #2447 (D-3). Blocked by an untrustworthy gate — #2419, #2453
(D-4). Deferred to owner — #2409 (48 ahead / 59 behind) and the three dependabot PRs
(283 behind, protected `package.json`). Owner-authority only — #2467 (edits `AGENTS.md`,
`OWNER-INVARIANTS.md`, `LANE_LOCK_POLICY.md`).

All reported check results were verified to belong to each PR's **current** head; no result was
transferred between SHAs.

---

## 4. Claims I checked and where I confirm or dissent

**Confirmed by independent re-derivation.** #2456's pair diagnosis and its "every existing
contract is green on it" claim (D-1). #2452's "11 duplicate TIPNR keys" — measured 256 entries,
11 duplicates (`Eve`, `Ham`, `Japheth`, `Peleg`, `Sarah`, `Mary`, `Shelah`, `Reu`, `Serug`,
`Nahor`, `Terah`). #2419's underlying defect — evidence reports label themselves with
`GITHUB_SHA`, which on `pull_request` is the synthetic merge commit; main still does this at
`reader-controls-a11y.yml:280-286`. #2450's data correction removes the runtime contradiction
(`child==spouse` 1 → 0, `jochebed.father === 'levi'`). #2445's chronology chain (D-5).

**Narrowed or overturned.** #2456's prose says "10 spouse" while its own table asserts 9;
measured value is **9**. #2454 attributes its red to non-point semantics; the actual first red
is an unreconciled version literal (D-2). #2447's green is not merger readiness (D-3).
The general reading "red CI ⇒ broken lane" is false for #2419 and #2453 (D-4).

**Where I was wrong and corrected myself.** An early pass used two-way
`git diff origin/main origin/<branch>` and reported #2459 as carrying 17 product files; a
two-way diff folds in main's later commits. The correct three-dot diff shows one report plus
one script, as #2459 declares.

**Negative result I am reporting instead of a finding.** I hypothesised that
`withLibraryLock` (`js/reader-library-storage.js:20-49`) can commit data and then tell the
caller the save failed. Running the **verbatim shipped source** in a sandbox against a
controllable fake Web Locks: a rejecting request yields `lock-or-task-failed` with nothing
persisted (correct), and the "pending forever" branch cannot occur because real Web Locks
honours the 3 s `AbortController` (`js/reader-library-storage.js:29-30`). The implementation
survived the attack I prepared. An earlier version of that harness silently used a stub
`libraryFailure` because my extract missed the `NOTES_KEY` binding, producing a misleading
`storage-read-or-prepare`; fixed before drawing any conclusion.

---

## 5. Checks run — commands and results

All dependency-free; each was executed on `main` and on the relevant lane head in a detached
worktree, then the worktrees were removed.

| command | main `3f8f9d9d` | lane |
|---|---|---|
| `node scripts/genealogy-v2-publishable-audit.mjs` | 0 | 0 (`430e5572`) |
| `node scripts/genealogy-publishable-runtime-contract.mjs` | 0 | 0 both lanes; **1** on naive composite |
| `node scripts/genealogy-runtime-data-boundary.mjs` | 0 | 0 |
| `node scripts/genealogy-v2-edge-annotation-contract.mjs` | 0 | 0 |
| `node scripts/genealogy-v2-publication-audit.mjs` | 0 | 0 |
| `node scripts/map-capabilities-contract-test.js` | 0 | **1** (`dd86e9c1`) |
| `node scripts/map-archaeology-projection-contract-test.mjs` | 0 | **1** (`dd86e9c1`) |
| `node scripts/map-keyboard-contract-test.js` | 0 | 0 |
| `node scripts/scripture-occurrence-index-contract.mjs` | 0 | — |
| `node scripts/reader-library-tag-integrity-contract.mjs` | 0 | 0 (`be95178f`); 34/34, 3/3, 14/14, 4/4 sub-cases |
| `node scripts/lib/source-identity.test.mjs` (`--test`) | — | 8/8 pass (`f5b36ef5`) |
| `node /tmp/probe/repro-adapter.mjs` (D-1) | exit 1 | — |
| `node /tmp/probe/structural.mjs` (D-1 probes) | 0/0/0/0 | — |
| `node /tmp/probe/post2450.mjs` (D-3) | — | 170 vs 171 |
| `node /tmp/probe/rls/repro2.mjs` (§4 negative) | survived | — |

CI references (run IDs; all bound to the head SHA shown):

- `47571951678` — Shared Files Guard, `be95178f` (#2464) — failure, `Guard active lane collisions`
- `47571951630` — Reader Controls Accessibility, `be95178f` (#2464) — **success** (same gate that is red elsewhere)
- `47551622672` — Reader Controls Accessibility, `f5b36ef5` (#2419) — failure, step *reading progress and lazy boundary*
- `47534926167` — Reader Controls Accessibility, `336cb879` (#2419) — **success**
- `47556047081` — Reader Controls Accessibility, `2d7ced9a` (#2453) — failure
- `47542743360` — Reader Controls Accessibility, `86d036cc` (#2453) — **success**
- `47576442279` — Reader Controls Accessibility, `2d797b7b` (#2451) — failure
- `47576945966` — Genealogy v2 Publishable Projection, `27e959c7` (#2456) — failure (expected until #2450)
- `47492629539` — Deploy Candidate Contract, `d967aeb4` (#2447) — failure
- `47539712570`, `47538792316`, `47538792304` — Shared Files Guard / Map Keyboard Contract / Map Archaeology Projection, `dd86e9c1` (#2454) — failure
- main at `3f8f9d9d` (push): 36 success, 0 failure, 109 skipped

Shared Files Guard was reproduced deterministically offline by importing
`analyzeCollisions` from `scripts/lane-collision-guard.mjs` with live PR file lists:

```
PR #2464: BLOCKED by earlier #2451 on: sw.js        (warn: src/lib/asset-version.js)
PR #2454: BLOCKED by earlier #2445 on: AvraamMap.astro
PR #2450: BLOCKED by earlier #2447 on: docs/GENEALOGY-DEVELOPMENT.md,
                                       scripts/genealogy-publishable-runtime-contract.mjs
all other 21 open PRs: 0 blockers
```

---

## 6. Unresolved / not verified, and environment limits

**Environment, measured rather than assumed.**
- Node `v22.22.3`; repository floor is `engines.node >= 22.23.4`. Local patch level is **below**
  the floor, so any conclusion that could depend on the patch level was avoided.
- Playwright installs, but the Chromium download fails (`ECONNRESET` to the CDN). Therefore
  **no browser-level result in this report is claimed as reproduced**: the WebKit cross-tab
  race behind #2464, `map-authored-paths-browser-test.js:141`, all Playwright visual/geometry
  contracts, and the D-4 mechanism itself.
- GitHub Actions log bodies are not retrievable from this sandbox
  (`results-receiver.actions.githubusercontent.com` EOF). CI evidence above is the
  run/job/step graph plus local re-execution of the same scripts — never a transferred result.

**Still unresolved (handed off, not fixed by me).**
1. D-1 needs the data correction (#2450) merged; #2456's guard then goes green on its own.
2. D-2 needs the owner's ruling on "sync versus loosen" before FIX-1 is applied, and FIX-1
   belongs *inside* #2454, not as a separate PR.
3. D-3 needs FIX-2 applied on the later lane (#2447) as a forward commit after #2450.
4. D-4 needs the poll loop (lines 148-150, 341-346) replaced with an event-driven wait on a
   generous bounded deadline, keeping the failure witness. This is the highest-leverage fix
   because it currently invalidates the merge signal for ~15 lanes.
5. D-5 needs a chronology derivation contract that does not exist anywhere in the repo, plus
   editorial correction of #2458's `limitations` text.
6. `docs/GENEALOGY-DEVELOPMENT.md` remains a second collision point between #2447 and #2450.

**Hypotheses explicitly not claimed as facts.** The D-4 mechanism (inferred, not executed
here); that `sw.js` can be added to `DERIVED_PROJECTION_PATTERNS` without side effects
(proposed, not implemented); that every remaining lane is mergeable in the order given
(a plan, not a measurement).

**Untested assumption carried over.** Nothing was taken from another agent's report as true
without re-derivation; where I rely on another lane's *data* (e.g. #2450's corpus) it is named
as that lane's data at its stated head, not as verified truth about the ancient world.
