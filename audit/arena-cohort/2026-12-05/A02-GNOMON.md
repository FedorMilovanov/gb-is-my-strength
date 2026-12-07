# [A02 GNOMON] Отчёт по слоту ATLAS RESEARCH — аудит PR `#2445`, `/karty/avraam/` и companion-фикс общего реестра археологических источников

> **Cohort:** `2026-12-05`
> **Canonical path:** `audit/arena-cohort/2026-12-05/A02-GNOMON.md`
> **Only authorized repository:** `FedorMilovanov/gb-is-my-strength`
> **Proof boundary:** Исследовательские выводы по исходникам — `verified-source`; детерминированные локальные контракты и ESM-проекция — `verified-artifact`; GitHub Actions CI на коммите реализации `27685aaf91c8a25041ebb87b9409901dd379ab66` (`10/10 success`, включая Playwright `chromium`/`webkit`/`firefox` в `Map Archaeology Projection`) — `verified-browser` (direct projection lifecycle, историческое доказательство только для того SHA). Полный live-деплой `gospod-bog.ru` (`verified-live`) и полная продакшн-публикация **не заявляются**.

---

## A. Identity and ownership

- **Agent slot:** `A02 — ATLAS RESEARCH`
- **Call sign:** `GNOMON` *(уникальность подтверждена: без совпадений с историческими позывными)*
- **Assigned specialization:** Библейско-историческая, хронологическая (MT / LXX / SP / Синодальный перевод / Дж. Ашшер / ранний и поздний Исход), историко-географическая и источниковедческая верификация библейского атласа; разведение слоёв (*текст Писания ≠ историческая традиция ≠ археологическая гипотеза ≠ богословско-хронологическая модель*), полнотекстовая сверка первоисточников и трассировка SSOT → runtime-проекций.
- **Actual repository:** `FedorMilovanov/gb-is-my-strength` (`https://github.com/FedorMilovanov/gb-is-my-strength`)
- **Actual branch:** `arena/dea84470-gb-is-my-strength` *(платформенная ветка сессии; явно разрешена `scripts/guard-shared-files.js:61`)*
- **PR number and URL:** Draft PR **`#2458`** — https://github.com/FedorMilovanov/gb-is-my-strength/pull/2458
- **Base SHA:**
  - База ветки (локальный checkout и `main` на старте аудита): `132dcbbeae7bf5d3182d69a8594bd897cca673f6` (`2026-12-05T15:08:59Z`)
  - Актуальный `origin/main` на момент обновления отчёта: `3f8f9d9d091c2ecb4b19b3f9bef77004a14c74bb` (`2026-12-05T20:37:40Z`, +2 несвязанных коммита: `#2455` `642b615f` и `#2438` `3f8f9d9d`, **0 общих файлов**)
- **Primary audited external-lane anchors (read-only):**
  - Product Draft PR **`#2445`** (`lane/maps-avraam-chronology-20261205`): base `80421c9685a99b6d9c76d5e9f8cf844ba1271a9c` → head `ceb11aff8dc929cc2943c23d8323862de0b4cd71` (`github-actions[bot]`, `2026-12-05T07:24:52Z`, `4` ahead / `6` behind `main` `3f8f9d9d`, `0` executed check-runs, `34` комментариев на `2026-12-06T01:15Z`, вкл. read-only разбор `A02` `#7444964274` и независимые подтверждения `W178` `#7445032827`, `W184` `#7445335037`, `W190` `#7445410276`, `W195–W197`, `W214`, `W221`, `W225`)
  - `FedorMilovanov/Research` `main`: `a6a6d2fb055557e3d0c4ada0ceffd55bed95b0c2` (`GEO-DOSSIER-ur.md` идентичен `e0b98f1..main`)
- **Final head SHA:**
  - Коммит реализации и контрактного теста: `27685aaf91c8a25041ebb87b9409901dd379ab66` (`10/10 PASS`, прежний SHA)
  - Первичный коммит отчёта: `ab76cb7b7d3fd52523f95ef50f4c690e310ddd58`
  - Коммит `69ea15fbcd5a7f92b3bb3fd24fe4d747f2aa1340` — гигиена отчёта: удалены хвостовые пробелы и публичное значение поля аренды из текущего файла (`9/10 PASS`, 1 историческое ложное срабатывание на `ab76cb7b`, прежний SHA)
  - Коммит `82909d4154730b424fce3d82f5fbaef66534f5a8` — узкая диспозиция двух исторических fingerprint в `.gitleaksignore` по `docs/LANE_LOCK_POLICY.md § 3` и `#7445092646` (**`10/10` workflow `PASS`**, прежний SHA)
  - Коммит `a1c37bbbf076ece0e0a6cd2abfb3ff56fbe41dfb` — проход 1 кампании `SUPER MAX` (`bm-papyrus-anastasi-v` `Y_EA10244-2` → `Y_EA10244-8`, `brooklyn-elephantine-marriage` `objects/3488.` → `objects/3488`, `arj-abraham-chronology` `identifiers`, проверки URL-гигиены в `map-archaeology-source-registry-audit.js`, закрытие `W186`/`W187`/`W192`/`W212`, `W180`, `W205`; **`10/10` workflow `PASS`**, все `attempt=1`, receipt `#7449434625`, прежний SHA)
  - Коммит `c827ae3b942cbdba7d295860da1c13d56c8ea436` — проход 2 кампании `SUPER MAX` (**`10/10` workflow `PASS`**, все `attempt=1`, receipt `#7450087868`, прежний SHA): исправлены 2 неверных года публикации (`iaa-tel-sheva-chalcolithic`: *‘Atiqot* 87 `2017` → **`2016`**, DOI `10.70967/2948-040X.1772`; `sapienza-jericho-urban-diversity`: 12th ICAANE `2022` → **`2023`**, DOI `10.13173/9783447119030.399`), уточнён охват хроники `bm-babylonian-chronicle-21946` (ABC 5: `605–594 BCE`, копия `550–400 BCE`), добавлены стратиграфические пояснения к 3 поздним отчётам IAA (`id=27693`, `26486`, `26636` — британский мандат / поздняя Византия, не бронзовый век), внесены проверенные DOI/ISBN ещё для 5 `high`-источников (`sapienza-jericho-2019-2023`, `harran-plain-survey-2021`, `biu-gath-final-report`, `hu-qeiyafa-vol1`, `hu-qeiyafa-vol2`) и добавлены 6 регрессионных проверок.
  - Коммит `abd8d9445be10180299e8e6a9282fd81e83d212e` — проход 3 кампании `SUPER MAX` (**`10/10` workflow `PASS`**, все `attempt=1`, receipt `#7451410157`, прежний SHA): исправлен 16-летний сдвиг года/тома `bm-kenyon-jericho-publication` (`BIB11226`: `1981` → **`1965`**, т. II *The Tombs Excavated in 1955–8*, а не т. III 1981), исправлен анахроничный `subjectDate` рельефа Лахиша `bm-lachish-relief` (`W_1856-0909-14_7` / `BM 124911`: `-710..-690` → **`-700..-692`**), расширен `subjectDate` налогового списка Элефантины `elephantine-yaho-tax-list` (`o=306605` / `Pap. Berlin P. 13488A+B` / `TAD C3.15` / `Cowley 22`: `-425..-415` → **`-419..-400`**), добавлено стратиграфическое пояснение к `egypt-sinai-fortifications` (Телль Абу-Сайфи — птолемеевская и римская крепости + недатированный ров), внесены музейные/каталожные ID (`BM 90920`/`124911`/`91032`/`114789`, `TAD A4.7`/`P. 13495`, *HA-ESI* `ISSN 0334-1607`, DOI `10.69704/jhaesi.116.2004.26089`, разрешения IAA, WiBiLex `stichwort`) и 5 регрессионных проверок.
  - Коммит `db57235f5fdf1eb3ccdd45f4cb4df9715ec5ba9d` — проход 4 кампании `SUPER MAX` (**`10/10` workflow `PASS`**, все `attempt=1`, receipt `#7452574565`, прежний SHA): заменена недоступная ссылка `sapienza-jericho-project` → `dipantichita.web.uniroma1.it/en/tell-es-sultangerico`, исправлен `subjectDate` `louvre-mesha-stele` (`-842..-805`, `AO 5066`, `KAI 181`), проставлен год `unesco-canaanite-city-states` (`2026`, Tentative List `6949`), закрыты `7/7` стратиграфические заметки IAA по Беэр-Шеве (`id=26647`/`24835`/`2233`), `emptyIds` `35 → 29`, добавлены 4 проверки и уточнены 5 SSOT-файлов `data/atlas/` (`persons/{cyrus2,esarhaddon}.json`, `events/{belshazzar-feast,samaria-fall,akedah}.json`).
  - Текущий коммит (проход 5 кампании `SUPER MAX` — прямой потомок `db57235f`): уточнён `subjectDate` таблички Невусарсекима `bm-nebusarsekim-tablet` (`BM 114789` / `1920,1213.81`: с общего 43-летнего диапазона правления `-605..-562` на точную дату колофона `18.XI.10` Навуходоносора II **`-595..-594`**, ср. M. Jursa, *NABU* 2008/5 — нач. `594 BCE`), добавлены `registration` и пояснение к `bm-cyrus-cylinder-object` (`1880,0617.1941`, не упоминает Иудею/Иерусалим напрямую) и `bm-babylonian-chronicle-21946` (`1896,0409.51`), заполнены `identifiers` ещё для 7 ранее пустых записей (`emptyIds`: `29` → **`22`**, в т.ч. `pcma-retaba-pam23` `ISSN 1234-5415` / `eISSN 2083-537X`, `arj-volume-5` `ISSN 1937-9056`, `oeai-forschungen-ephesos`, `oeai-ephesos-branch`, `pcma-retaba-2011`, `hu-qeiyafa-project`, `mari-official-overview`), добавлены 3 регрессионные проверки и валидация формата `eissn`; в `data/atlas/` (0 пересечений) выправлены 10 незанятых SSOT-файлов (`persons/{shalmaneser5,sargon2}.json`, `periods/{judah-alone,exodus-conquest}.json`, `events/{jehu-tribute,covenant-pieces}.json`, `places/{mari,paran,resen,plains-moab}.json`), что дало **`123/123` строгое соответствие `place.schema.json` (`additionalProperties: false`)**. Точный 40-символьный SHA фиксируется в `git log -1` и квитанции PR `#2458`.
