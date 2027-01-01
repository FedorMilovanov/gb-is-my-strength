#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import process from 'node:process';
import { chromium, webkit } from 'playwright';

const options = Object.fromEntries(process.argv.slice(2).map((argument) => {
  const [key, ...value] = argument.replace(/^--/, '').split('=');
  return [key, value.join('=') || true];
}));
const dist = path.resolve(String(options.dist || 'dist'));
const reportDir = path.resolve(String(options.report || 'reports/search-modal-contract'));
let currentBrowserCase = 'source validation';

function emitGithubFailureAnnotation(error) {
  if (process.env.GITHUB_ACTIONS !== 'true') return;
  const detail = [currentBrowserCase, error?.name || 'Error', error?.message || String(error),
    ...String(error?.stack || '').split('\n').slice(1, 5)].join(' | ').slice(0, 5000);
  const escaped = detail.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
  process.stdout.write(`::error title=Search modal browser failure::${escaped}\n`);
}

const jsSource = fs.readFileSync(path.resolve('js/search.js'), 'utf8');
const cssSource = fs.readFileSync(path.resolve('css/command-palette.css'), 'utf8');

function validateSource() {
  for (const marker of [
    'role="combobox"',
    'aria-haspopup="listbox"',
    'aria-expanded="false"',
    'aria-activedescendant',
    'class="cp-close"',
    'id="cp-option-\'+t+\'"',
    'Close.addEventListener("click",re)',
    'k.addEventListener("keydown",function(e){if("Tab"!==e.key',
  ]) assert.ok(jsSource.includes(marker), `missing JS marker: ${marker}`);

  assert.ok(!jsSource.includes(`return'<button class="cp-item"`), 'button/option hybrid survived');
  assert.ok(!jsSource.includes(`[role="option"]');if(!i.length)break`), 'input-only Tab trap survived');

  for (const marker of [
    'z-index:2147483000',
    '.cp-clear,.cp-close{',
    'min-height:44px',
    '.cp-scope-chip:focus-visible',
    '.cp-preview-btn:focus-visible',
    '.gb-nav-search-icon:focus-visible',
  ]) assert.ok(cssSource.includes(marker), `missing CSS marker: ${marker}`);

  assert.ok(!cssSource.includes('z-index:var(--z-modal,10000)'), 'weak modal layer survived');
  assert.ok(!cssSource.includes('min-height:32px'), '32px scope target survived');
  assert.match(cssSource, /\.gb-nav-search-icon\{[^}]*width:44px;[^}]*height:44px;/, '44px search trigger missing');
  for (const marker of ['id=\"cp-more-wrap\"', 'class=\"cp-more\"', 'Показано ']) assert.ok(jsSource.includes(marker), 'missing continuation JS marker: ' + marker);
  assert.ok(!jsSource.includes('i.results.slice(0,10)'), 'Pagefind pre-hydration cap survived');
  assert.ok(jsSource.includes('function __gbInvalidateVisibleResults(){__gbClearMore(),j=[],_=0,E.removeAttribute("aria-activedescendant"),S.innerHTML="",T.textContent="",ce()}'), 'query mutation must invalidate stale interactive result state');
  assert.ok(jsSource.includes('function __gbSearchExactScripture(e){__gbInvalidateVisibleResults();'), 'exact Scripture must invalidate stale interactive state before async index load');
  for (const marker of ['.cp-more-wrap:empty', '.cp-more:focus-visible']) assert.ok(cssSource.includes(marker), 'missing continuation CSS marker: ' + marker);
}

function mime(file) {
  return ({
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.woff2': 'font/woff2',
  })[path.extname(file).toLowerCase()] || 'application/octet-stream';
}

function staticServer(root) {
  return http.createServer((request, response) => {
    const pathname = decodeURIComponent(new URL(request.url || '/', 'http://127.0.0.1').pathname);
    let file = path.join(root, pathname.replace(/^\/+/, ''));
    if (pathname.endsWith('/')) file = path.join(file, 'index.html');
    if (!path.extname(file) && !fs.existsSync(file)) file = path.join(file, 'index.html');
    if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      response.end('Not found');
      return;
    }
    response.writeHead(200, { 'content-type': mime(file), 'cache-control': 'no-store' });
    fs.createReadStream(file).pipe(response);
  });
}

const focusableSelector = [
  '.cp-backdrop.is-open input:not([disabled])',
  '.cp-backdrop.is-open button:not([disabled]):not([role="option"])',
  '.cp-backdrop.is-open a[href]',
  '.cp-backdrop.is-open [tabindex]:not([tabindex="-1"]):not([role="option"])',
].join(',');
// Search is the subject of this contract; third-party analytics availability is not.
// Fulfill its script locally so browser console assertions remain deterministic.
function isolateAnalytics(page) {
  return page.route('https://mc.yandex.ru/**', (route) => route.fulfill({
    status: 200, contentType: 'application/javascript', body: '',
  }));
}
const WEBKIT_LOCAL_CERT_DIAGNOSTIC = 'Failed to load resource: SSL peer certificate or SSH remote key was not OK';
function isExpectedWebKitLocalCertificateDiagnostic(browserName, text) {
  return browserName === 'webkit' && text === WEBKIT_LOCAL_CERT_DIAGNOSTIC;
}

