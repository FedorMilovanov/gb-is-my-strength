# Preservation manifest — 29.11.2026

Финальная инвентаризация после интеграционной сессии по #2401.
**Ни одна донорская ветка не удалена.** Этот файл — проверяемая запись о том, где
лежит уникальная работа каждого закрытого PR, чтобы ветки можно было удалять
осознанно и позже, а не в этой сессии.

Метод: `git ls-tree -r` blob-SHA против `origin/main` и HEAD + построчное
разностное множество строк. Ancestry неприменим — граф истории разорван
(`main` root `18500079d`, рабочие ветки `1e90ebc44`, общего предка нет).

## Сохранено в main (#2401)

| PR | ветка | HEAD на момент извлечения | что вошло |
|---|---|---|---|
| #2399 | `fix/lot-print-reference-labels-20261128` | `6a86cc325` | `lot-journey-reference-labels` + print 16px → `9001b1a2e` |
| #2355 | `fix/max-summary-heading-legibility-20261121` | `069fdfdfb` | summary-card 9→12px, line-height 1.35, ledger sync → `1bded0722` |
| #2400 | `fix/unicode-mixed-script-guard-20261128` | `ea534812a`* | `mixed-script-tokens.js` + починка `хюперентюнхáней` → `d9b5d32cc` |
| #2394 | `lane/gb-karty-editorial-20261125` | `3c37aa889` | karty editorial composition |
| #2387 | `lane/gb-nagornaya-portal-premium-20261124` | `6726de20e` | nagornaya portal |
| #2386 | `lane/gb-apostasy-hub-premium-20261124` | `61fd0c396` | otstupniki landing |
| #2392 | `lane/gb-konfessii-editorial-20261124` | — | konfessii hierarchy |
| #2373 | `fix/teen-part2-reader-copy-20261123` | `0be11826a` | +58 строк, раздел о телесных границах |
| #2363 | `lane/teen-p1-precision-polish-20261122` | `17036ef45` | уточнения «двойной жизни» |

* ветка #2400 переписана при переносе; проверенный blob-набор зафиксирован в истории #2401.

