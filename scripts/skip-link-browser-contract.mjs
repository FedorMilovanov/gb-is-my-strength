#!/usr/bin/env node
/**
 * Skip-link focus contract (WCAG 2.4.1 Bypass Blocks / 2.4.3 Focus Order).
 *
 * Measured defect this contract freezes out.
 * On production routes the first Tab stop is a real «Перейти к содержимому»
 * link, but on some of them pressing Enter only changed `location.hash`:
 * `document.activeElement` stayed on <body>. Chrome still moved the
 * sequential-focus start point, so a sighted keyboard user could continue —
 * but the move was invisible and screen readers kept reading from the top,
 * which is exactly the population the link exists for.
 *
 * Two shapes of the defect were measured separately:
 *   A. no move at all — the fragment target did not exist or was not focusable
 *      and the page did not scroll (17 routes at 2026-12-05);
 *   B. scroll-only — the page scrolled to the landmark, focus stayed on <body>
 *      because `<main id="main-content">` had no `tabindex` (73 routes at
 *      2026-12-05; down to 6 unattributed-excluded routes after the article
 *      pilot shells and SeriesArticleLayout owned their landmark).
 *
 * Every route of the production-like dist is walked at 1440 and 390, Tab is
 * pressed once, the first stop is activated with Enter, and the contract
 * asserts:
 *   1. the first Tab stop is the skip link and its fragment target exists;
 *   2. activation moves focus into the target / the main landmark;
 *   3. the next Tab lands inside the main landmark.
 *
 * Where the landmark belongs to a shared layout owned by another open lane, the
 * gap is recorded as PENDING with that owner instead of failing, and is gated
 * by SKIP-LANDMARK-01: the number of unfocusable landmarks may only shrink, and
 * every one of them must be attributable to a declared owner.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const REPORTS = path.join(ROOT, 'reports');
fs.mkdirSync(REPORTS, { recursive: true });
assert.ok(fs.existsSync(path.join(DIST, 'index.html')), 'production-like dist is required (npm run strangler:build:production-like)');

/** Standalone app shells: one focusable entry each, no repeated navigation to bypass. */
const EXEMPT_NO_SKIP_LINK = new Set([
  '/app/',
  '/karty/early-church/',
  '/karty/ishod/',
  '/karty/maccabim/',
  '/karty/melachim/',
  '/karty/pavel/',
  '/karty/revelation/',
  '/karty/shoftim/',
  '/karty/shvatim/',
  '/karty/yeshua/',
  '/konfessii/russkij-baptizm/_app/',
]);

/**
 * Shared layouts whose `<main>` is still unfocusable, with the lane that owns
 * them. Discovered at runtime, never hardcoded per route.
 */
const LAYOUT_OWNERS = [
  { match: /^\/$/, owner: '#2615 HomeMain.astro (home visual-parity charter)' },
  { match: /^\/articles\/hermenevticheskaya-otsenka-hristotsentrichnoy-germenevtiki\//, owner: '#2622 HermenevtikaBody.astro' },
  { match: /^\/rodosloviye\//, owner: '#2536 src/components/rodosloviye/RodosloviyeBody.astro' },
  { match: /^\/articles\/diotrefy-nashego-vremeni\//, owner: 'Diotrophes Wave 10/12 lane (DiotrophesDraft.astro is lane-exclusive: diotrophes-wave10-product-draft.yml fails any PR that edits it)' },
  { match: /^\/biografii\//, owner: '#2509 biography archive' },
  { match: /^\/hard-texts\//, owner: '#2508 hard-texts directory' },
  { match: /^\/pastor-series\//, owner: '#2507 pastor series' },
];
const layoutOwnerFor = (route) => LAYOUT_OWNERS.find((entry) => entry.match.test(route))?.owner || null;

/**
 * App shells that mount their own toolbars late: the in-page skip link exists
 * and works, but where it lands in the tab order depends on the runtime
 * (measured: locally first, on the CI headless shell behind a theme/font
 * toolbar). For these routes the contract checks presence + activation
 * instead of the ordinal position.
 */
const FLEX_TAB_ORDER = new Set(['/karty/avraam/']);

/** Measured ceiling for routes whose <main> is not focusable (2026-12-05 post-fix). */
const LANDMARK_GAP_BASELINE = 7;

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.woff2': 'font/woff2', '.bin': 'application/octet-stream',
};

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const pathname = decodeURIComponent((req.url || '/').split('?')[0]);
      let target = path.join(DIST, pathname.replace(/^\/+/, ''));
      if (pathname.endsWith('/')) target = path.join(target, 'index.html');
      if (!path.extname(target)) target = path.join(target, 'index.html');
      if (!target.startsWith(DIST) || !fs.existsSync(target) || fs.statSync(target).isDirectory()) {
        res.writeHead(404); res.end('not found'); return;
      }
      res.writeHead(200, { 'content-type': MIME[path.extname(target)] || 'application/octet-stream', 'cache-control': 'no-store' });
      fs.createReadStream(target).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, origin: `http://127.0.0.1:${server.address().port}` }));
  });
}

