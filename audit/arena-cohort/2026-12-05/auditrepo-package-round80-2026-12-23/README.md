# AuditRepo package — A07 round 80, 2026-12-23 (ready, not delivered)

`git push` в `FedorMilovanov/AuditRepo` по-прежнему `403 Permission denied` (проверено 2026-12-23, `git push --dry-run`). Набор изменений едет носителем.

## База

`FedorMilovanov/AuditRepo` `main` = **`ce2cacd`** («Merge pull request #788 from FedorMilovanov/arena/8533aa13-auditrepo»).

## Что внутри

| путь в AuditRepo | что это |
| --- | --- |
| `projects/gb-is-my-strength/incoming/arena-31ad8897/2026-12-23/REPORT.md` | отчёт раунда: браузерный гейт, локализация #2583, донор W37 и его регрессия на реальном маршруте |
| `.../evidence/browser-gate-2026-12-23.json` | версии, команды, пробы WebKit/Firefox, локальные и hosted-прогоны |
| `.../evidence/w37-focus-epoch-original.json` | 8 сценариев на исходном runtime (`b0c7067e…`), 6/8 |
| `.../evidence/w37-focus-epoch-patched.json` | те же сценарии на доноре (`e62fcbf4…`), 8/8 |
| `.../evidence/w37-focus-epoch-harness.mjs` | harness, которым получены оба JSON |
| `.../evidence/w37-real-route-probe.mjs` | пробник на `/articles/kod-da-vinchi/`: подмена только `dist/js/site-utils.js`, трасса `focusin/focusout` |
| `.../evidence/w37-real-route-results.json` | результаты: `Tab` / `Shift+Tab` / `Escape`, исходный против донора |

Носитель: `round80.b64.json` (`form: a07-patch-carrier/1`) — **45 804 B**, sha256 `ed5e835178692fc7…`.

Пакет включает §CM: на реальном маршруте донор W37 **регрессирует** `Tab`-закрытие вложенного меню экспорта (исходный PASS 1568/1568 и sham-контроль PASS, донор FAIL ×2), поэтому вывод отчёта — «принимать как есть нельзя», а не «донор готов».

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
| декодирование носителя | `OK`, 45 804 B, sha256 совпадает |
| `git am` на свежем клоне `ce2cacd` | без конфликтов, 7 файлов, `git status` чист |
| `check_auditrepo_structure.py` в клоне доставки | `AUDITREPO STRUCTURE CHECK: PASS` |
| `check_matrix_coverage.py --project projects/gb-is-my-strength` | `… OK: compact active matrix coverage checks passed` |

Новых defect-ID не вводится: арифметика матрицы не менялась (56 active → 56).

Product-источник этого пакета — `main` `566ef39e2` (PR #2587 + #2588): §CL, §CM и каталог `w37/` там уже лежат.
