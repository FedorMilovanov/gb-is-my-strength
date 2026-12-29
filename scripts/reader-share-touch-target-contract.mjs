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
// Playwright with at least one engine installed. A requested browser or route
// is never silently skipped: incomplete coverage is a failing result.

import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright';

const BASE = String(process.env.ATLAS_BASE || process.env.AUDIT_BASE || 'http://127.0.0.1:8911').replace(/\/$/, '');
const BROWSERS = { chromium, webkit };
const NAMES = String(process.env.GB_SHARE_BROWSERS || 'chromium,webkit')
  .split(',')
  .map((x) => x.trim())
  .filter(Boolean);

// This contract owns the legacy popup. Routes using the native reader
// selection toolbar must be covered by their own contract, not silently
// substituted here. Keep /rodosloviye/ as the default legacy-popup route.
const ROUTES = String(process.env.GB_SHARE_ROUTES || '/rodosloviye/')
  .split(',')
  .map((x) => x.trim())
  .filter(Boolean);

const COARSE_MIN = 44; // GB touch floor for chrome controls
const FINE_EXPECTED = 36; // approved desktop geometry

const VIEWPORTS = [
  { label: 'mobile-touch', width: 390, height: 844, touch: true },
  { label: 'desktop-fine', width: 1440, height: 900, touch: false },
];

assert.ok(NAMES.length > 0, 'at least one browser must be requested');
assert.ok(ROUTES.length > 0, 'at least one route must be requested');

