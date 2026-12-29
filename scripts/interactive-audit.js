#!/usr/bin/env node

/* TODO: gill-v16 | gbs2-baptisty | gbs2-hard-texts | astro-series */
/* Gill v16 required: data-gill-v16, .gbs-rail, .gbs-rail-card.is-current, .mobile-bottom-bar, #mobPartTocBtn, #seriesTocOverlay, #partTocOverlay */
/* Gill uses the canonical editorial atlas, not the legacy timeline. */

/**
 * Interactive regression audit for runtime-only bugs that static HTML checks miss.
 * Requires a production-like dist server. Example:
 *   npm run strangler:build:production-like && npm run pagefind:build:dist
 *   python3 -m http.server 8080 --bind 127.0.0.1 -d dist
 *   AUDIT_BASE=http://127.0.0.1:8080 npm run interactive-audit
 */
'use strict';

const path = require('path');
const fs = require('fs');
process.env.PLAYWRIGHT_BROWSERS_PATH =
  process.env.PLAYWRIGHT_BROWSERS_PATH ||
  path.join(process.env.HOME || process.cwd(), '.cache', 'ms-playwright');

const { chromium } = require('playwright');
const BASE = (process.env.AUDIT_BASE || 'http://127.0.0.1:8080').replace(/\/$/, '');

const SERIES_URLS = [
  '/articles/dzhon-gill-istoricheskiy-kontekst/',
  '/articles/dzhon-gill-chast-1-chelovek/',
  '/articles/dzhon-gill-chast-2-uchenyi/',
  '/articles/dzhon-gill-chast-4-ekzeget/',
  '/articles/dzhon-gill-chast-3-nasledie/',
  '/articles/dzhon-gill-spravochnik/',
  '/articles/krajne-li-isporcheno-serdce/',
  '/articles/rimlyanam-7-veruyushchiy-ili-neveruyushchiy/',
  '/baptisty-rossii/noch-na-kure/',
  '/baptisty-rossii/yuzhnaya-shtunda/',
  '/baptisty-rossii/spravochnik/',
];
const QUIZ_URLS = [
  '/articles/dzhon-gill-chast-1-chelovek/',
  '/articles/dzhon-gill-chast-2-uchenyi/',
  '/articles/dzhon-gill-chast-3-nasledie/',
  '/articles/dzhon-gill-spravochnik/',
  '/articles/kod-da-vinchi/',
  '/articles/krajne-li-isporcheno-serdce/',
];
const GLOSSARY_URLS = [
  '/articles/dzhon-gill-istoricheskiy-kontekst/',
  '/articles/dzhon-gill-chast-1-chelovek/',
  '/articles/krajne-li-isporcheno-serdce/',
];
const THEME_URLS = [
  '/',
  '/articles/dzhon-gill-chast-1-chelovek/',
  '/articles/hermenevticheskaya-otsenka-hristotsentrichnoy-germenevtiki/',
  '/articles/krajne-li-isporcheno-serdce/',
  '/nagornaya/',
  '/nagornaya/chast-1/',
];
const SEARCH_URLS = [
  '/',
  '/articles/dzhon-gill-chast-1-chelovek/',
  '/articles/krajne-li-isporcheno-serdce/',
  '/nagornaya/chast-1/',
];
const MEDIA_URLS = [
  '/articles/dzhon-gill-chast-1-chelovek/',
  '/articles/krajne-li-isporcheno-serdce/',
];
const HERMENEUTIKA_URL = '/articles/hermenevticheskaya-otsenka-hristotsentrichnoy-germenevtiki/';
const HERMENEUTIKA_STATIC_FOOTNOTES = ['40', '41', '42', '43', '72', '75', '77', '82', '83', '107'];

const issues = [];
const stats = { pages: 0, series: 0, quizzes: 0, glossary: 0, footnotes: 0, theme: 0, search: 0, media: 0, chromeLabels: 0, headerHosts: 0 };