async function runCase(browserType, browserName, viewport, port, ordinal) {
  const browser = await browserType.launch({ headless: true });
  const page = await browser.newPage({ viewport });
  await isolateAnalytics(page);
  const consoleErrors = [];
  const engineWarnings = [];
  const pageErrors = [];
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    const text = message.text();
    const expectedWebKitViewportWarning =
      text === 'Viewport argument key "interactive-widget" not recognized and ignored.';
    if (browserName === 'webkit' && expectedWebKitViewportWarning) {
      engineWarnings.push(text);
      return;
    }
    if (isExpectedWebKitLocalCertificateDiagnostic(browserName, text)) {
      engineWarnings.push(text);
      return;
    }
    consoleErrors.push(text);
  });
  page.on('pageerror', (error) => pageErrors.push(String(error)));

  try {
    assert.deepEqual(page.viewportSize(), viewport, `${browserName} viewport must match the contract case`);
    await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'domcontentloaded', timeout: 60_000 });
    await page.evaluate(() => {
      document.getElementById('search-modal-contract-trigger')?.remove();
      const trigger = document.createElement('button');
      trigger.id = 'search-modal-contract-trigger';
      trigger.className = 'gb-nav-search-icon';
      trigger.type = 'button';
      trigger.setAttribute('aria-label', 'Открыть поиск');
      trigger.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="8"></circle><path d="m21 21-5-5"></path></svg>';
      trigger.addEventListener('click', () => window.dispatchEvent(new CustomEvent('gb:openSearch')));
      document.body.appendChild(trigger);
      trigger.focus();
      trigger.click();
    });
    await page.waitForFunction(
      () => window.GBSearch?.__ready === true && document.querySelector('.cp-backdrop')?.classList.contains('is-open'),
      null,
      { timeout: 30_000 },
    );

    const modal = page.locator('.cp-backdrop.is-open');
    const input = page.locator('.cp-input');
    await modal.waitFor({ state: 'visible', timeout: 15_000 });
    await input.waitFor({ state: 'visible', timeout: 15_000 });

    const initial = await page.evaluate(() => {
      const field = document.querySelector('.cp-input');
      const dialog = document.querySelector('.cp-backdrop.is-open');
      const clear = dialog?.querySelector('.cp-clear');
      const close = dialog?.querySelector('.cp-close');
      return {
        dialogCount: document.querySelectorAll('.cp-backdrop.is-open[role="dialog"][aria-modal="true"]').length,
        role: field?.getAttribute('role'),
        popup: field?.getAttribute('aria-haspopup'),
        controls: field?.getAttribute('aria-controls'),
        expanded: field?.getAttribute('aria-expanded'),
        closeVisible: !!close && close.getClientRects().length > 0,
        controlsDistinct: clear !== close,
        focusedInput: document.activeElement === field,
      };
    });
    assert.deepEqual(initial, {
      dialogCount: 1,
      role: 'combobox',
      popup: 'listbox',
      controls: 'cp-listbox',
      expanded: 'true',
      closeVisible: true,
      controlsDistinct: true,
      focusedInput: true,
    });

    await input.fill('Нагорная');
    await page.waitForSelector('.cp-item[role="option"]', { timeout: 30_000 });
    await input.press('ArrowDown');

    const aria = await page.evaluate(() => {
      const field = document.querySelector('.cp-input');
      const options = [...document.querySelectorAll('.cp-item[role="option"]')];
      const ids = options.map((option) => option.id);
      const activeId = field?.getAttribute('aria-activedescendant') || '';
      const active = document.getElementById(activeId);
      return {
        activeId,
        optionCount: options.length,
        uniqueCount: new Set(ids).size,
        selectedIds: options.filter((option) => option.getAttribute('aria-selected') === 'true').map((option) => option.id),
        activeRole: active?.getAttribute('role'),
        activeTag: active?.tagName,
        focusedInput: document.activeElement === field,
      };
    });
    assert.match(aria.activeId, /^cp-option-\d+$/);
    assert.ok(aria.optionCount > 0);
    assert.equal(aria.uniqueCount, aria.optionCount);
    assert.deepEqual(aria.selectedIds, [aria.activeId]);
    assert.equal(aria.activeRole, 'option');
    assert.notEqual(aria.activeTag, 'BUTTON');
    assert.equal(aria.focusedInput, true);

    // A07/C4: the listbox must expose listbox -> group -> option, and every group needs a name.
    const grouping = await page.evaluate(() => {
      const list = document.getElementById('cp-listbox');
      const groups = [...(list?.querySelectorAll('[role="group"]') || [])];
      const options = [...(list?.querySelectorAll('[role="option"]') || [])];
      const accessibleName = (element) => {
        const labelledby = element.getAttribute('aria-labelledby');
        if (labelledby) {
          return labelledby
            .split(/\s+/)
            .map((id) => document.getElementById(id)?.textContent?.trim() || '')
            .join(' ')
            .trim();
        }
        return (element.getAttribute('aria-label') || '').trim();
      };
      return {
        groupCount: groups.length,
        unnamedGroups: groups.filter((group) => !accessibleName(group)).length,
        groupNames: groups.map(accessibleName),
        headerTexts: groups.map((group) => (group.querySelector('.cp-group-hd')?.textContent || '').trim()),
        optionsTotal: options.length,
        optionsOutsideGroups: options.filter((option) => !option.closest('[role="group"]')).length,
        nestedListboxes: (list?.querySelectorAll('[role="listbox"]') || []).length,
      };
    });
    assert.ok(grouping.groupCount > 0, 'search results must be grouped');
    assert.equal(grouping.unnamedGroups, 0, 'every result group must expose an accessible name');
    assert.equal(grouping.optionsOutsideGroups, 0, 'every option must sit inside a role="group"');
    assert.equal(grouping.optionsTotal, aria.optionCount, 'grouping must not drop options');
    assert.equal(grouping.nestedListboxes, 0, 'result groups must not nest another listbox');
    for (const [index, name] of grouping.groupNames.entries()) {
      const header = grouping.headerTexts[index] || '';
      assert.ok(header.startsWith(name), `group ${index} name "${name}" must come from its visible header "${header}"`);
    }

    const focusableCount = await page.locator(focusableSelector).evaluateAll((nodes) =>
      nodes.filter((node) => node.getClientRects().length > 0).length,
    );
    assert.ok(focusableCount >= 3, 'modal must contain multiple focusable controls');

    await page.evaluate((selector) => {
      const nodes = [...document.querySelectorAll(selector)].filter((node) => node.getClientRects().length > 0);
      nodes.at(-1)?.focus();
    }, focusableSelector);
    await page.keyboard.press('Tab');
    assert.equal(await input.evaluate((node) => document.activeElement === node), true, 'forward Tab must wrap');

    await input.focus();
    await page.keyboard.press('Shift+Tab');
    assert.equal(await page.evaluate((selector) => {
      const nodes = [...document.querySelectorAll(selector)].filter((node) => node.getClientRects().length > 0);
      return document.activeElement === nodes.at(-1);
    }, focusableSelector), true, 'reverse Tab must wrap');

    const geometry = await page.evaluate(() => {
      const rect = (selector) => {
        const box = document.querySelector(selector)?.getBoundingClientRect();
        return box ? { width: box.width, height: box.height } : null;
      };
      const chips = [...document.querySelectorAll('.cp-scope-chip')].map((node) => {
        const box = node.getBoundingClientRect();
        const style = getComputedStyle(node);
        return {
          width: box.width,
          height: box.height,
          computedHeight: Number.parseFloat(style.height),
          computedMinHeight: Number.parseFloat(style.minHeight),
          boxSizing: style.boxSizing,
        };
      });
      const chip = document.querySelector('.cp-scope-chip');
      chip?.focus();
      const chipStyle = chip ? getComputedStyle(chip) : null;
      const chipCascade = [];
      const visitRules = (rules, href, context = []) => {
        for (const rule of rules) {
          if (rule.type === CSSRule.STYLE_RULE) {
            let matches = false;
            try { matches = Boolean(chip?.matches(rule.selectorText)); } catch {}
            if (matches && (rule.style.height || rule.style.minHeight || rule.style.minBlockSize)) {
              chipCascade.push({
                href,
                context,
                selector: rule.selectorText,
                height: rule.style.height || null,
                minHeight: rule.style.minHeight || null,
                minBlockSize: rule.style.minBlockSize || null,
                heightPriority: rule.style.getPropertyPriority('height') || null,
                minHeightPriority: rule.style.getPropertyPriority('min-height') || null,
                minBlockSizePriority: rule.style.getPropertyPriority('min-block-size') || null,
                cssText: rule.cssText,
              });
            }
            continue;
          }
          if (!('cssRules' in rule)) continue;
          if (rule.type === CSSRule.MEDIA_RULE && !matchMedia(rule.conditionText).matches) continue;
          const label = rule.conditionText || rule.name || rule.cssText.split('{', 1)[0].trim();
          visitRules(rule.cssRules, href, [...context, label]);
        }
      };
      for (const sheet of document.styleSheets) {
        try { visitRules(sheet.cssRules, sheet.href || 'inline'); } catch {}
      }
      return {
        trigger: rect('#search-modal-contract-trigger'),
        chips,
        chipCascade,
        outline: chipStyle?.outlineStyle,
        shadow: chipStyle?.boxShadow,
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    });
    assert.ok(geometry.trigger?.width >= 44 && geometry.trigger?.height >= 44, 'search trigger must be 44x44');
    assert.ok(
      geometry.chips.length >= 4 && geometry.chips.every((chip) =>
        chip.computedHeight === 44 &&
        chip.computedMinHeight === 44 &&
        chip.boxSizing === 'border-box' &&
        chip.height >= 43
      ),
      `scope chips must author exact 44px geometry with <=1px engine quantization: ${JSON.stringify({ chips: geometry.chips, chipCascade: geometry.chipCascade })}`,
    );
    assert.ok(geometry.outline !== 'none' || geometry.shadow !== 'none', 'scope chip focus style missing');
    assert.ok(geometry.overflow <= 1, `horizontal overflow: ${geometry.overflow}`);

    const layer = await page.evaluate(() => {
      const blocker = document.createElement('div');
      blocker.id = 'search-modal-contract-high-layer';
      blocker.style.cssText = 'position:fixed;inset:0;z-index:2147482500;background:rgba(255,0,0,.01);pointer-events:auto';
      document.body.appendChild(blocker);
      const dialog = document.querySelector('.cp-backdrop.is-open');
      const box = document.querySelector('.cp-box').getBoundingClientRect();
      const top = document.elementFromPoint(box.left + box.width / 2, box.top + 20);
      return {
        modalZ: Number.parseInt(getComputedStyle(dialog).zIndex, 10),
        blockerZ: Number.parseInt(getComputedStyle(blocker).zIndex, 10),
        modalTopmost: !!top?.closest('.cp-backdrop.is-open'),
      };
    });
    assert.ok(layer.modalZ > layer.blockerZ);
    assert.equal(layer.modalTopmost, true);
    await page.evaluate(() => document.getElementById('search-modal-contract-high-layer')?.remove());

    fs.mkdirSync(reportDir, { recursive: true });
    await page.screenshot({ path: path.join(reportDir, `${ordinal}-${browserName}-${viewport.width}x${viewport.height}.png`) });

    const close = page.locator('.cp-close');
    await close.focus();
    const closeFocus = await close.evaluate((node) => {
      const style = getComputedStyle(node);
      return { outline: style.outlineStyle, shadow: style.boxShadow };
    });
    assert.ok(closeFocus.outline !== 'none' || closeFocus.shadow !== 'none', 'close focus style missing');
    await close.click();
    await page.waitForFunction(() => !document.querySelector('.cp-backdrop')?.classList.contains('is-open'));
    assert.equal(await input.getAttribute('aria-expanded'), 'false');
    assert.equal(await input.getAttribute('aria-activedescendant'), null);
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'search-modal-contract-trigger');

    await page.evaluate(() => window.GBSearch.open());
    await modal.waitFor({ state: 'visible' });
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('.cp-backdrop')?.classList.contains('is-open'));
    assert.equal(await input.getAttribute('aria-expanded'), 'false');

    await page.evaluate(() => window.GBSearch.open());
    await modal.waitFor({ state: 'visible' });
    await page.locator('.cp-dim').click({ position: { x: 2, y: 2 } });
    await page.waitForFunction(() => !document.querySelector('.cp-backdrop')?.classList.contains('is-open'));

    assert.deepEqual(pageErrors, [], `${browserName} page errors`);
    assert.deepEqual(consoleErrors, [], `${browserName} console errors`);

    return { browser: browserName, viewport, aria, focusableCount, geometry, layer, engineWarnings };
  } catch (error) {
    fs.mkdirSync(reportDir, { recursive: true });
    fs.writeFileSync(
      path.join(reportDir, `failure-${ordinal}-${browserName}-${viewport.width}x${viewport.height}.json`),
      `${JSON.stringify({
        browser: browserName,
        viewport,
        message: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : null,
        consoleErrors,
        engineWarnings,
        pageErrors,
      }, null, 2)}\n`,
    );
    throw error;
  } finally {
    await browser.close();
  }
}

