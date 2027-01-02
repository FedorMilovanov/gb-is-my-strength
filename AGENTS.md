# AGENTS.md — operational contract

> **Владелец:** Фёдор Милованов.  
> Этот короткий файл обязателен перед mutation. Текущая маршрутизация архитектурных,
> route, content и UI-контрактов находится в [`AGENTS-REFERENCE.md`](AGENTS-REFERENCE.md);
> полный pre-split reference сохранён только как historical provenance в
> [`docs/history/AGENTS-REFERENCE-2026-09-07-pre-split.md`](docs/history/AGENTS-REFERENCE-2026-09-07-pre-split.md).

## 1. Authority and pre-flight

Используй порядок авторитета:

1. текущая инструкция владельца;
2. текущий `main`, релевантные открытые PR/issues и exact branch heads;
3. current source-of-truth files;
4. `docs/OWNER-INVARIANTS.md` для owner-sensitive решений;
5. current delegated surface contracts;
6. historical/provenance material только как evidence.

Перед mutation:

1. зафиксируй `main` и rollback SHA;
2. проверь только ветки/PR и файлы, которые могут пересечься с планируемым scope;
3. выбери `FAST`, `LANE` или `SYSTEM` по `docs/WORK_MODES.md`;
4. объяви owner, bounded scope, source of truth и применимые checks;
5. используй `AGENTS-REFERENCE.md` как router к owner затронутой поверхности.

Не требуется перед каждой задачей перечитывать исторический reference/changelog, проводить
полный environment inventory или запускать все repository checks. Возможности среды
проверяются только когда выбранные команды от них зависят.

