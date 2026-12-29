# A08 — KANON — Research/editorial verification: FAQ parity, TMS attribution, reading-time and source consistency

> **Campaign continuation (2026-12-05):** SUPER MAX «MASSIVE MAPS & GENEALOGY» — подтверждённые исправления свободных карт, Unicode/editorial контракт `scripts/lib/map-copy-integrity.js`, опровергнутые гипотезы и проверенные handoff-патчи владельцам #2445 / #2454: см. **[A08-KANON-MAPS-GENEALOGY.md](./A08-KANON-MAPS-GENEALOGY.md)**. **Фаза 2 («ПРОДОЛЖАЙ»):** стела Месы (KAI 181) vs 4Цар 3:27 + замок крестоносцев Керак XII в., Телль эль-Хебуа I/II (`consensus → candidate`, Gardiner 1920 / RdE 62), водная система Мегиддо, 51 дословная цитата `div.verse` по RUSSYN + контракты `map-verse-quotes.js` / `map-primary-source-facts.js`; handoff #2450 (русские имена персон: 19→1 легитимное ВЗ/НЗ различие, 7→0 склеенных translit, полная детерминированная пересборка) и дополнение #2445 (11 цитат `avraam`).

## A. Identity and ownership

- **Agent slot:** `A08`.
- **Call sign:** `KANON`.
- **Assigned specialization:** `RESEARCH / EDITORIAL` — источники и цитаты, права на публикацию, редакционная достоверность, согласованность статей и метаданных, FAQ и структурированные ответы, переводы, богословская точность, библиография и происхождение материалов.
- **Actual repository:** `FedorMilovanov/gb-is-my-strength` (`origin` = `https://github.com/FedorMilovanov/gb-is-my-strength.git`). Единственный репозиторий, изменённый этой сдачей. В `AuditRepo` и другие репозитории ничего не коммитилось и не пушилось.
- **Actual branch:** `arena/cc70cc23-gb-is-my-strength` — фиксированная ветка текущей Arena-сессии. Переименование, переключение или создание другой ветки не выполнялись. Перед записью отчёта ветка (не имевшая собственных коммитов) переведена строгим `git merge --ff-only origin/main` с `132dcbbe…` на актуальный `main`.
- **PR number and URL:** report-only Draft PR **#2466** — <https://github.com/FedorMilovanov/gb-is-my-strength/pull/2466>. Начальный коммит отчёта: `a7be4543c539aa8ab81d3fa71a23d4a7a2ac37e1`; второй коммит вносит этот номер PR и точные run URLs CI (без amend/force-push).
- **Base SHA:** `642b615fe0de2976af3238c75151c97799fd4426` (текущий `origin/main` на момент pre-flight `2026-12-05T18:20Z`).
- **Final head SHA:** exact tip PR **#2466** в метаданных GitHub и финальном Arena handoff (коммит записи ссылки на PR; коммит не может содержать собственный SHA внутри своего blob).
- **Researched evidence anchors (отличны от head этого report-only PR):**
  - Product `main` (основной якорь аудита): `132dcbbeae7bf5d3182d69a8594bd897cca673f6`; контрольный read-only снимок после слияния #2455: `642b615fe0de2976af3238c75151c97799fd4426` (`2026-12-05T18:16:16Z`).
  - Product PR **#2409**: `55ffbca04f70180c0c3b60a654ebbeea885548bb` (<https://github.com/FedorMilovanov/gb-is-my-strength/pull/2409>).
  - Product PR **#2451**: последовательно `cc699594bf5ce9bec425d191fbd72bd746c22c4f` и `c375fa0fcafadff69fc9a23f1e983bcbe829b638`; контрольный снимок `b2531df06a0c43c5c1a8d2f0e9d8467d51b0f345` (<https://github.com/FedorMilovanov/gb-is-my-strength/pull/2451>).
  - Product PR **#2453**: `86d036ccd1fc901b71c364d1feb981960b3ce579` (<https://github.com/FedorMilovanov/gb-is-my-strength/pull/2453>).
  - Product PR **#2455** (слит в `642b615fe`): проверен финальный diff `132dcbbe..642b615fe` (<https://github.com/FedorMilovanov/gb-is-my-strength/pull/2455>).
  - Issues **#1753**, **#1812**, **#2301**, **#2310**.
- **Own work vs contributions of others:** исследование, локальные воспроизведения, браузерная контргипотеза и чтение издательских PDF выполнены мной самостоятельно и только для чтения. Исправления кода в PR #2451 (`d155ef2de`, `c43c397cd`, `c375fa0fc`, `8c9c135b8`, `b2531df06`) и PR #2455 (`642b615fe`) выполнены их собственными авторами в ходе сессии — мой вклад по ним ограничивается независимой диагностикой и `verified-lifecycle` фиксацией; чужие ветки и PR я не менял и не продолжал.

## B. Assignment and actual work

### Assignment
Продолжить уже начатое независимое доказательное исследование слота A08 по PR **#2409**, **#2451**, **#2453** и Issues **#1753**, **#1812**, **#2301**, **#2310**, не перезапуская общий аудит, не дублируя чужие лейны и опубликовав постоянный проверяемый результат в GB.

