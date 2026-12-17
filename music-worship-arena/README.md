# GB DESIGN ARENA — отдел «МУЗЫКА И БОГОСЛУЖЕНИЕ»
## Текущая архитектура · изолированная GitHub-ветка, без публикации

**Миссия:** большой музыкальный отдел христианского проекта GB (gospod-bog.ru):
христианская музыка, пение, гимны, псалмы, хвала и богослужение — от Псалтири
Давида и храмовых левитов до современного пения.

---

## 1. Решение владельца (раунд 2)

- **PSALMVS сохранён** как визуальное направление отдела и перенесён в архитектуру
  как страница направления «Псалмы» (`/music/psalms/`). Художожественный язык,
  типографика, палитра, интерактив (8 тонов, темы, лайтбокс) сохранены и развиваются.
- **Концепты A «CODEX CANTUS» и C «ГОЛОСА ВЕКОВ» сняты с развития** по решению
  владельца: серверы остановлены, изолированные результаты удалены из рабочего
  дерева (история ветки сохранена), из галереи Preview убраны.
- **Архитектура отдела пересмотрена**: не «отдел раннего христианства», а большой
  музыкальный отдел; Ветхий Завет — фундамент содержания.

## 2. Структура (маршруты прототипа)

```
music-worship-arena/
  music/                      → /music/ — ГЛАВНАЯ отдела («Большая партитура»)
    index.html                  собственная идентичность: орган-арка, нотный стан,
                                указатель 11 направлений с превью, полоса ВЗ, PSALMVS
    css/dept.css                общий хром отдела (навигация, кнопки, подвал)
    css/home.css, css/ot.css    стили страниц
    js/dept.js, js/home.js      рантайлы (меню, reveal, превью-указатель, «наверх»)
    img/                        6 сгенерированных образов (орган, хор, ноты, инструменты…)
  music/psalms/               → /music/psalms/ — PSALMVS (сохранённая концепция B)
    index.html                  Псалтирь: 5 книг, 8 тонов (схема с контуром), анатомия
                                псалма (параллелизм, иврит), хроника, каталог, песенник
    css/, js/, img/             исходные ассеты концепции без потерь
  music/ot/                   → /music/ot/ — «Музыка и пение в Ветхом Завете»
    index.html                  песнь Моисея и Мириам, псалмы восхождения, храмовое
                                пение (#hram), глоссарий инструментов Псалма 150
  music/history/iustin.html   → статья «Иустин Мученик: богослужение и гимны II века»
                                на изолированной визуальной реплике Reader GB — серийный
                                ридер GillSeriesRail (gbs2): тёмный рейл с кольцом
                                «Прогресс чтения», карточки частей с римскими
                                номерами и лентой, «Сейчас читаете», оглавление
                                части с точками-треком и прогресс-заполнением,
                                hero-баннер серии; правый кластер — SVG-глифы
                                1-в-1 с движком (panel-right-open/close, sun/moon-
                                морф, эмбер-кольцо + бейдж «1×», bookmark); настройки
                                «День/Ночь» + кегль
                                (music/css/gbs-engine.css + music/js/gbs-engine.js)
  index.html                  → галерея отдела для Preview
  BRIEF.md, JUDGMENT.md       → конкурсные документы (история раунда 1)
  _screenshots/               → QA-снимки текущих страниц
```

**Направления-заготовки** (в указателе главной, статус «готовится»): песни и гимны
Нового Завета, древняя гимнография, средневековое пение, Реформация, авторы и
композиторы, русская гимнография, современное пение.

## 3. Preview

- **Главная отдела:** `http://localhost:4311/` → `…/music/index.html`
- **PSALMVS:** `http://localhost:4312/` → `…/music/psalms/index.html`
- **Ветхий Завет:** `http://localhost:4313/` → `…/music/ot/index.html`
- **Статья об Иустине:** `http://localhost:4314/` → `…/music/history/iustin.html`
- **Галерея:** `http://localhost:4311/music-worship-arena/index.html`

