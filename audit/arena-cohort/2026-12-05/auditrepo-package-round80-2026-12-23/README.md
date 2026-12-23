# AuditRepo package — A07 round 80, 2026-12-23 (ready, not delivered)

`git push` в `FedorMilovanov/AuditRepo` по-прежнему `403 Permission denied` (проверено 2026-12-23, `git push --dry-run`). Поэтому набор изменений едет носителем.

## База

`FedorMilovanov/AuditRepo` `main` = **`ce2cacd`** («Merge pull request #788 from FedorMilovanov/arena/8533aa13-auditrepo»).

## Что внутри

| путь в AuditRepo | что это |
| --- | --- |
| `projects/gb-is-my-strength/incoming/arena-31ad8897/2026-12-23/REPORT.md` | отчёт раунда: браузерный гейт, локализация #2583, донор W37 |
| `.../2026-12-23/evidence/browser-gate-2026-12-23.json` | версии, команды, результаты проб WebKit/Firefox, локальные и hosted-прогоны |
| `.../2026-12-23/evidence/w37-focus-epoch-original.json` | 8 сценариев на исходном runtime (`b0c7067e…`), 6/8 |
| `.../2026-12-23/evidence/w37-focus-epoch-patched.json` | те же сценарии на доноре (`e62fcbf4…`), 8/8 |
| `.../2026-12-23/evidence/w37-focus-epoch-harness.mjs` | harness, которым получены оба JSON |

Носитель: `round80.b64.json` (`form: a07-patch-carrier/1`) — **34 100 B**, sha256 `3ba3b0fb1c6c864e…`. В диффе есть строка, payload которой — один пробел, поэтому `.patch` в дерево Product не кладётся (`git diff --check`).

## Применить

```bash
node ../auditrepo-package-2026-12-17/apply-patches.mjs \
  --carrier round80.b64.json --out /tmp/round80      # -> /tmp/round80/0001-…patch, sha256 проверен

git clone https://github.com/FedorMilovanov/AuditRepo.git && cd AuditRepo
git checkout -b arena/31ad8897-auditrepo ce2cacd
git am /tmp/round80/0001-*.patch
python3 scripts/check_auditrepo_structure.py
python3 scripts/check_matrix_coverage.py --project projects/gb-is-my-strength
```

## Проверено локально

| проверка | результат |
| --- | --- |
| `check_auditrepo_structure.py` | `AUDITREPO STRUCTURE CHECK: PASS` |
| `check_matrix_coverage.py --project projects/gb-is-my-strength` | `matrix: 56 active ids, 0 closed rows, 56 open rows … OK` |
| применение на свежем клоне `ce2cacd` | `git am` без конфликтов, 5 файлов, `git status` чист после |
| `git diff --check` в AuditRepo-коммите | одна строка с trailing space внутри `.mjs`-фикстура — принята AuditRepo (там нет такого гейта), в Product не переносится |

Новых defect-ID не вводится: раунд не меняет арифметику матрицы (56 active → 56).
