#!/usr/bin/env node
/**
 * Physical paged-media proof for reversible cards.
 *
 * The real card must keep its screen flip after priority cleanup, then print
 * both static faces in both front and flipped states, on A4 and Letter.
 * Marker PDFs and independently located clean physical pages prove that each
 * face remains whole. Raster audit receives BOTH clean sheets, not just the
 * first face, while the full unmarked paper is retained as a witness.
 */
import { servePrintDist } from './lib/print-dist-http.mjs';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';
import { parseFragment } from 'parse5';
import assert from 'node:assert/strict';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
const OUT = join(ROOT, process.env.GB_PRINT_REVERSIBLE_CARD_ARTIFACT_DIR || 'reports/print-reversible-card-contract');
const MARKERS = join(OUT, 'markers');
const ROUTE = '/articles/dzhon-gill-chast-1-chelovek/';
const CARD_SELECTOR = '.flip-card,.heart-flip-card,.error-flip-card';
const INNER_SELECTOR = '.flip-card-inner,.heart-flip-inner,.error-flip-inner';
const FACE_SELECTOR = '.flip-card-front,.flip-card-back,.heart-flip-front,.heart-flip-back,.error-flip-front,.error-flip-back';
const SCREEN_HINT = 'Нажмите, чтобы увидеть оригинал.';
const normalize = (value) => String(value).normalize('NFKC').toLowerCase().replace(/[\s\u00ad\u200b-\u200d-]/g, '');


const norm=s=>s.normalize('NFKC').replace(/\u00ad/g,'').replace(/\s+/gu,' ').trim();
const attr=(n,k)=>n.attrs?.find(x=>x.name===k)?.value;
const has=(n,k)=>attr(n,'class')?.split(/\s+/).includes(k);
const find=(n,f)=>[...(f(n)?[n]:[]),...(n.childNodes||[]).flatMap(c=>find(c,f))];
const text=(n)=>{if(attr(n,'data-print-policy')==='exclude')return ''; if(n.nodeName==='#text')return n.value;const t=(n.childNodes||[]).map(text).join(' ');return attr(n,'style')?.includes('text-transform: uppercase')?t.toUpperCase():t;};
const one=(xs)=>{assert.equal(xs.length,1);return xs[0]};
const tree=parseFragment(await readFile(join(ROOT,'src/components/article-pilots/gill-part1/GillPart1SectionConversion.astro'),'utf8'));
const card=one(find(tree,n=>has(n,'gill-hymn-card')));
const faces=['flip-card-front','flip-card-back'].map(k=>one(find(card,n=>has(n,k))));
const expected=faces.map(n=>norm(text(n)));
const head=norm(text(one((faces[0].childNodes||[]).filter(n=>n.tagName==='div'&&attr(n,'style')?.includes('text-transform: uppercase')))));
const siblings=card.parentNode.childNodes, next=siblings.slice(siblings.indexOf(card)+1).find(n=>n.tagName);
assert.equal(next.tagName,'p');
const anchor=norm(text(next)).split(' ').slice(0,7).join(' ');
function locate(pdf){const pages=pdf.split('\f');return [pages.flatMap((p,i)=>{const t=norm(p);return t.split(head).length===2&&head+t.split(head)[1]===expected[0]?[i+1]:[]}),pages.flatMap((p,i)=>{const t=norm(p);return t.split(anchor).length===2&&t.split(anchor)[0].trim()===expected[1]?[i+1]:[]})];}
const pass=m=>m.every(x=>x.length===1)&&m[1][0]===m[0][0]+1;

const p0=expected[0],p1=expected[1]+' '+anchor,w=p0.split(' ');
const bad=[
 [w.slice(0,2).reverse().join(' ')+' '+w.slice(2).join(' '),p1],
 [w.slice(0,3).concat(w.slice(4)).join(' '),p1],
 [p0+' EXTRA',p1],[p0,expected[1]+' EXTRA '+anchor],
 [p0,expected[1]+' '+expected[1]+' '+anchor],
 [w.slice(0,2).join('')+' '+w.slice(2).join(' '),p1],
 [w.slice(0,2).join('-')+' '+w.slice(2).join(' '),p1],
 [p0,'interruption',p1]
];
assert(pass(locate([p0,p1].join('\f'))));
assert(bad.every(x=>!pass(locate(x.join('\f')))));

console.log("Authored reversible-face text: 8/8 negative controls");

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
const { server, base, witness } = await servePrintDist({ ROOT, DIST });
const pinned = process.env.GB_PLAYWRIGHT_CHROMIUM || '/opt/pw-browsers/chromium';
const browser = await chromium.launch(existsSync(pinned) ? { executablePath: pinned } : {});
const report = { route: ROUTE, screen: null, modes: [], restored: null, failures: [] };

