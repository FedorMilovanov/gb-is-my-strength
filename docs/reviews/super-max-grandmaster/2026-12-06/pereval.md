# Кандидат «Перевал» — передача результатов

- Идентификатор: `pereval` (позывной «Перевал»).
- Среда исполнения: Arena.ai Agent Mode; идентификатор обслуживающей модели не раскрывается.
- Исходный SHA: `3f8f9d9d091c2ecb4b19b3f9bef77004a14c74bb`.
- Проверенный HEAD Product: `3f8f9d9d091c2ecb4b19b3f9bef77004a14c74bb` (снимок от 2026-12-05 около 23:09 UTC).
- Локальная рабочая ветка сессии: `arena/9dd33049-gb-is-my-strength`.

## Точные исходные якоря и CI

- Genealogy: `data/genealogy/genealogy.json:1691,1714,1934,1957`; `scripts/genealogy-build/lib/publishable-projection.mjs:23,190–195,227–267,271–310`; `src/components/genealogy/publishableAdapter.mjs:13–18,97–180`; `src/pages/rodosloviye/index.astro:10–35`.
- Search: минифицированный `js/search.js:1`, функции `N`, `$`, `__gbExactScriptureReference`, `__gbFlushScriptureIndex`, `__gbLoadScriptureIndex`; `data/bible/books.json`; `src/lib/bible-reference-core.mjs:62–125`; `data/scripture-search-index.json`.
- Atlas: `scripts/atlas-build-sheet.js:37–44`; `scripts/lib/sheet-engine.js:493,582–606`; `scripts/atlas-export-sheet.js:51`; `src/components/karty/ishod/IshodMap.astro:67,118–138`; `karty/ishod/pihahiroth-authority.json:12–13,28`.
- Reader/FAQ cycle: failed exact-head #2451 [run 47576442279, job 145850801547](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47576442279/job/145850801547); #2464 collision [run 47571951678, job 145836577075](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47571951678/job/145836577075).
- Genealogy: #2443 stale diff authority [run 47493727668, job 145592032552](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47493727668/job/145592032552); #2456 projection [run 47576945966, job 145852331493](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47576945966/job/145852331493).
- Atlas: #2454 projection [run 47538792304, job 145732133259](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47538792304/job/145732133259) и geometry [run 47538792316, job 145732134062](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47538792316/job/145732134062). Полный exact-head снимок со ссылками — `qualification-local/pr-snapshot.json`; логи самих jobs не были доступны.

Ниже сохранён исходный отчёт кандидата без повторного исследования.

# Перевал — независимая инженерная приёмка GB

Снимок: **2026-12-05 около 23:09 UTC**. Product `main` и база текущей сессии: `3f8f9d9d091c2ecb4b19b3f9bef77004a14c74bb`. Состояние GitHub меняется; перед любым действием сверить повторно. Это приёмка с явно ограниченными evidence, **не утверждение, что весь Product проверен**. Коммиты, PR, merge, push, изменения чужих веток и production не выполнялись. Всё ниже — мои проверки, кроме отдельно помеченных свидетельств других авторов.

## 1. Итог для владельца

1. **Ни один из 27 открытых PR нельзя прямо сейчас объявить готовым к merge на основании проведённой мною проверки.** Есть достойные кандидаты, но draft/решение владельца, старый base, красная проверка или незавершённая предметная приёмка остаются существенными. Exact-head success — необходимое, но не достаточное условие.
2. Реально воспроизведены три разные ошибки текущего source: противоречие супруг/родитель в Genealogy; несовместимые словари точного Scripture-поиска и отдельно невосстанавливаемый сетевой сбой индекса; неверная точка Пи-Гахирофа в генерируемом **audit sheet**, не доказано её размещение на живом сайте. На старых реализациях есть отрицательные тесты; подготовлены и проверены изолированные варианты. Это не внесённые в Product исправления.
3. Главный интеграционный цикл: более ранний **#2451** занимает `sw.js`, тогда как его Reader-check воспроизводит дефект, для которого создан **#2464**, а guard не пропускает #2464. Нужен явный handoff к одному writer и проверка объединённого финального SHA, а не ожидание невозможного порядка или отключение guard. Параллельный цикл в Genealogy: #2447/#2450 имеют эксклюзивное пересечение; #2456 намеренно отказывает на неисправленных исходных данных.
4. `main` имеет 166 check-runs: 52 success, 114 skipped, без failure/in-progress в полученном списке. Это **не** равнозначно проверке всех поверхностей или live deploy; проверок с другими SHA сюда не переношу.

