# W37 / #2576 — focus-epoch donor: independent Chromium witness (round 80, 2026-12-23)

Что лежит в каталоге и что здесь доказано, а что нет.

## Файлы

| файл | что это |
|---|---|
| `w37-focus-epoch-harness.mjs` | harness: поднимает локальный HTTP-фикстур и грузит **настоящий** `js/site-utils.js` указанного дерева, гоняет 8 сценариев через публичный `window.OverlayRuntime` в реальном Chromium |
| `w37-original.json` | прогон на исходном runtime `b0c7067e…` (MAIN `173c0762d`) — **6/8** |
| `w37-patched.json` | прогон на W35-доноре `e62fcbf4…` — **8/8** |
| `w37-donor.b64.json` | донорский unified diff в base64-носителе (`a07-patch-carrier/1`): 1217 B, sha256 `8f7b1229…`; декодируется `../auditrepo-package-2026-12-17/apply-patches.mjs --carrier <этот файл>` |

Сырой `.patch` в дерево не положен: в диффе есть строка, payload которой — один пробел (`+ `), а `git diff --check` такие байты в Product не пропускает (тот же класс проблемы, что §CJ в A07).

## Идентичности

| объект | sha256 |
|---|---|
| `js/site-utils.js` @ MAIN `173c0762d` (исходный) | `b0c7067e09ce6763508c863e004023f3bba0c249d3e142879d73f9d1152d4419` |
| он же после донора W35/W22 (кандидат) | `e62fcbf4210f8d3ebfcf05d23eb37eddf21ee63d70dc873685dcd47fd04c86d2` |
| донорский патч | `8f7b1229f9ac4e8ecdc8af2750c0d5ea277a6dac3c4b1beb409a91defee6148d` |

Оба хеша совпадают с теми, что заявлены в истории #2576 (W20 «original», W21/W22/W35 «candidate»). Восстановлено из комментария W35, а не переписано заново.

## Совместимость по контексту

`git apply --check` донора проходит на точных `js/site-utils.js` из:

- MAIN `173c0762d` (текущий);
- #2583 `8c68656e4`;
- #2525 `7fd57bba8`.

Это только текстовый контекст. Поведенческая проверка на реальном маршруте (настройки Reader → TOC) не проводилась.

## Окружение прогона

| компонент | версия |
|---|---|
| ОС | Debian GNU/Linux 12 (bookworm), x86_64, 2 vCPU / 3 GB |
| Node | v22.22.3 |
| Playwright | 1.62.1 (версия из `package.json` дерева `8c68656e4`) |
| Chromium | 153.0.8010.0 (`@sparticuz/chromium@153.0.0`, запуск через `executablePath`) |
| WebKit | **недоступен** — `cdn.playwright.dev`, `playwright.download.prss.microsoft.com`, `deb.debian.org` не отвечают (curl exit 35), npm-пакеты `@playwright/browser-webkit` тянут бинарь с того же CDN |

Команда:

```bash
LD_LIBRARY_PATH=<libs из @sparticuz/chromium>/lib \
  node w37-focus-epoch-harness.mjs --runtime /path/to/js/site-utils.js --label <имя> --out result.json
```

## Что показали сценарии

`simulatedLateFixup` — это принудительный `document.activeElement.blur()` через ~20 мс после закрытия: так воспроизводится момент, когда WebKit после перевода закрытого слоя в `inert` асинхронно сбрасывает фокус на `<body>` **после** того, как пользователь уже нажал новый контрол.

| # | сценарий | исходный | донор |
|---|---|---|---|
| A | нет ввода: ограниченное восстановление возвращает opener | PASS | PASS |
| B0 | контроль: без позднего fixup фокус остаётся на нажатом контроле | PASS | PASS |
| B | доверенный pointer на новом контроле не отменяется устаревшим восстановлением | **FAIL** (opener украл фокус) | PASS |
| C | синтетический (`isTrusted=false`) pointer восстановление не отменяет | PASS | PASS |
| D | keydown только модификатора (Shift) восстановление не отменяет | PASS | PASS |
| E | доверенный keydown отменяет устаревшее восстановление | **FAIL** (opener украл фокус) | PASS |
| F | `requestClose('probe','escape')` закрывает и возвращает фокус opener | PASS | PASS |
| G | вложенный overlay: закрытие внутреннего возвращает его opener, внешний остаётся открыт | PASS | PASS |

B0 — отрицательный контроль самого harness: без инъекции позднего fixup исходный код ведёт себя правильно, значит FAIL в B/E создаёт именно поздний сброс фокуса, а не артефакт фикстура.

## Проверка на реальном маршруте (и отзыв первой попытки)

Первый заход сравнил несравнимое: в сборку головы `8c68656e4` подставлялся донор, собранный из `js/site-utils.js` **MAIN** `173c0762d` (`b0c7067e…`, 36 975 B), тогда как голова грузит свой файл `d9ba191a…` (40 313 B). Наблюдавшаяся «потеря фокуса при `Tab`» принадлежала этой разнице, а не донору.

Корректная проверка — донор, применённый к головному файлу (`2ed5a7d7e8b90237…`, 40 920 B):

| проверка | результат |
| --- | --- |
| пробник `/articles/kod-da-vinchi/`: `Tab` / `Shift+Tab` / `Escape` | идентично исходному (`#hmSheetClose` / `#hmSheetShareBtn` / `BUTTON`) |
| `scripts/reader-controls-residual-browser-contract.mjs` | PASS 1568/1568, 359 с |
| harness на головном файле | 8/8 (`w37-head-donor.json`) |

Подробности отзыва — §CN в `A07-SIFT.md`; машиночитаемо — `w37-real-route-results.json` (`validRuns` / `invalidRuns`).

## Чего здесь нет (важно)

- **Это не WebKit-доказательство.** WebKit в песочнице недоступен; поздний fixup симулирован в Chromium. Утверждение «в WebKit донор чинит баг» из этого каталога не следует — следует «в Chromium семантика эпохи ввода устраняет кражу фокуса при позднем сбросе, не ломая восстановление».
- **Это не приёмка.** Донор помечен MAX MUSIC как DIAGNOSTIC ONLY; формулировки для финального источника, регрессионный тест в `scripts/overlay-runtime-browser-test.js` и реальный прогон «настройки Reader → TOC» остаются за SYSTEM-владельцем (MAX GB).
- Product не менялся: ни один файл вне `audit/` в этом каталоге не участвует.

## Попытка опереться на собственный suite репозитория (и почему она не сработала)

`scripts/overlay-runtime-browser-test.js` (W242-сценарии, `PW_BROWSER=chromium`, читает `js/site-utils.js` из cwd) был запущен на **обеих** версиях runtime в одинаковом окружении. Результат одинаковый и отрицательный:

```
AssertionError [ERR_ASSERTION]  overlay-runtime-browser-test.js:66
  actual   { fixed: 'fixed', recovered: 450, repeated: 450,  unlocked: 0 }
  expected { fixed: 'fixed', recovered: 450, repeated: 810,  unlocked: 630 }
```

То есть проверка scroll-lock не сходится **на исходном runtime тоже**, значит это не регрессия донора, а несовпадение окружения (Chromium 153 против сборки playwright 1.62.1 в CI; фикстура опирается на поведение скролла/`position: fixed`). Вывод для метода: этот suite нельзя использовать как суррогатный оракул в песочнице, и подменять им hosted-прогон нельзя. Расширение именно этого файла (как рекомендует W35) остаётся работой SYSTEM-владельца в его окружении — мой harness даёт независимое свидетельство семантики, а не замену.
