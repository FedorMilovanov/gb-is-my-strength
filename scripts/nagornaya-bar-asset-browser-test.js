#!/usr/bin/env node
'use strict';

const assert = require('assert');
const fs = require('fs');
const http = require('http');
const path = require('path');
const { chromium, webkit } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.woff2': 'font/woff2',
};

function serve() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const url = new URL(req.url, 'http://127.0.0.1');
      let rel = decodeURIComponent(url.pathname).replace(/^\/+/, '');
      if (!rel || rel.endsWith('/')) rel += 'index.html';
      const file = path.resolve(DIST, rel);
      if (!file.startsWith(DIST + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
        res.writeHead(404); res.end('not found'); return;
      }
      res.writeHead(200, { 'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

(async () => {
  assert(fs.existsSync(path.join(DIST, 'nagornaya/chast-1/index.html')), 'run production-like build first');
  const server = await serve();
  const port = server.address().port;
  const browser = await chromium.launch({ headless: true, ...(process.env.GB_PLAYWRIGHT_CHROMIUM ? { executablePath: process.env.GB_PLAYWRIGHT_CHROMIUM } : {}) });
  try {
    const page = await browser.newPage({serviceWorkers:'block'});
    await page.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:'+port+'/')?r.continue():r.abort());
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(String(error)));

    // Landing and reference pages keep site navigation. Chapters get Reader.
    const topBarRoutes = ['/nagornaya/', '/nagornaya/istochniki/', '/nagornaya/nakhodki/'];
    for (const width of [360, 390]) {
      await page.setViewportSize({ width, height: 844 });
      for (const route of topBarRoutes) {
        await page.goto(`http://127.0.0.1:${port}${route}`, { waitUntil: 'domcontentloaded' });
        await page.waitForSelector('#menuBtn', { state: 'visible' });
        await page.waitForTimeout(150);
        const trigger = await page.evaluate(() => {
          const btn = document.getElementById('menuBtn');
          const icon = btn.querySelector('div');
          const b = btn.getBoundingClientRect();
          const i = icon.getBoundingClientRect();
          return {
            width: Math.round(b.width), height: Math.round(b.height),
            dx: Math.round((i.left + i.width / 2) - (b.left + b.width / 2)),
            dy: Math.round((i.top + i.height / 2) - (b.top + b.height / 2)),
            expanded: btn.getAttribute('aria-expanded'),
          };
        });
        assert(trigger.width >= 44 && trigger.height >= 44, `${route} @ ${width}: menu trigger ${trigger.width}x${trigger.height} < 44x44`);
        assert(Math.abs(trigger.dx) <= 1 && Math.abs(trigger.dy) <= 1, `${route} @ ${width}: menu glyph off-centre (${trigger.dx},${trigger.dy})`);
        assert.strictEqual(trigger.expanded, 'false', `${route} @ ${width}: menu starts expanded`);
        await page.locator('#menuBtn').click();
        await page.waitForFunction(() => document.getElementById('menuBtn').getAttribute('aria-expanded') === 'true');
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => document.getElementById('menuBtn').getAttribute('aria-expanded') === 'false');
        console.log(`PASS top bar ${route} @ ${width}: menu trigger ${trigger.width}x${trigger.height}, glyph offset ${trigger.dx},${trigger.dy}, opens and Esc-closes`);
      }
    }

    await page.close();
    // Mobile and tablet share a single runtime. Only a crossing of 1121px
    // permits one reload to pick up the desktop presentation.
    for (const engine of [chromium, webkit]) {
      const adaptive = engine === chromium ? browser : await engine.launch();
      try {
        for (let part = 1; part <= 5; part++) {
          const p = await adaptive.newPage({ viewport: { width: 1024, height: 844 },
            reducedMotion: 'reduce', serviceWorkers: 'block' });
          p.setDefaultTimeout(12000);
          const origin = 'http://127.0.0.1:' + port;
          const name = engine.name() + ' part ' + part;
          await p.route('**/*', r => r.request().url().startsWith(origin + '/') ? r.continue() : r.abort());
          p.on('pageerror', e => pageErrors.push(name + ': ' + e.message));
          try {
            await p.goto(origin + '/nagornaya/chast-' + part + '/', { waitUntil: 'load' });
            const epoch = await p.evaluate(() => performance.timeOrigin);
            const toc = p.locator('#mobPartTocBtn');
            const overlay = p.locator('#partTocOverlay');
            const save = p.locator('.mobile-top-save');
            for (const width of [390, 1024, 360, 320, 1120]) {
              await p.setViewportSize({width, height:844});
              await toc.waitFor();
              await p.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
              const state = await p.evaluate(() => {
                const shown = el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden';
                const count = selector => [...document.querySelectorAll(selector)].filter(shown).length;
                return { epoch:performance.timeOrigin, overflow:document.documentElement.scrollWidth - innerWidth,
                  legacy:document.querySelectorAll('#bottomBar,#btocOverlay,.gb-mobile-fallback-controls').length,
                  chrome:count('[data-reader-engine="series"][data-reader-series="nagornaya"]'),
                  play:count('.reader-mobile-play'), save:count('.mobile-top-save'), settings:count('#mobSettingsBtn'),
                  bars:count('.mobile-bottom-bar'), content:count('main > article[data-pagefind-body]') };
              });
              assert.deepStrictEqual(state, {epoch, overflow:0, legacy:0, chrome:1, play:1, save:1,
                settings:1, bars:1, content:1}, name + ' @' + width + ' ' + JSON.stringify(state));
              if (width > 390) continue;
              const bounds = await toc.boundingBox();
              assert(bounds.width >= 44 && bounds.height >= 44, name + ' TOC target');
              await toc.click();
              await p.waitForFunction(() => document.getElementById('partTocOverlay').getAttribute('aria-hidden') === 'false');
              assert(await overlay.locator('[role="dialog"]').isVisible());
              await p.keyboard.press('Escape');
              await p.waitForFunction(() => !document.documentElement.hasAttribute('data-scroll-locked') &&
                document.getElementById('partTocOverlay').getAttribute('aria-hidden') === 'true');
              const before = await save.getAttribute('aria-pressed');
              assert(['true','false'].includes(before), name + ' Save state');
              for (const value of [String(before !== 'true'), before]) {
                await save.click();
                await p.waitForFunction(value => document.querySelector('.mobile-top-save').getAttribute('aria-pressed') === value, value);
              }
              if (engine === chromium && width === 390) {
                await p.emulateMedia({media:'print'});
                assert(!await toc.isVisible() && !await overlay.isVisible() && await p.locator('main > article[data-pagefind-body]').isVisible(), name + ' print');
                await p.emulateMedia({media:'screen'});
                await toc.waitFor();
              }
            }
            await p.setViewportSize({width:1121,height:844});
            await p.waitForSelector('body.np-w57-ready main > article[data-pagefind-body]');
            for (const width of [1121, 1440]) {
              await p.setViewportSize({width,height:844});
              const result = await p.evaluate(() => {
                const links = [...document.querySelectorAll('#gbs2Toc a')];
                return [document.documentElement.scrollWidth - innerWidth, links.length,
                  links.filter(a => !document.getElementById(decodeURIComponent(a.hash.slice(1)))).length,
                  document.querySelectorAll('[data-reader-integrated-rail="series"]').length];
              });
              assert.deepStrictEqual(result, [0, part === 4 ? 14 : 11, 0, 1], name + ' @' + width);
            }
            console.log('PASS ' + name + ' mobile, tablet, desktop, anchors and Save round trip');
          } finally { await p.close(); }
        }
      } finally { if (adaptive !== browser) await adaptive.close(); }
    }
    assert.deepStrictEqual(pageErrors, [], `browser page errors:\n${pageErrors.join('\n')}`);
    console.log('✅ Nagornaya bar browser matrix: parts 1–5 @ 320–1440');
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
})().catch((error) => {
  console.error(error.stack || error);
  process.exit(1);
});