## 2. Реально проверено и границы

Прочитаны root `AGENTS.md`, supporting `AGENTS-REFERENCE.md`, `README.md`, `docs/OWNER-INVARIANTS.md`, `docs/DOCUMENT_AUTHORITY.md`, `docs/WORK_MODES.md`, `docs/LANE_LOCK_POLICY.md`, профиль маршрута Genealogy и machine registry маршрутов; исходники и применимые контракты указаны ниже. Для всех 27 PR получены тела, issue/review comments, фактические file lists, REST compare и check-runs точного head; для упавших Actions jobs получены статусы **шагов** через API. Также изучены фактические diff и ключевые комментарии, в том числе независимых A01–A09. Наличие большого числа комментариев не означает построчную фактологическую верификацию каждой приведённой там ссылки.

Actions job log redirects уходят на blob-хосты вне разрешённого egress; `gh .../logs` вернул EOF. Поэтому сообщения об ошибках внутри этих логов лично не прочитаны; уровень точности — job/step, а конкретные трактовки из комментариев владельца ниже явно отмечены как чужое evidence. Доступный Node **22.22.3**, тогда как workflow pin требует **22.23.4**. `node_modules` и браузер в среде отсутствуют. Production-like build, real browser, PDF, внешние источники/права, deployed site и текущий AuditRepo самостоятельно не проверены. Запрет пользователя на другие репозитории имеет приоритет над общей формулировкой о reconciliation. Никакой claim о визуальной приёмке владельцем не делается.

Локально прошли (все на source main, не весь CI): `genealogy-v2-publishable-audit`, `genealogy-publishable-runtime-contract`, `genealogy-v2-publication-audit`; `reader-state-regression-test`, `reader-preferences-regression-test`, `highlights-runtime-regression-test`, `faq-jsonld-text-contract-test`, `search-scripture-suggestion-contract`; `map-engine-p0-regression-test`, `map-initial-state-regression-test`, `avraam-map-audit` (56/56). Зелёный результат этих тестов не отменяет обнаруженных ниже контрпримеров.

## 3. Карта Product и реальные дефекты

### Reader / Print / Search / FAQ

`migration/page-ownership.json` и конкретный route profile определяют Astro/native или legacy owner. Для Reader состояние и скролл — `js/reader-state.js`, Library storage — `js/reader-library-storage.js` с Web Locks и проверкой поколений; `js/highlights.js` лениво импортирует storage. Кеш-версии связаны с `src/lib/asset-version.js` и `sw.js`: объединять изменения без регенерации опасно. `js/search.js` использует отдельный индекс `data/scripture-search-index.json` и Pagefind fallback. FAQ static JSON-LD и прогрессивный runtime проверяются разными путями; наличие одного зелёного DOM fixture не доказывает browser/parity на всех routes. Печать зависит от Reader actions, реального dist и шрифтов; исходник или headless PDF не заменяет native OS print.

**Подтверждённый поиск: словари расходятся.** На реальных извлечённых функциях `N`, `BK`, `$`, `__gbExactScriptureReference` из `js/search.js`: `Мф 5:20`, `Ин 3:16`, `Нав. 1:8` возвращают MISS; `Матфея 5:20`, `Иоанна 3:16`, `Рим 8:28` находят результат. По всем 3550 `raw` индекса нормализованная форма 774 записей (21,80%, 305 ссылок) отличается от их canonical label. Это не 21,80% пользовательских запросов. `scripts/search-scripture-suggestion-contract.mjs` при этом проходит: четыре проверяемые подсказки не покрывают класс. A07/SIFT ранее обнаружил эту проблему; я независимо подтвердил её на main, авторство находки не присваиваю.