В интерфейсе Arena — выпадающее меню Preview («Музыка · ГЛАВНАЯ», «PSALMVS ·
Псалмы», «Ветхий Завет», «Статья · Иустин»); обновляйте кадр кнопкой ⟳.
Ссылки `localhost` из чата в браузере не работают — окно Preview и есть просмотр.

## 4. Связность страниц

- Единая навигация отдела (`d-bar`) на всех страницах: Главное · Псалмы ·
  Ветхий Завет · Ранняя Церковь · Направления · GB.
- PSALMVS сохраняет собственный верхний бар GB (преемственность с сайтом) —
  навигация отдела ложится сверху; переходы между главной и Псалтирью — в 1 клик.
- Общие токены: бумага/тушь/киноварь (из PSALMVS) + латунь и глубокий «органный»
  тёмный для полос главной. Playfair Display · Literata · JetBrains Mono ·
  Noto Serif Hebrew (еврейские образцы в разделе «Как устроен псалом»).

## 5. Исторические проверки Arena (до W03; требуется повторный прогон)

- Аудиты (`_qa/browser-tools/audit.mjs`): главная, PSALMVS, ВЗ, статья —
  **PASS** на 1440 / 834 / 390; 0 ошибок консоли; 0 битых ссылок и якорей;
  1 h1; alt у изображений; skip-link; фокус-видимость.
- Читатель статьи (проверено браузерно): прогресс 0% вверху страницы,
  scrollspy оглавления + метро-трек, фильтр меню разделов, переключение
  тем и кегля (на прежней версии прототипа), окно источника (чипы),
  Escape/фокус-возврат, мобильные ящики (меню/оглавление/текст/наверх).
- `prefers-reduced-motion: reduce`: 0 скрытых блоков на всех страницах.
- Скриншоты: `music-*`, `psalms-*`, `ot-*`, `iustin-*` (день/сепия/ночь/моб.) —
  в `_screenshots/`.
- Ссылки разделов GB (`/articles/`, `/biografii/` и др.) — проверены аудитом;
  `/app/` — реальный маршрут GB без статической сборки в песочнице
  (список KNOWN_PRODUCTION_ROUTES в audit.mjs).

## 6. Ограничения

- Прототип запушен в ветку Arena; PR и публикация не создавались. MAIN и protected paths не изменялись.
- Аудио — визуальные заглушки (по правилам этапа).
- Текст статьи об Иустине — явно помеченный демонстрационный материал
  (цитаты верифицированы: 1 Апол. 13, 65–67; Aug. Enarr. Ps. 72,1, CCL 39).
- Разделы «готовится» — честные заготовки в указателе, не выдуманные страницы.
- Полная интеграция в GB (route-profile `/music/`, page-ownership, кеши, аудиты
  валидации) — отдельный SYSTEM-этап после утверждения дизайна владельцем.

## 7. История раунда 1

Три изолированных концепта (A · CODEX CANTUS, B · PSALMVS, C · ГОЛОСА ВЕКОВ)
с общим брифом и оценками — см. `JUDGMENT.md`. Победитель раунда 1 — PSALMVS;
его язык положен в основу отдела.

## 8. W03 — контракт изолированного preview

- Один контроллер `music/js/preview-ui.js` для меню, модальных окон и настроек preview; production-ключи читаются только как начальные предпочтения, никогда не изменяются.
- Избранное в preview имеет идентификатор материала. Реальная интеграция использует GBFavoriteStore. ReaderState, ReaderPreferences, ReaderTTS и SeriesReaderChrome должны быть единственными владельцами соответствующих production-функций.
- Все прототипные страницы noindex; маршруты не публикуются автоматически. Не добавлять каталог Arena в public/dist.
- Каноническая интеграция: native Astro routes, defineSeriesConfig, SeriesReaderChrome, route-profiles, migration/page-ownership.json и редакционное утверждение материала. Прототипные контроллеры в production не переносить.
- Регрессионный тест: `node music-worship-arena/qa/preview-contract.cjs`. Ранее сохранённые скриншоты — история, не доказательство W03. Нужен свежий Chromium/WebKit, mobile/no-JS, screenshot matrix.

## 9. W04 — браузерная коррекция

