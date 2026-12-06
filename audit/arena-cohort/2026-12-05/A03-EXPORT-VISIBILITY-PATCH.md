# A03 — published-geometry visibility witness (handoff, PATCH-ONLY)

**Статус:** handoff для владельца #2448. Product-файлы в этой ветке не редактируются:
поставляются готовый файл и идемпотентный helper, которые применяет владелец.
**Input:** критерий владельца [7458390257](https://github.com/FedorMilovanov/gb-is-my-strength/pull/2448#issuecomment-7458390257)
(bbox недостаточен, нужна фактическая видимость/клиппинг и отдельная доступность подписи,
без произвольного порога площади) и ревью кандидата [7458588638](https://github.com/FedorMilovanov/gb-is-my-strength/pull/2448#issuecomment-7458588638)
(перечисление только существующих элементов даёт vacuous pass, если рендерер потеряет
слой/группу/подпись).

## 1. Что поставляется

| файл | назначение |
| --- | --- |
| `patches/atlas-export-visibility.patched.js` | полный `scripts/atlas-export-sheet.js` = транзакционный патч + expectation-driven visibility witness, 365 строк, sha256 `60b27e6a529c00511415c0a2b2cf10ac815b41373a1c4ce2d4d079eeefd29171` |
| `patches/apply-a03-export-visibility.sh` | helper: пинуется на blob `02d507b6219313ada4ab50f14a8dc6f2769d38f2` (файл **после** транзакционного патча), иначе отказ с exit 1 |
| `A03-export-visibility-verify.cjs` | harness: одноразовая копия из базового дерева, три helper'а, калибровка шума, позитив и 11 негативов |

Порядок применения: `apply-a03-corridor-gate.sh` → `apply-a03-export-transaction.sh` →
`apply-a03-export-visibility.sh`. Каждый helper проверяет `git hash-object` цели;
повторное применение — exit 1.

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

Все 11 фикстур: exit 1, трио байт-в-байт, `.stage-*`/`.bak-*` — 0. После фикстур
authority восстанавливается, повторный экспорт exit 0, SVG побайтово тот же.

Диагностические величины на реальном листе: `viewBox [10, 499.7, 1310, 1366.4]`, плита
картуша `[36, 519.17, 512.7, 691.42]`; дельта коридора `PH-CAND-NORTH` — 6146 px по пути
и 557 px по подписи.

## 4. Совместимость

На дереве со всеми тремя патчами: resolver-harness 5/5 (12/12 решений, patched accept
2/12 против unpatched 11/12), транзакционный harness 4/4, visibility harness `pass: true`
(11 фикстур + позитив + отказ повторному применению helper'а).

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
export NODE_PATH=/path/to/playwright-core+pngjs/node_modules
export LD_LIBRARY_PATH=/path/to/chromium/libs/lib
export GB_PLAYWRIGHT_CHROMIUM=/path/to/chromium

$NODE audit/arena-cohort/2026-12-05/A03-export-visibility-verify.cjs \
  /path/to/unpatched-71b2d960 /tmp/a03-vis-evidence
```

## 9. Evidence

- `audit/evidence/a03-geometry-2026-12-05/export-visibility-verification.json` — helper'ы и
  коды возврата, хеши патченных файлов, калибровка шума, позитив, 11 фикстур, финальный
  повторный экспорт.
- `audit/evidence/a03-geometry-2026-12-05/gate-verification-with-visibility.json` —
  resolver/exporter harness на дереве со всеми тремя патчами.
- `audit/evidence/a03-geometry-2026-12-05/export-transaction-verification-with-visibility.json` —
  транзакционный harness на том же дереве.
