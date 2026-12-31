#!/usr/bin/env node
/**
 * W37 / issue #2576 — deterministic focus-epoch witness, auditor harness (round 80).
 *
 * What it proves and what it does not:
 *   + it drives the REAL `js/site-utils.js` of a given tree (original or W35-patched donor)
 *     through its public `window.OverlayRuntime` API in a real Chromium;
 *   + it reproduces the WebKit failure *timing* by forcing the late focus fixup
 *     (`document.activeElement.blur()` -> <body>) that WebKit performs after a closing
 *     layer turns inert. That injected step is a simulation of the engine behaviour,
 *     labelled as such in every result row;
 *   - it is NOT WebKit evidence. WebKit cannot be installed in this sandbox
 *     (cdn.playwright.dev / playwright.download.prss.microsoft.com are unreachable),
 *     so `webkit` stays unverified here by design.
 *
 * Usage:
 *   node w37-focus-epoch-harness.mjs --runtime <site-utils.js> --label original|patched --out result.json
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import { chromium } from 'playwright';

const args = process.argv.slice(2);
const opt = (flag, fallback) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : fallback;
};
const RUNTIME = path.resolve(opt('--runtime', ''));
const LABEL = opt('--label', 'unlabelled');
const OUT = opt('--out', '');
if (!fs.existsSync(RUNTIME)) {
  console.error('--runtime must point at a site-utils.js');
  process.exit(2);
}
const runtimeSource = fs.readFileSync(RUNTIME, 'utf8');
const runtimeSha = crypto.createHash('sha256').update(runtimeSource).digest('hex');

const FIXTURE = `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><title>W37 fixture</title>
<style>body{margin:0;font:16px/1.4 system-ui}button{display:block;margin:8px;padding:8px 16px}</style>
</head><body>
<button id="opener">Открыть</button>
<button id="other">Другой контрол</button>
<div id="panel" aria-hidden="true" inert>
  <button id="inside">Внутри панели</button>
  <button id="innerOpener">Вложенный</button>
</div>
<div id="inner" aria-hidden="true" inert><button id="innerInside">Вложенная панель</button></div>
<script src="/js/site-utils.js"></script>
<script>
  window.__rt = window.OverlayRuntime;
  window.__outer = __rt.register('probe', {
    element: document.getElementById('panel'),
    opener: document.getElementById('opener'),
    focusTarget: document.getElementById('inside'),
    restoreFocus: true, lockScroll: false, closeOnEscape: false, trapFocus: false,
    onRequestClose: function () { return __rt.close('probe', 'escape'); }
  });
  window.__inner = __rt.register('probe-inner', {
    element: document.getElementById('inner'),
    opener: document.getElementById('innerOpener'),
    focusTarget: document.getElementById('innerInside'),
    restoreFocus: true, lockScroll: false, closeOnEscape: false, trapFocus: false
  });
  window.__state = function () {
    return {
      activeId: document.activeElement ? (document.activeElement.id || document.activeElement.tagName.toLowerCase()) : null,
      outerOpen: __rt.isOpen('probe'),
      innerOpen: __rt.isOpen('probe-inner'),
      layers: __rt.size(),
      panelHidden: document.getElementById('panel').getAttribute('aria-hidden'),
      bodyScrollLocked: document.documentElement.getAttribute('data-scroll-locked'),
    };
  };
</script>
</body></html>`;

const server = http.createServer((req, res) => {
  const url = (req.url || '/').split('?')[0];
  if (url === '/' || url === '/index.html') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    return res.end(FIXTURE);
  }
  if (url === '/js/site-utils.js') {
    res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8' });
    return res.end(runtimeSource);
  }
  res.writeHead(404).end('not found');
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const rows = [];
const record = (scenario, expected, actual, extra = {}) => {
  const actualProjected = Object.fromEntries(Object.keys(expected).map((key) => [key, actual[key]]));
  const pass = JSON.stringify(expected) === JSON.stringify(actualProjected);
  rows.push({ scenario, expected, actual: actualProjected, fullState: actual, pass, ...extra });
  console.log(`${pass ? 'PASS' : 'FAIL'} ${scenario}: expected ${JSON.stringify(expected)} got ${JSON.stringify(actualProjected)}`);
};

const browser = await chromium.launch({ headless: true });
try {
  const freshPage = async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    const page = await ctx.newPage();
    await page.goto(origin + '/', { waitUntil: 'load' });
    await page.waitForFunction(() => Boolean(window.__rt && window.__state));
    return { ctx, page };
  };

  // A. no input at all: bounded recovery must still restore the opener.
  {
    const { ctx, page } = await freshPage();
    await page.evaluate(() => __outer.open());
    await sleep(40);
    await page.evaluate(() => __rt.close('probe', 'probe-close'));
    await sleep(20);
    await page.evaluate(() => document.activeElement && document.activeElement.blur()); // simulated WebKit fixup
    await sleep(600);
    record('A no-input recovery restores opener', { activeId: 'opener' }, await page.evaluate(() => __state()), { simulatedLateFixup: true });
    await ctx.close();
  }

  // B0. control WITHOUT the injected fixup: Chromium restores focus synchronously,
  // so the bug cannot appear here. This is the adverse control proving the harness
  // does not manufacture the failure by itself.
  {
    const { ctx, page } = await freshPage();
    await page.evaluate(() => __outer.open());
    await sleep(40);
    await page.evaluate(() => __rt.close('probe', 'probe-close'));
    await sleep(20);
    await page.locator('#other').click();
    await sleep(600);
    const state = await page.evaluate(() => __state());
    record('B0 control: no late fixup, focus stays on the clicked control', { activeId: 'other' }, state, { simulatedLateFixup: false });
    await ctx.close();
  }

  // B. trusted pointer on a new control must supersede the stale recovery.
  {
    const { ctx, page } = await freshPage();
    await page.evaluate(() => __outer.open());
    await sleep(40);
    await page.evaluate(() => __rt.close('probe', 'probe-close'));
    await sleep(20);
    const trusted = await page.evaluate(() => {
      window.__trusted = null;
      document.addEventListener('pointerdown', (e) => { window.__trusted = e.isTrusted; }, { capture: true, once: true });
      return true;
    });
    await page.locator('#other').click(); // real Playwright mouse → isTrusted
    const trustedFlag = await page.evaluate(() => window.__trusted);
    await page.evaluate(() => document.activeElement && document.activeElement.blur()); // simulated WebKit fixup
    await sleep(600);
    const state = await page.evaluate(() => __state());
    const actual = { staleOpenerRestored: state.activeId === 'opener' };
    record('B trusted pointer is not cancelled by stale recovery', { staleOpenerRestored: false }, actual, {
      simulatedLateFixup: true, pointerIsTrusted: trustedFlag, finalActiveId: state.activeId,
    });
    await ctx.close();
  }

  // C. synthetic (untrusted) pointer must not cancel recovery.
  {
    const { ctx, page } = await freshPage();
    await page.evaluate(() => __outer.open());
    await sleep(40);
    await page.evaluate(() => __rt.close('probe', 'probe-close'));
    await sleep(20);
    const synthetic = await page.evaluate(() => {
      let trusted = null;
      document.addEventListener('pointerdown', (e) => { trusted = e.isTrusted; }, { capture: true, once: true });
      document.getElementById('other').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
      return trusted;
    });
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    await sleep(600);
    record('C synthetic pointer does not cancel recovery', { activeId: 'opener' }, await page.evaluate(() => __state()), {
      simulatedLateFixup: true, pointerIsTrusted: synthetic,
    });
    await ctx.close();
  }

  // D. modifier-only keydown must not cancel recovery.
  {
    const { ctx, page } = await freshPage();
    await page.evaluate(() => __outer.open());
    await sleep(40);
    await page.evaluate(() => __rt.close('probe', 'probe-close'));
    await sleep(20);
    await page.keyboard.down('Shift');
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    await sleep(600);
    await page.keyboard.up('Shift');
    record('D modifier-only keydown does not cancel recovery', { activeId: 'opener' }, await page.evaluate(() => __state()), { simulatedLateFixup: true });
    await ctx.close();
  }

  // E. trusted non-modifier keydown cancels the stale recovery.
  {
    const { ctx, page } = await freshPage();
    await page.evaluate(() => __outer.open());
    await sleep(40);
    await page.evaluate(() => __rt.close('probe', 'probe-close'));
    await sleep(20);
    await page.keyboard.press('a');
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    await sleep(600);
    const state = await page.evaluate(() => __state());
    record('E trusted keydown cancels stale recovery', { staleOpenerRestored: false }, { staleOpenerRestored: state.activeId === 'opener' }, {
      simulatedLateFixup: true, finalActiveId: state.activeId,
    });
    await ctx.close();
  }

  // F. Escape request still closes and restores the opener (safeguard preserved).
  {
    const { ctx, page } = await freshPage();
    await page.evaluate(() => __outer.open());
    await sleep(60);
    await page.evaluate(() => __rt.requestClose('probe', 'escape'));
    await sleep(400);
    record('F Escape-style requestClose keeps close + opener restore', { activeId: 'opener', outerOpen: false }, await page.evaluate(() => __state()));
    await ctx.close();
  }

  // G. nested overlay: closing the inner layer returns focus to the inner opener, outer stays open.
  {
    const { ctx, page } = await freshPage();
    await page.evaluate(() => { __outer.open(); __inner.open(); });
    await sleep(60);
    await page.evaluate(() => __rt.close('probe-inner', 'nested-close'));
    await sleep(400);
    record('G nested close restores inner opener and keeps outer layer', { activeId: 'innerOpener', outerOpen: true, innerOpen: false }, await page.evaluate(() => __state()));
    await ctx.close();
  }
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}

const summary = {
  label: LABEL,
  runtime: path.basename(path.dirname(path.dirname(RUNTIME))) + '/' + path.basename(RUNTIME),
  runtimeSha256: runtimeSha,
  engine: 'chromium',
  browserVersion: (await Promise.resolve('see rows')).toString(),
  note: 'Chromium only. WebKit is unreachable in this sandbox; simulatedLateFixup reproduces the WebKit post-inert focus fixup, it is not WebKit evidence.',
  passed: rows.filter((r) => r.pass).length,
  failed: rows.filter((r) => !r.pass).length,
  rows,
};
if (OUT) fs.writeFileSync(OUT, JSON.stringify(summary, null, 2) + '\n');
console.log(`\n${LABEL}: ${summary.passed}/${rows.length} PASS (${runtimeSha.slice(0, 16)}…)`);
process.exit(summary.failed === 0 ? 0 : 1);
