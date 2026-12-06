# Qualification evidence log — 2026-12-05

Branch: `arena/3149e1ed-gb-is-my-strength` (base `3f8f9d9d091c2ecb4b19b3f9bef77004a14c74bb`)
Mode: read-only audit. **No product commit, no PR, no merge, no branch mutation.**

Environment measured, not assumed:
- Node `v22.22.3` (repo `engines.node` is `>=22.23.4` — the local patch level is **below**
  the repository floor; every conclusion below is drawn from checks that are
  patch-level-insensitive or explicitly cross-checked against CI at the exact head).
- Playwright installs but **Chromium download fails** (`ECONNRESET` to the CDN).
  Therefore **no browser-level claim** in this audit is presented as reproduced.
  Diffs and patch claims are API-level and stated as such.
- `results-receiver.actions.githubusercontent.com` log download is unavailable; CI
  evidence is read from the **run/job/step graph** plus local re-execution of the same
  dependency-free scripts.

---

## E-1 — Genealogy: parent∩spouse contradiction ships on main

Command (no dependencies, real committed data, real adapter):

```
node adaptPublishableGenealogy(persons.json, relations.json)  →  child==spouse scan
```

Observed on main `3f8f9d9d`:

```
CONTRADICTION  rahab (Раав): child «salmon» is ALSO a spouse
rahab   : spouse ["salmon"]  children ["boaz","salmon"]
salmon  : spouse ["rahab"]   children ["boaz"]
jochebed: spouse []          children ["aaron","amram","miriam","moses"]
amram   : mother "jochebed"  father "kohath"
TOTAL persons where child==spouse: 1          (exit 1)
```

Cross-type pair scan of `publishable/relations.json` (181 relations):

```
rahab--jos-2-1 ⨯ salmon--rut-4-20 => parent, spouse      (1 such pair)
```

Existing contracts at the same head — all green **on the defect**:

| contract | exit |
|---|---|
| `genealogy-v2-publishable-audit.mjs` | 0 |
| `genealogy-publishable-runtime-contract.mjs` | 0 |
| `genealogy-runtime-data-boundary.mjs` | 0 |

Verdict: **CONFIRMED-CURRENT**. PR #2456's diagnosis is correct, not merely claimed.

Additional structural probes run (negative results, recorded for honesty):
self-parent 0, self-spouse 0, parent-cycles 0, role/gender mismatches 0,
ancestor-as-spouse 1 (the same Rahab/Salmon pair).

---

## E-2 — PR #2454: self-inflicted engine version drift blocks 3 gates

`karty/_engine/map-engine.js` was bumped `0.60.0` → `0.61.0` (`buildDate 2026-12-05`)
but **four** version assertions were left stale. Reproduced by executing the same
scripts the `source-contract` job executes:

| gate | main `3f8f9d9d` | #2454 `dd86e9c1` |
|---|---|---|
| `scripts/map-capabilities-contract-test.js` | **0** | **1** — `MapEngine.version 0.61.0 !== 0.60.0` |
| `scripts/map-archaeology-projection-contract-test.mjs` | **0** | **1** — `/version:'0.60.0'/` and `/map-engine\.js v0\.60/` unmatched |
| inline `.github/workflows/map-keyboard-contract.yml` heredoc | **0** | **1** — `missing: ["map-engine.js v0.60","version:'0.60.0',buildDate:'2026-09-15'"]` |
| `scripts/map-keyboard-contract-test.js` | 0 | 0 |
| `scripts/map-authored-paths-browser-test.js` | 0 | (browser-only, unverified here) |

Clean causality: passing on main, failing on the lane, same scripts, no environment delta.
This is the **actual** cause of the `Map Keyboard Contract / source-contract` red —
not the engine change itself. `scripts/map-authored-paths-browser-test.js` carries the
same stale literal and will fail the browser job for the same reason.

Repair (`evidence/FIX-1-atlas-version-drift.patch`, 4 files, +7/−7): retarget the four
literals to `0.61.0` / `2026-12-05`. Verified after repair: capabilities 0,
archaeology-projection 0, keyboard 0, inline heredoc 0. Negative control: re-breaking
one assertion returns exit 1, restoring returns 0.

**Judgement call worth flagging:** this *is* "moving the assertion to match the code",
which the brief forbids doing merely to get green. It is justified here because the
gate's stated intent is version **synchronisation**, not a version **ceiling**, and
because the engine's real semantic contract is separately re-proved by
`map-keyboard-contract-test.js` (exit 0) against the new engine. The alternative — 
reverting the engine to `0.60.0` — would falsify the engine's own release record.
Owner should confirm this reading before it is applied.

---

## E-3 — Genealogy integration: #2447 and #2450 cannot be merged in either naive order

`#2447` and `#2450` both edit `scripts/genealogy-publishable-runtime-contract.mjs`
and `docs/GENEALOGY-DEVELOPMENT.md`. Simulated `2450 → 2447`:

```
CONFLICT (content): docs/GENEALOGY-DEVELOPMENT.md
CONFLICT (content): scripts/genealogy-publishable-runtime-contract.mjs
```