- Реальный прогон W03 выявил overflow на 320 px и WebKit focus-return. Исправлены причины: узкие заголовки, flex-разметка, explicit dialog trigger. Таблица хроники сохраняет источник на всех ширинах.
- В PSALMVS один глобальный бренд в шапке; второй бар — контекстная идентичность Псалтири. Ночной хром согласован с палитрой издания.
- Для повторного прогона: `python music-worship-arena/qa/preview-browser.py` (Python Playwright + установленные Chromium/WebKit). Запуск поднимает только локальный временный HTTP-сервер и сохраняет отчёт/скриншоты во внешнюю временную папку. Закрытое изображение лайтбокса без src не считается битым ресурсом; открытое проверяется отдельно.

## 10. W05 — происхождение изображений и редакционная точность

По журналу Arena растровые образы отдела — сгенерированные иллюстрации, SVG-витрины — условные схемы. Не выдавать их за фотографии подлинных экспонатов или факсимиле. Уточнены подписи, alt и разница между описанием воскресного собрания в 1 Apol. 67 и упоминанием гимнов в 1 Apol. 13. Для публикации настоящих музейных экспонатов отдельно проверять происхождение, права и ссылки на оригиналы. Исторические локаторы сохраняются.


## 11. CANTUS W01 — editorial hierarchy and keyboard bypass

