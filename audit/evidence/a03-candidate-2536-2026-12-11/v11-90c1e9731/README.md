# A03 witness — pass 11 on candidate `90c1e9731` (PR #2536, DRAFT)

Дата прохода: 2026-12-17 (UTC). Роль: A03 RISMER — независимый свидетель геометрии/интеракций.
Ничего в кандидате не менялось; все цифры получены сборкой собственного worktree и собственным harness.

## 1. Головы (readback)

| ref | sha |
|---|---|
| candidate `arena/42638379-gb-is-my-strength` (PR #2536 head) | `90c1e973141b3f0af9ebe491de1d0e012ef67e52` |
| предыдущий кандидат (проход 10) | `8d09404dd` |
| `main` | `e86fac109c7d6888d60c0e4c47925e387daf42ca` |
| ветка A03 `arena/9f03e404-gb-is-my-strength` | `ccbfe1eb28c1477c5fc1a16b5f62dedfc16ecdb4` |

PR #2536: `state=OPEN`, `isDraft=true`, `mergeable=MERGEABLE`, checks на head: **22 SUCCESS / 3 SKIPPED / 2 FAILURE**.

## 2. CI на фактическом head — кандидат КРАСНЫЙ

`gh pr checks 2536` на `90c1e9731`:

| job | результат | длительность |
|---|---|---|
| Build and audit production-like candidate | **fail** | 24m14s |
| Candidate Merge Gate | fail (3s, следствие) | 3s |
| остальные 22 | success | — |

Внутри job 154315479154 (пошаговые статусы — `ci-job-steps.txt`):

* шаг 31 `Genealogy full browser release gate` — **success** (chromium+webkit, 8 вьюпортов);
* шаг 33 `Genealogy reduced-motion release gate` — **failure** (`GENEALOGY_BROWSERS=chromium,webkit`, `GENEALOGY_VIEWPORTS=390x844,1440x1000`, `GENEALOGY_REDUCED_MOTION=1`);
* шаги 34–41 — skipped, как следствие.

**Локальный реплей ровно этого env** (собственный build `strangler:build:production-like` из `90c1e9731`, `BUILD_EXIT=0`; тот же `scripts/genealogy-browser-contract.mjs`; chromium):

```
[genealogy] chromium spatial-atlas vertical slice (1440x1000, 390x844 light/dark, 844x390): PASS
Genealogy browser contract: PASS
GATE_EXIT=0        (reduced-motion-replay.log)
```

Вывод: падение шага 33 воспроизводится **не** на chromium — полный матрикс шага 31 зелёный на webkit, значит ломается связка **webkit + prefers-reduced-motion**, а не базовая геометрия. Точную строку ассерта подтвердить не удалось: лог job и артефакты run 50056222785 недоступны из этой песочницы (`gh run view --log-failed` и `gh api .../artifacts/.../zip` → EOF, blob-хост вне allowlist). Это единственный пункт прохода, где я останавливаюсь на границе наблюдаемого.

Кандидаты причины (гипотезы, не утверждения): новые ассерты этого же коммита на восстановление фокуса opener'а (`Escape` → `[data-g09-anchor="abram"]`, `Back` → `[data-g09-fan-person]`) — в webkit фокус после удаления узла ведёт себя иначе; либо `getAnimations({subtree:true}).running > 0` под reduce на webkit.

## 3. Дельта `8d09404dd` → `90c1e9731` (только то, что я измерил)

| метрика | `8d09404dd` | `90c1e9731` | вердикт |
|---|---|---|---|
| листья веера 1440×1000 | 91×36.6, 3/28 <36 | **90.4×40.3**, 0/28 <36 | закрыто |
| листья веера 768×1024 | 79.7×32.1, **25/28 <36** | **82.2×36.7**, 0/28 <36 | закрыто |
| чипы `+N` (веер) | 91×36.6 | 90.4×40.3 / 82.2×36.7 (9 шт.) | ≥36 |
| REF09 portrait 390×844 | 32 карточки, 9/32 <36, имена 10–14.5 px | **21 карточка (9+12)**, 157.1×73.1, 0/21 <36, **имена 14.5 px (единственный кегль)**, 0 карточек <12 px | закрыто (W457) |
| REF09 в первом экране | 30/32 | 13/21 | меньше, но карточки вдвое крупнее |
| stage / вьюпорт | 68% площади | **99.9%** | закрыто |
| relation-hit в REF09 mobile | не мерилось | 31 маркер, **0 пересечений** | ок |
| landscape 844×390 | общая композиция, 5/21 в кадре | **свой `stageMode='landscape'`**: L0 200.9×58.3, 3/10 в кадре, `[data-g09-landscape-nav]` виден, 6 кнопок топбара, 0 обрезанных | композиция различается |
| **REF09 в landscape** | не мерилось | 21 карточка, **minH 13.4 px**, 21/21 <36 | **новый дефект** |
| `#gbFloatingControls` vs `.mcp-*` | 44×90 @(328,22), перекрытие 1196 px² | 44×90 @(328.5,22), **1364 px²** с `.mcp-top`, **1012 px²** с `.mcp-search` | дефект открыт |
| печать | 4 стр., 2 кнопки `#gbFloatingControls` | 4 стр., 417 130 B, 13 `/FontFile`, 41 `/Subtype /Image`, **2 кнопки `#gbFloatingControls`** | дефект открыт |

Кадры: `portrait-ref09.png` (390×844, карточки читаемы, 14.5 px), `landscape-ref09.png` (844×390, семья вжата в 389 px — подписи «сыновей» фактически нечитаемы), `landscape.png`.

## 4. Legal-final (P1) — без регрессий

| вьюпорт | клик по `[data-g09-legal-spine="solomon-jesus"]` | инспектор | текст | Escape | фокус после Escape |
|---|---|---|---|---|---|
| 1440×1000 | по центру (654,800), 93.7×59.9 | открылся | «Юридическая родительская связь» | закрыл | `data-g09-legal-spine="solomon-jesus"` |
| 768×1024 | (341,858), 85.2×54.4 | открылся | «Юридическая родительская связь» | закрыл | `data-g09-legal-spine="solomon-jesus"` |

Ошибок страницы (`pageerror`) ни в одном вьюпорте — 0.

## 5. Гейт ослабили ровно там, где дефект

В этом же коммите `scripts/genealogy-browser-contract.mjs` получил:

```js
const isMcpControl = c => c.cls.includes('mcp-');
for (...) for (...) {
  // Shared chrome (.mcp-top vs #gbFloatingControls) owns its own clearance outside G09
  if (isMcpControl(audit.globalControls[i]) !== isMcpControl(audit.globalControls[j])) continue;
  assert.equal(overlap(...), false, '...global chrome collision...');
}
```

Это ровно пара «общий хром ↔ `#gbFloatingControls`», в которой я измеряю 1012–1364 px² перекрытия: единственный автоматический ассерт, способный поймать F-C2/дубль поиска, теперь для этой пары выключен. Комментарий «owns its own clearance outside G09» — не подтверждён ничем: замер даёт перекрытие, а не clearance. Это вводящий в заблуждение предикат, а не исправление (мой фиксированный дефект №1 остаётся, но перестаёт быть наблюдаемым гейтом).

## 6. Печать

`print-v11.pdf`: 4 страницы, 417 130 B, 13 `/FontFile`, 26 `/BaseFont`, 41 `/Subtype /Image`.
Под `@media print`: `#gbFloatingControls` → `display:flex` (38×78, видима), `#themeToggle` → `display:none`.
Видимых кнопок в print-медиа: 49 внутри `[data-g09-spatial]` + **2 в `#gbFloatingControls`**.
Причина не изменилась: `css/site.css` печатные блоки (32 шт., проверены brace-парсером) содержат `.theme-toggle`, `.mobile-chrome`, `.mobile-top-bar`, но **не** `.gb-floating-controls`; в `css/floating-cluster.css` (4 печатных блока) упоминаний контролов нет.
Размер клиппинга в этом проходе не перемерял (проверка overflow требует A4-перекладки, а не сравнения с 794 CSS px — прежний быстрый предикат давал ложные «выходы» из-за 1440-вьюпорта).

## 7. Что это значит для приёмки

* Закрыто фактически: листья веера на десктопе **и** планшете, читаемость имён REF09 mobile (14.5 px), охват мобильной сцены, различие портрет/ландшафт на L0, отсутствие пересечений relation-hit, legal-final.
* Открыто: (1) REF09 в коротком ландшафте — 13.4 px высоты карточек; (2) `#gbFloatingControls` дублирует поиск и лежит на `.mcp-search`/`.mcp-top`, при этом гейт это перекрытие больше не проверяет; (3) `#gbFloatingControls` печатается в PDF; (4) head красный на шаге reduced-motion (webkit+reduce не воспроизводится локально).
* PASS не заявляю: на `90c1e9731` есть проваленный обязательный шаг.

## Файлы

`heads.txt`, `ci-job-steps.txt`, `measures-geometry.json`, `measures-landscape.json`, `reduced-motion-replay.log`, `print-scan.txt`, `print-v11.pdf`, `portrait-ref09.png`, `landscape-ref09.png`, `landscape.png`, harnesses: `harness-pass2.mjs`, `harness-pass3-landscape.mjs`, `harness-probe-mobile.mjs`, `harness-print-scan.mjs`.
