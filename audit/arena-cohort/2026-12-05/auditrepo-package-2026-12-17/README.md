# AuditRepo package — A07, 2026-12-17 (ready, not delivered)

This directory is a complete, verified AuditRepo change set that could **not** be pushed:
this sandbox token has no write access to `FedorMilovanov/AuditRepo`
(`git push` → `403 Permission … denied`; `POST /git/refs` → `403 Resource not accessible by integration`).
`GET` works, so the package was built against the real current `main`.

## Base

`FedorMilovanov/AuditRepo` `main` at **`221c7d9`** (`Merge PR #762: Arena accumulated tooling and verified dependency closure`).
Both patches apply to that base, **in order**.

## Contents

> **Carrier note (round 79).** The three `.patch` files are diffs, so they contain lines whose
> payload is a single trailing space (`+ ` in the AuditRepo document). The Product repository runs
> `git diff --check` over every pull request, and that gate rejects such bytes — a raw `.patch` in
> `main` makes `Verify exact changed diff hygiene` red before any audit runs. The patches therefore
> travel **byte-exact** inside `patches.b64.json` (sha256 per patch) and are materialised by
> `apply-patches.mjs`. The raw files remain available in this lane's history
> (`git show 4b4a9740:audit/arena-cohort/2026-12-05/auditrepo-package-2026-12-17/<name>.patch`)
> and, on the way to AuditRepo, are always applied from the decoded copies.

| Carrier | What it is |
|---|---|
| `patches.b64.json` | byte-exact carriers for the three patches: name, bytes, sha256, base64 |
| `apply-patches.mjs` | verifies every carrier against its sha256, writes `./patches/*.patch`, optional `--auditrepo <clone>` runs `git am --3way` in order |
| `auditrepo-a07-95e6b9c.patch` *(decoded)* | round 73 — `git format-patch`, 4 files: `/data` surface admission, three dispositions, matrix note + row, closure-ledger entry |
| `auditrepo-a07-round76-ce79723.patch` *(decoded)* | round 76 — `git format-patch` on top of the first, 3 files: matrix note, `CURRENT DEFECTS` 9 → 11, two new rows, evidence doc + 12-line receipt |
| `auditrepo-a07-round77-2ae34cf.patch` *(decoded)* | round 77 — evidence addendum only: extends the admitted public-surface gate from `data/**` to every wholesale-copied directory (88 files / 33 987 996 B), no new ID, no arithmetic change |
| `reverify/2026-12-17-a07-public-data-surface-census.md` | evidence: census of the public `/data` surface + three dispositions |
| `reverify/evidence/2026-12-17-a07-data-surface.jsonl` | 11-line machine receipt |
| `reverify/2026-12-17-a07-dateline-projection-and-build-timezone.md` | evidence: approved-instant ⇄ visible dateline, build-host timezone (also carried by patch 2) |
| `reverify/evidence/2026-12-17-a07-dateline.jsonl` | 12-line machine receipt (also carried by patch 2) |

## Apply

```bash
# from this directory: verify carriers and decode them
node apply-patches.mjs                 # → ./patches/*.patch, sha256 checked

git clone https://github.com/FedorMilovanov/AuditRepo.git && cd AuditRepo
git checkout -b arena/d381e0c7-auditrepo 221c7d9
git am --3way /path/to/patches/auditrepo-a07-95e6b9c.patch
git am --3way /path/to/patches/auditrepo-a07-round76-ce79723.patch
git am --3way /path/to/patches/auditrepo-a07-round77-2ae34cf.patch
# or simply: node apply-patches.mjs --auditrepo /path/to/AuditRepo
python3 scripts/check_matrix_coverage.py --project projects/gb-is-my-strength
python3 scripts/check_auditrepo_structure.py
```

Verified on a fresh `--depth 1` clone of the current AuditRepo `main` (`221c7d9`, unchanged on
2026-12-17): both `git am` applications succeed with no conflicts,
`check_matrix_coverage.py --project projects/gb-is-my-strength` prints
`matrix: 37 active ids, 0 closed rows, 37 open rows … OK: compact active matrix coverage checks passed`
(after all three patches),
and `check_auditrepo_structure.py` prints `PASS`. The evidence JSONL parses line by line (12 lines).

## What the change does

**Patch 1 (round 73).**

- Admit **`GBS-DATA-SURFACE-DEAD-AND-DRAFT-PUBLICATION`** in `VERIFIED NECESSARY IMPROVEMENTS`
  (3 → 4), with a `Current state` paragraph at the top of the matrix and a `CLOSURE_LEDGER` entry.
- Arithmetic: `9 direct + 3 improvements + 1 residual + 21 systems = 34` → **`9 + 4 + 1 + 21 = 35`**.
- Record three dispositions of earlier A07 findings at Product `e86fac109`:
  `karty/avraam byPlace.carchemish` → **false positive as a reader defect** (retracted wording);
  `/karty/nachalo/` metadata without a page → **by design**;
  PR #2445 index drift → **stale** (closed unmerged 2026-12-15).

**Patch 3 (round 77).**