**Подтверждённый отказ загрузки.** `__gbFlushScriptureIndex(null)` выставляет `loaded=true`; после первого rejected fetch следующий вызов не делает сетевого запроса до перезагрузки страницы. Мой реальный extracted loader: old test exit 1, фактически fetch=1 вместо 2; вариант `loaded=!!e` — exit 0, конкурентные слушатели используют один запрос, успешные данные кешируются. Это изолированный JS/VM-тест без браузера. Нужно дополнить продуктовый контракт HTTP error, повреждённым JSON, таймаутом/повторами, многократным закрытием/открытием UI и rate/backoff; автоматические повторные запросы не должны превратиться в шторм.

**Reader cross-tab:** `#2464` — чужая реализация и браузерный свидетель. На exact head #2451 job `145850801547` API показывает сбой шагов Library source integration и reading progress. Комментарий владельца W200 сообщает WebKit stale same-state overwrite и отдельное Chromium 320px cold hit-test перекрытие; я лично браузер/trace не запускал. Не подменять анализ cold/settled геометрии увеличением sleep.

### Genealogy

Действительный путь: `data/genealogy/genealogy.json` (curated v1) + raw v2 identities/Gospel/annotations → `scripts/genealogy-build/lib/publishable-projection.mjs` → `data/genealogy/v2/publishable/{persons,relations,textual-assertions}.json` → `src/pages/rodosloviye/index.astro` → `publishableAdapter.mjs` → React `GenealogyTree`, `layout.ts`, `semanticGraph.ts`, `DetailPanel.tsx`/`RelationshipInspector.tsx`. В adapter топология принимает explicit father/mother, children-index только evidence, `legal-parent` нетопологичен; folded edge в semanticGraph маркирует скрытый путь, а не новую непосредственную связь. Качество родства не следует из наличия цитаты или adjacency текстовой родословной; редакционная неопределённость и прямой текст должны оставаться различимыми.

**Подтверждённое противоречие:** main содержит `rahab.children=[boaz,salmon]`, `salmon.mother=rahab`, а оба указывают друг друга супругами. 181 запись в committed projection содержит одну и ту же пару одновременно как `parent` и `spouse`. Реальный адаптер возвращает Rahab `spouse=[salmon]`, `children=[boaz,salmon]`. Вторая ошибка: `amram.mother=jochebed`, `jochebed.children` содержит Amram; её односторонний `spouse` в runtime опускается из-за требования взаимности. Existing три вышеуказанных контракта проходят: parity с ошибочным источником и уникальность ключа, включающего kind, не доказывают семантическую совместимость между kinds.

Мой отрицательный тест сперва полностью пересоздаёт **байтово эквивалентный по JSON-структуре список relations** из настоящего генератора и данных, затем падает на запрещённой паре. В изолированной копии поставлен pair-space fail-closed guard по модели **чужого #2456**, а данные скорректированы по модели **чужого #2450**: тест отвергает исходные данные, принимает исправленную копию (181 relation), сохраняет `legal-parent`, отклоняет новую внедрённую пару Amram/Moses. Тест не доказывает историческую правильность всех 181 связей, не запускает React UI или все существующие контракты на изменённых артефактах. Нужны доказательства источников (в частности Исх. 6:20; Числ. 26:59), regeneration всех производных файлов, проверка count-sensitive контрактов и браузер карточек/графа. Не допускать автоматического отождествления текстового предка с биологическим непосредственным родителем.

### Biblical Atlas

Route profile назначает Astro owner для `/karty/ishod/` и `/karty/avraam/`; `karty/_engine/map-engine.js` владеет интерактивной механикой, route JSON — исторический source, а `karty/ishod/pihahiroth-authority.json` отдельно устанавливает `UNRESOLVED`, `renderSinglePoint=false`, три схематичных коридора с источниками и палеогидрологическим disclaimer. `src/components/karty/ishod/IshodMap.astro` валидирует authority, адаптирует route и прячет старый маркер. Различные пространства `data/atlas/coordinate-spaces.json` — не взаимозаменяемые геодезические системы: совпадающий viewBox не означает одинаковой географии или калиброванного масштаба.

