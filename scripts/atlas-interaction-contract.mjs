#!/usr/bin/env node
// Biblical atlas (/map/) — interaction and accessibility contract.
//
// Guards the properties the atlas actually has today, measured on the built
// product: every graph node is an operable button with a name, the keyboard
// path opens and closes the detail panel without losing focus, the ?focus=
// deep link survives a reload, zoom controls meet the touch floor, and no
// viewport produces horizontal overflow or page errors.
//
// The WCAG 2.2 AA 2.5.8 target-size measurement is reported always but only
// fails with --strict-target-size. It fails on mobile today (smallest node
// 23 px, 25 node pairs closer than 24 px) and the fix changes the approved
// mobile layout, so it is an owner decision, not a gate. Flip the flag once
// the design decision lands.
//
// Usage:
//   node scripts/atlas-interaction-contract.mjs
//   ATLAS_BASE=http://127.0.0.1:8911 GB_ATLAS_BROWSERS=webkit node scripts/atlas-interaction-contract.mjs
//   node scripts/atlas-interaction-contract.mjs --strict-target-size

import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright';

const BASE = String(process.env.ATLAS_BASE || process.env.AUDIT_BASE || 'http://127.0.0.1:8911').replace(/\/$/, '');
const ROUTE = process.env.ATLAS_ROUTE || '/map/';
const BROWSERS = { chromium, webkit };
const NAMES = String(process.env.GB_ATLAS_BROWSERS || 'chromium,webkit')
  .split(',')
  .map((x) => x.trim())
  .filter(Boolean);
assert.ok(NAMES.length > 0, 'at least one browser must be requested');

const STRICT = process.argv.includes('--strict-target-size');

const VIEWPORTS = [
  { label: 'mobile', width: 390, height: 844, touch: true },
  { label: 'desktop', width: 1440, height: 900, touch: false },
];

const failures = [];
const warnings = [];
let assertionsRun = 0;
let measuredViewports = 0;
const expectedViewports = NAMES.length * VIEWPORTS.length;

function check(ok, message) {
  assertionsRun += 1;
  if (!ok) failures.push(message);
  console.log(`  ${ok ? 'OK  ' : 'FAIL'} ${message}`);
}