The conflict body is **semantically opposed**, not merely textual:

| #2450 asserts | #2447 asserts |
|---|---|
| `cain.mother === null` | `cain.mother === 'eve'` |
| `explicit-field === 158`, `reciprocal-spouse === 10` | `explicit-field === 159`, `reciprocal-spouse === 9` |
| children-index stays **evidence-only** | 12 children-index mothers become **topology** |

Measured resolution outcomes on the real data:

| composition | materialized parent links | cain.mother | result |
|---|---|---|---|
| #2447 adapter + **#2447** data (its own branch) | 171 | `eve` | its contract passes |
| #2447 adapter + **#2450** data (after G01 lands) | **170** | `eve` | its `=== 171` assertion **fails** |
| #2450 data alone, #2450 contract | 158 | `null` | passes |

So #2447's hardcoded `171` is correct **only against its own base**, and is wrong by
exactly one after G01's two corrected source removals
(`jochebed→amram` parent, `rahab→salmon` parent) land. This is a real latent defect that
**no existing check catches**, because the two lanes never run together.

Also observed: #2447's 12 intended maternal links **do not appear at all** with its own
adapter on #2450 data unless the `reviewGatedParentAuthorities` admission path is the one
in play — the semantics are inverted between the two lanes, which is why a textual
"accept both" merge cannot be correct.

**Resolution proved** (`evidence/FIX-2-genealogy-merge-resolution.patch`):
keep G01's corrected data + counts, keep #2447's reviewed-mother admission, and replace
the magic number with a **derived** expectation:

```js
const explicitFieldParents = relations.filter(r =>
  r.kind === 'parent' && r.authority === 'curated-v1-explicit-field').length;
const expectedMaterializedParents = explicitFieldParents + acceptedMothers.size;
```

Full genealogy suite on the resolved composite:
`genealogy-v2-publishable-audit` 0 · `genealogy-publishable-runtime-contract` 0 ·
`genealogy-runtime-data-boundary` 0 · `genealogy-v2-edge-annotation-contract` 0 ·
`genealogy-v2-publication-audit` 0.

Negative control: taking #2447's contract verbatim on #2450 data fails with
`Explicit curated parent authority count drift` (exit 1), and restoring the resolution
returns exit 0.

An earlier draft of my own resolution hardcoded `170` from a corrected comment and was
**wrong** — the contract's report line `materializedParentRelations: 171` is a *relation*
count, not a *person-field* count, and the two differ by the legal-parent edge. That is
precisely the class of error the derived expectation now removes; I am recording the
mistake rather than hiding it.

---

## E-4 — CI is not trustworthy as a merge signal right now

`scripts/reader-library-v3-progress-test.cjs` is a two-tab Web-Lock contention test.
It is unchanged between `132dcbbe` and `642b615f` (`git diff` empty for that file,
`js/reader-library-storage.js`, `js/highlights.js`).

`642b615f` = "unify canonical reading-time and progress carriers (#2455)" and touches
**zero** reader-runtime files — only `scripts/dist-publication-audit.js`,
`scripts/hard-texts-visual-parity-audit.js` and eight article route files.

Observed flips at the **same** step:

| PR | green head | red head | delta between them |
|---|---|---|---|
| #2419 | `336cb879` (predates #2455) | `f5b36ef5` (contains #2455) | merely "merge current main into lane" — 10 files, none reader-runtime |
| #2453 | `86d036cc` | `2d7ced9a` | **no src/ diff at all** (clock/time-based) |

Meanwhile main `3f8f9d9d`, which contains #2455, is **green on that exact step**.

Mechanism visible in the source: the witness path does
`peer.goto(...,{timeout:5000})` and then `waitForLocks(...)` with a hard budget of
`60 × 35 ms = 2100 ms`; the trace is capped at 160 entries and the lock is observed
through a `navigator.locks.request` monkey-patch whose ordering is explicitly
WebKit-sensitive. A cold-start cost increase on a loaded runner exhausts the 2100 ms
budget. That is a **timing/contention flake**, not a semantic assertion failure.

Consequence for the integration plan: `Reader Controls Accessibility` red on a lane that
does not touch reader runtime is **not** by itself evidence of a lane defect; conversely
its green is **not** proof of merger readiness. This must be fixed before the queue can
be drained honestly. It cannot be fixed by loosening the assertion — the fix is to make
lock-state observation event-driven with a bounded, generous deadline and to preserve
the failure witness.

---

## E-5 — Collision graph (authoritative, by file, per PR merge base)

Only **three** edges exist among 24 open PRs:

| later PR | blocked by | file | real conflict? |
|---|---|---|---|
| #2464 | #2451 | `sw.js` | **No** — different `?v=` lines; `npm run cache-bust` regenerates both. Guard is exact-file, so it cannot tell. |
| #2454 | #2445 | `AvraamMap.astro` | **No** — #2454 adds `mapId=`, #2445 edits prose in a different hunk. |
| #2450 | #2447 | contract `.mjs`, plan `.md` | **Yes** — genuinely semantic, see E-3. |