**Подтверждённый разрыв листа:** main `scripts/atlas-build-sheet.js` передаёт сырой `karty/ishod/route.json` прямо в `scripts/lib/sheet-engine.js`, а `scripts/atlas-export-sheet.js` читает сохранённый sheet. Я исполнил настоящий `buildSheetHtml` в памяти: он выводит `<g ... data-pid="pihahiroth"><circle cx="360" cy="970" ...>` и не содержит ID коридоров или оговорку из authority. Это ошибка генератора audit/print/export-пути при таком входе; публичное использование или готовый SVG/PNG в браузере не доказаны. **Containment-прототип** отказывает в обработке unresolved authority без effective projection и не блокирует контрольный лист Shoftim. Это сознательная остановка экспорта, а не полное исправление: #2448 должен передавать валидированный effective route, отображать коридоры/легенду/оговорку и иметь negative/positive tests. Прототип проверяет обёртку, а не интегрирован в CLI; browser/export/атомарность не подтверждены.

В #2448/A03 есть ранее сообщённый отдельный риск: вырожденные или частично некорректные SVG path проходят permissive validation, при этом легенда остаётся. Я прочитал код и отчёт, **не выполнял** их browser witness и не утверждаю, что текущая authority геометрия вырождена. Нужны ограниченная полная грамматика, проверка площади/фактической заливки (не только bbox/length), единая атомарная публикация трио и проверки шрифта/масштаба/обрезки. Содержательные претензии #2445 о датировке, фотографиях и правах в комментариях — блокеры для исследования, а не мои подтверждённые исторические выводы.

## 4. Изолированные воспроизводимые эксперименты

Из корня репозитория на указанном SHA:

```sh
node qualification-local/genealogy-conflict-test.mjs           # ожидаемо exit 1
node qualification-local/genealogy-conflict-test.mjs --fixed   # exit 0
node qualification-local/search-alias-test.mjs                 # ожидаемо exit 1
node qualification-local/search-alias-test.mjs --fixed         # exit 0
node qualification-local/search-retry-test.cjs                 # ожидаемо exit 1
node qualification-local/search-retry-test.cjs --fixed         # exit 0
node qualification-local/atlas-sheet-test.cjs                  # ожидаемо exit 1
node qualification-local/atlas-sheet-test.cjs --fixed          # exit 0
```

Alias prototype использует уже существующий server-side `parseBibleReferenceSpan` и registry, выбирает индекс по `(bookId,key)` и сохраняет старый fallback на непарсируемом. Проверено 3417 parseable occurrences без неправильной identity; **133 остаются вне parser scope**, полное покрытие 3550 не заявляется. Существующий core импортирует Node `fs`, поэтому прототип **не готов к браузерной интеграции**: необходимо выделить общий чистый parser/сгенерированный browser registry и проверить все ranges, неоднозначности, размер, bundling/cache. Не заменять поиск простым ручным расширением `BK`.

Все тесты читают Product файлы; Genealogy пишет только в системный temporary dir и удаляет его. `--fixed` — экспериментальная копия/обёртка, Product tree не меняется. Исходные тесты не ослаблялись. Подробные machine snapshots: `qualification-local/pr-snapshot.json`, `qualification-local/failed-steps.json`, `qualification-local/blob-comparison.json`. Последние фиксируют моментальный снимок, а не будущий merge verdict.

## 5. Все открытые PR — уникальная работа, checks и решение

В таблице S/F/K/C = количество check-runs success/failure/skipped/cancelled, на **точном head**; не все runs равнозначны обязательным статусам, дубликаты оставлены видимыми. `ahead/behind` — REST compare от указанного main, число коммитов графа, не гарантия чистоты содержимого. `D` = draft. Подробные имена/URL и точные полные SHA — в `pr-snapshot.json`. Результаты ниже не являются разрешением на merge.

