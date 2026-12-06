# Сдача лейна `arena/3149e1ed-gb-is-my-strength`

**Дата сдачи:** 2026-12-06 · **Ветка:** `arena/3149e1ed-gb-is-my-strength`
**Финальный head:** `3165dedfc6addc695b97a0b7a3b9f0b0327a7e90`
**PR:** #2474 · **main на момент сдачи:** `cca84826955a296654cb5d4dcbe00e80a8c0e301`

---

## 1. Принятое распоряжение

`main` `b84dafe` — «make assigned lanes autonomous through merge» (#2472).
Прочитаны `AGENTS.md`, `docs/WORK_MODES.md`, `docs/LANE_LOCK_POLICY.md`,
`docs/BRANCH_LIFECYCLE_V4.md` §9, `docs/GIT_WORKTREE_POLICY.md`,
`docs/GENEALOGY-DEVELOPMENT.md`.

## 2. Ветки генеалогии — НЕ приняты, причина техническая

Запрошено «принять назначенные ветки генеалогии». Передачи нет:

| PR | ветка | владелец |
|---|---|---|
| #2450 | `lane/genealogy-marriage-evidence-20261205` | другой лейн |
| #2447 | `lane/genealogy-reviewed-maternal-topology-20261205` | другой лейн |
| #2456 | `arena/c06570c0-gb-is-my-strength` | другой лейн |
| #2452 / #2444 / #2443 | `lane/genealogy-*` | другие лейны |

- записи о передаче в репозитории нет: `git grep 3149e1ed origin/main` — пусто;
- `LANE_LOCK_POLICY` §3 п.3–4 и `GIT_WORKTREE_POLICY` §"Arena-assigned branch
  rule" запрещают работать в чужой активной ветке и создавать дубликаты;
- создание дублирующих веток запрещено и распоряжением, и политикой.

Работа в них не начиналась. По каждому из трёх PR, где у меня есть готовый
проверенный патч, он опубликован **комментарием внутри самого PR** — это
единственная форма доставки, не нарушающая политику хранения `.patch`.

## 3. Что реально сделано (реализация, не исследование)

1. **Ветка обновлена и приведена к текущему main** — слияние `cca8482` чистое.
2. **PR #2474 создан** — впервые запустил CI на этом лейне.
3. **Четыре CI-провала разобраны и три устранены по-настоящему:**

| провал | причина | действие |
|---|---|---|
| Metadata SSOT | сохранённые `.patch` / whitespace | диффы убраны из дерева; `.gitattributes` не ослаблен |
| Source Authority | Node 22.22.3 против пина ≥22.23.4 | точная 22.23.4 из npm; `validate:static-publication:light` exit 0 |
| Deploy Candidate | та же причина | то же исправление |
| Shared Files Guard | **чужая коллизия** | не обходится — см. §4 |

## 4. Единственный незакрытый блокер (не мой)

`Shared Files Guard` блокирует PR: **#2466** (draft, открыт раньше, номер меньше)
правит тот же файл `.github/workflows/map-keyboard-contract.yml`.
По `LANE_LOCK_POLICY` §3 приоритет у меньшего номера PR.

Проверено, а не предположено: изменения #2466 накладываются на мою ветку
`git apply --3way` **чисто**, после чего все три контракта зелёные. То есть
коллизия семантически совместима, но правило блокирует, и обходить защиту
запрещено.

**Требуемое действие владельца:** смержить #2466 либо подтвердить снятие
пересечения по этому файлу. После этого PR #2474 доводится до мержа по §9.2
без дополнительных разрешений.

## 5. Проверки на финальном head `3165dedfc`

Выполнены с репозиторным Node 22.23.4:

```
map-engine-version-sync-contract.mjs        0
workflow-matrix-integrity-contract.mjs      0
genealogy-g01-g02-composition-contract.mjs  1   (rahab/salmon присутствует на main — ожидаемо)
check-workflows.js                          0
audit-pro.js                                0
guard-shared-files.js                       0
git diff --check origin/main HEAD           0 нарушений
```

CI на `3165dedfc`: **6 success** (Document Authority, Metadata & IndexNow,
Metadata SSOT, Secret scanning, Source Authority, Node Toolchain),
**1 failure** (Shared Files Guard — §4), остальные в очереди/в процессе.

## 6. Что сдаётся как результат

Три контракта, dependency-free, подключённые в CI:

- `scripts/map-engine-version-sync-contract.mjs`
- `scripts/workflow-matrix-integrity-contract.mjs`
- `scripts/genealogy-g01-g02-composition-contract.mjs`

Плюс проверенные находки по чужим лейнам, переданные владельцам:

- #2454 — 8 дрейфов версии, патч в комментарии;
- #2456 — собственный гейт падает на собственном head, патч не нужен, нужен порядок мержа;
- #2447 — три протухших счётчика, патч в комментарии.

## 7. Честные ограничения

- Браузерные проверки не запускались: Chromium в песочнице не скачивается.
- `g01-g02` контракт красный на main намеренно — он ловит реальное противоречие
  Рахав/Салмон, которое исправляет #2450.
- Сборка требует Node ≥22.23.4; в песочнице по умолчанию 22.22.3. Все
  приведённые результаты получены с точной версией 22.23.4.
- За сессию песочница трижды переклонировала репозиторий; работа восстановлена
  из запушенной ветки, force-push не применялся.