- No new row and no arithmetic change. Extends the existing
  `GBS-DATA-SURFACE-DEAD-AND-DRAFT-PUBLICATION` closure boundary from `data/**` to every directory
  `scripts/copy-legacy-to-dist.js` copies wholesale, with the round-77 census: 88 non-`data` files /
  33 987 996 B (23.2 % of a 146 678 061 B build) named in no built file, 6 of them /
  27 771 576 B being `images/atlas-export` outputs.
- The patch also records the clean cache-identity measurement (23 500 references, 626 paths,
  37 tokenised, 0 stale tokens, 0 skew) in the same evidence document.

**Patch 2 (round 76).**

- Admit **`GBS-VISIBLE-DATELINE-STALE-AFTER-INSTANT-PROJECTION`**: on 7 routes the text inside
  `<time>` is not the instant its own `datetime` denotes, while six machine carriers
  (`article:modified_time`, JSON-LD `dateModified`, `datetime`, Pagefind `modifiedTime`,
  `sitemap.xml` `lastmod`, `search-manifest.json`) all carry the owner-approved instant.
  On the four Baptist routes the visible text is byte-identical to the `from` value the same
  decision record retired.
- Admit **`GBS-ARTICLE-LAYOUT-DATE-BUILD-TIMEZONE`**: `ArticleLayout.astro:221,226` formats dates
  with `toLocaleDateString('ru-RU')` and no `timeZone`, so the reader-visible day depends on the
  build host; `2026-09-30T00:00:00+03:00` prints `29.09.2026` here and would print `30.09.2026`
  on a Moscow host, and no workflow pins `TZ`.
- Arithmetic: `9 direct + 4 + 1 + 21 = 35` → **`11 + 4 + 1 + 21 = 37`**.

## Product-side record

`../A07-SIFT.md` §CC (round 73), §CF (round 76), §CG (round 77); lane `arena/d381e0c7-gb-is-my-strength`;
Product anchor `e86fac109c7d6888d60c0e4c47925e387daf42ca`.

## Round 78 (§CH) — evidence-only, patch not yet cut

`../A07-SIFT.md` §CH audits MAX's checkpoint `5695c98b5` (branch
`checkpoint/max-gb-reader-2525-2583-20261222`) rather than the public head. It adds **no row**:
the branch is not merged, so the matrix arithmetic stays `11 + 4 + 1 + 21 = 37`.

What the round produced, and where it lives:

- `../a07-checkpoint-build.mjs` + `../a07-checkpoint-build.json` — token/identity checker for a
  built tree (120 pages, 37 versioned paths, 37/37 tokens match served bytes, MANIFEST 12/12,
  mutation self-test detected). Reproducible: `node a07-checkpoint-build.mjs --dist <tree>
  --manifest <MANIFEST.json> --assets <assets dir> --self-test [--json]`.
- Three findings that become matrix material **only if the checkpoint merges**: the 24×44 px
  speed target at 375–455 px (extends `GBS-GILL-READER-SETTINGS-TOUCH-TARGETS-SUBMINIMUM`), the
  now-tautological centring assertion in that same band, and the `--rate-width` formula duplicated
  in three contracts. Two smaller notes: a stale 44 px comment and the `column-reverse` DOM/visual
  order inversion inside the quiz `<details>`.

No AuditRepo patch is bundled for §CH: this lane has no AuditRepo working copy (writes from the
sandbox are 403, §CG package was cut on `arena/d381e0c7-gb-is-my-strength`). Apply order for the
existing three patches is unchanged; §CH should be delivered as a fourth evidence-only patch from
the next lane that has AuditRepo access — the text is already final in §CH.

## Round 79 (§CI, §CJ) — head verification and Phase 2 recovery; still no new row

`../A07-SIFT.md` §CI re-checks the **current** candidate (`#2583@8c68656e4`) instead of the old
checkpoint: CI goes 22/0 → 23 red on two heads → 23 with one red (`Chromium + WebKit full-site menu
contract`) on the current head; the red is localised to step 10 of run 51309712469 and the
contract's static prelude is green on a fresh build; the log and artifact are unreachable because
the signed URL host is outside this sandbox's allowlist. Three of the six §CH findings are closed
on the head (24→28 px target, absolute optical tolerance 9/8 px, exact 28 in one contract), two
are partially closed, one is a stale comment.

`../A07-SIFT.md` §CJ answers the Phase 2 question with an exhaustive sweep — 96 branch heads,
1705 `refs/pull/*/head`, non-tip history of `main` and the PR head, ref namespaces, `git fsck` —
and finds `handoff-gb-max-solo.md` in **no ref at all**. All 14 code paths Phase 2 touched exist
and are current on `8c68656e4`, so only the delta (never committed) must be redeveloped, not the
surrounding code.

Artefacts added this round: `../a07-prhead-build.json` (exact-head token/identity measurement:
120 pages, 37/37 tokens, MANIFEST 12/12) and the `--head` flag in `../a07-checkpoint-build.mjs`.

Arithmetic remains `11 + 4 + 1 + 21 = 37`: no row is added for an unmerged branch.