- **Authorship / contributions:** Вся исследовательская работа, полнотекстовые проверки первоисточников, 27 новых находок (`GNOMON-A02-01`..`27`), 12 отрицательных результатов, правки коммита `27685aaf` и настоящий отчёт выполнены самостоятельно `GNOMON`. Ранее опубликованные замечания других участников на PR `#2445` и `#2458` (`W01`, `W05`, `W25`, `W32`, `W38`, `W41`/`W70`, `W77`, `W83`, `W84`, `W140`, `W154`, `W170`, `W172`/`W174`, `W178`) явно отделены и атрибутированы в разделе C.5, E.1 и F.

---

## B. Assignment and actual work

### B.1. Назначенная задача
Слот **`A02 — ATLAS RESEARCH`** (основной объект: Product PR `#2445`, `lane/maps-avraam-chronology-20261205`):
- хронология Авраама;
- Ур Халдейский и географические альтернативы;
- маршрутные утверждения и соответствие тексту Писания;
- источники и их точные локаторы;
- границы между текстом Писания, историческими свидетельствами и гипотезами;
- отдельная оценка надёжности цитируемых источников без смешения богословия, исторической реконструкции и археологической интерпретации.

### B.2. Что лично исследовано (два прохода)
1. **Политики и владение GB:** `AGENTS.md`, `AGENTS-REFERENCE.md`, `docs/WORK_MODES.md`, `docs/LANE_LOCK_POLICY.md`, `docs/AGENT_PUSH_MODEL.md`, `docs/ATLAS-CONTRACT-2026-07-10.md`, `docs/EDITORIAL-SOURCE-POLICY.md`; списки файлов всех открытых PR (`#2402`–`#2454` + когортные `#2456`, `#2457`, `#2459`).
2. **PR `#2445` целиком:** diff (516 строк, `+208/-46`, 3 файла), все 4 коммита (`0609ceac`, `d25d8865`, `734dbc69`, `ceb11aff`), per-SHA Actions runs (включая `run 47489080713` — `Scripture Occurrence Index Contract`), все 13 комментариев (`W01`–`W154`), `GB_WRITER_LEASE_V1`.
3. **`karty/avraam/route.json` целиком (`132dcbbe` 2800 строк и `ceb11aff` 2806 строк):** все 22 `places`, 7 `ctx`, 3 `verified_waypoints`, 46 `scientific_variants`, 8 `stages`, 5 `stories`, `timeline`, `route_via`, `yec_position`, `meta.stats`, все `photos[]` (URL, даты, лицензии, кредиты), полный Unicode-скан, проверка HTML-сущностей, детектор обрывов/склеек слов и дублей, Haversine-расчёт расстояний.
4. **Исчерпывающий quote-safe аудит всех 53 блоков `div.verse`** против полного 66-книжного Синодального JSON (`data/bible/public-domain-russyn.json`; также проверены `data/bible/books.json` и `data/bible/kassian/luki.json`).
5. **`src/components/karty/avraam/AvraamMap.astro` (`ceb11aff`, 152 строки)** и diff `data/scripture-search-index.json` (`+165/-9`).
6. **Смежные SSOT и runtime-проекция:** `karty/_data/archaeology-source-registry.json`, `karty/_data/archaeology-source-provenance.json`, `src/lib/karty/map-archaeology-projection.mjs` (`buildMapArchaeologyProjection('avraam')`), `MapArchaeologyProjectionBootstrap.astro`, `MapRuntimeFallback.astro`, `karty/_engine/map-engine.js`, `data/genealogy/v2/chronology.json`, `data/atlas/{events,periods,places}/*.json`, `data/atlas/openbible-mapping.json`, `karty/ishod/route.json` (`L100–126, 672–712`), `karty/nachalo/route.json` (`L241–276`), `karty/avraam/index.html` (`170 838` Б, `2392` строк), `docs/ABRAHAM-ARCHAEOLOGY-RESEARCH-2026-06-13.md` (`256` строк) & `2026-07-12-ADDENDUM.md` (`88` строк), `docs/MAPS-RD-MASTERPLAN-2026.md:752`, `docs/EXODUS-ARCHAEOLOGY-RESEARCH-2026.md:19`.
7. **Досье `Research/БИБЛЕЙСКИЙ АТЛАС/`:** `00_CURRENT_AUTHORITY_2026-08-02.md`, `README.md`, `GEO-DOSSIER-ur.md` (`e0b98f1` и `main`), `GEO-DOSSIER-sodom.md`, `GEO-DOSSIER-kadesh-barnea.md`.
8. **Внешние первоисточники и каталоги:** M. McClellan 2012 (*ARJ* 5:141–150, полный текст), J. Ussher *Annals* §§ 59–71 (StudyLight), J. B. Payne *ZPEB* 1 (1975):829–845 (BibleGateway), BYU Studies 61:4 / BYU RSC, C. H. Gordon 1958 (*JNES* 17:28–31), W. T. Pitard 1986 (*BASOR* 264), P. Anastasi VI, *Story of Sinuhe*, Маймонид *Guide* III:29, Mader/Magen, L. Ritmeyer, D. P. Livingston 1970 (*WTJ*), E. Stone & P. Zimansky (Ур), E. Oren et al. 1996 / Mnamon (Тель-Харор), M. Boslough & A. Bruno 2025 (*Sci. Rep.* 15:13869) и ретракция (*Sci. Rep.* 15:14291), OpenBible `ur-1`, Wikidata `Q5373099`, каталоги Library of Congress (`matpc.01946`, `matpc.22876`), Wikimedia Commons (`Ein Qedeis`).

### B.3. Что реализовано и исправлено (Draft PR `#2458`)
Выполнен **минимальный непересекающийся companion-фикс (`+10 / -4`)** для доказанного дефекта в общем реестре археологических источников, который PR `#2445` прямо исключил из своей области (*«No runtime, publication flags, coordinates, shared data or other map changes»*):
- **`karty/_data/archaeology-source-registry.json` (`+3 / -3`):**
  - `avraam-chronology-yec` (`L1832`, `L1840` — единственный `mapCard`, проецируемый `MapArchaeologyProjectionBootstrap.astro` на `/karty/avraam/`): исправлены одно-`ш` написание `«Ашера»` и ложная атрибуция `2166 до Р. Х.` Дж. Ашшеру; явно разведены консервативная модель раннего Исхода по MT (`1446 + 430 + 215 + 75 = 2166 до н. э.`), Синодальное/LXX/СП чтение `Исх 12:40` (`~1951 до н. э.` при Исходе `1446`) и хронология Ашшера (*Annals of the World*, 1650/1658; `§ 64` по изд. Pierce, 2003: рождение Аврама `~1996`, Исход `~1491`).
  - `arj-abraham-chronology` (`L68`): уточнено `note` по полному тексту M. McClellan (2012, *ARJ* 5:141–150) — статья защищает раннединастическую синхронизацию (II–VI дин. Египта, Дворец G Эблы), отвергает Ур III / Среднее царство и не рассматривает Урфу, раскопки Вулли или Деян 7:2.
- **`data/atlas/openbible-mapping.json` (`+1 / -1`):**
  - `ur` (`L71`): метка `консенсус` заменена на `основная локализация` с указанием относительных весов OpenBible `ur-1` (`703` vs `53` для Урфы) и сохраняющейся неопределённости (согласовано с `Research/GEO-DOSSIER-ur.md`).
- **`scripts/map-archaeology-projection-contract-test.mjs` (`+6 / -0`):**
  - Добавлена детерминированная регрессионная проверка на `avraam-chronology-yec` в `buildMapArchaeologyProjection('avraam', ...)`: наличие `2166` и `1996`, запрет атрибуции `2166` Ашшеру и запрет одно-`ш` опечатки `Ашер*` (с корректными кириллическими границами слов `[^А-Яа-яЁё]`).
- **`audit/arena-cohort/2026-12-05/A02-GNOMON.md`:** настоящий постоянный отчёт в каноническом пути когорты.

### B.4. Точные пути изменённых файлов и коммиты
1. `27685aaf91c8a25041ebb87b9409901dd379ab66` — `fix(atlas): distinguish Abraham 2166 BC from Ussher in shared archaeology registry`
   - `karty/_data/archaeology-source-registry.json`
   - `data/atlas/openbible-mapping.json`
   - `scripts/map-archaeology-projection-contract-test.mjs` *(содержит 6 регрессионных проверок по хронологии Авраама; далее в этом lane не меняется)*
2. `ab76cb7b7d3fd52523f95ef50f4c690e310ddd58` — `docs(audit): add persistent A02 GNOMON cohort report (2026-12-05)` *(первичная публикация отчёта)*
   - `audit/arena-cohort/2026-12-05/A02-GNOMON.md`
3. `69ea15fbcd5a7f92b3bb3fd24fe4d747f2aa1340` — `docs(audit): remove trailing whitespace and lease token from A02 report` *(удалены хвостовые пробелы в строках 3–5 и значение публичного `ownerToken` в текущем файле)*
   - `audit/arena-cohort/2026-12-05/A02-GNOMON.md`
4. `82909d4154730b424fce3d82f5fbaef66534f5a8` — `security(audit): classify two historical PR #2445 lease ownerToken false positives`: добавлены **только 2 точных исторических fingerprint** в `.gitleaksignore` (строки 72 и 238 коммита `ab76cb7b`, правило `generic-api-key`) со ссылкой на `docs/LANE_LOCK_POLICY.md § 3` (строки 62–89); история сохранена без `force-push`, `generic-api-key` и сканирование диапазона PR (`27685aaf^..HEAD`) остаются полностью активными (**`10/10` workflow `PASS`**).
   - `.gitleaksignore` *(далее не меняется)*
   - `audit/arena-cohort/2026-12-05/A02-GNOMON.md`
