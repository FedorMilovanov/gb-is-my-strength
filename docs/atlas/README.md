# Biblical Atlas — work entrypoint

Любой агент перед работой с картами читает документы в этом порядке:

1. [`../../AGENTS.md`](../../AGENTS.md) и применимые surface-разделы `AGENTS-REFERENCE.md`;
2. [`../WORK_MODES.md`](../WORK_MODES.md), lane/branch policies и owner invariants;
3. [`../ATLAS-CONTRACT-2026-07-10.md`](../ATLAS-CONTRACT-2026-07-10.md) — основной продуктовый и data contract;
4. [`../ATLAS-CONTRACT-APPENDIX-REFERENCE-MAP-2026-08-02.md`](../ATLAS-CONTRACT-APPENDIX-REFERENCE-MAP-2026-08-02.md) — Авраам как reference-map, Atlas Shell, SVG/source/radiocarbon rules;
5. [`../ATLAS-VISUAL-QA-MARATHON-PROTOCOL-2026-08-02.md`](../ATLAS-VISUAL-QA-MARATHON-PROTOCOL-2026-08-02.md) — обязательная macro/micro/geometry/click/keyboard/touch/print проверка;
6. для текущей reference-wave — [`../ATLAS-AVRAAM-REFERENCE-LANE-2026-08-02.md`](../ATLAS-AVRAAM-REFERENCE-LANE-2026-08-02.md).

## Короткое правило

```text
одна карта
→ один bounded lane
→ research + effective data truth
→ геометрия
→ macro/micro screenshots
→ полный interaction sweep
→ owner golden set
→ только затем shared primitive и следующая карта
```

## Не делать

- не чинить несколько карт одновременно;
- не добавлять route-specific mini-engine или `if (slug === ...)` hack;
- не скрывать неверные данные CSS/adapter-мутацией;
- не считать static audit визуальным доказательством;
- не принимать новый baseline автоматически;
- не заявлять production без same-SHA live witness.

Этот каталог — навигация, а не отдельный источник фактов. При конфликте действуют owner directive, `OWNER-INVARIANTS` и основной Atlas Contract.

## Постоянная программа развития MAPS MAX

Эта секция — живой план продолжения отдела, а не новый технический контракт,
матрица дефектов или замена исторических дизайн-документов. Текущая инструкция
владельца, source/route profiles, действующие guards и Research dossiers имеют
приоритет. Формальная зелёная приёмка отдельной волны не завершает развитие.

### Источники истины

- Product: [данные карт](../../karty/), [реестры Атласа](../../data/atlas/),
  [профили маршрутов](../../data/route-profiles/), [native pages](../../src/pages/karty/),
  [движок](../../karty/_engine/), [план качества](../ATLAS_MAP_QUALITY_PLAN.md)
  (исторический design intent, перепроверять против текущего кода), и
  [July Visual Direction](../ATLAS-VISUAL-DIRECTION-2026-07-10.md) как принятое
  направление, не пиксельный эталон.
