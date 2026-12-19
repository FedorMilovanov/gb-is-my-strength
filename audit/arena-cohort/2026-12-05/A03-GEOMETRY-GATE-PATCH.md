# A03 · RISMER — проверенный патч geometry-gate для #2448 (handoff владельцу)

**Статус:** PATCH-ONLY · runtime #2448 не изменён · конкурирующий PR не создан
**Дата:** 2026-12-06 · слот A03 (геометрия, SVG/PNG, экспорт, вырожденные контуры)
**База патча:** exact HEAD #2448 `71b2d960af272ab857bd8b0807d5407add1be044`
**Файл:** `scripts/lib/atlas-effective-route.js`: geometry-gate (строка `59` + helper) и
route-gap boundary вместо случайного равенства стадий (см. §2)
**Патч:** `audit/arena-cohort/2026-12-05/patches/atlas-effective-route.patched.js`
(316 строк вместо 132: +184 helper'ов, замен и общего render-input guard; sha256 `460d2cd0bf0d19ac757f6ba6173b96bdbf351ad077d6d23c63b5a04f7e0838a7`)
+ идемпотентный helper
`patches/apply-a03-corridor-gate.sh`, который отказывается писать, если base blob не
`e33915e55dc1a2c131420ac2802bfa87d60e0741`

Владелец #2448 в W219/W230/W243/W244 сформулировал границы repair'а; A03 не имеет права
редактировать его runtime-файлы (подтверждено в [closeout](https://github.com/FedorMilovanov/gb-is-my-strength/pull/2462#issuecomment-7446700746)).
Поэтому здесь — воспроизводимый патч и его независимая проверка, а не отдельная ветка runtime'а.

## 1. Первопричина (FACT)

`scripts/lib/atlas-effective-route.js:59` проверяет `d` только allowlist'ом символов
`/^M[0-9., ML CZ-]+Z$/`. Это не разбор path и не геометрия: проходят нулевой контур,
`M1Z`, валидный префикс с мусорным суффиксом, коллинеарный «нулевой» треугольник и
compound-контур со взаимно гасящейся намоткой. Экспорт после этого пишет SVG + preview + hires
с exit 0 (предыдущий witness: `A03-GEOMETRY-CONTRACT.md` §3).

## 2. Что делает патч

- добавляет `corridorArea(d)` — ограниченную явную грамматику `M/L/C/Z` (только заглавные
  команды, пары через запятую, конечные десятичные числа), требующую **один замкнутый
  подконтур** и полное потребление строки; неподдерживаемые команды, лишние subpath,
  мусор после `Z`, незакрытый контур и нечисловые значения → `null`;
- считает точный знаковый интеграл площади (полиномы Бернштейна для кубик), нормируя на
  extent и отбрасывая `|twice| <= 1e-10`; нулевая/взаимно гасящаяся площадь → `null`;
- заменяет regex-проверку на `corridorArea(c.d) !== null`.
- заменяет случайное `stop.stage === historical.stage` в route-gap guard на авторский
  порядок остановок: `breakAfter` — единственный отображаемый останов, место с коридором
  стоит в разрыве между ним и следующей отображаемой остановкой (исправленный порядок
  Ex 13:20→14:2: Etham, затем Pihahiroth), по обе стороны разрыва есть отображаемые
  остановки, координаты конечны, стадии вдоль маршрута не убывают, стадия следующего
  останова строго больше стадии `breakAfter`. Старый продуктовый порядок (Pihahiroth
  перед Etham, равные стадии) принимается только при точном совпадении и позиции, и
  отношения стадий — как явно распознанная legacy-версия, а не «соседство близко».
  Текстовая коррекция KANON (#2466: etham 0, pihahiroth 1) больше не ломает экспорт,
  сам разрыв и запрет интерполяции через воду сохраняются.

Проверено применение helper'а на свежей копии snapshot: результат байт-в-байт совпадает с
проверенным патченным файлом (sha256 `460d2cd0bf0d19ac757f6ba6173b96bdbf351ad077d6d23c63b5a04f7e0838a7`);
повторный запуск на уже изменённом файле корректно отказывает (exit 1).

Ошибка остаётся прежней и конкретной: `Atlas effective route: invalid governed corridor: PH-CAND-NORTH`.
Отказ происходит **до** `renderSheet()`/записи артефактов, поэтому вместе с path не публикуются
ни `<text>`/`<title>` коридора, ни cartouche-легенда, ни `aria-label` слоя (policy (a) из W243).
Транзакционность записи (W244) патч **не** закрывает — это отдельная часть repair'а.

## 3. Проверка патча (всё воспроизведено, не пропущено)

Окружение: Node `v22.23.4` (соответствует `engines.node >= 22.23.4` проекта), Playwright `1.65.2`,
Chromium `158.0.8127.0`. Snapshot и патченная копия — disposable, вне git.

### 3.1 Resolver-матрица

| fixture | unpatched | patched | ожидание |
| --- | --- | --- | --- |
| actual authority (3 действительных path) | accept | accept | accept |
| `M10,10 L100,10 L100,100 Z` (triangle control) | accept | accept | accept |
| `M292,866 L292,866 L292,866 Z` | accept | **reject** | reject |
| `M1Z` | accept | **reject** | reject |
| `M10,10 L100,10 L100,100 Z M1Z` (W208 suffix) | accept | **reject** | reject |
| `M10,10 L100,100 L150,150 Z` (W208 collinear) | accept | **reject** | reject |
| `M10,10 L100,10 L100,100 Z M10,10 L100,100 L100,10 Z` (W210 winding) | accept | **reject** | reject |
| `M10,10 L100,10 L100,100` (unclosed) | reject | reject | reject |
| BALLAH `M292,866 L292,866 L292,866 Z` | accept | **reject** `PH-CAND-BALLAH` | reject |
| BALLAH `M1Z` | accept | **reject** `PH-CAND-BALLAH` | reject |
| BITTER `M292,866 L292,866 L292,866 Z` | accept | **reject** `PH-CAND-BITTER` | reject |
| BITTER `M1Z` | accept | **reject** `PH-CAND-BITTER` | reject |

Unpatched даёт 3/12 корректных вердиктов, patched — 12/12; отказ всегда называет именно тот
`featureId`, чья геометрия отклонена (проверены NORTH, BALLAH и BITTER по отдельности). Каждая
строка получена в отдельном процессе (свежий require, без кэша модуля).

### 3.2 Штатный экспорт на патченной копии

| fixture | exit | файлов | диагностика |
| --- | --- | --- | --- |
| actual authority | 0 | svg + preview 1536×960 + hires 6144×3840 | — |
| zero contour | 1 | 0 | `invalid governed corridor: PH-CAND-NORTH` |
| `M1Z` | 1 | 0 | то же |
| valid prefix + malformed suffix | 1 | 0 | то же |
| collinear | 1 | 0 | то же |
| opposite winding | 1 | 0 | то же |

Положительный контроль в браузере: `g[data-uncertainty-corridor="PH-CAND-NORTH"] > path` с исходным
`M292,866 C328,842 376,846 425,876 L428,918 C384,904 342,908 300,936 Z`, `getTotalLength() = 387.84`,
`getBBox() = 136 × 85.59`, подпись «Северный», 3 группы коридоров.

### 3.3 Патч не меняет положительный артефакт

SVG, экспортированный патченной копией, **побайтово равен** SVG исходного snapshot:
sha256 `93283ead494988eb04942ca17241ce1f147503915abb3cec866224d02577b5d6` — тот же хеш, что
зафиксирован в предыдущем witness. То есть gate не подменяет и не нормализует действительную геометрию.

### 3.4 Browser paint witness для всех трёх действительных коридоров

Независимо от аналитической площади патч проверен на фактической заливке в Chromium:
`isPointInFill()` в 32×32 центрах ячеек bbox каждого path экспортированного SVG.

| feature | `getTotalLength()` | bbox | hits / 1024 |
| --- | ---: | --- | ---: |
| PH-CAND-NORTH | 387.8398 | 136 × 85.59 | 685 |
| PH-CAND-BALLAH | 382.0241 | 122 × 93.54 | 702 |
| PH-CAND-BITTER | 393.4565 | 132 × 93.79 | 718 |

Числа совпадают с независимым witness'ом владельца (W210: 685 / 702 / 718 из 1024), то есть патч
не меняет видимую заливку действительных коридоров. Это browser-уровень, а не пересчёт формулы.

### 3.5 Сохранность предыдущего trio при отказе

Сценарий: сначала успешный экспорт с действительной authority (три файла опубликованы), затем та же
копия с `M292,866 L292,866 L292,866 Z` без очистки выходного каталога.

- exit 1, diagnostic `invalid governed corridor: PH-CAND-NORTH`;
- SVG, preview и hires остаются байт-в-байт прежними (sha256 всех трёх совпадают до и после) —
  гейт ничего не заменяет и не публикует новую версию при отказе.

Это не заменяет требование W244 о staging/атомарной замене на поздних raster-сбоях: там речь о
частичной записи *успешно прошедшей* геометрию, а здесь отказ происходит до записи.

### 3.6 Смежные проверки

- `node scripts/atlas-data-check.js` на патченной копии: **exit 0**, «123 мест + 14 эпох + 3 дорог +
  77 персон + 40 событий + 66 книг валидны; покрытие карт полное (144 вхождений в 11 картах)»;
  на исходном snapshot — тот же результат.
- `node scripts/atlas-build-sheet.js` (все листы) на патченной копии: **exit 0**, 11 листов
  собраны (`grep '^\[sheet\]' | wc -l` = 11).

Данные: `audit/evidence/a03-geometry-2026-12-05/gate-verification-with-visibility.json`,
`patched-atlas-data-check.log`, `patched-atlas-build-sheet.log`.
Harness: `audit/arena-cohort/2026-12-05/A03-geometry-gate-verify.cjs`
(`node A03-geometry-gate-verify.cjs <original> <patched> <evidence-dir>`).

### 3.7 Route-gap boundary и композиция с KANON (#2466)

Старый guard требовал `stop.stage === historical.stage`: в авторском маршруте `etham` и
`pihahiroth` делили стадию 1, а текстовая коррекция #2466 (`etham` 0, `pihahiroth` 1)
ломала композицию `#2448+#2466` — `route gap boundary is no longer valid` ещё до рендера.

Теперь проверяется авторский порядок, а не совпадение стадий. Положительный witness —
**реальные байты** исправленного KANON `39a65aec:karty/ishod/route.json`
(sha256 `d16f9e970efea1e23d0bbae68394615d488e900df0803c6ada8c8a39cd7a6ab7`; те же байты у
`460557bbd`, `5d48e51d` и `fd454a29`, то есть у текущих head'ов #2466), а не синтетическая
правка одной стадии: `etham` 0 стоит в массиве перед `pihahiroth` 1. Инвариант:

- `breakAfter` и место коридора существуют и уникальны; место коридора не является остановом;
- `breakAfter` отображаемый (целая стадия, конечные `x`/`y`, не region/cand/lot/noRoute/asRegion);
- разрыв внутренний: отображаемые остановки есть до и после него, их стадии не убывают,
  стадия следующего строго больше стадии `breakAfter`;
- исправленный порядок: `placeAt === stopAtPlaces + 1` и `stage(uncertainty) === stage(stop) + 1`;
- legacy-порядок продукта `71b2d960`: `placeAt === stopAtPlaces - 1` и равные стадии —
  принимается только при точном совпадении обоих условий (явно распознанная версия байтов).

| fixture (`route.json`) | unpatched | patched | ожидание |
| --- | --- | --- | --- |
| authored legacy `71b2d960` (Pihahiroth перед Etham, стадии 1/1) | accept | accept | accept |
| KANON `39a65aec` точные байты (Etham 0 → Pihahiroth 1) | **reject** | accept | accept |
| останов отсутствует | reject | reject | reject |
| останов последний | reject | reject | reject |
| нечисловая координата останова | reject | reject | reject |
| немонотонные стадии (`marah` 0) | accept | **reject** | reject |
| произвольное соседство: Pihahiroth за Etham при равных стадиях | accept | **reject** | reject |
| несовпадение стадии: Pihahiroth за Etham со стадией 3 | reject | **reject** | reject |
| дубликат останова | accept | **reject** | reject |
| W349 control: исправленные стадии (Etham 0, Pihahiroth 1) при неверном порядке | reject | **reject** | reject |
| W349 control: исправленный порядок при равных стадиях (`0`/`0`) | accept | **reject** | reject |
| W349 control: нет Etham | reject | **reject** | reject |
| W349 control: нет authority | reject | **reject** | reject |

Композиционный экспорт `ishod` на патченном дереве (реальный resolver + sheet + exporter,
а не только предикат):

| вариант маршрута | источник | sha256 `route.json` | exit | коридоров | подпутей | узлов `pihahiroth` | PNG |
| --- | --- | --- | --- | --- | --- | --- | --- |
| authored legacy | `71b2d960:karty/ishod/route.json` | `14d2fb78a047…` | 0 | 3 | 2 | 0 | 1536×960 / 6144×3840 |
| KANON corrected | `39a65aec:karty/ishod/route.json` | `d16f9e970efe…` | 0 | 3 | 2 | 0 | 1536×960 / 6144×3840 |

«Отдельных узлов 0» — `data-pid="pihahiroth"` встречается ровно трижды, и все три — сами
`g.uncertainty-corridor`; точки-остановки с этим id на листе нет. Авторский SVG остаётся
`93283ead494988eb04942ca17241ce1f147503915abb3cec866224d02577b5d6`; KANON-вариант меняет
этапную семантику (другой хеш), но сохраняет три коридора, два подпути и оба растра.

## 4. Ограничения (не выдавать за большее)

1. `corridorArea` — консервативный witness **знаковой** площади, а не площади заливки:
   самопересекающийся контур может иметь ненулевой signed area при ином painted area, и наоборот.
   Грамматика намеренно узкая: только текущая authored-форма `M C L C Z`.
2. Патч не доказывает видимость в viewport, минимальный визуальный размер, отсутствие
   самопересечений и корректность растра — для этого нужны browser/raster-проверки (они есть
   только для положительного контроля).
3. Патч не реализует staging/атомарную замену трёх артефактов (W244) и не добавляет
   CI-интеграцию теста: это решение владельца #2448 в его полосе.
4. Route-gap проверка фиксирует порядок остановок и монотонность стадий, но не судит о
   библейской семантике самих стадий. Любое иное соседство (включая «перестановку на одну
   позицию» без согласованного отношения стадий) отвергается fail-closed: gate требует
   осознанного обновления границы, а не молчаливого принятия. Legacy-порядок продукта
   принимается как отдельная распознанная версия байтов; после интеграции KANON-порядка
   он станет недостижим, и фикстура это покажет.
5. Проверка выполнена на disposable-копии exact HEAD; в моей ветке runtime не менялся.

## 5. Handoff

Патч предлагается владельцу #2448 как единственное изменение файла
`scripts/lib/atlas-effective-route.js`: заменить его версией
`patches/atlas-effective-route.patched.js` (или прогнать helper). A03 готов после его нового implementation SHA прогнать
эту же матрицу независимо (resolver + полный экспорт + известный known-good trio) и дать
read-only review. Ветки, PR или комментарии в чужих файлах не создавались; #2448 остаётся Draft/HOLD
до его собственного прогона acceptance-матрицы W219.

Патч уже учитывает композицию с #2466: route-gap boundary проверяет фактический порядок
остановок и монотонность стадий, а не их равенство, поэтому исправленный порядок
(`etham` 0 → `pihahiroth` 1) проходит и резолвер, и полный экспорт на **точных байтах**
`39a65aec:karty/ishod/route.json`. Legacy-порядок продукта `71b2d960` продолжает проходить
как явно распознанная версия, пока интеграция #2466 не заменит байты.
После синхронизации #2448 с #2466 тот же harness (resolver + route-gap + полный экспорт)
прогоняется на новом exact head без изменения кода.

### 5.1 Пакет интеграции (для ветки #2448, не для копирования байтов вслепую)

Порядок применения и пины (все helper'ы сверяют base blob и падают, если файл не тот):

| шаг | helper | что меняет | sha256 результата |
| --- | --- | --- | --- |
| 1 | `patches/apply-a03-corridor-gate.sh` | `scripts/lib/atlas-effective-route.js` (geometry gate + route-gap по порядку остановок) | `460d2cd0…` |
| 2 | `patches/apply-a03-export-transaction.sh` | `scripts/atlas-export-sheet.js` (staging, журнал промоции со строгой схемой, recovery, fail-closed) | `7a9c4428…` |
| 3 | `patches/apply-a03-export-visibility.sh` | `scripts/atlas-export-sheet.js` + visibility witness (пинуется на blob `48ba4e29…` из шага 2) | `4f911d75…` |
| 4 | `patches/apply-a03-sheet-engine.sh` | `scripts/lib/sheet-engine.js` (фильтр остановок = общий `isRenderableStop` из резолвера + fail-closed проверка кадра `sheet_viewport`) | `3062b5b4…` |
| — | без helper'ов | просто скопировать `patches/*.patched.js` поверх exact HEAD `71b2d960` в том же порядке | те же |

Проверка после применения:

```
GB_PLAYWRIGHT_CHROMIUM=<chromium> node A03-geometry-gate-verify.cjs <unpatched> <patched> <evidence>
GB_PLAYWRIGHT_CHROMIUM=<chromium> node A03-export-transaction-verify.cjs <patched> <evidence>
GB_PLAYWRIGHT_CHROMIUM=<chromium> node A03-export-visibility-verify.cjs <clean-base> <evidence>
```

Ожидания: gate 9/9 `pass: true` (resolver 12/12, routeGap 9/9, композиция authored + exact-KANON 2/2);
transaction 17/17; visibility `pass: true` (18 фикстур). Парк: 11/11 дважды, leftovers 0 —
`audit/evidence/a03-geometry-2026-12-05/export-park-journal*.json`.

### 5.2 Реальный composed tree `#2448 × #2466`

Слияние exact `71b2d960` с head'ом #2466 `460557bbd` — **чистое** (`git merge-tree --write-tree`
даёт tree `e697337948516a8033a6aa26180d741979e3c2df`, конфликтов нет). На этом дереве:

| состояние | `resolveEffectiveRoute('ishod')` | full export |
| --- | --- | --- |
| composed, без патчей | **reject**: `route gap boundary is no longer valid` | — |
| composed + три патча | **accept**: 11 places, 3 corridors | 11/11 листов, exit 0, leftovers 0 |

`ishod.svg` на composed-дереве: 3 коридора, 2 подпути маршрута, отдельных узлов `pihahiroth` — 0,
sha256 `59a9b3e6f53082acbf154d5a8316a87c4b4236808d95c8751a5157bd827eb930`; обе растровые версии
1536×960 и 6144×3840 на всех 11 листах. Второй прогон поверх готового парка — те же 11/11, leftovers 0.
Evidence: `export-park-composed.json`, `export-park-composed-rerun.json`.

Сверка всех 11 маршрутов на composed-дереве (`route-sweep-composed.json`): ровно одно расхождение
между unpatched и patched — `ishod` (было `route gap boundary is no longer valid`, стало 3 коридора).
Остальные 10 маршрутов без authority дают одинаковый вердикт до и после патча и `corridors = 0`,
то есть guard не задевает legacy-листы с параллельными стадиями.

### 5.3 Render-input boundary: W391/W392

Резолвер фильтрует целые стадии и проверяет координаты только у границы разрыва, а рендерер
(`scripts/lib/sheet-engine.js`) берёт **все** места с числовой стадией и интерполирует их
координаты. Поэтому дробная стадия (`2.5`) доезжала до SVG текстом, а отсутствующий `x`/`y` —
как `NaN` в `d`; осиротевший, дублирующийся или терминальный `via.after` тихо менял линию
(W391/W392). Границы в рендерере не было — только в резолвере, для одного `breakAfter`.

Guard добавлен в тот же общий модуль, который рендерер уже вызывает перед отрисовкой
(`assertEffectiveRoute` → `assertRenderInputGeometry` в `scripts/lib/atlas-effective-route.js`),
а сам рендерер переведён на общий предикат: `places.filter(p => typeof p.stage === 'number' && …)`
в `scripts/lib/sheet-engine.js` заменён на `places.filter(isRenderableStop)` с импортом из
резолвера. Это 4-я правка поставки (3 строки diff'а): без неё guard и рендерер держали бы две
копии одного правила и могли разойтись. Логика отбора не изменилась побайтово — положительный
SVG совпадает с непатченным.

| контроль | результат |
| --- | --- |
| дробная стадия `marah.stage = 2.5` | reject, `non-integer stage 2.5` |
| нет `x` у `marah` / нет `y` у `marah` / нет `x` у `succoth` | reject, `no finite position` |
| `via.pts` с `undefined` | reject, `is not a finite [x, y]` |
| `via.after` на несуществующий стан | reject, `not a rendered route stop` |
| дублирующийся `via.after` | reject, `a duplicated entry silently wins` |
| `via.after` на последний стан | reject, `there is no segment left` |
| точка `overlays[].path` без `y` | reject |
| `verified_waypoints` без `x` | reject |
| реальные `ishod` и `avraam` | accept, без изменений |

### 5.4 W401: кадр проверяется в самом guard'е, а не только в рендерере

W401 указал на границу, которую я оставил открытой: сначала проверка `sheet_viewport` жила только
в `sheet-engine`, то есть после резолвера, и прямой вызов `assertRenderInputGeometry()` принимал все
восемь его негативов. Перенёс проверку в guard — он читает `meta.sheet_viewport`, затем
`meta.viewport_init`:

| контроль | результат |
| --- | --- |
| объявленный кадр `w = 0`, `w = -1800`, `w` отсутствует | reject `width … is not a positive finite number` |
| нет `cx` или нет `cy` | reject `has no finite center` |
| кадр не объект (`[600,400,1200]`) | reject `is not an object` |
| `viewport_init` вместо `sheet_viewport` с `w = 0` | reject |
| объявленного кадра нет и нет ни одного места с координатами | reject `no located place to derive a frame from` |

Проверка в рендерере осталась: она валидирует **вычисленный** bbox перед выбросом координат в SVG,
то есть другой факт, чем объявленный кадр. Итог: 11 реальных маршрутов проходят, положительный SVG
побайтово прежний, gate 9/9, кейсов в `renderInputGuard` — 37.

### 5.5 Добор W393: стадии вне списка, кампания, дырки в кортежах

W393 прислал delta и семь оставшихся негативов (viewport `w = 0`, `w = -1800`, отсутствующий `cx`;
стадии `99` и `-1`; точка пути кампании без `y`; место кампании без `x`), которые до этого
принимались. Внесены в тот же контракт guard'а, плюс то, что они вскрыли:

| контроль | результат |
| --- | --- |
| `sheet_viewport.w = 0`, `w = -1800`, нет `cx` | reject `Atlas sheet viewport is invalid`, проверка в рендерере (кадр считается там) |
| пустой bbox-fallback (нет конечных координат) | reject ещё на guard'е координат |
| `stage = 99`, `stage = -1` при 8 стадиях | reject `stage 99 outside [0, 8)` |
| `campaign.path` точка без `y`, `campaign.places` без `x`, `campaign` не объект | reject |
| дырка в кортеже (`[x, , ]`) у `route_via`, `overlays[].path`, `overlays[].labelPos` | reject |

Последняя строка — реальный дефект: `Array#every` пропускает дырки разреженного массива, поэтому
`value.every(Number.isFinite)` считал `[x, , ]` валидной точкой и печатал `NaN` в `d`/координаты.
`point()` теперь читает оба индекса явно. Все семь негативов W393 и три дырки — кейсы проверки
`renderInputGuard` (37 кейсов: 34 отказа, 3 положительных), новых suite нет.

Все 11 реальных маршрутов проходят guard (включая проверку `stage < route.stages.length`),
положительный SVG остаётся побайтово тем же, что у непатченного экспортёра, парк 11/11.

### 5.6 W397: 18 мутантов, 18 отказов

W397 исполнял 18 исходных мутантов W391–393 и получил 11/18: четыре W391 и шесть W392 проходили,
а семь W393 (кадр `w=0`, `w=-1800`, нет `cx`; `stage=99`, `stage=-1`; точка пути кампании без `y`;
место кампании без `x`) реальный `renderSheet` всё ещё принимал — с 74/1/4/6 невалидными токенами
в SVG.

Теперь эти семь replay'ятся через **тот же** `renderSheet`, а не только через guard, и все
отклоняются:

| мутант | слой, который поймал | сообщение |
| --- | --- | --- |
| `stage = 99`, `stage = -1` | guard (и рендерер, т.к. он его вызывает) | `stage 99 outside [0, 8)` |
| `campaign.path[1]` без `y` | guard | `campaign.path[1] is not a finite [x, y]` |
| `campaign.places[0]` без `x` | guard | `campaign.places[0] has no finite position` |
| `overlays[0].labelPos` c дыркой | guard | `overlays[0].labelPos is not a finite [x, y]` |
| три кадра из W401 | guard + рендерер | `sheet viewport …` |

Плюс два положительных контроля: `viewport-valid-renders` и новая проверка `rendererParity` —
`renderSheet('avraam')` на патченном и непатченном движке даёт один и тот же SVG
(sha256 `0d4ba5f4…`). Вторая половина паритета, `ishod`, уже покрыта `validSvgUnchangedByPatch`
через полный экспорт. Итого gate 9/9, кейсов в `renderInputGuard` — 37 (34 отказа, 3 принятия).

### 5.7 Совместимость с соседними Atlas-PR (KANON и Avraam)

Владельцу важно не только «патч применяется», но и «патч ничего не ломает у соседей».
Проверил два независимых риска.

**1. Файловых пересечений нет.** Открытые Atlas-PR не трогают ни один из трёх файлов поставки
(`scripts/atlas-export-sheet.js`, `scripts/lib/sheet-engine.js`, `scripts/lib/atlas-effective-route.js`):
#2445 (Avraam chronology), #2454 (non-point runtime), #2466 (KANON), #2460, #2463, #2467 — `collisions: none`.
Значит порядок вливания между ними и этой поставкой не создаёт конфликта.

**2. Новые проверки guard'а не отбрасывают чужие данные.**
- Все 11 KANON-маршрутов из головы #2466 (`6c271ab17`) и 11 маршрутов #2445 (`ceb11aff8`) проходят
  `assertRenderInputGeometry` — включая проверку `0 <= stage < route.stages.length`, кампанию и кадр.
- Байтовое сравнение рендера на KANON-байтах: **10/11 маршрутов побайтово совпадают** между
  непатченным и патченным движком. Одиннадцатый — `ishod`: непатченный движок **вообще отказывается**
  его рендерить (`route gap boundary is no longer valid`), патченный рендерит. Это ровно та причина,
  по которой KANON-байты Ishod не могут уехать без corridor gate.
- Evidence: `kanon-integration-compat.json` (по маршруту: sha256 до/после, байты, вердикт).

**3. Транспорт привязан к базе #2448, и это осознанно fail-closed.** Блобы трёх файлов:

| файл | #2448 `71b2d960` / live merge | main / #2466 / #2445 / #2454 |
| --- | --- | --- |
| `scripts/atlas-export-sheet.js` | `fa66af61…` | `69aa2c45…` |
| `scripts/lib/sheet-engine.js` | `f435ce71…` | `854af38e…` |
| `scripts/lib/atlas-effective-route.js` | `e33915e5…` | файла нет |

Поэтому `git apply` на дереве `main` **падает** (проверено: `patch does not apply` для exporter и
sheet-engine, `No such file or directory` для резолвера), а helper'ы на main-based ветках
отказываются писать, не совпав по `BASE_BLOB`. Это не дефект транспорта, а защита: патч
применяется к #2448 и к его live merge, а после вливания #2448 в `main` его надо пересобрать
против новой базы, а не «протолкнуть» вслепую.

### 5.8 Третий target: `#2448 × main` (актуальный `main`, не только #2466)

`git merge-tree --write-tree 71b2d960 origin/main` — чисто, tree `cae672e2…`. В этом слиянии
`scripts/atlas-export-sheet.js` равен `fa66af61…`, то есть **ровно тому base blob, на который
рассчитаны helper'ы**: все три патча применяются без rebase и без пересчёта `BASE_BLOB`.
`karty/ishod/route.json` здесь — авторские байты `14d2fb78…` (не KANON `d16f9e97…`), resolver
принимает их и до, и после патча (3 коридора).

| проверка на `#2448 × main` | результат |
| --- | --- |
| три helper'а | applied, `BASE_BLOB` совпал |
| транзакции | 17/17 (включая четыре native SIGKILL во время staging: 0/1/2/3 записанных файла) |
| полный экспорт | 11/11, exit 0, leftovers 0 |
| `ishod.svg` | 3 коридора, 2 подпути, отдельных узлов `pihahiroth` — 0 (три вхождения `data-pid` — сами коридоры) |

Evidence: `export-transaction-verification-maintree.json`, `export-park-maintree.json`.

**Свежий live-merge (после появления четвёртой правки).** `refs/pull/2448/merge` на 2026-12-05 =
`452ab4fa5` (head `71b2d960` в актуальный `main`). В этом дереве все четыре base blob'а совпадают с
записанными (`atlas-export-sheet.js` `fa66af61…`, `sheet-engine.js` `f435ce71…`,
`atlas-effective-route.js` `e33915e5…`), то есть все четыре helper'а применяются без rebase. На
этом дереве: gate 9/9 `pass: true`, парк 11/11 (leftovers 0), а три патченных файла побайтово равны
файлам на `71b2d960`, на которых прогнаны транзакции 17/17. Evidence:
`gate-verification-merge-tree.json`, `export-park-merge-tree.json`.

Оба пути интеграции проверены и эквивалентны: дерево, собранное тремя helper'ами, и дерево,
собранное копированием `patches/*.patched.js` поверх `71b2d960`, совпадают побайтово
(`sha256` route `460d2cd0…`, sheet `4f911d75…`, `diff -rq scripts` чист). На копии-дереве прогнаны
gate 9/9 и transaction 17/17 (`gate-verification-plaincopy.json`,
`export-transaction-verification-plaincopy.json`). Повторный запуск каждого helper'а на уже
патченном дереве корректно отказывает с exit 1 — идемпотентности «на глаз» нет.

Совместимость стадий: точные байты текущего #2466 `karty/ishod/route.json`
(sha256 `d16f9e970efea1e23d0bbae68394615d488e900df0803c6ada8c8a39cd7a6ab7`, одинаковые у
`39a65aec` и у нынешнего head `460557bbd`) проходят и резолвер, и полный экспорт; legacy-байты
`71b2d960` — тоже, как распознанная версия.

Ограничения пакета: A03 не пишет в ветку #2448 и не создаёт конкурирующих веток; журнал и
recovery дают целостность на следующем запуске, а не мгновенную атомарность; параллельный экспорт
одного slug не поддерживается (single writer на каталог `images/atlas-export/`), читатели во время
промоции могут видеть неполный trio до следующего запуска.

### 5.9 Runbook владельцу и тройное подтверждение транспорта

W406 независимо применил все 16 хунков `A03-final.diff` в памяти к `71b2d960` и получил
`c65878c8389c` (exporter), `4ba670b431e9` (эффективный маршрут), `2feae99acc27` (sheet-engine).
У меня те же три блоба получаются двумя независимыми путями: `git hash-object` по
`patches/*.patched.js` и сборка из `refs/pull/2448/head` четырьмя helper'ами. Совпадение тройное:
мой прогон, W398 (текст 15/16 хунков), W406 (в памяти).

**Порядок для владельца `#2448`** (единственный writer, не мой):

```bash
# на ветке #2448, HEAD 71b2d960
git apply -p1 audit/arena-cohort/2026-12-05/patches/A03-final.diff
# либо четыре helper'а по порядку; каждый пинуется на BASE_BLOB и откажется при несовпадении:
#   apply-a03-corridor-gate.sh → apply-a03-export-transaction.sh
#   → apply-a03-export-visibility.sh → apply-a03-sheet-engine.sh

git hash-object scripts/atlas-export-sheet.js                  scripts/lib/atlas-effective-route.js                  scripts/lib/sheet-engine.js
# ожидание: c65878c8389c… / 4ba670b431e9… / 2feae99acc27…

GB_PLAYWRIGHT_CHROMIUM=<chromium> node A03-geometry-gate-verify.cjs <unpatched> <patched> <evidence>   # 9/9
GB_PLAYWRIGHT_CHROMIUM=<chromium> node A03-export-transaction-verify.cjs <patched> <evidence>          # 17/17
GB_PLAYWRIGHT_CHROMIUM=<chromium> node A03-export-park-run.cjs <patched> <evidence>                    # 11/11
```

`A03-export-park-run.cjs` — воспроизводимый прогон парка (локальный HTTP-сервер + экспортёр), не gate
и не отдельный suite; проверен на собранном дереве: 11/11, leftovers 0, sha256 всех 11 SVG совпадают
с предыдущими прогонами парка побайтово (`export-park-committed-helper.json`).

**Две границы, которые нельзя переобещать.**
1. KANON-порядок стадий из #2466 сохраняется: патченный резолвер принимает исправленные стадии,
   откатывать редакционную правку под старый guard нельзя.
2. Патч даёт crash recovery комплекта и откат по журналу, но **не** мгновенную атомарность для
   внешнего читателя: для неё нужен каталог-версия + атомарный указатель, это решение владельца.

### 5.10 Почему `guard` на docs-коммите может быть красным, и это не дефект поставки

`58a024430` меняет **один** файл (`A03-EXPORT-TRANSACTION-PATCH.md`, +6 строк) и всё же получил
`guard = failure`. Причина не в diff и не в репозиторных контрактах, а в fail-closed проверке
`Shared Files Guard`:

- Работа `.github/workflows/shared-files-guard.yml` → шаг **Resolve live PR diff authority** →
  `scripts/shared-diff-authority.mjs`. Контракт шага (читается в коде, не в логах): родитель
  `refs/pull/<N>/merge` обязан совпасть с **живым** head целевой ветки на момент исполнения
  (`parents[0] !== liveBase` → `Shared PR diff authority failed closed: … base parent … does not match
  live target …`).
- Факты прогона `48337613840` / job `148422884855` (ветка `arena/9f03e404-gb-is-my-strength`, PR #2462):
  merge-ref `eb5cc9873c10feb4e7b2983feba9f576868848c9` собран `15:32:28Z` с базой `b4725e370`;
  сам job стартовал только `17:16:33Z` и упал `17:17:00Z`; живой `main` к этому моменту —
  `b8b2f4aa2` (`16:33:02Z`). Пока job ждал в общей очереди (~1 ч 44 мин), база уехала на два коммита.
- Поэтому шаг падает **по построению**: он сравнивает merge-ref, собранный при постановке в очередь,
  с живой базой при исполнении. Следствие: при длинной очереди и активном `main` этот шаг краснеет
  безотносительно содержимого PR. Перезапуск помогает только если GitHub успел пересобрать
  merge-ref после движения базы.
- Что это **не** означает: ни один из 9 контрактов gate, ни экспортный guard, ни парк листов не
  исполнялись (все шаги после 4-го `skipped`), поэтому прогон ничего не говорит ни за, ни против
  поставки. Зелёный `bcd002615` (7 success + 1 skipped) остаётся единственным зелёным прогоном
  на этой ветке и на `58a024430` не переносится.