5. `a1c37bbbf076ece0e0a6cd2abfb3ff56fbe41dfb` — `fix(atlas): refine primary source locators in archaeology registry and close W186/W192 report notes`: исправлены `bm-papyrus-anastasi-v` (`Y_EA10244-2` → `Y_EA10244-8`, стб. `19.2–19.8`, `c. 1200 BCE`), `brooklyn-elephantine-marriage` (`objects/3488.` → `objects/3488`), `arj-abraham-chronology` (`identifiers` McClellan 2012, *ARJ* 5:141–150), добавлены проверки URL-гигиены и идентификаторов в `scripts/map-archaeology-source-registry-audit.js`, закрыты замечания `W186`/`W187`/`W192`/`W212`, `W180`, `W205` (**`10/10` workflow `PASS`**, receipt `#7449434625`).
6. Текущий коммит (проход 2 кампании `SUPER MAX`, те же 4 файла, 0 новых файлов, 0 коллизий со всеми 26 открытыми PR, вкл. `#2466`): исправлены годы публикации `iaa-tel-sheva-chalcolithic` (`2017` → **`2016`**, DOI `10.70967/2948-040X.1772`) и `sapienza-jericho-urban-diversity` (`2022` → **`2023`**, DOI `10.13173/9783447119030.399`), уточнена хроника `bm-babylonian-chronicle-21946` (`605–594 BCE`, копия `550–400 BCE`), добавлены стратиграфические примечания для 3 поздних спасательных отчётов IAA на `/karty/avraam/` (`iaa-beersheba-hadassah-2025`, `iaa-beersheba-trumpeldor-2024`, `iaa-tel-sheva-2025`), добавлены проверенные DOI/ISBN (`sapienza-jericho-2019-2023`, `harran-plain-survey-2021`, `biu-gath-final-report`, `hu-qeiyafa-vol1`, `hu-qeiyafa-vol2`) и расширены регрессионные проверки в `scripts/map-archaeology-source-registry-audit.js` (общий тест `map-archaeology-projection-contract-test.mjs` по `W174` не изменялся).
   - `karty/_data/archaeology-source-registry.json`
   - `karty/_data/archaeology-source-provenance.json`
   - `scripts/map-archaeology-source-registry-audit.js`
   - `audit/arena-cohort/2026-12-05/A02-GNOMON.md`

### B.5. Что намеренно оставлено без изменений и почему
- **`karty/avraam/route.json`, `src/components/karty/avraam/AvraamMap.astro`, `data/scripture-search-index.json`:** принадлежат активному Draft PR **`#2445`** (`lane/maps-avraam-chronology-20261205`, действующий блокер записи `GB_WRITER_LEASE_V1`). Согласно `docs/LANE_LOCK_POLICY.md § 3` (строка 83), `ownerToken` является публичным непрозрачным идентификатором конкурентного доступа, а **не секретом и не учётными данными**; его значение опущено из актуального текста отчёта во избежание шума сканера, при этом ротация или отзыв активного lease PR `#2445` **не требуются**. Правка файлов без передачи владения нарушила бы `docs/LANE_LOCK_POLICY.md § 3` и сломала бы `Shared Files Guard`.
- **`karty/_engine/map-engine.js`, `MapRuntimeFallback.astro`, `IshodMap.astro`:** принадлежат активному Draft PR **`#2454`**. Текущего файлового пересечения между `#2458` и `#2454` **нет** (подтверждено по `pulls/2454/files` и поправкой `W174`): `#2458` — единственный открытый PR, изменяющий `scripts/map-archaeology-projection-contract-test.mjs`. Будущая координационная зависимость возникнет, если `#2454` добавит этот тест для обновления pin `v0.60` → `v0.61.0`: при объединении необходимо сохранить 6 проверок проекции хронологии Авраама из `#2458`; со стороны `#2458` дополнительных правок этого теста без согласования не вносится.
- **`data/atlas/coordinate-spaces.json`, `scripts/atlas-*.js`:** принадлежат PR **`#2448`**.
- **`AGENTS-REFERENCE.md`, `docs/atlas/README.md`:** принадлежат PR **`#2446`**.
- **Когортные файлы PR `#2456` (`A05-BASALISK.md`), `#2457` (`A10-SYSTEM-RELEASE-2026-12-05.md`), `#2459` (`scripture-occurrence-index-contract.mjs`):** чужие lane, не затрагивались.
- **`karty/ishod/route.json`, `data/genealogy/v2/chronology.json`, `data/atlas/events/covenant-pieces.json`, `data/atlas/places/*.json`, `docs/ABRAHAM-ARCHAEOLOGY-RESEARCH-2026-06-13.md`, `karty/avraam/index.html`:** отложены в отдельные P2-lane, чтобы удержать PR `#2458` компактным, атомарным и без произвольных правок датированных документов.

---

## C. Engineering and research quality

### C.1. Системные корневые причины (`RC-1` .. `RC-5`)
1. **`RC-1` (слепая зона валидатора маршрутов):** `scripts/validate-map-routes.js` (`exit 0`) проверяет JSON-схему, но не ловит склейки стихов Писания (`Быт 19:24 + 13:2`), обрывы слов (`в городения`, `бронзовыйодцев`), утечки CJK-символов (`河`), хотлинки изображений с водяными знаками (`_wm.jpg`), пустые `sources` (`35/46` `scientific_variants`) и завышенные `meta.stats` (`230+` vs `53`).
2. **`RC-2` (фрагментация SSOT — 6 копий хронологии/статусов):** `route.json`, `AvraamMap.astro`, `archaeology-source-registry.json`, `data/atlas/**`, `data/genealogy/v2/chronology.json` и `Research/GEO-DOSSIER-*.md` не связаны единым источником; точечный PR оставил рассинхронизированными 4 контура и одно-`ш` `«Ашера»`.
3. **`RC-3` (сниппетное цитирование без чтения первоисточника):** нарушение цепочки `docs/EDITORIAL-SOURCE-POLICY.md § 6.1` породило инверсию тезисов `McClellan 2012` и `Payne / ZPEB 1975`, анахронизм `Gordon 1958 → Эбла`, ошибки `Anastasi VI`, *Синухе*, `Маймонида`, `Pitard / Apum`, `Саруги/Тиль-Тураххи` и немаркированную литературу СПД (`Olishem`).
4. **`RC-4` (смешение эпистемических слоёв):** в одних полях объединяются текст Писания, поздняя традиция, YEC-хронология и стандартная археологическая периодизация (`~2091` + `XII–XIV дин.`, `Моисей` + топонимы `X–IX вв.`, `Гёбекли-Тепе ~9500 до н. э.` без оговорки о шкале).
5. **`RC-5` (блокировка bot-CI):** автофикс-коммит `ceb11aff` от `github-actions[bot]` оставил все 23 workflow на PR `#2445` в статусе `action_required`.

### C.2. Полный реестр новых доказанных находок (`GNOMON-A02-01` .. `GNOMON-A02-27`)

