# AuditRepo package — A07, 2026-12-17 (ready, not delivered)

This directory is a complete, verified AuditRepo change set that could **not** be pushed:
this sandbox token has no write access to `FedorMilovanov/AuditRepo`
(`git push` → `403 Permission … denied`; `POST /git/refs` → `403 Resource not accessible by integration`).
`GET` works, so the package was built against the real current `main`.

## Base

`FedorMilovanov/AuditRepo` `main` at **`221c7d9`** (`Merge PR #762: Arena accumulated tooling and verified dependency closure`).
The patch applies to that base only.

## Contents

| File | What it is |
|---|---|
| `auditrepo-a07-95e6b9c.patch` | `git format-patch` of the whole change set (4 files) |
| `reverify/2026-12-17-a07-public-data-surface-census.md` | evidence: census of the public `/data` surface + three dispositions |
| `reverify/evidence/2026-12-17-a07-data-surface.jsonl` | 11-line machine receipt |

## Apply

```bash
git clone https://github.com/FedorMilovanov/AuditRepo.git && cd AuditRepo
git checkout -b arena/d381e0c7-auditrepo 221c7d9
git am /path/to/auditrepo-a07-95e6b9c.patch
python3 scripts/check_matrix_coverage.py --project projects/gb-is-my-strength
python3 scripts/check_auditrepo_structure.py
```

Verified on a fresh `--depth 1` clone of the current AuditRepo `main` (`221c7d9`, unchanged on
2026-12-17): `git am` applies with no conflicts, `check_matrix_coverage.py --project
projects/gb-is-my-strength` prints `matrix: 35 active ids … OK: compact active matrix coverage checks
passed`, and `check_auditrepo_structure.py` prints `PASS`.

## What the change does

- Admit **`GBS-DATA-SURFACE-DEAD-AND-DRAFT-PUBLICATION`** in `VERIFIED NECESSARY IMPROVEMENTS`
  (3 → 4), with a `Current state` paragraph at the top of the matrix and a `CLOSURE_LEDGER` entry.
- Arithmetic: `9 direct + 3 improvements + 1 residual + 21 systems = 34` → **`9 + 4 + 1 + 21 = 35`**.
- Record three dispositions of earlier A07 findings at Product `e86fac109`:
  `karty/avraam byPlace.carchemish` → **false positive as a reader defect** (retracted wording);
  `/karty/nachalo/` metadata without a page → **by design**;
  PR #2445 index drift → **stale** (closed unmerged 2026-12-15).

## Product-side record

`../A07-SIFT.md` §CC; lane `arena/d381e0c7-gb-is-my-strength`; Product anchor
`e86fac109c7d6888d60c0e4c47925e387daf42ca`.
