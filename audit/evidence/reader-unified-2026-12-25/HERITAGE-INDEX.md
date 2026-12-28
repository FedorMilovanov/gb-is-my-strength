# Heritage index — what is in this evidence tree, and what survives

Status: index for audit/evidence/reader-unified-2026-12-25/ and the sibling
top-level reports on branch `arena/a7200f4c-gb-is-my-strength`, against
`origin/main = b52713ce7`.

Branch size: **143 files / 18 687 insertions** vs main. This index exists
because that diff must **not** be merged as a whole. Each item below is
classified, and for reusable material the port path into the *existing* GB
test infrastructure is named. No second test framework is introduced.

## 1. Current evidence — keep, cite, do not delete

| Path | What | Why it still matters |
|---|---|---|
| `CERTIFICATION.md` | Reader final verdict: geometry, ownership, defect fates | The single acceptance record for Reader; every claim has a reproduction command |
| `main-2026-12-26/` | 7 PNG + `geometry-webkit.json` measured on main `b52713ce7` | Regression baseline; frames are SHA-256 pinned inside CERTIFICATION.md |
| `acceptance/*.json` (46) | Measured geometry/metric payloads | Numbers behind the tables; reloadable, no secrets |

## 2. Reusable tests — port into existing workflows (highest value)

24 `.mjs` probes under `acceptance/`, all Playwright-based; 21 already take
`process.argv` (URL), 23 contain a hard-coded localhost port that must be
parameterised before CI use.

| Probe | Covers | Port target |
|---|---|---|
| `bandcheck.mjs` | Reader band geometry 320/340/375/390/1120/1121 (44 px floor, label right of SVG) | `scripts/reader-band-geometry.browser-test.js` + job in `reader-controls-a11y.yml` |
| `final-checks.mjs` | delete/undo, atomic import-cancel, two-tab same-tick | `scripts/reader-state-contract.browser-test.js` |
| `capture-canon.mjs` | frame capture against approved design | keep as evidence tool only (pixel diff needs a pinned baseline artifact, not CI) |
| `conflic.mjs`, `decide.mjs` | ownership: 1120 native bar vs ≥1121 rail | fold into the band-geometry test |
| `painted.mjs`, `gaps.mjs`, `functional.mjs` | hit-target spacing, functional reachability | candidate for a shared-chrome a11y test (see a11y assessment) |

Port rule: copy the *logic*, not the file. Each port must read base URL from
env, fail on drift, and be runnable locally with the production-like build.

## 2a. Shipped this session — real tests in `scripts/`, not evidence copies

| Script | Guards | Why it is a test and not a probe |
|---|---|---|
| `scripts/reader-share-touch-target-contract.mjs` | `.ss-btn` ≥44×44 on coarse pointers, exactly 36×36 on fine pointers | Fails when only the old dead rule is present (`36x36 >= 44x44`), verified both ways; fails loudly if no engine produced a measurement |
| `scripts/atlas-interaction-contract.mjs` | 61 named buttons, one roving tab stop moved by ArrowRight, Enter opens, Escape closes with focus returned, `?focus=` survives reload, zoom controls 44×44, no overflow | 2.5.8 is reported and only enforced under `--strict-target-size`, because the mobile fix is an owner decision |
| `scripts/route-target-size-matrix.mjs` | six routes × two tablet widths: status, overflow, errors, and 2.5.8 classified by size/inline/spacing | Encodes the classification instead of counting small px, so it cannot produce the fake defects a naive sweep does |

All three read the base URL from env, take an explicit engine executable, and
exit non-zero on failure. The share-target contract **fails by design on a main
without the CSS fix** — land `audit/patches/ss-btn-coarse-44.patch` and the
contract together, or the gate will be red for everyone. None is wired into a workflow yet: the hosted queue
was saturated during this session (34–53 queued runs, some from other agents'
branches), and adding jobs while it drains would starve everyone.

## 3. Historical diagnostics — superseded, keep for provenance only

`r10-bughunt/` … `r17-a595629-*` (10 dirs, ~9 MB) and the reports
`ACCEPTANCE/BANDS/CANON-COMPARISON/CI-TRIAGE/CROSS-WAVE-45/FUNCTIONAL-GAPS/
FUNCTIONAL/MERGE-SIMULATION/READONLY-AUDIT-3563d070/RECEIPT/STATUS.md`.

These are tied to pre-merge SHAs (`a595629`, `6b072a1`, `ae1c900`, `3563d070`).
Their conclusions are already folded into `CERTIFICATION.md`. They are proof
of how a verdict was reached, not tests. Do not port; do not re-run expecting
the same numbers — main has moved.

## 4. Stale / duplicate — do not carry forward

- Per-SHA frame sets covering the same routes (`r16-…-classic-scripture` vs
  `r16-…-current`): the final frame lives in `main-2026-12-26/`.
- Repeated `adv*.mjs` iterations (adv2…adv19) — one lineage; only the last
  meaningful step is described in section 2.

## 5. Unique findings that exist nowhere else

1. **Ownership switch at 1120/1121** — native bar below, rail above, outline
   never visible in either state. Now also asserted by `conflic.mjs`.
2. **WebKit raster instability** — the reason Reader verdicts are WebKit-first;
   documented in CERTIFICATION.md, no upstream change needed.
3. **`heading-anchor` sizing is state- and route-dependent** — corrected below;
   previously mis-recorded as a flat 14 px defect.
4. **Cluster hypothesis refuted** — #2592/#2594/#2598 share zero files and zero
   blobs against `01dda685`; recorded so nobody re-litigates it.

## 6. A11y correction (supersedes the earlier 14 px claim)

Measured on main `b52713ce7`, `/rodosloviye/`, WebKit, same probe
(`.heading-anchor`, `.ss-btn`, `.gb-fc-btn`, `.sd-close`):

| Control | 1440 px | 390 px | WCAG 2.2 AA (2.5.8) |
|---|---|---|---|
| `.heading-anchor` | 14×14, nearest target 236 px | **44×44** | passes — spacing exception applies at 1440, size passes at 390 |
| `.ss-btn` | 36×36 (pad 8×14), nearest 139 px | 36×36, nearest 154 px | passes AA (≥24); **misses GB's own 44 px touch floor at 390** |
| `.gb-fc-btn` | 38×38, nearest 40 px | **44×44** | passes at 390; at 1440 AA met by size ≥24 |
| `.sd-close` | 41.8×41.8 | **44×44** | passes |

Conclusion: the earlier "4 targets below 44 px on mobile" was a static sweep
that caught collapsed/animated states. On the real mobile path three of the
four are already 44×44. The one genuine gap against GB's internal touch
contract is **`.ss-btn` at 36×36**, and it is a spacing-and-size question for
the design owner, not a mechanical enlargement.