### What I personally investigated
1. **PR #2451 (static FAQ ↔ JSON-LD parity):** production-like сборка, статический тест `faq-jsonld-text-contract-test.js`, браузерный контракт `article-capability-browser-contract.mjs --faq-only` в Chromium 153 на 24 профилях (504 пары), read-only `cache-bust.js`, причины 4 упавших hosted jobs и коллизии `analyzeCollisions()` из `lane-collision-guard.mjs`.
2. **PR #2409 (PDF publishing research, Wave 4–18):** независимая сверка выводов Wave 16/18 (H1) с издательскими PDF Green (`tmsj12d.pdf`), Thomas (`tmsj7d.pdf`), Nichols (`tmsj7h.pdf`) против актуальных blob Nagornaya IV и `data/nagornaya/source-registry.json`.
3. **PR #2453 и чтение-время носители:** прогоны `gill-reading-time-canonical-audit.js` и `legacy-source-authority-regression-test.js` на `main` и голове #2453; подсчёт слов собранного `<article>` справочника Гилла; пересечения с #2455 (`heart-series`, Diotrophes, `tma-na-serdce` 26/34).
4. **Issue #2301 (Lawson):** согласованность `LAW-29.boundary` (18 сносок в статье) с `#lawson-bachmann-appeal-2026` (MDX:407) и первичным `LAW-58`.
5. **Прежний хвост локаторов Diotrophes (`paige-patterson`):** актуальный статус #2371/#2348 и наличие ссылки `#sources` в исходнике и собранном HTML.
6. **Issues #1812, #1753, #2310:** внутренняя целостность сносок и `data-ref` перевода Chou (`HermenevtikaBody.astro`), `editorial:lint`, free-only контур данных Библии, соблюдение HOLD «Имена Бога».