- Research: [библейский атлас и гео-досье](https://github.com/FedorMilovanov/Research/tree/main/БИБЛЕЙСКИЙ%20АТЛАС);
  действующая authority внутри каталога определяет статус локализаций.
- Arena work in GB: canonical findings, handoffs and delivery remain in this
  repository and its existing PRs/issues. AuditRepo is a navigation/provenance
  reference for this cohort; writeback applies only to a separate workflow
  explicitly assigned and authorized by the owner. Do not create a second
  matrix here or treat an external intake as Product acceptance.
- Публикация: фактический `publication` в каждом route.json, route ownership,
  build output и отдельный LIVE witness; `ready` не равен `hub: featured`.

### Очередь развития

1. **Эталонный Авраам.** Сохранить владельческую визуальную иерархию; проверить
   геометрию, подписи, исходные и эффективные данные, источники, карточки мест,
   варианты локализаций, последовательность маршрута, zoom/keyboard/touch,
   no-JS/print. Довести реальную карту до owner golden set, а не новый прототип.
2. **Исход как контрольный потребитель.** Проверить применение Research authority
   Пи-Гахирофа к эффективной геометрии, вариантам, источникам и гидрографии.
   Отделять текст Писания от реконструкции местоположения; не повышать уверенность
   геоданных выше досье. Затем пройти все applicable publication gates.
3. **Возврат withheld-карт.** По одной карте после reference acceptance;
   последовательность и возможности уточнять по Atlas Contract и актуальному
   source. Отдельно развивать территориальные карты (уделы, царства) и пролог
   (Книга народов), не выдавая схемы границ или расселения за точные измерения.
4. **Информационное обогащение.** Связанные места Писания, исторические справки,
   карточки, этапы маршрутов, хронология, тематические слои, поиск и уверенность
   локализации; использовать существующие реестры и канонические источники.
5. **Атлас как часть сайта.** Проверить реальные переходы между картами,
   библейскими статьями, Панорамой, генеалогией, поиском и хронологией.
   Изменения shared owners — только отдельными согласованными SYSTEM lanes.
6. **Непрерывное совершенствование.** После закрытия текущих дефектов сравнивать
   карты с качественными историческими атласами, развивать читаемость, semantic
   zoom, legend/layers, mobile, accessibility и производительность на фактическом
   сайте. Новые общие примитивы выделять после доказанной потребности; не
   создавать второй движок или косметические PR без пользовательской ценности.

### Унификация: один Atlas Core, не одинаковые карты

Цель — новая карта описывается каноническими данными, географическим семейством,
архетипом, capabilities и содержательными настройками. Она не требует копии
движка, новой системы панелей, собственного поиска или независимого набора
фактов. Универсальность не означает одинаковые композиции или обязательность
всех функций на каждой карте. Route, territorial, political, thematic, overview
и будущие city-планы должны иметь подходящие архетипу сценарии; city ещё не
поддержан текущим enum, поэтому не обещать его до отдельной реализации.

**Целевой поток:** Research authority → canonical entity/source/geometry
registries + route view → validated immutable effective atlas projection →
shared geometry/state/capability primitives → native interactive, sheet/export,
static/no-JS/print/search projections. У представлений допустимы разные
рендереры, но не разные утверждения, идентификаторы, уровни уверенности,
геометрия и права. Atlas relation graph (/map/) — отдельный продуктовый
архетип, не третий библейский SVG-движок; интегрировать через stable IDs/links,
не сливать DOM или состояния механически.

**Архитектурный snapshot (source 80421c96; dated, not current-main proof):**

The details below record a checked historical boundary. Reconfirm a claim
against the current exact Product head before using it to assign work or claim
behavior; the living checkpoint below carries the newer source anchor.

- [MapEngine](../../karty/_engine/map-engine.js) и [MapPageShell](../../src/components/karty/_shared/MapPageShell.astro)
  уже общие у native Avraam/Ishod. Семантический zoom существует; сохранять
  рабочие контракты и owner golden, не переписывать ядро по размеру файла.
- [sheet-engine](../../scripts/lib/sheet-engine.js) — отдельная визуальная
  проекция; [сборщик листов](../../scripts/atlas-build-sheet.js) читает raw route,
  а [экспорт](../../scripts/atlas-export-sheet.js) получает SVG из её HTML.
  Текущий Ishod runtime [adaptRoute/renderCorridors](../../src/components/karty/ishod/IshodMap.astro)
  и [static projection](../../src/components/karty/ishod/IshodStaticProjection.astro)
  применяют authority разными путями. Raw лист пока нельзя считать
  эквивалентным читательской карте Пи-Гахирофа без readback. Не публиковать
  такие экспорты как авторитетные до доказательства parity.
- [Координатный реестр](../../data/atlas/coordinate-spaces.json) содержит
  active levant, mediterranean, urheimat. В нём mediterranean: kmPerUnit=null,
  baseGeo=null; sheet builder назначает семейства и base path своим списком,
  sheet-engine задаёт 1.354 km/unit, MapEngine имеет legacy default 0.92.
  Это исходное расхождение владельцев метаданных, не доказанная точность
  масштаба. Не выбирать один коэффициент голосованием и не применять
  levant defaults к неизвестной географии. Художественные x/y не дают
  обратного lat/lng или достоверного пройденного расстояния.
- Все 144 place occurrences в 11 route.json имеют placeId на данном anchor;
  наличие ссылки не доказывает использование canonical entity во всех
  проекциях. Shvatim содержит regions, sheet-engine имеет их рендер, но
  интерактивная публикация shvatim withheld; capability parity не доказан.
- [Схема](../../karty/_shared/route.schema.json) и текущий runtime совпадают
  по enum архетипов/capabilities; [API README](../../karty/_shared/README.md)
  содержит исторические указания о standalone inline engine, которые не
  являются разрешением создавать новый runtime.
- [Research atlas README](https://github.com/FedorMilovanov/Research/blob/main/БИБЛЕЙСКИЙ%20АТЛАС/README.md)
  требует evidenceClass/accessState/locatorState/rightsState/publicationState
  отдельно от localization confidence. Исторический Product `level: B`
  в source records не равен автоматически B1. Миграция нужна с
  проверяемыми локаторами и правами, без слепого переименования уровней.

**Порядок инженерного развития (каждая ступень — самостоятельный bounded lane):**

1. Baseline Avraam: зафиксировать effective fields/feature IDs, состояния,
   actual rendered geometry, source drawer, static/search/print parity.
   Сначала наблюдение, затем общий примитив; не массовый rewrite.
2. Общий pure resolver для effective atlas projection: resolve stable place
   IDs, candidate/uncertainty authorities, chronology, evidence and rights,
   explicit unsupported/missing data. Runtime, build, sheet, export,
   text/search должны получать одинаковые нормализованные факты. Начать
   с одного доказанного Avraam case, контрольный Ishod uncertainty corridor —
   только после reference acceptance или отдельного разрешённого read-only probe.
3. Единый family resolver из coordinate-spaces, включая base asset/version,
   viewBox, projection kind, transform, accuracy/scale status. Отдельно
   сверить геометрию и реальные координаты; не менять frozen base без SYSTEM.
   При неизвестном масштабе не обещать точные километры. Разные семьи
   сохраняют собственную географию и подписывают статус реконструкции.
4. Общая feature model: point / uncertainty-area / region / semantic route
   graph, independent confidence and chronology; shared IDs for labels,
   hit targets, legend, source cards. Обобщать geometry, label collision
   and semantic zoom, только когда доказана общая потребность. Слои и
   архетипы декларативны, не через `if (slug === ...)` в ядре.
5. Унифицировать общие user capabilities: поиск мест и событий, переходы
   между картами/Писанием, story/timeline/layers, deep links, keyboard/touch,
   selection/focus restore, theme, reduced motion, fallback. Состояние
   переносить только если совместимо с archetype/coordinate family.
6. Архетипы и контрольные карты: Avraam route → Ishod uncertainty route →
   shvatim territorial → melachim political → pavel Mediterranean route →
   thematic/overview, затем city. Порядок возврата витрины по-прежнему
   governed Atlas Contract; это порядок доказательства архитектурных
   возможностей, не автоматический release order.
7. Профильная приёмка: существующие schema/registry/engine guards,
   exact-head interactive vs static vs export evidence по feature IDs и
   утверждениям, macro/micro screenshots, geometry bounds, accessibility,
   owner golden. Отдельно проверять failure paths и no-JS. Новый guard
   добавлять только для доказанного cross-projection failure.

**Критерий универсальности:** добавление следующей карты поддержанного
архетипа не требует изменения ядра, а изменение общего примитива проходит
на эталоне и контрольном потребителе, не уничтожая индивидуальность карты.
Для нового архетипа — сначала реальная потребность, затем общий контракт
и минимальное расширение. Формальный зелёный schema check не является
доказательством полной универсальности.

### Визуальное направление → QA → текущий механизм ([W28 crosswalk](https://github.com/FedorMilovanov/AuditRepo/pull/702/files))

Этот crosswalk остаётся частью одного living plan: он связывает исходный
owner intent с существующими проверками и текущими MAPS owners; это не список
новых дефектов, не visual baseline и не отдельный acceptance gate.

- **Принятое направление (July Visual Direction):** светлая пергаментная
  картография с спокойным UI-хромом, serif для географии / sans для controls,
  честные статусы данных и визуальная иерархия по архетипу. Это «дух» макетов,
  не pixel-perfect target. Сохранять различия route / political / territorial /
  thematic и локальную художественную вариативность.
- **Принятые адаптации:** не показывать все панели сразу; desktop — уровни
  «Обзор / Изучение / Исследование» с закрытым по умолчанию inspector;
  mobile — полноэкранная карта и bottom sheet. Исследовательский режим,
  сравнение и city-план остаются разными будущими задачами, а не обязательной
  одинаковой панелью каждой карты.
- **Явно отвергнуто:** тёмная нав-шапка, AI/cloud UI, картуши вокруг каждого
  элемента, точные даты без оговорок; генеративная картинка не является
  источником географии, маршрута или доказательством. Не превращать принятые
  референсы в буквальную копию и не откатывать owner-approved локальные решения.
- **QA (August Visual QA):** использовать уже существующий протокол и suite;
  structural, geometry, visual и interaction evidence дополняют друг друга.
  Исключения должны быть привязаны к объекту/состоянию, не глобальным
  allowlist. Скриншот или зелёный CI отдельно не доказывают художественную
  приёмку, live behavior или owner golden. Не расширять test matrix, пока
  current exact-head witness не показывает конкретный отсутствующий coverage.
- **MAPS source mechanisms и границы owner evidence (historical anchor):** на
  map-source anchor `b8b2f4aa` [MapEngine source](https://github.com/FedorMilovanov/gb-is-my-strength/blob/b8b2f4aa2f70baec4984d4fe27897ca0e94d6e96/karty/_engine/map-engine.js)
  сохраняет группы camera/viewport ([scale](https://github.com/FedorMilovanov/gb-is-my-strength/blob/b8b2f4aa2f70baec4984d4fe27897ca0e94d6e96/karty/_engine/map-engine.js#L1748-L1761),
  [pinch](https://github.com/FedorMilovanov/gb-is-my-strength/blob/b8b2f4aa2f70baec4984d4fe27897ca0e94d6e96/karty/_engine/map-engine.js#L3367-L3401)),
  interaction/lifecycle ([click-only stage dots](https://github.com/FedorMilovanov/gb-is-my-strength/blob/b8b2f4aa2f70baec4984d4fe27897ca0e94d6e96/karty/_engine/map-engine.js#L3299-L3311),
  [container-scoped Space tour shortcut](https://github.com/FedorMilovanov/gb-is-my-strength/blob/b8b2f4aa2f70baec4984d4fe27897ca0e94d6e96/karty/_engine/map-engine.js#L3759-L3770);
  no `touchcancel` path in the inspected pinch handler) and rendering/QA
  ([overlap/clipping thresholds](https://github.com/FedorMilovanov/gb-is-my-strength/blob/b8b2f4aa2f70baec4984d4fe27897ca0e94d6e96/scripts/avraam-reference-baseline.mjs#L274-L278)).
  Это source-confirmed mechanisms, не доказанные live visual bugs. Отдельный
  [Avraam reference-baseline suite](../../scripts/avraam-reference-baseline.mjs)
  существует; [generic map-browser-smoke](https://github.com/FedorMilovanov/gb-is-my-strength/blob/b8b2f4aa2f70baec4984d4fe27897ca0e94d6e96/scripts/map-browser-smoke.js#L3-L15)
  всё ещё называет Avraam bespoke/legacy, поэтому не объявлять отсутствие всего
  browser coverage и не дублировать suite. Дополнительный browser-side pinch
  replay на Product snapshot `b8b2f4aa`/точном Avraam route: mobile `390×844`, две
  точки от `50` до `100 px`, midpoint `(100,220)`. При чтении реальной screen CTM
  world point под midpoint сместился на `230.43 CSS px` (viewBox
  `72 -1344.59 1750 3787.18` → `509.5 -380 875 1893.59`). Контрольный pinch
  вокруг центра экрана `(195,422)` дал `7.93 px` сдвига. Это выполняло MapEngine
  `touchmove` в anchor snapshot, а не извлечённые helper-функции; события
  синтетические DOM TouchEvent, не физический device. Source и browser witness
  показывают, что камера масштабируется вокруг центра view, не вокруг центра
  пальцев; вероятный user-visible pinch-anchor defect, требующий bounded fix и
  повторного browser/device witness. Не переносить #2454 fixture на Product main.
  **MapEngine lifecycle issue, воспроизведённый на Product snapshot `b8b2f4aa`:** в
  Chromium fixture настоящий Playwright mouse-down на zoom-in удерживался во
  время `instance.destroy()`. SVG стал detached, но за следующие 350 ms его
  viewBox продолжил меняться (`623.884 → 387.008`). В source [repeat timer](https://github.com/FedorMilovanov/gb-is-my-strength/blob/b8b2f4aa2f70baec4984d4fe27897ca0e94d6e96/karty/_engine/map-engine.js#L1718-L1731)
  очищается только `stopZoomRepeat`, тогда как [_cleanupAll](https://github.com/FedorMilovanov/gb-is-my-strength/blob/b8b2f4aa2f70baec4984d4fe27897ca0e94d6e96/karty/_engine/map-engine.js#L737-L756)
  снимает mouseup/touchend listeners, не очищая интервал, а [destroy](https://github.com/FedorMilovanov/gb-is-my-strength/blob/b8b2f4aa2f70baec4984d4fe27897ca0e94d6e96/karty/_engine/map-engine.js#L4008-L4020)
  вызывает cleanup. Воспроизведение использовало настоящий Playwright pointer
  press и actual MapEngine runtime в Chromium. Это реальный teardown
  cleanup gap для удерживаемой кнопки; нужен bounded fix в существующем shared
  MapEngine owner lane и browser regression, не подтверждение native-device.
  Оба runtime остатка уже указаны владельцем #2454 как VL24/VL27 в
  [W34](https://github.com/FedorMilovanov/gb-is-my-strength/pull/2454#issuecomment-7541198367);
  мой replay на этом Product snapshot подтверждал поведение на тот момент;
  повтор на current `main@3e1aac61` не выполнялся. Это не создаёт новую lane
  или отдельный stop-ship.
- **Визуальный кандидат для owner review:** чистый storage на Product snapshot `b8b2f4aa`
  выбирает `dark` (`activeTheme='dark'`, только сохранённое `light` меняет выбор);
  это подтверждено source [L715-L717](https://github.com/FedorMilovanov/gb-is-my-strength/blob/b8b2f4aa2f70baec4984d4fe27897ca0e94d6e96/karty/_engine/map-engine.js#L715-L717)
  и browser capture. Восемь viewports стартовали в тёмной палитре, а переключение
  темы показывало светлую parchment-палитру. Это возможное расхождение с принятым
  July light/parchment direction, но не автоматически подтверждённый дефект:
  нет owner golden/signoff на палитру первого запуска. Решение о default — у owner;
  не менять theme storage/default в рамках этого аудита.
- **Независимо от main — кандидат #2454:** на его точном head
  `dd86e9c1d44e387a9c41a4c0978f2c8df67f7186` [W34 source/extracted-function
  witness](https://github.com/FedorMilovanov/gb-is-my-strength/pull/2454#issuecomment-7541198367)
  сообщает, что camera scale/coordinate conversion/resize из VL22/25/26
  частично исправлены в кандидате. Остались candidate-level VL24 (223.224 px
  drift на изолированной 390×844 pinch fixture), VL27 (source: не наблюдались
  `touchcancel` и teardown repeat), VL31 (semantic zoom всё ещё width-based) и
  Space на кнопке. Это ограниченные source/fixture результаты, не полный
  browser/build/live или visual PASS и не новые stop-ship findings. Сверять их
  только с этим candidate, не переносить на Product main.

  Независимая техническая перепроверка в этой сессии: exact candidate file
  `map-engine.js` SHA-256 `22cdb4ce5c076071a77d8245fe79cd94ce9b28eec90e8b21cff5c53bd02639db`;
  заново извлечены его реальные `clamp`, `clampViewAxis` и `clampViewAround`, затем
  replayed **synthetic** fixture `390×844`, view `{x:300,y:300,w:390,h:844}`,
  midpoint `(100,220)`, pinch spread `50→100 px`, with injected
  `cfg={W0:1900,H0:1430,padX:450,padY:380,maxW:2600}`, min-width `100` and
  viewport aspect `844/390`. Получены новая view `{x:397.5,y:511,w:195,h:422}`,
  anchor `(5,18)` и drift `223.22410264126947 px` — совпадает с округлённым W34.
  Это изолированный JS/extracted-function witness без браузера. В текущем main
  [coordinate-space registry у levant задаёт minW=`300`](https://github.com/FedorMilovanov/gb-is-my-strength/blob/b8b2f4aa2f70baec4984d4fe27897ca0e94d6e96/data/atlas/coordinate-spaces.json#L15-L18);
  повтор того же искусственного initial view с этим minW даёт width=`300` и
  drift `66.9672 px`. Ни fixture
  с minW=`100`, ни повтор с minW=`300` не устанавливают достижимость этих
  initial camera states на реальной карте и не доказывают live defect.
  Source-readback также подтвердил [pinch без touchcancel](https://github.com/FedorMilovanov/gb-is-my-strength/blob/dd86e9c1d44e387a9c41a4c0978f2c8df67f7186/karty/_engine/map-engine.js#L3489-L3520),
  [width-based semantic bucket](https://github.com/FedorMilovanov/gb-is-my-strength/blob/dd86e9c1d44e387a9c41a4c0978f2c8df67f7186/karty/_engine/map-engine.js#L1468-L1483),
  [shortcut predicate не исключает кнопки](https://github.com/FedorMilovanov/gb-is-my-strength/blob/dd86e9c1d44e387a9c41a4c0978f2c8df67f7186/karty/_engine/map-engine.js#L3871-L3894),
  а `stopZoomRepeat` не вызывается ни из
  [_cleanupAll](https://github.com/FedorMilovanov/gb-is-my-strength/blob/dd86e9c1d44e387a9c41a4c0978f2c8df67f7186/karty/_engine/map-engine.js#L810-L829),
  ни из [destroy](https://github.com/FedorMilovanov/gb-is-my-strength/blob/dd86e9c1d44e387a9c41a4c0978f2c8df67f7186/karty/_engine/map-engine.js#L4133-L4144).
  Никакого browser, native-device, live или owner-visual утверждения из этого
  source/fixture результата не следует.
- **Действующие scope owners (состояние при сверке):** #2448 — SheetEngine
  coordinate-family / honest-scale lane, не owner интерактивной камеры; #2454 —
  shared MapEngine runtime и существующие Avraam baseline / AvraamMap файлы;
  #2462 — isolated evidence/handoff, не Product integration и не visual
  signoff; #2466 — editorial/KANON route-data и capability-contract scope.
  #2466 явно передал VL29/GAP A и VL35 в #2454 (комментарий
  [#7540664623](https://github.com/FedorMilovanov/gb-is-my-strength/pull/2466#issuecomment-7540664623));
  это handoff источников/файлов, не художественная приёмка. Статус PR в том
  checkpoint был `OPEN/BEHIND` относительно тогдашнего `main@2ea621d3`; это
  historical status, не текущие головы. Map-source audit anchor остаётся
  `b8b2f4aa`. Названия/отчёты не доказывают изменения на Product HEAD. Product
  owner сохраняет visual/golden signoff после exact-candidate просмотра; W28
  такого signoff не содержит. Текущие статусы сверены в контрольной точке ниже.
- **Смежные решения вне MAPS:** не переоткрывать ARGON Classic mobile-only или
  desktop W57; это owner-approved Reader scope, не Atlas style requirement.

**Интеграция и router ownership:** `docs/atlas/README.md` и ссылка Maps в
`AGENTS-REFERENCE.md` остаются единым entrypoint в рамках #2446. #2467 —
открытый Draft team-model proposal, исключивший `AGENTS-REFERENCE.md` и
отложивший router follow-up до завершения #2446; он не создаёт второго
интегратора. В этом плане один MAX/канонический интегратор принимает или
отклоняет peer evidence; reviewers остаются read-only. Не менять router второй
раз и не считать draft #2467 уже действующим `main` policy.

### Текущая контрольная точка (readback 2026-12-10 UTC)

- Product `main` теперь [43fc2d9af2229fcc2e4fcf87094b7977142d3179](https://github.com/FedorMilovanov/gb-is-my-strength/commit/43fc2d9af2229fcc2e4fcf87094b7977142d3179), результат #2530 после `b76556b9`. Это CI diagnostic-attempt repair, не MAPS/G09 product change. Для прежних `2f8d81bc` и `87d00bc` witness runs остаются привязаны к прежним SHA. На последнем exact-main readback у `43fc2d9`: 4 checks success / 7 skipped / 2 in progress / 0 failures; Build and validate immutable release candidate и production-like-contract ещё шли, Deploy to Pages `48661391186` был in progress. Следовательно live/publication witness для текущего `43fc2d9` не подтверждён; это не MAPS browser/native/owner visual acceptance.
- #2519 `MERGED` в `87d00bc`, #2523 `MERGED` в `b5f54862196b5a807a5ef497e08f58df6de16520`, и #2530 `MERGED` в текущий `43fc2d9`. Это отдельные CI/data/acceptance изменения, не MAPS визуальная приёмка. Свежий owner staffing в #2520: G09 — SVG-first custom genealogy engine без немедленной замены production runtime; географический MAPS не обязан мигрировать на тот же renderer. Доступность — текущий blocker: нет открытого G09 Product candidate и writer должен подтвердить участие; owner назвал TACTILE сильным UX/mobile/a11y кандидатом лишь для co-review или как fallback sole writer при явной передаче интегратором. Owner отдельно рекомендует RISMER для geometry/print, GNOMON для map label/data, KANON для editorial, BASALISK для data/evidence — без самовольной смены ролей. Исследовательские доноры #742/#739/#736 упомянуты owner’ом в AuditRepo; здесь материалы не проверялись и не переносились. Старые RISMER Chromium кадры остаются local baseline, не production/owner visual acceptance; unchanged main повторно не переснимать.
- #2523 теперь `MERGED` как `fix(ci): install locked dependencies before Scripture autofix contract`, merge SHA `b5f54862196b5a807a5ef497e08f58df6de16520` (merge time 2026-12-10 18:12Z). Head `e26d606e…`; это workflow repair, не Product MAPS work. Исторические 13 pass / 2 expected skipped относятся к старому head/base. Два privileged autofix checks были корректно skipped; реальный writer acceptance должен был выполняться в #2445. Не переносить старый READY/CI и не редактировать generated index вручную.
- #2445 — head `8e5863006050be6584fcf4df2f221d64b12fe99c`, old base `2ea621d3810cabf3fbf7dea6e6cca4752a7233af`, `OPEN/Draft/BEHIND`. WAVE 421 owner-inspected evidence: lease/pre-mutation assertion passed; writer generated `1394 references / 3556 occurrences / 104 routes` and its immediate `--check` passed, then import failed `ERR_MODULE_NOT_FOUND: parse5`; separate deterministic job had read stale index. Current exact-head rollup remains 26 success / 2 skipped / 2 writer-related failures. After #2523 is integrated, authorized writer lane must sync to then-current main, refresh lease, run protected writer, inspect parent/lease trailer and index-only diff, then exact-new-head workflows; CAS/GITHUB_TOKEN may require existing authorized workflow recovery. No synthetic commit, weakened protection, PAT, or stale-head rerun. Correct route copy `318 домочадцами` to `318 рабов, рождённых в его доме` only in authorized source before regeneration. Keep SIFT `aliasPattern()` separate until its owner validates. Never hand-edit generated index.
- #2448 — exporter/coordinate-authority target audited by A06. Still `OPEN/Draft`, exact head `71b2d960af272ab857bd8b0807d5407add1be044`; exact-head checks 9 success / 1 skipped / 0 failures, but old base and no exporter visual/owner acceptance. Our report finds print furniture collisions and standalone SVG/layout issues on exact candidate; candidate patch is not Product code. No parallel suite or runtime edit.
- #2454 — head `38846bdd223a48318165c688a773b6af443a5d81`, `OPEN/Draft/BEHIND`; exact-head rollup 27 success / 3 skipped / 0 failures on its old SHA. Exclusive collision with #2445 is `src/components/karty/avraam/AvraamMap.astro`; #2466 also overlaps two shared contract files. W428 scope: finish the bounded v0.61 correctness repair in #2523 → #2445 → #2466 → #2454; no discretionary old-renderer expansion or new framework in these PRs. Preserve route geometry, source/provenance, spatial semantics and browser acceptance as portable contracts; future genealogy engine work is separate and does not decide geographic MAPS migration. No guard bypass or shared MapEngine / AvraamMap edits outside owners; all candidates require current-main sync and exact-head evidence.
- #2466 — head `6c271ab175fd3ffd782c3464fa063a7ee61b2105`, `OPEN` (non-Draft), behind current `43fc2d9`; exact-head rollup 23 success / 1 skipped / 0 failures on its old base. Historical zero-conflict preflight vs `2f8d81bc` is not current admission. Follows #2445 and precedes #2454 so contract additions and runtime version assertion stay coherent; no current-base sync or integration by this reviewer.
- #2462 — latest head `2bb47af016082df99fcd835e775c3d0b98d7f59c`, `OPEN/Draft/BEHIND`; exact head has 3 success / 1 skipped / 3 queued (production-like build, source metadata, production-like contract). It is evidence/report handoff, not Product integration, live proof or owner visual acceptance. Earlier candidate patch and receipts remain historical exact-candidate evidence; do not infer current product coverage or use old baseline as signoff. Related existing PR/issue links and the handoff live in the report below.
- Повторный Gmail поиск вернул только старые GitHub bot release-witness messages; Drive — прежние архивы без нового применимого документа. В GitHub #2520 owner staffing readback говорит, что G09 writer availability/ACK — blocker и G09 Product PR отсутствует; TACTILE — только потенциальный co-review/fallback после явной передачи полномочий. #2454 W428 сохраняет MAPS correctness queue отдельно от будущего genealogy renderer. Это роли/направления, не делегирование данному session branch; не открывать конкурирующий UI writer, PR или интеграцию.

**Evidence boundary:** candidate build/checks, extracted/source tests, real-browser proof, native-device proof, deployed/live witness и owner visual signoff — разные уровни. Не переносить evidence между SHA, не объявлять release accepted только по PR checks, не заявлять owner visual acceptance без owner review exact candidate.

Agent/session identity and archived W393/W401 evidence are recorded in the existing [A06 KONTUR review](../reviews/super-max-grandmaster/2026-12-06/A06-KONTUR.md). Обновлять эту контрольную точку только при материальном изменении barrier, статуса PR или evidence. Не создавать параллельную матрицу/отчёт/suite; audit branch происходит от `3f8f9d9d` и не является точным снимком текущего `main`.