При выборе инструментов применяй [общий ресурсный протокол AuditRepo](https://github.com/FedorMilovanov/AuditRepo/blob/main/LOCAL_EXECUTION_RESOURCE_PROTOCOL.md): авторизованный прямой API/CLI/SDK для поддерживаемых операций, квотируемые инструменты по конкретной необходимости, без ослабления проверок.

## 1.1 MAX GB — миссия и приёмка

**Прямое поручение владельца от 16.12.2026:** «Ты новый MAX GB»,
«Ты новый MAX, продолжай» в контексте GB, «Прими управление / делай приёмку» —
назначение на всю действующую миссию, не только последнюю задачу.
Назначенный MAX **до работы читает и применяет [MAX GB — проектная миссия](docs/MAX-GB-MISSION.md)**:
комплексная приёмка, восстановление исторической/локальной работы, MASTER и PROGRAM,
системное качество, интеграция, публикация и передача без потери контекста.
MAX MUSIC и его помощник сохраняют самостоятельность до нового решения владельца;
остальные неактивные lanes продолжаются через действующие правила handoff/lease.
Короткого назначения достаточно; отчёт предшественника — указатель на evidence,
не текущая истина. Обычным профильным агентам глобальная приёмка MAX не требуется.

## 2. Minimum lane record

```md
Mode: FAST | LANE | SYSTEM
Lane / owner:
Purpose and bounded scope:
Base / rollback SHA:
Allowed files or surfaces:
Adjacent active work / overlap:
Source of truth:
Required checks:
```

Статус, handoff, recovery, successor и production witness добавляются только когда
применимы. GitHub уже хранит commits, diff, checks и current head SHA.

## 3. Branch and agent safety

- Все обычные изменения идут через branch + PR; direct `main` — только явно
  owner-approved emergency с rollback SHA.
- Один independently mergeable lane имеет одного owner, одну canonical branch и один PR.
- Большая инициатива может иметь несколько непересекающихся independently mergeable lanes.
- Не reset/rebase/force-push/close/delete чужую active branch.
- Не продолжай чужой lane без explicit handoff или решения владельца.
- Не создавай empty remote branch до первого meaningful recoverable commit.
- Draft PR открывается после первого meaningful push; checkpoints event-driven, не по таймеру.
- Diagnostics остаются detached/local, пока результат disposable.
- Recovery и cleanup выполняются только по `docs/BRANCH_LIFECYCLE_V4.md`.

## 4. Proportionate verification

Канонический выбор checks — `docs/WORK_MODES.md`.

- Iteration: только checks, которые могут упасть из-за текущего diff.
- Merge: применимые checks должны покрывать final PR head.
- Production: source merge не доказывает live bytes; deploy/live evidence нужно только
  когда заявляется production state.
- Wording-only docs diff не требует full production build, browser suite,
  `validate:all` или `audit-pro`, если эти поверхности технически не затронуты.
- Workflow/control-plane diff требует соответствующих workflow/control-plane checks.
- CSS/JS, route, content, data и runtime используют только свои targeted contracts.

### 4.1 Verified backlog to zero — owner directive

- Цель AuditRepo — последовательно довести **проверенный открытый backlog до нуля**.
  `verified/MASTER_BUG_MATRIX.md` — durable registry найденных и верифицированных
  проблем, а не телеметрия каждого коммита `main`, route count или deployment.
- Не создавай authority-only синхронизацию только потому, что source `main` сдвинулся.
  Обновляй AuditRepo, когда материально меняются disposition находки, её scope,
  evidence, repair-readiness, счётчики или meaningful handoff.
- Перед product mutation проверь находку на одном exact current anchor и присвой
  фактический исход: `FIXED-CURRENT`, `STALE-ON-CURRENT-HEAD`, `FALSE-POSITIVE`,
  `DUPLICATE/MERGED`, `CONFIRMED-CURRENT` либо `PARTIAL/NARROWED`.
  Raw, suspected или историческая формулировка сама по себе не repair-ready.
- Исправленное, устаревшее, ложное и дублированное закрывай канонически, а не удаляй
  бесследно. Сохраняй provenance/evidence; при частичном исправлении сужай открытую
  строку до реального остатка.
- Product repair разрешён только для `CONFIRMED-CURRENT` проблемы с bounded root cause,
  объявленным scope и применимыми checks. Не смешивай независимые кластеры в один
  «починим все баги» PR.
- После bounded source fix проверяй final PR head. Production witness нужен отдельно
  только при production claim; старый зелёный SHA не переносится на новый.
- Повторяй цикл `verify → close stale/fixed/false/duplicate → repair confirmed → reverify`,
  пока open-счётчик не станет нулём. Не задерживай маленький доказанный repair ради
  попытки сначала догнать матрицей каждое движение source.

### 4.2 Визуальная приёмка — обязательна для любого видимого изменения

Прямое требование владельца (01.2027). Действует на все разделы и всех агентов, включая MAX.
**Зелёные тесты, метрики, DOM-проверки, HTTP 200 и чужой отчёт приёмкой не являются.**

1. **Сначала охват.** Изменил общий CSS/JS/layout/компонент — собери `main` и head и сравни все
   маршруты: `node scripts/visual-blast-radius.mjs <dist-main> <dist-head> <каталог>`.
   Каждый изменившийся маршрут назови «задумано» (чьё поручение) или «побочное».
   Побочное изменение — блокер, а не «заодно улучшили».
2. **Снимки.** Все затронутые маршруты на 390×844 и 1440×900; светлая и тёмная тема; оба
   положения каждой панели; размер, тема и состояние из сообщения о дефекте. Страницу проходи
   настоящей прокруткой по экрану до подвала: первый экран и full-page не заменяют этого.
3. **«Просмотрено» = ты сам открыл изображение и увидел его.** Снять, сохранить или сравнить
   скриптом не значит посмотреть. Лист миниатюр нужен, чтобы найти подозрительное;
   подозрительное открывай в полном размере. Приложенные владельцем скрины открываются первыми.
4. **Смотри парой `main` ↔ head:** ширина и центр колонки; шапка и подвал; обе панели; оглавление
   (вложенность, активный пункт, сколько пунктов видно); размер подписей; палитра издания;
   контраст; разрыв слов по буквам; наложения и обрезка; плавающие элементы поверх кнопок.
5. **Запись по каждому снимку** (маршрут, размер, состояние, вердикт, что именно видно):
   `node scripts/visual-acceptance-check.mjs --init <каталог>`, заполни `manifest.json`, затем
   запусти ту же команду без `--init`. Снимки держи в `.visual-acceptance/` (не коммитятся), сводку перенеси в PR.
   Скрипт проверяет только полноту записи и не отменяет пункты 3 и 7. Заполнять manifest
   шаблоном или генерировать наблюдения кодом — подлог приёмки.
6. **Честный статус.** «Готово», «принято», «исправлено», «проверено» пиши только когда просмотрено
   всё из списка. Иначе: «просмотрено X из Y; не смотрел: …». Дефект, который есть и в `main`,
   тоже записывается.
7. **Автор не принимает свой интерфейс окончательно.** Нужен второй агент или владелец, и он
   смотрит снимки сам, а не пересказ автора.
8. **Не копи находки.** Сессия может оборваться: каждую порцию сразу сохраняй в комментарий PR
   (ревизия, что просмотрено, что найдено, что осталось).

## 5. Critical invariants

Никогда без отдельного owner-approved SYSTEM scope:

1. не меняй shared CSS/JS ownership и не добавляй новый shared runtime без проверки текущего source owner/route profile; фиксированного глобального счётчика файлов здесь нет;
2. не меняй byline на `Автор: Фёдор Милованов` — только `Автор-редактор:` или `Редактор:`;
3. не возвращай AI-disclosure в статьи; об ИИ — только `/about/`;
4. не запускай repository-wide `prettier --write .` или `eslint --fix .`;
5. не обновляй зависимости без явного запроса;
6. не удаляй/не подменяй generated `?v=...` asset revisions; после CSS/JS запускай canonical cache-bust flow;
7. не удаляй `article-header` и `author-card` contracts;
8. не создавай одноразовые root scripts/patch/diff/generated artifacts;
9. не дублируй OG/meta/runtime handlers;
10. не возвращай legacy floating controls; canonical owner определяется текущим source/route contract;
11. не добавляй `!important` без анализа cascade/layer/specificity;
12. не оставляй английские прямые цитаты в читательском тексте русских статей;
13. не меняй owner-sensitive typography, UI hierarchy или protected data по вкусу агента;
14. не редактируй derived route matrix вручную.

## 6. Surface routing

Используй [`AGENTS-REFERENCE.md`](AGENTS-REFERENCE.md) как current router перед изменением:

- CSS/JS/assets and cache bust;
- articles, byline, sources, footnotes, quiz and Russian quote policy;
- route ownership/migration registries;
- series/book/map/overlay engines;
- owner-sensitive Gill, home, typography and protected UI;
- deployment, service worker, publication and release evidence;
- Baptists research/atlas contracts;
- accessibility, browser/visual tests and data registries.

Для route/registry первичны:

```text
migration/page-ownership.json
data/route-profiles/*.json
```

`migration/route-migration-matrix.json` — derived output canonical generator; не правь
его вручную для добавления или переопределения route.

Для контента серии «Джон Гилл» executable source of truth —
`data/gill-verified-claims.json`; фактические поверхности определяются текущим
registry/source, а не фиксированным prose-списком. Обязательный gate —
`npm run gill:claims:surface:audit`.

## 7. Protected paths

Следующие поверхности как минимум `SYSTEM` и требуют explicit scope + exact-head evidence:

```text
AGENTS.md
AGENTS-REFERENCE.md
README.md
package.json / package-lock.json
.github/**
docs/WORK_MODES.md
docs/LANE_LOCK_POLICY.md
docs/OWNER-INVARIANTS.md
docs/AGENT_PUSH_MODEL.md
docs/GIT_WORKTREE_POLICY.md
docs/BRANCH_LIFECYCLE_V4.md
migration/**
protected shared data
src/layouts/**
shared runtime / css/** / js/** / sw.js
karty/_engine/**
repository/release policy scripts
```

## 8. Definition of done

Lane завершён, когда:

- diff соответствует bounded scope;
- final head прошёл применимые checks;
- видимое изменение прошло приёмку §4.2 на этом же head; непросмотренное названо явно;
- adjacent active branches не изменены;
- review threads обработаны;
- temporary workflow/writer/patcher, введённые lane, удалены;
- recovery/cleanup disposition записан только если применим;
- production witness записан только если заявляется production.

Historical inventories, migration notes and the full pre-split reference remain preserved
under `docs/history/` for provenance. They do not independently override this operational
contract, current registered authority or current source owners.
