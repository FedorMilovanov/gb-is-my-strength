# CI triage at the #2525 head — why the lane is red and what the candidate changes

Date: 2026-12-25. Read-only triage. Status **PARTIAL**: two failure classes are reproduced and
named, the rest are counted but not triaged. No merge, no lease, no branch movement by me.

## Topology

| Ref | SHA | Position |
|---|---|---|
| `main` | `1a9b1ecc4` | base, merge-base with the lane |
| PR #2525 head, branch `lane/system-reader-selection-safety-20261210` | `8f784c93b` | 73 commits ahead of main, 0 behind |
| Candidate, branch `arena/f6916cdd-gb-is-my-strength` | `7f42656f4` | 76 ahead of main; descendant of the lane head (3 commits on top) |

Because the lane is 0 behind main, none of the red below can be explained by staleness.

## Hosted runs

| Ref | Runs found by `actions/runs?head_sha=` |
|---|---|
| Candidate `7f42656f4` | **0** — it is not a PR head, so `pull_request` workflows cannot fire for it |
| Lane `8f784c93` | 50 (11 success, 37 failure, 2 cancelled), 32 distinct failing workflows |

Baseline for those 32, from each workflow's latest run on `main`
(`actions/workflows/{id}/runs?branch=main`):

- **27 green on main**, red on the lane — e.g. Source Authority Contract (main green 2026-12-23),
  Search Modal Contract (2026-12-17), Reader Controls Accessibility (2026-12-16), Shared Files
  Guard (2026-12-23), Visual Parity (2026-12-21).
- **5 with no main run** (PR-only triggers): Avraam Reference Baseline, Bible App Deep Browser
  Contract, Print Paper Contract, Reader W57 pilot browser visual QA, Route Registry Validators.
  Baseline unknown, so no claim is made about them.

Full lists: `acceptance/ci/lane-runs.json`, `acceptance/ci/lane-vs-main.json`.

## Three failure classes reproduced locally and named

Both were run on a tree checked out at the exact SHA, Node 22.23.4, `npm ci` from the lockfile.

### 1. Shared Files Guard → step «Asset revision drift (read-only)»

`node scripts/cache-bust.js` at lane `8f784c93`:

```
Error: stale code-owned governed asset revision literal(s):
  - sw.js: css/floating-cluster.css?v=5b41a8b3 (expected dc88e38e)
    at assertCodeOwnedResourceRevisionCorpus (scripts/cache-bust.js:498)
```

Exit 1. Log: `acceptance/ci/lane-cache-bust.err.txt`.

The same command at the candidate `7f42656f4`: exit 0 — «Asset revisions are synchronized;
repository was not modified», 54 code-owned revision literals checked.

### 2. Source Authority Contract / Search Modal Contract → step «Build production-like …»

`npm run strangler:build:production-like` at lane `8f784c93`:

```
[ERROR] [gb-reader-desktop] An unhandled error occurred while running the "astro:build:done" hook
Desktop reader manifest drift: reader_argon_first.css
    at Object.buildDesktopReaderContract (scripts/lib/reader-desktop-contract.js:46:13)
```

Exit 1. Log: `acceptance/ci/lane-build.log.txt`.

The same command at the candidate: **exit 0**, full dist, all post-build guards green — «dist
asset, CSP, Atlas, relation, editorial metadata, reader semantic projection and sitemap image
drift → 0», pastor-series guards G-1…G-8 passed. Log:
`acceptance/ci/candidate-build.log.txt` (278 lines).

The candidate's three extra commits touch exactly the surfaces of both breaks:
`sw.js`, `src/lib/asset-version.js`, `research/reader-w57-pilot/MANIFEST.json`,
`scripts/gill-canonical-chrome-guard.js`,
`scripts/reader-controls-a11y-browser-contract.mjs`,
`src/components/article-pilots/gill-series/GillSeriesMobileBar.astro`.

### 3. Reader W57 pilot browser visual QA → step «Verify source contracts»