| ID | Impact | Статус | Файл / локатор (`ceb11aff` / `132dcbbe`) | Ожидаемое vs фактическое (механизм / первоисточник) | Класс |
|---|---|---|---|---|---|
| `GNOMON-A02-01` | **critical** | Reported (`#2445`) | `karty/avraam/route.json:590` (`egypt.bible_extra`) | В кавычки **`БЫТИЕ 13:2`** вклеена часть **`Быт 19:24`** (*«И пролил дождём серу и огонь… и был Аврам очень богат…»*). Синод. `GEN 13:2`: *«И был Аврам очень богат скотом, и серебром, и золотом.»* Нарушение `EDITORIAL-SOURCE-POLICY.md § 5.2, § 6`. | `verified-source` |
| `GNOMON-A02-02` | **high** | **FIXED in `#2458`** | `karty/_data/archaeology-source-registry.json:1832, 1840` | Одно-`ш` **`«Ашера»`** + `2166` пропущено PR `#2445` и **попадало в runtime-проекцию** `#map-archaeology-projection` на `/karty/avraam/` (`avraam-chronology-yec`, единственный `mapCard` карты). | `verified-source` + `verified-artifact` |
| `GNOMON-A02-03` | **high** | Реестр **FIXED in `#2458`**; `route.json` reported | `route.json:249` (`ur.arch`) | Ссылка на `Исх 12:40` как на «430 лет в Египте» — чтение **MT**, противоречащее **Синодальному тексту сайта** (`EXO 12:40`, LXX/СП: *Египет и Ханаан*). Для Ашшера (`1996`) опущена **45-летняя дельта Исхода** (`1491` vs `1446`) и указание, что нумерация `§ 64` принадлежит изд. Pierce (2003). | `verified-source` |
| `GNOMON-A02-04` | **high** | `note` **FIXED in `#2458`**; `route.json` reported | `route.json:322, 2069`; `registry:52, 68, 1835` | `urfa.dispute:322` приписывает M. McClellan (2012, *ARJ* 5:141–150) тезис об Урфе, Вулли и Деян 7:2. Полнотекстовое чтение доказало: этих упоминаний **нет**; автор сдвигает Авраама в **Раннединастический период / II–VI дин. Египта / Дворец G Эблы**, прямо отвергая Ур III / Среднее царство. | `verified-source` |
| `GNOMON-A02-05` | **high** | Reported (`#2445`) | `route.json:2073` (`yec_position.sources`) | Безымянная `Encyclopedia of the Bible § IV.A` (BibleGateway) — перепечатка статьи **J. Barton Payne**, *ZPEB* 1 (1975):829–845. Выведя `2166` по MT, сам Payne **предпочитает `1843`/`2133 до н. э.`** (LXX/СП) и отвергает YEC `~6000` (Адам `10–15 тыс. до н. э.`). На странице битые автоссылки (`Acts 12:11`). | `verified-source` |
| `GNOMON-A02-06` | **high** | Reported (`#2445`/`#2454`) | `src/components/karty/avraam/AvraamMap.astro:79–94` | 14 пунктов без URL/годов/локаторов; немаркированная апологетика СПД (мормонов): *BYU Studies* 61:4 (`Olishem` — неканонический топоним из мормонской *Книги Авраама* 1:10) и *BYU RSC* (J. Gee), плюс `UASV`, блог *Times of Israel*, `BibleCartoons`. | `verified-source` |
| `GNOMON-A02-07` | **high** | Reported (`#2445`) | `route.json:689, 1066, 769` | Обрывы-склейки слов: `в городения` (`dan.arch:689`), `не бронзовыйодцев.` (`beersheba.arch:1066`), дубль `восток восток` (`hovah.lex:769`). | `verified-source` |
| `GNOMON-A02-08` | **high** | Reported (`#2445`) | `route.json:590` (`egypt.bible_extra`) | Папирус Анастаси VI (стр. 51–57) отнесён к **XIII дин.** и «дельте Птах»; фактически **XIX дин.** (Сети II / крепость Мернептаха, ~1200 до н. э., ошибка ~550 лет), водоёмы **Пер-Атума (Пифом)**. В *Синухе* (B 29–30, `rnpt gs`) — **1.5 года в Кедеме**, не *«год и 4 мес. в Азии»*. | `verified-source` |
| `GNOMON-A02-09` | **high** | Reported (`#2445`) | `route.json:2144–2146` (`sv.urfa[0]`) | Статья C. H. Gordon, *JNES* 17 (**1958**):28–31 привязана к табличкам **Эблы** (открыты в **1974–75**, на 16 лет позже). В 1958 г. Гордон разбирал угаритскую табличку RS 17.130 (*Ura* в Киликии). | `verified-source` |
| `GNOMON-A02-10` | **high** | Reported (`#2445`) | `route.json:851, 853, 929, 2065, 2295` | Конфликт с `Research/GEO-DOSSIER-sodom.md`: `Nature 2021` (реально *Scientific Reports*; ретракция `15:14291`, `doi:10.1038/s41598-025-99265-5`), `ОТВЕРГНУТ`; `Соф 2:9` переадресовано Содому вместо **Моава и Аммона**; `Иез 16:46` закавычен глосс *«к югу»* (Синод. *«вправо»*); `AiG 2022/2025` vs `2017` в реестре (`L32`). | `verified-source` |
| `GNOMON-A02-11` | **medium** | Reported (`#2445`) | `route.json:251` (`ur.dispute`) | Маймонид (*Путеводитель растерянных* III:29) помещает воспитание Авраама в **Куту** (ср. *Бава Батра* 91a), а не в Урфу. | `verified-source` |
| `GNOMON-A02-12` | **medium** | Reported (`#2445`) | `route.json:250, 251, 302, 352, 538, 653, 793, 1618, 2130` | Серия фактических ошибок: Эдесса (от македонской столицы Селевком I ~303 до н. э.) / турецк. Урфа (`:302`); **Ричард** → **Лин (Leen)** Ритмайер (`:793`); **Орн/Мазар** → **А. Э. Мадер (1926–28) / И. Маген (1984–86)** (`:653`); Ливингстон **1970** (*WTJ* 33:20–44, *Ономастикон*/Нав 7–8, не **1994/Числа**, `:538`); Харран `~1950–VI в.` = **~1400 лет**, не `>3000` (`:352`); Хацор *«бронзовая (базальт)»* (`:1618`); аккад. *ūru*=крыша (`:250`); приоритет **Г. Роулинсона (1854/62)** перед Вулли (`:2130`); Деян 7:2 *Μεσοποταμία* покрывает в LXX и Верхнюю Месопотамию (`:251`). | `verified-source` |
| `GNOMON-A02-13` | **medium** | Reported (`#2445`) | `route.json:689` vs `dan.dispute`; `249/251` vs `302/322`; `653` vs `662` | Внутренние противоречия: ворота Дана (~1750) при Аврааме vs после; Урфа–Харран `60` vs `44` км (Haversine `38.5`); Рамат эль-Халиль `~700 м` vs `3 км` (Haversine `3.26`). | `verified-source` |
| `GNOMON-A02-14` | **medium** | Reported (`#2445`) | `route.json:247, 410, 690, 794–795, 826–827, 872` | СП «Море» — **Быт 22:2**, не `12:6` (`:795`); смесь MT **`Пс 76:3`** (= Синод. **`75:3`**) и Синод. **`109:4`** (`:794`); в `div.verse` `Терах`/`Элиэзер`/`Авраам` и пересказ `Быт 18:23+25`. | `verified-source` |
| `GNOMON-A02-15` | **medium** | Reported (`#2445`) | `route.json:250` (`ur.he_deep`), `dan.he_deep` | Постмоисеевы `Касдим` (X–IX вв.) и `Дан` (Суд 18:29) приписаны Моисею как пояснения «для читателя его эпохи». | `verified-source` |
| `GNOMON-A02-16` | **medium** | Reported (separate lanes) | `ishod/route.json:107`; `genealogy/v2/chronology.json:31–34`; `docs/*` | `ishod:107` приписывает `~1447` Ашшеру; `chronology.json` даёт `1996/1921/1706` без двойной метки (разрыв 170 лет с Атласом); `ABRAHAM-ARCHAEOLOGY-RESEARCH-2026-06-13.md:87`, `MAPS-RD-MASTERPLAN-2026.md:752`, `EXODUS-ARCHAEOLOGY-RESEARCH-2026.md:19` приписывают `2166/1446` Ашшеру. | `verified-source` |
| `GNOMON-A02-17` | **medium** | `openbible-mapping:71` **FIXED in `#2458`**; остальное reported | `data/atlas/openbible-mapping.json:71`; `events/covenant-pieces.json`; `places/{ur,hammam,sodom,beersheba,salem-moriah}.json` | `openbible-mapping:71` метил `ur-1` как «консенсус» (исправлено); `covenant-pieces.json` хардкодит `-2081` для недатированной Быт 15; карточки `places/*` расходятся с `Research`-досье. | `verified-source` |
| `GNOMON-A02-18` | **medium** | Reported (`#2445`/`#2454`) | `route.json:849`, `stages[4,5,7]`, `stories[3,4]`; `AvraamMap.astro:58, 107, 111` | Недочищено PR `#2445`: `~75 км`, `318 воинов`, `sodom.story:849` `«с высот Хеврона»` (пропущено W01), `долины Сиддим` vs *kikkar*, лишние точки в `akeda`; `AvraamMap.astro`: `XII–XIV дин.` vs `~2091`, `У. Рост` (vs `Раст`), `амеу` (vs `аму`). | `verified-source` |
| `GNOMON-A02-19` | **low–med** | Reported (`#2445`) | `route.json:18`; `scientific_variants` | `meta.stats.arch_sources` заявляет `230+` ссылок в `2026-06-13.md` (шапка: `39`, факт: **`53`** уникальных URL — завышение 4.3×); **`35/46`** `scientific_variants` без `sources`. | `verified-source` |
| `GNOMON-A02-20` | **high** | Reported (`#2445`) | `route.json:412, 427, 433` (`damascus`) | *Apum* в письмах Мари (XVIII в.) — **северомесопотамский Apum** (район Телль-Лейлана), а не Дамаск (W. T. Pitard 1986, *BASOR* 264, `doi:10.2307/1357021`). Дамасский *ʾApum* — в египетских Текстах проклятий (Саккара, XVIII в.). *Dimašqa* в Эбле (XXIV в.) не подтверждено (Pitard 1987:9); первое бесспорное упоминание — Тутмос III (XV в.). | `verified-source` |
| `GNOMON-A02-21` | **high** | Reported (`#2445`) | `route.json:352` (`harran.arch`) | В архивах Мари (XVIII в.) засвидетельствован только **`Naḫur`**. **`Til-(ša-)turāḫi`** (анналы Салманасара III, 853 до н. э., Курхский монолит ii 78–81) и **`Sarūgi`** известны из **новоассирийских** текстов (~900 лет позже). | `verified-source` |
| `GNOMON-A02-22` | **high** | Reported (`#2445`) | `route.json:270, 484, 590, 623, 814, 958, 1065` | Полный аудит 53 `div.verse`: закавыченный пересказ **`ИОАННА 4:6`** (*«Есть в Самарии колодезь Иакова…»* vs Синод. *«Там был колодезь Иаковлев.»*); пропуски в `ACT 7:2` (*славы*) и `NEH 9:7` (*Сам*, *нарёк* vs *дал*); одинокий `GEN 16:13` в карточке Египта; `Быблоса`→`Библа`; немаркированные замены Синод. текста (`Цоар`/`Сигор`, `Беэр-Шева`+`тамариск`/`Вирсавия`+`рощу`, `Кадешем`/`Кадесом`, `Бередом`/`Баредом`, `Ефрона`, `царь Салима`). | `verified-source` |
| `GNOMON-A02-23` | **high** | Reported (`#2445`) | `route.json:427, 464, 578, 1006, 1203` | **Китайский иероглиф `河` (`U+6CB3`)** + опечатка **`карваны`** в `damascus.photos[1].alt:427` (`Оазис Гута (河 Барада)…`). Плюс 4 утечки внутренних каталожных заметок `BiblePlaces Pictorial Library` в пользовательские тексты (`gerar.arch:1006`, `shechem.arch:464`, `egypt.photos[0].alt:578`, `shur.dispute:1203`). | `verified-source` |
| `GNOMON-A02-24` | **high** | Reported (`#2445`) | `route.json:262–263, 318, 476–477, 636–637, 644–645, 802, 860, 917, 1022, 1124–1136, 1248–1253` | Hotlink коммерческого файла **с водяным знаком** `ritmeyer.com/.../il_mamre_d01_wm.jpg`; слайд Matson `LOC matpc.22876` (**1950–1977**, `mpc2010000254`) подписан **`МАМРЕ · СЕЙЧАС (2010)`** и `CC BY-SA`; сканы NLI **1954 г.** (`Ein Qedeis`) подписаны `НЫНЕ`, `LOC Matson` и `Эйн эль-Кудейрат`; `PikiWiki` (*roman*) → `NPAPH`; некорректный гибрид `CC BY-SA / BiblePlaces Negev heritage`; `Nubian Ibex` (дикие горные козлы) → `СТАДА В НЕГЕВЕ`; повторы `Ричарда Ритмайера` / `Nature 2021` / `Гёбекли-Тепе (~9500)` без указания шкалы / соляной диапир. | `verified-source` |
| `GNOMON-A02-25` | **medium** | Reported (`#2445`) | `route.json:464, 485, 1006, 1141, 1190, 1256, 1531, 2295` | `письме Ху-Себека` → **погребальная стела** (Абидос, ~1850 до н. э.); мигдаль Сихема построен ~1650 (~440 лет после `~2091`), Телль-Балата — Наблус (Западный берег); раскопщики Сихема (`Олбрайт/Врезен/Коул` vs Зеллин/Райт/Тумбс/Кэмпбелл); `ctx[1]:1531` `Авам-рам` → `Абам-рам` (Дильбат, не Мари); `gerar.arch:1006` стены `10 м` (реконструкция) и минойский черепок `~1600` (~460 лет после `~2066`, спорное письмо); нет **Петры** в `kadesh` (вопреки `GEO-DOSSIER-kadesh-barnea.md:27`); `«Казд»` не подтверждено; `lahairoi.dispute:1256` `оба в Негеве` → **Северный Синай (Египет)**; `Эль-Рахат` → `Эль-Раха`; `sv.hammam[1]:2295` `rejected`. | `verified-source` |
| `GNOMON-A02-26` | **medium** | Reported (`#2445` CI; уточн. по `W186`/`W187`/`W192`/`W212`) | `run 47489080713`, `scripts/build-scripture-occurrence-index.mjs`, `scripts/scripture-occurrence-index-contract.mjs`, `scripture-search-index.json` | Механизм сбоя `734dbc69`: упал `Validate source-owned deterministic index`; autofix запушил `ceb11aff` от `github-actions[bot]` → `0` check-runs (`23 × action_required`). **Точный охват индексатора (`build-scripture-occurrence-index.mjs`):** читает `SOURCE_EXTENSIONS = Set(['.astro', '.mdx', '.html'])` (L25), `data/search-manifest.json` (L24, L445, L505; `32` вхождения) и `karty/*/route.json → publication.hub_summary` через `addKartyHubPublicationOccurrences()` (L364–374, L424; `1` вхождение: `bytie:11–25`). **Пробел покрытия:** тело `route.json` (`bible`, `bible_extra`, `arch`, `dispute`, `timeline`) не сканируется, поэтому 5 ссылок (`ishod:12:40`, `3tsarstv:6:1`, `galatam:3:17`, `deyaniya:7:4`, `bytie:11:32`) отсутствуют в индексе (и в `132dcbbe`, и в `ceb11aff`). **Отдельное наблюдение (не дефект контракта):** 5 новых записей `ceb11aff` (`bytie:14:14–16`, `16:16`, `21:5`, `22`, `22:4`) происходят из `src/components/karty/avraam/AvraamMap.astro` (`sourceKind: "astro-source"`), а не из `route.json`; их `canonicalText: null` при `canonicalSource: null` прямо разрешён контрактом `scripture-occurrence-index-contract.mjs:290–298` (`1246` из `1394` ссылок в `ceb11aff`; для целой главы `bytie:22` текст запрещено домысливать, L294). Расширять покрытие `route.json` следует только через управляемый контракт видимого текста и dist/browser-свидетельство, не правя индекс вручную. | `verified-source` |
| `GNOMON-A02-27` | **low** | Reported (legacy) | `karty/avraam/index.html` (`170 838` Б) | Автономный legacy-файл дублирует опечатки `У. Рост` (1×) и `амеу` (1×). | `verified-source` |

