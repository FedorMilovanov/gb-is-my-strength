# A03 — published-geometry visibility witness (handoff, PATCH-ONLY)

**Статус:** handoff для владельца #2448. Product-файлы в этой ветке не редактируются:
поставляются готовый файл и идемпотентный helper, которые применяет владелец.
**Input:** критерий владельца [7458390257](https://github.com/FedorMilovanov/gb-is-my-strength/pull/2448#issuecomment-7458390257)
(bbox недостаточен, нужна фактическая видимость/клиппинг и отдельная доступность подписи,
без произвольного порога площади) и ревью кандидата [7458588638](https://github.com/FedorMilovanov/gb-is-my-strength/pull/2448#issuecomment-7458588638)
(перечисление только существующих элементов даёт vacuous pass, если рендерер потеряет
слой/группу/подпись) и замечание владельца [7458859042](https://github.com/FedorMilovanov/gb-is-my-strength/pull/2448#issuecomment-7458859042)
про подпись масштаба.

## 1. Что поставляется

| файл | назначение |
| --- | --- |
| `patches/atlas-export-visibility.patched.js` | полный `scripts/atlas-export-sheet.js` = транзакционный патч + expectation-driven visibility witness + сверка класса масштаба, 384 строки, sha256 `97d286bfa9b403cf3e1201ef08e5dbffad9b4792e8b13f9643f33b4c48cf7b36` |
| `patches/apply-a03-export-visibility.sh` | helper: пинуется на blob `02d507b6219313ada4ab50f14a8dc6f2769d38f2` (файл **после** транзакционного патча), иначе отказ с exit 1 |
| `A03-export-visibility-verify.cjs` | harness: одноразовая копия из базового дерева, три helper'а, калибровка шума, три позитива (`ishod`, `pavel`, `avraam`) и 14 негативов, 282 строки, sha256 `60efb3894184977b807531318e0dc7478d351288aa10d245b68fecfbc1469cf0` |

Порядок применения: `apply-a03-corridor-gate.sh` → `apply-a03-export-transaction.sh` →
`apply-a03-export-visibility.sh`. Каждый helper проверяет `git hash-object` цели;
повторное применение — exit 1.

Аргументом harness'а может быть настоящий checkout: `.git`, `node_modules`, `dist`,
`.astro`, `.cache`, `coverage` не копируются, `node_modules` базового дерева
симлинкуется в снимок, поэтому `playwright-core`/`pngjs` находятся без `NODE_PATH`
(в отчёт пишется `copied: { skipped, nodeModulesLinked }`).

## 2. Что проверяется (после ревью — expectation-driven)

Ожидаемый набор берётся из резолвера, а не из DOM: `renderCurrentSheet()` возвращает
`uncertainty`, из него берутся `featureId` и `shortLabel`. Второго списка PH-ID и
отдельного валидатора нет.

1. **Структурный контракт.** На каждый `featureId` — ровно одна группа
   `g[data-uncertainty-corridor]`, внутри ровно один `path` и ровно один непустой `text`,
   текст совпадает с `shortLabel` авторитета. Группы с неизвестным `featureId` —
   отказ. Для листа без authority ожидаемое множество пусто, и любая группа коридора
   считается ошибкой — пустой набор корректен именно для таких листов.
2. **Видимость на опубликованных байтах.** `getBBox()` пути пересекает `viewBox`;
   `getBBox()` подписи целиком внутри `viewBox`; затем пиксельная дельта (снимок области
   элемента → `visibility:hidden` только ему → второй снимок) требует ≥ 1 изменённый
   пиксель. Ноль изменений = контур за клипом / под плитой картуша / не нарисован.
3. Проверка стоит до `assertStagedArtifacts`/promotion: при любом отказе предыдущее трио
   остаётся байт-в-байт.

Порог площади не вводится. Единственное число — `AA_NOISE = 24` на канал, и оно
откалибровано: повторный снимок того же участка в том же прогоне даёт дельту 0.

## 3. Результаты

Node v22.23.4, Chromium 153.0.8010.0, playwright-core 1.64.1, pngjs 7.0.0; база — точный
head #2448 `71b2d960af272ab857bd8b0807d5407add1be044`. Позитив: exit 0, опубликованный SVG
`93283ead…` — тот же, что без патча.

**Структурные негативы (регрессия рендерера вносится только в одноразовую копию,
хук `A03_FIXTURE` в поставляемом патче отсутствует):**

| фикстура | диагностика |
| --- | --- |
| потерян весь uncertainty-layer | `PH-CAND-NORTH: expected exactly one corridor group, found 0` (и для остальных) |
| потеряна одна группа | `PH-CAND-BITTER: expected exactly one corridor group, found 0` |
| потерян `path` | `PH-CAND-NORTH: expected exactly one path, found 0` |
| потеряна подпись | `PH-CAND-NORTH: expected exactly one label, found 0` |
| пустая подпись | `PH-CAND-NORTH: empty label` |
| дубль `featureId` | `PH-CAND-NORTH: expected exactly one corridor group, found 2; PH-CAND-BALLAH: … found 0` |

**Геометрические/визуальные негативы:**

| фикстура | диагностика |
| --- | --- |
| геометрия вне листа (`M5000,5000 …`) | `PH-CAND-NORTH path: outside sheet viewBox` |
| bbox пересекает лист, контур под плитой картуша | `PH-CAND-NORTH path: not painted in published SVG (delta 0)` |
| подпись обрезана краем | `PH-CAND-NORTH label: clipped by sheet viewBox` |
| подпись под картушем | `PH-CAND-NORTH label: not painted in published SVG (delta 0)` |
| подпись вне листа | `PH-CAND-NORTH label: outside sheet viewBox` |

Все 14 фикстур: exit 1, трио байт-в-байт, `.stage-*`/`.bak-*` — 0. После фикстур
authority восстанавливается, повторный экспорт exit 0, SVG побайтово тот же.

Диагностические величины на реальном листе: `viewBox [10, 499.7, 1310, 1366.4]`, плита
картуша `[36, 519.17, 512.7, 691.42]`; дельта коридора `PH-CAND-NORTH` — 6146 px по пути
и 557 px по подписи.


## 3a. Класс масштаба: подпись не должна врать о своей калибровке

Замечание владельца [7458859042](https://github.com/FedorMilovanov/gb-is-my-strength/pull/2448#issuecomment-7458859042):
экспортёр сверяет `data-scale-status` и `data-km-per-unit`, но не пользовательскую подпись.
Добавлено ровно это, и ничего сверх:

- `kmPerUnit === null` → в `.scale-furniture` должна быть **ровно одна** подпись
  «Масштаб условный» и **не должно** быть числовых значений (`/≈\s*\d/`);
- `kmPerUnit !== null` → подписи «Масштаб условный» быть не должно, числовая шкала —
  должна.

**Что намеренно не проверяется:** само число. У калиброванных листов подпись шкалы —
номинальная «≈200 км» (бар = 200 SVG-единиц × `kmPerUnit`, то есть 184 км при 0.92), это
дизайн бара, а не ошибка; сверять «≈200» с `200 × kmPerUnit` значило бы вводить новое
семантическое требование. Поэтому ассертится класс калибровки, а не значение.

Практический контекст: подпись «Масштаб: 1 SVG-единица ≈ 0.92 км» вообще не считается
движком — она зашита в `karty/_engine/base-geo.svg:5`, то есть каждый лист получает её
из общей базы. Проверка класса ловит случай, когда лист калиброван иначе (например
`nachalo`: `data-km-per-unit="0.854"`, подписи из базы нет вовсе) или когда база и
`space.kmPerUnit` разъедутся.

| фикстура | слага | диагностика |
| --- | --- | --- |
| у условного листа убрана подпись | `pavel` | `Условный масштаб без ровно одной подписи «Масштаб условный» (0)` |
| у условного листа появилось число | `pavel` | `Условный масштаб содержит числовые значения: Масштаб условный ≈120 км` |
| калиброванный помечен как условный | `avraam` | `Калиброванный масштаб помечен как условный` |

Позитивы: `ishod` (калиброван), `pavel` (условный, `data-km-per-unit` отсутствует),
`avraam` (калиброван, подпись из базы) — все exit 0.

## 4. Совместимость

На дереве со всеми тремя патчами: resolver-harness 5/5 (12/12 решений, patched accept
2/12 против unpatched 11/12), транзакционный harness 4/4, visibility harness `pass: true`
(14 фикстур + три позитива + отказ повторному применению helper'а).

## 5. Грамматика пути: документируется, не расширяется

Принимается ровно `M x,y` → (`L x,y` | `C x,y x,y x,y`)* → `Z` (заглавные, пары через
запятую, пробелы/табы/переводы строк между командами допустимы). Не принимается, хотя это
валидный SVG: нижний `z`, пары через пробел, неявный lineto, относительные `m/l`, `H`/`V`,
дуги `A`, экспонента, знак `+`, два подпути. Формат fail-closed и осознанно узкий; его
надо зафиксировать в контракте, иначе генерация пути инструментом (Figma/Illustrator дают
относительные команды и пробельные пары) упадёт с общей ошибкой
`invalid governed corridor: <id>`.

## 6. Граница этого handoff

- Проверяется **опубликованный SVG**: то, что реально уйдёт в `images/atlas-export/*.svg`.
  Растровые файлы (preview/hires) этой проверкой не свидетельствуются — их покрывает
  транзакционный патч (размеры и сохранность трио), но не пиксельная семантика.
- Свидетельство ограничено листами с `uncertainty` в authority; для остальных листов
  проверка структурно пустая (и это проверяется: лишняя группа — отказ).
- Частичное обрезание пути допускается (видима часть — достаточно); для подписи
  требование строгое. Содержательного минимума видимости сверх «≥ 1 пикселя» намеренно
  нет — его нельзя вводить без отдельного обоснования.
- Интеграция и финальный exact-head exporter gate — за #2448; этот файл остаётся
  проверенным handoff'ом, а не конкурирующей реализацией.

## 7. Цена и зависимости

20 с вместо 13 с на лист с коридорами (≈ +7 с, 12 снимков областей); листы без
`uncertainty` не платят ничего. `pngjs` уже в `devDependencies` и уже используется
`scripts/visual-parity-screenshots.js` — новых зависимостей нет. Проверка выполняется при
viewport 1536×960 и DPR 1; условие «≥ 1 пиксель» от масштаба не зависит.

## 8. Как воспроизвести

```bash
NODE=/path/to/node            # ровно 22.23.4
export LD_LIBRARY_PATH=/path/to/chromium/libs/lib
export GB_PLAYWRIGHT_CHROMIUM=/path/to/chromium
# NODE_PATH не нужен: зависимости берутся из checkout'а harness'а
# или из `node_modules` аудируемого дерева (второй аргумент).

$NODE audit/arena-cohort/2026-12-05/A03-export-visibility-verify.cjs \
  /path/to/unpatched-71b2d960 /tmp/a03-vis-evidence
```

## 9. Evidence

- `audit/evidence/a03-geometry-2026-12-05/export-visibility-verification.json` — helper'ы и
  коды возврата, хеши патченных файлов, калибровка шума, три позитива, 14 фикстур,
  финальный повторный экспорт. Прогон сделан из имитации checkout'а
  (дерево `71b2d960` + `.git/HEAD` + симлинк `node_modules`) без `NODE_PATH`:
  `copied.nodeModulesLinked: true`, позитивы exit 0, 14/14 фикстур exit 1, SVG всех
  позитивов совпал с предыдущим прогоном byte-for-byte.
- `audit/evidence/a03-geometry-2026-12-05/gate-verification-with-visibility.json` —
  resolver/exporter harness на дереве со всеми тремя патчами.
- `audit/evidence/a03-geometry-2026-12-05/export-transaction-verification-with-visibility.json` —
  транзакционный harness на том же дереве.