validateSource();
assert.ok(fs.existsSync(path.join(dist, 'index.html')), `missing dist/index.html: ${dist}`);
fs.mkdirSync(reportDir, { recursive: true });
const server = staticServer(dist);
await new Promise((resolve, reject) => {
  server.once('error', reject);
  server.listen(0, '127.0.0.1', resolve);
});
const address = server.address();
const port = typeof address === 'object' && address ? address.port : 0;
assert.ok(port > 0, 'failed to bind static server');


async function runContinuationContract(browserType, browserName, port, viewport) {
  const browser = await browserType.launch({ headless: true });
  const summary = { browser: browserName, viewport, pagefind: null, fallback: null, scripture: null, staleClear: null, staleShortQuery: null, staleKeyboard: null };
  let phase = 'setup';
  let activePage = null;
  let consoleErrors = [];
  let pageErrors = [];

  async function writeContinuationFailure(error) {
    fs.mkdirSync(reportDir, { recursive: true });
    const safePhase = String(phase || 'unknown').replace(/[^a-z0-9_-]+/gi, '-');
    let state = {};
    if (activePage) {
      state = await activePage.evaluate(() => ({
        url: location.href,
        input: document.querySelector('.cp-input')?.value || '',
        status: document.getElementById('cp-status')?.textContent || '',
        optionCount: document.querySelectorAll('.cp-item[role="option"]').length,
        moreCount: document.querySelectorAll('#cp-more-wrap > .cp-more').length,
        moreHtml: document.getElementById('cp-more-wrap')?.innerHTML || '',
        listHtml: (document.getElementById('cp-listbox')?.innerHTML || '').slice(0, 4000),
        scope: document.querySelector('.cp-scope-chip.active')?.dataset.scope || '',
        pagefindReady: window.__pagefindReady__ === true,
        pagefindFailed: window.__pagefindFailed__ === true,
        hasPagefind: !!window.__pagefind__,
        pagefindFixture: window.__pagefind__?.__fixture || null,
        searchReady: window.GBSearch?.__ready === true,
      })).catch((stateError) => ({ stateError: String(stateError) }));
      await activePage.screenshot({
        path: path.join(reportDir, 'continuation-failure-' + browserName + '-' + safePhase + '.png'),
        fullPage: true,
      }).catch(() => {});
    }
    fs.writeFileSync(
      path.join(reportDir, 'continuation-failure-' + browserName + '-' + safePhase + '.json'),
      JSON.stringify({
        browser: browserName,
        phase,
        message: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : null,
        consoleErrors,
        pageErrors,
        state,
      }, null, 2) + '\n',
    );
  }

  async function openFixture(configure, viewport = { width: 960, height: 760 }) {
    const context = await browser.newContext({ viewport, serviceWorkers: 'block' });
    const page = await context.newPage();
    await isolateAnalytics(page);
    assert.deepEqual(page.viewportSize(), viewport, 'continuation fixture must use requested viewport');
    activePage = page;
    consoleErrors = [];
    pageErrors = [];
    page.on('console', (message) => {
      if (message.type() !== 'error') return;
      const text = message.text();
      if (isExpectedWebKitLocalCertificateDiagnostic(browserName, text)) return;
      consoleErrors.push(text);
    });
    page.on('pageerror', (error) => pageErrors.push(String(error)));
    if (configure) await configure(page);
    await page.goto('http://127.0.0.1:' + port + '/', { waitUntil: 'domcontentloaded', timeout: 60_000 });
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('gb:openSearch')));
    await page.waitForFunction(
      () => window.GBSearch?.__ready === true && document.querySelector('.cp-backdrop')?.classList.contains('is-open'),
      null,
      { timeout: 30_000 },
    );
    return { context, page, input: page.locator('.cp-input') };
  }

  async function assertPaged(page, total, label) {
    await page.waitForFunction(({ total, label }) => {
      const status = document.getElementById('cp-status')?.textContent || '';
      return document.querySelectorAll('.cp-item[role="option"]').length === 12 &&
        status === 'Показано 12 из ' + total + ' ' + label &&
        !!document.querySelector('#cp-more-wrap > .cp-more');
    }, { total, label }, { timeout: 30_000 });
    assert.equal(await page.locator('#cp-listbox .cp-more').count(), 0, 'continuation button must stay outside listbox');

    // The continuation action used to consume an entire row above the keyboard.
    // Check an actual paged result set, then continue at the original size.
    if (phase === 'pagefind' && viewport.width === 390) {
      for (const [width, height] of [[320, 320], [390, 280], [844, 390]]) {
        await page.setViewportSize({ width, height });
        await page.evaluate(() => document.fonts.ready);
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        const compact = await page.evaluate(() => {
          const chips = document.querySelector('.cp-scope-chips');
          const list = document.querySelector('.cp-list').getBoundingClientRect();
          const controls = [...chips.querySelectorAll('button'), document.querySelector('.cp-more')];
          return {
            overflow: chips.scrollWidth - chips.clientWidth,
            listHeight: list.height,
            inView: list.bottom <= innerHeight + 1,
            usable: controls.every(control => {
              const r = control.getBoundingClientRect();
              return r.width >= 44 && r.height >= 44 && r.bottom <= list.top + 1 &&
                control.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
            }),
          };
        });
        const size = browserName + ' ' + width + 'x' + height;
        assert.ok(compact.overflow <= 1, size + ' scope strip overflows');
        assert.ok(compact.listHeight >= height * 0.45 && compact.inView, size + ' result area too small');
        assert.ok(compact.usable, size + ' filters and continuation must remain tappable');
      }
      await page.setViewportSize(viewport);
    }

    let shown = 12;
    const windows = [shown];
    while (shown < total) {
      await page.locator('#cp-more-wrap > .cp-more').click();
      shown = Math.min(shown + 12, total);
      windows.push(shown);
      await page.waitForFunction(({ shown, total, label }) => {
        const status = document.getElementById('cp-status')?.textContent || '';
        const expectedStatus = shown < total
          ? 'Показано ' + shown + ' из ' + total + ' ' + label
          : String(total) + ' ' + label;
        return document.querySelectorAll('.cp-item[role="option"]').length === shown &&
          status === expectedStatus &&
          Boolean(document.querySelector('#cp-more-wrap > .cp-more')) === (shown < total);
      }, { shown, total, label }, { timeout: 30_000 });
      assert.equal(await page.locator('#cp-listbox .cp-more').count(), 0, 'continuation button must remain outside listbox');
      const ids = await page.locator('.cp-item[role="option"]').evaluateAll((nodes) => nodes.map((node) => node.id));
      assert.equal(new Set(ids).size, shown, 'continued options must keep unique ids');
    }
    return { initial: 12, total, windows };
  }

  try {
    phase = 'pagefind';
    {
      const pagefindModule = [
        'export const __fixture = "pagefind-continuation";',
        'export async function search() {',
        "  const urls = Array.from({ length: 28 }, (_, index) => index < 2 ? '/fixture/pagefind-duplicate/' : '/fixture/pagefind-' + index + '/');",
        '  return {',
        '    results: urls.map((url, index) => ({',
        '      data: async () => ({',
        '        url,',
        "        meta: { title: 'Fixture Pagefind ' + index, author: '', readTime: '1', category: 'Fixture', scripture: '' },",
        "        excerpt: index === 0 ? 'Глава4 Fixture <mark>Pagefind</mark> 0. Коротко. Первое <mark>совпадение</mark>.'",
        "          : index === 2 ? 'Другой текст. Коротко. Обычная цитата.'",
        "          : index === 4 ? 'Fixture Pagefind 4. Коротко. Начало без конца'",
        "          : 'Fixture Pagefind excerpt ' + index,",
        '      }),',
        '    })),',
        '  };',
        '}',
      ].join('\n');
      const { context, page, input } = await openFixture(async (fixturePage) => {
        await fixturePage.route('**/pagefind/pagefind.js', async (route) => {
          await route.fulfill({
            status: 200,
            contentType: 'text/javascript',
            body: route.request().method() === 'HEAD' ? '' : pagefindModule,
          });
        });
      }, viewport);
      await page.waitForFunction(() => window.__pagefind__?.__fixture === 'pagefind-continuation', null, { timeout: 30_000 });
      await input.fill('fixture-pagefind');
      summary.pagefind = await assertPaged(page, 27, 'рез.');
      const excerpts = page.locator('.cp-item-sub');
      assert.equal(await excerpts.nth(0).textContent(), 'Первое совпадение.');
      assert.equal(await excerpts.nth(0).locator('mark').textContent(), 'совпадение');
      assert.equal(await excerpts.nth(1).textContent(), 'Другой текст. Коротко. Обычная цитата.');
      assert.equal(await excerpts.nth(2).textContent(), 'Fixture Pagefind excerpt 3');
      assert.equal(await excerpts.nth(3).textContent(), 'Начало без конца…');
      await context.close();
    }

    phase = 'stale-query';
    {
      const delayedPagefindModule = [
        'export const __fixture = "pagefind-stale-query";',
        'export async function search(query) {',
        '  window.__searchP3RaceStarted = (window.__searchP3RaceStarted || 0) + 1;',
        '  return {',
        '    results: Array.from({ length: 25 }, (_, index) => ({',
        '      data: async () => {',
        "        if (query !== 'seedrace') await new Promise((resolve) => setTimeout(resolve, 220));",
        '        return {',
        "          url: '/fixture/clear-race-' + index + '/',",
        "          meta: { title: 'Clear Race ' + index, author: '', readTime: '1', category: 'Fixture', scripture: '' },",
        "          excerpt: 'Clear Race excerpt ' + index,",
        '        };',
        '      },',
        '    })),',
        '  };',
        '}',
      ].join('\n');
      const { context, page, input } = await openFixture(async (fixturePage) => {
        await fixturePage.route('**/pagefind/pagefind.js', async (route) => {
          await route.fulfill({
            status: 200,
            contentType: 'text/javascript',
            body: route.request().method() === 'HEAD' ? '' : delayedPagefindModule,
          });
        });
      }, viewport);

      await page.waitForFunction(() => window.__pagefind__?.__fixture === 'pagefind-stale-query', null, { timeout: 30_000 });
      await input.fill('seedrace');
      await page.waitForFunction(() => document.querySelectorAll('.cp-item[role=\"option\"]').length === 12 && !!document.querySelector('#cp-read-btn'), null, { timeout: 30_000 });
      const beforeStaleMutationUrl = page.url();
      await input.fill('clearrace');
      assert.equal(await page.locator('.cp-item[role=\"option\"]').count(), 0, 'query mutation must remove stale options immediately');
      assert.equal(await input.getAttribute('aria-activedescendant'), null, 'query mutation must clear stale active descendant immediately');
      assert.equal(await page.locator('#cp-read-btn').count(), 0, 'query mutation must clear stale preview action immediately');
      assert.equal(await page.locator('#cp-more-wrap > .cp-more').count(), 0, 'query mutation must clear stale continuation immediately');
      await page.waitForFunction(() => (window.__searchP3RaceStarted || 0) >= 2, null, { timeout: 30_000 });
      await input.press('Enter');
      assert.equal(page.url(), beforeStaleMutationUrl, 'Enter during pending hydration must not navigate to a stale result');
      assert.equal(await page.locator('.cp-backdrop.is-open').count(), 1, 'Enter during pending hydration must keep Search open');
      summary.staleKeyboard = true;
      await page.locator('.cp-clear').click();
      await page.waitForTimeout(650);
      assert.equal(await input.inputValue(), '');
      assert.equal(await page.locator('#cp-more-wrap > .cp-more').count(), 0, 'clear must not resurrect stale continuation');
      assert.equal((await page.locator('.cp-item-title').allTextContents()).some((text) => text.includes('Clear Race')), false, 'clear must not resurrect stale Pagefind results');
      summary.staleClear = true;

      await input.fill('clearrace');
      await page.waitForFunction(() => (window.__searchP3RaceStarted || 0) >= 3, null, { timeout: 30_000 });
      await input.fill('x');
      assert.equal(await page.locator('#cp-more-wrap > .cp-more').count(), 0, 'new input must clear stale continuation immediately');
      await page.waitForTimeout(650);
      assert.equal(await input.inputValue(), 'x');
      assert.equal(await page.locator('#cp-more-wrap > .cp-more').count(), 0, 'short query must not resurrect stale continuation');
      assert.equal((await page.locator('.cp-item-title').allTextContents()).some((text) => text.includes('Clear Race')), false, 'short query must not resurrect stale Pagefind results');
      summary.staleShortQuery = true;
      await context.close();
    }

    phase = 'fallback';
    {
      const manifest = {
        items: Array.from({ length: 25 }, (_, index) => ({
          id: 'fallback-' + index,
          type: 'article',
          url: '/fixture/fallback-' + index + '/',
          title: 'fixturefallback ' + index,
          description: 'fixturefallback material ' + index,
          section: 'Fixture',
          author: 'Fixture Author',
          priority: 100 - index,
          tags: ['fixturefallback'],
        })),
      };
      const { context, page, input } = await openFixture(async (fixturePage) => {
        await fixturePage.route('**/pagefind/pagefind.js', async (route) => {
          await route.fulfill({ status: 404, contentType: 'text/plain', body: 'missing in fallback fixture' });
        });
        await fixturePage.route('**/data/search-manifest.json', async (route) => {
          await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(manifest) });
        });
      }, viewport);
      await input.fill('fixturefallback');
      summary.fallback = await assertPaged(page, 25, 'рез.');
      await context.close();
    }

    phase = 'scripture';
    {
      const scriptureIndex = {
        schemaVersion: 1,
        references: [{
          id: 'jer-17-9-fixture',
          label: 'Иер 17:9',
          occurrences: Array.from({ length: 25 }, (_, index) => ({
            url: '/fixture/scripture-' + index + '/',
            anchor: index % 2 === 0 ? null : 'fixture-' + index,
            title: 'Fixture Scripture ' + index,
            context: 'Fixture context ' + index,
            topics: ['fixture'],
          })),
        }],
      };
      const staleManifest = {
        items: Array.from({ length: 16 }, (_, index) => ({
          id: 'stale-' + index,
          type: 'article',
          url: '/fixture/stale-' + index + '/',
          title: 'stalerace ' + index,
          description: 'stalerace material ' + index,
          section: 'Fixture',
          author: 'Fixture Author',
          priority: 100 - index,
          tags: ['stalerace'],
        })),
      };
      const { context, page, input } = await openFixture(async (fixturePage) => {
        await fixturePage.route('**/pagefind/pagefind.js', async (route) => {
          await route.fulfill({ status: 404, contentType: 'text/plain', body: 'missing in stale continuation fixture' });
        });
        await fixturePage.route('**/data/search-manifest.json', async (route) => {
          await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(staleManifest) });
        });
        await fixturePage.route('**/data/scripture-search-index.json', async (route) => {
          await new Promise((resolve) => setTimeout(resolve, 350));
          await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(scriptureIndex) });
        });
      }, viewport);
      await input.fill('stalerace');
      await page.waitForFunction(() => document.querySelectorAll('.cp-item[role="option"]').length === 12 && !!document.querySelector('#cp-more-wrap > .cp-more'), null, { timeout: 30_000 });
      await page.locator('[data-scope="scripture"]').click();
      assert.equal(await page.locator('#cp-more-wrap > .cp-more').count(), 0, 'exact Scripture must clear stale continuation before index response');
      await input.fill('Иер 17:9');
      summary.scripture = await assertPaged(page, 25, 'рез.');
      assert.deepEqual(await page.locator('.cp-group-hd > span:first-child').allTextContents(),
        ['Вхождения с переходом к разделу', 'Упоминания в материалах'],
        'continued Scripture results must retain both destination groups in order');
      assert.equal(await page.locator('.cp-group').first().locator('.cp-item[aria-label*="Переход к разделу"]').count(), 12);
      assert.equal(await page.locator('.cp-group').last().locator('.cp-item[aria-label*="Упоминание в материале"]').count(), 13);
      await context.close();
    }

    return { continuation: summary };
  } catch (error) {
    await writeContinuationFailure(error);
    throw error;
  } finally {
    await browser.close();
  }
}