### C.3. Арифметика хронологических моделей (разведение слоёв)

| Модель | Текстовая база `Исх 12:40` | Якорь Исхода | Вход в Ханаан (75 лет, Быт 12:4) | Рождение Аврама | Разница с `2166` |
|---|---|---|---|---|---|
| Консервативная модель Атласа (MT + ранний Исход) | **MT** (430 лет только в Египте) | `1446 до н. э.` (3 Цар 6:1) | `2091 до н. э.` (`1446+430+215`) | **`2166 до н. э.`** | `0` |
| Синод. / LXX / СП + ранний Исход `1446` | **LXX / СП / Синод.** (430 лет в Ханаане и Египте) | `1446 до н. э.` | `1876 до н. э.` (`1446+430`) | **`1951 до н. э.`** | `−215` лет |
| Дж. Ашшер (*Annals*, 1650/58; Pierce 2003, § 64) | **LXX / СП / Синод.** + Гал 3:17 (430 лет) | **`1491 до н. э.`** (`1012+479`) | `1921 до н. э.` (`1491+430`) | **`1996 до н. э.`** (Фарре 130) | `−170` лет (`−215 + 45`) |

### C.4. Отдельная оценка надёжности цитируемых источников

| Источник | Категория | Надёжность для заявленного тезиса | Вердикт |
|---|---|---|---|
| Синод. пер. (`data/bible/public-domain-russyn.json`) vs MT/LXX/SP | Первичный текст / перевод | Высокая при явном указании издания | В `Исх 12:40` Синод. ≠ MT; в `div.verse` сохранять дословность. |
| J. Ussher, *Annals* (1650/58; Pierce 2003) — https://www.studylight.org/historical-writings/annals/2348-BC.html | Историч. хронология XVII в. | Высокая **только** для позиции Ашшера | Указывать Pierce (2003) для `§ 64`; не приписывать ему `2166`/`1446`. |
| J. B. Payne, *ZPEB* 1 (1975):829–845 — https://www.biblegateway.com/resources/encyclopedia-of-the-bible/Chronology-Old-Testament | Консервативная энциклопедия (`B1`) | Средняя; **цитирование в PR `#2445` некорректно** | Опущены автор/год; автор сам выбирает `1843`/`2133` и отвергает YEC `~6000`. |
| M. McClellan, *ARJ* 5 (2012):141–150 — https://answersresearchjournal.org/abraham-chronology-ancient-mesopotamia/ | YEC-статья | **Неприменим** для тезиса `urfa.dispute:322` | Нет Урфы/Вулли/Деян 7:2; сдвигает Авраама в II–VI дин. |
| C. H. Gordon, *JNES* 17 (1958):28–31 | Рецензируемая статья | Непригодна для Эблы | За 16 лет до открытия Эблы; разбирает *Ura* (Киликия). |
| W. T. Pitard, *BASOR* 264 (1986), `doi:10.2307/1357021` | Рецензируемая статья (`A1`) | **Высокая** | Исключает дамасский *Apum* из архива Мари. |
| L. Woolley / E. Stone & P. Zimansky (Ур) | Археол. отчёты (`A2`) | **Высокая** для материальной культуры | Не дают прямого эпиграфического док-ва Авраама. |
| Bunch et al. (2021) → Retraction *Sci. Rep.* 15:14291 (`doi:10.1038/s41598-025-99265-5`) + Boslough & Bruno 2025 (`15:13869`) | Отозванная статья (`D`) / ретракция (`A3`) | Исключена как док-во airburst | Не *Nature*; ретракция не доказывает и не опровергает Содом. |
| OpenBible `ur-1` / Wikidata `Q5373099` | Агрегаторы (`C`) | Discovery (`703` vs `53` — веса, не вероятности) | Не называть «консенсусом» (исправлено в PR `#2458`). |
| BYU Studies 61:4 & BYU RSC (J. Gee) | Апологетика СПД (мормонов) | **Низкая / недопустима без маркировки** | Опора на неканоническую *Книгу Авраама* (`Olishem`). |
| UASV Bible / Times of Israel blog / BibleCartoons | Популярные / блоги (`C`/`D`) | **Низкая** | Заменить на академические опоры или исключить. |

### C.5. Перепроверка комментариев PR `#2445` (`W01`–`W154`)
- **Подтверждены:** `W01` *(+ пропущенное `sodom.story:849`)*, `W05` (`map-engine.js:2353, 2426–2434`), `W25` *(+ `covenant-pieces.json` `-2081`)*, `W32` *(исторический снимок `W154`: на момент `642b615f` — 5 коммитов позади; против актуального `main` `3f8f9d9d` — `4` ahead / `6` behind, `0` выполненных check-runs, `W180`)*, `W38` / `W140` / `W84` (единственная файловая коллизия `#2445` с `#2454` — `AvraamMap.astro`), `W77` (`map-engine.js:1695, 3200–3204`), `W83` (`timeline[6..8]`).
- **Отозваны авторами:** `W41`, `W70`.

### C.6. Отрицательные результаты / самофальсификации (12)
1. `detail` vs `note` в `scientific_variants` — **не баг** (`map-engine.js:3023`: `v.detail || v.note || v.text || ''`).
2. Авторство `ARJ v5 (2012)` — **подтверждено** (Matt McClellan; ложен именно приписанный тезис).
3. Табличка обмена двух домов (`~240` и `~423 м²`, Ибби-Син) в Уре — **подтверждена** (Stone & Zimansky).
4. `meta.stats.places: 19` vs `22` и `ctx_points: 7` — **внутренне согласованы** (`19 + 3 = 22`, `ctx[] = 7`).
5. `Research/GEO-DOSSIER-ur.md` (`e0b98f1..main`) — **идентичен** (`diff -u` пуст).
6. Отставание PR `#2445` от `main` (`3f8f9d9d`, а ранее `132dcbbe` / `642b615f`) — **0 общих файлов**.
7. Базовые валидаторы на `132dcbbe` (`validate-map-routes.js`, `check-map-publication-status.js`) — **оба `exit 0`**.
8. Битых HTML-сущностей в `route.json` — **`0`** (`Boslough &amp; Bruno` экранирован корректно).
9. `Boslough & Bruno` (2025) в `hammam.arch:908` — **подтверждены** (*Sci. Rep.* 15:13869, `22.04.2025`, `doi:10.1038/s41598-025-98362-9`).
10. `shur.photos[1]` (`LOC matpc.01946`) — **НЕ ошибка локации** (`lccn.loc.gov/2019695634`: *«To Sinai via the desert. Wilderness of Shur»*, прибрежная равнина *El Raha / Ahtha*; ошибочна лишь лишняя `-т` в `Эль-Рахат`).
11. Размеры мигдаль-храма Сихема (`21.2×26.3 м, 5.1 м`) и число минойских находок в Израиле (`2`: Тель-Харор + Тель-Лахиш уровень VI) — **подтверждены**.
12. CJK-иероглиф `河` (`L427`) — **единственный** посторонний иноязычный символ во всех `2806` строках `route.json` и `152` строках `AvraamMap.astro`.

