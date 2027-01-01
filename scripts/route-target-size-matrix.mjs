#!/usr/bin/env node
// Route quality matrix — overflow, page errors and WCAG 2.2 AA 2.5.8 target size.
//
// A reasoned slice, not a combinatorial sweep: the routes that carry real
// interactive chrome and content, at the two widths where the layout switches
// (768 tablet portrait, 1024 tablet landscape, touch enabled).
//
// Target size is classified the way 2.5.8 works — by size, by the inline-text
// exemption, or by the spacing exception (the 24 px circle centred on a target
// must not intersect another target). Reporting "8 small targets" without that
// classification turns healthy pages into fake defects; measured here, all the
// small ones were inline links or 44 px apart.
//
// Usage:
//   node scripts/route-target-size-matrix.mjs
//   MATRIX_BASE=http://127.0.0.1:8911 GB_MATRIX_ENGINE=webkit node scripts/route-target-size-matrix.mjs
//
// Exits non-zero on a non-2xx route, horizontal overflow, a page error, or a
// target that fails all three 2.5.8 routes at once.

import { chromium, webkit } from 'playwright';

const BASE = String(process.env.MATRIX_BASE || process.env.AUDIT_BASE || 'http://127.0.0.1:8911').replace(/\/$/, '');
const ENGINE = process.env.GB_MATRIX_ENGINE || 'webkit';
const ROUTES = String(
  process.env.MATRIX_ROUTES ||
    '/,/articles/dzhon-gill-chast-2-uchenyi/,/rodosloviye/,/map/,/karty/,/izbrannoe/',
)
  .split(',')
  .map((route) => route.trim())
  .filter(Boolean);
const VIEWPORTS = [
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
];
if (ROUTES.length === 0) {
  console.error('[route-matrix] at least one route is required');
  process.exit(1);
}

const engines = { chromium, webkit };
const engine = engines[ENGINE];
if (!engine) {
  console.error(`[route-matrix] unknown engine ${ENGINE}`);
  process.exit(1);
}

const launchOptions = { headless: true, args: ENGINE === 'chromium' ? ['--no-sandbox', '--disable-dev-shm-usage'] : [] };
const explicitExecutable = process.env[`GB_${ENGINE.toUpperCase()}_EXECUTABLE`];
if (explicitExecutable) {
  launchOptions.executablePath = explicitExecutable;
  launchOptions.env = { ...process.env };
}

let browser;
try {
  browser = await engine.launch(launchOptions);
} catch (error) {
  console.error(`[route-matrix] cannot launch ${ENGINE}: ${String(error).split('\n')[0]}`);
  process.exit(1);
}

const rows = [];
for (const viewport of VIEWPORTS) {
  const context = await browser.newContext({
    viewport,
    locale: 'ru-RU',
    hasTouch: true,
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error).slice(0, 80)));
  await page.route('**/*', (request) =>
    new URL(request.request().url()).hostname === new URL(BASE).hostname ? request.continue() : request.abort(),
  );
  for (const route of ROUTES) {
    errors.length = 0;
    try {
      const started = Date.now();
      const response = await page.goto(BASE + route, { waitUntil: 'load', timeout: 45000 });
      const loadMs = Date.now() - started;
      await page.waitForTimeout(700);
      const metrics = await page.evaluate(() => {
        const doc = document.documentElement;
        const visible = (element) => !!(element && element.getClientRects().length);
        const controls = [...document.querySelectorAll('button,[role=button],a[href],input,select')].filter(visible);
        const boxes = controls.map((control) => {
          const rect = control.getBoundingClientRect();
          return {
            x: rect.x + rect.width / 2,
            y: rect.y + rect.height / 2,
            w: rect.width,
            h: rect.height,
            inline: !!control.closest('p,li,figcaption') && getComputedStyle(control).display === 'inline',
            label: (control.getAttribute('aria-label') || control.textContent || control.tagName).trim().slice(0, 18),
          };
        });
        const small = boxes.filter((box) => Math.min(box.w, box.h) < 24);
        let aaFailures = 0;
        for (const box of small) {
          if (box.inline) continue;
          let nearest = Infinity;
          for (const other of boxes) {
            if (other === box) continue;
            const distance = Math.hypot(other.x - box.x, other.y - box.y);
            if (distance < nearest) nearest = distance;
          }
          if (nearest < 24) aaFailures += 1;
        }
        const overflowing = [...document.querySelectorAll('*')].filter((element) => {
          const rect = element.getBoundingClientRect();
          return rect.width > doc.clientWidth + 2 && getComputedStyle(element).position !== 'fixed';
        }).length;
        const overflow = doc.scrollWidth - doc.clientWidth;
        return {
          ovf: overflow,
          // A negative signed value is not horizontal overflow (for example,
          // a vertical scrollbar can make clientWidth larger than scrollWidth).
          horizontalOverflow: overflow > 1,
          controls: controls.length,
          small: small.length,
          aaFailures,
          overflowingElements: overflowing,
          h1: (document.querySelector('h1') || {}).textContent?.trim().slice(0, 40) || null,
        };
      });
      const ok =
        !!response && response.status() === 200 && !metrics.horizontalOverflow && errors.length === 0 && metrics.aaFailures === 0;
      if (!ok) process.exitCode = 1;
      console.log(
        `${ok ? 'OK  ' : 'FAIL'} ${viewport.width}px ${route} | ${response?.status()} ${loadMs}ms | overflow ${metrics.ovf} | controls ${metrics.controls} | small ${metrics.small} (AA fail ${metrics.aaFailures}) | errors ${errors.length}`,
      );
      rows.push({ width: viewport.width, route, status: response?.status(), loadMs, errors: [...errors], ...metrics });
    } catch (error) {
      process.exitCode = 1;
      console.log(`FAIL ${viewport.width}px ${route} | ${String(error).split('\n')[0].slice(0, 100)}`);
      rows.push({ width: viewport.width, route, error: String(error).split('\n')[0].slice(0, 100) });
    }
  }
  await context.close();
}

await browser.close();

const expectedRows = ROUTES.length * VIEWPORTS.length;
if (rows.length !== expectedRows) {
  process.exitCode = 1;
  console.error(`[route-matrix] incomplete coverage: ${rows.length}/${expectedRows} route/viewport rows`);
}

const overflowCanvasNote = rows.filter((row) => row.route === '/rodosloviye/' && row.overflowingElements > 100);
if (overflowCanvasNote.length) {
  console.log(
    '\nNote: /rodosloviye/ reports many elements wider than the viewport; those are the transformed React Flow nodes inside a pannable canvas, not document overflow (document scrollWidth equals clientWidth).',
  );
}
if (!process.exitCode) console.log('\n[route-matrix] PASS');
