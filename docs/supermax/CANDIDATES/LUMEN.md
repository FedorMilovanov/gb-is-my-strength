# LUMEN — независимая разведка DeepMovieReview

> **SUPER MAX SELECTION · FINAL INTAKE**
> Срез: **30 ноября 2026 UTC**
> Статус: отчёт исследовательского кандидата; продуктовый код не менялся.
> Рабочая ветка Arena: `arena/6ffac328-gb-is-my-strength` (`b3b054c3126a1f15f3a4107764127584c44932c0`).
> **Критическая оговорка:** checkout Arena и его `origin` относятся к `FedorMilovanov/gb-is-my-strength`, а не к DeepMovieReview. Источник DeepMovieReview был получен отдельно для чтения; этот файл сохраняется в активной ветке с явным указанием несоответствия. Ни `main` DeepMovieReview, ни его продуктовый код этим изменением не затрагивались.

---

## A. Идентификация

### Выбранное имя

**МОЁ ВЫБРАННОЕ ИМЯ: LUMEN**

Короткое имя отражает роль: делать решения и доказательства видимыми, а не подменять их авторитетом или большим количеством проверок. Оно не совпадает с обнаруженными именами рабочих потоков MAX1/MAX2, GM-01…GM-05, REGE, ENG, ARCHITECT или BRAND. Имя используется в пути отчёта и дальнейших сообщениях.

### Границы исследования

Для исследования DeepMovieReview использована отдельная временная копия Git-репозитория под `/tmp`; исходная рабочая директория Arena не переключалась и не переписывалась. Запрошены GitHub refs, PR, Issue #152, workflow runs, deployment records и файлы текущих candidate-heads. Просмотрены целевые архитектурные документы и код главных маршрутов/проекций.

**Не выдаётся за выполненное:** полный ручной построчный аудит всех 157 исторических PR и всех 296 комментариев Issue #152. Были получены список PR и refs, весь список заголовков/дат комментариев #152 и полные тексты ключевых решений/отчётов. Исторические PR до актуального вертикального среза выборочно соотнесены с сохранёнными аудитами репозитория; каждый старый PR и каждый комментарий не перечитывались целиком. Внешняя Vercel production-страница и production-браузер не проверялись из этой среды.

### Репозиторий и ключевые refs на срезе