### C.7. Воспроизведение ключевых проверок
```bash
# 1. Проверка Синодального текста
python3 -c "import json; b=json.load(open('data/bible/public-domain-russyn.json'))['books']; [print(k,r,b[k][r]) for k,r in [('EXO','12:40'),('GEN','13:2'),('GEN','19:24'),('JHN','4:6'),('ACT','7:2'),('PSA','75:3'),('PSA','76:3'),('ZEP','2:9'),('EZK','16:46')]]"

# 2. Проверка проекции /karty/avraam/ (UTF-8 байты и отсутствие одно-ш 'Ашер*')
node --input-type=module -e "
import fs from 'node:fs';
import { buildMapArchaeologyProjection } from './src/lib/karty/map-archaeology-projection.mjs';
const r = JSON.parse(fs.readFileSync('karty/_data/archaeology-source-registry.json','utf8'));
const p = JSON.parse(fs.readFileSync('karty/_data/archaeology-source-provenance.json','utf8'));
const s = JSON.stringify(buildMapArchaeologyProjection('avraam', r, p));
console.log('UTF-8 bytes:', Buffer.byteLength(s, 'utf8'), 'single-sh Asher hits:', (s.match(/(^|[^А-Яа-яЁё])Ашер[ауеыо]?([^А-Яа-яЁё]|$)/g)||[]).length);
"

# 3. Контрактные и маршрутные проверки
node scripts/map-archaeology-source-registry-audit.js
node scripts/map-archaeology-category-coverage-audit.js
node scripts/map-archaeology-projection-contract-test.mjs
node scripts/validate-map-routes.js
node scripts/check-map-publication-status.js
node scripts/atlas-data-check.js
```

### C.8. Архитектурное обоснование, альтернативы и риски
- **Почему выбрана именно 3-файловая правка:** `MapArchaeologyProjectionBootstrap.astro` напрямую встраивает `avraam-chronology-yec` из `karty/_data/archaeology-source-registry.json` в `/karty/avraam/`. Даже после merge PR `#2445` пользователь продолжал бы видеть в проекции *«2166 годом до Р. Х. по традиционной хронологии Ашера»*. Исправление строго ограничено файлами с **нулевым пересечением** со всеми открытыми PR и защищено контрактным тестом.
- **Рассмотренные альтернативы:** (а) чистый report-only PR — оставил бы доказанный runtime-дефект в общем реестре неисправленным; (б) правка `route.json` / `AvraamMap.astro` — отвергнута из-за прямого нарушения `LANE_LOCK_POLICY.md § 3` (активный `GB_WRITER_LEASE_V1` на PR `#2445` и коллизия с `#2454`).
- **Потенциальные регрессии / побочные эффекты:** минимальные — изменены только текстовые поля `note`, `statement`, `limitations` (для одного `map: "avraam"` claim и одного источника) и пояснительная строка `ur` в `openbible-mapping.json`. Схема JSON, ключи, URL, статусы, ID и другие 10 карт не затронуты. Проверено, что `scripture-search-index` не сканирует эти файлы.

---

## D. Verification evidence

**Среда локальных проверок:** Debian 12 `x86_64`, Node `v22.22.3`, Python `3.11.2`, git `2.39.5`, gh `2.23.0`, RAM `3.8Gi` (`memory.max=3997061120`), 2 vCPU.

### D.1. Локальные проверки (tested HEAD SHA: `27685aaf91c8a25041ebb87b9409901dd379ab66`)

| Команда | Conclusion | Вывод / артефакт | Что доказывает | Чего НЕ доказывает |
|---|---|---|---|---|
| `git diff --check` | **PASS** | 0 замечаний | Нет пробельного мусора / маркеров конфликта | Семантику данных |
| `JSON.parse` + `node --check` | **PASS** | `registry JSON OK`, `openbible-mapping JSON OK`, `syntax OK` | Синтаксическую валидность JSON и ESM-теста | Смысловую корректность |
| `node scripts/map-archaeology-source-registry-audit.js` | **PASS** | `94 sources, 57 high, 5 YEC interpretations, 23 claims, 15 route-linked sites` | Соответствие реестра и provenance-схемы | Поведение в браузере |
| `node scripts/map-archaeology-category-coverage-audit.js` | **PASS** | `problems: [], warnings: []` | Покрытие runtime-категорий | Визуальную вёрстку |
| `node scripts/map-archaeology-projection-contract-test.mjs` | **PASS** | `avraamPlaces: 9, runtimeScopes: 13, runtimeCards: 13, sources: 40` | Регрессионные assertions по `avraam-chronology-yec` (есть `2166`/`1996`, нет атрибуции Ашшеру, нет одно-`ш` `Ашер*`) | Живой сайт |
| ESM `buildMapArchaeologyProjection('avraam')` | **PASS** | `31 055` UTF-8 байт (`26 706` UTF-16 code units), `single-sh Asher hits: 0` | Отсутствие утечки `«Ашера»` в сериализованной проекции | Сборку Astro `dist` |
| `node scripts/validate-map-routes.js` | **PASS** | `11 route file(s)` | Валидность схем всех 11 карт | Отсутствие quote-safe ошибок внутри HTML `route.json` |
| `node scripts/check-map-publication-status.js` | **PASS** | `routes=11 checked=10 withheld=1 (nachalo)` | Согласованность статусов публикации | Доступность URL на проде |
| `node scripts/atlas-data-check.js` | **PASS** | `123 мест + 14 эпох + 3 дорог + 77 персон + 40 событий + 66 книг` | Целостность `data/atlas/**` | Качество внешних ссылок |
| `node scripts/guard-shared-files.js --base 132dcbbe... --head 27685aaf... --branch arena/dea84470-gb-is-my-strength` | **PASS** | `3 changed file(s), 0 protected` | Допустимость ветки и отсутствие несанкционированных правок системных файлов | Отсутствие коллизий с будущими PR |

### D.2. GitHub Actions CI на коммите реализации `27685aaf91c8a25041ebb87b9409901dd379ab66` (`10/10 PASS`)

> **Важно (правило exact-head):** приведённые ниже 10 зелёных прогонов доказывают состояние **`27685aaf91c8a25041ebb87b9409901dd379ab66`**. После добавления настоящего отчёта `audit/arena-cohort/2026-12-05/A02-GNOMON.md` head PR `#2458` сдвинется на новый коммит, статус CI для которого проверяется отдельно (см. PR `#2458` и финальное handoff-сообщение).

| Workflow | Conclusion | Run URL | Что доказывает |
|---|---|---|---|
| **Map Archaeology Projection** *(4 jobs: `contract`, `chromium`, `webkit`, `firefox`)* | **PASS** | https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47552720778 | Контракт и реальный Playwright-цикл проекции в 3 браузерах (`job/145775837076`, `145775837442`, `145775837395`, `145775837309`) |
| **Map Archaeology Source Registry** | **PASS** | https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47552720844 | Валидность `archaeology-source-registry.json` и provenance |
| **Shared Files Guard** | **PASS** | https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47552720883 | **0 файловых коллизий** со всеми открытыми PR |
| **Source Authority Contract** | **PASS** | https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47552720787 | Соблюдение контракта авторитетности источников |
| **Deploy Candidate Contract** | **PASS** | https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47552720867 | Совместимость кандидата деплоя |
| **Editorial Dateline Contract** | **PASS** | https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47552720807 | Соблюдение dateline-контракта |
| **Metadata SSOT Closure** | **PASS** | https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47552720892 | Целостность метаданных SSOT |
| **Metadata & IndexNow Readiness** | **PASS** | https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47552720810 | Готовность метаданных и IndexNow |
| **Secret scanning** | **PASS** | https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47552720781 | Отсутствие секретов в diff |
| **Visual Parity Guard — pixel-diff** | **PASS** | https://github.com/FedorMilovanov/gb-is-my-strength/actions/runs/47552720906 | Отсутствие визуальных регрессий в покрытых маршрутах |

*Чего эти проверки НЕ доказывают:* состояние живого `gospod-bog.ru` (`verified-live`), исправность неисправленных файлов внутри PR `#2445` (`route.json`, `AvraamMap.astro`) и HTTP-доступность всех 53 URL из `docs/ABRAHAM-ARCHAEOLOGY-RESEARCH-2026-06-13.md`.

---

## E. Remaining work

