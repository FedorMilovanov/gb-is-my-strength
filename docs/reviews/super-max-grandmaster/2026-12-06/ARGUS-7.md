# ARGUS-7 — результаты независимой приёмки GB

- **Кандидат:** ARGUS-7.
- **Идентификатор модели:** не указан. Политика текущей сессии запрещает раскрывать модель/семейство/версию; это поле нельзя достоверно заполнить.
- **Репозиторий:** `FedorMilovanov/gb-is-my-strength`.
- **Исходный SHA ветки:** `3f8f9d9d091c2ecb4b19b3f9bef77004a14c74bb`.
- **Проверенный HEAD:** тот же `3f8f9d9d091c2ecb4b19b3f9bef77004a14c74bb` (main и база рабочей ветки на момент проверки). Проверен отдельно текущий PR-head #2456 `27e959c762ce45081c414a64096fdf3377174ba8` и #2464 `be95178fef369e1e8464f8a5012512a74e72805c` только по метаданным/диффу/CI; локально на них не переключался.
- **Ветка:** `arena/a380967a-gb-is-my-strength`.
- **Ограничения:** файлы продукта не менялись; чужие ветки не изменялись; merge, PR и production-действий не было.

## Области, реально исследованные

- Правила: `AGENTS.md`, `AGENTS-REFERENCE.md`, `README.md`, `docs/WORK_MODES.md`, `docs/LANE_LOCK_POLICY.md`, `docs/OWNER-INVARIANTS.md` (часть вывода WORK_MODES/LANE_LOCK_POLICY в первоначальном чтении была усечена; повторно не утверждаю полное построчное прочтение этих файлов).
- Генератор genealogy: `scripts/genealogy-build/lib/publishable-projection.mjs`, особенно добавление parent-отношений 199–224 и добавление супругов в последующем блоке; текущие исходные и производные данные: `data/genealogy/genealogy.json`, `data/genealogy/v2/publishable/relations.json`, `data/genealogy/v2/publishable/meta.json`.
- Reader: `js/reader-library-storage.js`, `js/highlights.js`, `js/reader-library-research-core.js`; просмотрен дифф PR #2464.
- Atlas: просмотрены отдельные участки `scripts/lib/sheet-engine.js`, `scripts/atlas-export-sheet.js` на PR-head #2448, и аудиторские диффы #2460/#2462. Это не полный аудит картографических источников, всей MapEngine или фактического экспорта.
- PR inventory: ранее собран список 27 открытых PR, частично проверены их head/check rollups, file overlaps и отдельные диффы. Полная повторная проверка каждого PR, всех комментариев и каждого Actions log не выполнена.

## Подтверждённый дефект: одна пара опубликована и как мать/сын, и как супруги

**Статус:** воспроизведено на данных текущего main; исправление не выполнялось.

**Точные места:**

- `data/genealogy/genealogy.json:1934–1943` — запись Салмона содержит `mother: "rahab"` и `spouse: ["rahab"]`.
- `data/genealogy/genealogy.json:1957–1970` — запись Раав содержит `spouse: ["salmon"]` и `children: ["boaz", "salmon"]`.
- `scripts/genealogy-build/lib/publishable-projection.mjs:193–195` — уникальность проверяется по `relationKey(kind, from, to, role)`, поэтому разные типы связи не сталкиваются.
- Тот же генератор: `:199–224` строит parent из явных полей; spouse-блок строит связь при взаимной записи в обоих массивах `spouse`.
- `data/genealogy/v2/publishable/relations.json:2792–2808` содержит parent/mother Раав → Салмон; `:3539–3555` содержит spouse Раав—Салмон.

**Первопричина:** первичные поля v1 внутренне противоречивы; projection сохраняет оба утверждения. Уникальный ключ включает kind, а отдельная проверка межтипового противоречия на текущем main не обнаружена. Это конкретный дефект данных/инварианта, а не доказательство ошибочности всех отношений с похожей семантикой.

**Фактическое воспроизведение:** локально посчитал пары отношений без учёта направления, отдельно для `kind=parent` и `kind=spouse`; пересечение содержит `('rahab--jos-2-1', 'salmon--rut-4-20')`. В проекции вывел обе записи. `node scripts/genealogy-v2-publishable-audit.mjs` завершился успешно, выдав `publishable-projection-ok`, 154 persons и 181 relations. Значит действующий publishable audit пропускает именно этот межтиповой конфликт.

**Сопутствующая проверка заявления #2456:** на текущем main пара Иохаведа—Амрам как parent/spouse не подтверждена в опубликованной проекции. `meta.json:448–453` фиксирует асимметричного супруга и omission. В текущем v1 `amram.mother=jochebed`, но Иохаведа не включает Амрама в `children[]`, а супруги не взаимны; поэтому генератор не выдаёт здесь супружескую связь. PR #2450 предлагает изменить эти данные; его будущий результат не следует приписывать проверенному main.