- Mode: LANE; owner: CANTUS, integration: MAX MUSIC. Base/rollback:
  \`ea46bf228aea79e6e9c2264b8e0d4b11f8bfdea3\` (Arena W05);
  MAIN observed \`7de3dfafc06a7b47a8902dd52b565997db2fbcff\`.
  Only \`music-worship-arena/**\` preview source and its existing QA were changed;
  no shared production Reader/runtime, route registry, or other agent ref was changed.
- Source commit: \`3a8faf4f2e14b90b7393c6dbdbb6acf4de54305f\`.
  Branch: \`lane/music-cantus-visual-2026-12-15\`. No PR/production publication.
- Baseline exact-head browser matrix: 160/160. New regression probes:
  title precedes article artwork, provenance is a figcaption, PSALMVS has its own H1,
  OT artwork retains 4:3, and keyboard bypass is hidden until focus and reaches
  the content via Tab/Enter. The first candidate exposed WebKit skipping links
  without an explicit tab stop (28 failures); fixed with tabindex=0 on the skip link
  and tabindex=-1 on the destination. No original checks removed or relaxed.
- Final source exact-head result: 258/258 (Chromium/WebKit, 320/390/768/834/1024/1440/1920,
  dark/light, sepia transition, reduced motion, no JS, interaction checks);
  Node preview contract PASS; git diff --check PASS.
- Visual changes: removed duplicated title/ornament overlay and image parallax;
  preserved the original artwork, corrected intrinsic dimensions and attribution;
  restored the PSALMVS edition masthead; repaired OT artwork sizing; unified the
  preview skip-link CSS. This is a bounded visual wave, not owner visual approval.
- Fresh comparison boards: [desktop](_screenshots/cantus-w01-desktop-before-after.jpg),
  [mobile](_screenshots/cantus-w01-mobile-before-after.jpg). Both use real Chromium
  captures of the exact source commits. Full images and report.json remain in
  the local temp evidence folders \`GBMusic_ea46bf22_evidence\` and
  \`GBMusic_3a8faf4f_evidence\`; reproduce with the existing QA commands.
- Integration guidance: use native SeriesReaderChrome, its config-driven rail and
  mobile overlays, ReaderPreferencesHead / GBReaderPreferences, ReaderState,
  ReaderFloatingControlsRuntime, ReaderActionsRuntime and existing guards.
  Do not copy preview JS into production; the owner-sensitive Gill/PremiumControls
  subsystem and PR #2525 are outside CANTUS mutation scope. Theme parity across
  home/OT and PSALMVS, expanded rail/settings witnesses and production integration
  are separate remaining work; no claim of completion.


## 12. CANTUS W02 — cadence, edition themes and live reader chrome

- Owner feedback: replace the eye-like PSALMVS ornament. Replaced with a
  double typographic rule and three short cadence strokes; no purported notation.
- One theme preference owner (\`preview-ui.js\`): Home, OT and PSALMVS use a
  labeled native Day / Sepia / Night selector; article retains its reader controls.
  All use the existing preview storage key and canonical initial fallback.
  Distinct overview palettes, sepia paper/ink, day blue-green rail, sepia leather
  rail and dark blue rail; no production CSS or state owner changed.
- Rail uses its own theme tokens instead of a hardcoded gradient. Improved TOC
  typography and removed edge masking; active count follows existing scrollspy.
  Live corner displays the real current section and percent from the same
  progress owner; hidden panel is inert and outside accessibility tree.
  Width is constrained to available desktop gutter, not over article content.
- Source: \`be6fa678573f1e643452c75f7924f4656ed7b036\`, base W01
  \`9434941d57b27167bd10e10ccc10031112ea6e6a\`.
  MAX MUSIC's concurrent native preview (Arena \`949f44397f1bb303675e9849dd668bbd13ea0979\`)
  is a separate, untouched surface. Do not copy the prototype runtime to native GB.
- Browser QA exact source: 530/530 PASS; two engines,
  all seven viewport widths, all three palettes, actual cross-page theme selections,
  160% font-scale, rail and TOC folding, live progress, 1360/1440 edge clearance.
  Existing tests preserved. Node contract and diff check passed.
- Evidence: [three palettes](_screenshots/cantus-w02-themes.jpg),
  [ornament and reader](_screenshots/cantus-w02-ornament-and-reader.jpg).
  Original viewport captures and report.json in \`GBMusic_be6fa678_evidence\`.
- Integration: transfer the design and confirmed defect evidence to the native
  experiment, not the isolated reader runtime. In particular validate actual
  canonical rail counter and right-corner clearance on native before deciding
  whether shared fixes are needed. Authentic historical media and full native
  certification remain outside this preview wave.


## 13. CANTUS W03 — usable edition index and source cards

- Replaced six partly inert rows with eight real, ordered section anchors.
  Removed fictional folio numbers. Mobile catalog now exposes four available
  and seven forthcoming directions; no status is encoded by opacity alone.
- Eight hymn/author disclosure blocks use native details/summary; the redundant
  delegated script listener was removed. All existing prose retained. Source
  cards identify illustrations, stylizations or diagrams individually and link
  the Justin exhibit to the actual article source section.
- Source: \`8d5516d3eb265689bb1bcff23d4717b0f527f2fa\`, base
  \`6c5210f8976b282047000d6fd8885acc73ef5fa4\`.
- Exact source browser matrix 734/734 PASS (204 additional checks). First
  candidate had one mobile WebKit navigation assertion failure; targeted
  reproduction completed 8/8. The assertion now waits for the destination URL
  before checking the original hash and target. No prior tests relaxed.
  Node preview contract PASS; git diff --check PASS.
- [Comparison board](_screenshots/cantus-w03-edition-navigation.jpg) from real
  Chromium captures before and after the source edits; full screenshots in
  external temporary folders \`GBMusic_W03_before\` and \`GBMusic_W03_after\`.
  Exact source QA report in \`GBMusic_8d5516d3_evidence\`.
- MAX MUSIC native W07 (\`12720fb7425376a6fb557aa776ae0d47bfb12172\`) remains
  separate and untouched. Production remains uncertified. No authentic artifacts
  added in W03; provenance and primary source verification remain research work.


## 14. CANTUS W04 — CHRONICA & MUSEUM

- Source commit: \`06201f51ab60f6de1973c30fe5298eb911cbebab\`.
  Single semantic chronology table; mobile reflows date/event/source in one
  column, with no horizontal scrolling. All nine records retained. Improved
  small-type contrast and replaced generic song note ornament with a rule mark.
- First candidate exposed 42 contrast-only failures; palette corrected, with
  the same 4.5:1 threshold. Final source browser report: 1038/1038 PASS,
  Chromium/WebKit, all seven widths, all three themes, no-JS fallback,
  source semantics, reflow, computed foreground/background contrast, local
  image integrity, lightbox open/close/focus. Previous checks retained.
- First authenticated facsimile: Les Pseaumes / mis en rime francoise par
  Clement Marot et Theodore de Besze. Genève: Thomas Courteau pour Antoine
  Vincent, 1562. Bibliothèque de Genève, BGE Cth 2188 BGE Bb 1940.
  Public Domain Mark. DOI: https://doi.org/10.3931/e-rara-5796.
  Manifest: https://www.e-rara.ch/i3f/v20/1751546/manifest.
  Canvas [37]: https://www.e-rara.ch/i3f/v20/1751546/canvas/13832128.
  Source bytes: https://www.e-rara.ch/download/webcache/1000/13832128.
  Retrieved 2026-12-15; 1000x1563 JPEG, 187304 bytes,
  SHA256 c849eb9a0a53f3ab89a2c37608849c5f648891ff6b5affeac8f0b4adf0f3438c.
  Original delivered JPEG unchanged; visually checked against neighboring
  canvases. No crop or recoloring; local lightbox shows the full scan.
- Rights/production handoff: the institution asks for attribution and a
  voucher copy or notification of the online offering when reproducing the
  document. Credit is in the preview; MAX MUSIC must handle notification
  before/at public publication. This is not a production release.
- Further research candidate: St. Gallen, Stiftsbibliothek, Cod. Sang. 359,
  Cantatorium, c. 922–925, https://www.e-codices.unifr.ch/en/list/one/csg/0359.
  No image imported: rights/leaf selection still to be verified.
- [Visual witness](_screenshots/cantus-w04-chronicle-museum.jpg).
  Original viewport captures: \`GBMusic_W04_visual\`; QA report:
  \`GBMusic_06201f51_evidence\`. Native Reader remains separate, unmodified.


## 15. CANTUS W05 — HYMNARIUM & MUSEUM

- Source SHA \`950d7d30402c2835f8c214a0f1bb24c50de1d03e\`.
  Corrected chronology of Luther's hymn, OLD 100TH / Genevan 134,
  Thomas Ken's doxology and Newton's first publication. Removed unsourced
  quasi-quotation in Luther's author card. Language tags distinguish the
  original excerpts from Russian translations.
- Research references: https://www.hymnologyarchive.com/ein-feste-burg ;
  https://www.hymnologyarchive.com/all-people-that-on-earth ;
  https://www.hymnologyarchive.com/hymns-by-thomas-ken ;
  https://www.loc.gov/collections/amazing-grace/articles-and-essays/timeline/ ;
  https://cowperandnewtonmuseum.org.uk/amazing-grace-/ .
- Replaced four invented profile icons with typographic initials and
  explicit historical roles. These are not portraits. Added a link-only
  Cantatorium reference (St. Gallen, Stiftsbibliothek, Cod. Sang. 359,
  c. 922–925, https://www.e-codices.unifr.ch/en/list/one/csg/0359).
  No manuscript image copied; verify image-level rights and permission
  before republishing (https://www.e-codices.unifr.ch/en/about/terms).
- Browser matrix on exact source: 1262/1262 PASS,
  prior checks retained; new tests cover original-language markup, source
  disclosure links, author signs, archival link-only state and geometry
  under three themes and no-JS. Node contract and diff check PASS.
- [Visual witness](_screenshots/cantus-w05-hymnarium.jpg) from exact source
  captures, full report and screenshots in external \`GBMusic_950d7d30_evidence\`.
- MAX MUSIC native W09 at \`3aca2461fc218e6c2048588c1eeade5d0fc6b36d\`
  is separate and untouched; native production remains uncertified.


## 16. CANTUS W06 — MUSICA VERA

- Source SHA \`217577d74d7981b7951fb6d6d6fc5f16b346f5b8\`.
  Replaced unsupported pitch contours with a sourced register of eight
  initial intonations and a separate structural explanation. Native
  details/summary works without JS. No full cadence or rhythmic notation
  is claimed. Sources: https://en.wikisource.org/wiki/A_Dictionary_of_Music_and_Musicians/Intonation
  and https://archive.osb.org/gen/topics/psalmtones.html .
- Replaced audio placeholders, fabricated durations and decorative scores
  with three clearly planned research directions and links to existing
  materials. Removed unused demo playback runtime and styles.
- Exact source matrix 1902/1902 PASS, 640 additional checks; Node contract
  PASS and diff check PASS. Keyboard disclosures, three palettes, no-JS
  and geometry exercised. All previous tests retained.
- [Rendered evidence](_screenshots/cantus-w06-musica-vera.jpg); original
  images and report.json in external \`GBMusic_217577d7_evidence\`.
  Remote image transfer was unreliable; full personal visual review is
  not claimed. Native production remains outside this preview certificate.


## 17. CANTUS W07 — HYMNARIUM RUSSICUM and W07.2 refinement

- Exact initial source \`c0d005a88d283e2c503bf3f8b5144e96ce0b8e66\`,
  browser matrix 2190/2190. Corrected erroneous 1883 dating to 1902;
  chronological range now includes XX century. Added a bibliography
  with dated records for 1902, 1923 and 1928, reached from Home,
  chronology and audio programme. No fictitious covers, scores or recordings.
- Refined source \`f2aeedb90fbb2cb4cd6a9d9a0f1468e89356f340\`.
  Correct historical witness: Missionerskoe obozrenie, June 1903,
  https://azbyka.org/otechnik/pravoslavnye-zhurnaly/missionerskoe-obozrenie-1903-g-1-polugodie/9_18 .
  Shelfmarks confirmed by RSL: 1923 RZ С/А-4100
  https://search.rsl.ru/ru/record/01009808197 ; 1928 MZ МЗ 189/1345
  https://search.rsl.ru/ru/record/01008995379 .
  Increased tone number column to 64px after visual review of VIII.
- Exact refined browser matrix 2254/2254; independent targeted geometry
  and bibliography check 42/42 (two engines, seven widths, three themes),
  minimum actual glyph-to-text clearance 23.5px. Node contract and diff check PASS.
  [Visual evidence](_screenshots/cantus-w07-russian-hymnody.jpg).
  Full reports and screenshots remain in external \`GBMusic_f2aeedb9_evidence\`
  and \`GBMusic_W07r_target\`.
- Integration witness: executed exact MAX MUSIC stage_music.py from
  Arena \`0f55c15f736209ce23dd3ab6e1f162fe3b4d1e1d\` against refined
  source in a temporary directory. Rewrites: Home 5, PSALMVS 7, OT 3.
  Both #sources fragments preserved, legacy HTML/CSS/JS excluded,
  three overview HTML files marked data-pagefind-ignore.
  MAX W12 actual Pagefind witness is separate; rerun native navigation
  and search contracts on the combined source, using 15 rewrites.
- Open integration defect reproduced in Chromium and WebKit:
  select dark on preview overview, execute the exact MAIN canonical
  preference bootstrap/runtime in the same isolated page context,
  call GBReaderPreferences.setTheme('sepia'), reload overview.
  Canonical owner returns sepia; overview selector still returns dark.
  Root cause: preview-ui.js prioritizes gb:arena:music:preferences:v1
  over gb:reader-preferences:v1. Native integration should use the existing
  GBReaderPreferences.setTheme/get/subscribe API as sole owner, including
  first paint, with no writes to the preview key on native surfaces.
  Verify both directions, reload/back, all three overview pages and themes.
  This is a preference-owner fixture, not a full native route browser run.
  No shared runtime changed; MAX MUSIC owns this integration decision.


## 18. CANTUS W08 — canonical preference owner integration proof

Scope: read-only experiment on a temporary staged copy, not a native Astro
article certification and not a production implementation. Source overview
SHA \`93e94456c6bd8e5e6df9ee414b51060f183b52d9\`; exact MAX MUSIC stage helper
from \`0f55c15f736209ce23dd3ab6e1f162fe3b4d1e1d\`; exact canonical head/runtime
blobs from MAIN \`7de3dfafc06a7b47a8902dd52b565997db2fbcff\`.

Candidate transformation on the disposable mirror only:
- Remove the overview inline preview storage bootstrap; load the canonical
  first-paint script before styles, canonical runtime before preview UI.
- Replace overview theme CSS selectors with the existing data-reader-theme
  attribute (no duplicate theme state or new storage key).
- Bind the existing selector to GBReaderPreferences.get/setTheme/subscribe.
  Remove preview preference/bookmark functions from the staged overview UI;
  retain the existing navigation and modal behavior. No shared source modified.

Exact-source proof 84/84, Chromium/WebKit, 390/1440, light/sepia/dark, three
actual staged overview pages. Checks include stale preview-key isolation,
preservation of font scale and line-height settings, canonical-to-overview
navigation/back and reload, cross-tab updates and overview-to-canonical
updates. Canonical counterpart is a minimal fixture executing the exact
GB preference owner, not the full SeriesReaderChrome. No claim about actual
native Reader back/forward cache, full responsive matrix, disabled JS,
resource loading in the production build or real native route interactions.
The staged selector CSS and screenshots are proof of feasibility only.

Reproduce from a checkout containing the pinned commits and complete
preview/font source (Python Playwright Chromium/WebKit installed):
\`python scripts/music-worship-arena/verify-native-theme-integration.py NEW_EVIDENCE_DIRECTORY\`.
The proof checks source equivalence, retrieves exact Git blobs, operates on
a temporary copy and writes report.json, inputs.json and screenshots to the
explicit evidence directory. No source or remote refs modified by the test.
[Visual evidence](_screenshots/cantus-w08-canonical-theme-proof.jpg).
MAX MUSIC owns integration: use this narrowly scoped proof, then rerun the
real native navigation/Reader/paper/chrome and resource/search contracts on
the combined source. Do not copy the prototype storage owner into production.


## 19. CANTUS W19 — archival rights and release handoff

Rights and institutional records rechecked 2026-12-17. This is a
documented rights decision for the specific archival items, not a
general legal clearance of the department. No image, route, runtime,
production configuration or index was modified in this wave.

### GENEVA-1562-PS1 — PDM / institutional notification outstanding

- Object: Les Pseaumes, French verse by Clément Marot and Théodore
  de Bèze, Genève: Thomas Courteau for Antoine Vincent, 1562.
  Bibliothèque de Genève, BGE Cth 2188 BGE Bb 1940, canvas 37.
- Authoritative catalogue: https://www.e-rara.ch/gep_g/content/titleinfo/1751546
  ; DOI https://doi.org/10.3931/e-rara-5796 .
- The item explicitly carries Public Domain Mark. The general portal
  terms permit unrestricted reuse of PDM documents, including commercial
  use: https://www.e-rara.ch/wiki/termsOfUse?lang=en .
  The specific holding institution additionally asks to be informed,
  to receive a full source citation, and to receive a voucher copy
  and/or the address of the online publication. Treat this as a
  release-handling obligation, not a paid copyright licence.
- Current local asset: music/psalms/img/genevan-psalter-1562-psalm-1.jpg .
  GitHub content metadata independently checked on CANTUS 03af92d0
  and Arena 7790c5b0: identical Git blob
  2f91ab14d491431e06f86dfa0fc233a996f837ef, 187304 bytes.
  Original W04 SHA-256 c849eb9a0a53f3ab89a2c37608849c5f648891ff6b5affeac8f0b4adf0f3438c
  is historical evidence; not newly recomputed in W19.
- The visible PSALMVS credit retains authors, imprint, institution,
  shelfmark, persistent DOI, PDM, and canvas number. Preserve these in
  the final native implementation, including the expanded image view.
- Official institutional contact for voucher copies/notification:
  https://www.e-rara.ch/gep_g ; Ressources numériques, Bibliothèque de
  Genève, Promenade des Bastions 1, CH-1205 Genève;
  alexis.rivier@ville-ge.ch (as listed on that institutional record).
- Release owner: MAX MUSIC. Status: attribution present in design
  source; notification NOT SENT / final public URL not yet assigned.
  Do not substitute a build-only URL or claim notification completed.
  Before/at publication, provide the real public URL and retain a
  dated sent-message or other notification witness in the handoff.
  Keep the existing five build-only routes excluded until promotion.

Suggested notification text (not sent; insert the actual URL and
sender at publication):

> Objet : Signalement de réutilisation — Les Pseaumes, Genève, 1562
>
> Bonjour, Nous souhaitons vous signaler la reproduction d'une page
> de votre exemplaire des Pseaumes (1562), BGE Cth 2188 BGE Bb 1940,
> DOI 10.3931/e-rara-5796, vue 37, dans notre dossier sur l'histoire
> du chant des psaumes. La légende indique la Bibliothèque de Genève,
> la cote et le DOI. Adresse de la publication : [URL publique réelle].
> Nous vous remercions pour la mise à disposition de ce document.
> Cordialement, [nom du responsable].

### STGALL-0359 — CC BY-NC / link-only

- St. Gallen, Stiftsbibliothek, Cod. Sang. 359, Cantatorium, parchment,
  178 pages, around 922–925 (catalogue description also gives 922–926).
  Solo chants of the Mass, staffless neumes; the witness is not a
  recording or evidence of an exact second-century melody.
- Item https://www.e-codices.unifr.ch/en/list/one/csg/0359 ;
  DOI https://doi.org/10.5076/e-codices-csg-0359 .
  The item rights icon resolves to
  https://www.e-codices.unifr.ch/img/frontend/CC-BY-NC.png .
  The general terms distinguish individual noncommercial image use
  from republication; prior written permission is specified for the
  latter: https://www.e-codices.unifr.ch/en/about/terms .
  Do not infer the version of the CC licence from the icon alone.
- Owner library contact for reproduction:
  repro@stibi.ch, listed at
  https://e-codices.unifr.ch/en/about/collections .
- Release status: link-only, no scan imported. If an exact leaf is
  selected for public reproduction, retain its page reference and
  image-level rights, obtain written confirmation for the intended
  online use, and use the required source credit and link. No request
  or permission is claimed to have been sent/received in W19.

### Further historical research candidate: Bay Psalm Book (1640)

Library of Congress exhibition:
https://www.loc.gov/exhibits/bay-psalm-book-and-american-printing/
; music research guide:
https://guides.loc.gov/early-american-sacred-music .
The Cambridge, Massachusetts, 1640 metrical psalter represents the
Puritan practice of congregational Scripture psalm singing. Distinguish
it from later editions: the Library of Congress guide dates the addition
of printed music to the ninth edition (1698). Do not label the 1640
edition as a printed musical score. Link-only research candidate;
exact original-copy digital item, leaf and reproduction rights still
require verification before a scan is imported. Do not substitute a
later facsimile for an original without clear labelling.

### Checkpoint

Current CANTUS source 03af92d0e9fcde6ab5adc23b9b3e1291175397dc;
Arena 7790c5b03530eae40cacfe03efc5fa84ffd9853a; MAIN
d892738bc5a727612502dfc8fc5a1684da46c1bc. The Arena changes since
c4813b9c include three OG crops and overview dialog/runtime changes;
W18 technical certificates do not cover those changes.
Remote workstation result storage failed during W19 inventory; rights
and exact Git object metadata were verified through GitHub and the
institutions instead. No new browser or build result is claimed.
W19 closes the identified item-level rights research and documents the
remaining external release obligations. It does not mark publication,
notification, permission, all-asset provenance, or latest-Arena
integration as completed.

## 20. CANTUS W20 — Bay Psalm Book original-copy identity

Library of Congress online exhibition, object 002.00.00: https://www.loc.gov/exhibits/bay-psalm-book-and-american-printing/online-exhibition.html#obj002 . The 1640 Library copy retains its original binding but lacks its original title leaf. The exhibited open spread is Psalm 23. The separately exhibited complete copy, object 001.00.00, is on loan from David M. Rubenstein, and includes the original title page. Never identify an image of the latter as the original LOC copy. Digital resource candidate https://www.loc.gov/resource/rbc.2008amimp02405/ ; specific image rights/leaf and possible supplied facsimile title require individual verification. No scan imported. LOC music guide confirms printed music was first added in the ninth edition (1698): https://guides.loc.gov/early-american-sacred-music .