### E.1. Подтверждённые блокеры и зависимости
- **Активный `GB_WRITER_LEASE_V1` на PR `#2445`** (публичный идентификатор конкурентного доступа по `docs/LANE_LOCK_POLICY.md § 3`, не является секретом; ротации/отзыва не требует) и пересечение `#2445` ↔ `#2454` по `AvraamMap.astro` (`W84`/`W140`/`W170`). Исправления в `karty/avraam/route.json` и `AvraamMap.astro` должны выполняться владельцем `#2445` (или после явного handoff).
- **Будущая координация по `scripts/map-archaeology-projection-contract-test.mjs` (`W174`):** текущего файлового пересечения с `#2454` нет (`#2458` — единственный PR с этим файлом), однако при последующем обновлении версии движка `v0.60` → `v0.61.0` со стороны `#2454` итоговый тест должен сохранить 6 проверок хронологии Авраама из `#2458`.
- **Заблокированный CI на PR `#2445`:** `ceb11aff` (`github-actions[bot]`) имеет `0` check-runs и `23 × action_required`; ветка отстаёт от `main` (`3f8f9d9d`, после `#2438`) на 6 коммитов (`W154`/`W170`/`W178`).
- **PR `#2458` (статус и классификация Gitleaks):** находится в статусе `Draft`, отстаёт от `origin/main` на 2 несвязанных коммита (`#2455` `642b615f` и `#2438` `3f8f9d9d`, **0 общих файлов**, `mergeable: true`).
  - На `ab76cb7b7d3fd52523f95ef50f4c690e310ddd58` упали `Metadata SSOT Closure` (`47558555415`) и `Source Authority Contract` (`47558555438`, хвостовые пробелы в строках 3–5), а также `Secret scanning` (`47558555505`).
  - На `69ea15fbcd5a7f92b3bb3fd24fe4d747f2aa1340` **9/10 workflow прошли `PASS`** (вкл. `Metadata SSOT Closure` `47562171784`, `Source Authority Contract` `47562171878`, `Map Archaeology Projection` `47562171819` в 3 браузерах, `Shared Files Guard` `47562206718`, `Deploy Candidate Contract` `47562171798`, `Visual Parity Guard` `47562171840`), и только `Secret scanning` (`47562171894`) сработал на **историческом** коммите `ab76cb7b` (строки 72 и 238).
  - **Политика (не утечка секрета):** согласно `docs/LANE_LOCK_POLICY.md § 3` (строки 62–89) и резолюции владельца `#7445092646`, оба совпадения — **определённое политикой ложное срабатывание (policy-defined false positive)**, а **не** раскрытие секрета или учётных данных (`GB_WRITER_LEASE_V1` `ownerToken` — публичный непрозрачный идентификатор конкурентного доступа, совпадающий с публичным полем активного PR `#2445`). Поскольку inline-аннотация `gitleaks:allow` не может задним числом пометить уже записанный коммит `ab76cb7b` без переписывания истории (`force-push` запрещён), применена максимально узкая поддерживаемая конфигурация — 2 точечных исторических fingerprint в `.gitleaksignore` по прецеденту репозитория (`ba9552dd`, `371c7d9a`, `f43758ad`), без исключения путей и без отключения правила `generic-api-key`. По уточнению `W205` (`#7445506097`), при полном `fetch-depth: 0` сам `gitleaks` сканирует **first-parent диапазон PR (`27685aaf^..HEAD`)**, а не всю историю репозитория.
  - На историческом коммите `82909d4154730b424fce3d82f5fbaef66534f5a8` **все `10/10` workflow прошли `PASS`** (`13` активных job `success`, `1` `skipped`, `0` `failure`, `0` `cancelled`, `0` `pending`), включая `Secret scanning` (`47568717438`, пропущены ровно 2 указанных fingerprint из `ab76cb7b`, `no leaks found`) и `Shared Files Guard` (`47568717538`, attempt 2). Прошлый SHA **не** подменяет свежий exact-head CI для нового коммита кампании `SUPER MAX`; PR остаётся `Draft` до проверки всех exact-head workflow и решения владельца / `SUPER MAX`.

### E.2. Приоритетные следующие шаги и критерии завершения (вне `#2458`)
- **P0 (в PR `#2445` до merge):** исправить `route.json:590` (убрать вклейку `Быт 19:24` из `Быт 13:2`), `:689` (`в городения`), `:1066` (`бронзовыйодцев`), `:769` (`восток восток`), `:427` (CJK `河` + `карваны`) и 4 утечки `BiblePlaces`. *Критерий:* дословность `div.verse` против `public-domain-russyn.json`, `0` обрывов, `0` CJK.
- **P1 (в PR `#2445`):** развести MT и Синод. `Исх 12:40` + дельту `1491/1446` + Pierce (2003); убрать инвертированные ссылки `McClellan (2012)` (`W190`) и `Payne / ZPEB (1975)`; маркировать/заменить СПД-библиографию (`BYU`/`Olishem`) и добавить URL/годы/локаторы в `AvraamMap.astro`; исправить `Anastasi VI`, *Синухе*, `Gordon 1958` (`W197`), `Pitard / Apum` (`W195`), `Саруги/Тиль-Тураххи` (`W196`), `Ин 4:6` / `Деян 7:2` / `Неем 9:7`, Содом/Хаммам (`GEO-DOSSIER-sodom.md`, `Соф 2:9`, `Иез 16:46`), hotlink `il_mamre_d01_wm.jpg` и датировки/атрибуции `photos[]` (`LOC matpc.22876` 1950–1977, NLI 1954; `W184`/`W214`).
- **P1/P2 (отдельные PR вне `#2458`):**
  - **`karty/ishod/route.json` и ещё 9 `karty/*/route.json` (`pub=ready`; заняты PR `#2466` `[A08 KANON]` вместе со `scripts/validate-map-routes.js` и `scripts/lib/map-primary-source-facts.js` — все 11/11 `route.json` read-only!):** в `ishod/route.json` PR `#2466` уже исправил атрибуцию Усшера (`1491 BC` на `L107`), `Авар` → `Аварис` (`L109`) и `Исх 12:37`; остаются на стороне владельцев карт `1447/1407` vs SSOT `-1446/-1406`, монастырь св. Екатерины (`IV в.` → **VI в.**), черновая заглушка `«Для scaffold карты…»`, порядок `etham`/`pihahiroth`, `meta.stats.verses`, строковый `sinai[1].sources` и `112/112` (`93/93` уникальных) неверных MD5-префиксов Wikimedia Commons по 9 картам атласа. *Негативный контроль:* сырые поля `pihahiroth` перекрываются из `pihahiroth-authority.json` в `IshodMap.astro:155,163` и `IshodStaticProjection.astro:155`.
  - **Межссылочные наблюдения реестра `karty/_data/archaeology-source-registry.json` (не менялись ради сохранения стабильности runtime-проекции и числа карточек):** (a) `early-church-context` (`map: "early-church"`) включает 3 источника без тега `"early-church"` в `source.maps` (`oeai-ephesos-branch`, `oeai-forschungen-ephesos` имеют `["pavel"]`, `iaa-siloam-silwan-2014` имеет `["iisus", "ierusalim"]`), при этом `buildMapArchaeologyProjection` возвращает по 5 источников для `early-church` и `pavel` (`missing: []`); (b) `jesus-ministry-context` (`map: "iisus"`) в `evidenceSources` содержит 3 `high`-отчёта IAA (без `custodia-capernaum` и `imj-cradle-christianity`, которые при этом присутствуют в `runtimeCategories.jesus_ministry.sourceIds`); (c) 10 записей каталога не входят ни в один `claims[]` (`arj-volume-5`, `bibleplaces-{dan,haran}`, `bm-carchemish-iii`, `harran-{department,excavations-2025,fieldwork}`, `loc-{mamre,shur-el-raha}`, `ritmeyer-mamre`).
  - **`data/atlas/events/carchemish.json` (read-only SSOT note):** у события `carchemish` (как и у `gilboa-battle`, `jehu-tribute`, `purim`, `qarqar`) отсутствует `placeIds`, поскольку соответствующие места ещё не добавлены в `data/atlas/places/*.json` (`cyrus2.json`, `esarhaddon.json`, `belshazzar-feast.json`, `samaria-fall.json`, `akedah.json` **уже исправлены** в проходе 4 `SUPER MAX` PR `#2458`).
  - **`data/atlas/openbible-mapping.json` (read-only observation):** `13` из `49` ключей-переопределений не присутствуют в `data/atlas/places/*.json` (legacy overrides; не удалялись для сохранения совместимости).
  - **`data/genealogy/v2/chronology.json` + регенерация SVG `data/genealogy/v2/build/*.svg`:** якорь `david-king` (`L35`) смешивает `am: "~2949"` (`4004 − 2949 = 1055 BC` по Ашшеру) и `bc: "~1010"` (по Тиле, как `1446`/`966`), не показывая вилку `1055 / 1010` (в отличие от `exodus: "1491 / 1446"` и `temple: "1012 / 966"`); аналогично `exile` (`am: "~3416"` = Ашшер `588 BC` vs `bc: "586"`).
  - **`data/atlas/places/*.json` и схемы `data/atlas/schemas/*.json` (остаточный backlog после проходов 6–7 PR `#2458`):** автогенерируемый `data/atlas/places/_index.json` устарел (`count: 114`, `needsReview: 7` vs фактических **`123`** файла / **`11`** `needsReview` после закрытия `nineveh`, `calah`, `uruk-city`), а `data/atlas/generated/labels-levant.json` хранит прежний снимок (`47` подписей vs `50` после исправления `mount-ebal`/`ur` с `0` коллизий `G2`); в `scripts/atlas-extract-places.js` (занят PR `#2448`) стоит разводить греческие и еврейские топонимы при повторном извлечении, а в `scripts/atlas-data-check.js` (занят PR `#2448`) — добавить запрет `p.parentId === p.id`. **Уже исправлено в проходе 6 (`878cff2`, `31` файл):** (a) **16** греческих/НЗ мест перенесены из `names.he` в `names.gr` (`salamis`: `Κύπρος` → `Σαλαμίς`, Деян 13:5, `Q767089`); (b) `book.schema.json` (`^[1-3]?[a-z][a-z0-9-]*$`) и `route.schema.json` (`waypoints[].xy`) доведены до **`323/323`** строгой валидности `data/atlas/` SSOT; (c) устранён самоссылочный цикл `parentId: "mount-ebal"` (`rank` `2→3`, `atlas-labels --gate` `exit=0`, `0` коллизий) + guard в `scripts/atlas-promote-places.js`; (d) типы `marah` (`sea→spring`), `pihahiroth` (`mountain→camp`), `elim` (`city→spring`), `etham` (`city→camp`), `ur` (`region→city`) + `review-decisions.json`, Wikidata `jericho-nt` (`Q5687→Q2460244`); (e) связи `relations.successor` в `persons/{saul→david,ahaziah-judah→athaliah,athaliah→joash-judah}.json`; (f) подтверждены `Martin Steskal` (ÖAW), `1880,0617.1941` (`BM 90920`) и `Q202487` = Areiopagos. **Исправлено в проходе 7 (`26` файлов):** (g) заполнены **6** пустых карточек карты `nachalo` — для консенсусных раскопанных `nineveh` (`Q5680`, Pleiades `874621`), `calah` (`Q237614`, Pleiades `894019`), `uruk-city` (`Q168518`, Pleiades `912986`, WHS `1481-005`) добавлены `geo`, `identifications`, `sameAs`, `bibleRefs`, `notes` (`needsReview: false`), для нелокализованных/региональных `akkad` (`Q150996`), `ararat` (`Q12973677`), `eden` (`Q19014`) — `sameAs.wikidata`, `bibleRefs`, осторожные `notes` без вымышленных `geo` (`needsReview: true`); (h) дополнены верифицированные `sameAs.wikidata` (+ `pleiades` для `masada` `687968` и `hammam` `858395098`) у оставшихся **12** неплеменных мест (`resen` `Q7315204`, `paran` `Q912861`, `masada` `Q186312`, `modiin` `Q12408891` + уточнение дистанции `~5 км` до `Umm el-Umdan` `Q6609572`, `mount-beatitudes` `Q543683`, `hammam` `Q55634648`, `urfa` `Q133118`, `gibeah` `Q1021662`, `lahairoi` `Q12404354`, `ophrah` `Q6728911`, `sodom` `Q3297078`, `succoth` `Q107043696`) → **`110/110`** (100%) неплеменных недорожных мест атласа связаны с Wikidata (`0` дублей вне суб-локаций `Q1218`); (i) исправлены огласовка `mount-beatitudes` (`הַר הַאֹשֶׁר` → `הַר הָאֹשֶׁר`, камац перед гортанным `א`), опечатка `openbible-mapping.json` (`Аве-Ситтим` → `Авел-Ситтим`, Числ 33:49), `philippi` (`1 Thes 2:2` → `1 Thess 2:2`), добавлены `names.gr` в `jericho-nt` (`Ἰεριχώ`) и `tarsus` (`Ταρσός`), привязаны `books/genesis.json` → `nachalo` и `persons/{jonah,nahum}.json` → `placeIds: ["nineveh"]` (негативные контроли: `salem-moriah` `Q4377375` и форма МТ `jezreel` `יִזְרְעֶאל` корректны и не менялись). В `legacy karty/avraam/index.html` и досье также остаётся заполнение `sources` в `35/46` `scientific_variants` и quote-safe / truncation / Unicode lint.

