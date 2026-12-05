#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');

const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const OUT = process.env.A06_EVIDENCE_DIR || path.join(ROOT, 'reports', 'a06-2349');
const EXECUTABLE = process.env.GB_PRINT_CHROMIUM_EXECUTABLE || chromium.executablePath();
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
};

function sha256(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

async function serveDist() {
  assert(fs.existsSync(path.join(DIST, 'articles/anatomiya-padeniya-pyat-stadiy/index.html')), 'built route missing');
  const server = http.createServer((req, res) => {
    try {
      let file = path.resolve(DIST, '.' + decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname));
      if (!file.startsWith(DIST + path.sep) && file !== DIST) throw new Error('outside dist');
      if (fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
      if (!fs.statSync(file).isFile()) throw new Error('not a file');
      res.writeHead(200, {
        'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
        'Cache-Control': 'no-store',
      });
      fs.createReadStream(file).pipe(res);
    } catch {
      res.writeHead(404);
      res.end('not found');
    }
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  return server;
}

async function fontState(page) {
  return page.evaluate(() => {
    const spec = '500 14px "Source Sans 3"';
    const sample = 'Писание выше личности и системы';
    return {
      check500: document.fonts.check(spec, sample),
      status: document.fonts.status,
      faces: Array.from(document.fonts).map((face) => ({
        family: face.family,
        weight: face.weight,
        style: face.style,
        status: face.status,
      })),
      resources: performance.getEntriesByType('resource')
        .map((entry) => entry.name)
        .filter((url) => /\/fonts\/.*\.woff2(?:\?|$)/.test(url)),
    };
  });
}

async function runMode(browser, base, mode) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
    colorScheme: 'light',
    serviceWorkers: 'block',
  });
  const page = await context.newPage();
  const fontRequests = [];
  const pageErrors = [];
  const consoleErrors = [];
  const markers = ['SOLI DEO GLORIA', 'Telegram', 'Email', 'Нашли неточность'];
  const normalize = (text) => text.normalize('NFKC').toLowerCase().replace(/[\s\u00ad\u200b-\u200d]/g, '');

  await page.route('**/*', (route) => route.request().url().startsWith(base + '/') ? route.continue() : route.abort());
  page.on('request', (request) => {
    if (/\/fonts\/.*\.woff2(?:\?|$)/.test(request.url())) fontRequests.push(request.url());
  });
  page.on('pageerror', (error) => pageErrors.push(String(error.message || error)));
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  if (mode === 'menu') {
    await page.addInitScript(() => {
      window.__a06ColdPrintCalls = 0;
      window.print = () => { window.__a06ColdPrintCalls += 1; };
    });
  }

  const response = await page.goto(base + '/articles/anatomiya-padeniya-pyat-stadiy/?reader-pilot=0', { waitUntil: 'load' });
  assert.equal(response?.status(), 200, mode + ' HTTP');
  await page.waitForFunction(() => window.GBPrintEngine?.version === 2.1 && typeof window.GBPrintPagination?.prepare === 'function');
  const breadcrumb = page.locator('.breadcrumb__current');
  const screenWeight = await breadcrumb.evaluate((element) => getComputedStyle(element).fontWeight);
  assert.equal(screenWeight, '500', mode + ' screen weight');
  const visibleSource = normalize(await page.locator('body').innerText());
  assert(markers.every((marker) => visibleSource.includes(normalize(marker))), mode + ' source markers');

  const initialFonts = await fontState(page);
  const copies = [];
  for (let index = 0; index < 2; index += 1) {
    if (mode === 'menu') {
      await page.locator('[data-reader-pdf]:visible').click();
      await page.locator('[data-reader-export-command=print]:visible').click();
      await page.waitForFunction((expected) => window.__a06ColdPrintCalls === expected, index + 1, { timeout: 5000 });
      const report = await page.evaluate(() => window.GBPrintEngine.getReport());
      assert.equal(report?.source, 'export-menu', mode + ' canonical menu owner');
      assert.equal(report?.prepared, true, mode + ' prepared before native print');
    }
    const beforePdfFonts = await fontState(page);
    const pdf = await page.pdf({ format: 'A4', preferCSSPageSize: true, printBackground: true });
    const afterPdfFonts = await fontState(page);
    const file = path.join(OUT, `${mode}-copy-${index + 1}.pdf`);
    fs.writeFileSync(file, pdf);
    copies.push({
      copy: index + 1,
      file: path.basename(file),
      bytes: pdf.length,
      sha256: sha256(pdf),
      pagesByPdfObjectMarker: (pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length,
      beforePdfFonts,
      afterPdfFonts,
    });
  }

  await page.emulateMedia({ media: 'print' });
  const printWeight = await breadcrumb.evaluate((element) => getComputedStyle(element).fontWeight);
  await page.emulateMedia({ media: 'screen' });
  const restoredScreenWeight = await breadcrumb.evaluate((element) => getComputedStyle(element).fontWeight);
  assert.equal(printWeight, '400', mode + ' print weight');
  assert.equal(restoredScreenWeight, '500', mode + ' restored screen weight');

  await context.close();
  return {
    mode,
    route: '/articles/anatomiya-padeniya-pyat-stadiy/?reader-pilot=0',
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
    colorScheme: 'light',
    serviceWorkers: 'block',
    freshContext: true,
    screenWeight,
    printWeight,
    restoredScreenWeight,
    initialFonts,
    fontRequests,
    pageErrors,
    consoleErrors,
    copies,
    nativeOsSaveAsPdf: {
      performed: false,
      status: 'HOLD',
      reason: 'Arena sandbox has no DISPLAY/WAYLAND session, no foreground browser, and no OS print dialog; menu mode intercepts window.print and is not native OS Save as PDF.',
    },
  };
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const server = await serveDist();
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({
    headless: true,
    executablePath: EXECUTABLE,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
  });
  try {
    const result = {
      schema: 'a06-2349-cold-font-v1',
      testedSourceSha: process.env.A06_TESTED_SOURCE_SHA || require('node:child_process').execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim(),
      testedDist: DIST,
      browser: { name: 'chromium', version: browser.version(), executable: EXECUTABLE, headless: true },
      node: process.version,
      platform: `${process.platform} ${process.arch}`,
      osRelease: fs.readFileSync('/etc/os-release', 'utf8'),
      display: process.env.DISPLAY || null,
      waylandDisplay: process.env.WAYLAND_DISPLAY || null,
      xdgSessionType: process.env.XDG_SESSION_TYPE || null,
      startedAt: new Date().toISOString(),
      modes: [],
    };
    for (const mode of ['direct', 'menu']) result.modes.push(await runMode(browser, base, mode));
    result.finishedAt = new Date().toISOString();
    fs.writeFileSync(path.join(OUT, 'browser-evidence.json'), JSON.stringify(result, null, 2) + '\n');
    console.log(JSON.stringify({
      testedSourceSha: result.testedSourceSha,
      browser: result.browser,
      modes: result.modes.map((mode) => ({
        mode: mode.mode,
        pages: mode.copies.map((copy) => copy.pagesByPdfObjectMarker),
        sha256: mode.copies.map((copy) => copy.sha256),
        fontRequests: mode.fontRequests,
        initialCheck500: mode.initialFonts.check500,
        pageErrors: mode.pageErrors,
      })),
      nativeOsSaveAsPdf: result.modes[0].nativeOsSaveAsPdf,
    }, null, 2));
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