const supportedBrowserNames = new Set(['chromium', 'webkit']);
const requestedBrowserNames = String(process.env.SEARCH_MODAL_BROWSERS || 'chromium,webkit')
  .split(',').map((value) => value.trim()).filter(Boolean);
assert.ok(requestedBrowserNames.length > 0, 'SEARCH_MODAL_BROWSERS must select at least one browser');
assert.deepEqual(
  requestedBrowserNames.filter((name) => !supportedBrowserNames.has(name)),
  [],
  'SEARCH_MODAL_BROWSERS contains an unsupported browser',
);
const matrix = [
  [chromium, 'chromium', { width: 1440, height: 900 }],
  [chromium, 'chromium', { width: 390, height: 844 }],
  [webkit, 'webkit', { width: 1440, height: 900 }],
  [webkit, 'webkit', { width: 390, height: 844 }],
].filter(([, browserName]) => requestedBrowserNames.includes(browserName));
const testedBrowsers = [...new Set(matrix.map(([, browserName]) => browserName))];
const testedViewports = [...new Map(matrix.map(([, , viewport]) => [`${viewport.width}x${viewport.height}`, viewport])).values()];
const results = [];
try {
  for (let index = 0; index < matrix.length; index += 1) {
    const [browserType, browserName, viewport] = matrix[index];
    currentBrowserCase = `${browserName} ${viewport.width}x${viewport.height}: modal/focus contract`;
    results.push(await runCase(browserType, browserName, viewport, port, index + 1));
  }
  for (const [browserType, browserName, viewport] of matrix) {
    currentBrowserCase = `${browserName} ${viewport.width}x${viewport.height}: continuation/runtime contract`;
    results.push(await runContinuationContract(browserType, browserName, port, viewport));
  }
} catch (error) {
  emitGithubFailureAnnotation(error);
  throw error;
} finally {
  await new Promise((resolve) => server.close(resolve));
}

