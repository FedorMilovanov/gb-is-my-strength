# A07 — SIFT — handoff to the owners of the occupied files

**From:** A07 / SIFT (Scripture search) · **To:** owner of `data/scripture-search-index.json` (#2445) и контент-владельцы 40 маршрутов
**Status:** полоса закрыта мержем `main 3ac3f5f33` (2026-12-09); `js/search.js` больше не занят #2438 — #2438 смёржен 2026-12-05
**Base:** `132dcbbea` · **Delivered at:** `3ac3f5f33` (tree `eef9b4eb`) · **Post-merge follow-up:** `a6bc094` на полосе `arena/d381e0c7…`, в `main` не влит

Правила, которые я соблюдаю и не буду нарушать без явной передачи владения:

- `data/scripture-search-index.json` я не редактирую; `js/search.js` — уже моя доставленная поверхность (C1–C4 в `main`). Параллельных реализаций не создаю; переякорение 68 дефектов и включение `--enforce-hosts` — решение владельца #2445, не моё.
- `--enforce-hosts` **не включён** в обязательный CI и не будет включён мной; включать его можно только после переякоривания адресатов и согласования политики допустимых hosts.
- Пять пунктов ниже — **пять отдельных контрактов**, не один патч. Каждый независимо mergeable, у каждого свой приёмочный критерий и свои фикстуры.
- Мой PR #2459 даёт только инструмент наблюдения и доказательства; он не претендует на роль исправления.

---

## Обновление round 47 (2026-12-09) — C5 нельзя применять как есть: он снесёт работающие якоря

Прежде чем кто-либо применит `patches/c5-section-only-anchors.patch`, три измеренных факта против текущего `main b8b2f4aa2`.

**1. Патч не покрывает `figure`.** `ANCHOR_REJECT_TAGS` перечисляет `main/body/html/button/span/p/li/figcaption/...`, но не `figure`. Два живых адреса на `#gbs2Hero` — это `<figure id>`, то есть после применения патча они останутся якорями и продолжат обещать «Переход к разделу», хотя #2514 уже считает их дефектом. Набор тегов нужно синхронизировать с `HOST_KIND.figure`.

**2. Патч удалит 20 якорей, которые работают.** Ответы FAQ: статически раскрыты CSS-фолбэком, после гидратации рантайм раскрывает ровно тот ответ, на который указывает фрагмент — измерено 20/20 (jsdom-проба `a07-faq-runtime-probe.mjs`). Строка `if (/faq-accordion__body/u.test(match[0])) continue;` превратит эти 20 переходов в «Упоминание в материале», то есть уведёт читателя в начало статьи вместо нужного ответа. Обещание станет честным, а переход — бесполезным.

**3. Патч удалит 6 якорей, которые ведут в раздел.** Шесть пустых `<span id>` в статье о подростке стоят вплотную перед `<h3>`; читатель приезжает в раздел (проверено `a07-arrival-probe.mjs`). Отбрасывание `span` отправит его в начало статьи. Это регрессия, а не честность.

**Что предлагаю вместо «применить C5».** Разделить решение по классам, а не по тегам:

| класс | строк на `main` | что делать |
|---|---|---|
| `document-root` | 33 | убрать якорь (он всё равно ведёт в начало) или переякорить на раздел — решение #2445 |
| `figure` | 4 | переякорить на раздел (после #2514 фигура — не адресат) |
| `control` | 3 | `#nagFontInc` — убрать или переякорить; два вопроса FAQ — оставить: вопрос и есть место цитаты |
| `closed-accordion-body` | 20 | **оставить якорь**: рантайм раскрывает ответ; править обещание в интерфейсе, а не индекс |
| `inline` (6 пустых маркеров у `h3`) | 6 | оставить: маркер работает как вход в раздел |
| `inline` (3 с текстом), `container` | 4 | оставить: текст на месте |

Иначе говоря, тег — плохой признак: `<span id>` перед заголовком и `<span id>` внутри абзаца ведут себя по-разному, а `<div class="faq-accordion__body">` работает благодаря рантайму. Патч стоит переписать как «список классов, которые действительно ломают переход», с фикстурой на каждый.

---

## Обновление round 2 (2026-12-06) — C1 закрыт кодом, C5 готов патчем

**C1 — ИСПРАВЛЕН в этой ветке.** #2438 смёржен, `js/search.js` освободился; ни один из 20 открытых PR файл не трогает. Якорь проблемы: индекс хранит родительный ярлык («Матфея 5:20»), таблица `BK` в модалке переводила сокращения в именительный («мф» → «матфей»), сравнение строгое → 774 из 3 550 вхождений (21,80 %) были недостижимы при запросе тем сокращением, которое напечатано в статье. Правка: пять записей в `BK` + `__gbScriptureKey()` только для Scripture-скоупа (свободный текст не задет, `$()` не изменена), паритет 3 550/3 550, фикстуры запросов 15/15 (было 5/15). Гейт: `scripts/search-scripture-alias-parity-contract.mjs` в workflow Scripture Occurrence Index. Подробности — §L отчёта.

---

## Обновление round 2 (2026-12-06) — состояние владения и готовый патч C5

**Что изменилось с момента передачи.** `main` ушёл с `642b615` на `3f8f9d9` — **#2438 смёржен**. Следствия для владения:

| Файл | Было | Сейчас |
|---|---|---|
| `js/search.js` | владелец — PR #2438 | **свободен**: открытых PR на файл нет (C1–C4 можно реализовывать) |
| `data/scripture-search-index.json` | владелец — PR #2445 | **по-прежнему занят** (#2445 открыт) |

**C5 перепроверен на новом `main` и не исправлен:** `--audit-hosts` на сборке `3f8f9d9` даёт те же `622 адресата / 1930 вхождений` и `67 / 94 (4,87 %)`. #2445 индекс двигает, но якоря не переякоривает.

**C5 готов как проверенный патч, а не как предложение.** `patches/c5-section-only-anchors.patch` (13 строк в `scripts/build-scripture-occurrence-index.mjs`) + перегенерация индекса:

```bash
git apply audit/arena-cohort/2026-12-05/patches/c5-section-only-anchors.patch
node scripts/build-scripture-occurrence-index.mjs --write
node scripts/scripture-occurrence-index-contract.mjs --dist=dist --enforce-hosts   # проходит
```

Проверено: дефектных адресатов 67 → **0**, анкорированных вхождений 1930 → 1844 (−86 деградируют в «Упоминание в материале», 8 получают настоящий section-якорь), ссылки/вхождения не меняются (1389 / 3550), `--enforce-hosts` на пропатченном индексе зелёный. Поштучно — `c5-degraded-anchors.json`. Подробности и ограничения — §K отчёта.

**Почему патч не применён мной.** Перегенерация трогает `data/scripture-search-index.json`, занятый #2445. Применение — за владельцем файла или по отдельному разрешению; `--enforce-hosts` в CI включать не мне (и он остаётся выключенным).

---

## C1 — Единая нормализация алиасов книг

**Владелец файла:** PR #2438 (`js/search.js`).
**Проблема.** Продюсер индекса берёт имя книги из реестра (`data/bible/books.json`, `aliases[0]` — родительный падеж), потребитель расширяет аббревиатуры собственной таблицей `BK` в именительный падеж; сравнение строгое (`js/search.js`, смещение 33949: `if($(n[r].label)===i)`), промах молча уходит в Pagefind.
**Доказательство.** 774 / 3 550 вхождений (21,80 %), 305 / 1 389 ссылок, 328 написаний; 754 из 774 — четыре Евангелия. `Мф 5:20` → нет группы вхождений (`6 рез.`), `Матфея 5:20` → `12 вх.` Сам продукт разрешает оба написания через `src/lib/bible-reference-core.mjs`; единственный кросс-чек — `scripts/search-scripture-suggestion-contract.mjs:10` — фиксирует четыре резолвящиеся ссылки и ни одного Евангелия.
**Требуемое изменение.** Один нормализатор, произведённый из `data/bible/books.json`; вторая таблица удаляется. Сравнение — по каноническому `bookId:key`, а не по строке падежа.
**Приёмка.** (1) Контракт итерирует **все** `references[].occurrences[].raw` и требует `normalize(raw) === normalize(label)` → 3 550/3 550. (2) Отрицательные фикстуры `Мф 5:20`, `Нав. 1:8`, `Псалом 23` разрешаются в «Матфея 5:20», «Иисус Навин 1:8», «Псалтирь 23». (3) Положительные контроли `Рим 8:28`, `Иер 17:9`, `Тит 1` сохраняются. (4) При откате нормализатора гейт падает.
**Риски.** Изменение поведения поиска для 754 вхождений; нужен прогон палитры по матрице запросов. Откат — возврат таблицы, гейт снова красный.

## C2 — ИСПРАВЛЕН в этой ветке вариантом (b) (round 5)

Точность адресата теперь требует настоящего фрагмента: `exactScripture && url.includes('#')`. 1 620 route-only вхождений больше не притворяются точными — ридер получает запрос и пытается найти текст, при неудаче отдаёт `gb:search-source-fallback`. Вариант (c) (флаг свидетеля в индексе) остаётся лучше, но требует занятого #2445. Детали — §O отчёта.

## C2 — Решение для route-only результатов и handoff в Reader

**Владелец файла:** PR #2438 (`js/search.js`) + решение владельца по `src/runtime/reader-search-handoff.js`.
**Проблема.** `exactScripture:!!(exactScripture||e.isExactScripture)` ставится и для вхождений без якоря; `reader-search-handoff.js:88` выходит досрочно → **1 620 вхождений** открывают верх документа, хотя контракт индекса гарантирует текстовый свидетель для 3 518 из 3 550 (`scripture-occurrence-index-contract.mjs:362`).
**Варианты.** (a) оставить как есть; (b) `locate()` для всех route-only; (c) `locate()` только при наличии текстового свидетеля в строке индекса.
**Рекомендация.** (c) — самый узкий правдивый вариант; требует флага в данных индекса (см. C5, один и тот же владелец файла).
**Приёмка.** Тест назначения: абзац со ссылкой в вьюпорте, фокус, событие `gb:search-source-focused`; для `manifest-metadata` без текста — `gb:search-source-fallback` без выдуманного фрагмента. Обновить `scripts/reader-search-handoff-unit-contract.mjs:327` и `:332` (сейчас они фиксируют текущее поведение).

## C3 — ИСПРАВЛЕН в этой ветке (round 3)

Таймаут 8 000 мс + `AbortController` + один повтор + сброс `loaded` при неудаче + `exhausted` после второй неудачи. Гейт: `scripts/search-scripture-index-resilience-contract.mjs` (фейковые таймеры, четыре сценария, падает на исходном файле). Детали и ограничения (в частности, отсутствие видимого статуса) — §M отчёта. Ниже — исходная постановка для истории.

## C3 — Восстановление загрузки индекса после transient fetch failure

**Владелец файла:** PR #2438 (`js/search.js`).
**Проблема.** `__gbFlushScriptureIndex(null)` ставит `loaded=true` при ошибке; `__gbLoadScriptureIndex` после этого не ходит в сеть. Нет таймаута, нет `AbortController`, нет видимого статуса.
**Доказательство.** jsdom: первый fetch бросает → `fetchCalls` остаётся 1, «Иоанна 3:16» → `[]`, `0 рез.`, повтор — то же. Индекс 4 504 100 Б (742 295 gzip), `cache:"no-cache"`.
**Требуемое изменение.** Таймаут + retry-once + сброс `loaded` при неудаче + честный статус («точный указатель недоступен»).
**Приёмка.** Тест «fail-then-succeed в одной сессии» возвращает точные вхождения; зависший запрос не оставляет «Ищу точные вхождения…» навсегда; существующий `indexFailureFallsBack` по-прежнему не изобретает результатов.
**Риски.** Двойной запрос 742 КБ gzip на плохой сети — ограничить retry одним повтором и только после таймаута.

## C4 — ИСПРАВЛЕН в этой ветке (round 4)

`.cp-group` получил `role="group"` + `aria-labelledby` на свой видимый заголовок; в браузерный контракт `scripts/search-modal-browser-contract.mjs` добавлена проверка «у каждой группы есть имя, каждая опция внутри группы, опции не потеряны, вложенных listbox нет». Детали — §N отчёта. Ниже — исходная постановка.

## C4 — ARIA-группировка списка результатов

**Владелец файла:** PR #2438 (`js/search.js`).
**Проблема.** `#cp-listbox` (`role="listbox"`) содержит `div.cp-group` без `role="group"`; заголовок группы — `div.cp-group-hd` без связи с группой.
**Требуемое изменение.** `role="group"` + `aria-label` на `.cp-group` (или `aria-labelledby` на `.cp-group-hd`).
**Приёмка.** Дерево ролей: `listbox → group → option`; опции сохраняют уникальные id, `aria-selected`, `aria-activedescendant`. Проверка — в браузерном тесте с дампом AX-дерева, не только по разметке.
**Риски.** Минимальные; изменить только атрибуты, не порядок узлов.

## C5 — 67 адресатов / 94 вхождения, которые не ведут к видимому section-like host

**Владелец файла:** PR #2445 (`data/scripture-search-index.json`) + продюсер `scripts/build-scripture-occurrence-index.mjs`.
**Проблема.** Якорь выбирается как ближайший предшествующий `id` без проверки, что хост — section-like и отрендерен.

| Хост | Адресатов | Вхождений |
|---|---|---|
| `<main id="main-content">` | 33 | 42 |
| закрытый ответ FAQ (`max-height:0` + `inert`) | 20 | 27 |
| `button` (в т.ч. `#nagFontInc`) | 3 | 4 |
| inline (`figcaption`, `span`, `p`, `li`) | 11 | 21 |

**Требуемое изменение.** Политика допустимых хостов в продюсере: `h1–h4`/`section`/`figure`; запрет `main`, контролов, inline и содержимого закрытых аккордеонов/`<details>`; иначе вхождение понижается до «Упоминание в материале». Для C2 — флаг «есть текстовый свидетель» в строке индекса.
**Точка правки (для владельца файла).** `scripts/build-scripture-occurrence-index.mjs:250-274` — `nearestExplicitAnchor()` уже держит в руках текст тега (`match[0]` в строке 264) и `literalIdAttribute(...)`, но возвращает только строку id. Политика хоста делается локально в этой функции: вместо единственного `last` вести список кандидатов и принимать только section-like хосты (`h1–h4`, `section`, `figure`), отвергая `main`, `button`, `input`, `figcaption`, `span`, `p`, `li`, а также `div` с классом `faq-accordion__body`. Возврат `null` уже штатно понижает вхождение до route-only — менять вызывающий код (строка 470) не нужно.

**Отрицательные фикстуры продюсера** (в духе уже существующих в контракте): `<main id="m">…</main>`, `<button id="b">A+</button>`, `<figure><figcaption id="c">…</figcaption></figure>` → `nearestExplicitAnchor` обязан вернуть `null`; `<h2 id="h">` и `<section id="s">` → вернуть id.

**Семантика секционных адресатов (проверено, отрицательный результат).** Из 554 section-like адресатов цитата целиком внутри своего раздела у **548 (98,9 %)**, ни одной — у **6 (1,1 %)**. То есть политика хостов не ломает здоровое большинство; шесть исключений (`#part2`, `#part3`, `#chto-dalshe`, `#chto-zdes-namerenno-ne-resheno`, два `#gbs2Hero`) стоит включить в тот же коммит. Для `figure`/hero — либо запрет, либо требование заголовка внутри.

**Приёмка.** `node scripts/scripture-occurrence-index-contract.mjs --dist=dist --audit-hosts` → `not a section: 0`; затем, отдельным решением владельца, `--enforce-hosts` добавляется в CI. Инструмент уже в `main`-полосе этого PR (#2459), менять его не нужно.
**Риски.** Меняются адресаты 67 вхождений; нужен прогон «до/после» по списку из `--audit-hosts` и проверка, что ни один читательский переход не стал хуже.

---

## Порядок, который я предлагаю

1. C5 (данные) → C1 (матчинг) — оба дают наибольший пользовательский эффект и не зависят друг от друга.
2. C3 — дешёвый локальный фикс устойчивости.
3. C2 — только после решения владельца по варианту.
4. C4 — попутно с любой правкой палитры.

**Что нужно от владельцев:** явное освобождение файла или передача владения полосой. До этого я не трогаю ни `js/search.js`, ни `data/scripture-search-index.json` и не открываю второй PR.

---

## Приложение. Полный список 67 адресатов (выход `--audit-hosts` на `dist`, 622 адресата / 1 930 вхождений)

**Проверено на двух базах.** `dist` собран отдельно на `132dcbbe` и на текущем `main` `642b615`: множества `(route, tag, kind)` для всех 67 совпадают, веса совпадают, итог один и тот же — 622 адресата / 1 930 вхождений / 67 не-секций (4,87 %). Список ниже актуален и на текущем `main`.

Получено инструментом из этого PR (печать без ограничения в 40 строк; сама классификация не менялась). Это список «до» для владельца `data/scripture-search-index.json` — по нему удобно проверять «после».

**document-root** (33)

- `/hard-texts/angely-pod-mrakom-iuda-6-7-2-petra-2/#main-content` — `<main>`
- `/hard-texts/blagovestie-mertvym-1-petra-4-5-6/#main-content` — `<main>`
- `/hard-texts/duhi-v-temnice-noi-kreshchenie-pobeda/#main-content` — `<main>`
- `/hard-texts/enoh-prorochestvoval-iuda-14-15-4q204/#main-content` — `<main>`
- `/hard-texts/kniga-enoha-kotoroy-ne-bylo-kak-raznye-proizvedeniya-stali-korpusom/#main-content` — `<main>`
- `/hard-texts/mozhno-li-doveryat-1-enohu-kanonicheskiy-audit/#main-content` — `<main>`
- `/articles/lot-i-sodom/#content` — `<main>`
- `/articles/myslennaya-zhizn-serdca/#main-content` — `<main>`
- `/articles/tma-na-serdce/#main-content` — `<main>`
- `/articles/starye-dorozhki-serdca/#main-content` — `<main>`
- `/articles/krajne-li-isporcheno-serdce/#main-content` — `<main>`
- `/articles/skrytye-idoly-serdca/#main-content` — `<main>`
- `/articles/novoe-serdce/#main-content` — `<main>`
- `/nagornaya/chast-1/#main-content` — `<main>`
- `/nagornaya/chast-2/#main-content` — `<main>`
- `/articles/serdce-hrista-k-nemoshchnym/#main-content` — `<main>`
- `/articles/serdce-i-yazyk/#main-content` — `<main>`
- `/articles/chto-bibliya-nazyvaet-serdcem/#main-content` — `<main>`
- `/nagornaya/chast-3/#main-content` — `<main>`
- `/articles/religioznoe-serdce/#main-content` — `<main>`
- `/articles/serdce-i-sokrovishche/#main-content` — `<main>`
- `/articles/sovest-vnutrenniy-sud/#main-content` — `<main>`
- `/articles/serdce-i-telo/#main-content` — `<main>`
- `/articles/svoboda-vo-hriste/#main-content` — `<main>`
- `/articles/rimlyanam-7-veruyushchiy-ili-neveruyushchiy/#main-content` — `<main>`
- `/articles/serdce-i-duh/#main-content` — `<main>`
- `/articles/kak-menyaetsya-serdce/#main-content` — `<main>`
- `/articles/hermenevticheskaya-otsenka-hristotsentrichnoy-germenevtiki/#content` — `<main>`
- `/articles/serdce-ne-v-odinochku/#main-content` — `<main>`
- `/articles/serdce-pod-skorbyu/#main-content` — `<main>`
- `/articles/serdce-i-iskushenie/#main-content` — `<main>`
- `/articles/strah-bozhij-rabskij-ili-synovnij/#main-content` — `<main>`
- `/articles/osvobozhdennoe-serdce/#main-content` — `<main>`

**closed-accordion-body** (20)

- `/articles/krajne-li-isporcheno-serdce/#articles-krajne-li-isporcheno-serdce-faq-a2` — `<div>`
- `/articles/krajne-li-isporcheno-serdce/#articles-krajne-li-isporcheno-serdce-faq-a1` — `<div>`
- `/articles/hermenevticheskaya-otsenka-hristotsentrichnoy-germenevtiki/#articles-hermenevticheskaya-otsenka-hristotsentrichnoy-germenevtiki-faq-a2` — `<div>`
- `/articles/20-antisovetov-pastoru/#articles-20-antisovetov-pastoru-faq-a4` — `<div>`
- `/articles/20-antisovetov-pastoru/#articles-20-antisovetov-pastoru-faq-a5` — `<div>`
- `/articles/20-antisovetov-pastoru/#articles-20-antisovetov-pastoru-faq-a6` — `<div>`
- `/articles/20-antisovetov-pastoru/#articles-20-antisovetov-pastoru-faq-a1` — `<div>`
- `/articles/kod-da-vinchi/#articles-kod-da-vinchi-faq-a3` — `<div>`
- `/articles/kod-da-vinchi/#articles-kod-da-vinchi-faq-a5` — `<div>`
- `/articles/kod-da-vinchi/#articles-kod-da-vinchi-faq-a7` — `<div>`
- `/articles/kod-da-vinchi/#articles-kod-da-vinchi-faq-a8` — `<div>`
- `/articles/hermenevticheskaya-otsenka-hristotsentrichnoy-germenevtiki/#articles-hermenevticheskaya-otsenka-hristotsentrichnoy-germenevtiki-faq-a1` — `<div>`
- `/articles/kod-da-vinchi/#articles-kod-da-vinchi-faq-a2` — `<div>`
- `/articles/kod-da-vinchi/#articles-kod-da-vinchi-faq-a1` — `<div>`
- `/articles/20-antisovetov-pastoru/#articles-20-antisovetov-pastoru-faq-a3` — `<div>`
- `/articles/kod-da-vinchi/#articles-kod-da-vinchi-faq-a6` — `<div>`
- `/articles/krajne-li-isporcheno-serdce/#articles-krajne-li-isporcheno-serdce-faq-a3` — `<div>`
- `/articles/kod-da-vinchi/#articles-kod-da-vinchi-faq-a4` — `<div>`
- `/articles/20-antisovetov-pastoru/#articles-20-antisovetov-pastoru-faq-a2` — `<div>`
- `/articles/hermenevticheskaya-otsenka-hristotsentrichnoy-germenevtiki/#articles-hermenevticheskaya-otsenka-hristotsentrichnoy-germenevtiki-faq-a3` — `<div>`

**control** (3)

- `/articles/krajne-li-isporcheno-serdce/#articles-krajne-li-isporcheno-serdce-faq-q1` — `<button>`
- `/articles/krajne-li-isporcheno-serdce/#articles-krajne-li-isporcheno-serdce-faq-q2` — `<button>`
- `/nagornaya/#nagFontInc` — `<button>`

**inline** (11)

- `/articles/lot-i-sodom/#lot-journey-caption` — `<figcaption>`
- `/articles/lot-i-sodom/#lot-family-caption` — `<figcaption>`
- `/articles/podrostok-za-kadrom-roditelyam-posle-razoblacheniya/#do-krizisa` — `<span>`
- `/articles/podrostok-za-kadrom-roditelyam-posle-razoblacheniya/#ispravit-vred` — `<span>`
- `/nagornaya/seriya/#aboutSeriesProseLabel` — `<p>`
- `/articles/podrostok-za-kadrom-roditelyam-posle-razoblacheniya/#ne-tolko-ubrat` — `<span>`
- `/articles/podrostok-za-kadrom-roditelyam-posle-razoblacheniya/#peresmatrivat-prichinu` — `<span>`
- `/articles/dzhon-gill-chast-3-nasledie/#sec-church-gov-polity` — `<p>`
- `/articles/podrostok-za-kadrom-roditelyam-posle-razoblacheniya/#ne-pokupat-prinyatie` — `<span>`
- `/articles/podrostok-za-kadrom-roditelyam-posle-razoblacheniya/#net-moralnoy-komnaty-ozhidaniya` — `<span>`
- `/journal/dossiers/g3/history/#g3-year-2019` — `<li>`

---

## Проверка дрейфа полос (read-only, после передачи)

- **#2438, head `7c4530f`:** `js/search.js` 43 829 B против 43 349 B на `main` (+480); `BK` без изменений, `isExactScripture:!0` (×2), `loaded=!0`, `role:"group"` отсутствует → C1, C2, C3, C4 не реализованы; полоса закрывает только разметку и порядок.
- **#2445, head `ceb11aff`:** индекс 1 394 ссылки / 3 556 вхождений, но **1 930 якорных и 622 адресата — без изменений** (добавлено 0, удалено 0, веса не менялись; 6 новых вхождений без якоря). Значит, **#2445 не закрывает C5 и не меняет список 67**: нужен отдельный коммит продюсера + регенерация.

Приоритет не изменился: C5 → C1 → C3 → C2 → C4.

---

## Обновление round 8 (2026-12-06) — карты и генеалогия: навигации нет, адреса верны

**Состояние владения на момент записи.** `main` = `a40c5b74` (#2471, a11y-правки `Header.astro`/`global.css`), моя ветка смержена с ним коммитом `4503a699`. Открыты и держат файлы, которые нужны для исправления C6: **#2445** (`data/scripture-search-index.json`, `karty/avraam/route.json`, `src/components/karty/avraam/AvraamMap.astro`), **#2454** (`karty/_engine/map-engine.js`), **#2466** (`karty/*/route.json`), **#2447** (`GenealogyTree.tsx`, `layout.ts`), **#2450 / #2452 / #2443** (данные и сборка генеалогии). Ничего из этого я не редактировал.

**Что измерено (FACT, §Q отчёта).** В готовом DOM 114 страниц: 3 381 видимая ссылка на Писание, внутри `<a>` — 380 (11,24 %), и все 380 — навигационная мебель (похожие разделы, карточки, TOC), а не «стих → стих». Ссылок на стих (`#v<гл>-<ст>`) во всём `dist` — 0. `/karty/ishod/` — 29 ссылок, 0 ссылок-переходов; `/karty/avraam/` — 8 / 0; `/rodosloviye/` — 0 видимых (536 лежат в `props` острова, `DetailPanel.tsx:274-277` рисует `person.ref` как `<div>`). Причина не в забытом якоре: на сайте **нет адресуемой поверхности текста** (нет маршрута `/bible/`, `/app/` — лендинг Telegram-бота) и **поиск не принимает запрос** (`GBSearch.open()` без аргументов, `location.search` не читается). Поэтому «линкифицировать» ссылки на картах и в генеалогии сейчас нечем — любой `<a>` был бы ложью.

**Что при этом в порядке.** Адреса ссылок существуют: 4 186 разобранных ссылок (данные карт 966, генеалогия 536, `raw` индекса 2 684) сверил с полным Синодальным текстом; подтверждённых несуществующих глав/стихов — **0**. Три флага разобраны как артефакт парсера и расхождение нумерации изданий (`Деян 19:41`/`Нав 6:27`).

**Что нужно от владельцев (по возрастанию цены).**

1. **Занято #2466/#2445:** у мест карт есть стабильные `id`/`placeId`, но страница не рендерит `id="place-<id>"`. Без этого якорей для вхождений взять негде.
2. **Занято #2445:** `scripts/build-scripture-occurrence-index.mjs:250-274` и `:451` — продюсер берёт якоря только из заголовков разделов и читает только `record.inspection.files`. Нужны якоря мест карт и источник острова генеалогии; тогда 22 вхождения без якоря на `/karty/*/` и `/rodosloviye/` станут точными.
3. **Занято #2447/#2450:** `DetailPanel.tsx:274-277` — до появления якорей (п. 1–2) оставить `<div>` и не ставить `<a>` в никуда.

**Чего я не делал.** Не правил ни один занятый файл; `js/search.js` не трогал (запрет владельца); клиентское поведение карт/генеалогии в браузере не проверял — Playwright в песочнице не запускается, это CI-only. Скрипты замера разовые, в репозиторий не добавлены: контрактом CI они станут только после появления настоящих якорей, иначе гейт будет зелёным на пустоте.

---

## Обновление round 9 (2026-12-06) — генеалогия: девять подписей «Лк 3:26-30» не своим стихом

**Найдено (FACT, §R отчёта).** В опубликованной проекции `/rodosloviye/` девять персон Лукиной ветви напечатаны с `ref` = «Лк 3:26-30», хотя их собственный TIPNR-ключ — `Luk.3.24` (Иосиф, Ианнай, Мелхий, Левий) или `Luk.3.25` (Наггесий, Если, Наум, Амос, Маттафия). Синодальный текст: 3:24 «Матфатов, Левиин, Мелхиев, Ианнаев, Иосифов», 3:25 «Маттафиев, Амосов, Наумов, Еслимов, Наггеев» — в 3:26–30 этих имён нет. Десятая персона того же блока, `matthat--luk-3-24`, уже имеет правильное «Лк 3:24».

**Корень — первичные данные, не проекция.** `data/genealogy/genealogy.json` (v1-seed, `ref` у `naggesi_lk`, `esli_lk`, `naum_lk`, `amos_lk`, `mattathias2_lk`, `joseph_lk2`, `jannai_lk`, `melchi_lk2`, `levi_lk2`) → `scripts/genealogy-build/build.mjs:201` (`sourceRef: seed.ref ?? null`) → `v2/persons.json.skeleton.sourceRef` → `publishable/persons.json.ref` (копия проверена: 154/154 совпадений) → `DetailPanel.tsx:277`. Патч одной проекции оставил бы противоречие в seed.

**Готовый патч, не применён (файл занят):** `patches/genealogy-luke-chain-refs.patch` — 9 строк в `data/genealogy/genealogy.json` (5 персон → «Лк 3:25», 4 → «Лк 3:24»). `git apply --check` проходит; после применения все 9 записей проверены (9/9), файл возвращён в исходное состояние. Порядок: применить → пересобрать `v2/persons.json` → пересобрать `publishable/persons.json` → пересобрать `/rodosloviye/`.

**Рекомендация без патча (политика имён — владельца):** три имени расходятся и с цитируемым стихом, и с собственным `original` в той же записи — `cush--gen-10-6` «Хус» (כּוּשׁ, Синодальный «Хуш»), `put--gen-10-6` «Фув» (פּוּט, «Фут»), `menna--luk-3-31` «Менна» (Μαϊνάν, «Маинанов»). У всех трёх `ru.review=false`, `ru.verseRef=null`.

**Что отверг сам, чтобы не отдать ложный дефект:** «имя не найдено в стихе» дало 15 персон, из них 12 — артефакт родительных падежей Синодального текста («Илиев», «Наумов»), реальных случаев три, а не пятнадцать. Одинаковые имена (Маттафия ×2, Иосиф ×2, Мелхий/Мелхий (Лк)) — не дубликаты: Маттафия есть в 3:25 и 3:26, Мелхий — в 3:24 и 3:29. Вне Лукиной ветви систематической ошибки адреса не нашёл: из 67 разобранных якорей 57 покрыты, 10 непокрытых объяснимы (первое упоминание ≠ основной отрывок).

**Ограничение.** Аудирована опубликованная проекция (154 персоны из 3 056 в `v2/persons.json`); остальные 2 902 читателю не видны и их `sourceRef` не проверялся. Доля «непокрытых» посчитана по 67 разобранным якорям — оценка снизу.

---

## Обновление round 10 (2026-12-06) — Матфеева ветвь чистая; два случая «не чинить»

**Проверено (FACT, §S).** 46 опубликованных персон с ссылками `Мф 1:x` — все попадают в стих, где имя стоит; ошибок адреса нет. Четыре автоматических «промаха» объяснены и сняты: Раав/«Рахавы» (транслитерация), Руфь/«Руфи» и Аса/«Асу» (падежи), Вирсавия/«от бывшей за Уриею» (Синодальный не называет её по имени).

**Просьба не «исправлять» при разборе §R:**
- `Joshua@Luk.3.29` («Иисус (Лк)») — в греческом Лк 3:29 стоит Ἰησοῦ, Синодальный печатает «Иосиев». Ключ и ссылка согласованы с греческим авторитетом; расхождение — о текстуальной базе, не о ссылке.
- `Joda@Luk.3.26` («Иода (Лк)») — стих верный (Лк 3:26 «Иудин»), расходится написание имени.

**Снятый собственный артефакт:** Вениамин («Быт 29-30, 49») — мой разбор списка глав остановился на «29-30», Быт 49:27 называет Вениамина; ссылка верная.

**Итог адресации генеалогии:** 154 опубликованные персоны — 9 исправлений (§R, патч `patches/genealogy-luke-chain-refs.patch`), 3 расхождения написания (Хус/Фув/Менна), 2 текстуально-переводческих (Иисус (Лк), Иода (Лк)), 0 ошибок в Матфеевой ветви. Дальше — политика имён и текстуальная база, не арифметика адресов.

**Политика и мой статус.** В `main` пришёл `b84dafe` (#2472, `docs/BRANCH_LIFECYCLE_V4.md` v4.4) — автономное завершение и merge своей полосы. Для этой ветки это **не действует**: у меня прямое указание владельца не выполнять merge и не менять `main`; политика прямо исключает «изменение защищённых решений владельца». PR остаётся Draft; чтобы он был смёржен, нужно отдельное разрешение владельца, а не моя инициатива.

---

## Обновление round 11 (2026-12-06) — состояние CI на `759f4944`: один красный чек, и он не мой

Ветка смержена с актуальным `main` (`cca84826`, #2473): конфликтов нет, `main` не трогает ни один мой файл. Локально после мержа: `cache-bust` — «synchronized», сборка exit 0, alias parity 3550/3550, index resilience, reader-handoff 11/11, suggestion, head-asset-authority (45/625), occurrence `--dist=dist` (1389/3550/148/86), `audit-pro` 168 passed / 6 warnings / 0 errors.

**CI на `759f4944`: 45 pass / 3 skipping / 1 fail.**

1. `Chromium + Firefox + WebKit Reader controls and real-asset contracts` — **упал на первом прогоне и прошёл на повторном на том же head** (run `47678617891`, шаг «Run exact-head Library source browser integration»). Мой диф с прошлого зелёного head (`4f2e5610`) не менялся; это флейк, а не регрессия. Фиксирую как флейк, потому что повтор на том же коммите даёт success.
2. `guard` — **ложная коллизия, не мой диф.** Шаг «Guard active lane collisions» берёт файлы более ранних PR из `/pulls/<n>/files`. У PR **#2450** `base.sha` = `4d7e4ee2` (устаревшая), поэтому GitHub показывает **57 файлов**, тогда как реальный диф с живым `main` — **25**, и пересечений с моими 18 **ноль**. 47 «фантомных» файлов включают мои собственные `js/search.js`, `404.html`, `scripts/search-modal-browser-contract.mjs`, `css/site.css`. Воспроизвёл локально: `node scripts/shared-diff-authority.mjs` даёт корректный `effective_base=cca84826`, но кандидат (`#2450`) приходит со списком из API.
   **Минимальное лечение — на стороне #2450:** смержить текущий `origin/main` в свою ветку и запушить; `base.sha` обновится, фантомные файлы исчезнут. Запрос отправлен комментарием `7462434301`; я не правлю ни их файлы, ни общий guard. До этого момента мой единственный красный чек остаётся внешним.

## Round 13 — main merged again, and the lane's only red job is outside the lane

- Head: `eafdadf4` → **`20eefce2`** (merge of `origin/main` `33029036`, A02 GNOMON atlas/archaeology: 72 files, zero overlap with `search`/`scripture`/`genealogy`/`js/`). Tree clean, pushed, PR #2459 still **Draft**.
- Re-verified at `20eefce2`: build exit 0 / drift 0, cache-bust «synchronized; not modified», alias parity 3550/3550 + 15/15, occurrence-card PASS (3 negative controls), index resilience PASS, suggestion 4/19/7, occurrence `--dist=dist` 1389 refs / 3550 occ / 148 texts / 86 routes.
- `Мф 5–7`: previous round's "dead end" **closed as a non-defect** (§U of `A07-SIFT.md`) — `chapter-range` records `matfeya:5–7` (40 occ) and `3ioanna:9–10` (12 occ) exist, and the real normalizer resolves `Мф 5–7`, `Мф 5-7`, `Мф 5`, `Мф 5:3`, `3 Ин 9`, `3 Ин 9–10`. Do not patch `data/search-manifest.json`.
- **Blocker confirmed on three heads:** also fails on `20eefce2` and `1bc95447` (audit-only follow-up), i.e. 4 attempts, never green since `main` `d3acab24` entered the branch; `guard` green on `1bc95447`.
- **Blocker (CI-only, outside the lane):** `tts-download-consent.yml` job «Consent UI and reader-route browser contract», step «Crawl every production-like TTS route» fails **deterministically** on `eafdadf4` — run `47713645407`, job `146284846610` (attempt 1) and `146294368693` (attempt 2), exit code 1, ~8 min, no step/job timeout configured; sibling job green. Same workflow was green on the 11 preceding heads of this lane; the only delta is the merge of `main` `d3acab24` (#2475 A09 tactile `is:global` chrome rules `5b5b0134`, #2447 genealogy). Reported on #2459 (`7467288518`) and on #2475 (`7467290918`).
- Logs/artifacts unreachable here (`productionresultssa2.blob.core.windows.net`); check-run annotation is only «Process completed with exit code 1». Static pre-checks on the failing head's `dist/` did not reproduce: 83 crawl-candidate routes, 0 without static play markup, 0 missing series link targets.

## Round 13 (continued) — declared-reference coverage gate

- New: `scripts/search-scripture-declared-reference-coverage-contract.mjs` — every `scripture` form declared in `data/search-manifest.json` must resolve through the real `__gbScriptureKey` to an index reference that carries an occurrence on the declaring route; 7 range/chapter/verse spellings pinned; 3 in-memory negative controls + one end-to-end control (bogus `Авв 3:17–19` in a manifest copy → exit 1 with an exact message).
- Result: 32 declared forms (21 distinct) covered, 45 chapter-range records present, exit 0. `npm run workflows:check` PASS (npm 10.9.9 via `/tmp/npm10`, 304 action pins, Node 22.23.4 / npm 10.9.9 pin contract).
- Wired as a step in `.github/workflows/scripture-occurrence-index-contract.yml` + path filter in both `pull_request` and `push` blocks.
- Measured (not fixed — owner decision): 126 chapter-inside-range queries across 37 ranges have no exact chapter record and fall back to legacy article search; 12 chapter records are thinner than their containing range (`Матфея 5` — 2 occurrences vs 40 in `matfeya:5–7`).

## Round 14 — Luke-chain patch applied (#2450 merged), main re-merged

- Merged `origin/main` `f56ac63c` (#2450 genealogy, #2477 tactile) → head `8af400c0`; had to `git fetch --deepen=400` first because the shallow clone lost the merge base ("refusing to merge unrelated histories").
- `data/genealogy/genealogy.json` released (#2450 merged; #2452 touches only `v2/name-etymology.json` + `scripts/genealogy-build/*`), so `patches/genealogy-luke-chain-refs.patch` is now **applied**: 9 Luke-branch persons moved off the coarse `Лк 3:26-30` (`naggesi_lk`, `esli_lk`, `naum_lk`, `amos_lk`, `mattathias2_lk` → 3:25; `joseph_lk2`, `jannai_lk`, `melchi_lk2`, `levi_lk2` → 3:24).
- Verified three ways: name stem present in the RUSSYN verse (9/9), father-adjacency in the chain, and agreement with the v2 projection's own `firstRef.ru`/`osis` (9/9 — v2 already knew the verse; only v1's coarse `ref` disagreed).
- Do **not** "fix" `joseph_lk` (father Ионан → 3:30) or the 8 remaining records on `Лк 3:26-30`: their names are inside that range, the citation is coarse but true.
- Regenerated `data/genealogy/v2/publishable/{persons,meta}.json` (deterministic on a second run); 5 genealogy contracts green; scripture index `--check` still current.
- Still open in lane: C5 anchors patch (#2445 owns the index), C6, TTS-consent crawl blocker (main-side, reported on #2459/#2475).

## Round 14 (correction) — pinned v2 corpus also carries the coarse ref

- First attempt regenerated only `v2/publishable/*` → CI job «Regenerate pinned v2 corpus» failed. The pinned corpus keeps the v1 ref in `skeleton.sourceRef`, and `v2/meta.json → inputs.v1Skeleton.sha256` must track `genealogy.json`.
- `build.mjs all` cannot run in this sandbox (fetches STEPBible/TIPNR from `raw.githubusercontent.com`), so the generator's changes were replicated by hand: 9 `skeleton.sourceRef`, refreshed `inputs.v1Skeleton.sha256`, then `build-publishable-projection.mjs` recomputed `sourceHashes`. Self-check: curatedV1 / v2Persons / v2Meta all match; publication audit clean; 5 genealogy contracts green.
- Decisive verdict pending on CI: «Require byte-identical committed regeneration» (`git status --short -- data/genealogy/v2` after `build.mjs all`).
- Also red in the same run: `Consent UI and reader-route browser contract` (known main-side TTS crawl) and `Home Chromium WebKit contract` (new — check whether flake or main-side).

## Round 14 (outcome) — Luke-chain fix held back by a frozen search-order expectation

- The data fix was verified (name-in-verse 9/9, chain adjacency, v2 `firstRef` 9/9) and the pinned corpus was brought in line, but CI then failed deterministically on «Run genealogy Chromium WebKit contract» (heads `a8b950f8`, `b8d9ed5ac`).
- Cause, reproduced locally without a browser: `scripts/genealogy-browser-contract.mjs:326` freezes the ambiguous-search order `['joseph_lk','joseph_lk2']`; `searchGenealogyPeople()` sorts by `score → name.ru → ref → id`, so giving `joseph_lk2` its true `Лк 3:24` reorders it to first (`["joseph_lk2","joseph_lk"]`). The expectation encodes the coarse ref the fix removes.
- Per the lane rule (external blockers are reported, not patched) the data change was **reverted** to `8af400c0` state; `patches/genealogy-luke-chain-refs.patch` stays ready with the regeneration recipe. Diagnosis handed to the genealogy owners.
- Lesson for the gate set: a contract that freezes a *sort order* derived from data is a data-artifact snapshot; it must assert set-equality + stability instead.

## Round 15 — root cause of the red TTS crawl found statically

- Built `dist` at the last green head `2b902150` (worktree) and at the current head, with Node 24.19.0 from the wheel package (the pipeline requires ≥ 22.23.4; the sandbox ships 22.22.3), then diffed the crawl's own feature set per route.
- Candidate-route count went 81 → 83; the two new ones are `/nagornaya/istochniki/` and `/nagornaya/nakhodki/`, which have **no** play marker, no `data-fc-root`, no controller — only the string `gbx-tts` inside an inline `<style>`: `.gbx-tts-speed{min-width:28px;min-height:28px}`, added by `6e752b85` (#2475) as `:global(.gbx-tts-speed)`.
- Mechanism: the crawler's marker regex `\bgbx-tts\b` matches CSS text → page enters the crawl set → `visiblePlayCount === 0` → status `no-visible-play` → the workflow post-assert (`status !== 'pass'`) fails. The class is dead: 0 of 114 pages contain `gbx-tts` in markup.
- Fix belongs to others: drop the dead `:global` rule (#2475's file) and/or make the crawler scan markup only (strip `<style>`/`<script>` before the marker test). Reported, not patched — lane rule.

## Round 16 — main re-merged (e522af445) and the whole lane re-measured on the merged head

- Merge of `origin/main` `e522af445` (#2480 atlas single-writer): 6 files, atlas only, no conflicts → head `c55e4aab5`, tree clean.
- Local re-verification at this head (toolchain: Node 24.19.0 from wheels for the build, which needs ≥ 22.23.4; npm 10.9.9 reinstalled into `/tmp/npm10` for the pin contract):
  - `cache-bust --write` → revisions synchronized, repo unmodified; `strangler:build:production-like` → exit 0, drift 0;
  - index `--check` → 1389 references / 3550 occurrences / 104 routes; contract 1389 / 3550 / 148 curated texts; `--dist=dist` → dist witnessed **86 routes**;
  - alias parity 3550/3550 + 15/15; occurrence cards PASS; declared-reference coverage PASS (32 forms / 2 range spellings / 3 controls); index resilience PASS; suggestion 4 / 19 / 7-in-2-forms; handoff 11 cases;
  - `audit-pro` clean (report deleted); `workflows:check` PASS (304 action pins, Node 22.23.4 / npm 10.9.9 pin contract).
- TTS crawl defect still present after the merge, re-measured statically: 83 candidate routes, and the two additions are `/nagornaya/istochniki/` and `/nagornaya/nakhodki/`.
  **CORRECTED in round 18 (§Z):** the static reading «they carry no play element» is wrong — `js/site.js:266–268` creates `.gbx-tts`/`.gbx-tts-speed` at runtime, and the hosted log shows `/nagornaya/nakhodki/` at 390 px with `visiblePlayCount=3` while `/nagornaya/istochniki/` is `0`. The CSS-deletion patch is withdrawn and deleted; the real defect is a runtime absence on `/nagornaya/istochniki/`, owned by #2475/#2478.

## Round 17 — the two substantive review remarks closed in code; enforcement still opt-in

- Review `14:03:38Z` point 1 was a real source-level bypass: the host oracle overwrote duplicate ids (last-wins), so a later `h2#target` masked the earlier `button#target` the reader actually reaches. Fixed to **first-occurrence-wins**; later duplicates become `{kind:'ambiguous-duplicate', firstKind, duplicates, reason}` and are a defect kind.
- Point 2 (`HOST_DEFECT_KINDS` lacked `container` while the body promised to fail on any non-section): added an explicit product criterion as a comment — named container (`aria-label`/`aria-labelledby` non-empty) ⇒ `container-named`, allowed; unnamed container ⇒ `container`, defect.
- Fixtures 9 → 13 (both duplicate orders, named container, plain container); loop now asserts `firstKind`/`duplicates` too. Negative control (copy with the `duplicates > 1` branch disabled) fails exactly on the two duplicate fixtures — the fixtures bite.
- Measured on `a8d4a3da8` with a fresh `dist` (114 pages / 86 routes with occurrences): 622 anchored destinations / 1930 anchored occurrences; `section` 554/1835, `container` 1/1 (`/articles/kod-da-vinchi/#timelineAnim`, `<ul>`), `container-named` 0, `ambiguous-duplicate` 0, `document-root` 33/42, `closed-accordion-body` 20/27, `inline` 11/21, `control` 3/4 → non-section 68/95 = 4.92 %.
- Gates re-run on the new code: source-mode contract exit 0 (1389 / 3550 / 148), `--dist` witnessed 86 routes, `--audit-hosts` exit 0, `--enforce-hosts` exit 1 with 68 destinations (opt-in, not wired into CI), `validate:static-publication` exit 0, `workflows:check` PASS.
- Nothing was touched outside my lane; `data/scripture-search-index.json` (#2445) and `karty/*/route.json` (#2466) untouched, no new branch, no producer-scope change. `src/lib/asset-version.js` reconciliation stays sequenced with #2451.
- Sandbox note for the next round: this session lost `node_modules`, `dist` and `/tmp` (9th rollback), so the build recipe had to be re-created from scratch — Node 24.19.0 wheel (`nodejs-wheel-binaries==24.19.0` from PyPI), `npm@10.9.9` into `/tmp/npm10` (PATH wants `/tmp/npm10/bin`), then `npm ci`, `cache-bust --write`, `strangler:build:production-like` (~1m47s).

## Round 18 — §X retracted per W318, main `bce9003` merged, genealogy handoff re-routed

- Sandbox rollback #10 recovered the usual way (`git fetch` + `git checkout -B … origin/<lane> -f`), local head restored to `7a7792e1e`, tree clean. `main` had advanced to `bce90037d` (#2490 «fail closed on missing smoke tooling…», 2 files: `scripts/bible-app-browser-adjudicate.mjs`, `scripts/dist-smoke-audit.js`); merged into the lane → head `09478855c`, no conflicts, diff vs main still 22 files.
- **§X retracted (owner W318):** static crawl discovery ≠ runtime TTS absence. `js/site.js:266–268` builds `.gbx-tts` (and its `.gbx-tts-speed` button) at runtime, so a CSS-only marker in `dist` proves the page *entered the crawl set*, not that the rule is dead or that no controls exist. Hosted evidence on the same head: `/nagornaya/nakhodki/` mobile-390 `visiblePlayCount=3`, `legacyOverlay=true` (product finding); `/nagornaya/istochniki/` `visiblePlayCount=0` (real runtime absence). Correction written in §Z; §X carries a pointer to it; `patches/nagornaya-dead-gbx-tts-speed.patch` **deleted** rather than left lying around. Neither the crawler, `NagornayaProjectNav.astro` nor `js/site.js` touched.
- Genealogy handoff on this thread (11:25:01Z, А08 KANON / `genealogy-ru-translit-fix.patch` from #2466) is addressed to «the owner of `data/genealogy/*`» — that is **not** this lane: `git diff --name-only origin/main...HEAD` contains zero `data/genealogy` paths (the nine-ref Luke patch was reverted in §W). Pointed back to #2450/BASALISK and #2466 rather than accepting ownership of files this PR does not carry.
- Gates re-run on the merged head `09478855c` (Node 24.19.0 for the build, npm 10.9.9 for the pins; sandbox was rebuilt from scratch again): source contract exit 0 (1389/3550/148), `--dist` witnessed 86 routes, `--audit-hosts` exit 0 with the same 622/1930 split, `validate:static-publication` exit 0, `workflows:check` PASS.

## Round 19 — shared navigation timeout on the Gill III route: static candidates eliminated, cause not established

- Sandbox rollback #11 (local head back at `132dcbbe`, 179 dirty entries) recovered from the remote lane → `fe92df648`. `main` had advanced `bce90037d → cc747cd28` (#2491, #2492, #2409 PDF research) → merged, head `d9b5980f4`, no conflicts.
- Owner W331: at `fe92df64` two independent hosted jobs fail navigation on the **same** route `/articles/dzhon-gill-chast-3-nasledie/` — «Gill mobile layout» (`networkidle`, 23/24 cases) and Reader (`speedrail-ssr-focus-browser-test.mjs:105`, `waitUntil:'load'`, 30 s) — while other contracts in the same Reader job pass 572/572 and 3060/3060. Instruction: find the shared route/resource dependency from pending/failed requests and a deterministic local fixture; do not raise timeouts, do not skip cases, do not call it a flake.
- **Deterministic probe** (`audit/arena-cohort/2026-12-05/a07-route-resource-probe.mjs`) reproduces the test's own static server (`reader-speedrail-ssr-focus-browser-test.mjs:32–62`) and requests every load-critical resource of a route (scripts, `stylesheet|preload|icon|manifest`, `img src`, `source srcset`) with an 8 s per-request ceiling:
  - `/articles/dzhon-gill-chast-3-nasledie/` — **47 resources, all 200, slowest 120 ms**, 0 bad;
  - control `/articles/dzhon-gill-chast-2-uchenyi/` — 49 resources, slowest 65 ms; `/articles/dzhon-gill-chast-4-ekzeget/` — 36, slowest 22 ms.
- Also excluded statically: no external `@import`/third-party `<link>`, no `<iframe|object|embed|audio|video>`, no `<meta refresh>`, no sync XHR / `document.write` / `window.stop` / JS redirect at load, no static imports in the 12 inline modules (no external URLs), all 15 image/srcset variants present, TTS engine loads only same-origin `/vosk-tts-engine.js` and `/vosk-tts-worker.js`.
- Only measured difference of the route: heaviest in the family — 413 687 B HTML, 1901 tags, 34 scripts, 21 stylesheets, 124 internal links, `wordCount` 10 676 (past crawl). Next largest is 390 553 B / 1798 tags — a 6–10 % gap, which does not explain 30 s and is not claimed as the cause.
- Status: **cause not established**; statics eliminated by the measurements above. What would settle it: the pending/failed request list from the failing trace, or the exact Playwright line (the job annotations expose only «exit code 1», and `--log-failed`/artifacts are unreadable in the sandbox). Not patched, no timeouts raised, no cases skipped, no foreign test touched.

## Round 20 — cache-manifest reconciliation with #2451 proven before either merge

- Rollback #12 recovered from the remote lane → `3508bcf35`; `main` unchanged at `cc747cd28`.
- CI on `3508bcf35`: 39 pass / 3 skipping / 1 fail (external `Consent UI…`, step 7 TTS crawl) / 6 pending at inspection. Note the failing job spent **30 min in «Install dependencies»** (20:56 → 21:26) and only 6m41s in the crawl itself — the long job duration is runner slowness, not the crawl.
- Review remark (e) closed by measurement instead of a promise: `git merge-tree --write-tree` of #2451 head `1bf7a02d` and this lane `3508bcf35` merges **cleanly**, auto-resolving `src/lib/asset-version.js` with both revision sets. Full verification of the merged manifest: **45 of 45 entries** match the md5-8 of the merged blobs (0 missing, 0 mismatched), including my `js/search.js 8804703d` and #2451's `css/floating-cluster.css`, `js/enhancements.js`, `js/highlights.js`. So whoever merges second gets a zero-diff `cache-bust`; no manual manifest surgery, no whole-file move, no branch created for the rehearsal.

## Round 20 (cont.) — the oracle fixtures now guard the default gate, not only audit mode

- Gap found while re-reading the review remark: `runDestinationHostOracleFixtures()` ran only under `--audit-hosts`, so a classifier regression would leave the default CI steps (source, `--dist`) green. Fixtures are pure (inline HTML, no dist), so they now run on **every** invocation.
- Verified: source exit 0 with byte-identical output (1389/3550/148); `--dist` exit 0, 86 routes; `--audit-hosts` exit 0 (622/1930); `--enforce-hosts` exit 1 with 68 destinations; negative control (duplicate branch disabled) now fails **without** `--audit-hosts`, on exactly the two duplicate fixtures.
- Sandbox note: rollback #13 wiped `/tmp` again (node shim, npm prefix) and `node_modules`/`dist`; toolchain rebuilt from the PyPI wheel as usual, `npm ci`, `cache-bust --write`, full production-like build (114 pages).

## Round 21 — Reader job failure on a63f616df traced to browser launch, not to an assertion

- Rollback #14 recovered from the remote lane → `a63f616df`; `main` advanced `cc747cd28 → 6364ba5` (#2494 print-evidence binding) → merged, head `3d071960c`, no conflicts, diff vs main still 22 files.
- CI on `a63f616df`: 39 pass / 3 skipping / 2 fail. Mine: `Deterministic source index and dist witness` **pass** (3m39s) — the always-on fixtures are green in CI.
- Reader job (`47932255612`, 46 min) failed at **step 8** `reader-library-v3-progress-test.cjs`, not at step 12 (the Gill III route from W331). The stack points at `scripts/reader-library-v3-progress-test.cjs:638:29` = `const browser=await driver.launch();` — i.e. browser start-up, before any navigation or assertion. Locally unrunnable (no browsers in the sandbox).
- Cross-head evidence that reader code is not the differentiator: `3508bcf35` ran the **whole** Reader job green with the same `js/search.js`, `404.html`, `asset-version.js`; `fe92df648` failed at step 12; dependabot branch `bafccf755` failed at the **same step 8** with none of my changes. Most plausible cause: runner resource exhaustion (14 runs queued, a neighbouring job spent 30 min in «Install dependencies»), but this is explicitly *not* proven — no launch-error log, no runner metrics.
- Still open for W331: whether the Gill III navigation timeout reproduces on a green-runner head; on `3508bcf35` it did not.

## Round 22 — §AC retracted: the Reader failure is the WebKit cross-tab progress witness (#2464), not browser launch

- Owner W356 gives the real trace: `scripts/reader-library-v3-progress-test.cjs:407`, WebKit foreign-conflict witness — expected `Other tab/second/0.25`, actual `Cold/third/0.975359`. My round-21 claim («failing frame is `driver.launch()` at `:638`») came from a **local** run where no browsers exist; I attributed that frame to CI without having the CI trace. Marked as retracted in §AC, corrected in §AD. Same error class as §X: a measurement from one environment presented as a measurement from another.
- Code path read (not executed): `js/reader-library-research-core.js` — `onScroll` captures `expected` at scroll time, 800 ms debounce, `updateProgress` CAS on exact record equality, `refreshReading`/`onStorage` cancel pending intents unless the exact acknowledged own successor. The cold tab's queued scroll write became canonical over the foreign record; mechanism is **hypothesis with code pointers**, not proven (no runtime witness available).
- Ownership: #2464 «fix(reader): preserve cross-tab reading progress in WebKit» (draft `be95178fe`). No writes there and none to reader files.
- W356 also accepts the fixtures-on-default-direction but not full host acceptance; enforcement stays opt-in because 68 destinations are not re-anchored and that data belongs to #2445.

## Round 23 — a machine-readable defect inventory for the re-anchoring lane

- Rollback #15 recovered from the remote lane → `e06ba87f5`; `main` unchanged at `6364ba5` (already merged).
- CI on `e06ba87f5`: 37 pass / 3 skipping / 1 fail (`Consent UI`, external TTS step 7) / 8 pending at inspection — **the Reader job passed (32m13s)**, i.e. the WebKit foreign-conflict witness did not reproduce on this head; TTS fails exactly as §Z.1 describes.
- New in-lane capability: `--host-report=<path>` on `scripts/scripture-occurrence-index-contract.mjs` emits the full anchored-destination inventory (requires `--dist`, default behaviour unchanged, deterministic output — two runs produced byte-identical files, `md5 47b06595…`).
- Artifact `audit/arena-cohort/2026-12-05/a07-host-defects.json`: 622 destinations / 1930 occurrences, **68 defect destinations / 95 occurrences / 40 routes**, by kind `document-root` 33, `closed-accordion-body` 20, `inline` 11, `control` 3, `container` 1. Row-level sums verified against the totals, so the list is exhaustive rather than truncated — this is the input `data/scripture-search-index.json` (#2445) needs to re-anchor before `--enforce-hosts` can ever be switched on.
- Not done on purpose: no enforcement toggle, no index edits, no route edits, no acceptance claim.

## Round 24 — the #2493 junction rehearsed: both deltas survive, full three-way verification

- SYSTEM W28 (`01:41Z`): the TTS patch (#2493, head `f18581fe0`) bumps `js/site.js a505847b → 366e9647` in `404.html`, `src/lib/asset-version.js` and `sw.js`; the Guard treats `sw.js`/`404.html` as exclusive, so coordination is required before #2493 acceptance. My lane also edits `404.html` + `asset-version.js`, on a different asset.
- `git merge-tree --write-tree f18581fe0 4984cee66` → clean, auto-merges `404.html` and `asset-version.js`. Merged tree `2714d10e` carries `js/site.js?v=366e9647` **and** `js/search.js?v=8804703d` in `404.html`, both entries in `asset-version.js`, and `sw.js` with site.js bumped and no search.js entry (it is lazy, never precached).
- Full verification of the merged tree: **45/45** manifest entries match md5-8 of their blobs (0 missing / 0 mismatched); `sw.js` precache — 37 versioned entries, **0** revision mismatches against the manifest, 0 manifested-but-unversioned.
- Consequence: either merge order works, and the second lane gets a zero-diff `cache-bust`. The Guard should not be disabled or bypassed — the file *is* exclusive; the second merger must regenerate revisions rather than hand-merge.
- Also verified the round-23 artifact independently of the code that produced it: for all **622** rows, the id declaration exists in the built page, the element tag matches `tag`, and the occurrence count matches `duplicates` (`0` not-found, `0` tag mismatch, `0` count mismatch).

## Round 25 — inventory invariance proven against an unrelated main change

- `main` advanced to `a8820c6b2` (#2485 a11y: contrast, target sizes, label names, rail-TOC layout; 32 files incl. `src/styles/*`, `NagornayaProjectNav.astro`, Gill components) → merged, head `a2a6df00d`, diff vs main 23 files.
- Rebuilt `dist` (114 pages) and regenerated the host inventory: **byte-identical** (`md5 47b06595…`, 0 added / 0 removed / 0 changed), totals unchanged (622/1930, 68/95/40). The artifact drifts only when addressing changes, not when neighbouring lanes touch unrelated CSS/markup.
- Gates on the merged head: source exit 0 (1389/3550/148), `--dist` exit 0 + 86 routes, `--audit-hosts` exit 0, `--enforce-hosts` exit 1 with the same 68 (opt-in), `validate:static-publication` exit 0, `workflows:check` PASS, `audit-pro` 0 errors.

## Round 26 — each defect now carries a mechanical target suggestion

- `--host-report` gained `suggestion` per defective destination and `defect_with_suggestion`/`defect_without_suggestion` in totals. Candidates are only reachable addresses (`h1–h6`, `section`, `figure` with a non-empty `id`), in document order: `document-root` → first following section (`following-section`); every other defect → nearest preceding section (`preceding-section`); `ambiguous-duplicate` → `deduplicate` with no target; no section on the route → `none`.
- Current head: **68/68** defects have a target (35 preceding, 33 following, 0 none) — e.g. closed accordion answers → their `#faq` heading, page roots → the following figure/heading.
- Suggestions verified independently of the code that produced them, over the built pages: all 68 targets exist, tags match, ids are not duplicated (`0/0/0`). Artifact still deterministic (`md5 05a57f0b…`, two runs).
- Boundary: a suggestion is a mechanical "where a reachable address exists on this route", not a claim about what the occurrence means. Choosing remains the index owner's call (#2445); enforcement stays off.

## Round 27 — suggestion logic is fixture-guarded, with a real negative control

- Fixture rows can now declare `expectedRule`/`expectedAnchor`; the loop compares `suggestion.rule` and `suggestion.anchor` alongside `kind`/`firstKind`/`duplicates`.
- Cases added: `<main>` with no sections → `none`; `<span>` after a section → `preceding-section`/`chunk-a`; `<main>` then `<h2 id="first-section">` → `following-section`/`first-section`; `<div>` after `<h2 id="before">` → `preceding-section`/`before`; both duplicate orders → `deduplicate`/null; unnamed container alone → `none`.
- Negative control, honestly: the first mutation (dropping the `document-root` branch) was **unobservable** — in a fixture where `<main>` precedes the first section, "preceding" finds nothing and the fallback yields the same answer, so it proved nothing. The second mutation (`suggestFor` always `none`) produced **8 failures** (4 fixtures × rule and target), which is the real proof. Temporary copies deleted.
- Data unchanged: artifact regenerated → same `md5 05a57f0b…`; `--dist` exit 0 with 86 routes; `--audit-hosts` exit 0 (622/1930).

## Round 28 — both CI failures traced to mechanism; #2497 merged; inventory invariant again

- **`guard` (step 4) was a stale merge ref, not a code defect.** `scripts/shared-diff-authority.mjs:58–74` fails closed when the PR merge ref's base parent ≠ live target. The run's merge ref had been built while `main` was at `a8820c6b2`; by check time the live target was `0fdfd96f7`. After merging `origin/main` and pushing `a06f6fd7c`, I verified the **actual** merge-ref parents instead of waiting for CI: `refs/pull/2459/merge` = `d7ed482` with parents `(0fdfd96f7, a06f6fd7c)` — both step-4 predicates hold by fact.
- **Step 11 (`exact-head Gill whole-page and atlas contracts`) is not my code.** Between the last green run of this workflow on the branch (`e06ba87f5`, 00:09Z, step 11 success) and the red head (`e4ff0e4b4`, 03:41Z), the only non-`audit/` changes are my `scripts/scripture-occurrence-index-contract.mjs` (never loaded by a page) and the nine files of `a8820c6b2` = #2485 (reader contrast, target sizes, label names, rail-TOC layout). `js/search.js`, which does execute on the Gill page, is byte-identical to the green run and is excluded.
- **Why #2485 met this contract only here:** head `83ddb075d` has **zero** runs of `Reader controls a11y` (`total_count: 0`); the branch's last run (`2604d11e7`) failed step 8. So its Gill-series changes (`GillSeriesResponsiveStyles.astro` +32, `GillReaderSettingsSheet.astro`, `GillMobileMarginalia.astro`) were never checked against the 144-case contract (`:239–249`, atlas `:97–102`).
- **Stated boundary:** the failing assertion line is unknown — job log redirects to `productionresultssa12.blob.core.windows.net` (unreachable: `EOF`) and no browser exists locally, so step 11 is not reproducible here. What remains is a falsifiable split: if #2485 is the cause, `a06f6fd7c` fails the same step; if it was a flake, it passes. The earlier phrasing "step 11 is specific to my head" is withdrawn.
- **#2497 merge:** `origin/main` `0fdfd96f7` (atlas-labels NaN, 4 files) merged cleanly → `a06f6fd7c`; 23 files vs main. It cannot reach the Gill page (no `labels-levant` reference in the built HTML). Rebuild 114 pages; inventory **byte-identical** (`md5 05a57f0b…`) — §AG/§AH hold on the new base.
- **Gates on `a06f6fd7c`:** source 0; `--dist` 0 (86 routes); `--audit-hosts` 0 (622/1930); `--enforce-hosts` 1 with the same 68 (opt-in); `--host-report` 0; `validate:static-publication` 0; `workflows:check` PASS (306 pins, Node 22.23.4 / npm 10.9.9); `audit-pro` 0 errors. Own mistake recorded: the first `--audit-hosts/--enforce-hosts/--host-report` runs lacked `--dist=` and exited 1 on argument refusal — not audit results; rerun with `--dist=dist`.
- **Deliberately untouched:** no guard edit, no step-11 bypass, no timeout widening, no skipped cases, no Reader/TTS/atlas source edits (#2485 belongs to its owner), enforcement still off.

## Round 29 — corrections: step 11 was a flake; the guard verdict needs the live head

- **Step 11 was a flake, not #2485.** Re-run `47993503282` on the *same* head `a06f6fd7c` passed step 11 (`11 completed success Run exact-head Gill whole-page and atlas contracts`), while `47980815036` on identical content failed it. The exclusion-based attribution in §AJ is withdrawn; the separate process fact stands — head `83ddb075d` has zero runs of that workflow.
- **A stale-head re-run cannot re-validate the exact-head guard.** Re-run `47993503262` (head `a06f6fd7c`) failed step 4 because the PR head had moved: the merge ref is now `f6d394c` with parents `(0fdfd96f7, e1ea146a3)`, so `parents[1] !== head` fires while `parents[0]` still equals the live target. The §AJ base-parent mechanism is untouched by this.
- **My own measurement error, corrected:** `/actions/runs?head_sha=<short SHA>` silently matches nothing. Both docs heads actually have **29** runs each (queried by full SHA). The §AJ claim "docs-only heads trigger no CI / paths filters skip them" is false (`shared-files-guard.yml` has no `paths:` at all); what actually happened is that my consecutive docs pushes and stale-head re-runs cancelled the head-appropriate runs via `cancel-in-progress`.
- **Right repair:** re-run the cancelled runs of the *live* head `e1ea146a3` — `47995596370` (guard), `47995596382` (reader) — where the merge ref `f6d394c` satisfies both step-4 predicates.
- **`TTS Download Consent` is deterministically red on `e1ea146a3`:** step 7 `Crawl every production-like TTS route`, 2/2 (`47995596689` re-run). Runtime series-navigation crawl (`series-pointer`, `neighbour-enter`, `mobile-touch`, "did not start speech"). Not attributable to this lane (the crawl script has no asset-revision dependency, and this lane touches no TTS file); equally not provably pre-existing (every other TTS run on this branch is `cancelled`; the green `2fd98a275` belongs to another branch; last `main` green is `3f8f9d9d0`, 2026-12-05). Handed to the TTS owners as evidence, not fixed here.

## Round 30 — the three open questions closed by measurement

- **`guard` green on a live head:** `47995596370` (head `e1ea146a3`) — `success`, 43/43 steps, including step 4 `Resolve live PR diff authority`. Merge ref `f6d394c` = `(0fdfd96f7, e1ea146a3)`, both predicates hold. The stale-merge-ref diagnosis from §AJ is now confirmed by CI; no script change needed.
- **Step 11 green on the live head `10735cc84`:** `48007952002` step 11 `completed/success`. That is three positive observations of the same contract on the same content against one negative — the flake reading is no longer a two-sample inference, and #2485's contrast/label/target-size change is not a reproducible defect here.
- **`TTS Download Consent` red 3/3 at step 7** (`47995596689` twice on `e1ea146a3`, `48007952381` on `10735cc84`) — deterministic across heads with identical content, so not runner noise.
- **TTS boundary measured, not assumed:** the evidence artifact exists (`tts-consent-reader-browser-47995596689`, 374 961 B; `tts-source-contract`, 2 650 B) but downloads go to `productionresultssa10.blob.core.windows.net` and abort with `EOF`, same as job logs. So the per-route `status: 'product-finding'` entry from `reports/tts-route-crawl.json` is unavailable here: the step and the scenario list are known, the failing route/scenario is not. No guess substituted.
- **No channel from this lane:** the crawl script has no `asset|revision|?v=|version` reference and no TTS/series file is touched by this diff; handed to #2475/#2478 as a 3/3 reproduction. Still not claimed as pre-existing (all other runs of that workflow on this branch are `cancelled`; nearest green is another branch; last `main` green `3f8f9d9d0`, 2026-12-05).
- **Round 30 final rollup on `10735cc84`: 29 runs, 27 `success`, 2 `failure`.** `Reader Controls` finished fully green (`48007952002`: steps 11, 12 and 13 all `success`), which supersedes the "still running" phrasing in §AJ.3. Red #1 is `TTS Download Consent` step 7, now 3/3 across two heads. Red #2 is `Runtime Interactive Audit` step 12 on `10735cc84` only — it passed on `e1ea146a3` (`47995596377`) and `97898fb9a`, and the delta between those heads is `audit/` docs only, so it is the same flake class as step 11 (one negative against three positives on identical content).
- **Recurrence of my own short-SHA error, caught in place:** querying the rollup with `head_sha=10735cc84` returned 0; re-queried with the full SHA and got 29/27/2. The written lesson from §AJ.1 is what caught it.

## Round 31 — the TTS red is the known §Z blocker, not a new finding

- **Self-contradiction fixed:** rounds 29–30 framed `TTS Download Consent` step 7 as a fresh "lateral finding" and handed it to "#2475/#2478". §X (round 15) and §Z (round 18) already analysed this exact step and script, with the substantive conclusion intact: `/nagornaya/istochniki/` has `visiblePlayCount=0` after execution (real runtime defect), `/nagornaya/nakhodki/` has `visiblePlayCount=3` with a legacy overlay. §AJ.5 restates it as a recurrence, not a new entity.
- **What rounds 29–30 added and keep:** determinism **3/3** across two heads with identical content (`47995596689` ×2 on `e1ea146a3`, `48007952381` on `10735cc84`), and a measured second boundary — the evidence artifact (`tts-consent-reader-browser-47995596689`, 374 961 B) is also on `productionresultssa10.blob.core.windows.net` and aborts `EOF`, like the logs. So §Z's "only the owner's log knows what the crawler saw" is confirmed, not weakened.
- **Wrong addressee corrected:** #2475 is a *merged* A09 TACTILE PR (it added `:global(.gbx-tts-speed)`, which puts the pages into the crawler's set); #2478 is an *issue* on Nagornaya route eligibility. Provenance by code: `scripts/tts-route-crawl-browser-test.js` last changed by `132dcbbea` (#2435, 2026-12-05); the failing step lives in `tts-download-consent.yml`. The 3/3 observation went to the open TTS thread #2478.
- **Unchanged:** no crawler, `NagornayaProjectNav.astro` or `js/site.js` edits, and explicitly no return of the §Z-retracted CSS deletion (that rule styles a genuinely runtime-created button, `js/site.js:266–268`). Nothing redened is greened.
- **Gates re-verified on `428a8cd52`** after rebuilding the toolchain (Node 24.19.0 wheel + npm 10.9.9, `npm ci` 0) and `dist` (114 pages): source 0; `--dist` 0 (86 routes); `--audit-hosts` 0; `--enforce-hosts` 1 with the same 68 (opt-in); `--host-report` 0; artifact byte-identical `md5 05a57f0b…`; `validate:static-publication` 0; `workflows:check` PASS (306 pins); `audit-pro` 0 errors.

## Round 32 — head `428a8cd52` finished 28/29 green

- **Final rollup:** 29 runs, **28 `success`, 1 `failure`** — the only red is `TTS Download Consent` step 7 (known §Z blocker, 3/3, §AJ.5).
- `Shared Files Guard` `success` (second confirmation of the §AJ.3 mechanism on a different head); `Reader Controls Accessibility` `success` with steps 11 (Gill whole-page/atlas) and 12 (permanent browser contracts) green again — fourth positive observation against the single `e4ff0e4b4` negative; `Runtime Interactive Audit` `success`, confirming its `10735cc84` failure (§AJ.4) was a flake and not the start of a regression.
- **Boundary, unchanged:** not a merge-readiness claim for the owner; `--enforce-hosts` stays off without the index owner's sign-off; the TTS red stays open as an external blocker. The narrow, testable statement is: on `428a8cd52`, everything that depends on this lane is green across the full 29-run set, not a sample.

## Round 33 — report reads consistently in order; PR body brought up to date

- **Inline pointers added** at the head of §AJ.2, §AJ.3 and §AJ.4 (same `> ПОПРАВКА` convention as §X): a reader who stops before §AJ.5 can no longer take the withdrawn "lateral finding" framing or the "#2475/#2478 owner" citation at face value. The verdict content of those sections stands; only the framing and the addressee are corrected.
- **PR #2459 body was stale** (base `cc747cd28`, "head re-merged with `e522af445`", 22 files, 304 CI pins, no §AG–§AJ.6). Updated to: base `0fdfd96f7` (#2497), merge commit `a06f6fd7c`, 23 files, 306 pins / 103 exact declarations, `--host-report` + artifact `md5 05a57f0b…`, and the measured CI record (28/29 on `428a8cd52`, guard green, step 11 green ×4, interactive-audit flake, TTS 3/3 filed to #2478).

## Round 34 — guard red is a real collision over generated `404.html`, reproduced locally

- **Guard failed at step 6, not step 4.** `Resolve live PR diff authority` passed; `Guard active lane collisions` failed. Reproduced verbatim in a worktree at `refs/pull/2459/merge` with `EFFECTIVE_BASE_SHA=$(git merge-base origin/main <head>)`, `NODE_EXTRA_CA_CERTS=/etc/ssl/certs/ca-certificates.crt` (Node needs the sandbox CA to reach `api.github.com`): `an earlier active same-repository PR owns overlapping exclusive file(s) — PR #2451 — 404.html`, plus a derived-projection warning for `src/lib/asset-version.js`. Note the worktree requirement: on a single-parent head the script refuses with `Checked-out merge parents do not match effective ownership range`.
- **The overlap is one generated token:** `404.html` line `search.js?v=f9008115` → `8804703d`. It cannot be dropped by hand — reverting it makes `node scripts/cache-bust.js` exit 1 with `Stale files: 1 — 404.html`, i.e. the failure just moves to step 7 of the same job.
- **Onset dated, not guessed:** `404.html` entered #2451's diff in `9160b3f76` at **15:47:50Z**; my green guard on `428a8cd52` ran ~**07:0xZ**, the red one at **16:12Z**. `DERIVED_PROJECTION_PATTERNS` lists `src/lib/asset-version.js` but not `404.html`, so a generated file is treated as exclusive.
- **Proposed, not applied:** add `404.html` to the derived list — that is shared control-plane code affecting every lane, so it needs the guard owner's sign-off (same rule as `--enforce-hosts` staying off). Resolutions: #2451 lands first, or the owner widens the list, or an explicit handoff/successor disposition.
- **Diagnostic channel found:** check-run annotations are readable here (unlike logs/artifacts) but contain only `Process completed with exit code 1` plus a workflow line reference — open channel, empty content.
- **Step 12 `Reader Controls`** failed on this head while step 11 passed and step 12 passed on `428a8cd52` with identical site content ⇒ intermittent, sub-contract unnameable without logs; #2464 (`reader-library-v3-browser-test.cjs` WebKit cross-tab witness) is a candidate, not a conclusion.

## Round 35 — the collision is not a content conflict; filed as #2500; new main merged

- **`git merge-tree --write-tree --messages HEAD 22ee8235d` (PR #2451's head) exits 0**, reporting `Auto-merging 404.html` and `Auto-merging src/lib/asset-version.js`. #2451 changes the `site.js?v=` token line; this lane changes the `search.js?v=` token line. So the guard blocks on file identity alone, which `docs/LANE_LOCK_POLICY.md` §3 acknowledges by making projection files warning-only.
- **Filed #2500** with the reproduction, four resolution options (widen the projection list; a narrow "differs only in `?v=` tokens" rule; sequencing; explicit `superseded by #N`), and the honest counter-argument — `404.html` is hand-authored but token-rewritten (unlike `asset-version.js`), and `cache-bust.js:127` requires it to stay an active utility surface. Guard script untouched.
- **Merged `origin/main` `b7f5ec748` (#2498)** → merge commit `9de54be3d`, 23 files vs main, foreign delta only #2498 (`article-scrollable-regions.js` + two contracts). Rebuilt 114 pages; inventory **byte-identical** (`md5 05a57f0b…`; 622/1930, 68/95/40, 68/68 suggestions). That matters: #2498 edits ARIA attributes on scrollable regions — exactly the class that could turn `container` into `container-named` and shrink the defect count. It did not, and now that is measured — the §AG invariance holds in a third independent case.
- **Gates on the merged head:** source 0; `--dist` 0 (86 routes); `--audit-hosts` 0; `--enforce-hosts` 1 with the same 68 (opt-in); `--host-report` 0; `validate:static-publication` 0; `workflows:check` 0; `audit-pro` 0 errors.
- **Environment note:** the sandbox wiped `/tmp` and `node_modules` again mid-round; rebuilt Node 24.19.0 + npm 10.9.9 and `npm ci` before any measurement, otherwise the build fails with `MODULE_NOT_FOUND` in `astro7-satteri-contract.mjs` under the system Node 22.22.3.

## Round 36 — prediction confirmed by CI; report now opens with its own state block

- **Guard on `ed0be3ab3`: step 4 `success`, step 5 `success`, step 6 `failure`** — exactly the split predicted from the local merge-ref reproduction in round 35. The red is #2451's exclusive claim on `404.html`, not this lane's code, and not a stale merge ref.
- **`git merge-tree` with #2451's head exits 0** (their `site.js?v=` line vs this lane's `search.js?v=` line), so the block is file identity, not content. Filed as #2500 with four options and the counter-argument; guard script untouched.
- **Report now starts with a `Текущее состояние (round 36)` block** so the artifact states, before §A: what is proven (622/1930, 68/95/40, 68/68 suggestions, `md5 05a57f0b…` invariant across three independent merges, fixtures with a real negative control, all gates), what is open and with whom (#2500 guard projection, #2451 precedence, #2478 TTS 3/3, #2445 enforcement and re-anchoring, #2464 reader flake candidate), and what the report does not claim (merge-readiness, TTS fixed, enforcement on, other lanes patchable).

## Round 37 — `kind` verified by an independent classifier, with a real negative control

- **New:** `audit/arena-cohort/2026-12-05/a07-kind-crosscheck.mjs` re-derives each defect's `kind` from the built pages using a different implementation (line regexes + naive tag stack) than the contract's DOM parse. Result: **68/68 agree** (33 `document-root`, 20 `closed-accordion-body`, 11 `inline`, 3 `control`, 1 `container`), zero mismatches.
- **Negative control, because otherwise it proves nothing:** flipping one row's `kind` in a copy (`--artifact=/tmp/mutated.json`) yields `MISMATCHES: 1`, exit 1 and names the row (`#main-content [inline] … tag main`); the untouched artifact exits 0.
- **Boundary:** it checks consistency with markup, not exhaustiveness — naive heuristics (4000-char window, stack ignoring invalid nesting), so corroboration rather than proof; the contract fixtures remain the regression defence. Round 24 verified ids/tags/duplicates and round 26 verified suggestions; this closes the third claim.
- **Fourth invariance case:** merged `main` `0ac9f8b5d` (#2499, header mobile nav) → `da6b4564f`, rebuilt 114 pages, artifact **byte-identical** (`md5 05a57f0b…`), crosscheck 68/68 again. Gates: `--dist` 0, `--audit-hosts` 0, `--enforce-hosts` 1 with the same 68.
- **Unchanged blockers:** `guard` step 6 (#2451 keeps `404.html`; #2500 awaits the owner) and `TTS Download Consent` step 7 (#2478).

## Round 38 — head `025290827` finished 27/29, both reds external, step 12 flake closed

- **29 runs: 27 `success`, 2 `failure`.** Red #1 `Shared Files Guard` step 6 (#2451 owns `404.html`; step 4 passed, so the round-35 prediction holds after #2499 too). Red #2 `TTS Download Consent` step 7 (known §X/§Z blocker, filed to #2478).
- **`Reader Controls Accessibility` fully green** (`48134892256`): steps 11 (Gill/atlas), 12 (permanent browser contracts) and 13 (evidence upload) all `success`. That closes the round-34 question: the step-12 failure on `2e0f1693a` was intermittent, not a regression — same site content, different outcome. #2464 remains a candidate for the underlying flake, not something a green run disproves.
- **What the report may now say, narrowly:** everything that depends on this diff is green across the full 29-run set, and both reds have an external owner plus a reproduction. It still does not claim merge-readiness, that `--enforce-hosts` should be enabled (#2445), or that the TTS red is fixed (#2478).
- **Not claimed:** that the #2451 collision can be worked around in this branch — verified impossible (`404.html` cannot be dropped without breaking `cache-bust`, and `git merge-tree` is clean, so it is an ordering/rule question, not a conflict).
- **Environment:** another rollback to `132dcbbea` with 216 dirty files and a deleted remote ref; recovered with `git fetch origin <branch>` + `git checkout -B <branch> origin/<branch> -f`, head `025290827`, clean.

## Round 39 — guard steps 7–40 never ran in CI; executed locally; fifth invariance case

- **Blind spot closed:** because `guard` dies at step 6, its remaining steps are skipped in CI, so nothing in the branch was checked by them — including the new audit script. Ran locally on `025290827`: cache-bust (0), font-assets (0), `workflows:check` (0), ci-failure-lifecycle (0), `control-plane:audit` (0), legacy inventory/path/audit-pro-corpus/strangler self-test (0/0/0/0), gill (0), baptisty (0), readable (0), bible-legacy (0), owner-ui (0), and `guard-shared-files.js` (0 — `24 changed files, 2 protected`).
- **Not run, and said so:** every browser-dependent guard step (visual parity pixel-diff, runtime integrity, overlay/map/reader/highlights/nagornaya suites) is impossible here (no Playwright browsers) and skipped in CI because of step 6. Named blind spot, not a silent one.
- **Procedure fix:** `guard-shared-files.js` first failed with `Use --base and --head together` because `git merge-base origin/main HEAD` returns empty in a shallow clone — the documented `--deepen` trap again; after `git fetch --deepen=400` it passes.
- **Fifth invariance case:** merged `origin/main` `ceaac1e04` (#2495 genealogy contracts) → `c8dba505d`, rebuilt 114 pages, artifact **byte-identical** (`md5 05a57f0b…`), crosscheck 68/68. Genealogy was a plausible anchor-drift source for `/rodoslovie/`; measured as not one.
- **Environment:** toolchain wiped four times this session; setup reduced to one script (wheel Node 24.19.0 + npm 10.9.9 + `npm ci`), because without it the build fails `MODULE_NOT_FOUND` under the system Node 22.22.3 and any number taken afterwards would be fiction.

## Round 40 — guard is green end to end, 29/29 on the exact head, one honest flake

- **Landscape:** `#2451` merged as `bf6e40b3f`; the owner composed my independent search revision onto actual main (`aefe42c04`: `404.html` carries `search.js?v=8804703d` + `site.js?v=a5a89e28`; `asset-version.js` carries `8804703d / a5a89e28 / c5ca73c9`), then merged Atlas-main `40235e5df` (`#2501`) into `ab9c5281b`.
- **I adopted the owner's commit instead of a duplicate:** my own merge of `40235e5df` produced the identical tree `3b5d7386`, so I reset to `ab9c5281b` and dropped my merge commit — "no competing ref" applied to myself. The push was rejected first because the owner had already pushed; re-fetched rather than forced.
- **`fail-closed` episode recorded, not hidden:** the first step-4 emulation on `aefe42c04` failed with `Checked PR merge ref base parent bf6e40b3f does not match live target 40235e5df` — correct guard behaviour, not a defect. The fix was syncing with the live main, never supplying "correct-looking" SHAs.
- **Predictions stated before running, then confirmed:** (1) `cache-bust` read-only reports no drift → confirmed, `✅ Asset revisions are synchronized`; (2) 114 pages and byte-identical inventory → six independent invariance case; (3) guard step 6 turns green because #2451 took `404.html` into main and no open PR overlaps this lane's 24 paths → confirmed; (4) `TTS Download Consent` turns green upstream → confirmed.
- **CI on `ab9c5281b`: 29 runs, 29 `success`, 0 `failure`.** `Shared Files Guard` ran **all 40 steps** for the first time in this lane (step 6 success; step 37 `24 changed file(s), 2 protected`). `TTS Download Consent` green on attempt 1 with assertions untouched. All seven search contracts and `Head Asset Authority` green.
- **The only non-first-attempt workflow, reported plainly:** `Reader Controls Accessibility` attempt 1 failed **steps 8 and 12**; `gh run rerun --failed` on the same SHA returned success on both ⇒ intermittent. Unnameable sub-contract (logs `EOF`, annotations only `exit code 1`); #2464 stays a candidate. Mitigating-but-not-proving observation: step 8's fixture loads only `favorite-store.js` and `highlights.js`, and this diff's only runtime assets are `js/search.js` and `asset-version.js`.
- **Sixth invariance case** (strongest so far): `#2451` rewrote Reader and TTS — plausible anchor-drift surfaces — plus `#2501`; artifact still `md5 05a57f0b…`, 622/1930/68/95/40, 68/68 suggestions, 68/68 crosscheck.
- **Environment:** fifth toolchain wipe (`/tmp/node24` gone, `node_modules` empty); rebuilt wheel Node 24.19.0 + npm 10.9.9 + `npm ci` before any gate. Also re-ran the full non-browser guard battery locally as a cross-check of the CI result.