try {
  const context = await browser.newContext({ viewport: { width: 1240, height: 900 } });
  const page = await context.newPage();
  await page.route(/gospod-bog\.ru|mc\.yandex/, (route) => route.abort());
  const response=await page.goto(base + ROUTE, { waitUntil: 'networkidle' });
  if(!response?.ok())throw Error('route not served');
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

  const hint = page.locator(CARD_SELECTOR).locator('[data-print-policy="exclude"]');
  if (await hint.count() !== 1 || !(await hint.isVisible()) || (await hint.innerText()).trim() !== SCREEN_HINT) {
    report.failures.push('screen-only original-language hint missing from front face');
  }

  await page.emulateMedia({ media: 'print' });

  for (const mode of [
    { name: 'front', flipped: false, format: 'A4' },
    { name: 'back', flipped: true, format: 'A4' },
    { name: 'letter-front', flipped: false, format: 'Letter' },
    { name: 'letter-back', flipped: true, format: 'Letter' },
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
      // A paper card is BOTH faces. Suppressing the back used to ship the
      // question and drop the refutation; both must be in flow, neither in 3D.
      const active = faces.filter(({ style, rect }) => style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 8 && rect.height > 4);
      if (active.length !== 2) return { error: `expected both faces in flow, found ${active.length}` };
      const stuck = active.filter(({ style }) => ['absolute', 'fixed', 'sticky'].includes(style.position) || style.transform !== 'none');
      if (stuck.length) return { error: `face still positioned/transformed (${stuck.length})` };
      if (active[0].rect.bottom > active[1].rect.top + 1) return { error: 'faces are not stacked in reading order' };

      const faceTexts = active.map(({ face }) => face.innerText.split('\n').map(line => line.trim()).filter(Boolean));
      const activeFace = active[0].face;
      const activeStyle = active[0].style;
      activeFace.classList.add('gb-card-print-audit-host');
      const style = document.createElement('style');
      style.id = 'gb-card-print-audit-style';
      style.textContent = `@media print {
        .gb-card-print-audit-host { position: relative !important; }
        .gb-card-print-audit-marker {
          /* In flow, not absolute: an absolutely positioned marker stays on the
             sheet where the face BEGINS, so an "end" marker never crosses the
             break it is supposed to detect. In flow it travels with the face's
             last line, which is what makes the span measurement honest. */
          position: static !important;
          display: block !important;
          left: 1px !important;
          z-index: 2147483647 !important;
          display: block !important;
          width: auto !important;
          height: 4px !important;
          margin: 0 !important;
          padding: 0 !important;
          border: 0 !important;
          overflow: visible !important;
          white-space: nowrap !important;
          font: 4px/4px monospace !important;
          color: #fff !important;
          background: transparent !important;
          text-shadow: none !important;
          pointer-events: none !important;
        }
        .gb-card-print-audit-marker--start { top: 1px !important; }
        .gb-card-print-audit-marker--end { bottom: 1px !important; }
      }`;
      document.head.appendChild(style);

      const marker = (token, kind) => {
        const node = document.createElement('span');
        node.className = `gb-card-print-audit-marker gb-card-print-audit-marker--${kind}`;
        node.setAttribute('aria-hidden', 'true');
        node.textContent = token;
        return node;
      };
      // One marker pair PER FACE. A card taller than the sheet cannot stay in
      // one piece; what must never split is an individual face, because half a
      // question (or half a refutation) is unreadable paper. The card may break
      // only BETWEEN faces.
      active.forEach(({ face }, index) => {
        face.prepend(marker(`${startToken}_${index}`, 'start'));
        // The face is a flex container: `append` would drop the marker beside
        // the text column instead of after the last line. `after` puts it in
        // normal flow, below everything the face renders.
        face.after(marker(`${endToken}_${index}`, 'end'));
      });

      const cardStyle = getComputedStyle(card);
      const inner = card.querySelector(innerSelector);
      const innerStyle = inner ? getComputedStyle(inner) : null;
      return {
        flipped: card.classList.contains('flipped'),
        cardClass: typeof card.className === 'string' ? card.className : '',
        activeFaceClass: typeof activeFace.className === 'string' ? activeFace.className : '',
        activeFaceText: String(activeFace.textContent || '').replace(/\s+/g, ' ').trim().replace(/GBCARD_[A-Z_]+/g, '').slice(0, 180),
        cardFlow: card.getAttribute('data-print-flow') || '',
        cardBreakInside: cardStyle.breakInside,
        cardHeight: Math.round(card.getBoundingClientRect().height),
        innerPosition: innerStyle?.position || '',
        innerTransform: innerStyle?.transform || '',
        facePosition: activeStyle.position,
        faceTransform: activeStyle.transform,
        faceCount: active.length,
        faceTexts,
      };
    }, { cardSelector: CARD_SELECTOR, innerSelector: INNER_SELECTOR, faceSelector: FACE_SELECTOR, flipped: mode.flipped, startToken, endToken });

    if (snapshot.error) {
      report.failures.push(`${mode.name}: ${snapshot.error}`);
      continue;
    }
    if (snapshot.flipped !== mode.flipped) report.failures.push(`${mode.name}: root flipped state mismatch`);
    // The card may be taller than a sheet (measured: 1307px card, 1017px page),
    // so demanding an atomic ROOT would demand the impossible and would push a
    // 660px face across a boundary. What paper needs is: every face whole, and
    // the counter inherits `avoid` from the card so it never starts a feed.
    if (!String(snapshot.cardBreakInside).includes('avoid')) report.failures.push(`${mode.name}: card root does not inherit break-inside avoid`);
    if (snapshot.innerPosition !== 'static' || snapshot.innerTransform !== 'none') report.failures.push(`${mode.name}: card inner remains in 3D flow`);
    if (['absolute', 'fixed', 'sticky'].includes(snapshot.facePosition) || snapshot.faceTransform !== 'none') report.failures.push(`${mode.name}: active face remains positioned/transformed`);
    if (snapshot.faceCount !== 2) report.failures.push(`${mode.name}: only ${snapshot.faceCount} face(s) reach paper`);
    if (!snapshot.activeFaceText) report.failures.push(`${mode.name}: active face has no printable text`);

    const markerPdf = join(MARKERS, `${mode.name}.pdf`);
    const markerTxt = join(MARKERS, `${mode.name}.txt`);
    const cleanPdf = join(OUT, `${mode.name}.pdf`);
    const screenshot = join(OUT, `${mode.name}.png`);
    await page.locator(CARD_SELECTOR).screenshot({ path: screenshot });
    await page.pdf({ path: markerPdf, format: mode.format, printBackground: true, preferCSSPageSize: true });
    execFileSync('pdftotext', ['-layout', markerPdf, markerTxt]);
    const text = await readFile(markerTxt, 'utf8');
    // Every face is checked on its own: the question and the answer must each
    // land whole. Two faces on different sheets is fine and expected for a tall
    // card; one face straddling a sheet boundary is not.
    const faceSpans = [];
    for (let index = 0; index < 2; index += 1) {
      const start = tokenPage(text, `${startToken}_${index}`);
      const end = tokenPage(text, `${endToken}_${index}`);
      faceSpans.push({ face: index, start, end });
      if (!start || !end) report.failures.push(`${mode.name}: face ${index} PDF markers missing (${start}/${end})`);
      else if (start !== end) report.failures.push(`${mode.name}: face ${index} split across pages (${start}/${end})`);
    }
    const startPage = faceSpans[0].start;
    const endPage = faceSpans[faceSpans.length - 1].end;

    await removeAuditMarkers(page);
    // Marker insertion can change pagination. Locate the real clean faces
    // independently and extract those actual sheets from the unmarked PDF.
    const fullCleanPdf = join(MARKERS, mode.name + '-clean.pdf');
    await page.pdf({ path: fullCleanPdf, format: mode.format, printBackground: true, preferCSSPageSize: true });
    const cleanText = execFileSync('pdftotext', ['-layout', fullCleanPdf, '-'], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
    const cleanFacePages = locate(cleanText);
    if (!pass(cleanFacePages) || JSON.stringify(snapshot.faceTexts.map(lines => norm(lines.join(' ')))) !== JSON.stringify(expected)) report.failures.push(mode.name + ': authored clean-face integrity mismatch');
    if (normalize(cleanText).includes(normalize(SCREEN_HINT))) report.failures.push(mode.name + ': screen-only hint leaked into clean PDF');
    const info = execFileSync('pdfinfo', [fullCleanPdf], { encoding: 'utf8', env: { ...process.env, LC_ALL: 'C' } });
    const size = info.match(/^Page size:\s+([\d.]+) x ([\d.]+) pts/m);
    const wanted = mode.format === 'Letter' ? [612, 792] : [595.28, 841.89];
    if (!size || wanted.some((pt, index) => Math.abs(Number(size[index + 1]) - pt) > 2)) {
      report.failures.push(mode.name + ': incorrect physical paper dimensions');
    }
    const cleanStart = cleanFacePages[0]?.[0];
    const cleanEnd = cleanFacePages[1]?.[0];
    if (cleanFacePages.some(matches => matches.length !== 1) || !cleanStart || !cleanEnd || cleanEnd < cleanStart) {
      report.failures.push(mode.name + ': incomplete or reordered clean paper faces: ' + JSON.stringify(cleanFacePages));
    } else {
      const pattern = join(MARKERS, mode.name + '-face-%d.pdf');
      execFileSync('pdfseparate', ['-f', String(cleanStart), '-l', String(cleanEnd), fullCleanPdf, pattern]);
      const sheets = Array.from({ length: cleanEnd - cleanStart + 1 }, (_, index) => pattern.replace('%d', String(cleanStart + index)));
      execFileSync('pdfunite', [...sheets, cleanPdf]);
    }

    report.modes.push({
      ...snapshot,
      format: mode.format,
      faceSpans,
      startPage,
      endPage,
      cleanFacePages,
      fullCleanPdf: 'markers/' + mode.name + '-clean.pdf',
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

  // The screen-first path is distinct from the emulated print witness above.
  // On mobile reduced-motion, flipping after a first print used to split the
  // English verse between two sheets. Do not prepare/reset or emulate print.
  report.nativeMobile = [];
  const expectedFaces = report.modes[0]?.faceTexts;
  if (!expectedFaces || expectedFaces.length !== 2 || expectedFaces.some(lines => !lines.length)) {
    report.failures.push('native mobile: missing authored face authority');
  } else {
    const mobileContext = await browser.newContext({
      viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
      reducedMotion: 'reduce', colorScheme: 'light', serviceWorkers: 'block',
    });
    try {
      const mobile = await mobileContext.newPage();
      await mobile.route('**/*', route => route.request().url().startsWith(base + '/') ? route.continue() : route.abort());
      await mobile.goto(base + ROUTE, { waitUntil: 'load' });
      await mobile.waitForFunction(() => window.GBPrintPagination?.geometryVersion === 3);
      await mobile.evaluate(async () => { await document.fonts?.ready; });
      const mobileCard = mobile.locator(CARD_SELECTOR);
      const screenState = () => mobileCard.evaluate(card => ({
        flipped: card.classList.contains('flipped'),
        flow: card.getAttribute('data-print-flow'),
        printing: matchMedia('print').matches,
        monolith: document.querySelectorAll('[data-gb-print-monolith]').length,
      }));
      for (const format of ['A4', 'Letter']) {
        let frontText = null;
        for (const flipped of [false, true]) {
          const label = 'native-mobile-' + format.toLowerCase() + '-' + (flipped ? 'back' : 'front');
          await mobileCard.evaluate((card, desired) => {
            if (card.classList.contains('flipped') !== desired) card.click();
          }, flipped);
          await mobile.waitForFunction(desired => document.querySelector('.gill-hymn-card')?.classList.contains('flipped') === desired, flipped);
          const before = await screenState();
          if (before.flipped !== flipped || before.flow !== null || before.printing || before.monolith) {
            report.failures.push(label + ': dirty screen before direct physical print');
          }
          const pdf = join(MARKERS, label + '.pdf');
          await mobile.pdf({ path: pdf, format, printBackground: true, preferCSSPageSize: true });
          const text = execFileSync('pdftotext', ['-layout', pdf, '-'], { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
          const facePages = locate(text);
          const complete = pass(facePages);
          const info = execFileSync('pdfinfo', [pdf], { encoding: 'utf8', env: { ...process.env, LC_ALL: 'C' } });
          const size = info.match(/^Page size:\s+([\d.]+) x ([\d.]+) pts/m);
          const wanted = format === 'Letter' ? [612, 792] : [595.28, 841.89];
          const physicalFormat = !!size && wanted.every((pt, index) => Math.abs(Number(size[index + 1]) - pt) <= 2);
          const hintAbsent = !normalize(text).includes(normalize(SCREEN_HINT));
          await mobile.waitForFunction(() => !matchMedia('print').matches && !document.querySelector('[data-gb-print-monolith]'));
          const restored = JSON.stringify(await screenState()) === JSON.stringify(before);
          const pairParity = !flipped || text === frontText;
          if (!flipped) frontText = text;
          if (!complete || !physicalFormat || !hintAbsent || !restored || !pairParity) {
            report.failures.push(label + ': direct native mobile card contract failed');
          }
          report.nativeMobile.push({ label, facePages, complete, physicalFormat, hintAbsent, restored, pairParity, pdf: 'markers/' + label + '.pdf' });
        }
      }
    } finally {
      await mobileContext.close();
    }
  }
} finally {
  await browser.close().catch(() => {});
  await new Promise((resolve) => server.close(resolve));
}

report.distHttp=witness;
if(witness.missing.length)report.failures.push('unexpected same-origin missing assets: '+JSON.stringify(witness.missing));
await writeFile(join(OUT, 'report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
if (report.failures.length) process.exitCode = 1;