const report = {
  schemaVersion: 1,
  source: { js: 'js/search.js', css: 'css/command-palette.css' },
  browsers: testedBrowsers,
  viewports: testedViewports,
  assertions: {
    comboboxListbox: true,
    stableActiveDescendant: true,
    distinctCloseControl: true,
    dialogWideFocusTrap: true,
    topLayerAboveKnownFloatingLayers: true,
    touchTargets44px: true,
    focusVisible: true,
    chromiumWebkitDesktopMobile: testedBrowsers.includes('chromium') && testedBrowsers.includes('webkit') && testedViewports.length === 2,
    truthfulContinuation: true,
    continuationMultiStep: true,
    continuationDesktopMobile: true,
    staleAsyncInvalidation: true,
    staleInteractiveInvalidation: true,
    boundedPagefindHydration: true,
  },
  results,
};
fs.writeFileSync(path.join(reportDir, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
fs.writeFileSync(path.join(reportDir, 'report.md'), [
  '# Search modal contract',
  '',
  `- Cases: ${results.length}`,
  `- Engines: ${testedBrowsers.join(', ')}`,
  `- Viewports: ${testedViewports.map(({ width, height }) => `${width}x${height}`).join(', ')}`,
  '- Result: PASS',
  '- Coverage: combobox/listbox ARIA, active descendant, close control, full modal Tab trap, top-layer ordering, 44px targets, focus-visible, focus restoration, Escape/backdrop closure, truthful multi-step continuation, desktop/mobile continuation, stale async/interactive invalidation and bounded Pagefind hydration.',
  '',
].join('\n'));
console.log(`SEARCH MODAL CONTRACT: PASS (${results.length}/${results.length})`);
