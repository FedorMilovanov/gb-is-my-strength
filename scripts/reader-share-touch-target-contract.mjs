#!/usr/bin/env node
// Selection share popup — touch target contract.
//
// Guards the coarse-pointer fix for #selection-share-popup .ss-btn. The base
// rule is `#selection-share-popup .ss-btn` (1,1,0); a coarse-pointer rule must
// therefore also be ID-scoped or it is dead code. Before the fix the popup
// stayed 36x36 on real touch devices while matchMedia('(pointer:coarse)')
// was true.
//
// Usage:
//   node scripts/reader-share-touch-target-contract.mjs
//   ATLAS_BASE=http://127.0.0.1:8911 GB_SHARE_BROWSERS=webkit node scripts/...mjs
//
// Requires a built site (build:production-like) served over HTTP, and
// Playwright with at least one engine installed.
//
// IMPORTANT: this contract fails on a main that does not yet carry the fix, and
// that is the point. Land the CSS change (audit/patches/ss-btn-coarse-44.patch)
// and this file together, in that order; wiring it into a workflow before the
// fix lands will produce a red gate on every PR.

import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright';

const BASE = String(process.env.ATLAS_BASE || process.env.AUDIT_BASE || 'http://127.0.0.1:8911').replace(/\/$/, '');
const BROWSERS = { chromium, webkit };
const NAMES = String(process.env.GB_SHARE_BROWSERS || 'chromium,webkit')
  .split(',')
  .map((x) => x.trim())
  .filter(Boolean);

// A route with running text we can select without opening any menu.
const ROUTES = String(process.env.GB_SHARE_ROUTES || '/rodosloviye/,/articles/dzhon-gill-chast-2-uchenyi/')
  .split(',')
  .map((x) => x.trim())
  .filter(Boolean);

const COARSE_MIN = 44; // GB touch floor for chrome controls
const FINE_EXPECTED = 36; // approved desktop geometry

const VIEWPORTS = [
  { label: 'mobile-touch', width: 390, height: 844, touch: true },
  { label: 'desktop-fine', width: 1440, height: 900, touch: false },
];

async function selectText(page) {
  return page.evaluate(() => {
    const paragraphs = [...document.querySelectorAll('article p, main p')].filter(
      (p) => (p.textContent || '').trim().length > 40,
    );
    if (paragraphs.length === 0) return false;
    const first = paragraphs[0];
    const last = paragraphs[Math.min(paragraphs.length - 1, 2)];
    const range = document.createRange();
    range.setStart(first.firstChild || first, 0);
    range.setEnd(last.firstChild || last, (last.textContent || '').length);
    const selection = getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    document.dispatchEvent(new Event('selectionchange'));
    document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, clientX: 180, clientY: 300 }));
    return true;
  });
}

const failures = [];
let assertionsRun = 0;
function check(ok, message) {
  assertionsRun += 1;
  if (!ok) failures.push(message);
  console.log(`  ${ok ? 'OK  ' : 'FAIL'} ${message}`);
}

for (const name of NAMES) {
  const engine = BROWSERS[name];
  assert.ok(engine, `unknown browser ${name}`);
  let browser;
  try {
    // Sandboxes and CI images often need an explicit binary. WebKit builds that
    // ship their own launcher also need the launcher's environment passed on.
    const envExecutable = process.env[`GB_${name.toUpperCase()}_EXECUTABLE`];
    const launchOptions = { headless: true, args: name === 'chromium' ? ['--no-sandbox', '--disable-dev-shm-usage'] : [] };
    if (envExecutable) {
      launchOptions.executablePath = envExecutable;
      launchOptions.env = { ...process.env };
    }
    browser = await engine.launch(launchOptions);
  } catch (error) {
    console.log(`SKIP ${name}: cannot launch here (${String(error).split('\n')[0].slice(0, 90)})`);
    continue;
  }
  try {
    for (const route of ROUTES) {
      for (const vp of VIEWPORTS) {
        const context = await browser.newContext({
          viewport: { width: vp.width, height: vp.height },
          hasTouch: vp.touch,
          isMobile: vp.touch,
          locale: 'ru-RU',
        });
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', (error) => errors.push(String(error).slice(0, 120)));
        const tag = `${name} ${vp.label} ${route}`;
        try {
          const response = await page.goto(BASE + route, { waitUntil: 'load', timeout: 45000 });
          check(!!response && response.ok(), `${tag}: route served`);
          await page.waitForTimeout(700);
          const selected = await selectText(page);
          await page.waitForTimeout(900);
          const measured = await page.evaluate(() => {
            const button = document.querySelector('#selection-share-popup .ss-btn');
            if (!button) return null;
            const rect = button.getBoundingClientRect();
            const style = getComputedStyle(button);
            return {
              width: Math.round(rect.width * 10) / 10,
              height: Math.round(rect.height * 10) / 10,
              coarse: matchMedia('(pointer:coarse)').matches,
              display: style.display,
              actionsWidth: Math.round(
                (document.querySelector('#selection-share-popup .ss-actions') || { getBoundingClientRect: () => ({ width: 0 }) })
                  .getBoundingClientRect().width,
              ),
              buttons: document.querySelectorAll('#selection-share-popup .ss-btn').length,
              overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth,
            };
          });
          if (!selected || !measured) {
            console.log(`SKIP ${tag}: selection popup not reachable on this route`);
            await context.close();
            continue;
          }
          check(measured.coarse === vp.touch, `${tag}: pointer:coarse matches the touch profile`);
          if (vp.touch) {
            check(
              measured.width >= COARSE_MIN && measured.height >= COARSE_MIN,
              `${tag}: touch target ${measured.width}x${measured.height} >= ${COARSE_MIN}x${COARSE_MIN}`,
            );
          } else {
            check(
              measured.width === FINE_EXPECTED && measured.height === FINE_EXPECTED,
              `${tag}: desktop geometry unchanged at ${measured.width}x${measured.height} (expected ${FINE_EXPECTED})`,
            );
          }
          check(!measured.overflowX, `${tag}: no horizontal overflow with ${measured.buttons} buttons`);
          check(errors.length === 0, `${tag}: no page errors${errors.length ? ` (${errors.join(' | ')})` : ''}`);
        } catch (error) {
          check(false, `${tag}: ${String(error).split('\n')[0].slice(0, 140)}`);
        } finally {
          await context.close();
        }
      }
    }
  } finally {
    await browser.close();
  }
}

if (assertionsRun === 0) {
  console.error('\n[share-touch-target] no browser produced a measurement (set GB_WEBKIT_EXECUTABLE or install an engine)');
  process.exitCode = 1;
} else if (failures.length > 0) {
  console.error(`\n[share-touch-target] ${failures.length} failure(s)`);
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exitCode = 1;
} else {
  console.log('\n[share-touch-target] PASS');
}