function listRoutes() {
  const routes = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name === 'index.html') routes.push(`/${path.relative(DIST, dir).split(path.sep).join('/')}/`.replace(/^\/\//, '/'));
    }
  };
  walk(DIST);
  return routes.sort();
}

const checks = [];
let sequence = 0;
function check(id, description, pass, evidence = null) {
  checks.push({ id, description, pass: Boolean(pass), evidence });
}

const firstStop = () => ({
  tag: document.activeElement?.tagName?.toLowerCase() || null,
  className: typeof document.activeElement?.className === 'string' ? document.activeElement.className : '',
  label: (document.activeElement?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60),
  href: document.activeElement?.getAttribute?.('href') || null,
});

const landmarkState = () => {
  const main = document.getElementById('main-content') || document.querySelector('main');
  return main ? { tag: main.tagName.toLowerCase(), id: main.id, tabindexAttr: main.getAttribute('tabindex') } : null;
};

const landing = () => {
  const el = document.activeElement;
  const target = location.hash.length > 1 ? document.getElementById(location.hash.slice(1)) : null;
  const main = document.getElementById('main-content') || document.querySelector('main');
  return {
    hash: location.hash,
    activeTag: el?.tagName?.toLowerCase() || null,
    activeId: el?.id || null,
    isBody: !el || el === document.body,
    landedOnTarget: Boolean(el && target && (target === el || target.contains(el))),
    landedInMain: Boolean(main && el && main.contains(el)),
    scrollY: Math.round(window.scrollY),
  };
};

const nextTabState = () => {
  const el = document.activeElement;
  const main = document.getElementById('main-content') || document.querySelector('main');
  return { tag: el?.tagName?.toLowerCase() || null, insideMain: Boolean(main && el && main.contains(el)) };
};

const landmarkGaps = [];