> **Поправка (#7256685179, строки 20–21):** `#2391` и `#2393` **не** влиты в `main`
> и перенесены в раздел «сохранено в донорских ветках». В `9cb684a42` пять файлов этих
> PR откачены к `origin/main`, потому что `scripts/biografii-visual-parity-audit.js` и
> `scripts/hard-texts-visual-parity-audit.js` проверяют прежние селекторы
> (`.bio-stub`, `.bio-cover`, `.gbs2-tl-track`). Дифф `#2393` относительно `origin/main`
> равен **0 строк**; архивный каталог персон `#2391` (`bio-persons`, `bio-archive-intro`,
> `BiografiiEraStubSection`) отсутствует. Обе ветки **нельзя** удалять как «влитые».

## Намеренно оставлено под HOLD — ветки сохранены целиком

| PR | ветка | HEAD | материалы | условие снятия HOLD |
|---|---|---|---|---|
| #2300 | `lane/rabstvo-svobody-illustrated-draft-20261111` | `2f1e95e5d` | статья `rabstvo-svobody.mdx`, `RabstvoPageChrome.astro`, `rabstvo-svobody.css`, 35 изображений (10 размещено, 24 отклонено с причинами, SHA-256 оригиналов в `docs/media/rabstvo-svobody-illustrations.json`), `astro-sitemap-policy.cjs` | `draft: true`/`noindex: true`; «DO NOT merge or publish without editorial approval» |
| #2377 | `editorial/teen-personal-letter-20261123` | `401b864a9` | статья `poka-vse-dumayut-…mdx` (157), `TeenPersonalLetterCard.astro` (134), `teenPersonalLetterCard.ts` (121), 7 изображений, handoff (469) | **отсутствует** W51 ZIP с четырьмя WebP; open: human reading, exact-head CI, route/card/index/search/sitemap gate |
| #2381 | `lane/g3-graphics-max-prototypes-20261124` | `88c2d97b9` | 3 компонента `journal/g3-graphics/` + 68 файлов `research/g3-graphics-max/` (G0/G1 прототипы, модели, тесты контрактов) | README: «PROTOTYPE / HOLD… Do not merge»; `G3AVExhibit` не импортируется нигде |

## Сохранено в донорских ветках — в `main` не влито

Эти ветки **нельзя** удалять как «влитые»: уникальный материал существует только в них.

| PR | ветка | HEAD | что уникального | почему не в `main` | условие переноса |
|---|---|---|---|---|---|
| #2393 | `lane/gb-heart-book-directory-20261125` | `83f90d909` | аккордеон-оглавление книги (`heart-directory`) в `HardTextsMain.astro` / `HardTextsSeriesMapSection.astro` | дифф относительно `origin/main` в `src/components/hard-texts` равен **0 строк** — файлы откачены в `9cb684a42` | синхронизировать `scripts/hard-texts-visual-parity-audit.js` (сейчас ждёт `.gbs2-tl-track`), затем перенести |
| #2391 | `lane/gb-biografii-archive-20261124` | `538a9fa13` | архивный каталог персон: `bio-persons`, `bio-archive-intro`, `BiografiiEraStubSection.astro`, `BiografiiMain.astro`, `src/pages/biografii/index.astro` | архивный блок откачен к `origin/main` в `9cb684a42`; в `#2401` остались только `BiografiiPageChrome` / `BiografiiPageFooter` (и правки в `Awakening`/`Recent`, сами откачены) | синхронизировать `scripts/biografii-visual-parity-audit.js` (ждёт `.bio-stub`, `.bio-cover`), затем перенести |

## Закрыто как заменённое лучшим — уникальные материалы остаются в ветках

| PR | ветка | HEAD | почему не в main | где лучшая версия |
|---|---|---|---|---|
| #2346 | `fix/reader-library-no-count-dot-20261119` | `46eaf4238` | 0 потерянных строк; 23 файла новее у нас | main |
| #2339 | `arena/653ec58b-gb-is-my-strength` | — | `g3Series` рендерится только при ≥2 частях, crisis-части нет | main |
| #2340 | `arena/a9995426-gb-is-my-strength` | — | 7 отчётов G3 до публикации маршрута | main (`G3HistoryFeature` 271 vs 122) |
| #2341 | `arena/86b34c57-gb-is-my-strength` | — | `je-rail-*` мёртв: 0 использований | main (`je-editorial-rail`) |
| #2343 | `arena/558cea0f-gb-is-my-strength` | — | TOC заменён `JournalContents` (136) | main |
| #2345 | `arena/2e603352-gb-is-my-strength` | — | 0 отсутствующих строк | main |
| #2347 | `arena/29aa651f-gb-is-my-strength` | — | лаборатория из 7 скриптов, не продукт | ветка (сохранена) |
| #2348 | `arena/6db558d0-gb-is-my-strength` | — | +73 строки = проводка снятого `GillLearningSheet` | main |
| #2350 | `arena/9d0ae1ff-gb-is-my-strength` | — | 1407-строчный аудит, 0 production-файлов | `audit/evidence/r17-*` |
| #2351 | `arena/0a32ec47-gb-is-my-strength` | — | отчёт W57 раунд 3 + analytics-снимок | `audit/evidence/r17-*` |
| #2371 | `lane/diotrophes-faithful-reader-20261123` | — | +1/+1/+1, наш `DiotrophesPublishedPage` полнее | main |
| #2374 | `lane/system-audit-pro-url-path-2026-11-23` | — | `audit-pro.js` 4792 vs 4747 | main |
| #2384 | `lane/news-visual-engineering-20261124` | — | `reader-projection.js` +8 старее | main |
| #2388 | `lane/e36-lawson-editorial-20261124` | — | lawson 1031 vs 1026 | main |
| #2364–#2369 | teen-серия | — | наш текст длиннее (731 vs 330 и т. п.) | main |
| #2372 | `lane/pastor-series-part2-evidence-bridge-20261123` | — | 0 отсутствующих строк | main |
| #2368 | `lane/teen-series-sequence-i-vii-20261123` | — | 5 контрактов под снятую архитектуру | ветка (сохранена) |
| #2382 | `lane/reader-max-team-prompts` | — | промпты | ветка (сохранена) |
| #2390 | `lane/system-local-execution-resources-2026-11-24` | — | документация | ветка (сохранена) |
| #2311 | `docs/arena-browser-sandbox-20261115` | — | устаревшее описание окружения | ветка (сохранена) |

## Вне scope — закрыты без переноса

#2323, #2324, #2375, #2376 — dependabot. `npm audit --omit=dev` → **0 vulnerabilities**.
Переоткрываются одной кнопкой, если владелец решит обновлять зависимости.

## Что НЕ проверено и не может быть проверено отсюда

- 51 Git worktree, 60 локальных веток, 2 stash на Windows — отдельный слой,
  инвентаризацию ведёт независимый аудитор с Desktop. В этой сессии не
  затрагивался; разрушительные операции не выполнялись.