Everything else, including the eleven report-only PRs, is file-disjoint.

Note on method: an initial two-way `git diff origin/main origin/<branch>` over-reported
#2459 as carrying 17 product files. That was **my** error — two-way diff folds in main's
later commits. The correct three-dot diff shows #2459 = one report + one script, as its
declaration states. Corrected before it entered any conclusion.

---

## E-6 — Claims independently confirmed by re-derivation

- **#2456 (A05)** parent∩spouse diagnosis and its "all existing contracts are green"
  claim: **TRUE** (E-1).
- **#2456** guard module: sound on its declared class. Verified it rejects direct and
  reversed parent∩spouse, exempts `legal-parent`, and is idempotent. It does **not**
  catch the general ancestor-as-spouse class, but the real corpus has no such case
  beyond the Rahab/Salmon pair the guard does catch — so this is a **scope note, not a
  defect**. Recording it so it is not later mistaken for one.
- **#2452 (G05)** "11 duplicate TIPNR keys": **TRUE** — measured 256 entries,
  11 duplicates on main (`Eve`, `Ham`, `Japheth`, `Peleg`, `Sarah`, `Mary`, `Shelah`,
  `Reu`, `Serug`, `Nahor`, `Terah`), matching its stated 256→243 target.
- **#2419** source-identity unit test: **8/8 pass**, and the real defect it addresses is
  live — a `pull_request` run's evidence report labels itself with `GITHUB_SHA`, which on
  `pull_request` events is GitHub's synthetic merge commit, not the tested head. Main
  still does this in three places.
- **#2450 (G01)** data correction: **genuinely fixes** the runtime contradiction —
  `child==spouse` count goes 1 → 0, `jochebed.children` loses `amram`, `rahab.children`
  loses `salmon`, `jochebed.father` becomes `levi`.

---

## E-7 — Atlas: three lanes fix the same chronology, and the new text is wrong in a new way

`#2445` edits `karty/avraam/route.json`, `#2458` edits
`karty/_data/archaeology-source-registry.json`. Both correct the same false attribution.
**#2445's correction is right; #2458's replacement contains an unverifiable derivation.**

Verified arithmetic, using the site's own stated model (Exodus 1446, 430 years, Masoretic):

```
1446 + 430 = 1876   entry into Egypt
1876 + 130 = 2006   Jacob born        (Gen 47:9)
2006 +  60 = 2066   Isaac born        (Gen 25:26)
2066 + 100 = 2166   Abraham born      (Gen 21:5)      ← reproduces the site figure
```

#2445 states exactly this chain. Correct.

#2458's new `limitations` field instead claims the 430 "includes the stay in Canaan":
```
"при Исходе 1446 г. даёт ~1951 г. до н. э."   → 1446 + 430 = 1876, not 1951
"при Исходе Ашшера 1491 г. — ~1996 г. до н. э." → 1491 + 430 = 1921, not 1996
```
Neither proposition reproduces its stated year, and neither connects to the 2166 figure in
the same statement. The ~1996 comes from Ussher's own section-64 arithmetic (with his own
overlapping intervals), not from "430 includes Canaan".

**No existing check catches this.** The only file in the repo mentioning `2166` under
`scripts/` or `.github/workflows/` is `scripts/highlights-runtime-regression-test.js`,
which has nothing to do with chronology. The Atlas has a `print-paper-contract`,
`map-uncertainty-area-contract`, `map-archaeology-projection`, `avraam-static-projection-witness`
— and **none of them validate a date derivation.** That is why a green CI can publish three
different Abraham chronologies at once.

Recommended minimal repair: one small derivation contract (birth dates asserted against the
Genesis chain the site itself cites) and #2458's `limitations` rewritten to the arithmetic it
can actually defend. This belongs to the Atlas owner as a bounded LANE, not to this audit.

## E-8 — Reader: I attempted to find a second real defect and did not

I hypothesised that `withLibraryLock` (`js/reader-library-storage.js`) turns a save into
"data committed but caller told it failed" when the task succeeds and the lock acknowledgement
is lost, and built a sandbox that runs the **verbatim shipped source** against a fake Web Locks.

Honest result, including the failed attempt:

| case | outcome |
|---|---|
| `locks.request` rejects | `lock-or-task-failed`, nothing persisted — correct |
| `locks.request` pending forever | **cannot occur**: real Web Locks honours the `AbortController` signal, so the request rejects at 3 s; the "pending forever" branch exists only because my fake ignored the signal |

The first sandbox also silently used a *stub* `libraryFailure` because my extract missed the
`NOTES_KEY` binding; that produced a misleading `storage-read-or-prepare`. Fixed by extracting
the real block and passing the real symbols. **Recording the false lead rather than presenting
a contrived hazard as a defect**, since the brief explicitly asks not to invent defects.

What this audit therefore says about Reader is narrower and still useful: the *implementation*
survived the attack I prepared; the **test harness** did not (E-4).