// Use a real pointer drag after scrolling the article into view. Synthetic
// selectionchange events can be followed by a scroll/hide and do not prove
// that the popup is usable. The selection must belong to the article owner.
async function selectText(page) {
  const handle = await page.evaluateHandle(() => [...document.querySelectorAll('article p, .article-body p')]
    .find((paragraph) => (paragraph.textContent || '').trim().length > 40) || null);
  const paragraph = handle.asElement();
  if (!paragraph) {
    await handle.dispose();
    return false;
  }
  try {
    await paragraph.scrollIntoViewIfNeeded();
    await page.waitForTimeout(250);
    const box = await paragraph.boundingBox();
    if (!box || box.width < 20 || box.height < 10) return false;
    const y = box.y + Math.min(12, box.height / 2);
    await page.mouse.move(box.x + 4, y);
    await page.mouse.down();
    await page.mouse.move(box.x + Math.max(20, box.width - 4), y, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(100);
    return page.evaluate(() => {
      const selection = window.getSelection();
      if (!selection || selection.isCollapsed || selection.toString().trim().length < 12 || !selection.rangeCount) return false;
      const node = selection.getRangeAt(0).commonAncestorContainer;
      const element = node.nodeType === 1 ? node : node.parentElement;
      return Boolean(element?.closest('article, .article-body'));
    });
  } finally {
    await handle.dispose();
  }
}

const failures = [];
let assertionsRun = 0;
let measuredCombinations = 0;
function check(ok, message) {
  assertionsRun += 1;
  if (!ok) failures.push(message);
  console.log(`  ${ok ? 'OK  ' : 'FAIL'} ${message}`);
}

const expectedCombinations = NAMES.length * ROUTES.length * VIEWPORTS.length;
for (const name of NAMES) {
  const engine = BROWSERS[name];
  assert.ok(engine, `unknown browser ${name}`);
  let browser;
  try {
    const envExecutable = process.env[`GB_${name.toUpperCase()}_EXECUTABLE`];
    const launchOptions = { headless: true, args: name === 'chromium' ? ['--no-sandbox', '--disable-dev-shm-usage'] : [] };
    if (envExecutable) {
      launchOptions.executablePath = envExecutable;
      launchOptions.env = { ...process.env };
    }
    browser = await engine.launch(launchOptions);
  } catch (error) {
    // A requested engine that cannot launch is missing coverage, not a PASS.
    check(false, `${name}: browser launch failed (${String(error).split('\n')[0].slice(0, 140)})`);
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
          const selected = await selectText(page);
          check(selected, `${tag}: article selection established`);
          if (!selected) throw new Error('no article selection could be established');
          await page.waitForSelector('#selection-share-popup.ss-visible[aria-hidden="false"]', {
            state: 'visible', timeout: 5000,
          });
          const measured = await page.evaluate(() => {
            const popup = document.querySelector('#selection-share-popup');
            if (!popup) return null;
            const popupRect = popup.getBoundingClientRect();
            const popupStyle = getComputedStyle(popup);
            const visible = popup.classList.contains('ss-visible') &&
              popup.getAttribute('aria-hidden') === 'false' && !popup.inert &&
              popupRect.width > 0 && popupRect.height > 0 && popupStyle.display !== 'none' &&
              popupStyle.visibility !== 'hidden';
            const buttons = [...popup.querySelectorAll('.ss-btn')].map((button) => {
              const rect = button.getBoundingClientRect();
              const style = getComputedStyle(button);
              const inViewport = rect.left >= -0.5 && rect.top >= -0.5 &&
                rect.right <= innerWidth + 0.5 && rect.bottom <= innerHeight + 0.5;
              const hit = rect.width > 0 && rect.height > 0 && inViewport &&
                button.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
              return {
                id: button.id || button.getAttribute('aria-label') || button.tagName,
                width: Math.round(rect.width * 10) / 10,
                height: Math.round(rect.height * 10) / 10,
                visible: !!button.getClientRects().length && style.display !== 'none' && style.visibility !== 'hidden',
                inViewport,
                hit,
              };
            });
            const doc = document.documentElement;
            return {
              visible,
              buttons,
              coarse: matchMedia('(pointer:coarse)').matches,
              overflowX: doc.scrollWidth > doc.clientWidth + 1,
              overflow: doc.scrollWidth - doc.clientWidth,
            };
          });
          if (!measured) throw new Error('selection popup is missing');
          measuredCombinations += 1;
          check(measured.visible, `${tag}: popup is visible and not inert`);
          check(measured.buttons.length > 0, `${tag}: popup has share/copy controls`);
          check(measured.buttons.every((button) => button.visible && button.inViewport && button.hit),
            `${tag}: every popup control is visible, in viewport and hit-testable (${measured.buttons.map((button) => button.id).join(', ')})`);
          check(measured.coarse === vp.touch, `${tag}: pointer:coarse matches the touch profile`);
          if (vp.touch) {
            check(measured.buttons.every((button) => button.width >= COARSE_MIN && button.height >= COARSE_MIN),
              `${tag}: every touch target ${measured.buttons.map((button) => `${button.width}x${button.height}`).join(', ')} >= ${COARSE_MIN}x${COARSE_MIN}`);
          } else {
            check(measured.buttons.every((button) => button.width === FINE_EXPECTED && button.height === FINE_EXPECTED),
              `${tag}: desktop geometry unchanged (${measured.buttons.map((button) => `${button.width}x${button.height}`).join(', ')})`);
          }
          check(!measured.overflowX, `${tag}: no positive horizontal overflow (signed ${measured.overflow})`);
          check(errors.length === 0, `${tag}: no page errors${errors.length ? ` (${errors.join(' | ')})` : ''}`);
        } catch (error) {
          // Missing popup/route coverage is a failure, never a SKIP/PASS.
          check(false, `${tag}: ${String(error).split('\n')[0].slice(0, 180)}`);
        } finally {
          await context.close();
        }
      }
    }
  } finally {
    await browser.close();
  }
}

if (measuredCombinations !== expectedCombinations) {
  check(false, `coverage incomplete: ${measuredCombinations}/${expectedCombinations} browser/route/viewport combinations measured`);
}
if (assertionsRun === 0) check(false, 'no browser produced a measurement');

if (failures.length > 0) {
  console.error(`\n[share-touch-target] ${failures.length} failure(s); no PASS`);
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exitCode = 1;
} else {
  console.log(`\n[share-touch-target] PASS (${measuredCombinations}/${expectedCombinations} combinations)`);
}
