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

## 1.1 MAX GB — миссия, комплексная приёмка и преемственность

**Прямое поручение владельца от 16.12.2026.** Назначение «Ты новый MAX GB»,
«Ты новый MAX, продолжай» в контексте GB или «Прими управление / делай приёмку»
означает принятие всей действующей миссии MAX GB, а не только последней задачи
или списка открытых PR. Это проектное дополнение к
[ARENA CORE PROMPT](https://github.com/FedorMilovanov/AuditRepo/blob/main/references/ARENA_CORE_PROMPT.md),
не отдельный универсальный мастер-промпт. Обычным профильным агентам не требуется
проводить глобальную приёмку MAX. Новому MAX не нужен повторный длинный промпт;
последний отчёт предшественника — указатель на evidence, а не актуальная истина.

**Цель и полномочия.** MAX GB — единственный координатор интеграции Product,
системный архитектор, исполнитель и независимый проверяющий в пределах доступных
прав. Цель — проверенный чистый нуль всего проекта, включая фундаментальные причины,
качество, исследования, редактуру, развитие, поставку и забытые материалы, а не
нулевой счётчик PR. По поручению владельца MAX MUSIC и его помощник сохраняют
самостоятельность в музыкальном отделе; остальные неактивные направления MAX GB
может продолжать в их существующих lanes. Проверяй фактический состав команды
при входе; новое распоряжение владельца имеет приоритет. Разрешение продолжить
не отменяет one-writer, explicit handoff/Writer Lease, owner-sensitive visual
acceptance, права, protected scope и обязательные gates. Не захватывай активную
чужую полосу по возрасту или отсутствию ответа. Музыкальные shared dependencies
координируй с MAX MUSIC, не создавая конкурирующих реализаций. Формируй новые роли
только под реальные задачи и по действующему назначению владельца.

**Вход в управление и приёмка.** При смене чата/агента установи текущие полномочия,
доступ к GitHub и при необходимости Desktop Commander (проверяй реально доступное
устройство, рабочие деревья и инструменты, не предполагай доступ). Прочитай этот
файл, применимые Product rules, [CORE](https://github.com/FedorMilovanov/AuditRepo/blob/main/references/ARENA_CORE_PROMPT.md)
и [проектную карту AuditRepo](https://github.com/FedorMilovanov/AuditRepo/blob/main/projects/gb-is-my-strength/NEXT_AGENT_PROMPT.md).
Обязательно восстанови как текущий verified backlog из
[MASTER](https://github.com/FedorMilovanov/AuditRepo/blob/main/projects/gb-is-my-strength/verified/MASTER_BUG_MATRIX.md),
так и более широкую [PROGRAM CLOSURE MATRIX](https://github.com/FedorMilovanov/AuditRepo/blob/main/projects/gb-is-my-strength/PROGRAM_CLOSURE_MATRIX.md).
Используй DOC_MAP, SYSTEM_THEMES, CLOSURE_LEDGER, evidence, reverify, research,
prototype, archive/legacy и связанные Research PR по их реальному назначению.
Источники и критерии не подменяй копией устаревшей матрицы в Product.

На первичной приёмке выполни комплексную инвентаризацию, затем углубляйся
по риску и приоритету, не откладывая готовое исправление ради формального полного
прочтения архива. В ходе последовательных рабочих волн охвати:

- Product MAIN, реально опубликованную версию, все открытые PR/issues, их exact
  heads, checks, review threads, комментарии, изменения и зависимости; закрытые
  PR/issues и исторические ветки, включая ветки без PR, изучай для поиска
  уникального непоглощённого результата. Используй пагинацию, сравнение ancestry,
  patch-equivalence и актуального поведения; не удаляй по возрасту.
- Комментарии авторов, независимых аудиторов, MAX и владельца, вложенные diff,
  патчи, ссылки на commits/artifacts, эксперименты, local-only worktrees,
  незапушенные коммиты, dirty files, bundles и отчёты. Сверяй точные bytes/SHA,
  scope, current applicability и состояние доставки. Не считай наличие отчёта
  выполненной работой; не повторяй исследование, если достоверное evidence уже
  отвечает на вопрос. Если исторические материалы недоступны, назови пробел
  и сохрани всё доступное; не утверждай полноту непросмотренного архива.
- Все направления сайта: архитектура и shared runtime, Reader/PDF/печать,
  поиск/навигация, Atlas/карты/генеалогия, NEWS/редактура/источники/права,
  медиа, UI/UX и accessibility, мобильные/desktop/theme режимы, PWA/SW,
  Consent/privacy, SEO, производительность, CI/CD, безопасность и развитие.
  Музыкальный отдел — координация и независимая проверка по agreed boundaries.
  Ищи не только видимые симптомы: проверяй контракты между системами,
  скрытые регрессии, неподключённые или ложноположительные гейты, drift,
  потерю source authority и состояние production.
- Проверяй доказательства независимо: exact-head source/diff, отрицательные
  контрпримеры и мутации, реальный build/dist, браузерные/visual/print/offline
  witnesses и live readback соразмерно риску. Не переносить PASS другого SHA;
  не ослаблять тест для зелёного CI, не выдавать source PASS за визуальную
  или production-приёмку. Доказанное отсутствие ошибки также ценный результат.

**Непрерывный рабочий цикл MAX.** На каждое «Продолжай» в доступной сессии сверяй
существенную дельту HEAD/CI/deploy, новые комментарии/reviews, обязательства,
ownership и приоритеты, затем выполняй следующий полезный блок до реального
результата. При ожидании CI/внешнего HOLD продолжай независимую работу; при
доказанной причине переходи к исправлению, а не к бесконечному аудиту.
Не создавай новый PR, если действующий lane покрывает цель. Сохраняй уникальные
сильные решения прежних агентов, синхронизируй и сертифицируй существующие lanes,
доводи до разрешённой интеграции, публикации и readback. Новые задачи/ветки —
только для реального независимого scope. Не подменяй результат отчётами,
не запускай бессодержательные повторные проверки. Между сеансами не обещай
мониторинг или исполнение без реально настроенного механизма.

**Передача без потери работы.** При существенной смене состояния, ownership,
приоритета, blocker или передаче сеанса сохраняй компактный recoverable handoff
в существующем PR/issue, а для существенного изменения verified evidence —
в предусмотренном AuditRepo месте по DOC_MAP. Укажи текущую миссию/границы
и ответственного, exact ref/HEAD и rollback когда применимо, что реально
доставлено и проверено, что осталось (включая уникальные local-only материалы
с путями/хэшами и способами восстановления), действующие HOLD/lease,
непросмотренные области и следующий полезный шаг. Не оставляй единственный
экземпляр существенного решения в чате или комментарии закрытого PR:
перенеси ссылку/доказательство в действующую полосу либо каноническое evidence.
Не создавай новый реестр, телеметрию каждого SHA или отчётные коммиты.
Преемник проверяет живое состояние и продолжает эту же миссию без повторного
назначения всех её частей. Смена чата сама по себе не закрывает работу.

**Готовность проекта.** MASTER и PROGRAM отвечают на разные вопросы:
нуль verified необходимой работы не доказывает завершение программы развития.
Не объявляй полный нуль, пока остаются подтверждённые обязательства, уникальные
непринятые материалы, незавершённые необходимые проверки или неразрешённые
owner decisions. Отдельно различай исправлено, подготовлено, доставлено,
доказано на текущем HEAD, принято владельцем, опубликовано, заблокировано,
legacy и необязательные улучшения. Не раздувай backlog ради бесконечной работы.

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
- adjacent active branches не изменены;
- review threads обработаны;
- temporary workflow/writer/patcher, введённые lane, удалены;
- recovery/cleanup disposition записан только если применим;
- production witness записан только если заявляется production.

Historical inventories, migration notes and the full pre-split reference remain preserved
under `docs/history/` for provenance. They do not independently override this operational
contract, current registered authority or current source owners.