### E.3. Непроверенные гипотезы / отсутствующие доказательства
- **Внешние URL (`UNVERIFIED` / transient):** при проверке `2026-12-06` все **3/3** эндпоинта поддомена `dss.collections.imj.org.il` (`/isaiah`, `/temple?id=0`, `/shrine`) вернули **HTTP 500** на стороне сервера Музея Израиля (ссылки не изменялись без подтверждения постоянного переноса); `pcma.uw.edu.pl` (`pam-23-1`, `tell-el-retaba-egypt-2011`) закрыт captcha; прямая загрузка `elephantine.smb.museum/objects/object.php?o={100282,306605}` и `louvre.fr/en/explore/the-palace/the-mesha-stele` через `fetch_page` недоступна (метаданные `P. 13495` / `TAD A4.7` и `P. 13488A+B` / `TAD C3.15` подтверждены через индексацию базы SMB ERC-Project ELEPHANTINE, Oxford Biblical Studies и WiBiLex). *Негативный контроль дат `creation.com`:* расхождение на 1 месяц в `biblical-chronogenealogies` (CMS `Nov 2003` vs печатный выпуск *J. Creation* 17(3) `Dec 2003`) и `the-times-of-abraham` (CMS `Mar 1986` vs печатный выпуск `Apr 1986`) — артефакт публикации CMS, не дефект реестра.
- Не выполнялась массовая HTTP-проверка 53 URL из `docs/ABRAHAM-ARCHAEOLOGY-RESEARCH-2026-06-13.md` и 34 записей `ADDENDUM`.
- Форма `«Казд»` (`kadesh.dispute:1141`) не найдена в проверенных источниках, но требует окончательной сверки по специализированному корпусу египетской топонимики перед заменой на точную транслитерацию.
- Точный номер страницы *ūru* в PDF *CAD* U/W не поднимался.
- Живой деплой `gospod-bog.ru` не проверялся.

---

## F. Self-assessment

| Категория | Фактический состав |
|---|---|
| **Самостоятельно завершённая работа** | Двухпроходный аудит PR `#2445` и `/karty/avraam/` (`27` находок `GNOMON-A02-01`..`27`, `12` отрицательных результатов); 3-файловый companion-фикс (`27685aaf91c8a25041ebb87b9409901dd379ab66`); контрактный регрессионный тест; настоящий постоянный отчёт; Draft PR `#2458`. |
| **Независимо верифицированная работа** | 10/10 зелёных GitHub Actions CI на `27685aaf` (включая Playwright `chromium`/`webkit`/`firefox` и `Shared Files Guard`), сверка 53 `div.verse` с `public-domain-russyn.json`, полнотекстовая проверка внешних первоисточников (McClellan 2012, Ussher § 64, Payne *ZPEB* 1975, Pitard 1986, *Sci. Rep.* 15:13869 & 15:14291, каталоги LOC `matpc.01946` и `matpc.22876`). |
| **Самопроверенная работа** | Локальные Node/Python-запуски валидаторов, `guard-shared-files.js`, Haversine-расчёты, Unicode-скан, сверка UTF-8 длины проекции (`31 055` Б). |
| **Предложенная (не реализованная здесь) работа** | Исправления P0–P2 внутри файлов, заблокированных активным `GB_WRITER_LEASE_V1` PR `#2445` / PR `#2454`, и синхронизация смежных контуров (`ishod`, `genealogy`, `data/atlas/places/*`). |
| **Работа других агентов (явно отделена)** | Сам PR `#2445` (`0609ceac`..`ceb11aff`), досье `Research/GEO-DOSSIER-*.md`, комментарии `W01`, `W05`, `W25`, `W32`, `W38`, `W41`/`W70`, `W77`, `W83`, `W84`, `W140`, `W154`, `W170`, `W172`/`W174`, `W178`, `MAX SOLO`, а также PR `#2438`, `#2454`, `#2448`, `#2446`, `#2455`, `#2456`, `#2457`, `#2459`, `#2460`–`#2467`. |

**Честная оговорка о ходе сессии:** до получения корректирующего распоряжения владельца предпринималась одна стандартная попытка `git push` отчёта в `FedorMilovanov/AuditRepo` (получен HTTP `403`, обход не предпринимался). После исправления инструкции владельца работа переведена исключительно в `FedorMilovanov/gb-is-my-strength` без каких-либо записей в `AuditRepo`. Количественная самооценка не выставляется.

---

## G. Post-merge ledger & Wave-2 follow-up (`2026-12-06` / `2026-12-07`)

### G.1. Wave-1 merged & verified live — PR `#2458`
- **Статус:** `MERGED` (`2026-12-06T23:15:21Z`, `squash`, `--match-head-commit a96ece9e19fc90b0dc24686adea8a417edb38c29`), финальный exact-head CI `10/10` `completed / success` (`47713417822`–`47713418017`).
- **Squash merge commit в `main`:** `33029036c98d678ba61b28def133d428d4a81ef2` (`72` файла, `+1296 / -249`).
- **Независимые подтверждения до merge:** `#7465520802` (`W225`), `#7466159762` (`MAX SOLO`), `#7466172369` (`W237`); пост-мердж квитанция `#7466864572`.
- **Live release witnesses (`https://gospod-bog.ru`):**
  - `Deploy to GitHub Pages` (`47715097868`, attempt 1) — `completed / success` (`23:40:16Z`).
  - `Deployment Witness Ledger` (`47717591812`) — `completed / success`, `#7467224842` (`tree sha256:74b75ad726470262f780aadad6883d3986be8fe5ba15262fb47797e2c20f5e20`; generic artifact `16015338078`; TTS artifact `16015143783`).
  - `Diotrophes Live Release Extension` (`47717591834`) — `completed / success`, `#7467216607` (`HTTP 200`, artifact `16015893737`).
  - `Live Mobile PDF Print Witness` (`47717591928`) + все `9` post-merge проверочных workflow (`47715097790`–`47715098001`) — `completed / success` (`0` failed).
- **Смежный handoff `#2466` (`karty/ishod/route.json`):** все `5/5` замечаний из `#7459285894` / `#7461045168` подтверждены закрытыми на `39a65aec` (квитанция `#7467634023`).

### G.2. Wave-2 follow-up (zero overlap with open PRs)
- **`scripts/atlas-promote-places.js`:** закрыт обход `W127–129` при `SIGKILL` в окне между `renameSync(outDir, prev)` и `renameSync(stage, outDir)` — добавлен единый sibling-каталог `.places-tx-<id>` с журналом фаз `tx.json` (`staging` → `swapping` → `committed`), SHA-256 дайджестами `prevDigest` / `stageDigest`, упорядоченной очисткой (`prev/` и `stage/` удаляются до `tx.json`) и детерминированным `recoverInterruptedPromotion` на старте (до чтения кэша/draft и до `assertNoDestructiveLoss`, без mtime-эвристик; fail-closed при `>1` активной транзакции/backup, расхождении SHA-256, повреждённом `tx.json` или симлинке). Добавлены явные режимы `--recover-only` и `--sync-index` без ослабления fail-closed режима по умолчанию. *Явная граница:* гарантируется single-writer crash recovery между запусками и rollback при ошибке `renameSync`, а **не** lock-free атомарность для параллельных читателей.
- **`scripts/atlas-promote-places-contract-test.js`:** автономный тест (`21/21` PASS в `os.tmpdir()`), включая реальные `SIGKILL` в child-процессах, double-`SIGKILL` идемпотентность очистки, обход `W127–129` после `SIGKILL`, legacy `.places-backup-*/prev`, `EACCES` rollback, симлинки и read-only сверку `data/atlas/places/_index.json`.
- **`data/atlas/places/_index.json`:** синхронизирован через `--sync-index` (`114 → 123` мест, добавлены `9` пропущенных карточек, `reviewed 107 → 112`, `needsReview 7 → 11`, удалён фантомный `byType.sea: 1` после исправления `marah` и ошибочный верхнеуровневый ключ `"rank": 3`).
- **`data/atlas/generated/labels-levant.json`:** перегенерирован `scripts/atlas-labels.js --gate` (`47 → 50` подписей: добавлены `ur`, `harod`, `mari`; `mount-ebal` в `hiddenAtStatic`; `0` неразрешённых коллизий `G2`; детерминированный SHA-256).

### G.3. Внешние зависимости (остаются в чужих PR)
- **`#2448` (`W127–129`):** полная clean-room регенерация `data/atlas/places-draft.json` и `data/atlas/places/*.json` из канонических входов (`atlas-extract-places.js`).
- **`#2454` (`W174`):** при обновлении `MapEngine` `0.60 → 0.61` сохранить строки `13–18` (`avraam-chronology-yec`) в `scripts/map-archaeology-projection-contract-test.mjs` и проверки `#2466`.
- **`#2445`:** правки `karty/avraam/route.json` и координация владения `AvraamMap.astro` с `#2454`.