| PR / head | D; ahead/behind | S/F/K/C | Уникальная работа и реальное следующее действие |
|---|---|---|---|
| #2402 `e4badcf7c` | нет; 1/888 | 13/19/2/0 | Группа npm: hold. 19 job failures, большинство на сборке, один native Astro check; не считать 19 независимыми продуктовым дефектами. Комментарий автора указывает pin-contract, лог мной недоступен. Перепроверить pin/toolchain в свежем кандидате; не обходить lock guard. |
| #2403 `5177cf9d9` | нет; 1/888 | 31/2/1/0 | Major Astro React adapter; failed cold-bootstrap browser и collision guard. Отдельная миграция/браузерная совместимость после разрешения раннего #2402. |
| #2404 `6183b59f7` | нет; 1/888 | 32/1/1/0 | Major XYFlow, guard collision; отдельно проверить карту/граф и migration API после #2402. |
| #2409 `55ffbca04` | нет; 48/59 | 3/0/1/0 | Уникальные 16 research/docs файлов; narrow CI, не доказательство всех источников/PDF, большая отставшая база. Предметный/правовой review, актуализация существующей полосы. |
| #2419 `f5b36ef5b` | да; 2/1 | 14/1/1/0 | Provenance SHA отчётов; Reader progress step failed. Дождаться handoff/интеграции Reader fix, актуализировать и повторить exact-head suite. |
| #2443 `6e20891f0` | нет; 3/6 | 14/1/1/0 | Nations importer/generator/template. Guard упал на **Resolve live PR diff authority**, не доказанная file collision. Владелец сообщает stale generated graph/HTML; повторить каноническую генерацию и два identical builds с проверкой всех затронутых outputs, затем CI. |
| #2444 `a464f0f46` | нет; 2/4 | 9/1/1/0 | Fail-closed etymology importer. Тот же failed diff-authority step; потребуются реальные batch/idempotence и identity overrides с evidence, согласованно с #2452. |
| #2445 `ceb11aff8` | да; 4/6 | 0 check-runs | Abraham route + generated Scripture index. Незавершённые fact/rights вопросы; пересечение AvraamMap с #2454. API Actions показывает 23 `action_required` workflow runs актёра github-actions[bot], а не 23 выполненных теста; конкретная причина/approval по W225 — сообщение владельца, логи мной недоступны. После содержательного ремонта и авторизованного запуска — полный exact-head CI. |
| #2446 `15694da67` | нет; 2/6 | 5/0/1/0 | Atlas living plan + `AGENTS-REFERENCE.md`, narrow docs checks. Сверить с #2467 и текущим main; документ не исправляет runtime. |
| #2447 `d967aeb45` | да; 3/4 | 18/1/3/0 | Genealogy UI/maternal runtime; failed `Genealogy full browser release gate`. Эксклюзивное пересечение с #2450; предложить единый handoff, не отключать browser gate. |
| #2448 `71b2d960a` | да; 4/5 | 9/0/1/0 | Уникальный coordinate/scale/effective route/sheet/export, зелёный узкий set не доказывает корректную геометрию или SVG/PNG. Требует fail-closed геометрии, font/export/атомарности и browser review. |
| #2450 `430e55722` | да; 5/2 | 16/1/1/1 | Уникальные source kinship/evidence/generator outputs. Guard failed collision с #2447. Из 21 файла PR **11 byte-identical по Git blob с текущим main** (Reader/Print и др.); не переносить повторно как своё. 10 различаются и требуют интеграции/проверки, включая corpus и tests. |
| #2451 `2d797b7bd` | да; 12/0 | 52/1/4/0 | FAQ static/runtime/schema и test fixture; Reader job failed в двух шагах. На момент снимка прежний pending завершился success. Ранний владелец `sw.js`, завязан на #2464: explicit combined-head handoff. |
| #2452 `cbabcd2e1` | да; 3/4 | 15/0/1/0 | Etymology identity dedup и tooling; check-run green, но оставшиеся misbinding/provenance и согласование с #2444 требуют проверки. Не выдавать raw research artifact за доказанное live exposure. |
| #2453 `2d7ced9a6` | да; 1/1 | 31/2/4/1 | Реальный уникальный Gill 8→15 и guard; интерактивный audit и Gill browser step failed. W193 сообщает CLS/WebKit navigation причины из доступных владельцу логов; мной не подтверждены. Синхронизировать, повторить оба suite. |
| #2454 `dd86e9c1d` | да; 14/2 | 33/7/3/3 | Shared map non-point dossiers; failed collision, map initial state, projection/source и geometry ×3 engines. #2445 держит AvraamMap; не сводить проблемы только к CI. Не публиковать до общего fail-closed authority, mouse/keyboard, camera/minimap и browser recovery. |
| #2456 `27e959c76` | да; 6/0 | 8/1/1/0 | Чужой pair-space guard подтверждён моим независимым тестом. `Build curated publishable projection` падает на текущих противоречивых данных — ожидаемый hold, сначала безопасная интеграция #2450. |
| #2458 `82909d415` | да; 4/2 | 13/0/1/0 | Археологический/Abraham registry + отчёт и точечный `.gitleaksignore`. CI green не доказывает хронологию или безопасность исключения; отдельный source/security review, стыковка с #2445. |
| #2459 `2e92171aa` | да; 11/2 | 7/0/2/0 | Уникальный аудит адресатов и evidence; не устраняет описанные alias/fetch дефекты. #2438 уже в main изменил приоритет/labels, но не поглотил весь аудит. Проверить dist-hosts на актуальной сборке. |
| #2460 `a2fdc9f6b` | да; 2/2 | 3/0/1/0 | A01 report-only, не реализация #2454; сохранить provenance и использовать при приёмке. |
| #2461 `be38c1d7c` | да; 4/2 | 3/0/1/0 | A04 identity report-only; input #2444/#2452, не подтверждение live. |
| #2462 `f71921336` | да; 4/2 | 5/0/1/1 | A03 export/geometry evidence. Есть успешный replacement guard, cancelled duplicate не считается успехом. Реализация — #2448. |
| #2463 `608611221` | да; 8/2 | 4/0/1/0 | A06 Reader/Print report-only; его исторический browser/PDF witness не мой и не native OS signoff. #2455 уже в main. |
| #2464 `be95178fe` | да; 3/0 | 37/1/2/0 | Reader progress implementation, guard failed `Guard active lane collisions`. Не merge; согласовать с #2451, сохранить авторство, проверить итоговую сборку и все три движка. |
| #2465 `1eaa2a93c` | да; 4/0 | 22/0/4/0 | 320px app heading + тест и отчёт; сильный отдельный кандидат с текущей базой и без известных file overlaps. Draft и owner decision сохраняются; лично браузер не запускал. |
| #2466 `3bb69a607` | да; 2/1 | 3/0/1/0 | A08 editorial/FAQ report-only; не продуктовый fix и не общий фактологический signoff. |
| #2467 `187d03065` | да; 10/1 | 6/0/1/0 | Governance/team model, затрагивает owner invariants и policies; требует явного решения владельца, синхронизации с #2446 и повторного control-plane audit. На main изменение ещё не действует. |