**Конкретный способ исправления (не выполнен):** согласовать истинное родство в источнике v1, затем добавить fail-closed invariant к проекции: одна неориентированная пара не может иметь одновременно kind `parent` и `spouse`; `legal-parent` оставить отдельным типом. Добавить регрессионный контракт с опубликованным набором, искусственным negative witness и положительным исключением legal-parent. PR #2456 реализует похожую защиту, но здесь её не применял и не прогонял на его exact head.

## Reader: проверено, но дефект не доказан

**Подтверждённые факты:** общий `mutateLibrary` в `js/reader-library-storage.js` использует Web Locks и транзакционную проверку/компенсацию записей; `js/reader-library-research-core.js` отслеживает ожидаемую запись прогресса и сравнивает точное состояние. PR #2464 (`be95178f…`) добавляет задержку `setTimeout(0)` после записи progress, пока lock удерживается, мотивируя это возможным порядком WebKit storage event/Web Lock.

**Непроверенная гипотеза:** один нулевой таймер не доказывает, что WebKit доставил событие второй вкладке до получения ею lock. Видимый fixture в PR переопределяет нулевой timeout на настоящий `setTimeout`, но это не межвкладочная WebKit-репродукция. Я не запускал две вкладки/WebKit и не утверждаю, что PR исправляет или не исправляет race.

**Точный CI для PR #2464:** head `be95178fef369e1e8464f8a5012512a74e72805c`; `guard` FAILURE: [run 47571951678, job 145836577075](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47571951678/job/145836577075). Placement/asset autofix и canonical headline autofix — SKIPPED, не PASS. Это состояние checks на указанном head, не переносится на main.

## Atlas: условный риск, не собственная репродукция

На PR #2448 просмотрен фрагмент `scripts/lib/sheet-engine.js`, где uncertainty corridor сериализуется как SVG path, и `scripts/atlas-export-sheet.js`, который проверяет наличие экспортных элементов/атрибутов перед записью SVG/PNG. В отчёте PR #2462 заявлены отрицательные мутации геометрии, которые exporter будто бы принимает с exit 0. Сам я их не запускал, фактические артефакты не пересоздавал, и после изменённого PR-head поведение не устанавливал. Поэтому это **не подтверждённый мной дефект**, а повод выполнить отдельный disposable-copy тест на точном SHA с валидным положительным контролем.

## Запуски и CI

Команды, выполненные на рабочем checkout main `3f8f9d9…`:

```text
node scripts/genealogy-v2-publishable-audit.mjs
→ PASS: publishable-projection-ok; 154 persons; 181 relations; evidence и diagnostics выведены аудитом.

Python read-only анализ JSON (локальная команда в сессии)
→ выявил одну общую неориентированную пару в parent/spouse; self-relations=0; дубли по kind/from/to/role=0.

git rev-parse --is-shallow-repository
→ false после unshallow fetch; рабочий HEAD остался 3f8f9d9…
```

Python-подсчёт был одноразовым чтением JSON в stdout, не сохранённым тестом и не добавленным в репозиторий.

Для PR #2456: head `27e959c762ce45081c414a64096fdf3377174ba8`; `Build and audit curated projection` FAILURE: [run 47576945966, job 145852331493](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47576945966/job/145852331493). Canonical headline autofix SKIPPED: [run 47576945963, job 145852333430](https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47576945963/job/145852333430). Это не локальный прогон PR #2456.

PR-ссылки: [#2456](https://github.com/FedorMilovanov/gb-is-my-strength/pull/2456), [#2464](https://github.com/FedorMilovanov/gb-is-my-strength/pull/2464), [#2448](https://github.com/FedorMilovanov/gb-is-my-strength/pull/2448), [#2462](https://github.com/FedorMilovanov/gb-is-my-strength/pull/2462).

## Что исправлено, нерешённое и границы уверенности

- **Исправлено в продукте:** ничего.
- **Локально подготовлено и проверено как исправление:** ничего. Проверка включала наблюдение дефекта на текущих данных и положительный результат существующего аудита; новый negative test не добавлялся.
- **Подтверждено:** Раав—Салмон опубликованы одновременно как parent/mother и spouse; текущий аудит проходит.
- **Не подтверждено:** межвкладочный race WebKit; Atlas exporter acceptance дефектных corridor paths; готовность или полная поглощённость всех открытых PR; полное состояние всех workflow runs.
- **Не проверено:** браузерные тесты Reader, genealogy UI, Atlas export на мутациях; production/live; физическая печать; историческая и текстологическая экспертиза первоисточников; полный recheck 27 PR на актуальных head и комментариях.
- **Требует решения владельца:** окончательное первичное родство Раав/Салмон и разрешение на исправление curated данных; передача ownership активных PR/lane; исторические и editorial утверждения карт; релизный sign-off.
- **Среда:** локальная Node `v22.22.3`, npm `10.9.8`; package.json требует Node `>=22.23.4`. Результат локального genealogy audit получен в имеющейся среде, но полное соответствие заявленному toolchain не обеспечено. Внешние модели/продакшен не использовались.