### What I implemented or corrected
Изменений product-кода, тестов, конфигурации или CI нет. Содержательного diff, не нарушающего чужое владение, исследование не даёт: все выявленные точки ремонта либо принадлежат активным чужим PR (#2451, #2453), либо требуют прямого назначения/решения владельца (Nagornaya H1 по пакету PR #2409 Wave 18; интеграция `LAW-29` владельцем Issue #2301, у которого уже есть неслитый коммит `4ff1954e…`). Единственная постоянная поставка — данный доказательный отчёт.

### Exact changed file paths
- `audit/arena-cohort/2026-12-05/A08-KANON.md` (единственный добавленный файл).

### Commit SHAs
- `a7be4543c539aa8ab81d3fa71a23d4a7a2ac37e1` — начальная публикация отчёта `audit/arena-cohort/2026-12-05/A08-KANON.md`;
- коммит-уточнение (tip PR #2466 в метаданных GitHub) — вносит номер/URL PR #2466 и точные run URLs CI в разделы A и D2.

Оба коммита меняют только `audit/arena-cohort/2026-12-05/A08-KANON.md`; пересечений с чужими файлами нет (у каждого слота собственный файл `A0X-CALLSIGN.md`).

### What was deliberately left unchanged and why
- `js/enhancements.js`, `scripts/faq-jsonld-text-contract-test.js`, `scripts/article-capability-browser-contract.mjs`, `sw.js`, `src/lib/asset-version.js` — активная чужая лейна PR #2451 (`docs/LANE_LOCK_POLICY.md:37`, `docs/AGENT_PUSH_MODEL.md:63`: не продолжать чужую лейну без явной передачи).
- `GillSpravochnik*` / `GillPart3ArticleBody.astro` — активная лейна PR #2453; `tma-na-serdce.mdx` — уже закрыт в #2455 (`26 → 34`).
- `src/components/nagornaya/**`, `data/nagornaya/source-registry.json` — PR #2409 Wave 18 §8 прямо требует передачи H1 существующему владельцу контента Nagornaya по решению владельца; исторические `reference-only` снапшоты не должны переписываться.
- `src/components/article-pilots/lawson/sourceRegistry.ts` — принадлежит контуру Issue #2301; правка уже подготовлена владельцем в неслитом `4ff1954e1a08df09875b42f70c95326e5b2655f1`.
- `src/runtime/article-tooltips.js` — единственный владелец inline-подсказок; менять его в рамках FAQ-задачи запрещено границами `SYS-TOOLTIP-INTERACTION-OWNER-EXCLUSIVITY`.
- `main`, production deployment, `AuditRepo`, Gmail/Google Drive — вне разрешённых записей.

## C. Engineering and research quality

### C.1 `KANON-A08-01` — Nagornaya IV: институциональное приписывание TMS позиции `independence view` вне объёма H1 из PR #2409 (OPEN на `642b615fe`)

- **Anchor / blobs:** `main` `132dcbbe…` и `642b615fe…` — идентичные blob:
  - `src/components/nagornaya/chast-4/NagornayaChast4MainShell.astro` = `bfef93ba29b066925c373672a3197cebd055e0f3`;
  - `data/nagornaya/source-registry.json` = `22885f4b8e9e5192ef6508a8cc4db9e95f07f491`.
- **Route:** `/nagornaya/chast-4/` (strict-native; `src/pages/nagornaya/chast-4/index.astro` напрямую импортирует `NagornayaChast4MainShell.astro`). Карточка `green-ipsissima-vox-model` также проецируется в `/nagornaya/chast-2/`.
- **Expected:** `source-registry.json` объявляет `tms-institutional-jesus-seminar-position` и `tms-institutional-ipsissima-vox-position` как `confidence: "unsupported"`, `primaryEvidence: []`, `seriesPosition: "Not asserted by the series"`. Публичный текст не должен повышать аргумент автора статьи TMSJ до официальной позиции семинарии без отдельного институционального документа.
- **Actual:**
  - `NagornayaChast4MainShell.astro:77`: «Ipsissima vox … **Допустимая в TMS — но в строгих границах.**» — учтено в Wave 16/18 H1.
  - `NagornayaChast4MainShell.astro:78` (**новое, пропущено в H1**): «Синоптическая проблема … **TMS отстаивает** *independence view* — независимое богодухновенное свидетельство трёх авторов.»
  - `NagornayaChast4MainShell.astro:131`: видимый `<h2>` уже «V. Ipsissima Verba и Ipsissima Vox: Аргумент Дональда Грина», но `id="v-ipsissima-verba-и-ipsissima-vox-жёсткая-граница-семинарии-"` сохраняет прежнюю институциональную рамку (след частичной правки; не a11y-дефект после postbuild `heading-name`).
  - В собранном `dist/nagornaya/chast-4/index.html` обе фразы присутствуют (offset ~64238 и ~64536).
- **Primary evidence (host read-only `fetch_page` к `https://tms.edu/...`):**
  - Robert L. Thomas, `tmsj7d.pdf` (PDF metadata title: `"TMSJ 7/1 (Spring 1996) 75-105"`), abstract (chunk 0): *“Only one alternative avoids a dehistoricizing of the gospels… They wrote independently of each other but in dependence on the Holy Spirit…”*; chunk 7: *“It is futile for evangelicals to attempt responses to this Seminar when they employ the same tainted methodology.”* Именно этот аргумент Томаса приписан на строке 78 учреждению. Подтверждаю также Wave 16 §2.2: краткая аннотация только против Jesus Seminar опускает вторую мишень Томаса — евангельских респондентов с той же методологией.
  - Donald E. Green, `tmsj12d.pdf`: abstract (chunk 0) — *“Recent evangelical proponents of this system have yielded too much ground…”*; § *The Holy Spirit’s Role in Recalling Jesus’ Words* (chunk 6) — *“As a result, they would not have the same need to resort to ipsissima vox.”*; Conclusion (chunks 6–7) требует от сторонников *vox* учесть Ин 14:26 или объяснить её неуместность. **Подтверждаю** PR #2409 Wave 16 §2.1 и AuditRepo #612: PDF не подтверждает `green-ipsissima-vox-model` (`confidence: "high"`, «Грин допускает передачу подлинного голоса… без требования современной стенограммы» / «Серия принимает более узкую модель Грина») как авторскую модель Грина; сноска 5 относит *Toward a Narrow View of Ipsissima Vox* к Роберту Уилкину.
  - Stephen J. Nichols, `tmsj7h.pdf` (PDF metadata title: `"TMSJ 7/2 (Fall 1996) 213-239"`), chunk 6: признаёт полезные направления дальнейшей работы (Лк–Деян, роль церкви в универсальном Царстве) при критике выводов PD о Давидовом Царстве — **подтверждаю** квалификацию Wave 16 §2.3.
  - **Пагинация (Wave 16 §2.4):** встроенные заголовки PDF самого издателя подтверждают диапазоны `75-105` и `213-239`. Библиографию под последнюю видимую метку скана (`69`, `104`, `238`) переписывать нельзя.
- **Reproduction:**
  ```bash
  rg -n "Допустимая в TMS|TMS отстаивает|green-ipsissima-vox-model" \
    src/components/nagornaya/chast-4/NagornayaChast4MainShell.astro
  sed -n '80,100p' scripts/nagornaya-source-integrity-regression-test.js
  ```
- **Root cause:** регрессионный тест (`:87`) проверяет наличие дисклеймера на странице источников и ручной denylist фраз, но не связывает `unsupported` институциональные claims реестра с публичными утверждениями в нативном shell.
- **Alternatives considered:** (1) удалить богословский тезис серии — отклонено: проблема в атрибуции, а не в праве серии на собственный синтез; (2) найти официальный институциональный документ TMS — допустимо только при точном проверенном локаторе официального текста, а не статьи факультета; (3) переписать библиографические страницы по PDF leaf — отклонено и опровергнуто метаданными издателя.
- **Recommended boundary (для назначенного владельцем исполнителя H1):** приписать Грину только критику широкой аналогии с Фукидидом и требование учёта Ин 14:26; узкую формулу явно назвать конфессиональным выводом серии; строки 77–78 перевести на уровень авторов/серии или подкрепить официальным документом TMS; добавить негативную мутацию на обе строки в нативном выходе, не трогая `reference-only` снапшоты.
- **Regressions / side effects:** изменение текста карточки влияет на две части серии (II и IV) и печатные PDF этих маршрутов — нужна визуальная проверка верстки карточки; сохранение ID сносок/claim IDs обязательно для обратных ссылок валидатора реестра.
- **Confidence / limitations:** high (`verified-source` + `verified-artifact`). Машинное извлечение PDF, не визуальная колляция; не доказывает отсутствие позиции TMS в других официальных документах и не опровергает богословский вывод серии.

### C.2 `KANON-A08-02` — Issue #2301 / Lawson: popup-граница `LAW-29` обрывается на отменённом в 2017 г. отстранении Бахманна (OPEN на `642b615fe`)

- **Anchor / blob:** `src/components/article-pilots/lawson/sourceRegistry.ts` = `37fe96b4feae556908a998747ce01355f1ca1946` (одинаков на `132dcbbe` и `642b615fe`; ни один открытый PR не затрагивает `lawson/`).
- **Expected:** `src/content/articles/steven-lawson-samoobman-i-publichnyy-golos.mdx:407` (`#lawson-bachmann-appeal-2026`) и первичный `LAW-58` (`sourceRegistry.ts:480–485`, PCA SJC Case 2016-15, Decision on Appeal 13 Jun 2017, pp. 526–535) фиксируют: в 2016 г. Бахманн оправдан по п. A и признан виновным по п. B (комиссия рекомендовала увещание); пресвитерия неправомерно назначила бессрочное отстранение; **13.06.2017 апелляция PCA отменила бессрочное отстранение**, предписав увещание и восстановление в хорошем статусе (не оправдание по п. B и не проверка фактического исполнения).
- **Actual:** `sourceRegistry.ts:251` (`LAW-29.boundary`) заканчивается на «…получил порицание с бессрочным отстранением до покаяния…», опуская отмену 2017 г. Сноска `<LawsonSourceRef id="LAW-29" />` встречается **18 раз** в MDX; текст встроен в собранный `dist/articles/steven-lawson-samoobman-i-publichnyy-golos/index.html` (popup payload, offset ~157074), тогда как карточка `LAW-58` в том же HTML — offset ~401953.
- **Reproduction:**
  ```bash
  rg -c '<LawsonSourceRef id="LAW-29"' src/content/articles/steven-lawson-samoobman-i-publichnyy-golos.mdx
  sed -n '246,252p;480,486p' src/components/article-pilots/lawson/sourceRegistry.ts
  git show 4ff1954e1a08df09875b42f70c95326e5b2655f1:src/components/article-pilots/lawson/sourceRegistry.ts | sed -n '240,246p'
  ```
- **Root cause:** в Wave 17 исправили основной MDX и добавили первичный `LAW-58`, но не синхронизировали `boundary` вторичного источника `LAW-29`. Готовая редакция лежит в неслитом коммите владельца `4ff1954e1a08df09875b42f70c95326e5b2655f1` (2026-11-14). В *сообщении* этого коммита допущена неточность «successful 2016 appeal»: `2016-15` — номер дела, решение датировано 13.06.2017; сам текст правки в `sourceRegistry.ts` год решения не искажает.
- **Alternatives / chosen recommendation:** не переписывать с нуля и не открывать конкурирующий PR — передать владельцу #2301 точный перенос уже подготовленной им формулировки `LAW-29.boundary` с сохранением `id`/`n` и оговорок `LAW-58`.
- **Regressions / side effects:** изменение длины popup-подсказки и карточки библиографии (только текст, без смены якорей `#source-LAW-29`); при публикации события в `/obnovleniya/` дата события должна идти из `data/editorial-metadata.json`, без второго SSOT дат.
- **Confidence / limitations:** high (`verified-source` + `verified-artifact`). Протокол PCA SJC pp. 526–535 повторно не скачивался — опора на внутреннюю согласованность первичной записи `LAW-58` и текста статьи.

### C.3 `KANON-A08-03` — PR #2451: тавтологичный unit-мок и латентные расхождения fallback-сериализатора (OPEN на `b2531df06`, передать владельцу #2451)

- **Expected:** unit-тест должен ловить несовпадение CSS-селектора с реальным DOM; fallback-сериализатор и эталонный walker браузерного теста должны нормализовать текст одинаково.
- **Actual (три механизма):**
  1. **Строковая тавтология:** `scripts/faq-jsonld-text-contract-test.js:50–56` проверяет только точную строку селектора (`assert.equal(selector, …)`) и возвращает фабрикованный массив `[adjacentTooltip, legacyChildTooltip]` без DOM parent/sibling-связей. На `cc699594` тест давал PASS (21 пара) при селекторе `.bref[data-ref] > .btip`, который не совпадал ни с одним реальным тултипом и падал в Chromium.
  2. **Склейка блочных абзацев:** в `js/enhancements.js` FAQ-IIFE используется `(u.textContent||"").trim().replace(/\s+/g," ")`. `textContent` не ставит разделитель между `<p>`. В `/articles/20-antisovetov-pastoru/` внутри `.faq-accordion__body-inner` **20 стыков `</p><p>`** (напр. `...этой власти</strong>.</p><p>Библейская власть...` → `...власти.Библейская власть...`). Walker в `scripts/article-capability-browser-contract.mjs:150–156` добавляет `' ' + value + ' '` для `P, UL, LI, OL`, и статический JSON-LD разделяет абзацы пробелом.
  3. **Смежный селектор `+` и портал:** правка `d155ef2de` использует `.bref[data-ref] + .btip[data-generated-scripture-tip="1"]`. При открытии подсказки `SiteUtils.makeTooltipController.mountTip` временно переносит `.btip` в `document.body` — в этот момент она не является соседом `+`. Канонический `src/runtime/reader-projection.js:48–53` уже исключает `.gterm .gtip, .btip, [data-generated-scripture-tip]` независимо от позиции.
- **Условие латентности:** скан собранного `dist` показал ровно **4** страницы с `.faq-accordion` (`20-antisovetov-pastoru`, `hermenevticheskaya-otsenka-hristotsentrichnoy-germenevtiki`, `kod-da-vinchi`, `krajne-li-isporcheno-serdce`), и у **всех 4** уже есть статический `FAQPage` — ветка `if (!t)` в `enhancements.js` сейчас не исполняется.
- **Alternatives / recommendation:** переиспользовать блочную и exclusion-семантику `reader-projection.js` (единый проектор или тот же список блоков и `.btip,[data-generated-scripture-tip]` без комбинатора положения); в unit-тесте заменить мок на реальную DOM-фикстуру (`linkedom`/Playwright) с sibling и portaled тултипом и двумя `<p>`.
- **Regressions / side effects:** если добавить пробелы вокруг всех inline-элементов, появятся лишние пробелы перед знаками препинания — ограничивать блочными `P, UL, LI, OL` с последующим `.replace(/\s+/g,' ')`; не трогать `article-tooltips.js`.
- **Confidence / limitations:** high для механизма и латентности (`verified-source`, `verified-artifact`, `verified-lifecycle`). Текущего читательского расхождения на 4 маршрутах нет.

### C.4 `KANON-A08-04` — PR #2451: воспроизведённые падения `cc699594` и `c375fa0fc` (CLOSED автором до сдачи — `verified-lifecycle`)

1. **`cc699594bf5ce9bec425d191fbd72bd746c22c4f` — browser FAIL:**
   - Команда: `article-capability-browser-contract.mjs --faq-only`, `ARTICLE_CAPABILITY_BROWSERS=chromium`, Chromium `153.0.8010.0` против production-like `dist`.
   - Actual: `chromium /articles/hermenevticheskaya-otsenka-hristotsentrichnoy-germenevtiki/ 390 normal FAQ #1: answer differs from reader`. JSON-LD: `...(ср. Лк. 24:27). Такой...`; walker теста: `...(ср. Лк. 24:27Луки 24:27 И, начав от Моисея...Синодальный перевод (1876) · eBible.org). Такой...`.
   - Root cause: `src/runtime/article-tooltips.js:177` (`anchor.insertAdjacentElement('afterend', tip)`) создаёт `.btip` **соседом** `button.bref`; legacy `js/site.js` делал `e.appendChild(o)` (**потомком**). PR скопировал legacy `>` в эталонный walker теста, который склеивал текст подсказки со своим `expected` против уже верного статического JSON-LD.
   - Counter-hypothesis (24 профиля = 4 маршрута × `{390, 1366}` × `{no-js, bundle-blocked, normal}`, 504 пары): PR-селектор — **28/504** расхождений в 6 `normal`-профилях (Hermenevtika 3 + Kod 8 + Krajne 3 на каждой ширине; Antisovetov — 0); селектор с `.gterm .gtip,.btip,[data-generated-scripture-tip]` — **0/504**.
   - Опровергнутая ранняя гипотеза: `resolveRequestPath(route.path) === null` — ложна, все 4 FAQ-маршрута строятся со статическим `FAQPage`.
   - **Закрытие:** автор исправил в `d155ef2de`; мой перезапуск на пересобранном `c375fa0fc` дал **`Progressive FAQ cases: 24 PASS`** (`exit=0`). Статические правки 10 ответов (Kod 8 + Krajne 2, убран пробел после `(`) и расширение `auditStaticFaqParity` на 4 owners (21 пара) содержательно корректны.
2. **`c375fa0fcafadff69fc9a23f1e983bcbe829b638` — 4 hosted jobs FAIL + скрытый unit-test FAIL:**

   | Hosted job ID | Workflow / Job | Failed step | Conclusion |
   |---|---|---|---|
   | `145758624818` | Deploy Candidate / Build and audit production-like candidate (run `47547276607`) | #12 `Check source asset revisions without writing` | FAIL (37 s) |
   | `145758624510` | Site Sections Menu / Chromium + WebKit full-site menu contract (run `47547276536`) | #6 `Source ownership and cache-bust guards` | FAIL (1m 02s) |
   | `145758624911` | Editorial Dateline / contract (run `47547276645`) | #6 `Verify cache revisions remain read-only clean` | FAIL (23 s) |
   | `145758604986` | Shared Files Guard / guard (run `47547270649`) | #7 `Asset revision drift (read-only)` | FAIL (22 s) |

   - Локальное воспроизведение:
     - `node scripts/cache-bust.js` → `exit=1`: `Error: stale code-owned governed asset revision literal(s): - sw.js: js/enhancements.js?v=5f7191cd (expected ccdf245f)` (`src/lib/asset-version.js` тоже хранил `5f7191cd`).
     - `node scripts/faq-jsonld-text-contract-test.js` → `exit=1`: `ReferenceError: tooltipPresent is not defined` на `:63` (`c43c397cd` переименовал флаг, но оставил старое присваивание в `answer.cloneNode()`; тест вызывается из `shared-files-guard.yml:170` и `metadata-ssot-closure.yml:79`).
   - Предупреждения об отсутствии `reports/editorial-dateline` и `site-sections-menu-*.log` — следствие ранней остановки до сборки, а не дефект PDF/меню.
   - **Закрытие:** `8c9c135b8` влил `642b615fe` и обновил `asset-version.js`/`sw.js` до `ccdf245f`; `b2531df06` удалил `tooltipPresent = true;`. Свежий hosted CI на `b2531df06` мной не дожидался (`NOT_TESTED` в моей среде).
3. **Коллизия `sw.js` (OPEN coordination):** прямой CLI `lane-collision-guard.mjs` падает в sandbox по сети; вызов экспортируемой `analyzeCollisions()` на JSON `gh pr list` дал для #2451 blocker **PR #2438** (`sw.js`) и warning **PR #2438** (`src/lib/asset-version.js`: #2438 меняет `css/site.css`/`js/search.js`, #2451 — `js/enhancements.js`). PR #2438 остаётся открытым (`refs/pull/2438/head` = `9d822e49…`). Нужна координация порядка слияния владельцем #2451, без ослабления guard.

### C.5 `KANON-A08-05` — PR #2453 и `SYS-READING-TIME-PROGRESS-AUTHORITY`: вердикт по Гиллу и статус Tma после #2455

- **Root cause пропуска на `main`:** `gill-reading-time-canonical-audit.js` на `132dcbbe` проходил (`exit=0`), поскольку для `legacyStatus=reference-only` помечал `canonical 15 мин enforced through native/data sources`, не читая 3 нативных файла со старым `8 мин`: `GillSpravochnikHeaderHero.astro:20` (`⏱ 8 мин`), `GillSpravochnikPageHead.astro:98` (`readingTime: 8`), `GillPart3ArticleBody.astro:649` (`~8 мин`). MDX `dzhon-gill-spravochnik.mdx:25` уже имел `readingTime: 15`, `gillSeriesData.ts` — `done: 224 / part: 15 / total: 239`.
- **PR #2453 (`86d036cc`):** выравнивает ровно эти 3 носителя до `15` и добавляет явные MDX-проверки этих файлов в аудит, подключённый к `.github/workflows/source-authority-contract.yml:38,89,202`.
- **Правдоподобие 15 минут:** собранный `<article>` справочника содержит **3 115 слов** (2 180 основной текст `#summary-card`, 828 `#sec-sources`, 107 author-card/atlas) → 15,6 мин при 200 сл/мин полного объёма (10,9–11,4 мин только прозы). Оснований менять `15` нет; остальные 5 частей Гилла (28, 32, 39, 54, 71) согласованы.
- **Опровергнутые подозрения:** `ReaderSpeedOptions` — переключатель скорости TTS (0.75×–2×), не WPM; `wordCount: 1597` (`GillSpravochnikPageHead.astro:98`) занижен вдвое, но `rg` по `src/`, `js/`, `public/` нашёл **0 потребителей** `page.wordCount` — мёртвый литерал, не читательский баг.
- **Tma 26/34:** на `132dcbbe` `tma-na-serdce.mdx:22` имел `26` против `34` в `hardTextsSeriesConfig.ts:160`, `TmaNaSerdcePageHead.astro:127`, `TmaNaSerdceBody.astro:26` и `search-manifest.json`. Финальный #2455 (`642b615fe`) разрешил расхождение как **`readingTime: 26 → 34`** в MDX в пользу канонической конфигурации книги (сохранён total 727) и одновременно закрыл heart-знаменатели и Diotrophes. #2453 не дублирует #2455 и остаётся последним открытым носителем этой ветки.

### C.6 Подтверждения, опровержения и отрицательные результаты

- **Опровергнуто устаревшее описание локаторов Diotrophes (`GBS-JOURNAL-READER-SOURCE-LOCATORS-MISSING`):** прежняя запись от 2026-11-28 утверждала, что `paige-patterson` рендерится без ссылки, а #2371/#2348 — неслитые кандидаты. Фактически #2371 и #2348 **закрыты без merge**, а `<a href="#sources">Три документа SWBTS…</a>` уже вошёл в `main` коммитом `a4ce6f16da1b188f4a7aaec09417b6be8a1aee10` (2026-11-23): `FaithfulWitnessSupplement.astro:144–149` и собранный `dist/articles/diotrefy-nashego-vremeni/index.html` (offset 140779, цель `id="sources"` существует). Открыт только финальный live/browser приём; условие `pathway.id !== 'paige-patterson'` на `:150` стало недостижимым для этого ID (без пользовательского эффекта).
- **Issue #2310 («Имена Бога», HOLD):** `rg -i "imena-boga|Имена Бога"` в `src/pages/`, `src/content/`, `data/search-manifest.json`, `data/route-profiles/` на `132dcbbe` — **0 совпадений**. Product-перенос не происходил.
- **Issue #1753 (free-only):** `data/bible/` содержит только `synodal/`, `kassian/`, `public-domain-russyn.json`. `ESV` в `scripts/genealogy-build/lib/refs.mjs:5` — комментарий о версификации TIPNR; `Brill` в Krajne — библиография HALOT (Koehler–Baumgartner, Brill, 2001, p. 71), а не аппарат Пешитты Brill. Корпусов ESV/THGNT в поставке нет.
- **Issue #1812 / Chou (`HermenevtikaBody.astro`, blob `c6bf0b3ae3ce348719ea7483357d2bebf5f2b13a`):** 114 `fn-marker` строго монотонны `1..114`; 208 `data-ref` (154 уникальных): 153 стандартного вида `Книга Г:С`, один — часть стиха `2 Тимофею 4:2б`; 40 точных попаданий в выверенном Synodal-хранилище, 0 выходов за главы; баннер прав TMSJ, точная библиография (27/2, 2016, с. 113–139) и ссылка на PDF издателя расположены перед переводом (`:65–70`). Полная сверка перевода с оригиналом — `NOT_TESTED` (см. E). Находку слота 7 по `data/bible/books.json` (AuditRepo #607 F4) сознательно не дублирую.

### C.7 Systemic root-cause clusters
1. **Раздвоенные проекции одного DOM:** статический JSON-LD, fallback `enhancements.js`, walker браузерного теста и `reader-projection.js` независимо описывают исключение подсказок и склейку блоков поверх двух разных топологий тултипов (legacy child vs native sibling/portal); unit-моки проверяют строку селектора вместо дерева.
2. **Границы реестра не связаны с публичной прозой:** Nagornaya (`unsupported` institutional claims против строк 77–78) и Lawson (`LAW-29.boundary` против `LAW-58` + MDX) проходят схемные/словарные тесты при расхождении соседних носителей той же статьи.
3. **Многоносительные метаданные чтения:** MDX ↔ `*SeriesConfig.ts` ↔ `*PageHead.astro` ↔ byline ↔ карточки соседей ↔ `search-manifest.json` синхронизировались посерийными regex-аудитами, пропускавшими нативные носители `reference-only` маршрутов до #2453/#2455.

## D. Verification evidence

Все локальные сборки и тесты выполнены в изолированных worktree `/tmp/a08/{main,pr2409,pr2451,pr2451_c375,pr2453}` с изолированным Node `v22.23.4` (`/tmp/node22234/node_modules/node-linux-x64/bin`; системный `22.22.3` штатно отклоняется контрактом Astro 7 `>=22.23.4`) и Chromium `153.0.8010.0` (`@sparticuz/chromium@153.0.0`, Playwright проекта `1.62.1`). Рабочее дерево `/home/user/gb-is-my-strength` до записи этого отчёта оставалось нетронутым. Ранние зелёные SHA ниже не выдаются за доказательство более новых коммитов.

| # | Exact tested SHA | Command / workflow | Run URL (hosted) | Conclusion | What it proves | What it does NOT prove |
|---|---|---|---|---|---|---|
| D1 | `642b615fe0de2976af3238c75151c97799fd4426` + этот отчёт (exact PR head в PR checks) | Pre-flight: `git remote get-url origin`, `git status --short`, `git merge-base --is-ancestor HEAD origin/main`, `git merge --ff-only origin/main`, `git diff --check` | локально | PASS (до записи отчёта дерево чистое; ff-only подтверждён) | Принадлежность GB, отсутствие перезаписи чужих изменений, корректная база PR | Не является hosted CI |
| D2 | `a7be4543c539aa8ab81d3fa71a23d4a7a2ac37e1` (начальный head PR #2466; для финального коммита ссылки — новые runs на вкладке Checks PR #2466) | Hosted: `Shared Files Guard` (`guard`), `Validate source metadata without building dist`, `gitleaks`, `Canonical headline autofix` | `guard`: <https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47559523503/job/145797309995>; metadata: <https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47559523636/job/145797310521>; `gitleaks`: <https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47559523694/job/145797310679>; autofix: job `145797312366` | **IN_PROGRESS** (`guard`, metadata, `gitleaks` стояли `pending` в очереди runner'ов >160 с наблюдения на `a7be454`); autofix — **SKIP** (нет label `autofix`). Актуальный exact-head статус финального коммита — в Checks PR #2466 | Репозиторные гейты для report-only diff (`audit/arena-cohort/2026-12-05/A08-KANON.md`) | Очередь/pending не является PASS; не проверяет содержательные выводы по чужим PR |
| D3 | `cc699594bf5ce9bec425d191fbd72bd746c22c4f` | `node scripts/faq-jsonld-text-contract-test.js` | локально | PASS (`exit=0`, 21 пара) | Текстовое совпадение 21 статической пары при заданном моке | **Не** проверяет реальную DOM-топологию (пропустил баг `>`) |
| D4 | `cc699594bf5ce9bec425d191fbd72bd746c22c4f` | `npm run strangler:build:production-like` | локально | PASS | Production-like build строит все 4 FAQ-маршрута со статическим `FAQPage` | Не проверяет runtime walker |
| D5 | `cc699594bf5ce9bec425d191fbd72bd746c22c4f` | `node scripts/article-capability-browser-contract.mjs --faq-only` (`ARTICLE_CAPABILITY_BROWSERS=chromium`) | локально (Chromium 153.0.8010.0); hosted run `475427432…` job `145733657132` также FAIL | FAIL (`exit=1`): `hermenevticheskaya… 390 normal FAQ #1: answer differs from reader` | Воспроизводит hosted browser-сбой на точном SHA | Не доказывает ошибку в статическом JSON-LD (причина была в walker теста) |
| D6 | `cc699594…` `dist` | Собственный контр-раннер walker: PR-селектор vs `.gterm .gtip,.btip,[data-generated-scripture-tip]`, 24 профиля / 504 пары | локально (Chromium 153) | PR-селектор: **28/504** FAIL (6 профилей); реальная топология: **0/504** PASS | Доказывает механизм child-vs-sibling и опровергает гипотезу `null`-маршрутов | Не исполняет WebKit и live `gospod-bog.ru` |
| D7 | `c375fa0fcafadff69fc9a23f1e983bcbe829b638` | `node scripts/cache-bust.js` | hosted jobs `145758624818`, `145758624510`, `145758624911`, `145758604986` (runs `47547276607`, `47547276536`, `47547276645`, `47547270649`) | FAIL (`exit=1`): `sw.js: js/enhancements.js?v=5f7191cd (expected ccdf245f)` — тот же класс шага в 4 hosted jobs | Точная причина 4 красных jobs на `c375fa0fc` | Исправлено автором в `8c9c135b8`; не свидетельство о `b2531df06` |
| D8 | `c375fa0fcafadff69fc9a23f1e983bcbe829b638` | `node scripts/faq-jsonld-text-contract-test.js` | локально | FAIL (`exit=1`): `ReferenceError: tooltipPresent is not defined` (`:63`) | Незаконченный рефакторинг мока в `c43c397cd` | Исправлено автором в `b2531df06` |
| D9 | `c375fa0fcafadff69fc9a23f1e983bcbe829b638` | `npm run strangler:build:production-like` → `article-capability-browser-contract.mjs --faq-only` | локально (Chromium 153) | Сборка дошла до конца postbuild-проверок (drift → 0, G-1..G-8 PASS; вызов оборван таймаутом 180 с после G-8); browser: **PASS (`exit=0`), `Progressive FAQ cases: 24 PASS`** | Подтверждает, что правка `+` устранила браузерное расхождение на `c375fa0fc` | Не проверяет WebKit и `b2531df06` после merge `642b615fe` |
| D10 | `132dcbbe…` и `86d036ccd1fc901b71c364d1feb981960b3ce579` (#2453) | `node scripts/gill-reading-time-canonical-audit.js`; `node scripts/legacy-source-authority-regression-test.js` | локально оба `exit=0`; hosted #2453 checks на `86d036cc` (run `47542743272` и др.) | PASS локально на обоих SHA (на #2453 +3 новые проверки `guide reading time matches MDX`); hosted #2453 listed contracts PASS, rollup `UNSTABLE` из-за guard/draft | Корректность ремонта 3 носителей Гилла и отсутствие поломки source-authority регрессий | Не является доказательством для будущего rebase/merge #2453 поверх `642b615fe` |
| D11 | `132dcbbeae7bf5d3182d69a8594bd897cca673f6` | `node scripts/editorial-lint.js` | локально | PASS (`exit=0`; `EDITORIAL UPDATES CONTRACT: PASS — 2 published meaningful updates, 2 ledger entries`) | Отсутствие нарушений editorial-lint и контракта обновлений на якоре | Не сверяет перевод Chou с английским PDF |
| D12 | снимок открытых PR (2026-12-05) | Импорт `analyzeCollisions()` из `scripts/lane-collision-guard.mjs` на JSON `gh pr list` | локально (прямой CLI: `fetch failed` из-за egress) | #2451: blocker #2438 (`sw.js`), warning #2438 (`asset-version.js`); #2453: `[]` | Фактическая файловая коллизия #2451 с более старым #2438 | Не заменяет hosted guard на `b2531df06` |
| D13 | `132dcbbe…` / `642b615fe…` + издательские PDF | `git rev-parse HEAD:<file>`, `rg`/`sed` по Nagornaya/Lawson/Diotrophes/Chou; `fetch_page` `tmsj12d.pdf`, `tmsj7d.pdf`, `tmsj7h.pdf` | локально + `https://tms.edu/wp-content/uploads/2021/09/{tmsj12d,tmsj7d,tmsj7h}.pdf` | PASS как проверка источников: подтверждены расхождения C.1–C.2 и закрытие `paige-patterson` (`a4ce6f16`) | Доказывает содержательные выводы C.1–C.6 на указанных blob | Не является браузерным/live свидетельством |

## E. Remaining work

- **Confirmed blockers:**
  - PR #2451 (`b2531df06`): файловая коллизия `sw.js` с более старым открытым PR #2438; требуется зелёный exact-head CI после коммитов `8c9c135b8`/`b2531df06`.
  - Nagornaya H1 (C.1) и интеграция `LAW-29` (C.2): отсутствует явная передача владения — забирать эти лейны без решения владельца запрещено политикой GB.
- **Unresolved hypotheses / proposed hardening:**
  - Усиление `faq-jsonld-text-contract-test.js` реальной DOM-фикстурой и унификация блочной/портальной фильтрации fallback в `enhancements.js` с `reader-projection.js` (C.3) — сейчас латентно, проявится только на FAQ-маршруте без статического `FAQPage`.
- **Missing evidence:**
  - WebKit-прогон FAQ-контракта (`NOT_TESTED` в моей среде).
  - Полная постраничная колляция перевода Chou с TMSJ 27/2 (2016), с. 113–139: полный выпуск `TMSJ-Volume-27-Number-2.pdf` превышает 30-страничный лимит хостового PDF-парсера (статья начинается около PDF-листа 115+), одиночные `tmsj27b/c` / `TMSJ27c` вернули ошибку загрузки, а прямой egress из bash к `tms.edu` закрыт allowlist. Выполнять в среде с локально скачанным PDF.
  - Свежий live/browser приём развёрнутого `gospod-bog.ru` после текущих слияний (Diotrophes `#sources`, reading-time носители, FAQ).
- **Dependencies on other agents / owners:**
  - Владелец PR #2451 — координация с #2438, exact-head CI, решение по C.3.
  - Владелец PR #2453 — пересверка/merge поверх `642b615fe` после #2455.
  - Владелец проекта — назначение исполнителя H1 Nagornaya (с включением строки 78) и интеграция `LAW-29` из `4ff1954e` в рамках #2301.
- **Technical limitations of this environment:**
  - `gh run view --log` для падших jobs возвращал `results-receiver.actions.githubusercontent.com: EOF` — использованы check-runs, `actions/jobs` failed steps и локальное воспроизведение той же команды.
  - В `17:46:33 UTC` исчерпан GitHub REST core rate limit (`5000/5000`, HTTP 403); финальные SHA сверены через `git ls-remote` и `git fetch`/`diff`, операции PR используют GraphQL.
  - Gmail/Google Drive не открывались: издательские PDF доступны публично, а копирование частной переписки запрещено; письмо-разрешение TMSJ по Chou принято как заявленный в #1812 факт владельца, не перепроверенный юридический документ.
- **Exact conditions for completion (product findings, не этого report-only PR):**
  1. #2451 и #2453 зелёные на своих exact heads поверх актуального `main` и слиты владельцем; в собранном HTML Gill Spravochnik все носители = `15`, терминальный прогресс `224 + 15 = 239`.
  2. В нативных `/nagornaya/chast-4/` и `/nagornaya/chast-2/` карточка Грина приписывает ему только доказанную критику, строки 77–78 не выдают авторские статьи за официальную позицию TMS без отдельного официального источника, негативная мутация ловит обе фразы, библиографические диапазоны `49–68`, `75–105`, `213–239` сохранены.
  3. Все 18 сносок `LAW-29` открывают границу с отменой бессрочного отстранения 13.06.2017 и оговорками `LAW-58`; `article:qa`, `editorial:lint`, `mdx:structure:audit` зелёные.
  4. Выполнена полная сверка 27 страниц Chou и live-приём затронутых маршрутов после релиза.

## F. Self-assessment

Фактическое разделение вклада (без числовых баллов и самоприсвоения статусов приёмки):

- **Independently completed work (собственная работа):** изолированная настройка Node `22.23.4` и headless Chromium `153.0.8010.0` в `/tmp`; воспроизведение падения browser-контракта #2451 на `cc699594`; написание и прогон контр-раннера на 24 профилях (504 пары); локальное воспроизведение `cache-bust` (`ccdf245f`) и `ReferenceError: tooltipPresent` на `c375fa0fc` и сопоставление их с 4 hosted failed steps; независимое чтение издательских PDF Green/Thomas/Nichols; обнаружение пропущенной институциональной фразы `NagornayaChast4MainShell.astro:78`; подсчёт слов собранного Gill Spravochnik и доказательство отсутствия потребителей `wordCount: 1597`; проверка согласованности `LAW-29`/`LAW-58`, сносок/`data-ref` Chou, free-only контура и HOLD «Имена Бога»; данный постоянный отчёт в GB.
- **Independently verified work (независимо перепроверены чужие выводы):** выводы PR #2409 Wave 16 §2.1–2.4 по Грину, Томасу, Николсу и сохранению библиографических диапазонов; корректность статических 10 правок и 21 пары #2451; корректность ремонта 3 носителей #2453; фактическое закрытие `paige-patterson` `#sources` коммитом `a4ce6f16` (опровержение устаревшего описания остатка); закрытие Tma `26 → 34` и heart/Diotrophes носителей в #2455 (`642b615fe`).
- **Self-verified work (мои собственные выводы, проверенные мной же, но ещё без независимого ревью владельца/синтезатора):** `KANON-A08-01` (строка 78), `KANON-A08-02` (актуальность дефекта `LAW-29` на `642b615fe`), `KANON-A08-03` (латентные риски fallback и тавтология мока). Ошибочную собственную раннюю гипотезу о `resolveRequestPath() === null` я сам опроверг сборкой и удалил из выводов.
- **Proposed work (предложено, не реализовано мной):** DOM-фикстура и блочная/портальная унификация fallback в лейне #2451; редакционная правка Nagornaya H1 с включением строки 78; перенос формулировки `LAW-29.boundary` из `4ff1954e`; полная колляция PDF Chou; live-приём после релиза.
- **Work performed by another agent (чужая работа — не присваивается):** реализация и последующие исправления PR #2451 (`d155ef2de`, `c43c397cd`, `c375fa0fc`, `8c9c135b8`, `b2531df06`), PR #2453 (`86d036cc`), PR #2455 (`642b615fe`), исследовательские документы PR #2409, ранняя правка Diotrophes `a4ce6f16`, коммит владельца `4ff1954e`, а также находки других слотов в AuditRepo (#612 по карточке Грина в части II, #607 F4 по `books.json`), учтённые для дедупликации.