function isNoise(text, locationUrl = '') {
  // Playwright puts the failing resource URL in msg.location(), not in
  // msg.text() — a resource-load failure reads only "Failed to load
  // resource: ...". Test both, so the declared third-party analytics
  // exemption (mc.yandex) actually applies to its load failures while
  // first-party resource failures still fail the audit.
  if (/^https?:\/\/mc\.yandex\.(?:ru|com)\//i.test(locationUrl)) return true;
  return /Content Security Policy directive.*https:\/\/gospod-bog\.ru\/(?:favicon|apple-touch-icon|icons|images)|favicon\.ico|mc\.yandex/i.test(text);
}
function consoleLocation(msg) {
  try { return (msg.location() || {}).url || ''; } catch (_) { return ''; }
}
function push(kind, url, detail) { issues.push({ kind, url, detail }); }

/* GBS-CHROME-LABEL-IN-NAME-MISMATCH — class-level source guard.
   A chrome control with visible text must carry that text in its accessible
   name. The shared .h-nav-logo previously hid its painted em dash with
   aria-hidden, so the visible string was not a substring of aria-label.
   This guard is source-only (no browser needed) and owns every current copy
   of the header component, not individual routes. */
function chromeLabelProblems(source) {
  const problems = [];
  const linkRe = /<a\b([^>]*\bclass=["'][^"']*\bh-nav-logo\b[^"']*["'][^>]*)>([\s\S]*?)<\/a>/g;
  let match;
  let links = 0;
  while ((match = linkRe.exec(source)) !== null) {
    links += 1;
    const attrs = match[1];
    const inner = match[2];
    const label = (attrs.match(/\baria-label=["']([^"']+)["']/) || [])[1] || '';
    const main = (inner.match(/class=["'][^"']*\bh-nav-logo-main\b[^"']*["'][^>]*>([^<]+)</) || [])[1] || '';
    const accent = (inner.match(/class=["'][^"']*\bh-nav-logo-accent\b[^"']*["'][^>]*>([^<]+)</) || [])[1] || '';
    const dash = inner.match(/<span\b([^>]*\bh-nav-logo-dash\b[^>]*)>/);
    if (!label) problems.push('missing-aria-label');
    for (const visible of [main.trim(), accent.trim()]) {
      if (visible && !label.includes(visible)) problems.push(`visible-text-not-in-label:${visible}`);
    }
    if (!dash) problems.push('missing-dash');
    else if (/\baria-hidden\b/.test(dash[1])) problems.push('painted-dash-aria-hidden');
  }
  return { links, problems };
}

function assertChromeLabelNameSource() {
  const roots = ['src/components', 'src/pages'];
  const files = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.astro')) files.push(full);
    }
  }
  for (const root of roots) if (fs.existsSync(root)) walk(root);
  let links = 0;
  for (const file of files) {
    const source = fs.readFileSync(file, 'utf8');
    if (!source.includes('h-nav-logo"')) continue;
    const result = chromeLabelProblems(source);
    links += result.links;
    for (const problem of result.problems) push('chrome-label-name-source', file, problem);
  }
  if (!links) push('chrome-label-name-source', 'src', 'no .h-nav-logo links found — guard lost its universe');

  // Negative fixture: the guard must reject the exact regression it prevents.
  const mutant = '<a href="/" class="h-nav-logo" aria-label="Господь Бог — Сила Моя — на главную"><span class="h-nav-logo-main">Господь Бог</span><span class="h-nav-logo-dash" aria-hidden="true">&nbsp;—&nbsp;</span><span class="h-nav-logo-accent">Сила Моя</span></a>';
  if (!chromeLabelProblems(mutant).problems.includes('painted-dash-aria-hidden')) {
    push('chrome-label-name-source', 'negative-fixture', 'guard did not reject aria-hidden painted dash');
  }
  stats.chromeLabels = links;
}

/* SYS-INJECTED-HEADER-CONTROL-HOST — the runtime may add the search opener
   only into an explicitly named host, and every authored host must declare
   it. A first-`.mobile-controls` mutation has no capacity contract. */
function headerHostProblems(source) {
  const problems = [];
  const hosts = [...source.matchAll(/<div\b([^>]*\bclass=["'][^"']*\bmobile-controls\b[^"']*["'][^>]*)>/g)];
  let themed = 0;
  for (const host of hosts) {
    const declared = host[1].match(/data-gb-search-host=["']([^"']+)["']/);
    if (!declared) { problems.push('themed-controls-without-named-host'); continue; }
    if (declared[1] !== 'chrome' && declared[1] !== 'native') problems.push(`unknown-host-kind:${declared[1]}`);
    if (declared[1] === 'chrome') themed += 1;
  }
  return { themed, problems };
}

function assertHeaderHostSource() {
  const roots = ['src/components', 'src/pages'];
  const files = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.astro')) files.push(full);
    }
  }
  for (const root of roots) if (fs.existsSync(root)) walk(root);
  let themed = 0;
  for (const file of files) {
    const source = fs.readFileSync(file, 'utf8');
    if (!source.includes('mobile-controls')) continue;
    const result = headerHostProblems(source);
    themed += result.themed;
    for (const problem of result.problems) push('header-host-source', file, problem);
  }
  if (!themed) push('header-host-source', 'src', 'no named search hosts found — guard lost its universe');
  const injector = fs.readFileSync('src/components/reader-platform/ReaderPreferencesHead.astro', 'utf8');
  if (!injector.includes('.mobile-controls[data-gb-search-host="chrome"]')) {
    push('header-host-source', 'ReaderPreferencesHead.astro', 'injector no longer requires the chrome host');
  }
  if (!injector.includes("'data-gb-search-injected'")) {
    push('header-host-source', 'ReaderPreferencesHead.astro', 'injected opener is not distinguishable from the native one');
  }
  if (fs.readFileSync('css/mobile-hotfix.css', 'utf8').includes('margin-right:-12px')) {
    // Negative fixture: reintroducing the overlap crutch must be rejected.
    push('header-host-source', 'css/mobile-hotfix.css', 'the -12px overlap crutch is back');
  }
  stats.headerHosts = themed;
}

async function openPage(browser, urlPath, viewport = { width: 1200, height: 800 }) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
  const consoleErrors = [];
  page.on('console', msg => { if (msg.type() === 'error' && !isNoise(msg.text(), consoleLocation(msg))) consoleErrors.push(msg.text()); });
  page.on('pageerror', err => consoleErrors.push('PAGE_ERROR: ' + err.message));
  const resp = await page.goto(BASE + urlPath, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForTimeout(900);
  stats.pages++;
  if (!resp || !resp.ok()) push('page-status', urlPath, resp ? resp.status() : 'null response');
  if (consoleErrors.length) push('console-error', urlPath, consoleErrors.slice(0, 4));
  return page;
}

async function waitForScrollSettled(page, timeout = 2000) {
  const deadline = Date.now() + timeout;
  let previous = null;
  let stableReads = 0;
  while (Date.now() < deadline) {
    const current = await page.evaluate(() => ({ x: window.scrollX, y: window.scrollY }));
    if (previous && Math.abs(current.x - previous.x) < 0.5 && Math.abs(current.y - previous.y) < 0.5) stableReads += 1;
    else stableReads = 0;
    if (stableReads >= 2) return;
    previous = current;
    await page.waitForTimeout(50);
  }
  throw new Error(`scroll did not settle within ${timeout}ms`);
}

async function checkSeries(browser) {
  for (const url of SERIES_URLS) {
    // Production now contains two legitimate series shells:
    // 1) GBS2 shell for the Russian Baptist series;
    // 2) Astro article series nav for MDX article series (Gill / hard-texts).
    const page = await openPage(browser, url, { width: 1366, height: 850 });
    const state = await page.evaluate(() => {
      const rail = document.querySelector('.gbs2-rail, .gbs-rail');
      const railBox = rail ? rail.getBoundingClientRect() : null;
      return {
        gbsWorld: !!document.querySelector('.gbs2-world, .gbs-world') || document.body?.classList.contains('gbs-world'),
        gbsSeries: document.body?.getAttribute('data-gbs2-series') || '',
        gbsRail: !!rail,
        gbsRailVisible: !!(railBox && railBox.width > 160 && railBox.height > 240),
        gbsCurrent: !!document.querySelector('.gbs2-part[aria-current="page"], .gbs2-part--current, .gbs-rail-card[aria-current="page"], .gbs-rail-card.is-current, .gbs2-current[aria-current="page"]'),
        gbsNext: !!document.querySelector('.gbs2-next, .gbs-rail-card[href]:not([aria-current="page"]):not(.is-current)'),
        gbsTimeline: !!document.querySelector('.gbs2-timeline'),
        gillAtlas: {
          count: document.querySelectorAll('.gill-atlas').length,
          links: [...document.querySelectorAll('.gill-atlas .atlas-node')].map(a => ({
            href: a.getAttribute('href'), current: a.getAttribute('aria-current'),
            width: a.getBoundingClientRect().width, height: a.getBoundingClientRect().height,
          })),
        },
        gbsV16: !!document.querySelector('[data-gill-v16], .mobile-bottom-bar, #seriesTocOverlay, #partTocOverlay'),
        astroArticle: !!document.querySelector('.astro-article'),
        astroSeriesNav: !!document.querySelector('.astro-series-nav'),
        astroSeriesLinks: document.querySelectorAll('.astro-series-nav__link[href]').length,
        astroSeriesDots: document.querySelectorAll('.astro-series-nav__dot').length,
        legacy: ['reading-progress', 'bottomBar', 'btocOverlay', 'tocSidebar'].filter(id => document.getElementById(id)),
        oldSeriesUi: document.querySelectorAll('[data-series-strip],[data-series-nav],.gb-strip,.series-next-cta').length,
      };
    });
    if (state.gbsWorld) {
      if (!state.gbsRail || !state.gbsRailVisible) push('gbs-rail-not-visible', url, state);
      if (!state.gbsCurrent) push('gbs-no-current-part', url, state);
      if (!state.gbsNext) push('gbs-next-nav-missing', url, state);
      // Gill's authored atlas replaced the timeline; require its actual
      // ordered six-route graph and one truthful, visible current marker.
      if (state.gbsSeries === 'dzhon-gill') {
        const expected = SERIES_URLS.filter(route => route.startsWith('/articles/dzhon-gill-'));
        const atlas = state.gillAtlas;
        const current = atlas.links.filter(link => link.current === 'page');
        if (atlas.count !== 1 || state.gbsTimeline ||
            JSON.stringify(atlas.links.map(link => link.href)) !== JSON.stringify(expected) ||
            current.length !== 1 || current[0].href !== url ||
            atlas.links.some(link => link.width <= 0 || link.height <= 0)) {
          push('gill-atlas-contract', url, atlas);
        }
      } else if (!state.gbsTimeline && state.gbsSeries !== 'hard-texts') {
        push('gbs-timeline-missing', url, state);
      }
    } else {
      if (!state.astroArticle) push('astro-series-article-missing', url, state);
      if (!state.astroSeriesNav) push('astro-series-nav-missing', url, state);
      if (state.astroSeriesNav && state.astroSeriesLinks < 1) push('astro-series-nav-links-missing', url, state);
      if (state.astroSeriesNav && state.astroSeriesDots < 2) push('astro-series-nav-dots-missing', url, state);
    }
    if (state.legacy.length) push('legacy-series-leftover', url, state.legacy);
    if (state.oldSeriesUi) push('old-series-ui-leftover', url, state.oldSeriesUi);
    await page.close();

    const mob = await openPage(browser, url, { width: 390, height: 844 });
    const mobState = await mob.evaluate(() => ({
      gbsWorld: !!document.querySelector('.gbs2-world, .gbs-world') || document.body?.classList.contains('gbs-world'),
      head: !!document.querySelector('.gbs2-mobile-head'),
      bbar: !!document.querySelector('#gbs2Bbar, .gbs2-bbar'),
      sheet: !!document.querySelector('#gbs2Sheet, .gbs2-sheet'),
      v16Bar: !!document.querySelector('.mobile-bottom-bar'),
      // v4 bar has the section button (#mobPartTocBtn), not the retired
      // «Серия» button (#mobTocBtn).
      v16PartButton: !!document.querySelector('#mobPartTocBtn'),
      v16SeriesOverlay: !!document.querySelector('#seriesTocOverlay'),
      v16PartOverlay: !!document.querySelector('#partTocOverlay'),
      v16Current: !!document.querySelector('.toc-item[aria-current="page"], .toc-item.is-current'),
      astroArticle: !!document.querySelector('.astro-article'),
      astroSeriesNav: !!document.querySelector('.astro-series-nav'),
      overflow: document.documentElement.scrollWidth - window.innerWidth,
    }));
    if (mobState.gbsWorld) {
      const isV16Mobile = mobState.v16Bar || mobState.v16PartButton || mobState.v16SeriesOverlay || mobState.v16PartOverlay;
      if (isV16Mobile) {
        if (!mobState.v16Bar || !mobState.v16PartButton || !mobState.v16SeriesOverlay || !mobState.v16PartOverlay || !mobState.v16Current) {
          push('gbs-v16-mobile-ui-missing', url, mobState);
          await mob.close();
          continue;
        }
        // v4 flow: section button → part overlay → #backToSeries → series overlay.
        try { await mob.locator('#mobPartTocBtn').first().click({ timeout: 5000 }); }
        catch (e) { push('gbs-v16-toc-open-failed', url, e.message.slice(0, 200)); await mob.close(); continue; }
        await mob.waitForTimeout(350);
        const partOpen = await mob.evaluate(() => document.querySelector('#partTocOverlay')?.classList.contains('is-open'));
        if (!partOpen) push('gbs-v16-part-overlay-did-not-open', url, null);
        try { await mob.locator('#backToSeries').first().click({ timeout: 5000 }); } catch (e) { /* series is optional-reachable */ }
        await mob.waitForTimeout(300);
        const open = await mob.evaluate(() => document.querySelector('#seriesTocOverlay')?.classList.contains('is-open'));
        if (!open) push('gbs-v16-series-overlay-did-not-open', url, null);
        await mob.evaluate(() => { document.querySelector('#seriesTocOverlay')?.classList.remove('is-open'); document.querySelector('#partTocOverlay')?.classList.remove('is-open'); document.body.style.overflow = ''; });
      } else {
        if (!mobState.head || !mobState.bbar || !mobState.sheet) {
          push('gbs-mobile-ui-missing', url, mobState);
          await mob.close();
          continue;
        }
        try { await mob.locator('#gbs2Bbar, .gbs2-bbar').first().click({ timeout: 5000 }); }
        catch (e) { push('gbs-sheet-open-failed', url, e.message.slice(0, 200)); await mob.close(); continue; }
        await mob.waitForTimeout(350);
        const open = await mob.evaluate(() => document.querySelector('#gbs2Sheet, .gbs2-sheet')?.classList.contains('gbs2-open'));
        if (!open) push('gbs-sheet-did-not-open', url, null);
        const tabOk = await mob.evaluate(() => {
          const t = document.querySelector('.gbs2-sheet-tab[data-gbs2-tab="toc"]');
          if (!t) return true; // older GBS sheet without tabs is allowed only if it opens.
          t.click();
          const pane = document.querySelector('.gbs2-sheet-pane[data-gbs2-pane="toc"]');
          return !!(pane && pane.classList.contains('gbs2-on'));
        });
        if (!tabOk) push('gbs-sheet-tab-broken', url, null);
        await mob.evaluate(() => { const c = document.querySelector('[data-gbs2-close], .gbs2-sheet-close'); if (c) c.click(); });
        await mob.waitForTimeout(250);
        const closed = await mob.evaluate(() => !document.querySelector('#gbs2Sheet, .gbs2-sheet')?.classList.contains('gbs2-open'));
        if (!closed) push('gbs-sheet-did-not-close', url, null);
      }
    } else {
      if (!mobState.astroArticle || !mobState.astroSeriesNav) push('astro-mobile-series-ui-missing', url, mobState);
      if (mobState.overflow > 1) push('astro-mobile-series-overflow', url, mobState);
    }
    stats.series++;
    await mob.close();
  }
}

async function checkQuiz(browser) {
  for (const url of QUIZ_URLS) {
    const page = await openPage(browser, url, { width: 1100, height: 800 });
    // W121 migrated only some routes to ONE shared quiz DOM. Do not require
    // their deleted #quizLaunch, nor silently exempt legacy quiz routes.
    const cfg = await page.evaluate(() => {
      const study = document.getElementById('gbAnalyticsStudy');
      return {
        placeholder: Boolean(document.getElementById('quizPlaceholder')),
        legacyLaunch: Boolean(document.getElementById('quizLaunch')),
        study: Boolean(study && !study.hidden && study.querySelector('summary')),
        questions: Array.isArray(window.SITE_CONFIG?.quiz?.questions)
          ? window.SITE_CONFIG.quiz.questions.length : 0,
      };
    });
    if (cfg.questions > 0 && !cfg.placeholder && !cfg.study) push('quiz-missing-placeholder', url, cfg);
    if (cfg.questions > 0 && !cfg.legacyLaunch && !cfg.study) push('quiz-missing-launch', url, cfg);
    if (cfg.study) {
      // The native Analytics and desktop W57 Research share this single
      // <details> instance. Open the actual rendered summary, answer a
      // question, inspect explanatory feedback, and verify session retention.
      const root = page.locator('#gbAnalyticsStudy');
      await root.locator('summary').click({ timeout: 5000 });
      const quiz = root.locator('#gbAnalyticsQuiz');
      const options = quiz.locator('.gb-study-options button');
      const state = await quiz.evaluate(node => ({
        question: (node.querySelector('h4')?.textContent || '').trim(),
        options: node.querySelectorAll('.gb-study-options button').length,
      }));
      if (!state.question || state.options < 2) {
        push('quiz-question-options-not-rendered', url, state);
      } else {
        const scan = () => quiz.evaluate(node => {
          const LITERAL = /<(em|strong|b|i|u|span)\b/i;
          const elements = [node.querySelector('h4'),...node.querySelectorAll('.gb-study-options button, .gb-study-feedback')];
          const literal = elements.filter(el => el && LITERAL.test(el.textContent || ''))
            .map(el => (el.textContent || '').slice(0,80));
          const qs = window.SITE_CONFIG?.quiz?.questions || [];
          const wantsRich = qs.some(q => [q?.question,...(q?.options || [])]
            .some(v => typeof v === 'string' && LITERAL.test(v)));
          const paintedRich = elements.some(el => el?.querySelector('em,strong,b,i,u,span'));
          return { literal,wantsRich,paintedRich };
        });
        const before = await scan();
        if (before.literal.length) push('quiz-literal-markup-rendered',url,before.literal);
        if (await options.first().isDisabled()) {
          const confidence = quiz.locator('.gb-study-confidence button').first();
          if (await confidence.count()) await confidence.click({timeout:5000});
        }
        await options.first().click({timeout:5000});
        const feedback = quiz.locator('.gb-study-feedback');
        if (!(await feedback.count()) || !(await feedback.innerText()).trim()) {
          push('quiz-explanation-not-rendered',url,null);
        }
        const after = await scan();
        if (after.literal.length) push('quiz-literal-markup-after-answer',url,after.literal);
        if (after.wantsRich && !after.paintedRich) push('quiz-rich-markup-lost',url,after);
        // A simple accordion close/reopen must not reset the answered state.
        await root.locator('summary').click({timeout:5000});
        await root.locator('summary').click({timeout:5000});
        if (!(await feedback.count())) push('quiz-lost-answer-after-reopen',url,null);
      }
    } else if (cfg.legacyLaunch) {
      await page.locator('#quizLaunch').click({ timeout: 5000 });
      await page.waitForTimeout(400);
      const state = await page.evaluate(() => ({
        question: (document.querySelector('#quizQuestion')?.textContent || '').trim(),
        options: document.querySelectorAll('.quiz-option').length,
      }));
      if (!state.question || state.options < 2) push('quiz-question-options-not-rendered', url, state);
      /* GBS-QUIZ-LITERAL-MARKUP: legacy articles keep their rich markup
         regression guard, before and after the first answer. */
      const scan = () => page.evaluate(() => {
        const LITERAL = /<(em|strong|b|i|u|span)\b/i;
        const nodes = [document.querySelector('#quizQuestion'), ...document.querySelectorAll('.quiz-option'),
          ...document.querySelectorAll('.quiz-feedback, .quiz-explanation, .quiz-explanation-full')];
        const literal = nodes.filter(n => n && LITERAL.test(n.textContent || '')).map(n => (n.textContent || '').slice(0, 80));
        const payload = window.SITE_CONFIG?.quiz?.questions || [];
        const wantsRich = payload.some(q => [q?.question,...(q?.options || [])]
          .some(f => typeof f === 'string' && LITERAL.test(f)));
        const paintedRich = nodes.some(n => n?.querySelector('em,strong,b,i,u,span'));
        return {literal,wantsRich,paintedRich};
      });
      const before = await scan();
      if (before.literal.length) push('quiz-literal-markup-rendered',url,before.literal);
      const firstOption = page.locator('.quiz-option').first();
      if (await firstOption.count()) {
        await firstOption.click({ timeout: 5000 });
        await page.waitForTimeout(400);
        const after = await scan();
        if (after.literal.length) push('quiz-literal-markup-after-answer',url,after.literal);
        if (after.wantsRich && !after.paintedRich) push('quiz-rich-markup-lost',url,after);
      }
    }
    stats.quizzes++;
    await page.close();
  }
}

async function checkGlossary(browser) {
  const selector = 'article .gterm:not(.summary-card .gterm)';
  for (const url of GLOSSARY_URLS) {
    const page = await openPage(browser, url, { width: 900, height: 650 });
    const summaryTerms = await page.locator('.summary-card .gterm, .summary-card .gtip').count();
    if (summaryTerms) push('summary-has-glossary-terms', url, summaryTerms);
    const terms = page.locator(selector);
    const count = await terms.count();
    if (count > 0) {
      let readinessError = null;
      try {
        await page.waitForFunction((termSelector) => {
          const runtime = window.__gbGlossaryRuntime;
          const target = document.querySelector(termSelector);
          return Boolean(
            runtime && runtime.dict && runtime.policy && runtime.aliasToCanonical &&
            window.SiteUtils && typeof window.SiteUtils.initGlossaryTooltips === 'function' &&
            target && target.hasAttribute('aria-expanded') && target.querySelector('.gtip')
          );
        }, selector, { timeout: 5000 });
      } catch (error) {
        readinessError = String(error.message || error).slice(0, 500);
      }

      const target = terms.first();
      if (!readinessError) {
        try {
          await target.scrollIntoViewIfNeeded();
          await waitForScrollSettled(page);
          // The glossary controller explicitly supports focus/blur. Use the
          // deterministic keyboard path after scrolling has stopped so a late
          // scroll event cannot immediately close an otherwise healthy tooltip.
          await target.focus();
          await page.waitForSelector('.gtip.gb-floating-tip.is-open', { state: 'attached', timeout: 2000 });
        } catch (error) {
          readinessError = `open failed: ${String(error.message || error).slice(0, 400)}`;
        }
      }

      const state = await page.evaluate((termSelector) => {
        const runtime = window.__gbGlossaryRuntime;
        const target = document.querySelector(termSelector);
        const tip = document.querySelector('.gtip.gb-floating-tip.is-open');
        const targetRect = target ? target.getBoundingClientRect() : null;
        const tipRect = tip ? tip.getBoundingClientRect() : null;
        const inner = tip ? tip.querySelector('.gtip-luxury') : null;
        const tipStyle = tip ? getComputedStyle(tip) : null;
        return {
          runtime: {
            initialized: window.__gbGlossaryInitialized === true,
            dict: Boolean(runtime && runtime.dict),
            policy: Boolean(runtime && runtime.policy),
            aliases: Boolean(runtime && runtime.aliasToCanonical),
            initFunction: Boolean(window.SiteUtils && typeof window.SiteUtils.initGlossaryTooltips === 'function'),
          },
          target: target ? {
            term: target.getAttribute('data-term'),
            role: target.getAttribute('role'),
            tabindex: target.getAttribute('tabindex'),
            ariaExpanded: target.getAttribute('aria-expanded'),
            hasInlineTip: Boolean(target.querySelector('.gtip')),
            w: targetRect ? Math.round(targetRect.width) : null,
            h: targetRect ? Math.round(targetRect.height) : null,
          } : null,
          floatingCount: document.querySelectorAll('.gb-floating-tip').length,
          tip: tip ? {
            w: Math.round(tipRect.width),
            h: Math.round(tipRect.height),
            top: Math.round(tipRect.top),
            bottom: Math.round(tipRect.bottom),
            bg: tipStyle.backgroundColor,
            innerDisplay: inner ? getComputedStyle(inner).display : null,
          } : null,
        };
      }, selector);

      if (readinessError) {
        const kind = state.runtime.dict && state.runtime.policy && state.runtime.aliases && state.runtime.initFunction
          ? 'glossary-tooltip-did-not-open'
          : 'glossary-tooltip-runtime-not-ready';
        push(kind, url, { error: readinessError, ...state });
      } else if (state.target?.ariaExpanded !== 'true' || !state.tip || state.tip.w < 100 || state.tip.h < 50 || state.tip.top < 0 || state.tip.bottom > 651 || /rgba\(0, 0, 0, 0\)/.test(state.tip.bg) || state.tip.innerDisplay !== 'block') {
        push('glossary-tooltip-bad-layout', url, state);
      }
    }
    stats.glossary++;
    await page.close();
  }
}

async function checkHermenevtikaFootnotes(browser) {
  const desktop = await openPage(browser, HERMENEUTIKA_URL + '?reader-pilot=0', { width: 1280, height: 850 });
  const staticState = await desktop.evaluate((expected) => {
    function numberOf(marker) {
      return Array.from(marker.childNodes).filter((node) => node.nodeType === Node.TEXT_NODE).map((node) => node.textContent || '').join('').replace(/\s+/g, '').trim();
    }
    const markers = Array.from(document.querySelectorAll('.fn-marker'));
    const found = {};
    for (const marker of markers) {
      const number = numberOf(marker);
      if (!expected.includes(number)) continue;
      marker.dataset.auditFootnote = number;
      const tip = marker.querySelector('.tooltip');
      found[number] = {
        tooltip: !!tip,
        nestedInteractive: tip ? tip.querySelectorAll('button, a, [tabindex], [role="button"], .bref, [data-ref]').length : -1,
      };
    }
    return {
      found,
      nestedInteractive: document.querySelectorAll('.fn-marker .tooltip button, .fn-marker .tooltip a, .fn-marker .tooltip [tabindex], .fn-marker .tooltip [role="button"], .fn-marker .tooltip .bref, .fn-marker .tooltip [data-ref]').length,
      ordinaryScripture: document.querySelectorAll('article .bref[data-ref]').length,
    };
  }, HERMENEUTIKA_STATIC_FOOTNOTES);
  for (const number of HERMENEUTIKA_STATIC_FOOTNOTES) {
    if (!staticState.found[number]?.tooltip || staticState.found[number]?.nestedInteractive !== 0) push('hermenevtika-static-footnote-contract', HERMENEUTIKA_URL, { number, state: staticState.found[number] || null });
  }
  if (staticState.nestedInteractive !== 0) push('hermenevtika-nested-footnote-interactive', HERMENEUTIKA_URL, staticState);
  if (staticState.ordinaryScripture < 20) push('hermenevtika-ordinary-scripture-missing', HERMENEUTIKA_URL, staticState);

  const hoverMarker = desktop.locator('[data-audit-footnote="40"]');
  await hoverMarker.scrollIntoViewIfNeeded();
  await waitForScrollSettled(desktop);
  const markerHitState = await desktop.evaluate(() => ['40', '41', '42', '43'].map((number) => {
    const marker = document.querySelector(`[data-audit-footnote="${number}"]`);
    const rect = marker?.getBoundingClientRect();
    if (!marker || !rect) return { number, present: false, ownsCenter: false };
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const hit = document.elementFromPoint(centerX, centerY);
    const owner = hit?.closest?.('.fn-marker') || null;
    return {
      number,
      present: true,
      ownsCenter: owner === marker,
      centerX: Math.round(centerX * 100) / 100,
      centerY: Math.round(centerY * 100) / 100,
      width: Math.round(rect.width * 100) / 100,
      height: Math.round(rect.height * 100) / 100,
      blockingOrdinal: owner?.getAttribute('data-audit-footnote') || null,
      blockingClass: hit?.className || null,
    };
  }));
  const missingMarkers = markerHitState.filter((state) => !state.present);
  if (missingMarkers.length) push('hermenevtika-footnote-marker-missing', HERMENEUTIKA_URL, missingMarkers);
  const blockedMarkers = markerHitState.filter((state) => state.present && !state.ownsCenter);
  if (blockedMarkers.length) push('hermenevtika-footnote-marker-hitbox-overlap', HERMENEUTIKA_URL, blockedMarkers);
  const hoverMarkerCenter = markerHitState.find((state) => state.number === '40' && state.present && state.ownsCenter) || null;
  const hoverMarkerUnavailable = !hoverMarkerCenter;

  const readStaticFootnoteHoverState = () => desktop.evaluate(() => {
    const marker = document.querySelector('[data-audit-footnote="40"]');
    const tip = document.querySelector('.tooltip.gb-floating-tip.is-open');
    const rect = tip ? tip.getBoundingClientRect() : null;
    const style = tip ? getComputedStyle(tip) : null;
    const epsilon = 1;
    return {
      markerOpen: marker?.getAttribute('aria-expanded') === 'true',
      tipOpen: !!tip,
      tip: tip && rect && style ? {
        position: style.position,
        display: style.display,
        visibility: style.visibility,
        opacity: Number(style.opacity),
        textLength: (tip.textContent || '').trim().length,
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        left: Math.round(rect.left),
        top: Math.round(rect.top),
        right: Math.round(rect.right),
        bottom: Math.round(rect.bottom),
        centerX: rect.left + rect.width / 2,
        centerY: rect.top + rect.height / 2,
        inViewport:
          rect.left >= -epsilon &&
          rect.top >= -epsilon &&
          rect.right <= window.innerWidth + epsilon &&
          rect.bottom <= window.innerHeight + epsilon,
      } : null,
    };
  });

  if (!hoverMarkerUnavailable) {
    // The marker centre was physically proven above with elementFromPoint().
    // locator.hover() is the wrong transport here: once pointerenter opens an
    // interactive body-mounted tooltip, Playwright re-runs actionability and
    // treats that successful hover result as a pointer interceptor. Move the
    // real mouse to the already-proven hit point instead; no force or CSS bypass.
    await desktop.mouse.move(hoverMarkerCenter.centerX, hoverMarkerCenter.centerY);
    await desktop.waitForFunction(() => {
      const marker = document.querySelector('[data-audit-footnote="40"]');
      return marker?.getAttribute('aria-expanded') === 'true'
        && Boolean(document.querySelector('.tooltip.gb-floating-tip.is-open'));
    }, undefined, { timeout: 2000 });
  }

  let openState = hoverMarkerUnavailable
    ? { markerOpen: false, tipOpen: false, tip: null }
    : await readStaticFootnoteHoverState();
  if (hoverMarkerUnavailable) {
    // The explicit missing/overlap finding above owns this failure; never mask it with forced hover.
  } else if (!openState.tipOpen) {
    push('hermenevtika-footnote-hover-open-failed', HERMENEUTIKA_URL, openState);
  } else if (
    openState.tip.position !== 'fixed' ||
    openState.tip.display === 'none' ||
    openState.tip.visibility === 'hidden' ||
    openState.tip.opacity < 0.9 ||
    openState.tip.textLength < 20 ||
    openState.tip.width < 80 ||
    openState.tip.height < 20 ||
    !openState.tip.inViewport
  ) {
    push('hermenevtika-footnote-hover-layout-broken', HERMENEUTIKA_URL, openState);
  } else {
    for (let crossing = 0; crossing < 3; crossing += 1) {
      const currentState = await readStaticFootnoteHoverState();
      if (!currentState.tipOpen || !currentState.tip?.inViewport) {
        push('hermenevtika-footnote-hover-content-closed-parent', HERMENEUTIKA_URL, { crossing, ...currentState });
        break;
      }
      await desktop.mouse.move(currentState.tip.centerX, currentState.tip.centerY, { steps: 12 });
      try {
        await desktop.waitForFunction(() => {
          const marker = document.querySelector('[data-audit-footnote="40"]');
          const tip = document.querySelector('.tooltip.gb-floating-tip.is-open');
          return marker?.getAttribute('aria-expanded') === 'true'
            && Boolean(tip && tip.matches(':hover'));
        }, undefined, { timeout: 2000 });
      } catch (_) {
        // Read the actual state below so the failure keeps useful evidence.
      }
      await desktop.waitForTimeout(800);
      const heldState = await readStaticFootnoteHoverState();
      if (!heldState.markerOpen || !heldState.tipOpen || !heldState.tip?.inViewport) {
        push('hermenevtika-footnote-hover-content-closed-parent', HERMENEUTIKA_URL, { crossing, ...heldState });
        break;
      }
      if (crossing < 2) {
        await desktop.mouse.move(hoverMarkerCenter.centerX, hoverMarkerCenter.centerY, { steps: 12 });
        await desktop.waitForTimeout(80);
      }
    }
  }
  await desktop.keyboard.press('Escape');
  await desktop.locator('[data-audit-footnote="72"]').focus();
  await desktop.waitForTimeout(220);
  const keyboardState = await desktop.evaluate(() => ({
    markerOpen: document.querySelector('[data-audit-footnote="72"]')?.getAttribute('aria-expanded') === 'true',
    tipOpen: !!document.querySelector('.gb-floating-tip.is-open'),
    nestedFocusable: document.querySelectorAll('.gb-floating-tip.is-open button, .gb-floating-tip.is-open a, .gb-floating-tip.is-open [tabindex], .gb-floating-tip.is-open [role="button"]').length,
  }));
  if (!keyboardState.tipOpen || keyboardState.nestedFocusable !== 0) push('hermenevtika-footnote-keyboard-contract', HERMENEUTIKA_URL, keyboardState);
  await desktop.keyboard.press('Escape');

  const ordinary = desktop.locator('article .bref[data-ref]').first();
  await ordinary.scrollIntoViewIfNeeded();
  await waitForScrollSettled(desktop);
  await ordinary.click({ force: true });
  await desktop.waitForTimeout(220);
  const ordinaryState = await desktop.evaluate(() => ({
    tipOpen: !!document.querySelector('.gb-floating-tip.is-open'),
    expandedScripture: !!document.querySelector('article .bref[data-ref][aria-expanded="true"]'),
  }));
  if (!ordinaryState.tipOpen || !ordinaryState.expandedScripture) push('hermenevtika-ordinary-scripture-tooltip-broken', HERMENEUTIKA_URL, ordinaryState);
  await desktop.keyboard.press('Escape');
  await desktop.close();
  const study = await openPage(browser, HERMENEUTIKA_URL, { width: 1280, height: 850 });
  try {
    const { assertArgonScriptureActivation } = await import('./lib/reader-scripture-owner-browser.mjs');
    await assertArgonScriptureActivation(study, study.locator('article .bref[data-ref]').first());
  } catch (error) {
    push('hermenevtika-argon-scripture-study-broken', HERMENEUTIKA_URL, String(error));
  } finally { await study.close(); }

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const resp = await mobile.goto(BASE + HERMENEUTIKA_URL, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await mobile.waitForTimeout(900);
  stats.pages++;
  if (!resp || !resp.ok()) push('hermenevtika-mobile-status', HERMENEUTIKA_URL, resp ? resp.status() : 'null response');
  await mobile.evaluate((expected) => {
    for (const marker of document.querySelectorAll('.fn-marker')) {
      const number = Array.from(marker.childNodes).filter((node) => node.nodeType === Node.TEXT_NODE).map((node) => node.textContent || '').join('').replace(/\s+/g, '').trim();
      if (expected.includes(number)) marker.dataset.auditFootnote = number;
    }
  }, HERMENEUTIKA_STATIC_FOOTNOTES);
  const mobileMarker = mobile.locator('[data-audit-footnote="75"]');
  await mobileMarker.scrollIntoViewIfNeeded();
  await waitForScrollSettled(mobile);
  await mobileMarker.tap();
  await mobile.waitForTimeout(300);
  const mobileState = await mobile.evaluate(() => ({
    markerOpen: document.querySelector('[data-audit-footnote="75"]')?.getAttribute('aria-expanded') === 'true',
    tipOpen: !!document.querySelector('.gb-floating-tip.is-open'),
    nestedInteractive: document.querySelectorAll('.gb-floating-tip.is-open button, .gb-floating-tip.is-open a, .gb-floating-tip.is-open [tabindex], .gb-floating-tip.is-open [role="button"], .gb-floating-tip.is-open .bref, .gb-floating-tip.is-open [data-ref]').length,
    scrollLocked: document.documentElement.dataset.scrollLocked === '1' || document.body.style.position === 'fixed' || document.documentElement.style.overflow === 'hidden',
  }));
  if (!mobileState.markerOpen || !mobileState.tipOpen || mobileState.nestedInteractive !== 0 || !mobileState.scrollLocked) push('hermenevtika-mobile-footnote-sheet-contract', HERMENEUTIKA_URL, mobileState);
  await mobile.keyboard.press('Escape');
  await mobile.waitForTimeout(250);
  const mobileClosed = await mobile.evaluate(() => ({
    tipOpen: !!document.querySelector('.gb-floating-tip.is-open'),
    scrollLocked: document.documentElement.dataset.scrollLocked === '1' || document.body.style.position === 'fixed' || document.documentElement.style.overflow === 'hidden',
  }));
  if (mobileClosed.tipOpen || mobileClosed.scrollLocked) push('hermenevtika-mobile-footnote-sheet-did-not-close', HERMENEUTIKA_URL, mobileClosed);
  await mobile.close();
  stats.footnotes++;
}

async function visibleThemeHandle(page) {
  return await page.evaluateHandle(() => {
    const selectors = ['[data-fc-action="theme"]', '.gb-theme-toggle', '.gbs2-mctl[data-gbs2-theme]', '.gbs2-ctl[data-gbs2-theme]', '.gb-fc-theme', '#barThemeBtn', '#themeToggle', '.theme-toggle', '.nag-sidebar-theme-btn'];
    function visible(el) {
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) !== 0 &&
        r.width >= 20 && r.height >= 20 && r.bottom >= 0 && r.right >= 0 && r.top <= innerHeight && r.left <= innerWidth;
    }
    for (const sel of selectors) {
      for (const el of document.querySelectorAll(sel)) {
        if (visible(el)) return el;
      }
    }
    return null;
  });
}

/* Browser proof for SYS-INJECTED-HEADER-CONTROL-HOST: capacity, order,
   focus targets and viewport containment on every allowlist consumer. */
async function checkInjectedHeaderHost(browser) {
  const routes = ['/articles/', '/biografii/', '/pastor-series/'];
  const viewports = [
    { width: 320, height: 780 }, { width: 390, height: 844 },
    { width: 768, height: 820 }, { width: 1440, height: 900 },
  ];
  for (const viewport of viewports) {
    for (const url of routes) {
      const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
      try {
        const resp = await page.goto(BASE + url, { waitUntil: 'domcontentloaded', timeout: 30000 });
        await page.waitForTimeout(260);
        stats.pages++;
        if (!resp || !resp.ok()) { push('header-host-page-status', url, resp ? resp.status() : 'null'); continue; }
        if (url === '/articles/' && await page.locator('.ae-masthead').count() === 1) {
          // Native /articles/ owns its catalog masthead, not Journal or the
          // legacy injected search host. Validate its real control surface.
          const journal = await page.evaluate(() => {
            const mastheads = document.querySelectorAll('.ae-masthead');
            const openers = document.querySelectorAll('.ae-masthead button[data-action="open-search"]');
            const themes = document.querySelectorAll('.ae-masthead button[data-articles-theme]');
            const button = openers[0];
            const rect = button?.getBoundingClientRect();
            const style = button ? getComputedStyle(button) : null;
            return {
              mastheads: mastheads.length, openers: openers.length, themes: themes.length,
              legacySearch: document.querySelectorAll('#gbSearchBtn').length,
              bootstrapOwners: document.querySelectorAll('script[data-gb-search-bootstrap]').length,
              buttonVisible: !!rect && !!style && style.display !== 'none' &&
                style.visibility !== 'hidden' && Number(style.opacity) !== 0 &&
                rect.width >= (matchMedia('(min-width: 901px) and (hover: hover) and (pointer: fine)').matches ? 35 : 43) && rect.height >= 43,
              buttonInViewport: !!rect && rect.left >= 0 && rect.right <= innerWidth &&
                rect.top >= 0 && rect.bottom <= innerHeight,
              openerLabel: button?.getAttribute('aria-label') || '',
            };
          });
          const label = `${url}@${viewport.width}`;
          if (journal.mastheads !== 1 || journal.openers !== 1 ||
              journal.themes !== 1 || journal.legacySearch !== 0 ||
              journal.bootstrapOwners !== 1 || !journal.buttonVisible ||
              !journal.buttonInViewport || !journal.openerLabel) {
            push('journal-native-header-owner', label, journal);
          }
          // The cold/warm search suite exercises Ctrl+K and Enter on two
          // viewports. Add a true pointer open/Escape/focus witness here.
          if (viewport.width === 390 && journal.buttonVisible && journal.buttonInViewport) {
            const opener = page.locator('.ae-masthead button[data-action="open-search"]');
            await opener.click({ timeout: 8000 });
            await page.locator('.cp-backdrop.is-open').waitFor({ state: 'visible', timeout: 8000 });
            const open = await page.evaluate(() => document.activeElement?.classList.contains('cp-input') === true);
            if (!open) push('journal-native-search-focus', label, 'search input was not focused after pointer activation');
            await page.keyboard.press('Escape');
            await page.waitForFunction(() => !document.querySelector('.cp-backdrop')?.classList.contains('is-open'));
            if (!(await opener.evaluate(el => document.activeElement === el))) {
              push('journal-native-search-focus-return', label, 'Escape did not restore focus to masthead opener');
            }
          }
          continue;
        }
        const state = await page.evaluate(() => {
          const search = document.querySelector('#gbSearchBtn');
          const theme = document.querySelector('#themeToggle');
          const links = document.querySelector('.h-nav-links');
          const menu = document.querySelector('.h-mobile-menu-btn');
          const rect = (el) => el ? el.getBoundingClientRect() : null;
          const a = rect(search), t = rect(theme);
          const overlap = a && t ? Math.max(0, Math.min(a.right, t.right) - Math.max(a.left, t.left)) : null;
          return {
            injected: !!search?.hasAttribute('data-gb-search-injected'),
            namedHost: !!document.querySelector('.mobile-controls[data-gb-search-host="chrome"]'),
            overlap,
            themeRight: t ? Math.round(t.right) : null,
            viewportWidth: innerWidth,
            linksDisplay: links ? getComputedStyle(links).display : null,
            menuDisplay: menu ? getComputedStyle(menu).display : null,
          };
        });
        const label = `${url}@${viewport.width}`;
        if (!state.injected || !state.namedHost) push('header-host-injected-missing', label, state);
        if (state.overlap === null || state.overlap > 0) push('header-host-target-overlap', label, state.overlap);
        if (state.themeRight === null || state.themeRight > state.viewportWidth) push('header-host-offscreen', label, state);
        if (viewport.width >= 1100 && state.linksDisplay === 'none') push('header-host-desktop-nav-lost', label, state);
        if (viewport.width >= 761 && viewport.width <= 900 && state.menuDisplay === 'none') {
          push('header-host-tablet-menu-missing', label, state);
        }
      } catch (error) {
        push('header-host-harness', `${url}@${viewport.width}`, error.message);
      } finally {
        await page.close();
      }
    }
  }
  // Negative control: the home page ships a NATIVE opener and must keep its
  // desktop navigation at tablet width (the :has() rule must not match it).
  const control = await browser.newPage({ viewport: { width: 768, height: 820 } });
  try {
    await control.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await control.waitForTimeout(260);
    stats.pages++;
    const home = await control.evaluate(() => ({
      injected: !!document.querySelector('#gbSearchBtn')?.hasAttribute('data-gb-search-injected'),
      linksDisplay: document.querySelector('.h-nav-links') ? getComputedStyle(document.querySelector('.h-nav-links')).display : null,
    }));
    if (home.injected || home.linksDisplay === 'none') push('header-host-native-control-regression', '/@768', home);
  } finally {
    await control.close();
  }
}

async function checkMobileTheme(browser) {
  for (const url of THEME_URLS) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    page.on('console', msg => { if (msg.type() === 'error' && !isNoise(msg.text(), consoleLocation(msg))) push('mobile-theme-console-error', url, msg.text()); });
    page.on('pageerror', err => push('mobile-theme-page-error', url, err.message));
    const resp = await page.goto(BASE + url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForTimeout(900);
    stats.pages++;
    if (!resp || !resp.ok()) push('mobile-theme-page-status', url, resp ? resp.status() : 'null response');
    const enabled = await page.evaluate(() => !(window.SITE_CONFIG && window.SITE_CONFIG.features && window.SITE_CONFIG.features.themeToggle && window.SITE_CONFIG.features.themeToggle.enabled === false));
    if (!enabled) { await page.close(); continue; }
    await page.evaluate(() => { try { localStorage.setItem('theme', 'light'); } catch (_) {} document.documentElement.classList.remove('dark'); });
    const handle = await visibleThemeHandle(page);
    let el = handle.asElement();
    if (!el) {
      // Reader series and standalone articles intentionally moved day/night
      // into the existing settings sheet. Exercise the real user path rather
      // than demanding a duplicate floating theme button.
      const settings = page.locator('#mobSettingsBtn:visible, #hmSettingsBtn:visible').first();
      if (await settings.count()) {
        await settings.click({ timeout: 5000 });
        const dark = page.locator('[data-gill-theme-btn][data-theme="dark"]:visible, [data-hm-theme="dark"]:visible').first();
        if (await dark.count()) el = await dark.elementHandle();
      }
    }
    if (!el) {
      push('mobile-theme-control-not-visible', url, 'no visible direct theme action or Settings > Night path');
      await page.close();
      continue;
    }
    const before = await page.evaluate(() => document.documentElement.classList.contains('dark'));
    await el.click({ timeout: 5000 });
    await page.waitForTimeout(250);
    const after = await page.evaluate(() => document.documentElement.classList.contains('dark'));
    if (after === before) push('mobile-theme-click-did-not-toggle', url, { before, after });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(300);
    const persisted = await page.evaluate(() => document.documentElement.classList.contains('dark'));
    if (persisted !== after) push('mobile-theme-not-persisted', url, { after, persisted });
    stats.theme++;
    await page.close();
  }
}

async function checkSearchShortcuts(browser) {
  for (const url of SEARCH_URLS) {
    const page = await openPage(browser, url, { width: 1200, height: 800 });
    await page.evaluate(() => {
      window.__gbKeyAudit = [];
      document.addEventListener('keydown', e => {
        if ((e.ctrlKey || e.metaKey) && (String(e.key).toLowerCase() === 'f' || String(e.key).toLowerCase() === 'k')) {
          window.__gbKeyAudit.push({ key: e.key, ctrl: e.ctrlKey, meta: e.metaKey, defaultPrevented: e.defaultPrevented, phase: 'late-bubble' });
        }
      }, false);
    });
    await page.keyboard.press('Control+F');
    await page.waitForTimeout(250);
    const ctrlF = await page.evaluate(() => ({
      events: window.__gbKeyAudit || [],
      cpOpen: !!document.querySelector('.cp-backdrop.is-open'),
      activeTag: document.activeElement && document.activeElement.tagName,
    }));
    const fEvent = ctrlF.events.find(e => String(e.key).toLowerCase() === 'f' && e.ctrl);
    if (!fEvent) push('ctrl-f-not-observed', url, ctrlF);
    else if (fEvent.defaultPrevented || ctrlF.cpOpen) push('ctrl-f-hijacked', url, ctrlF);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
    await page.keyboard.press('Control+K');
    await page.waitForTimeout(450);
    const ctrlK = await page.evaluate(() => ({
      cpOpen: !!document.querySelector('.cp-backdrop.is-open'),
      inputFocused: document.activeElement && document.activeElement.classList && document.activeElement.classList.contains('cp-input'),
      activeTag: document.activeElement && document.activeElement.tagName,
      activeClass: document.activeElement && document.activeElement.className,
    }));
    if (!ctrlK.cpOpen || !ctrlK.inputFocused) push('ctrl-k-command-palette-not-open', url, ctrlK);
    if (ctrlK.cpOpen) {
      const paletteState = await page.evaluate(() => ({
        palettes: document.querySelectorAll('.cp-backdrop').length,
        openPalettes: document.querySelectorAll('.cp-backdrop.is-open').length,
        runtimeScripts: [...document.scripts].filter(script => /\/js\/search\.js(?:\?|$)/.test(script.src)).length,
      }));
      if (paletteState.palettes !== 1 || paletteState.openPalettes !== 1 || paletteState.runtimeScripts !== 1) {
        push('command-palette-duplicate-runtime', url, paletteState);
      }
      await page.keyboard.type('Гилл');
      // Pagefind fetch/index hydration on production-like dist can take >450ms
      // under CI load; wait long enough to avoid false negatives while still
      // keeping the runtime audit cheap.
      await page.waitForTimeout(1800);
      const results = await page.evaluate(() => ({ items: document.querySelectorAll('.cp-item').length, empty: !!document.querySelector('.cp-empty') }));
      if (results.items < 1) push('command-palette-no-results-for-gill', url, results);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(150);
      const closed = await page.evaluate(() => ({
        openPalettes: document.querySelectorAll('.cp-backdrop.is-open').length,
        overlayOwners: window.OverlayRuntime?.snapshot?.() || [],
        focusedTag: document.activeElement?.tagName || null,
      }));
      if (closed.openPalettes !== 0) push('command-palette-escape-did-not-close', url, closed);
    }
    stats.search++;
    await page.close();
  }
}

async function checkMediaViewerAndShare(browser) {
  for (const url of MEDIA_URLS) {
    const page = await openPage(browser, url, { width: 1000, height: 800 });
    const imgCount = await page.locator('.article-figure img, .article-img img, .nagornaya-hero-img').count();
    if (imgCount > 0) {
      await page.locator('.article-figure img, .article-img img, .nagornaya-hero-img').first().click({ force: true });
      await page.waitForTimeout(250);
      const opened = await page.evaluate(() => ({
        open: !!document.querySelector('.img-viewer.is-open, .gbx-imgview.gbx-imgview--open'),
        scrollLocked: document.documentElement.dataset.scrollLocked === '1' || document.body.style.position === 'fixed' || document.documentElement.style.overflow === 'hidden'
      }));
      if (!opened.open || !opened.scrollLocked) push('image-viewer-did-not-open-lock-scroll', url, opened);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(420);
      const closed = await page.evaluate(() => ({
        open: !!document.querySelector('.img-viewer.is-open, .gbx-imgview.gbx-imgview--open'),
        scrollLocked: document.documentElement.dataset.scrollLocked === '1' || document.body.style.position === 'fixed' || document.documentElement.style.overflow === 'hidden'
      }));
      if (closed.open || closed.scrollLocked) push('image-viewer-escape-did-not-close', url, closed);
    }
    const endShare = await page.locator('#articleEndShareBtn').count();
    if (endShare > 0) {
      await page.locator('#articleEndShareBtn').scrollIntoViewIfNeeded();
      await page.waitForTimeout(150);
      await page.locator('#articleEndShareBtn').click({ timeout: 5000 });
      await page.waitForTimeout(250);
      const state = await page.evaluate(() => {
        const ov = document.querySelector('#share-dialog-overlay');
        const canonical = document.querySelector('link[rel="canonical"]')?.href || '';
        return {
          open: !!(ov && (ov.classList.contains('is-open') || ov.getAttribute('aria-hidden') === 'false')),
          hidden: ov && ov.getAttribute('aria-hidden'),
          canonical,
          buttons: document.querySelectorAll('#share-dialog button').length,
        };
      });
      if (!state.open || state.hidden !== 'false' || state.buttons < 3) push('share-dialog-did-not-open', url, state);
      if (state.canonical && /preview|localhost|127\.0\.0\.1/i.test(state.canonical)) push('share-canonical-url-suspicious', url, state.canonical);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(250);
      const closed = await page.evaluate(() => ({ open: !!document.querySelector('#share-dialog-overlay.is-open'), hidden: document.querySelector('#share-dialog-overlay')?.getAttribute('aria-hidden') }));
      if (closed.open || closed.hidden !== 'true') push('share-dialog-escape-did-not-close', url, closed);
    }
    stats.media++;
    await page.close();
  }
}

(async () => {
  /* Локальная песочница: разрешаем явный бинарник (sparticuz и т.п.),
     потому что CDN Playwright может быть недоступен; CI использует
     дефолтный установленный chromium и эту переменную не задаёт. */
  assertChromeLabelNameSource();
  assertHeaderHostSource();
  const execOverride = process.env.GB_PLAYWRIGHT_CHROMIUM_EXECUTABLE || '';
  const browser = await chromium.launch({ headless: true, executablePath: execOverride || undefined, args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'] });
  try {
    await checkInjectedHeaderHost(browser);
    await checkSeries(browser);
    await checkQuiz(browser);
    await checkGlossary(browser);
    await checkHermenevtikaFootnotes(browser);
    await checkMobileTheme(browser);
    await checkSearchShortcuts(browser);
    await checkMediaViewerAndShare(browser);
  } finally {
    await browser.close();
  }
  console.log('\nGB INTERACTIVE AUDIT');
  console.log(`Pages: ${stats.pages} · series: ${stats.series} · quizzes: ${stats.quizzes} · glossary: ${stats.glossary} · footnotes: ${stats.footnotes} · theme: ${stats.theme} · search: ${stats.search} · media: ${stats.media} · chrome labels: ${stats.chromeLabels} · header hosts: ${stats.headerHosts}`);
  if (issues.length) {
    console.log(`❌ ${issues.length} issue(s):`);
    issues.forEach(i => console.log(`- ${i.kind} ${i.url}: ${JSON.stringify(i.detail)}`));
    process.exit(1);
  }
  console.log('✅ Interactive audit passed');
})().catch(err => { console.error('FATAL', err); process.exit(1); });
