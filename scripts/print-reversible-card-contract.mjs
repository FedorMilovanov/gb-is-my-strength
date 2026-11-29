#!/usr/bin/env node
/**
 * Physical paged-media proof for reversible cards.
 *
 * The real card must keep its screen flip after priority cleanup, then print
 * both static faces (front and back) in both front and flipped states — the
 * answer is content, not chrome: printing only the active face dropped the
 * refutation text out of kod-da-vinchi's PDF. Full marker PDFs prove that
 * each printed face remains wholly on one sheet. The clean PDFs used by the
 * raster audit contain only those physical sheets, so unrelated sparse pages
 * elsewhere in the article cannot create false failures.
 */
import { createServer } from 'node:http';
import { readFile, stat, mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
const OUT = join(ROOT, process.env.GB_PRINT_REVERSIBLE_CARD_ARTIFACT_DIR || 'reports/print-reversible-card-contract');
const MARKERS = join(OUT, 'markers');
const ROUTE = '/articles/dzhon-gill-chast-1-chelovek/';
const CARD_SELECTOR = '.flip-card,.heart-flip-card,.error-flip-card';
const INNER_SELECTOR = '.flip-card-inner,.heart-flip-inner,.error-flip-inner';
const FACE_SELECTOR = '.flip-card-front,.flip-card-back,.heart-flip-front,.heart-flip-back,.error-flip-front,.error-flip-back';
const MIME = { '.html':'text/html', '.css':'text/css', '.js':'text/javascript', '.svg':'image/svg+xml', '.webp':'image/webp', '.png':'image/png', '.json':'application/json', '.woff2':'font/woff2' };

async function serve() {
  const server = createServer(async (req, res) => {
    try {
      const pathname = decodeURIComponent(req.url.split('?')[0]);
      let file = join(DIST, pathname);
      try { if ((await stat(file)).isDirectory()) file = join(file, 'index.html'); }
      catch { file = join(ROOT, pathname); }
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': MIME[extname(file)] || 'application/octet-stream' });
      res.end(body);
    } catch {
      res.writeHead(404);
      res.end('not found');
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { server, base: `http://127.0.0.1:${server.address().port}` };
}

function tokenPage(text, token) {
  const pages = text.split('\f');
  const index = pages.findIndex((page) => page.includes(token));
  return index < 0 ? 0 : index + 1;
}

function isIdentityTransform(value) {
  const compact = String(value || '').replace(/\s+/g, '');
  return compact === 'none'
    || compact === 'matrix(1,0,0,1,0,0)'
    || compact === 'matrix3d(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1)';
}

async function removeAuditMarkers(page) {
  await page.evaluate(() => {
    document.getElementById('gb-card-print-audit-style')?.remove();
    document.querySelectorAll('.gb-card-print-audit-marker').forEach((node) => node.remove());
    document.querySelectorAll('.gb-card-print-audit-host').forEach((node) => node.classList.remove('gb-card-print-audit-host'));
  });
}

await mkdir(OUT, { recursive: true });
await mkdir(MARKERS, { recursive: true });
const { server, base } = await serve();
const pinned = process.env.GB_PLAYWRIGHT_CHROMIUM || '/opt/pw-browsers/chromium';
const browser = await chromium.launch(existsSync(pinned) ? { executablePath: pinned } : {});
const report = { route: ROUTE, screen: null, modes: [], restored: null, failures: [] };

try {
  const context = await browser.newContext({ viewport: { width: 1240, height: 900 } });
  const page = await context.newPage();
  await page.route(/gospod-bog\.ru|mc\.yandex/, (route) => route.abort());
  await page.goto(base + ROUTE, { waitUntil: 'networkidle' });
  await page.evaluate(async () => { if (document.fonts?.ready) await document.fonts.ready; });

  const cardCount = await page.locator(CARD_SELECTOR).count();
  if (cardCount !== 1) report.failures.push(`expected one reversible-card fixture, found ${cardCount}`);

  report.screen = await page.evaluate(async ({ cardSelector, innerSelector }) => {
    const card = document.querySelector(cardSelector);
    const inner = card?.querySelector(innerSelector);
    if (!card || !inner) return { error: 'screen reversible-card fixture missing' };
    const settle = () => new Promise((resolve) => setTimeout(resolve, 700));

    card.classList.remove('flipped');
    await settle();
    const front = {
      flipped: card.classList.contains('flipped'),
      transform: getComputedStyle(inner).transform,
    };

    card.classList.add('flipped');
    await settle();
    const back = {
      flipped: card.classList.contains('flipped'),
      transform: getComputedStyle(inner).transform,
    };

    card.classList.remove('flipped');
    await settle();
    return { front, back };
  }, { cardSelector: CARD_SELECTOR, innerSelector: INNER_SELECTOR });

  if (report.screen?.error) report.failures.push(report.screen.error);
  else {
    if (report.screen.front.flipped || !isIdentityTransform(report.screen.front.transform)) {
      report.failures.push(`screen front transform is not identity: ${JSON.stringify(report.screen.front)}`);
    }
    if (!report.screen.back.flipped || isIdentityTransform(report.screen.back.transform)) {
      report.failures.push(`screen back transform did not rotate: ${JSON.stringify(report.screen.back)}`);
    }
  }

  await page.emulateMedia({ media: 'print' });

  for (const mode of [
    { name: 'front', flipped: false },
    { name: 'back', flipped: true },
  ]) {
    const startToken = `GBCARD_${mode.name.toUpperCase()}_S`;
    const endToken = `GBCARD_${mode.name.toUpperCase()}_E`;
    const snapshot = await page.evaluate(({ cardSelector, innerSelector, faceSelector, flipped, startToken, endToken }) => {
      document.getElementById('gb-card-print-audit-style')?.remove();
      document.querySelectorAll('.gb-card-print-audit-marker').forEach((node) => node.remove());
      document.querySelectorAll('.gb-card-print-audit-host').forEach((node) => node.classList.remove('gb-card-print-audit-host'));

      const card = document.querySelector(cardSelector);
      if (!card) return { error: 'reversible-card fixture missing' };
      window.GBPrintPagination?.reset?.();
      card.classList.toggle('flipped', flipped);

      const prepared = window.GBPrintPagination?.prepare?.() || null;
      if (!prepared?.prepared) return { error: 'GBPrintPagination did not prepare current card state' };

      const faces = [...card.querySelectorAll(faceSelector)].map((face) => {
        const style = getComputedStyle(face);
        const rect = face.getBoundingClientRect();
        return { face, style, rect };
      });
      const active = faces.filter(({ style, rect }) => style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 8 && rect.height > 4);
      // Semantic completeness (2026-11-29): BOTH faces must print. A card left
      // flipped on screen must not lose its question, and a default card must
      // not lose its answer — the active face is a print-state accident, not
      // a content decision.
      if (active.length !== 2) return { error: `expected both card faces to print, found ${active.length}` };

      const activeFaces = active.map(({ face }) => face);
      for (const face of activeFaces) face.classList.add('gb-card-print-audit-host');
      // In-flow sentinel markers, not absolutely positioned ones: the site's
      // print bridge pins faces to `position: static !important`, which defeats
      // any injected `position: relative !important` by specificity and leaves
      // absolute markers floating in the page fragment instead of the face.
      // A 4px in-flow line is always exactly where it is inserted —
      // the first and last content line of the face — so the marker PDF
      // measures the face's own fragment, which is the whole point.
      const style = document.createElement('style');
      style.id = 'gb-card-print-audit-style';
      style.textContent = `@media print {
        .gb-card-print-audit-marker {
          display: block !important;
          position: static !important;
          width: 100% !important;
          height: 4px !important;
          line-height: 4px !important;
          margin: 0 !important;
          padding: 0 !important;
          border: 0 !important;
          overflow: hidden !important;
          white-space: nowrap !important;
          font: 4px/4px monospace !important;
          color: #fff !important;
          background: transparent !important;
          text-shadow: none !important;
          pointer-events: none !important;
        }
      }`;
      document.head.appendChild(style);

      const marker = (token, kind) => {
        const node = document.createElement('span');
        node.className = `gb-card-print-audit-marker gb-card-print-audit-marker--${kind}`;
        node.setAttribute('aria-hidden', 'true');
        node.textContent = token;
        return node;
      };
      activeFaces.forEach((face, index) => {
        face.prepend(marker(`${startToken}_${index}`, 'start'));
        face.append(marker(`${endToken}_${index}`, 'end'));
      });

      const cardStyle = getComputedStyle(card);
      const inner = card.querySelector(innerSelector);
      const innerStyle = inner ? getComputedStyle(inner) : null;
      return {
        flipped: card.classList.contains('flipped'),
        cardClass: typeof card.className === 'string' ? card.className : '',
        cardFlow: card.getAttribute('data-print-flow') || '',
        atomicLimitPx: Number.isFinite(prepared.atomicLimitPx) ? Math.round(prepared.atomicLimitPx) : null,
        cardBreakInside: cardStyle.breakInside,
        cardHeight: Math.round(card.getBoundingClientRect().height),
        innerPosition: innerStyle?.position || '',
        innerTransform: innerStyle?.transform || '',
        faces: active.map(({ face, style }, index) => ({
          index,
          className: typeof face.className === 'string' ? face.className : '',
          position: style.position,
          transform: style.transform,
          text: String(face.textContent || '').replace(/\s+/g, ' ').trim().replace(/GBCARD_[A-Z_]+/g, '').slice(0, 180),
        })),
      };
    }, { cardSelector: CARD_SELECTOR, innerSelector: INNER_SELECTOR, faceSelector: FACE_SELECTOR, flipped: mode.flipped, startToken, endToken });

    if (snapshot.error) {
      report.failures.push(`${mode.name}: ${snapshot.error}`);
      continue;
    }
    if (snapshot.flipped !== mode.flipped) report.failures.push(`${mode.name}: root flipped state mismatch`);
    // Dual-face semantics: both faces print, so the card can be taller than the
    // runtime's atomic budget (0.84 of the page content height). GBPrintPagination
    // then classifies it `splittable` BY DESIGN and Chromium breaks between faces —
    // the per-face marker PDFs below prove no face is sliced. Atomic stays required
    // only when the card actually fits the budget.
    const fitsAtomic = Number.isFinite(snapshot.atomicLimitPx) && snapshot.cardHeight <= snapshot.atomicLimitPx;
    if (fitsAtomic) {
      if (snapshot.cardFlow !== 'atomic' || !String(snapshot.cardBreakInside).includes('avoid')) report.failures.push(`${mode.name}: card fits the atomic budget but is not atomic (flow=${snapshot.cardFlow}, breakInside=${snapshot.cardBreakInside}, height=${snapshot.cardHeight}, limit=${snapshot.atomicLimitPx})`);
    } else if (snapshot.cardFlow !== 'splittable') {
      report.failures.push(`${mode.name}: oversized dual-face card must be classified splittable (flow=${snapshot.cardFlow}, height=${snapshot.cardHeight}, limit=${snapshot.atomicLimitPx})`);
    }
    if (snapshot.innerPosition !== 'static' || snapshot.innerTransform !== 'none') report.failures.push(`${mode.name}: card inner remains in 3D flow`);
    for (const face of snapshot.faces || []) {
      if (['absolute', 'fixed', 'sticky'].includes(face.position) || face.transform !== 'none') report.failures.push(`${mode.name}: printed face remains positioned/transformed (${face.className || face.index})`);
      if (!face.text) report.failures.push(`${mode.name}: printed face has no printable text (${face.className || face.index})`);
    }

    const markerPdf = join(MARKERS, `${mode.name}.pdf`);
    const markerTxt = join(MARKERS, `${mode.name}.txt`);
    const cleanPdf = join(OUT, `${mode.name}.pdf`);
    const screenshot = join(OUT, `${mode.name}.png`);
    await page.locator(CARD_SELECTOR).screenshot({ path: screenshot });
    await page.pdf({ path: markerPdf, format: 'A4', printBackground: true, preferCSSPageSize: true });
    execFileSync('pdftotext', ['-layout', markerPdf, markerTxt]);
    const text = await readFile(markerTxt, 'utf8');
    const facePages = (snapshot.faces || []).map((face) => {
      const start = tokenPage(text, `${startToken}_${face.index}`);
      const end = tokenPage(text, `${endToken}_${face.index}`);
      if (!start || !end) report.failures.push(`${mode.name}: face ${face.index} PDF markers missing (${start}/${end})`);
      else if (start !== end) report.failures.push(`${mode.name}: face ${face.index} split across pages (${start}/${end})`);
      return { start, end };
    });
    const startPage = Number.isFinite(Math.min(...facePages.map((p) => p.start || Infinity))) ? Math.min(...facePages.map((p) => p.start || Infinity)) : null;
    const endPage = Math.max(0, ...facePages.map((p) => p.end || 0)) || null;

    await removeAuditMarkers(page);
    const hasFaceRange = Number.isFinite(startPage) && Number.isFinite(endPage) && startPage >= 1 && endPage >= startPage;
    await page.pdf({
      path: cleanPdf,
      format: 'A4',
      printBackground: true,
      preferCSSPageSize: true,
      ...(hasFaceRange ? { pageRanges: startPage === endPage ? String(startPage) : `${startPage}-${endPage}` } : {}),
    });

    report.modes.push({
      ...snapshot,
      startPage,
      endPage,
      markerPdf: `markers/${mode.name}.pdf`,
      pdf: `${mode.name}.pdf`,
      screenshot: `${mode.name}.png`,
    });
  }

  await page.evaluate(({ cardSelector }) => {
    document.getElementById('gb-card-print-audit-style')?.remove();
    document.querySelectorAll('.gb-card-print-audit-marker').forEach((node) => node.remove());
    document.querySelectorAll('.gb-card-print-audit-host').forEach((node) => node.classList.remove('gb-card-print-audit-host'));
    window.GBPrintPagination?.reset?.();
    document.querySelector(cardSelector)?.classList.remove('flipped');
  }, { cardSelector: CARD_SELECTOR });

  await page.emulateMedia({ media: 'screen' });
  await page.waitForTimeout(50);
  report.restored = await page.evaluate(({ cardSelector }) => {
    const card = document.querySelector(cardSelector);
    return {
      runtimeStyle: Boolean(document.getElementById('gb-print-pagination-runtime')),
      flowAttributes: document.querySelectorAll('[data-print-flow],[data-print-keep-next],[data-print-tail]').length,
      auditMarkers: document.querySelectorAll('.gb-card-print-audit-marker').length,
      auditStyle: Boolean(document.getElementById('gb-card-print-audit-style')),
      flipped: Boolean(card?.classList.contains('flipped')),
    };
  }, { cardSelector: CARD_SELECTOR });

  if (report.restored.runtimeStyle
    || report.restored.flowAttributes
    || report.restored.auditMarkers
    || report.restored.auditStyle
    || report.restored.flipped) {
    report.failures.push(`print DOM was not restored: ${JSON.stringify(report.restored)}`);
  }

  await context.close();
} finally {
  await browser.close().catch(() => {});
  await new Promise((resolve) => server.close(resolve));
}

await writeFile(join(OUT, 'report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
if (report.failures.length) process.exitCode = 1;
