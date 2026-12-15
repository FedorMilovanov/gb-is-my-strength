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
  (исторический design intent, перепроверять против текущего кода).
- Research: [библейский атлас и гео-досье](https://github.com/FedorMilovanov/Research/tree/main/БИБЛЕЙСКИЙ%20АТЛАС);
  действующая authority внутри каталога определяет статус локализаций.
- AuditRepo: [MASTER_BUG_MATRIX](https://github.com/FedorMilovanov/AuditRepo/blob/main/projects/gb-is-my-strength/verified/MASTER_BUG_MATRIX.md);
  подтверждённые дефекты и их disposition записываются там, не здесь.
- Публикация: фактический `publication` в каждом route.json, route ownership,
  build output и отдельный LIVE witness; `ready` не равен `hub: featured`.

Кандидат выпуска Авраама: [выбранная редакция W13 и условия её выпуска](avraam-release.md).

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

**Исторический checkpoint (source 80421c96; не release authority):**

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

### Контрольная точка 2026-12-05

- Source anchor: [80421c96](https://github.com/FedorMilovanov/gb-is-my-strength/commit/80421c9685a99b6d9c76d5e9f8cf844ba1271a9c).
  Инвентарь просмотрен по route.json; Авраам — featured, Исход — ready, withheld;
  остальные карты — placeholder/draft. Это snapshot source, не LIVE acceptance.
- [PR #2445](https://github.com/FedorMilovanov/gb-is-my-strength/pull/2445) —
  исправление атрибуции консервативной хронологии Авраама и даты Исхода;
  exact-head CI и browser readback остаются условиями приёмки.
- Research authority Пи-Гахирофа предписывает uncertainty-area и три коридора.
  В raw Ishod JSON есть точка и `consensus` для Баллаха; необходимо сверить
  effective projection, не объявляя отсутствие реализации лишь по raw JSON.
- Следующие действия: приёмка #2445; целевой Avraam browser/geometry baseline
  и фактологическая сверка Ur dossier; проверка effective projection Ishod
  read-only. Выявленные подтверждённые дефекты направлять в существующую
  AuditRepo matrix; не публиковать карты без применимых gates и owner review.

Обновлять эту контрольную точку только при изменении направления, evidence,
существенном результате или handoff. Не создавать отчёт после каждого коммита.
