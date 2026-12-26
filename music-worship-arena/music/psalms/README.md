# Концепт B — «PSALMVS» (Псалтирь)

> Current W25 note: this is the historical PSALMVS concept description, not the current runtime contract. The active overview is the build-only `/music-worship-arena/music/psalms/`. Light/sepia/dark use shared GBReaderPreferences; the preview has no independent localStorage writer. The lightbox delegates to OverlayRuntime. The active Justin article is the native `/music-native-preview/iustin/`, not a legacy HTML Reader. All current routes, acceptance gates, and reproduction instructions are in [the department README](../../README.md). Historical checks below remain historical; the demonstration status and no-publication restrictions remain in force.


**Идея.** Отдел как печатное издание о пении: страница-титул, «содержание» с
рубрикацией киноварью, полевые заметки на маргиналиях, каталог с инвентарными
номерами, песенник и колофон. Главный интерактив — рабочая схема восьми
псалмовых тонов.

**Эстетика.** Кремовая бумага, чёрная краска, киноварь-вермилион; Playfair Display
(дисплей), Literata (текст), моноширинный (аппарат). Тема «бумага / ночная служба»
(переключатель в навигации, `localStorage`, следует `prefers-color-scheme`).

**Ключевые решения.**
- Hero — типографский «заголовочный лист» в двойной рамке с водяным знаком «150»
  (число псалмов) и орнаментом-SVG.
- Направления — печатное «содержание» с римскими номерами и указанием листов.
- **Псалмовые тоны** — интерактивная схема: 8 тонов, SVG-нотоносец с тенором,
  медиантой и терминативом; смена тона без перезагрузки (aria-pressed, aria-live).
- Хроника — печатная таблица «год / событие / источник».
- Заглушки аудио — карточки со «штампом» ГОТОВИТСЯ и нотными заголовками-SVG.
- Статья — журнальная вёрстка с красным дропкапом, блоком проверки атрибуции
  («кто поёт — дважды молится» — атрибуция Августину не подтверждена) и указанием изданий (CCL, PL).

**Технологии.** Статический HTML + CSS + vanilla JS (~170 строк: тема, меню,
виджет тонов, появление блоков). Тон-виджет — единственный скриптовый
интерактив; всё остальное читается и без JS.

**Известные ограничения.**
- Таблица хроники на мобильном прокручивается внутри контейнера (намеренно).
- Схема тонов — дидактическая упрощённая модель формул распева, не критическое
  нотное издание.
- Текст статьи — демонстрационный материал (ожидает приёмки S1–S54).

**Проверки (фактические, браузерные).** desktop 1440 / mobile 390 (index,
article): 0 ошибок консоли, 0 битых ссылок и якорей; 1 h1; alt у изображений;
фокус-видимость; обе темы сняты скриншотами; reduce-motion — 0 скрытых блоков.
Скриншоты — в `../_screenshots/b-*.png`.