Целевой GitHub: [FedorMilovanov/DeepMovieReview](https://github.com/FedorMilovanov/DeepMovieReview). Его `main` на момент исследования — **`4fc661bfb564318bee37c0df771a5e32c9069dd6`**, релизная база 6 ноября. Целевая ветка в этом отчёте не была checkout-веткой.

| Поток / ветка | Реальный удалённый HEAD | Назначение и примечание |
|---|---|---|
| `main` | `4fc661bfb564318bee37c0df771a5e32c9069dd6` | Публичная база Film 001 / Truman. |
| `arena/e81caa50-deepmoviereview` | `a273cd02eab0903765eab53c4f18e45e510744af` | MAX2 / каталог и интеграция; открытый PR #157. |
| `max/152-truman-reading` | `06c699adcee45154031607ea92bf3fc832252693` | MAX1 / единая статья; открытый PR #153. |
| `arena/f834eeb3-deepmoviereview` | `d51648bf0465188ec47abc30f9a5e42bafe4319b` | REGE / evidence basis и Claim Ledger; открытый PR #156. |
| `arena/b698036e-deepmoviereview` | `d820fae6c8dd5c0aff6bfc4a47a1ff2321724bd7` | ENG / читательские сессии, возврат, focus-only anchor-поведение. |
| `arena/dcd061ab-deepmoviereview` | `4239d8ca058c506d91009b9ac1805a89e82fe28a` | GM-02 / Scene Study, главная, брендовые и редакторские волны. |
| `arena/065423c6-deepmoviereview` | `47a638b1db0f5ade9b0a367497c90a64e34a057a` | ARCHITECT MAX / investigation schema, 6-актный движок, Film 002 draft. |
| `arena/652db278-deepmoviereview` | `ba9c8af415c3eda402f66c62884d3ef49cd68323` | BRAND / альтернативы, аудит, правила интеграции. |
| `arena/9c1101dc-deepmoviereview` | `46ec183e029f6888b9f6303e5ceeb8249ece97a1` | GM-03 / негативный spoiler-contract. |
| `arena/71aa156e-deepmoviereview` | `6380bc3c09891f4c9537d9516738751964804a18` | GM-04 / session-опыт и доступность; ветка сильно пересекается с ENG. |
| `arena/a74e6946-deepmoviereview` | `e241db9505fc73ccf1c396baadc69797d600c2e5` | GM-05 / Observatory + Day 10909 WIP; commit явно помечен `not for merge`. |
| `arena/b538422b-deepmoviereview` | `788189c45e4eb4c92184222a6a2ce0f5cc458def` | Исторические чеклисты, план ручного просмотра, asset previews. |
| `arena/c42c166b-deepmoviereview` | `b149845e4dba38d24619962d106f8ec5fcf85aee` | Инфраструктурный/CI след. |
| `arena/f1fa4e24-deepmoviereview` | `498b45ad7cd80e0f832f9480372702a06d76103d` | Security / Swift runner след. |
| `arena/99ef03e9-deepmoviereview` | `bab389ef9a46935ae41ede5b107c3a9fb37911d5` | Accessibility/Simulator диагностический след. |
| `agent/local-execution-resources-20261124` | `59150ea10012ac17dd56e5ed64a9ca5087ae6b69` | Агентские resource/remote-call правила, PR #151. |
| `docs/arena-browser-sandbox-20261115` | `0401e86bb107a11f31368815a1782fd9195896e4` | Документация browser sandbox, PR #147. |
| `film001/editorial-scene-rebuild-plan-20260916` | `f7e354e996066bbcd49ea2ccd5f8dca9c66c0511` | Исторический план миграции сцен. |
| `film001/scene-migration-readiness-20260916` | `690092ba7078863cba8f6ca79605e474908ba013` | Исторический readiness ledger. |
| `FedorMilovanov-patch-1` | `481d050ce44639cde6f97aad74df710632ee70aa` | Asset patch ref. |
| `FedorMilovanov-patch-2` | `b0b8008a5d404b9c2fc1be761a1f2d9c80c574ae` | Asset patch ref. |
| `FedorMilovanov-patch-3` | `61dd9246b3b7b517106181ac164835acc664dea8` | Удаление неиспользуемого video по решению владельца. |
| `FedorMilovanov-patch-4` | `dd9bc5ac46fd1f3ddd2c0a7bf128f2b08ef17848` | Сведение video-loop к matched frames. |
| `dependabot/github_actions/github-actions-72405e3d5e` | `28fa7c076e087afe3e680e6232c6c53731aa7525` | Обновление Actions; не продуктовая концепция. |
| `dependabot/npm_and_yarn/development-dependencies-8c2d4fae23` | `f2d9cb4dc7af7c2eaca3a1905d53d8aec396a7d1` | Обновление dev-зависимостей; не продуктовая концепция. |
| `dependabot/npm_and_yarn/next-16.4.5` | `72625c2e631b5c60292ad819ccfec6e0196505b4` | Next.js patch update PR; проверять точный lockfile перед выбором. |
| `dependabot/npm_and_yarn/production-dependencies-67637aeeea` | `ca88a7986608c471db9c1d0ee78228caee0cb314` | Обновление production-зависимостей; не продуктовая концепция. |

Источники: [Issue #152](https://github.com/FedorMilovanov/DeepMovieReview/issues/152), [PR #153](https://github.com/FedorMilovanov/DeepMovieReview/pull/153), [PR #156](https://github.com/FedorMilovanov/DeepMovieReview/pull/156), [PR #157](https://github.com/FedorMilovanov/DeepMovieReview/pull/157), GitHub branch/PR/commit/workflow/deployment APIs. Временная копия целевого репозитория использовалась для чтения `AGENTS.md`, README, типов/маршрутов и кандидатов; файлов приложения не переносилось.

### Рабочий checkout и публикационный blocker

Текущая ветка Arena — `arena/6ffac328-gb-is-my-strength`; `origin` — `https://github.com/FedorMilovanov/gb-is-my-strength.git`, HEAD `b3b054c3126a1f15f3a4107764127584c44932c0`. Это другой проект. Отчёт находится в запрошенном пути текущей рабочей ветки, но этот путь не становится частью DeepMovieReview автоматически. Это ограничение нужно устранить при назначении будущего SUPER MAX, прежде чем он сможет реализовывать код или заявить, что работает на целевой ветке.

---

## B. Полный отчёт первого раунда

### Вывод

Не следует сливать любую из веток целиком только на основании названия, зелёного старого CI или объёма изменений. **Архитектурной основой остаётся `main@4fc661b…` и существующий `FilmPackage`/`film-registry`; продуктовым ориентиром служит PR #157, но только как источник выбранных пакетов.** Сам PR #157 на точном head не был принят как готовый к релизу.

### Статус текущих PR

- **PR #153**, head `06c699adcee45154031607ea92bf3fc832252693`: единая читательская статья, старый `/article` маршрут, редактура и навигация. Исторический `gh pr checks` на этом head показывал падения `Actual AT (macos-15)`, `Native iOS Safari`, `app-shell`; это не даёт права считать статью принятой. Значительная часть редакционного корпуса уже отражена в #157; сравнение показывает лишь 2 строки разницы в `the-truman-show-article.ts`, поэтому **не переносить её вслепую второй раз**.
- **PR #156**, head `d51648bf0465188ec47abc30f9a5e42bafe4319b`: evidence review basis, две оси проверки, claim note у тезиса, negative controls. Статус на зафиксированном CI включал красные `Native iOS Safari`, `Swift CodeQL (native test harness)`, `app-shell`; остальные jobs имели отдельные результаты. Не выдавать красные проверки за однотипные дефекты приложения.
- **PR #157**, head `a273cd02eab0903765eab53c4f18e45e510744af`: интегрирует главную, reader, часть GM-02/ARCHITECT/REGE, видео, Investigation и новое evidence UI. API показывал `mergeable: true`, `mergeable_state: blocked` — mergeable не означает принятый. Workflow `CI` на этом exact SHA завершился cancelled; наблюдавшийся набор checks имел красные `app-shell`, axe и rendered contrast в Chromium/Firefox/WebKit, а native checks были pending в снятом срезе. Более узкий `MAX 2 evidence` workflow проходил TypeScript/lint/style/domain/build, но не доказывает browser/native acceptance. Vercel check был зелёным на preview; это не production-приёмка.

### Конкретные дефекты и интеграционные риски

1. **Ссылка на несуществующий Scene Study route (подтверждено статическим деревом и импортами).** `FilmArticleReading` берёт конфигурацию исследования и создаёт `/films/{slug}/study/{id}`. `StudyEntry` выводит ссылку; проектор и компонент `SceneStudy` присутствуют. Но в PR #157 нет маршрута `src/app/films/[slug]/study/[studyId]/page.tsx`, компонент `SceneStudy` не импортирован runtime-кодом. На runtime-коде эта функция не достигается; приглашение из статьи ведёт на 404. Параллельный `scripts/study-evidence.mjs` обращается к `/study/kitchen`, но файл не подключён к MAX2 evidence workflow. Тесты pure projection не покрывают ссылку/маршрут.
2. **Metadata не учитывает spoiler query.** Это не новость, которую следует присваивать себе: владелец уже описал риск в [review-комментарии к PR #153](https://github.com/FedorMilovanov/DeepMovieReview/pull/153#issuecomment-7231863832). Я независимо перепроверил код candidate #157: `src/app/films/[slug]/page.tsx` читает `searchParams` для HTML-проекции, а `generateMetadata` получает только `params`. Robots зависят от статуса фильма и site-indexing, а не от `spoilers`. В результате `?spoilers=ending/full` может наследовать индексируемые robots. Это code-path risk, не доказательство состоявшейся индексации.
3. **Sitemap перечисляет старый `/article`, который уже permanentRedirect на канонический `/films/{slug}`.** Это ненужный URL и противоречие между route и sitemap.
4. **Несколько компонентов/проекций решают родственные задачи:** каноническая статья и приложение, `/dive`, Scene Study, GM-04 session, локальные состояния и отдельные return/focus механизмы. Отличия сценариев осмысленны; повторные реализации spoiler projection, возврата и session-state без общего контракта — риск.
5. **Спойлер-контракт должен проверяться на SSR, а не только по UI.** `src/lib/spoilers.ts` задаёт общий уровень, но Article, modules, investigation и Scene Study имеют специфические проверки. Необходимо единообразно доказать отсутствие защищённого текста/метаданных в серверном HTML, `alt`, title, schema, подсказках, ссылках и preview props.
6. **Ветка не сводится к безопасному изменению только главной.** PR #157 меняет 204 файла (по Git diff относительно main: около 19 269 добавлений и 2 240 удалений в полученном срезе). Статическое сравнение branch pair выявило conflict stages для `e81` с REGE, MAX1 и ENG/GM03 в общих файлах; сравнение `e81` с ARCHITECT `065423c6` имело чистый merge-tree. Независимое слияние каждой ветки в main с нулём конфликтов не доказывает чистоту попарного/сборного дерева.
7. **Медиа и creative archive.** На head `e81` в `public/` примерно 20,85 MiB; в `brand-explorations/` примерно 9,44 MiB; 26 новых media-файлов — около 21,12 MiB. Лента использует IntersectionObserver и `preload="none"`; поэтому размер на диске не равен первому network transfer. Отделить источники, архив вариантов и runtime assets; ничего оригинального не удалять без проверки provenance/прав.
8. **Чрезмерная зависимость от чисел аудитов.** Issue #152 документирует ratchet-счётчики, которые оказывались ложноположительными или измеряли не тот DOM/тег. В комментариях есть полезные обратные проверки и mutation tests. Нужны семантические acceptance tests, а не сохранение любого количества как самостоятельной цели.

### Гейты и production

- `npm audit` на lockfile snapshot PR #157, запущенный через npm registry: **0 vulnerabilities** (prod/dev/total). `npm view next version` вернул `16.4.6`; в PR #157 lockfile присутствовал Next `16.4.5`. Текущий audit не показал уязвимостей, так что patch update — актуальная проверка, а не доказанный срочный security incident.
- GitHub deployment records показывали Production deployment #7589000701 на `4fc661b…`, состояние success, 6 ноября. Это deployment record, не live HTTP/browser проверка. Последний подтверждённый GitHub `main` — `4fc661b…`; позднейшие candidate PR не были production release.
- Live site/Vercel Preview из браузера, пользовательские маршруты production, факт индексации и deployment после этих PR не проверены.
- Локальные TypeScript/lint/build/domain/browser/native тесты DeepMovieReview в настоящем checkout **не запускались**: активный checkout не является целевым репозиторием. Не присваивать им PASS.

### Документы и инструкции

Прочитаны целевой `AGENTS.md`, README, `docs/09-AGENT-BUILD-RULES.md`, ключевые homepage/design/architecture contracts из README/AGENTS, `docs/59-BRANCHES-AND-IDEAS-AUDIT.md` в main, candidate `docs/98/99/100` и audit-материалы brand (`109`, `112`, `113`, а также интеграционные материалы), `docs/77-INVESTIGATION-ARCHITECTURE-CONTRACT.md`, `docs/78-OBSERVATORY-ENGINEERING-REVIEW.md`, `docs/READER-VERTICAL-HANDOFF.md`. Полный аудит каждой старой инструкции и каждой записи документации не заявляется.

---

## C. Карта продукта

| Направление | Каноническая опора / маршрут | Состояние и требование консолидации |
|---|---|---|
| Homepage / Observatory / Depth | `src/app/page.tsx`, `observatory-hero`, `cover-reel`, `observatory-artwork` | Общая точка входа + один выбранный hero + выбор фильма; несколько старых вариантов оставить в provenance archive. Проверить 0/1/2 published entries, клавиатуру, reduced motion, мобильный crop, no-JS poster. |
| Six Lenses | `src/data/six-lenses.ts`, `SixLenses`, `FilmPackage` | Один словарь линз; не смешивать страницу метода с поверхностной карточкой анализа фильма. |
| Film Catalog / Navigation | `/films`, `film-index`, `film-registry`, `site-header` | Один read-model по registry; preview/draft только в preview; не заводить статусную копию для reel. Проверять Back и выбранную карточку. |
| Film Article / Reader | `/films/[slug]`, `FilmArticleReading`, `ArticleView`, `FilmArticle` | Одна каноническая статья; `/article` — redirect compatibility; техническое досье — appendix, не второй Reader. Возврат к стабильному section/block ID. |
| Truman / Evidence / Claim Ledger | `FilmPackage.evidence`, canonical evidence/source records, `EvidenceReviewBasis`, Claim Ledger | Единый источник данных; основа проверки у тезиса; нечисловые и честные оговорки. Не выдавать subtitle/subsample за полный просмотр/прослушивание мастера. |
| Spoiler Levels | `src/lib/spoilers.ts`, server projections, query parsing | Общий spoiler contract для SSR, metadata, sitemap, JSON-LD, links и local-state; `NONE` не должен получать закрытый текст даже скрытый. |
| Scene Study | `SceneStudyConfig`, `projectSceneStudy`, `SceneStudy`, `StudyEntry` | Полезный формат «одна сцена, несколько позиций знания»; требуется достижимый маршрут или явная inline-проекция. Текущая ссылка/route — дефект. |
| DIVE / Investigation | `/films/[slug]/dive`, `FilmInvestigation`, `FilmQuestEngine`, investigation registry | Исследование над каноническими фильмом/сценами/evidence. Вариативные механики, локальные заметки, no scoring. Не вторая article-content база. |
| Session Architecture | `FilmSession`, session-specific data/routes/components в ENG/GM-04 | Протокол наблюдения со своими отметками, witness perspectives и возвратом; проектная модель ещё не канонизирована и должна быть связана с тем же graph. |
| Production / Film Study | `/films/[slug]/making`, dossier source/claim records | Приложение к анализу; source role и claims не подменяют каноническое наблюдение фильма. |
| Covers / SeamlessLoop | `cover-reel`, `seamless-loop`, per-film media manifests | Lazy source attachment, posters, source-change/error handling, reduced-motion. Проверять источники, loop boundary, загрузку, лицензирование, bandwidth. |
| SEO / Metadata | route metadata, `robots`, sitemap, indexing policy | Чистый canonical URL, noindex для spoiler-query variants и previews; sitemap не публикует redirect route. |
| Accessibility / Responsive | CI axe/rendered contrast/native AT, semantic DOM | Результаты только по точному SHA; проверять link purpose, keyboard/focus, 200% zoom, touch targets, forced colors, VoiceOver/NVDA. |
| CI / Supply chain | locked install, allowScripts, CI, CodeQL, secret scan | Свести agent evidence workflows в малый продуктовый набор; retain negative controls, не workflows, привязанные только к именам веток. |

---

## D. Карта идей и атрибуция

**Атрибуция:** названия MAX/GM/ENG ниже — роли и потоки из Issue #152, PR-описаний, commit subject и handoff-документов. Комментарии публиковались от имени владельца, поэтому само заглавие комментария не является доказательством коммит-авторства. Коммиты часто содержат `FedorMilovanov` и `arena-agent` как co-author. Разделять постановку/авторство, интеграцию и независимую проверку.

| Поток | Оригинальные полезные идеи / код | Судьба по LUMEN |
|---|---|---|
| **MAX AGENT 1 / PR #153** | Полная Truman-статья, последовательное чтение и иллюстрации, spoiler break, ссылки на разделы, appendix для технического корпуса, editorial dialogues/BATTLE. | **A/B:** содержательный корпус в основном перенесён в #157; не дублировать его. Уточнить уникальные UX изменения и выполнить пользовательскую приёмку статьи. |
| **MAX AGENT 2 / e81 / #157** | Журнал как общий вход, выбор выпуска, CAUSTICS identity, различные Observatory-концепции, Depth/Reel, Six Lenses board, status-safe catalog, editorial trust improvements, объединение статьи с DIVE. | **A/B:** многое теперь закодировано в #157, но exact-head CI не подтверждён; выбрать единственный production дизайн и сохранить концепт-эволюцию в архиве. Не приписывать MAX2 чужую реализацию GM-02. |
| **GM-02 / dcd** | Scene Study «Двойная экспозиция», разница между knowledge position героя/зрителя/аналитика, локальные источники у тезиса, доступные controls, main-screen/brand iterations, SeamlessLoop stale-src fix. | **A/B:** часть уже интегрирована в #157; текущая недостижимая study-ссылка показывает незавершённую интеграцию. Последние design waves сверять по SHA и направлению владельца. |
| **REGE / f834 / #156** | Две оси опоры (материал и полнота проверки), weak-link honesty, ClaimLedgerNote возле тезиса, mutation-validated contracts. | **A/B:** часть уже на e81; сохранить семантические части и отрицательные тесты, убрать дублирующие метрики/ratchets. |
| **ARCHITECT MAX / 065** | `FilmInvestigation`/integrity, 6 актов, evidence-linked mechanics, 6 analytical lenses, cross-film draft. | **A/E:** useful typed model уже частично в #157; сохранить общий graph, отказаться от отдельного источника правды или повторного scene/evidence registry. |
| **ENG / b698** | Реальная репродукция scroll jump: `3780 → 4980` на ручном wheel, затем callback вернул `3780`; переход к focus-only, единственный initial scripted-scroll owner, session routes и local state resilience. | **A/B:** сохранять исправление, которое подтверждено реальным браузером; session — отдельный прототип для проектного решения, не пакетный merge. Native acceptance не объявлять по Chromium. |
| **GM-04 / 71aa + ENG session slice** | Session как данные; «Три свидетеля одного события»; три вопроса; сильнейшее возражение; собственный протокол без баллов; мобильная композиция текстом, не уменьшением SVG; local external store. | **C/B:** опыт существует в незавершённой ветке, но отсутствует в PR #157. Вернуть как опциональное исследование после единого route/state/spoiler контракта. |
| **GM-03 / 9c** | Negative control, который требует отсутствия строк/фрагментов более высокого spoiler tier в HTML при NONE. | **A:** включить в итоговый набор верификаций; не заменить проверкой `aria-hidden`/CSS. |
| **GM-05 / a74 WIP** | Подводная Observatory-атмосфера, Day 10909, перекрёстный допрос/сопоставление материалов. | **C/E:** оригинальная идея перспективна; текущий код прямо помечен WIP/not for merge и дублирует следующую Investigation. Перенести механизм/сцены в согласованную модель, не сливать legacy runtime. |
| **BRAND / 652** | Изображения/эмблемы и видео-обложки, Didone/sans и другие брендовые подходы, audits of asset cost, identity and one-standard concerns. | **C/E:** сохранить авторские варианты и проверенные решения с provenance; не добавлять все explorations в public assets; одна каноническая identity на релиз. |
| **GM-01** | В issue есть отчёт/поток GM-01, но среди актуальных remote heads не удалось связать его с отдельной живой веткой. | **F пока не ставить:** не объявлять идею потерянной и не присваивать чужую работу. Нужен точный SHA/ссылка на переданный артефакт. |

### Идеи MAX2, на которых не следует экономить

1. Первый экран объясняет продукт как журнал и не делает вид, что каталог/поиск пустого сайта — это опыт.
2. «Войти в выпуск» и «исследовать» должны вести к разным глубинам чтения, но опираться на те же данные.
3. Варианты Observatory/Depth/Arc и мобильные кадрирования являются авторскими концептами с судьбой; не удалять как «дубли», даже если код варианта не нужен.
4. Экспозиция статуса «в разработке» полезнее, чем ложная ссылка на draft.
5. Свободное исследование должно оставаться без оценки читателя и без механики угадывания единственно правильного ответа.
6. Принцип «сначала наблюдение, потом интерпретация» закреплять в data contract, а не только визуальной этикеткой.

---

## E. Архитектурный аудит

### Канон

- `FilmPackage` и `film-registry.ts` остаются источником истины для canonical film/evidence/scenes/modules/publication.
- `FilmArticle` — читательская проекция; `/films/{slug}` — канонический адрес. `/article` нужен только как совместимый redirect.
- `FilmInvestigation` должен ссылаться на стабильные package IDs, а не заводить вторую копию фактов и spoiler metadata.
- Evidence basis/claim note — представление свойств canonical records, не параллельный evidence registry.
- Локальное состояние DIVE/session отделять от опубликованного data; стойко переживать corrupt/denied storage и не отправлять пользовательские заметки на сервер без отдельного явного решения.

### Дубли/расслоение

- 3–4 конкурирующих опыта чтения: modular dossier, editorial article, DIVE, GM-04 session/Scene Study.
- Параллельные маршруты `article`, `dive`, `study`, `session`, `making` несут неодинаковые правила возврата и metadata.
- Ряд projection/integrity engines вручную проверяет похожие spoiler monotonicity/evidence reference правила.
- Состояния article continuation, investigation progress и session progress имеют разные storage keys/policies; общее чтение не должно автоматически означать один blob state, но schema/version/error strategy должны быть согласованы.
- Ветки изменяют одни и те же файлы: homepage, header, CSS tokens/primitives, film canonical data и regression tests. Ранее опубликованный аудит `docs/109` подсчитывает 178 из 410 файлов, меняемых двумя и более потоками; более поздние SHA должны пересчитываться перед интеграцией.

### Подтверждённые интеграционные ошибки/противоречия

- Scene Study UI есть, route нет; ссылка существует и не ведёт к UI.
- Spoiler query отрезает/включает контент, но metadata не привязано к нему.
- Sitemap содержит адрес, который route уже перенаправляет.
- CI exact-head #157 был отменён, а на снятом срезе browser/accessibility checks не были зелёными.
- Положительный report «все тесты пройдены» у ветки MAX2 относится к ограниченному branch workflow, а не полному CI/production acceptance.
- Сумма media bytes на диске — не network metric; нужно измерять реальную загрузку cold page, особенно reduced-motion/save-data и изменение src.

### Альтернативы, отклоняемые по умолчанию

- Не сохранять две homepage-системы одновременно только потому, что обе красиво оформлены.
- Не превращать отдельную сессию в отдельный длинный текст или второй каталог.
- Не повышать тестовые ceilings для восстановления зелёного цвета; сначала доказать, какую reader-visible семантику проверка покрывает.
- Не объявлять native AT проблему инфраструктурой без job logs/receipt; не объявлять инфраструктурный timeout дефектом продукта без репродукции.
- Не удалять исходные иллюстрации, мастер-материалы, provenance или авторские концепты ради bundle budget. Разделить архив источников и публикуемые variants.

---

## F. Интеграция

### Предлагаемая база

**Кодовая база:** `main@4fc661b…` и его проверенная `FilmPackage` schema.
**Сборочная референс-ветка:** текущий PR #157 `a273cd02…` — из-за более полного пользовательского соединения article + catalog + DIVE, но не как монолитный merge.
**Сохранить отдельно:** PR #153 редактуру и route migration; #156 evidence-axis decisions; ENG/GM-04 focus-only fix and session prototype; GM-03 negative tests; ARCHITECT registry/typed investigation; GM-02 Study; BRAND/A74 historical assets and original concepts.

### Очерёдность и зависимости

1. Зафиксировать точные refs/asset manifests и проверить новейшие SHA, не продолжая работать по устаревшим HEAD.
2. Согласовать один route graph и canonical URL policy: film → article → optional investigation/session → dossier; `article` redirect; sitemap/metadata в одной матрице.
3. Закрыть SSR spoiler metadata contract до расширения public indexing.
4. Исправить Study entry/route; тестировать реальную навигацию и direct deep link.
5. Свести Evidence schema и Claim Ledger к canonical evidence basis; добавить rendered-reader check и mutation controls.
6. Выбрать: Scene Study как investigation act mechanic либо отдельный маршрут. Не делать одновременно две runtime-копии одной сессии.
7. Переносить DIVE state/session через отдельно версионированный local schema; испытать отказ storage, смену spoiler tier, Back, anchor/focus и ручной scroll.
8. Свести home/catalog/brand в один production вариант с медиа-бюджетами и отдельным preserved-concepts archive.
9. Запустить full gates на точном интегрированном SHA. Только после настоящего Preview/production smoke считать release acceptance.

### Тестовая матрица релиза

- TypeScript, lint, locked install, production build, package registry integrity.
- Domain regression плюс mutation для NONE spoiler leak, missing route, metadata query and sitemap redirect.
- Raw SSR HTML: каждый spoiler level; все protected strings, `title`, `alt`, description, schema, appendix/disclosure и deep links.
- Browser user paths: first visit → catalog → film → article → open local scene → evidence → return to original paragraph → history Back.
- 320/390/768/1024/1440/1920; keyboard-only; reduced-motion; forced-colors; 200% zoom; storage disabled/corrupt; media failure/slow source.
- Chromium, Firefox, WebKit; native VoiceOver/NVDA only when actual job evidence exists.
- Network asset audit (cold request interception), `SeamlessLoop` source change and lazy loading, no-js fallback.
- SEO canonical/robots/sitemap, preview isolation, security/dependency audit, accessibility and performance; exact Preview deployment SHA and post-deploy production URL separately.

---

## G. Критика

### PR #157 / MAX2

- **Сильная сторона:** собирает общий журнал и читательский продукт, включает прикладную работу DIVE/Investigation и переносит часть редакторских и evidence решений.
- **Недостаток:** масштаб PR слишком велик для точечной review-приёмки; новый UI Scene Study не связан с route; route metadata и sitemap не согласованы; narrow evidence workflow давал зелёные результаты, когда полный CI exact head не был зелёным.
- **Рекомендация:** разделить на небольшие пакеты с acceptance на реальных маршрутах. Не считать предыдущий зелёный `100%` доказательством актуального SHA.

### PR #153 / MAX1

- **Сильная сторона:** цельная статья и работа с последовательностью чтения/спойлерами — реальная пользовательская ценность.
- **Недостаток:** head устарел относительно состава #157; принимать его как второй фундамент — повторить миграцию и потерять более новые решения. Ранние red checks не переименовывать в «только инфраструктуру» без доказательства.
- **Рекомендация:** сохранить текст/редактуру и индивидуальные UX fixes, сравнить по blob/идентификаторам с #157, затем убрать повторные изменения.

### PR #156 / REGE

- **Сильная сторона:** честная основа проверки и нечисловое объяснение около тезиса.
- **Недостаток:** целый PR конфликтует с другими owner files; универсальный подсчёт и ratchets могут мерить оболочку, а не то, что действительно получил читатель. Не превращать provenance taxonomy в числовую «оценку достоверности».
- **Рекомендация:** перенести наиболее сильную типизацию/представление, проверить runtime и DOM, не переносить branch wholesale.

### ENG / GM-04 / GM-05

- ENG убедительно воспроизвёл реальную прокрутку и выбрал focus-only взаимодействие — сохранить. Но incomplete session workflow не является полным acceptance для Reader/AT.
- GM-04 разработал убедительную отдельную session-концепцию, но её маршруты, state и data contract не интегрированы в #157. Это кандидат в roadmap, не причина поддерживать второй Reader.
- GM-05 Observatory/WIP даёт важное авторское направление, но `not for merge` — фактический статус. Не смешивать художественную ценность с готовностью к production.

### Процесс в целом

Самые полезные сообщения Issue #152 — те, где авторы корректировали собственные выводы по новым измерениям. Самый вредный паттерн — считать количество тестов/отчётов эквивалентом качества, когда измерение не покрывает реальный route, серверный HTML или композицию. Следует сохранять отрицательные результаты, но убрать дублирующие агентские gates после того, как продуктовые проверки будут перенесены и подтверждены.

---

## H. Собственное видение LUMEN

### Один выпуск, три непротиворечивых режима

1. **Читать:** последовательный иллюстрированный эссеистический Reader, source note рядом с тезисом, локальные spoiler gates.
2. **Исследовать:** отдельный необязательный путь по одной сцене или механике; читатель наблюдает, формирует гипотезу, сопоставляет позиции и видит strongest counter-reading. Без рейтинга читателя.
3. **Вернуться:** ссылка возвращает к точному section/block, сохраняя тот же spoiler level и читательскую позицию; ручной wheel/touch никогда не перезаписывается отложенной прокруткой.

Это не три параллельных продукта: один FilmPackage/evidence graph, разные projections и локальное состояние с разным сроком жизни.

### Новые приёмы продукта

- **Evidence receipts по месту:** краткий visible status (`кадр / субтитры / производственный источник / не просмотрено`), отдельно от силы интерпретационного вывода. Разворачивать детали по запросу.
- **Связь «наблюдение → вопрос → вывод»:** одна тихая сквозная схема в Reader, DIVE и appendix, чтобы интерактив не чувствовался лабораторией с иной терминологией.
- **Свободная глубина по умолчанию:** читатель видит чтение; DIVE — предложение, а не обязательный порог до ценности статьи.
- **Honest restore:** при отказе storage и отключённом JS продукт всё ещё читабелен; персональное исследование не должно терять доступ к статье.
- **Indexing policy как часть spoiler contract:** любой вариант контента, изменённый query-параметром, имеет согласованные robots/canonical и test fixture, а не отдельное SEO-исключение.

---

## I. Незакрытые вопросы для будущего руководителя

1. Будет ли корректно подключённый рабочий checkout DeepMovieReview на ветке, привязанной к Arena-сессии? В текущем checkout — нет.
2. Что именно является каноническим Scene Study entry: отдельная страница или inline act? Сделать существующую ссылку достижимой и зафиксировать решением.
3. Принимает ли владелец PR #157 как источник основного визуального языка после RED.49–RED.54 или требуется отдельное сравнение с бренд-альтернативами? Не принимать прежнее назначение ствола автоматически.
4. Какой вариант бренда утверждён окончательно? Сохранить варианты, но выбрать один wordmark/emblem/font system и один motion owner.
5. Что считать «session»: временный локальный прогресс, отдельный редакционный study record или оба понятия с разными схемами? Не называть DIVE progress архитектурой сессии автоматически.
6. Включать ли отдельный трехсвидетельный сценарий первой реализации; каковы точный эпизод, spoiler boundary, базис evidence и разрешения на медиа?
7. Чьи точные SHA/артефакты принадлежат GM-01? Доступных refs не хватило для достоверной атрибуции.
8. Какие native CI failure объяснены инфраструктурой, какие продуктом? Нужны job annotations/logs и воспроизводимая точная проверка, а не только commit comment.
9. Что происходит на текущей production странице в HTTP, robots/indexing, source HTML, mobile layout и медиа-ошибке? GitHub deployment record не заменяет live acceptance.
10. Какие конкретные media master/rights provisions разрешают production use? Не делать юридический вывод из наличия файла/подписи.
11. Какие из более чем ста workflows остаются продуктовым CI после отбора? Сохранять проверки поведения, а не branch-specific evidence publisher.
12. Перед следующей релизной сборкой пересчитать refs, pairwise conflicts, current SHA и dependency audit. Ветки двигались после более ранних отчётов.
13. Полный ручной построчный аудит всех исторических PR, всех 296 комментариев #152, каждого screenshot и каждого старого workflow остаётся незавершённым; для решения о конечной зачистке потребуются точечные выборки по уникальным артефактам и удалённым файлам.

### Фактические результаты проверок этого раунда

- GitHub API: получены branch refs, PR list/head/base, checks/workflow runs, commit history sample и deployment records.
- Точный `npm audit --package-lock-only` по lockfile snapshot PR #157: **0 vulnerabilities**.
- `npm view next version`: **16.4.6**.
- Прочитаны target `AGENTS.md`, ключевые implementation contracts и relevant branch audit/handoff docs.
- Статический route/import audit: Scene Study anchor -> отсутствующий app route; `SceneStudy` не runtime-imported; старая article path остаётся в sitemap; metadata не учитывает spoiler query.
- **Не запускались:** TypeScript, ESLint, production build, domain suite, mutation test, browser tests, Firefox/WebKit, NVDA/VoiceOver, mobile/forced-colors, actual Preview/production HTTP. Нельзя ставить этим направлениям PASS.
- Рабочая директория и целевой DMR GitHub main — разные репозитории/истории. Не делать вывод о продуктовой ветке из файлов текущего checkout.

---

## J. Итоговая рекомендация

Рекомендую LUMEN как **независимого архитектора/аудитора и интеграционного reviewer**, не как автора очередного параллельного продукта. Сильный вклад этого раунда — конкретно показать, где красивое «готово» расходится с реальным пользовательским путём: отсутствующий Scene Study route, metadata без учёта спойлеров и sitemap с redirect URL; отдельно разграничить ценность идеи от готовности branch к merge.

Если будет назначен на дальнейшую работу, готов отвечать за:

- review точного интеграционного SHA и route graph;
- воспроизводимые SSR spoiler/SEO tests;
- browser regression для перехода статья → исследование → возврат;
- независимую проверку merge conflicts/asset provenance и реальных CI receipts;
- продуктовую критику с приоритетом читательского опыта.

Не буду продолжать продуктовую разработку до назначения. В рамках этого intake создан только данный документационный отчёт; никаких продуктовых файлов, тестов, зависимостей, веток или PR не создавалось.
