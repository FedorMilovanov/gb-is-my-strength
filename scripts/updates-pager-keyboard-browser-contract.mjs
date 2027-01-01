#!/usr/bin/env node
/**
 * /updates/ carousel: keyboard pager state contract.
 *
 * Regression for GBS-UPDATES-PAGER-FOCUS and GBS-UPDATES-SCROLL-DRIFT.
 * Both defects were reproduced in Chromium against the production-like dist:
 *   1. pressing the arrow that runs out of records disabled itself, and the
 *      browser moved focus to <body> — the next Tab restarted at the header;
 *   2. while the programmatic smooth scroll was in flight the scroll handler
 *      recomputed the active record from a half-scrolled track, so the live
 *      counter announced 2 / 2 → 1 / 2 → 2 / 2 and the pager buttons were
 *      disabled one after another.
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
assert.ok(fs.existsSync(path.join(DIST, 'updates', 'index.html')), 'production-like dist is required');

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

const checks = [];
function check(id, description, pass, evidence = null) {
  checks.push({ id, description, pass: Boolean(pass), evidence });
}

const pagerState = () => ({
  counter: document.querySelector('[data-update-counter]')?.textContent.trim(),
  prevDisabled: document.querySelector('[data-update-prev]')?.disabled,
  nextDisabled: document.querySelector('[data-update-next]')?.disabled,
  active: document.activeElement?.getAttribute?.('aria-label') || document.activeElement?.tagName,
  activeKind: document.activeElement?.dataset?.updateFilter || null,
  visibleEntries: [...document.querySelectorAll('[data-update-entry]')].filter((el) => !el.hidden).length,
  pressed: [...document.querySelectorAll('[data-update-filter]')].map((b) => ({ kind: b.dataset.updateFilter, pressed: b.getAttribute('aria-pressed') })),
});

async function counterTrace(page) {
  await page.evaluate(() => {
    window.__counterTrace = [];
    const node = document.querySelector('[data-update-counter]');
    new MutationObserver(() => window.__counterTrace.push(node.textContent.trim())).observe(node, { childList: true, characterData: true, subtree: true });
  });
}
const readTrace = (page) => page.evaluate(() => window.__counterTrace.slice());

async function mobileCase(browser, origin) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error' && !/yandex|googletagmanager|google-analytics|metrika/i.test(message.text())) errors.push(message.text()); });
  await page.goto(`${origin}/updates/`, { waitUntil: 'load' });
  await page.waitForFunction(() => document.querySelector('[data-update-archive]')?.dataset.archiveReady === '1');

  const total = await page.locator('[data-update-entry]').count();
  const initial = await page.evaluate(pagerState);
  check('UPD-M-01', 'mobile carousel starts on the first record', initial.counter === `1 / ${total}` && initial.prevDisabled && !initial.nextDisabled, { initial, total });

  await counterTrace(page);
  await page.locator('[data-update-prev]').count();
  await page.locator('[data-update-next]').focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('[data-update-counter]').textContent.trim().startsWith('2 /'));
  await page.waitForTimeout(650);
  const forward = await page.evaluate(pagerState);
  const forwardTrace = await readTrace(page);
  check('UPD-M-02', 'Enter on «Следующая» reaches the last record', forward.counter === `2 / ${total}` && forward.nextDisabled, forward);
  check('UPD-M-03', 'focus leaves the disabled arrow instead of falling to <body>', forward.active === 'Предыдущая запись', forward);
  check('UPD-M-04', 'live counter publishes only the settled record (no mid-scroll flicker)', new Set(forwardTrace).size === 1 && forwardTrace.every((value) => value === forward.counter), forwardTrace);

  await page.locator('[data-update-prev]').focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelector('[data-update-counter]').textContent.trim().startsWith('1 /'));
  await page.waitForTimeout(650);
  const backward = await page.evaluate(pagerState);
  check('UPD-M-05', 'Enter on «Предыдущая» returns to the first record', backward.counter === `1 / ${total}` && backward.prevDisabled, backward);
  check('UPD-M-06', 'focus stays on the pager when returning to the first record', backward.active === 'Следующая запись', backward);

  await page.locator('[data-update-list]').focus();
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(() => document.querySelector('[data-update-counter]').textContent.trim().startsWith('2 /'));
  await page.waitForTimeout(650);
  const arrowKey = await page.evaluate(pagerState);
  check('UPD-M-07', 'ArrowRight on the region advances and keeps focus in the carousel', arrowKey.counter === `2 / ${total}` && arrowKey.active === 'Листаемый архив обновлений', arrowKey);

  for (const kind of await page.locator('[data-update-filter]').evaluateAll((nodes) => nodes.map((node) => node.dataset.updateFilter))) {
    await page.locator(`[data-update-filter="${kind}"]`).focus();
    await page.keyboard.press('Enter');
    await page.waitForTimeout(250);
    const state = await page.evaluate(pagerState);
    const expected = await page.evaluate((value) => (value === 'all'
      ? document.querySelectorAll('[data-update-entry]').length
      : [...document.querySelectorAll('[data-update-entry]')].filter((el) => el.dataset.updateKind === value).length), kind);
    check(`UPD-M-08-${kind}`, `filter «${kind}» is exclusive and shows exactly its records`, state.pressed.filter((entry) => entry.pressed === 'true').length === 1 && state.pressed.find((entry) => entry.pressed === 'true').kind === kind && state.visibleEntries === expected && state.counter === `1 / ${expected}`, { state, expected });
  }

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  check('UPD-M-09', 'no horizontal document overflow on mobile', overflow <= 2, overflow);
  check('UPD-M-10', 'no page or console errors', errors.length === 0, errors);
  await context.close();
}

async function desktopCase(browser, origin) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`${origin}/updates/`, { waitUntil: 'load' });
  await page.waitForFunction(() => document.querySelector('[data-update-archive]')?.dataset.archiveReady === '1');

  const pager = await page.evaluate(() => {
    const box = document.querySelector('.editorial-updates-page__controls');
    const style = getComputedStyle(box);
    return { display: style.display, focusables: [...box.querySelectorAll('button')].filter((b) => b.tabIndex >= 0 && b.getBoundingClientRect().height > 0).length };
  });
  check('UPD-D-01', 'desktop archive renders no dead pager controls', pager.display === 'none' && pager.focusables === 0, pager);

  const total = await page.locator('[data-update-entry]').count();
  const initial = await page.evaluate(pagerState);
  check('UPD-D-02', 'desktop archive shows every record at once', initial.visibleEntries === total && initial.counter === `1 / ${total}`, { initial, total });

  for (const kind of await page.locator('[data-update-filter]').evaluateAll((nodes) => nodes.map((node) => node.dataset.updateFilter))) {
    await page.locator(`[data-update-filter="${kind}"]`).focus();
    await page.keyboard.press('Enter');
    await page.waitForTimeout(200);
    const state = await page.evaluate(pagerState);
    const expected = await page.evaluate((value) => (value === 'all'
      ? document.querySelectorAll('[data-update-entry]').length
      : [...document.querySelectorAll('[data-update-entry]')].filter((el) => el.dataset.updateKind === value).length), kind);
    check(`UPD-D-03-${kind}`, `desktop filter «${kind}» filters without moving focus`, state.visibleEntries === expected && state.activeKind === kind, { state, expected });
  }
  check('UPD-D-04', 'no page errors on desktop', errors.length === 0, errors);
  await context.close();
}

const { server, origin } = await startServer();
const browser = await chromium.launch({ headless: true });
try {
  await mobileCase(browser, origin);
  await desktopCase(browser, origin);
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}

const failed = checks.filter((entry) => !entry.pass);
const sha = process.env.GITHUB_SHA || null;
const summary = { sha, checks: checks.length, passed: checks.length - failed.length, failed: failed.length, results: checks };
fs.writeFileSync(path.join(REPORTS, 'updates-pager-keyboard-browser-contract.json'), `${JSON.stringify(summary, null, 2)}\n`);
fs.writeFileSync(path.join(REPORTS, 'updates-pager-keyboard-browser-contract.md'), [
  '# Updates Pager Keyboard Browser Contract', '',
  `- SHA: \`${sha || 'local'}\``,
  `- Checks: **${summary.checks}**`,
  `- Passed: **${summary.passed}**`,
  `- Failed: **${summary.failed}**`, '',
  ...checks.map((entry) => `- ${entry.pass ? 'PASS' : 'FAIL'} \`${entry.id}\` — ${entry.description}`), '',
].join('\n'));
for (const entry of checks) {
  console.log(`${entry.pass ? 'PASS' : 'FAIL'} ${entry.id} ${entry.description}`);
  if (!entry.pass) console.error(`UPDATES_PAGER_EVIDENCE ${entry.id} ${JSON.stringify(entry.evidence)}`);
}
console.log(JSON.stringify({ sha, checks: summary.checks, passed: summary.passed, failed: summary.failed }));
if (failed.length) process.exitCode = 1;
