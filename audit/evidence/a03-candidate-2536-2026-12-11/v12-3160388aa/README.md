# A03 witness — pass 12 on candidate `3160388aa` (PR #2536, DRAFT)

Проход 2026-12-17 (UTC), после синхронизации с `main@e86fac109`. Роль: A03 RISMER — независимый свидетель.
Кандидат не менялся. Обе головы собраны локально одним и тем же пайплайном (`npm ci` + `strangler:build:production-like`, `BUILD_EXIT=0`), замеры — собственным harness на Chromium 158.

## 1. Головы

| ref | sha |
|---|---|
| candidate (PR #2536 head) | `3160388aa2968dfa5eb05b6f6d980019f69a17c6` |
| предыдущая голова (проход 11) | `90c1e973141b3f0af9ebe491de1d0e012ef67e52` |
| `main` | `e86fac109c7d6888d60c0e4c47925e387daf42ca` |
| ветка A03 | `451ecaad0295dcd93aeeb8a167d3aaf8826eb3d1` |

PR: `OPEN`, `isDraft=true`, `mergeable=MERGEABLE`, checks: **23 SUCCESS / 3 SKIPPED / 0 FAILURE** (`pr-checks.txt`).
В build-job 154561689859 шаги 31 `Genealogy full browser release gate` и 33 `Genealogy reduced-motion release gate` теперь **success** (`ci-genealogy-steps.txt`) — красный шаг 33 на `90c1e9731` закрыт.

## 2. Что подтвердилось из заявленного фикса

| утверждение TACTILE | независимая проверка |
|---|---|
| причина падения — hit-test центра legal-spine вне вьюпорта, а не `running animations` | подтверждаю по сути: BASALISK снял annotation `ownesHit:false`; на новой голове мой `elementFromPoint` по центру спайна даёт `tag=text, owner=solomon-jesus` на 1440/1024/768 |
| `reducedMotion` проброшен в контексты, `scroll-behavior:auto !important` | подтверждаю: `matchMedia('(prefers-reduced-motion: reduce)').matches = true`, `scroll-behavior = auto`, `getAnimations().running = 0` на `[data-genealogy-app]` |
| локальные оверрайды `#gbFloatingControls` / `.mcp-top` убраны | оверрайды убраны, но фактическое перекрытие осталось (§4) |

Моя гипотеза прохода 11 («webkit + focus-restore») **не подтвердилась** — фиксирую как ошибку собственного вывода: причина была в прокрутке/hit-test, а не в webkit.

## 3. Регрессия 1024×768: читаемость упала в 2.2 раза

Порог рельсов поднят `960 → 1200` (`SpatialAtlasView.tsx:237,240,273`). Замер одной и той же сцены L0 на одной и той же машине:

| | `90c1e9731` | `3160388aa` |
|---|---|---|
| stage | 1024×767 | 1024×767 |
| масштаб сцены (`matrix`) | **1.06** | **0.4151** |
| карточка якоря | **303.2×61.5** | **88×27.4** |
| имя в карточке (рендер, `Range.getBoundingClientRect`) | **36×18 px** | **16×8 px** |
| листья веера | нет (портретная компактная сцена) | 19+9, **61.4×27.4, 28/28 <36** |
| в кадре якорей | 10/10 | 10/10 |

Кадры: `desktop-1024-90c1e9731.png` (три панели, крупные читаемые карточки, миникарта 106%) против `desktop-1024-3160388aa.png` (вся L0 вжата в один экран, имена 8 px).
То есть изменение, заявленное как «не схлопывать stage на 1024», дало обратный эффект по читаемости: имена 18 px → 8 px на самом массовом размере ноутбука. Причина — L0-fit (`fitBoundsToViewport` в режиме `'desktop'`) масштабирует всю сцену, а не переключает композицию.

Остальные вьюпорты без регрессий: 1440×1000 — листья 90.4×40.3, 0/28 <36, legal ок; 768×1024 — 82.2×36.7, 0/28 <36, legal ок; 390×844 — REF09 21 карточка 157.1×73.1, имя 14.5 px, 0/21 <36, stage 99.9 %.

## 4. Открытые дефекты (с числами)

1. **1024×768 — микротекст** (см. §3): имена 8 px, листья 27.4 px. Прямое нарушение §4.1 `docs/GENEALOGY-DEVELOPMENT.md`: «микроразмеры текста не являются целевым дизайном».
2. **REF09 в landscape 844×390 — уменьшенная копия.** Сцена масштабируется `matrix(0.28)`: карточка **52.1×23.5**, имя рендерится **14×5 px** (в портрете `matrix(0.9133)`, карточка 157.1×73.1, имя 48×17). Stage 844×280 при `winH=390`, из 390 px доступно ~233 после общей шапки и топбара. Для сравнения — L0 в том же landscape идёт в масштабе **1.08** (карточка 200.9×58.3), то есть разница между L0-композицией и L1 в том же вьюпорте — 3.9×. Это и есть «уменьшенная копия» из §4.1.
3. **`#gbFloatingControls` перекрывает общий хром (F-C2, не закрыт):** 44×90 @ (328.5, 22) против `.mcp-top` — **1364 px²**, против `.mcp-search` — **1012 px²** (тема-переключатель лежит на правом краю поисковой строки). Цифры идентичны проходу 11: удаление локальных оверрайдов ничего не изменило.
4. **Гейт по-прежнему не видит это перекрытие:** `scripts/genealogy-browser-contract.mjs:1890` — `if (isMcpControl(a) !== isMcpControl(b)) continue;` на месте.
5. **Печать:** `print-v12.pdf` — 4 страницы, 417 130 B, 13 `/FontFile`, 41 `/Subtype /Image`, и в print-медиа печатаются **2 кнопки `#gbFloatingControls`** (`display:flex`), `#themeToggle` скрыт. Механизм тот же: `.gb-floating-controls` отсутствует в печатных блоках `css/site.css`.

## 5. Итог

* Технически кандидат зелёный на exact head; заявленный фикс reduced-motion подтверждён независимо.
* Продуктово остались два читаемых блокера и один организационный: микротекст на 1024×768 (введён этим же изменением), 0.28-масштаб L1 в landscape, перекрытие общего хрома с отключённой проверкой, печатный мусор.
* PASS не заявляю: технический зелёный не является визуальной приёмкой (CORE, §4.1 G09), а два замеренных дефекта — читаемость.

## Файлы

`heads.txt`, `pr-checks.txt`, `ci-genealogy-steps.txt`, `measures-pass12.json`, `l0-scale-3160388aa.txt`, `l0-scale-90c1e9731.txt`, `ref09-scale.txt`, `landscape-deep.json`, `print-scan.txt`, `print-v12.pdf`; кадры: `desktop-1440.png`, `desktop-1024-3160388aa.png`, `desktop-1024-90c1e9731.png`, `portrait-ref09.png`, `landscape-ref09.png`; harness: `harness-pass12.mjs`, `harness-l0-scale.mjs`, `harness-ref09-scale.mjs`, `harness-landscape-deep.mjs`.
