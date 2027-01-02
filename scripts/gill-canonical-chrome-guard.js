#!/usr/bin/env node
/*
 * Guard: Gill mobile chrome retains accessible, source-backed controls.
 *
 * Mobile and desktop intentionally use different settings affordances:
 * the compact mobile bar uses the canonical shared sliders trigger to open
 * GillReaderSettingsSheet, while the desktop rail keeps its own matching
 * settings trigger. The two-state sun/moon theme control remains in the rail;
 * mobile changes theme through the same settings sheet, synchronized by the
 * mobile-bar adapter. Do not assert mobile-only SVGs against the desktop rail
 * or reject the owner-selected sliders icon as an obsolete fallback.
 *
 * Проверяет исходную разметку и единственного владельца interaction — сборка
 * не нужна. Запрещено: самодельный theme-cycle/text glyph, legacy bundle and
 * post-render DOM patching/removal of native Reader controls.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const problems = [];
function read(rel) { return fs.readFileSync(path.join(ROOT, rel), 'utf8'); }
function ok(msg) { console.log('✅ ' + msg); }
function bad(msg) { problems.push(msg); console.log('❌ ' + msg); }
function must(hay, needle, label) { hay.includes(needle) ? ok(label) : bad(`missing: ${label}`); }
function mustNot(hay, needle, label) { !hay.includes(needle) ? ok(`no ${label}`) : bad(`REGRESSION — forbidden present: ${label}`); }

console.log('\n═══ Gill mobile-chrome ownership guard ═══\n');

const bar = read('src/components/article-pilots/gill-series/GillSeriesMobileBar.astro');
const rail = read('src/components/article-pilots/gill-series/GillSeriesRail.astro');
const settings = read('src/components/article-pilots/_shared/ReaderMobileSettingsButton.astro');
const chrome = read('src/components/article-pilots/_shared/series/SeriesReaderChrome.astro');
const search = read('js/search.js');
const marginalia = read('src/components/article-pilots/gill-series/GillMobileMarginalia.astro');
const mobileMenu = read('src/components/article-pilots/_shared/ReaderMobileMenuTrigger.astro');

// ── Mobile search stays in the top bar, never duplicated inside Analytics ────
must(bar, 'class="gb-icon reader-mobile-top-search"', 'мобильная кнопка поиска сохранена в верхней панели');
must(bar, 'data-fc-action="search"', 'мобильный поиск использует каноническое действие');
must(bar, 'data-search-src={searchRuntimeSrc}', 'поиск загружает адресную версию канонического runtime');
must(bar, 'data-palette-css={searchPaletteCss}', 'поиск гарантирует стили палитры при ленивой загрузке');
must(bar, 'aria-label="Поиск по сайту"', 'мобильный поиск имеет доступное имя');
must(bar, '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"', 'у мобильного поиска есть встроенный SVG-значок');
must(search, "[data-fc-action='search']", 'sitewide search owner обрабатывает data-fc-action="search"');
mustNot(marginalia, 'gbr-marginalia-search', 'дубликат «Поиск по сайту» внутри вкладки «Аналитика»');
must(marginalia, "refs.classList.add('gbr-scripture-group')", 'группа «Писание» адресно помечена для удаления верхней линии');
must(marginalia, 'details.gbr-scripture-group {border-top:0!important;', 'у группы «Писание» удалена нежелательная верхняя линия');
must(bar, "matchMedia('(max-width:363px)')", 'избранное остаётся в шапке при ширине 390px');
must(bar, 'const targetCentre = (home.right + play.left) / 2', '«Аналитика» optically centres between Home and Play');
mustNot(bar, 'slot.getBoundingClientRect()', 'later slot clamp that pulled the visible label left');
must(bar, '@media(max-width:374px)', '320–374px keep the Analytics label on the same row as its book mark');
must(bar, 'flex-direction:row!important', '«Аналитика» никогда не перестраивается в столбик');
mustNot(bar, 'flex-direction:column', 'стек «иконка над подписью» у Analytics');
if (/\.reader-mobile-menu-trigger\s+span\s*\{[^}]*display\s*:\s*none/i.test(bar)) bad('hidden Analytics label');
else ok('Analytics label stays visible');
must(bar, '@media (max-width:339px), (min-width:364px) and (max-width:374px)', 'canon: four trailing actions stay in the header from 364px up');
must(mobileMenu, 'aria-label={mode === \'research\' ? \'Открыть раздел «Аналитика»: определения и контекст статьи\'', 'Analytics keeps its complete accessible name');
must(bar, 'overflow:visible;text-overflow:clip;white-space:nowrap;', 'the full word «Аналитика» is not ellipsized');
must(bar, 'translate:3.25px 0;', 'slightly larger Search glyph preserves balanced visible icon gaps');
must(marginalia, 'global track is top/bottom anchored', 'полоса текущей римской части следует за раскрытой высотой оглавления');
mustNot(marginalia, 'height:38px;', 'обрезанная короткая полоса у римской цифры');

// ── Sitewide two-state theme control remains on the desktop rail ──────────────
must(rail, 'class="gb-icon gb-theme-toggle"', 'канонический .gb-theme-toggle присутствует в рейле');
must(rail, 'data-fc-action="theme"', 'тема делегирована sitewide toggleTheme');
must(rail, 'theme-icon-sun', 'SVG-солнце (.theme-icon-sun)');
must(rail, 'theme-icon-moon', 'SVG-луна (.theme-icon-moon)');
must(rail, 'r="4.5"', 'солнце — канонический circle r=4.5');
must(rail, 'M21 12.8A9 9 0 1 1 11.2 3', 'луна — канонический полумесяц path');

// ── Mobile settings trigger delegates to the one Gill settings sheet ──────────
must(bar, '<ReaderMobileSettingsButton engine="series" top />', 'мобильный Gill монтирует общий Settings trigger');
must(settings, "id={isSeries?'mobSettingsBtn':'hmSettingsBtn'}", 'shared trigger has the canonical Gill control id');
must(settings, "data-gill-settings-open={isSeries?'':undefined}", 'shared trigger delegates to the Gill settings-sheet owner');
must(settings, "aria-controls={isSeries?'gillSettingsOverlay':'hmSettings'}", 'shared trigger exposes its controlled settings dialog');
must(settings, 'Настройки чтения: тема, шрифт и вид текста', 'trigger announces the available settings');
must(settings, 'M4 7h10M18 7h2', 'compact Settings trigger uses the selected sliders affordance');

// ── Desktop trigger opens the same settings sheet ─────────────────────────────
const frame = read('src/components/article-pilots/_shared/ReaderRailFrame.astro');
const desktop = read('research/reader-w57-pilot/assets/reader_universal_preview.js');
for (const removed of ['np-u-legacy-utility-actions','np-u-left-head','np-u-left-foot','np-u-type-open','np-u-type-compact','np-u-argon-wordmark']) {
  mustNot(desktop, removed, 'duplicate desktop rail: ' + removed);
}
must(read('src/components/article-pilots/_shared/ReaderRail.astro'), '<ReaderRailFrame kind="article"', 'articles mount the shared Reader frame');
must(rail, '<ReaderRailFrame kind="series"', 'series mounts the shared Reader frame');
must(read('src/components/article-pilots/_shared/ReaderRail.astro'), '<ReaderRailFrame kind="article"', 'articles mount the shared Reader frame');
must(frame, "const seriesSheet = series || settingsTrigger === 'gill'", 'native sheet selection stays explicit');
must(frame, "id={series ? 'railSettingsBtn'", 'stable native series trigger');
must(frame, "data-gill-settings-open={seriesSheet ? '' : undefined}", 'desktop delegates to the original sheet');
must(frame, "aria-controls={seriesSheet ? 'gillSettingsOverlay' : 'hmSettings'}", 'desktop trigger identifies the native dialog');
must(frame, '<ReaderShareIcon />', 'one Share icon for mobile and desktop');
must(frame, '<ReaderPdfIcon />', 'one PDF icon for mobile and desktop');

// ── Forbidden custom cycles and glyph-based fallbacks ─────────────────────────
mustNot(bar, 'data-gill-theme-cycle', 'самодельный theme-cycle (text-glyph)');
mustNot(bar, 'class="theme-glyph"', 'text-glyph ☀/◐/☾ в разметке');
mustNot(bar, 'M19.4 15a1.65', 'gear icon incorrectly substituted for compact settings trigger');

// ── Theme sync must exist (mobile sheet presents the rail-owned theme state) ──
must(bar, 'syncGillThemeSegment', 'синхронизация сегмента «Тема» листа настроек');

// ── Native ownership: never load and then delete legacy controls ───────────────
must(chrome, '<ReaderActionsRuntime />', 'native ReaderActionsRuntime является владельцем interactions');
mustNot(chrome, 'enhancements.js', 'legacy enhancements bundle на Gill routes');
mustNot(chrome, 'MutationObserver', 'observer-патч удаления reader controls');
mustNot(chrome, "matches('.reader-setting-btn')", 'runtime-удаление .reader-setting-btn');
mustNot(chrome, 'gbLegacyReaderSettingsRetired', 'переходный legacy-retired marker');

console.log('');
if (problems.length) {
  console.log(`❌ GILL CHROME GUARD FAILED — ${problems.length} проблем(ы). Откат к до-канонному хрому запрещён (референс v2.9).`);
  process.exit(1);
}
console.log('✅ Gill mobile chrome ownership and accessible control contracts pass.');
