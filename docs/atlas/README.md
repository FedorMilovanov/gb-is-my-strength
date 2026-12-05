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