`node research/reader-w57-pilot/verify.mjs` at lane `8f784c93`: **exit 1**

```
AssertionError [ERR_ASSERTION]: reader_argon_first.css differs from accepted local W57
  actual:   1bbd425baad99391530f769ba1bb06a3783710dd9dbc32170759781c3aaacd0c
  expected: 63b2a87160c6768a3404686686821b6a229ed58344f0e884f31879682c4b0b81
```

At the candidate `7f42656f4`: **exit 0**, «Reader W57 source/manifests/axis/pilot and annotation
contracts: PASS (12 assets)» plus the W39/W40/W248 case suites. The difference is two lines of
`research/reader-w57-pilot/MANIFEST.json` — same `reader_argon_first.css` surface that breaks the
lane's desktop-reader build hook in §2, so both lane failures share one stale manifest entry.

Logs: `acceptance/ci/w57-lane.out.txt`, `acceptance/ci/w57-candidate.out.txt`.

## Candidate steps that also pass locally

| Step | Command | Result |
|---|---|---|
| Asset revision drift | `node scripts/cache-bust.js` | exit 0 |
| Reader a11y «Syntax and source boundary» | the verbatim block, lines 215–256 — 40 commands, 8 of them executed scripts | **exit 0** (lane: exit 1 at `verify.mjs`) |
| Pagefind dist index | `npm run pagefind:build:dist` | 106 pages, 29349 words |
| Production-like build | `npm run strangler:build:production-like` | exit 0 |

## Environment gate worth knowing

`scripts/astro7-satteri-contract.mjs` refuses to build below Node 22.23.4 — «ASTRO 7 SATTERI
CONTRACT: FAIL — astro requires Node >=22.23.4, installed 22.22.3». A run with an older Node fails
*inside* `astro:check`, which looks like a code failure but is not one. This happened to me once
during this triage and is why the stored candidate log is the Node 22.23.4 run.

## What this does and does not establish

- Established: hosted CI on the candidate has never run and cannot run while it is not the PR head;
  the lane head fails three concrete checks with exact errors that the candidate does not have, and
  two of them (the build hook and the W57 verify) trace to one stale `reader_argon_first.css`
  manifest entry that the candidate repairs.
- Not established: that the candidate would be green on all 32 workflows. 30 of them were not
  triaged, and the hosted environment (browsers, permissions, artifacts) was not reproduced.
- Consequence for the merge path, stated as fact, not performed here: fast-forwarding the lane to
  the candidate (by whoever holds the lane) is what both clears the two reproduced breaks and gives
  the candidate hosted runs at all. Whether to do it is the owner's and the lane writer's call.

## Distribution across every failing workflow at the lane head

For each of the 33 workflows with a failed run at `8f784c93`, the failing step names were read from
`actions/runs/{id}/jobs` (`acceptance/ci/lane-failed-steps.json`):

| Where the lane fails | Workflows | Root cause |
|---|---|---|
| a «Build … production-like …» step | 22 | the desktop-reader manifest drift of §2 — the build is a prerequisite, so everything downstream never ran |
| an asset/cache-revision guard | 8 | the stale `sw.js` literal of §1 (Shared Files Guard, Head Asset Authority, Editorial Dateline, Site Sections Menu, Metadata & IndexNow, Vosk Loader, Deploy Candidate, Search Scripture Occurrence Runtime) |
| `research/reader-w57-pilot/verify.mjs` | 1 | the same `reader_argon_first.css` manifest entry — §3 |
| `Deploy Candidate Contract` → «Require proven candidate outcome» | 1 | a gating step by design: it demands a proven outcome for a candidate that has no hosted runs |
| `Reader Controls Accessibility` → «Syntax and source boundary» | 1 | **the same `reader_argon_first.css` manifest entry — §3**: the step runs `research/reader-w57-pilot/verify.mjs` on line 239 and dies there on the lane tree; the candidate exits 0 |