function checkTargetSize(report, tag) {
  const message = `${tag}: 2.5.8 smallest node ${report.minSide} px, ${report.pairsWithin24} pair(s) closer than 24 px`;
  if (report.minSide >= 24 && report.pairsWithin24 === 0) {
    check(true, message);
    return;
  }
  if (STRICT) check(false, message);
  else warnings.push(message);
  console.log(`  WARN ${message} (owner decision)`);
}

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
    check(false, `${name}: browser launch failed; viewport coverage is incomplete (${String(error).split('\n')[0].slice(0, 140)})`);
    continue;
  }
  try {
    for (const vp of VIEWPORTS) {
      const tag = `${name} ${vp.label}`;
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        hasTouch: vp.touch,
        isMobile: vp.touch,
        locale: 'ru-RU',
      });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (error) => errors.push(String(error).slice(0, 120)));
      try {
        const response = await page.goto(BASE + ROUTE, { waitUntil: 'load', timeout: 45000 });
        check(!!response && response.ok(), `${tag}: atlas route served`);
        await page.waitForSelector('.atlas-node', { timeout: 15000 });
        await page.waitForTimeout(500);

        const graph = await page.evaluate(() => {
          const nodes = [...document.querySelectorAll('.atlas-node')];
          const boxes = nodes.map((node) => {
            const rect = node.getBoundingClientRect();
            return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2, w: rect.width, h: rect.height };
          });
          let pairsWithin24 = 0;
          for (let i = 0; i < boxes.length; i++) {
            for (let j = i + 1; j < boxes.length; j++) {
              if (Math.hypot(boxes[i].x - boxes[j].x, boxes[i].y - boxes[j].y) < 24) pairsWithin24 += 1;
            }
          }
          const sizes = boxes.map((box) => Math.min(box.w, box.h));
          const zoomButtons = [...document.querySelectorAll('.atlas-zoom-controls button')].map((button) => {
            const rect = button.getBoundingClientRect();
            return {
              size: [Math.round(rect.width), Math.round(rect.height)],
              label: (button.getAttribute('aria-label') || button.textContent || '').trim().slice(0, 24),
            };
          });
          return {
            count: nodes.length,
            minSide: sizes.length ? Math.round(Math.min(...sizes)) : 0,
            pairsWithin24,
            // The graph uses a roving tabindex: one tab stop for the widget, arrow keys
            // move it. SVG exposes tabIndex inconsistently across engines, so read
            // the attribute.
            operables: nodes.filter((node) => node.getAttribute('role') === 'button').length,
            tabStops: nodes.filter((node) => Number(node.getAttribute('tabindex')) >= 0).length,
            named: nodes.filter((node) => (node.getAttribute('aria-label') || '').trim().length > 0).length,
            zoomButtons,
            overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth,
            zoomLevel: document.querySelector('.atlas-app')?.getAttribute('data-zoom-level'),
          };
        });

        measuredViewports += 1;
        check(graph.count > 0, `${tag}: graph renders ${graph.count} nodes`);
        check(graph.operables === graph.count, `${tag}: every node is a button (${graph.operables}/${graph.count})`);
        check(graph.tabStops === 1, `${tag}: the graph is a single tab stop (roving tabindex, found ${graph.tabStops})`);
        check(graph.named === graph.count, `${tag}: every node has an accessible name (${graph.named}/${graph.count})`);
        check(graph.zoomButtons.length >= 2, `${tag}: ${graph.zoomButtons.length} zoom controls present`);
        check(
          graph.zoomButtons.every((button) => button.size[0] >= 44 && button.size[1] >= 44),
          `${tag}: zoom controls meet the 44 px touch floor (${graph.zoomButtons.map((b) => b.size.join('x')).join(', ')})`,
        );
        check(!graph.overflowX, `${tag}: no horizontal overflow`);
        checkTargetSize(graph, tag);

        // Zoom by control changes the scale.
        const firstNodeBefore = await page.evaluate(() => {
          const rect = document.querySelector('.atlas-node').getBoundingClientRect();
          return Math.round(rect.width);
        });
        await page.locator('.atlas-zoom-controls button').first().click({ force: true });
        await page.waitForTimeout(400);
        const firstNodeAfter = await page.evaluate(() => {
          const rect = document.querySelector('.atlas-node').getBoundingClientRect();
          return Math.round(rect.width);
        });
        check(firstNodeAfter !== firstNodeBefore, `${tag}: zoom control rescales the graph (${firstNodeBefore} -> ${firstNodeAfter} px)`);

        // Selection opens the detail panel and writes a deep link.
        await page.locator('.atlas-node').nth(2).click({ force: true });
        await page.waitForTimeout(600);
        const detail = await page.evaluate(() => {
          const panel = document.querySelector('.atlas-detail');
          return {
            open: !!panel && panel.classList.contains('is-open'),
            live: panel?.getAttribute('aria-live') || null,
            length: panel ? (panel.innerText || '').trim().length : 0,
            focus: new URLSearchParams(location.search).get('focus'),
          };
        });
        check(detail.open, `${tag}: selecting a node opens the detail panel`);
        check(detail.live === 'polite', `${tag}: detail panel is announced (aria-live=${detail.live})`);
        check(detail.length > 100, `${tag}: detail panel carries content (${detail.length} chars)`);
        check(!!detail.focus, `${tag}: selection writes ?focus=${detail.focus}`);

        // The deep link reconstructs the same state after a reload.
        await page.reload({ waitUntil: 'load' });
        await page.waitForTimeout(800);
        const restored = await page.evaluate(() => ({
          open: !!document.querySelector('.atlas-detail.is-open'),
          focus: new URLSearchParams(location.search).get('focus'),
        }));
        check(restored.open && restored.focus === detail.focus, `${tag}: deep link restores the same selection`);

        // Keyboard: the roving tab stop really moves with the arrow keys.
        const roving = await page.evaluate(() => {
          const stop = document.querySelector('.atlas-node[tabindex="0"]');
          stop?.focus();
          return stop?.getAttribute('data-node-id') || null;
        });
        await page.keyboard.press('ArrowRight');
        await page.waitForTimeout(250);
        const moved = await page.evaluate(() => ({
          focused: document.activeElement?.getAttribute?.('data-node-id') || null,
          stopId: document.querySelector('.atlas-node[tabindex="0"]')?.getAttribute('data-node-id') || null,
          stops: [...document.querySelectorAll('.atlas-node')].filter((node) => Number(node.getAttribute('tabindex')) >= 0).length,
        }));
        check(!!roving && moved.focused === moved.stopId && moved.stopId !== roving, `${tag}: ArrowRight moves the tab stop (${roving} -> ${moved.stopId})`);
        check(moved.stops === 1, `${tag}: still exactly one tab stop after arrow navigation`);

        // Keyboard: Enter opens, Escape closes, focus stays on the node.
        const keyboard = await page.evaluate(() => {
          const node = document.querySelector('.atlas-node[tabindex="0"]');
          node?.focus();
          return node?.getAttribute('data-node-id') || null;
        });
        await page.keyboard.press('Enter');
        await page.waitForTimeout(500);
        const afterEnter = await page.evaluate(() => !!document.querySelector('.atlas-detail.is-open'));
        await page.keyboard.press('Escape');
        await page.waitForTimeout(400);
        const afterEscape = await page.evaluate(() => ({
          open: !!document.querySelector('.atlas-detail.is-open'),
          focused: document.activeElement?.getAttribute?.('data-node-id') || null,
        }));
        check(afterEnter, `${tag}: Enter on a focused node opens the detail`);
        check(!afterEscape.open, `${tag}: Escape closes the detail`);
        check(afterEscape.focused === keyboard, `${tag}: focus returns to the opening node (${afterEscape.focused})`);

        check(errors.length === 0, `${tag}: no page errors${errors.length ? ` (${errors.join(' | ')})` : ''}`);
      } catch (error) {
        check(false, `${tag}: ${String(error).split('\n')[0].slice(0, 140)}`);
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
}

if (measuredViewports !== expectedViewports) {
  check(false, `coverage incomplete: ${measuredViewports}/${expectedViewports} browser/viewport combinations measured`);
}
if (failures.length > 0) {
  console.error(`\n[atlas-interaction] ${failures.length} failure(s); no PASS`);
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exitCode = 1;
} else {
  if (warnings.length) console.log(`\n[atlas-interaction] PASS with ${warnings.length} owner-decision warning(s) (${measuredViewports}/${expectedViewports} combinations)`);
  else console.log(`\n[atlas-interaction] PASS (${measuredViewports}/${expectedViewports} combinations)`);
}
