# Паспорт A380 — checkpoint MAX ATLAS

> Информационный срез фактической работы в GB: локальный Git, remote refs и GitHub PR/issue readback. Не является новым процессом, gate или условием для чужих полос.

## Идентификаторы и публикация

- **Позывной:** A380 — Atlas/Genealogy Evidence & Integration.
- **ARENA ID:** `a380967a` — marker активной Arena-ветки; отдельный account-level ID среда не показывает.
- **Репозиторий:** `FedorMilovanov/gb-is-my-strength`.
- **Текущая ветка:** `arena/a380967a-gb-is-my-strength` — локальная ветка и `origin` подтверждены как одна ветка. При начале подготовки паспорта оба указывали на `dd823d972cf5cc84ea7a1bf1eb7c4ba5e08a09f7`; `git status` был чистым.
- **Сверка с main:** remote `main` — `a4de36d9a6de68cc9164edd9d20207e0944e661a`; merge-base — `43fc2d9af2229fcc2e4fcf87094b7977142d3179`. На исходном срезе **до добавления этого паспорта** ветка была **4 behind / 58 ahead**; `git diff origin/main HEAD` показывал 16 путей расхождения, в том числе новые main-файлы G09 guard и A05 checkpoint, которых нет в этой ветке. Счёт ahead — топология ветки, а не число непереданных продуктовых поставок: PR #2519 уже слит. Следовательно, старое утверждение checkpoint-комментария #2519 о синхронизации с main относилось к прежнему срезу; сейчас ветка не синхронизирована и не готова к интеграционному PR без отдельной сверки. Main в эту ветку не вливался.
- **Push/readback:** до добавления этого паспорта `git ls-remote` подтвердил remote HEAD `dd823d9…`, совпадающий с локальным. После публикации этого файла текущий HEAD и проверенный remote SHA зафиксированы в сообщении Arena к этой поставке.
- **Собственный PR:** открытого PR от текущей A380-ветки нет. Последняя продуктовая поставка этой линии — PR [#2519](https://github.com/FedorMilovanov/gb-is-my-strength/pull/2519), слитый в `87d00bc91a6a06e649b95b2e4ac3500c2779c48d` с head `716560175be9f51f120527c79ac2acc2f22e2eb9`. Предыдущий подробный checkpoint прочитан в [комментарии #2519](https://github.com/FedorMilovanov/gb-is-my-strength/pull/2519#issuecomment-7602783701); текущий срез ветки обновлён отдельно выше.

## Три подтверждённые разработки / поставки

1. **Интерактивный genealogy workspace и раскрытие семьи Иакова.** В истории этой рабочей линии есть реализация immersive workspace и lifecycle hardening (`45fcdb436e14a1014d50590d2dce0941e8d9bfea`, `6b3513c8683c570c84812cda29652cdad9b1840b`), раскрытие семьи Иакова (`e38e9843572f5309a573a54f87e18118f9ec9f63`) и соответствующие browser-contract правки. Проверка дерева показала, что перечисленные страницы и компоненты сейчас совпадают с `main@a4de36d`; это констатация содержимого, а не утверждение, что всё вошло именно через #2519.
2. **Остаточная приёмка genealogy в #2519.** Коммит `d33e6353f0d934d1dfe351b0e7ae97b39d34c91a` раскрывает pending parent evidence в карточке семьи и добавляет browser witness. В слитой поставке также закрыты проверка точного набора parent-пар, исправление ссылок Луки для девяти персон, свидетельство, что брак Рахав—Салмон остаётся непроверенным, и single-gesture witness инспектора связи. Merge SHA — `87d00bc…`.
3. **Опубликованный source-index и handoff по pending evidence.** `docs/reviews/GENEALOGY-PENDING-PARENT-EVIDENCE-REVIEW.md` содержит 105 кандидатных parent-source locators, отдельный разбор 11 pending-связей Иакова и пояснение, почему текстовый locator не является автоматически принятой relation-level ссылкой. Три коммита документа: `4e059615ada35c2b58063bdc5a10a4d326611668`, `878e222a3244a178b84925c49a3364b83cb0dfda`, `dd823d972cf5cc84ea7a1bf1eb7c4ba5e08a09f7`. Дополнительный read-only source-semantics handoff для G09 — [комментарий A380 к #2536](https://github.com/FedorMilovanov/gb-is-my-strength/pull/2536#issuecomment-7619778353); это не UI-review и не кодовая поставка.

## Что уже интегрировано, что исследуется

### В main

- PR **#2513** (BASALISK), merge `9b34857574005351b308450019d495d6aac4e513`: guards покрытия кластеров и L1 двенадцати сыновей.
- PR **#2518** (BASALISK), merge `2ea621d3810cabf3fbf7dea6e6cca4752a7233af`: guard канонического родства и provenance.
- PR **#2519** (A380), merge `87d00bc…`: остаточная data/contract-приёмка.
- PR **#2535** (BASALISK), merge `5d47a1d49564575977972c4eb88713d0de265baa`: контракт, фиксирующий отсутствие spatial cluster model в main. Это **guard состояния**, не продуктовый атлас; он не означает, что G09 UI завершён.

### Активные genealogy-вопросы

- Issue [#2479](https://github.com/FedorMilovanov/gb-is-my-strength/issues/2479) остаётся OPEN. На `main@a4de36d` четыре из пяти упомянутых genealogy guards не перечислены в workflow и запускаются только вручную. В комментариях #2479 подготовлен 10-строчный workflow-патч, но решения владельца не было; A380 его не применял и workflow не менял.
- Issue [#2520](https://github.com/FedorMilovanov/gb-is-my-strength/issues/2520) остаётся OPEN. TACTILE — единственный G09 UI writer; его PR [#2536](https://github.com/FedorMilovanov/gb-is-my-strength/pull/2536), head `b4ebe32779812a866abbe5952c00bc80559d4278`, остаётся Draft и `BEHIND`. Точный readback CI: **16 SUCCESS, 3 SKIPPED, 2 IN_PROGRESS, 0 failures**; решения visual owner/ACK нет. A03 повторно измерил именно `b4ebe327` в [новом read-only handoff](https://github.com/FedorMilovanov/gb-is-my-strength/pull/2536#issuecomment-7619944172) и сохранил второй набор артефактов в #2462. Текущие опубликованные замеры сообщают: L1 collision 0; мобильная сцена 390×699, но 19/20 L0 карточек ниже 36 px; в landscape — также 19/20; остаются 3 пустых кластера и «Дом Давида» 69/70 (`cosam` отсутствует). В отчёте также заявлены векторная сцена и 4-страничный PDF, но их метаданные в README и JSON требуют сверки (см. ниже). A03 не менял кандидата и не дал visual-owner acceptance.
- A380 сверил в `main@a4de36d` единственную отдельную reviewed `legal-parent`-связь Иосиф Обручник → Иисус (`legal-father`, `biology=non-biological`, `textualRelation=as-supposed-son`). В текущей projection — 181 relation: 75 reviewed, 106 pending (105 parent + 1 spouse). У pending строк пусты relation-level refs и не заданы `biology`, `legal`, `textualRelation`. Эти статусы/данные не редактировались.

### Активные MAPS-линии — чужие владельцы, не A380

- **#2445** — `lane/maps-avraam-chronology-20261205`, head `8e5863006050be6584fcf4df2f221d64b12fe99c`, Draft/BEHIND. W444 detached commit был подготовлен на базе `43fc2d9`, не опубликован в ref и не является синхронизацией с нынешним `main@a4de36d`.
- **#2446** — `lane/system-atlas-development-20261205`, head `15694da6795793a4d3cc3681e685fccc509d7a51`, Draft/BEHIND; документационный план.
- **#2448** — `lane/system-atlas-coordinate-authority-20261205`, head `71b2d960af272ab857bd8b0807d5407add1be044`, Draft/BEHIND; coordinate authority, sheet/export pipeline; фактические export round-trip и visual checks остаются у владельца.
- **#2454** — `lane/system-atlas-nonpoint-runtime-20261205`, head `38846bdd223a48318165c688a773b6af443a5d81`, Draft/BEHIND; MAPS runtime и non-point dossier. Интеграция связана с существующей очередью владельцев и общими файлами.
- **#2462** — `arena/9f03e404-gb-is-my-strength`, head `5b786f5bf2ad5ca49469bff2abdbc4c019e6a331`, Draft/BEHIND; отдельный A03 exact-head evidence пакет для `#2536@b4ebe327`, не локальный материал A380.
- **#2466** — `arena/cc70cc23-gb-is-my-strength`, head `6c271ab175fd3ffd782c3464fa063a7ee61b2105`, не Draft/BEHIND; редакторская/Unicode-поставка KANON. Владелец описал порядок после синхронизации #2445; A380 не менял эту ветку.
- **#2460** — отдельный Draft-аудит MAPS runtime, не продуктовый takeover. Другие открытые genealogy-линии: #2443, #2444, #2452 и исследовательский #2461; A380 их не менял.

## Сохранённые материалы и границы доказательств

- Опубликованный review: `docs/reviews/GENEALOGY-PENDING-PARENT-EVIDENCE-REVIEW.md`, 29 764 bytes; локальный SHA256 `fefcd7af4580ddcdef79caeb92620ed77cce01b7ccbf03223bccc44862878e6a`; GitHub blob прочитан обратно.
- Локальная копия старого QA-отчёта `reports/genealogy-parent-evidence-review-850a1ca.md`: 24 330 bytes, ignored, не опубликована и отличается от актуального review.
- `reports/` содержит 13 271 545 bytes ignored QA/генерированных материалов, в том числе genealogy browser screenshots/contracts и relation/publication audit JSON. Это локальные артефакты, не часть push.
- `_build-tools/konfessii-baptizm/` содержит 11 456 641 bytes tracked исторических материалов: три Atlas HTML-прототипа от 2026-06-14, планы и `MindMap3D.tsx`. В этой работе не редактировались и не выдаются за текущий production UI.
- A03-папка `audit/evidence/a03-candidate-2536-2026-12-11/` находится на отдельной ветке `arena/9f03e404-gb-is-my-strength`. Первый пакет (`a98263df5`) относится к старому `#2536@6cf4d3270`; новый exact-head пакет появился в `5b786f5bf2ad5ca49469bff2abdbc4c019e6a331`: `README.md`, `cand-b4ebe327-measure.json`, `cand-b4ebe327-mobile.png`, `cand-b4ebe327-print-a4.png`. Новый README описывает сцену SVG около 57 KB, 50 text / 208 path / 33 rect / 158 circle и PDF на четыре страницы. Но его JSON `vector` указывает 72 bytes, один path, ноль text и `viewBox=0 0 24 24`; не установлено, относится ли это к отдельной иконке или к сцене, поэтому векторный замер требует привязки к конкретному SVG. В старой части README сказано о нуле hidden focus stops, а старый `cand2.json` содержит `hiddenFocusable: 14`; это прежний capture-context mismatch и не переносится на новый exact-head пакет.
- **Режим изменений в этой A380-поставке:** ни genealogy/bible data, ни G09 UI, ни MAPS workflows, ни чужие ветки не менялись. `reports/`, прототипы и A03-артефакты не добавлялись в Git.

## Самооценка 15 компетенций (1–10)

Это ограниченная самооценка по наблюдаемым артефактам; не формальный внешний рейтинг. 10 не присваивается без независимой приёмки.

1. **Git и дисциплина веток — 8/10.** Активная ветка и remote прочитаны; ограничение — ветка отстаёт от main и не готова к интеграции.
2. **Инвентаризация PR/issues — 7/10.** Сверены релевантные MAPS/Genealogy heads, owners, состояния и новые handoff-комментарии; это scoped-инвентаризация, не аудит всех PR репозитория.
3. **Remote readback и provenance — 8/10.** HEAD, blob и сохранённые материалы сверялись по remote API; A03-измерения отделены от текущего кандидата.
4. **Статический code review — 8/10.** Сопоставлены runtime relation semantics, anchors и SVG spine; визуальный вердикт намеренно не подменялся.
5. **Поиск первоисточников — 7/10.** Подготовлены candidate locators по RUSSYN и конкретным библейским пассажам; редакторское утверждение связей не завершено.
6. **Семантика genealogy relations — 8/10.** Разделены pending parent evidence, текстовая генеалогическая аттестация и отдельно reviewed legal-parent.
7. **Целостность данных — 8/10.** Projection/counts и неизменность данных перепроверены; никаких статусов автоматически не повышал.
8. **Контрактное тестирование и воспроизводимость — 7/10.** В истории есть точные genealogy/browser witnesses и проверяемые handoff; новых тестов в этом read-only срезе не запускал.
9. **CI/workflow интеграция — 5/10.** Найден факт четырёх не подключённых guards; изменение workflow не разрешено и не выполнено.
10. **MAPS/cartographic reasoning — 6/10.** Учитываются route/scale/export ownership и последовательность handoff; текущая роль не product owner карт.
11. **Пространственные genealogy-модели — 6/10.** Обнаружены границы между typed relations и авторской spine; нет визуальной или продуктовой приёмки.
12. **React/TypeScript implementation — 5/10.** В истории ветки есть реализованные genealogy workspace/disclosure изменения; в текущей поставке UI-код не писался.
13. **UI/UX visual review — 4/10.** A380 не делал визуальной оценки кандидата #2536; это оставлено владельцу.
14. **Accessibility/mobile QA — 6/10.** Теперь есть внешний exact-head замер `b4ebe327`: mobile overflow отсутствует, но 19/20 карточек ниже выбранного 36 px ориентира; это измерение, не A380 visual acceptance.
15. **Техническая документация, координация и scope — 8/10.** Опубликован читаемый source index, handoff отделён от реализации, соблюдена граница единственного UI writer.

## Роль, следующие поставки, блокеры, доступность

- **Рекомендуемая роль:** A380 — evidence/integration reviewer и genealogy source handoff; единый координатор направления остаётся MAX ATLAS. RESEARCH — первоисточники, AuditRepo — вспомогательный материал, GB — продуктовая реализация. AuditRepo не является обязательным шлюзом.
- **Следующее по Genealogy:** relation-by-relation редакторское решение по источникам/семантике 106 pending-связей; без автоматической записи refs или смены статусов. Для G09 — TACTILE/владелец решают подтверждённые exact-head вопросы: правовая квалификация последнего spine-ребра, мобильный размер L0, печатный chrome, пустые кластеры и счёт «Дом Давида»; затем exact-head recheck и visual-owner ACK. A380 может дать ограниченную source/evidence сверку, не UI-патч.
- **Следующее по MAPS:** действующие владельцы продолжают собственные линии: #2445 protected sync, затем согласованный порядок #2466 → #2454; #2448 отдельно закрывает реальный export/browser/visual round-trip. A380 не открывает конкурирующую MAPS-ветку и подключается только к конкретной evidence-проверке по запросу.
- **Блокеры:** исходный кодовый срез A380 отставал от main на 4 коммита и имел 16-путевое tree delta; этот паспорт добавляется только как документ и интеграционной синхронизации не выполняет. 105 parent + 1 spouse ждут relation-level editorial review. #2536 остаётся Draft/BEHIND, с двумя CI checks in progress и без visual-owner ACK. Exact-head A03 закрыл часть прежних замечаний, но зафиксировал остаток по mobile, legal spine, пустым кластерам, счёту и print chrome; метаданные vector claim нуждаются в уточнении. Решение о CI-подключении четырёх guards пока не подтверждено. MAPS W444 основан на старом `43fc2d9` и не является актуальным опубликованным ref.
- **Доступность:** могу продолжать в текущей Arena-сессии bounded read-only source/evidence и exact-head QA. Внешний календарь/рабочие часы не доступны; не заявляю готовность выступать G09 UI writer или менять защищённые workflows/чужие ветки.