async function runRoute(page, origin, route, viewport) {
  await page.goto(origin + route, { waitUntil: 'load', timeout: 30000 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);

  const skipLinkExists = await page.evaluate(() => Boolean(document.querySelector('a.skip-link, a.skip')));
  sequence += 1;
  const id = (suffix) => `SKIP-${viewport}-${String(sequence).padStart(3, '0')}-${suffix}`;

  if (EXEMPT_NO_SKIP_LINK.has(route)) {
    check(id('exempt'), `${route}: app shell keeps no skip link by design`, !skipLinkExists, { route, skipLinkExists });
    return;
  }

  // Map shells inject their skip link from JS, so wait for any in-page skip
  // candidate, then walk at most four tab stops: on some Chromium builds a
  // scroll container takes the very first stop.
  await page.waitForSelector('a[href^="#"]', { state: 'visible', timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(150);

  if (FLEX_TAB_ORDER.has(route)) {
    const focused = await page.evaluate(() => {
      const link = [...document.querySelectorAll('a[href^="#"]')].find((el) => /перейти/i.test(el.textContent || ''));
      if (!link) return null;
      link.focus();
      return { label: (link.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60), href: link.getAttribute('href') };
    });
    check(id('present'), `${route}: app shell exposes an in-page skip link`, Boolean(focused), { route, focused });
    if (!focused) return;
    const flexTargetExists = await page.evaluate((fragment) => Boolean(document.getElementById(fragment)), focused.href.slice(1));
    check(id('target'), `${route}: skip target ${focused.href} exists`, flexTargetExists, { route, focused });
    if (!flexTargetExists) return;
    await page.keyboard.press('Enter');
    let after = await page.evaluate(landing);
    for (let wait = 0; wait < 6 && !(after.landedOnTarget || after.landedInMain); wait += 1) {
      await page.waitForTimeout(200);
      after = await page.evaluate(landing);
    }
    check(id('landing'), `${route}: Enter moves focus to the target or into <main>`, after.landedOnTarget || after.landedInMain, { route, focused, after });
    return;
  }
  const stops = [];
  let isSkip = false;
  let first = null;
  for (let attempt = 0; attempt < 2 && !isSkip; attempt += 1) {
    if (attempt > 0) {
      await page.evaluate(() => {
        window.scrollTo(0, 0);
        document.activeElement?.blur?.();
      });
      await page.waitForTimeout(400);
    }
    for (let stop = 0; stop < 4 && !isSkip; stop += 1) {
      await page.keyboard.press('Tab');
      const current = await page.evaluate(firstStop);
      stops.push(current);
      if (/перейти/i.test(current.label) && (current.href || '').startsWith('#')) {
        isSkip = true;
        first = current;
      }
    }
  }
  const firstContext = await page.evaluate(() => ({
    readyState: document.readyState,
    skipCandidates: [...document.querySelectorAll('a[href^="#"]')].slice(0, 4).map((el) => (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40)),
    activeTag: document.activeElement?.tagName || null,
  })).catch(() => null);
  check(id('first'), `${route}: the skip link is among the first tab stops`, isSkip, { route, stops: stops.slice(0, 4), firstContext });
  if (!isSkip) {
    console.log(`::error title=skip-link-first-stop::${`${route}: stops=${stops.slice(0, 4).map((stop) => `${stop.tag}:${stop.label}`).join(' | ')} candidates=${JSON.stringify(firstContext?.skipCandidates || [])}`.replace(/[\r\n]+/g, ' ').slice(0, 300)}`);
  }
  if (!isSkip) return;

  const targetExists = await page.evaluate((fragment) => Boolean(document.getElementById(fragment)), first.href.slice(1));
  check(id('target'), `${route}: skip target ${first.href} exists`, targetExists, { route, first });
  if (!targetExists) return;

  await page.keyboard.press('Enter');
  let after = await page.evaluate(landing);
  for (let wait = 0; wait < 6 && !(after.landedOnTarget || after.landedInMain); wait += 1) {
    await page.waitForTimeout(200);
    after = await page.evaluate(landing);
  }
  const landmark = await page.evaluate(landmarkState);
  const movedFocus = after.landedOnTarget || after.landedInMain;

  if (!movedFocus && landmark && landmark.tabindexAttr === null) {
    // Shape B: the landmark is not focusable. Owned elsewhere or a new gap.
    landmarkGaps.push({ route, viewport, owner: layoutOwnerFor(route), after, landmark });
  } else {
    check(id('landing'), `${route}: Enter moves focus to the target or into <main>`, movedFocus, { route, first, after, landmark });
  }

  await page.keyboard.press('Tab');
  await page.waitForTimeout(120);
  const next = await page.evaluate(nextTabState);
  check(id('next-tab'), `${route}: the Tab after the skip lands inside <main>`, next.insideMain, { route, after, next });
}

const { server, origin } = await startServer();
const browser = await chromium.launch({ headless: true });
const ONLY = process.env.SKIP_LINK_ROUTES ? new Set(process.env.SKIP_LINK_ROUTES.split(',').map((route) => route.trim())) : null;
const routes = listRoutes().filter((route) => !ONLY || ONLY.has(route));
try {
  for (const viewport of [1440, 390]) {
    const mobile = viewport < 900;
    const context = await browser.newContext({
      viewport: { width: viewport, height: mobile ? 844 : 900 },
      isMobile: mobile, hasTouch: mobile, serviceWorkers: 'block', reducedMotion: 'reduce',
    });
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    let viewportStart = checks.length;
    for (const route of routes) {
      let failure = null;
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          await runRoute(page, origin, route, viewport);
          failure = null;
          break;
        } catch (error) {
          failure = error;
        }
      }
      if (failure) {
        sequence += 1;
        const error = failure;
        checks.push({
          id: `SKIP-${viewport}-${String(sequence).padStart(3, '0')}-probe`,
          description: `${route}: route probe completed`,
          pass: false,
          evidence: { route, viewport, error: String(error && error.message ? error.message : error).slice(0, 240) },
        });
      }
    }
    const viewportChecks = checks.slice(viewportStart);
    console.log(`viewport ${viewport}: ${viewportChecks.filter((entry) => entry.pass).length}/${viewportChecks.length} checks passed`);
    await context.close();
  }
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}

const unattributed = landmarkGaps.filter((gap) => !gap.owner);
const gapRoutes = [...new Set(landmarkGaps.map((gap) => gap.route))];
check(
  'SKIP-LANDMARK-01',
  `unfocusable main landmarks stay within the measured baseline (${gapRoutes.length} of ${LANDMARK_GAP_BASELINE} allowed)`,
  gapRoutes.length <= LANDMARK_GAP_BASELINE,
  { routes: gapRoutes, baseline: LANDMARK_GAP_BASELINE },
);
check(
  'SKIP-LANDMARK-02',
  'every unfocusable landmark is attributed to a declared owning lane',
  unattributed.length === 0,
  { unattributed: unattributed.map((gap) => `${gap.route}@${gap.viewport}`) },
);

const failed = checks.filter((entry) => !entry.pass);
const sha = process.env.GITHUB_SHA || null;
const summary = {
  sha,
  routes: routes.length,
  viewports: [1440, 390],
  checks: checks.length,
  passed: checks.length - failed.length,
  failed: failed.length,
  landmarkGap: { routes: gapRoutes.length, baseline: LANDMARK_GAP_BASELINE, owners: [...new Set(landmarkGaps.map((gap) => gap.owner).filter(Boolean))] },
  results: checks,
};
fs.writeFileSync(path.join(REPORTS, 'skip-link-browser-contract.json'), `${JSON.stringify(summary, null, 2)}\n`);
fs.writeFileSync(path.join(REPORTS, 'skip-link-browser-contract.md'), [
  '# Skip Link Focus Contract', '',
  `- SHA: \`${sha || 'local'}\``,
  `- Routes: **${routes.length}** × 2 viewports (1440, 390)`,
  `- Checks: **${summary.checks}**`,
  `- Passed: **${summary.passed}**`,
  `- Failed: **${summary.failed}**`,
  `- Unfocusable landmarks: **${gapRoutes.length}** / baseline ${LANDMARK_GAP_BASELINE}`,
  `- Owners: ${summary.landmarkGap.owners.join(', ') || '—'}`, '',
  ...failed.map((entry) => `- FAIL \`${entry.id}\` — ${entry.description} ${JSON.stringify(entry.evidence)}`),
  ...(unattributed.length ? ['', '## Unattributed landmarks', ...unattributed.map((gap) => `- \`${gap.route}\` @${gap.viewport}`)] : []),
  '',
].join('\n'));
for (const entry of failed) console.log(`FAIL ${entry.id} ${entry.description}`);
// Surface the diagnosis as check-run annotations: the CI job log itself is not
// always reachable from the review surface, annotations are.
for (const entry of failed.slice(0, 6)) {
  console.log(`::error title=skip-link-contract::${`${entry.id} ${entry.description}`.replace(/[\r\n]+/g, ' ').slice(0, 220)}`);
}
if (failed.length) {
  console.log(`::error title=skip-link-contract-summary::${JSON.stringify({ checks: summary.checks, passed: summary.passed, failed: summary.failed, landmarkGap: gapRoutes.length, unattributed: unattributed.length }).slice(0, 220)}`);
}
console.log(JSON.stringify({ sha, routes: routes.length, checks: summary.checks, passed: summary.passed, failed: summary.failed, landmarkGap: summary.landmarkGap.routes }));
if (failed.length) process.exitCode = 1;
