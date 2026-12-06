# A03 · RISMER — проверенный патч geometry-gate для #2448 (handoff владельцу)

**Статус:** PATCH-ONLY · runtime #2448 не изменён · конкурирующий PR не создан
**Дата:** 2026-12-06 · слот A03 (геометрия, SVG/PNG, экспорт, вырожденные контуры)
**База патча:** exact HEAD #2448 `71b2d960af272ab857bd8b0807d5407add1be044`
**Файл:** `scripts/lib/atlas-effective-route.js`, единственная изменяемая строка `59` + helper
**Патч:** `audit/arena-cohort/2026-12-05/patches/atlas-effective-route.patched.js`
(188 строк вместо 132: +56 helper, 1 строка заменена) + идемпотентный helper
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

Проверено применение helper'а на свежей копии snapshot: результат байт-в-байт совпадает с
проверенным патченным файлом (sha256 `950f5d756b19b8fbf93326ecfd1be8869334cc10f2765b106027dd64986a8359`);
повторный запуск на уже изменённом файле корректно отказывает (exit 1).

Ошибка остаётся прежней и конкретной: `Atlas effective route: invalid governed corridor: PH-CAND-NORTH`.
Отказ происходит **до** `renderSheet()`/записи артефактов, поэтому вместе с path не публикуются
ни `<text>`/`<title>` коридора, ни cartouche-легенда, ни `aria-label` слоя (policy (a) из W243).
Транзакционность записи (W244) патч **не** закрывает — это отдельная часть repair'а.

## 3. Проверка патча (всё воспроизведено, не пропущено)

Окружение: Node `v22.23.4` (соответствует `engines.node >= 22.23.4` проекта), Playwright `1.64.1`,
Chromium `153.0.8010.0`. Snapshot и патченная копия — disposable, вне git.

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

Данные: `audit/evidence/a03-geometry-2026-12-05/gate-verification.json`,
`patched-atlas-data-check.log`, `patched-atlas-build-sheet.log`.
Harness: `audit/arena-cohort/2026-12-05/A03-geometry-gate-verify.cjs`
(`node A03-geometry-gate-verify.cjs <original> <patched> <evidence-dir>`).

## 4. Ограничения (не выдавать за большее)

1. `corridorArea` — консервативный witness **знаковой** площади, а не площади заливки:
   самопересекающийся контур может иметь ненулевой signed area при ином painted area, и наоборот.
   Грамматика намеренно узкая: только текущая authored-форма `M C L C Z`.
2. Патч не доказывает видимость в viewport, минимальный визуальный размер, отсутствие
   самопересечений и корректность растра — для этого нужны browser/raster-проверки (они есть
   только для положительного контроля).
3. Патч не реализует staging/атомарную замену трёх артефактов (W244) и не добавляет
   CI-интеграцию теста: это решение владельца #2448 в его полосе.
4. Проверка выполнена на disposable-копии exact HEAD; в моей ветке runtime не менялся.

## 5. Handoff

Патч предлагается владельцу #2448 как единственное изменение файла
`scripts/lib/atlas-effective-route.js`: заменить его версией
`patches/atlas-effective-route.patched.js` (или прогнать helper). A03 готов после его нового implementation SHA прогнать
эту же матрицу независимо (resolver + полный экспорт + известный known-good trio) и дать
read-only review. Ветки, PR или комментарии в чужих файлах не создавались; #2448 остаётся Draft/HOLD
до его собственного прогона acceptance-матрицы W219.