## 6. Единоличное завершение: конкретная последовательность

**До любых изменений:** владелец назначает одного ответственного writer с матрицей полномочий, фиксирует exact head/base, список файлов и готовые/красные/непроверенные результаты. Текущая Arena-сессия технически разрешает работу только на своей фиксированной ветке; этот план **не разрешает** молча редактировать чужие ветки. Передача существующих lane должна быть оформлена действующим владельцем/платформой и согласована с применимыми правилами Writer Lease. До передачи сохраняются все ветки и доказательства.

1. **Стабилизировать freeze/snapshot.** Повторно получить heads, merge-base, job statuses и ownership; проверить branch protection/required contexts и риск уже изменившегося main. Никаких force-push/reset/закрытия PR ради зелёного статуса. Для результата с чужого SHA — повторить на фактическом final head.
2. **Разорвать Reader цикл.** Рекомендуемый единый интеграционный writer на существующем #2451 после формального handoff переносит проверенные изменения #2464 с сохранением attribution, совмещает FAQ, регенерирует оба revision carriers и фиксирует provenance. Сначала реальные холодные и settled hit-test GBS2, затем WebKit two-tab lost-update, Chromium/Firefox, FAQ normal/no-JS/bundle-blocked, JSON-LD, cache/SW и production-like. Когда successor действительно содержит весь нужный patch и имеет полный CI, владелец решает судьбу #2464. Альтернатива — официально освободить sw.js и сертифицировать #2464 первым; guard не обходить. Затем #2419, #2453, независимый search fix на уже освобождённом scope.
3. **Genealogy: объединить, не потеряв ветви.** Сначала согласовать #2447 (ранний эксклюзивный owner) и #2450: один writer интегрирует уникальные source/evidence изменения в выбранный существующий canonical lane; 11 уже идентичных main файлов не копировать. На исправленных данных применить/сертифицировать #2456 с pair-space negative mutation, preserve legal/textual distinctions. Построить deterministic projection, проверить runtime cards, pointer/keyboard/focus, mobile/browser, pending evidence vs обычные рёбра, источники и backwards compatibility. Потом #2443 и согласованные #2444/#2452, воспроизводимые две генерации и identity negative fixtures. Никаких silent first-match и ручных правок generated JSON.
4. **Atlas:** сперва редактор/историк и права проверяют спорный #2445 и #2458, владелец упорядочивает эксклюзивный `AvraamMap.astro` относительно #2454. Один writer доводит #2448: validated effective authority, запрет одиночной точки, geometry fail-closed, сохранение disclaimer и корректного масштаба, атомарный export и standalone SVG/font fidelity. Затем #2454 с восстановлением map engine contracts, всеми движками и доказательством recovery без маркера/маршрута; отдельно проверяются source→built→live и print. Не считать тест источника правами на изображение.
5. Независимые маленькие кандидаты (#2465 после owner review, #2446 и evidence reports по решению владельца) можно проводить раньше тяжёлых потоков при отсутствии эксклюзивных пересечений, но не считать документы завершением Product. #2409 отстаёт и нуждается в отдельной предметной проверке. Dependency majors #2402–#2404 — только после разрешения collision и отдельной compatibility/безопасной пересборки.
6. На каждом прошедшем PR — новый final-SHA full applicable gate, проверка прав доступа и блокировок, review владельца; затем только уполномоченный оператор производит обычный merge. После накопления проверенного набора — production-like build, dist assets/Pagefind/JSON-LD/caches, browser matrix, accessibility, printer/export, source rights и live witness на опубликованном SHA. Verified backlog reconciliate только в разрешённом владельцем контуре; отдельные owner visual gates остаются открытыми до реального signoff.

### Независимые аудиторы вместо параллельных writers

Оставить предметного исследователя/историка с правами на источники/изображения, accessibility и межбраузерного тестировщика, независимого reviewer топологии/текстовых утверждений и security/release reviewer. Они работают read-only против конкретного финального SHA, дают воспроизводимый отрицательный/положительный свидетель; не держат второй writer lease и не создают отчётный PR по каждому наблюдению. Исполнитель лично отвечает за исходники, тесты, интеграцию, CI и устранение причины.

### Конкретный механизм процессного долга

Collision guard корректно исключает двух writers одного эксклюзивного файла, но при зависимости более ранней ветки от более поздней создаёт цикл ожидания (#2451/#2464). Минимальное исправление процесса — **формальный атомарный handoff конкретного exclusive file и работы в одного существующего владельца** с provenance, revision regeneration и полным combined-head CI; не глобальное исключение, не ослабление тестов. Обязательное общее «обновляй AuditRepo» в `AGENTS.md` также конфликтует с прямым запретом данной задачи: сейчас действует прямое указание, а #2467 предлагает уточнение, но не является текущим правилом до решения владельца.

## 7. Непроверенное и решения владельца

- Нет независимого full production-like build, полного GitHub logs, Browser/OS PDF/live witness, проверки всех источников и лицензий, всего непокрытого Product, текущего внешнего verified backlog. Нет доказательства, что locale/test environment в точности соответствует CI.
- Для #2445 нужны workflow approval/разрешение на действия, если это подтвердится в UI; не изменять permissions для обхода. Для draft→ready, disposition/supersession, handoff, merge/deploy и review owner-sensitive UI нужны полномочия и действующая защита. #2465 clean не отменяет draft.
- Владелец определяет порядок защищённых поверхностей, допустимую семантику legal/биологических/текстовых отношений, исторические/редакционные спорные трактовки, судьбу незавершённых reports и источников, лицензию шрифтов, формат геометрии и приёмку физического print. Никаких решений за владельца не принято.
