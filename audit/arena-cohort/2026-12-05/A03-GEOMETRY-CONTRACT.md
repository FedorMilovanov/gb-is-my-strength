# A03 · RISMER — fail-closed контракт геометрии authority-corridor

**Статус:** AUDIT EVIDENCE ONLY · runtime не изменён · handoff от владельца #2448 не подтверждён
**Дата:** 2026-12-05 · слот A03 (ATLAS PRINT / coordinate spaces, SVG/PNG export)
**Проверенная ревизия:** `FedorMilovanov/gb-is-my-strength` PR #2448, exact HEAD `71b2d960af272ab857bd8b0807d5407add1be044`
**Задание владельца:** [комментарий в #2462](https://github.com/FedorMilovanov/gb-is-my-strength/pull/2462#issuecomment-7444245817)
**Запрос handoff (ответа пока нет):** [комментарий в #2448](https://github.com/FedorMilovanov/gb-is-my-strength/pull/2448#issuecomment-7444307433)

Этот документ фиксирует **изолированную проверку контракта**, а не исправление. Runtime-файлы
`scripts/lib/atlas-effective-route.js`, `scripts/lib/sheet-engine.js` и `scripts/atlas-export-sheet.js`
не менялись, конкурирующий PR не создавался, тест в lane #2448 не добавлялся. Всё, что здесь
описано как «сейчас», относится только к указанному exact SHA и на текущем коде **проваливает**
контракт: два отрицательных кейса экспортируются как успешные артефакты.

## 1. Проверенная ревизия и её целостность

Snapshot получен из GitHub tarball exact SHA и распакован вне git-дерева; blob-и сверены с API:

| файл | git blob (local = remote) |
| --- | --- |
| `scripts/lib/atlas-effective-route.js` | `e33915e55dc1a2c131420ac2802bfa87d60e0741` |
| `scripts/lib/sheet-engine.js` | `f435ce7191f2d1c4c8eb7ad5545b7120be837037` |
| `scripts/atlas-export-sheet.js` | `fa66af6192524fb537662388916c20cce4ea25ac` |
| `karty/ishod/pihahiroth-authority.json` | `23d659fb0769cbd0bf97da77af697536e36ad3ab` |

```bash
curl -sL https://api.github.com/repos/FedorMilovanov/gb-is-my-strength/tarball/71b2d960af272ab857bd8b0807d5407add1be044 \
  | tar -xz -C /tmp/a03-geometry-snapshot --strip-components=1
```

Мутации вносились **только в копию** sidecar `karty/ishod/pihahiroth-authority.json` внутри
одноразового каталога, созданного harness'ом. Исходный snapshot и репозиторий не изменялись.

## 2. Где сейчас проходит (и где не проходит) контроль геометрии

- `scripts/lib/atlas-effective-route.js:59` — единственная проверка `d`:
  `typeof c.d === 'string' && /^M[0-9., ML CZ-]+Z$/.test(c.d)`. Это синтаксический фильтр
  символов, а не геометрия: он принимает и нулевой контур, и `M1Z`.
- `scripts/lib/sheet-engine.js:778–781` — `<g data-uncertainty-corridor="PH-CAND-NORTH">`
  содержит `<title>`, `<path d="...">` и `<text>` с подписью. Подпись живёт в той же группе,
  поэтому при вырожденном path она остаётся в артефакте.
- `scripts/atlas-export-sheet.js:150` пишет SVG, `:178` — preview 1536×960, `:183` — hires
  6144×3840. Ни `getTotalLength()`, ни `getBBox()`, ни площади нигде не проверяются; порядок
  записи не транзакционный (это отдельный уже известный риск W113, здесь он только усиливает
  последствие).

## 3. Матрица (браузерный witness, disposable copy exact SHA)

Окружение: Node `v22.22.3`, Playwright `1.64.1`, Chromium `153.0.8010.0` (`@sparticuz/chromium@153.0.0`,
`LD_LIBRARY_PATH` из его `al2023.tar.br`). Экспорт запускался штатной командой
`node scripts/atlas-export-sheet.js ishod`; SVG открывался в Chromium с отключённым JS, метрики
снимались в DOM. Перед каждым кейсом удалялись только три выходных файла этой же одноразовой копии.

| кейс | вход `d` | экспорт | файлы | path в SVG | `getTotalLength()` | `getBBox()` | подпись | PNG vs контроль | вердикт контракта |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| positive control | действительный `PH-CAND-NORTH` | exit 0 | svg + preview + hires | `M292,866 C328,842 376,846 425,876 L428,918 C384,904 342,908 300,936 Z` | 387.84 | x 292, y 850.41, 136 × 85.59 | «Северный» + полный `<title>` | 5 393 px отличаются от нулевого кейса (порог 24/канал) | **PASS** |
| повтор контроля | тот же | exit 0 | те же | тот же | 387.84 | те же | та же | 0 px выше порога 24, максимум 17/канал | **PASS** (детерминизм) |
| zero contour | `M292,866 L292,866 L292,866 Z` | **exit 0** | svg + preview + hires | `M292,866 L292,866 L292,866 Z` (без изменений) | **0** | **292, 866, 0 × 0** | «Северный» остаётся | полоса отсутствует: 5 393 px отличий от контроля в области 372,399 152×96 | **FAIL** |
| malformed | `M1Z` | **exit 0** | svg + preview + hires | `M1Z` (без изменений) | **0** | **0, 0, 0 × 0** | «Северный» остаётся | идентичен нулевому кейсу (0 px выше порога 24, максимум 19/канал), полосы нет | **FAIL** |

Дополнительно для всех кейсов: ровно одна группа `data-uncertainty-corridor="PH-CAND-NORTH"`,
в документе остаются все три id коридоров (`PH-CAND-NORTH`, `PH-CAND-BALLAH`, `PH-CAND-BITTER`), изменялась только группа `PH-CAND-NORTH`; атрибуты группы
(`data-status="ALTERNATIVE"`, confidence `LOW`, rights `ORIGINAL_SCHEMATIC_GEOMETRY`,
evidenceClass `A1_A3_SYNTHESIS`) сохраняются и при вырожденной геометрии.

Наблюдения по артефактам:

- размеры: SVG ≈ 112.9 КБ, preview 1536×960 ≈ 1.60 МБ, hires 6144×3840 ≈ 19.3 МБ — во всех
  четырёх прогонах;
- `M1Z` при загрузке экспортированного SVG даёт в Chromium
  `<path> attribute d: Expected number, "M1Z".` — ошибка видна только браузеру, экспорт её не ловит;
- нулевой и некорректный path дают **визуально идентичные** PNG: подпись «Северный» висит над
  местностью, где полосы коридора нет, а рядом лежит штатное «✅ EXPORT: 1 карт(ы) экспортированы».

Скриншоты (область коридора, уменьшено ×0.5 для репозитория):

- `audit/evidence/a03-geometry-2026-12-05/valid-control-corridor.png` — полоса + подпись;
- `audit/evidence/a03-geometry-2026-12-05/zero-contour-corridor.png` — только подпись, полосы нет;
- `audit/evidence/a03-geometry-2026-12-05/malformed-path-corridor.png` — то же, что zero.

Легенда/`aria-label` при вырожденной геометрии — §3.1 и `legend-claims.json`.

Полные данные прогона (stdout/stderr каждого экспорта, пути, метрики, sha256 артефактов,
попиксельные diff'ы) — `audit/evidence/a03-geometry-2026-12-05/results.json`.

### 3.1 Легенда и подпись при отказе (критерий владельца #2448)

Владелец #2448 в [независимом source-аудите](https://github.com/FedorMilovanov/gb-is-my-strength/pull/2448#issuecomment-7445029576)
потребовал, чтобы при отказе не оставалось «подписи/legend item, которая утверждает наличие corridor
без геометрии». На тех же самых артефактах (sha256 SVG совпадают с `results.json`) это требование
сейчас нарушено — данных только о `<text>` недостаточно:

| что остаётся в вырожденном экспорте | valid-control | zero-contour | malformed-path |
| --- | --- | --- | --- |
| `<text>` коридора «Северный» | есть | есть | есть |
| `<title>` коридора «Северный прибрежный / Сирбонисский коридор» | есть | есть | есть |
| видимая строка легенды «показаны исследовательские коридоры, а не найденная точка.» | есть | есть | есть |
| `aria-label` группы `data-uncertainty-authority` с тем же утверждением | есть | есть | есть |
| три id коридоров (`PH-CAND-NORTH/BALLAH/BITTER`) | 3 | 3 | 3 |

То есть вырожденный коридор не просто «невидим»: артефакт по-прежнему утверждает, что коридоры
показаны. Данные извлечения — `audit/evidence/a03-geometry-2026-12-05/legend-claims.json`,
воспроизводимый read-only экстрактор —
`audit/arena-cohort/2026-12-05/A03-geometry-legend-extract.cjs` (не перерисовывает и не
переэкспортирует, работает по уже сохранённым SVG). Метрики `getTotalLength()`/`getBBox()`
остаются в браузерном witness, `legend-claims.json` их не дублирует.

### Почему сравнение PNG построено так

Preview — растр листа, а не побайтово воспроизводимый файл: два прогона **с идентичным SVG**
(sha256 `93283ead…` совпадает) дали preview с разными sha256 и отличием до 17/канал, но
**0 пикселей** выше порога 24. Поэтому контракт не может опираться на хеш PNG; сравнение ведётся
попиксельно с порогом 24/канал, а «полоса есть/нет» проверяется как diff против нулевого кейса
в той же сессии браузера. Порог выбран по измеренному шуму: контроль ↔ повтор = 0 px, контроль ↔
zero = 5 393 px.

Ограничения этого witness:

- сравниваются артефакты одной и той же штатной сборки; независимый ре-рендер HTML дал другой
  layout (≈1 720 px расхождения) и как контроль не использовался;
- проверен preview 1536×960; hires 6144×3840 проверен по размеру/наличию, не попиксельно;
- физическая печать, PDF-наложение, шрифты, легенды и доступность в этом прогоне не проверялись —
  это вне нового scope;
- disposable-каталог и `/tmp`-артефакты живут только в текущей среде; в репозитории сохранены
  результаты и скриншоты, но не 19 МБ PNG и не браузер.

## 4. Контракт, который должен быть у экспорта (предложение владельцу #2448)

Ниже — требования к поведению, а не реализация. Реализацию и место (resolver или общий
валидатор) определяет владелец #2448; я не меняю его файлы до handoff.

1. **Геометрическая проверка вместо regex.** После разбора `d` реальным SVG-парсером/DOM:
   path парсится без ошибок; `getTotalLength()` — конечное число > 0; `getBBox()` имеет
   `width > 0 && height > 0`; площадь контура > 0. `M292,866 L292,866 L292,866 Z` и `M1Z`
   обязаны отклоняться.
2. **Отказ до записи артефактов.** Проверка выполняется до записи SVG/preview/hires. При отказе:
   ненулевой exit, диагностика в stderr с `featureId` и причиной, **ни одного нового файла**;
   уже существующие выходные файлы не должны оставаться как «свежие» (temp-каталог + атомарная
   замена либо очистка).
3. **Никакой подписи без геометрии.** `<text>`, `<title>`, `aria-label` слоя неопределённости и
   видимая строка легенды не должны попадать в артефакт, если path хотя бы одного обязательного
   коридора отклонён: подпись/легенда без полосы — вводящий в заблуждение артефакт (§3.1).
4. **Положительный контроль не деградирует.** Действительный `PH-CAND-NORTH` продолжает
   экспортироваться: тот же path, id, `getTotalLength() > 0`, `getBBox() > 0`, полоса видна в PNG.
5. **Проверка артефакта, а не только exit code.** Для positive control: три файла ожидаемых
   размеров, в PNG присутствует полоса (diff против нулевого кейса > 1 000 px при пороге
   24/канал). Для negative: файлов нет, exit ≠ 0, диагностика содержит имя коридора.

Acceptance-матрица для будущей реализации — те же четыре кейса, что в §3: `valid-control`,
`valid-repeat`, `zero-contour`, `malformed-path`; критерий приёмки — PASS во всех четырёх.

## 5. Как воспроизвести

```bash
# 1. snapshot exact SHA (см. §1)
# 2. зависимости witness'а (вне репозитория)
npm install --prefix /tmp/a03-geometry-deps --no-audit --no-fund \
  playwright-core@1.64.1 @sparticuz/chromium@153.0.0 pngjs@7.0.0
node -e "const fs=require('fs'),z=require('zlib');\
fs.createReadStream('/tmp/a03-geometry-deps/node_modules/@sparticuz/chromium/bin/al2023.tar.br')\
.pipe(z.createBrotliDecompress()).pipe(fs.createWriteStream('/tmp/a03-geometry-deps/al2023.tar'))"
mkdir -p /tmp/a03-geometry-deps/libs
tar -xf /tmp/a03-geometry-deps/al2023.tar -C /tmp/a03-geometry-deps/libs
# 3. прогон (harness копирует snapshot в свой temp, исходник не трогает)
NODE_PATH=/tmp/a03-geometry-deps/node_modules \
LD_LIBRARY_PATH=/tmp/a03-geometry-deps/libs/lib \
GB_PLAYWRIGHT_CHROMIUM=$(NODE_PATH=/tmp/a03-geometry-deps/node_modules \
  node -e "require('@sparticuz/chromium').default.executablePath().then(console.log)") \
node audit/arena-cohort/2026-12-05/A03-geometry-witness.cjs \
  /tmp/a03-geometry-snapshot /tmp/a03-evidence
```

Harness: `audit/arena-cohort/2026-12-05/A03-geometry-witness.cjs`
(sha256 `6cb51060f8eeaa6167c5768cbbe4ddff47efd4541d5def182baf2fa7cf177c53`). Exit code 1
означает провал контракта хотя бы в одном кейсе — на HEAD `71b2d960` это ожидаемый результат.

## 6. Что это доказывает и чего не доказывает

Доказывает: на exact HEAD `71b2d960` штатный экспорт принимает синтаксически допустимый, но
геометрически вырожденный path и некорректный `M1Z`, пишет полный набор артефактов с exit 0,
сохраняет подпись «Северный» и выдаёт PNG без полосы коридора. Положительный контроль при этом
корректен и воспроизводим.

Не доказывает: наличие исправления (его нет), пригодность к физической печати, корректность
шрифтов/кадрирования/легенд, доступность, состояние deployment. CI #2462 относится к
report-only PR и не является CI геометрического контракта.

## 7. Ссылки

- PR #2448, exact HEAD `71b2d960af272ab857bd8b0807d5407add1be044` (head не менялся на момент прогона).
- Запрос handoff: [comment](https://github.com/FedorMilovanov/gb-is-my-strength/pull/2448#issuecomment-7444307433) — ответа нет.
- Настоящий report PR: [#2462](https://github.com/FedorMilovanov/gb-is-my-strength/pull/2462).
- Предыдущий отчёт A03: `audit/arena-cohort/2026-12-05/A03-RISMER.md`.