So roughly 31 of 33 lane failures belong to one family — a stale `reader_argon_first.css` /
`sw.js` revision pair — and the candidate repairs that family. One is a gate that cannot pass by
construction until the candidate is proven, and one is unexplained and hosted-only.

Correction (2026-12-25, supersedes the earlier "not reproduced / hosted-only" note): the a11y
failure **is** reproduced, and it is not hosted-only. My earlier local run covered only the
`node --check` lines and the two shell assertions; the step (`.github/workflows/reader-controls-a11y.yml`
lines 215–256 at `8f784c93`) also *executes* eight scripts, one of which is
`node research/reader-w57-pilot/verify.mjs` (line 239) — the same stale manifest entry as §3.

Running the verbatim block with `bash -e` (no filtering):

| tree | result |
|---|---|
| lane `8f784c93b` | **exit 1** at line 239 — `AssertionError: reader_argon_first.css differs from accepted local W57`, actual `1bbd425b…`, expected `63b2a871…` |
| candidate `7f42656f4` | **exit 0** — all eight executed contracts pass (`source-identity` 8/8, search handoff 11 cases, tag integrity, W57 12 assets, W58 keyed authority, semantic snapshot, rate policy 14/14), both shell assertions green |

Hosted evidence agrees: run `51699915025` at that SHA is a single attempt (`run_attempt=1`) whose
job `Chromium + Firefox + WebKit Reader controls and real-asset contracts` fails at step 6 and then
*succeeds* at steps 7 and 8 — i.e. the failure is a parse/contract failure inside step 6, and every
later browser step was skipped. Path to reproduce:
`sed -n '215,256p' .github/workflows/reader-controls-a11y.yml | sed 's/^ *//' | bash -e`.

So all 33 lane failures now fall into three known buckets: 31 from the stale
`reader_argon_first.css` / `sw.js` revision pair (the a11y one is the thirty-first), one from the
circular «Require proven candidate outcome» gate, and none unexplained. The candidate repairs the
whole first family.

## Attribution — which commits introduced the drift

Neither break is inherited from `main`; `main` is internally consistent on both surfaces. Hashes
recomputed from the trees (`md5` first 8 hex for the cache-bust literal, `sha256` for the W57
manifest).

### `sw.js` literal

| Ref | `css/floating-cluster.css` md5 | `sw.js` literal | state |
|---|---|---|---|
| `main` | `c6b46f62` | `c6b46f62` | consistent |
| `d2af05be2` «synchronize floating controller revision in service worker» | `5b41a8b3` | `5b41a8b3` | consistent |
| `efed71be8` «restore owner-approved Gill and W57 composition» | `af59f24b` | `5b41a8b3` | **drift introduced** |
| `4b0a50b7e` | `24c0643e` | `5b41a8b3` | still drifting |
| `59e70909f` (lane head) | `dc88e38e` | `5b41a8b3` | broken |
| candidate `7f42656f4` | `dc88e38e` | `dc88e38e` | repaired |

### W57 manifest

| Ref | `reader_argon_first.css` sha256 | manifest sha256 | state |
|---|---|---|---|
| `main` | `f28b95c6…` | `f28b95c6…` | consistent |
| `7a82da4cf` «reconcile W57 exact asset checksum» | `c92df95a…` | `c92df95a…` | consistent |
| `5291caf9b` «align W57 desktop rail with approved breakpoint» | `4551236a…` | `4551236a…` | consistent |
| `7a6f823bb` «remove alternate W57 midrange utility layout» | `1bbd425b…` | `63b2a871…` | **drift introduced** — the manifest value matches no version of the file |
| candidate `7f42656f4` | `1bbd425b…` | `1bbd425b…` | repaired |

Both breakages were introduced on 2026-12-25 by lane commits, after a commit that had just
synchronized the same surface — `d2af05be2` for the service-worker literal, `7a82da4cf` for the W57
checksum. The candidate's three commits put both back in agreement with the files.
