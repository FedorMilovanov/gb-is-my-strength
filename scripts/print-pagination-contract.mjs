#!/usr/bin/env node
/**
 * Multi-route PDF pagination contract.
 *
 * The browser runtime classifies semantic components, then this audit places
 * non-layout marker nodes at the start/end of every top-level atomic component
 * and around every keep-with-next pair. Marker PDFs prove pagination through
 * pdftotext; separate clean PDFs are emitted for raster and visual inspection
 * so diagnostic markers can never create false trailing pages.
 *
 * Note-bearing publication routes are derived from the generated NoteRegistry.
 * Their canonical endnotes are verified in physical PDFs, and one real-PDF
 * mutation proves semantic completeness fails independently of the pagination/
 * raster geometry gates. Legacy pagination markers remain owned by BASE_ROUTES.
 */
import { servePrintDist } from './lib/print-dist-http.mjs';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';
import { PNG } from 'pngjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
const OUT = join(ROOT, process.env.GB_PRINT_PAGINATION_ARTIFACT_DIR || 'reports/print-pagination-contract');
const MARKERS = join(OUT, 'markers');
const NOTE_MARKERS = join(OUT, 'note-markers');
const MUTATION = join(OUT, 'mutation');
const NOTE_REGISTRY_PATH = join(DIST, 'data', 'note-registry.json');
const BASE_ROUTES = [
  ['gill-part1', '/articles/dzhon-gill-chast-1-chelovek/'],
  ['gill-part2', '/articles/dzhon-gill-chast-2-uchenyi/'],
  ['heart-book', '/articles/novoe-serdce/'],
  ['baptist-series', '/baptisty-rossii/podpolnaya-pechat/'],
  ['single-article', '/articles/hermenevticheskaya-otsenka-hristotsentrichnoy-germenevtiki/']
];
const PAGINATION_ROUTE_URLS = new Set(BASE_ROUTES.map(([, url]) => url));
const TAIL_SELECTOR_FOR_AUDIT = '[data-print-tail],.article-end-block,.article-end-sdg-wrap,.article-end-sdg,.closing-mark,.devotional-tail,.epilogue,.astro-author-card,.author-card';
const GILL_ATLAS_ROUTE_URLS = ['dzhon-gill-istoricheskiy-kontekst','dzhon-gill-chast-1-chelovek','dzhon-gill-chast-2-uchenyi','dzhon-gill-chast-4-ekzeget','dzhon-gill-chast-3-nasledie','dzhon-gill-spravochnik'].map(slug => `/articles/${slug}/`);

// HERM-PAPER-CHROME: clean physical PDF witness independent of marker pagination.
const HERM_HEADER_EXPECTED = {
  "journal": "MSJ 27/2 (Fall 2016) 113–139",
  "title": "Оценка христоцентричной герменевтики",
  "author": "Абнер Чау",
  "byline": "Редактор: Фёдор Милованов",
  "body": "Проповедь занимает центральное место в служении пастора",
  "end": "богословской и терминологической верификацией",
  "content": {
    "rights": "Русский перевод этой статьи публикуется с разрешения TMS Journal",
    "source": "A Hermeneutical Evaluation of the Christocentric Hermeneutic",
    "original": "открыть PDF на сайте TMS",
    "abstractStart": "То, как изучать и преподавать Библию",
    "abstractEnd": "как Он того требует"
  }
};

function hermHeaderWitness(text, expected) {
 const norm = value => String(value || '').normalize('NFKC').toLocaleLowerCase('ru-RU').replace(/\u00ad/g,'').replace(/ё/g,'е').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 const compact = value=>norm(value).replace(/ /g,'');
 const pages=String(text).split('\f'); if(pages.length>1&&!pages.at(-1).trim())pages.pop();
 // Compact only individual journal lines, not general publication text.
 const journal=compact(expected.journal);
 const lines=pages[0].split(/\r?\n/);
 const lineIndexes=lines.map((line,i)=>compact(line)===journal?i:-1).filter(i=>i>=0);
 const first=lineIndexes.length===1?norm(lines.slice(lineIndexes[0]+1).join('\n')):'';
 let cursor=0;
 const ordered=[expected.title,expected.author,expected.byline].map(norm).every(anchor=>{
 if(!anchor)return false;const at=first.indexOf(anchor,cursor);if(at<0)return false;cursor=at+anchor.length;return true;
 });
 const allLines=pages.join('\n').split(/\r?\n/);
 const start=allLines.findIndex(line=>compact(line)===journal);
 const after=start>=0?norm(allLines.slice(start+1).join('\n')):'';
 const body=norm(expected.body),bodyStart=body?after.indexOf(body):-1;
 const front=bodyStart>0?after.slice(0,bodyStart):'';
 const missing=Object.entries(expected.content).filter(([,value])=>!norm(value)||!front.includes(norm(value))).map(([key])=>key);
 const failures=[];
 if(!ordered)failures.push('first-page-journal-title-author-byline');
 if(!front)failures.push('missing-front-boundary');
 failures.push(...missing.map(key=>'missing-front-content:'+key));
 if(!norm(expected.end)||!norm(text).includes(norm(expected.end)))failures.push('missing-end');
 return {pages:pages.length,ordered,missing,failures};
}

function normalizePdfText(value) {
  return String(value || '').normalize('NFKC').toLocaleUpperCase('ru-RU')
    .replace(/[\s\u00ad]+/g, '')
    .replace(/[^\p{L}\p{N}]/gu, '');
}

function paperFormatWitness(file, format) {
  const expected = { A4: [210 * 72 / 25.4, 297 * 72 / 25.4], Letter: [612, 792] }[format];
  if (!expected) throw new Error(`Unsupported paper format: ${format}`);
  const read = args => execFileSync('pdfinfo', args, { encoding: 'utf8', env: { ...process.env, LC_ALL: 'C' }, maxBuffer: 8 * 1024 * 1024 });
  const total = Number(read([file]).match(/^Pages:\s+(\d+)\s*$/m)?.[1]);
  if (!Number.isSafeInteger(total) || total < 1) throw new Error('PDF page count unavailable');
  const output = read(['-f', '1', '-l', String(total), file]);
  const sizes = new Map(), rotations = new Map();
  for (const match of output.matchAll(/^Page\s+(\d+)\s+size:\s+([\d.]+)\s+x\s+([\d.]+)\s+pts\b/gm)) sizes.set(Number(match[1]), [Number(match[2]), Number(match[3])]);
  for (const match of output.matchAll(/^Page\s+(\d+)\s+rot:\s+(-?\d+)\s*$/gm)) rotations.set(Number(match[1]), Number(match[2]));
  const failures = [];
  for (let page = 1; page <= total; page++) {
    const actual = sizes.get(page), rotation = rotations.get(page);
    if (!actual || rotation !== 0 || actual.some((value, i) => !Number.isFinite(value) || Math.abs(value - expected[i]) > 2)) failures.push({ page, actual: actual || null, rotation: rotation ?? null });
  }
  return { format, total, first: sizes.get(1) || null, failures };
}

function g3FinanceLeadWitness(text, physicalPages) {
  const anchors = ['Доходы, расходы и активы',
    'Финансовые годы, заканчивающиеся в декабре · USD', 'Доходы и расходы'];
  const compact = value => String(value).normalize('NFKC').replace(/[\s\u00ad]+/g,'');
  const pages = String(text).split('\f');
  // Poppler emits one terminal form feed. Keep any actual blank sheets.
  if(pages.at(-1)==='')pages.pop();
  const matches = anchors.map(anchor => pages.flatMap((page,index) =>
    page.split(/\r?\n/).flatMap((line,y)=>compact(line)===compact(anchor)?[{page:index+1,y}]:[])));
  const failures = [];
  if(pages.length!==physicalPages)failures.push('extracted sheet count differs from pdfinfo');
  if(matches.some(locations=>locations.length!==1))failures.push('finance lead missing or ambiguous');
  else {
    const [head,meta,chart] = matches.map(locations=>locations[0]);
    if(head.page!==meta.page||meta.page!==chart.page||!(head.y<meta.y&&meta.y<chart.y))
      failures.push('finance heading, metadata and primary chart split or reversed');
  }
  return {physicalPages, locations:matches, failures};
}

function verifyG3FinanceLeadWitness() {
  const head='Доходы, расходы и активы',meta='Финансовые годы, заканчивающиеся в декабре · USD',chart='Доходы и расходы';
  const clean=[head,meta,chart].join('\n')+'\f';
  const cases=[
    [clean,1,true],
    [head+'\n'+meta+'\f'+chart+'\f',2,false],
    [head+'\n'+chart+'\n'+meta+'\f',1,false],
    [head+'\n'+meta+'\f',1,false],
    [clean+clean,2,false],
    [clean,2,false],
  ];
  for(const [text,pages,expected] of cases){
    if((g3FinanceLeadWitness(text,pages).failures.length===0)!==expected)
      throw Error('G3 finance physical witness fixture did not fail closed');
  }
  console.log('G3 finance physical lead witness: 6/6 controls');
}

function gillAtlasTextWitness(text, route){
  const labels=[['Введение','Исторический контекст','28 мин'],['I','Человек','32 мин'],['II','Учёный','39 мин'],['III','Экзегет','71 мин'],['IV','Наследие','54 мин'],['Справочный раздел','Справочник по Гиллу','15 мин']];
  const current=GILL_ATLAS_ROUTE_URLS.indexOf(route);
  if(current<0)return null;
  const failures=[],pages=text.normalize('NFC').split('\f').map(p=>p.split(/\r?\n/));
  const compact=s=>s.replace(/\s+/g,'').toLowerCase();
  const locations=token=>pages.flatMap((lines,p)=>lines.flatMap((line,y)=>compact(line)===compact(token)?[{p,y}]:[]));
  const heads=locations('Джон Гилл · путеводитель'),ends=locations('Порядок чтения, а не хронология событий.');
  if(heads.length!==1||ends.length!==1)return {failures:['atlas boundary missing or ambiguous'],heads,ends};
  const head=heads[0],end=ends[0];
  if(head.p!==end.p||head.y>=end.y)return {failures:['atlas split or reversed'],head,end};
  const cells=pages[head.p].slice(head.y+1,end.y).flatMap((line,y)=>[...line.matchAll(/\S+(?: \S+)*/g)].map(m=>({x:m.index,y,text:m[0].trim().replace(/\s+/g,' ')})));
  const one=value=>{const found=cells.filter(cell=>cell.text===value);if(found.length!==1){failures.push('missing/duplicate: '+value);return null;}return found[0];};
  const title=one('Карта серии'),intro=one('Четыре основные части, историческое введение и справочник.');
  const rows=labels.map(label=>label.map(one));const here=one('Вы здесь');
  if(title&&intro&&rows[0][0]&&!(title.y<intro.y&&intro.y<rows[0][0].y))failures.push('wrong atlas header order');
  for(let i=0;i<rows.length;i++){
    const [m,n,t]=rows[i];if(!m||!n||!t)continue;
    if(!(m.y<n.y&&n.y<t.y&&Math.abs(m.x-n.x)<=3&&Math.abs(t.x-n.x)<=3))failures.push('wrong label group: '+labels[i][1]);
  }
  if(here&&rows[current][2]){const t=rows[current][2];if(here.y<=t.y||here.y>t.y+2||Math.abs(here.x-t.x)>3)failures.push('wrong current label');}
  const names=rows.map(r=>r[1]);if(names.every(Boolean)){
    const [a,b,c,d,e,f]=names;
    if(!(a.y<b.y&&b.y===c.y&&b.y<d.y&&d.y===e.y&&d.y<f.y&&c.x>b.x+10&&e.x>d.x+10))failures.push('wrong atlas folio order');
  }
  return {page:head.p+1,failures,scope:'bounded clean PDF text/column witness, not vector/font geometry'};
}

function routeId(route) {
  const slug = String(route || '')
    .replace(/^\/+|\/+$/g, '')
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-+|-+$/g, '') || 'route';
  return `note-${slug}`.slice(0, 96);
}

function normalizePublicationText(value) {
  return String(value || '')
    .normalize('NFKC')
    .toLocaleLowerCase('ru-RU')
    .replace(/\u00ad/g, '')
    .replace(/([\p{L}\p{N}])[-‐‑‒–—]\s+([\p{L}\p{N}])/gu, '$1$2')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function publicationWords(value) {
  const normalized = normalizePublicationText(value);
  return normalized ? normalized.split(' ') : [];
}

function containsOrderedWords(haystack, needle, maxGap = 24) {
  if (!needle.length || haystack.length < needle.length) return false;
  for (let start = 0; start < haystack.length; start += 1) {
    if (haystack[start] !== needle[0]) continue;
    let cursor = start;
    let matched = true;
    for (let index = 1; index < needle.length; index += 1) {
      let next = -1;
      const limit = Math.min(haystack.length, cursor + maxGap + 2);
      for (let probe = cursor + 1; probe < limit; probe += 1) {
        if (haystack[probe] === needle[index]) { next = probe; break; }
      }
      if (next < 0) { matched = false; break; }
      cursor = next;
    }
    if (matched) return true;
  }
  return false;
}

function missingPublicationNotes(pdfText, notes) {
  const haystack = publicationWords(pdfText);
  return notes.filter((note) => !containsOrderedWords(haystack, publicationWords(note.text)));
}

function selectMutationNote(notes) {
  const normalized = notes.map((note) => normalizePublicationText(note.text));
  return notes.find((note, index) => normalized[index]
    && normalized.filter((value) => value === normalized[index]).length === 1) || notes[0] || null;
}

if (!existsSync(NOTE_REGISTRY_PATH)) {
  throw new Error('dist/data/note-registry.json is missing; production-like build must project NoteRegistry before Print Paper');
}
const noteRegistry = JSON.parse(await readFile(NOTE_REGISTRY_PATH, 'utf8'));
if (!(noteRegistry.routeCount > 0 && noteRegistry.noteCount > 0 && noteRegistry.routes && typeof noteRegistry.routes === 'object')) {
  throw new Error('NoteRegistry authority is empty or malformed');
}
const routeMap = new Map(BASE_ROUTES.map(([id, url]) => [
  url,
  [id, url, Array.isArray(noteRegistry.routes[url]?.notes) ? noteRegistry.routes[url].notes : []],
]));
for (const [url, entry] of Object.entries(noteRegistry.routes)) {
  const notes = Array.isArray(entry?.notes) ? entry.notes : [];
  if (!notes.length) throw new Error(`NoteRegistry route ${url} has no notes`);
  if (routeMap.has(url)) routeMap.get(url)[2] = notes;
  else routeMap.set(url, [routeId(url), url, notes]);
}
// Atlas coverage is independent of whether a route has registered publication notes.
for (const url of GILL_ATLAS_ROUTE_URLS) {
  if (!routeMap.has(url)) routeMap.set(url, [routeId(url), url, []]);
}
// Existing paper matrix: explicitly admit the linked-card family even if it
// has no NoteRegistry entries. Gill reference is already covered by the atlas.
const LINKED_CARD_ROUTES = new Set([
  '/articles/dzhon-gill-spravochnik/',
  '/articles/20-antisovetov-pastoru/',
]);
for (const url of LINKED_CARD_ROUTES) {
  if (!routeMap.has(url)) routeMap.set(url, [routeId(url), url, []]);
}
const ROUTES = [...routeMap.values()];


function pageMap(text) {
  const map = new Map();
  text.split('\f').forEach((page, index) => {
    for (const match of page.matchAll(/GBP_[A-Z0-9_]+/g)) map.set(match[0], index + 1);
  });
  return map;
}

await mkdir(OUT, { recursive: true });
await mkdir(MARKERS, { recursive: true });
await mkdir(NOTE_MARKERS, { recursive: true });
await mkdir(MUTATION, { recursive: true });
const { server, base, witness: distHttpWitness } = await servePrintDist({ ROOT, DIST });
const pinned = process.env.GB_PLAYWRIGHT_CHROMIUM || '/opt/pw-browsers/chromium';
const browser = await chromium.launch(existsSync(pinned) ? { executablePath: pinned } : {});
const report = {
  noteRegistry: { routeCount: noteRegistry.routeCount, noteCount: noteRegistry.noteCount },
  routes: [],
  mutationWitness: null,
  failures: [],
};
let mutationWitnessDone = false;
try {
  for (let routeIndex = 0; routeIndex < ROUTES.length; routeIndex += 1) {
    const [id, url, routeNotes = []] = ROUTES[routeIndex];
    const enforcePaginationMarkers = PAGINATION_ROUTE_URLS.has(url);
    const context = await browser.newContext({ viewport: { width: 1240, height: 900 } });
    const page = await context.newPage();
    await page.route(/gospod-bog\.ru|mc\.yandex/, (r) => r.abort());
    await page.goto(base + url, { waitUntil: 'networkidle' });
    if (routeNotes.length) {
      await page.waitForFunction(
        () => document.documentElement.hasAttribute('data-gb-reader-projection-ready'),
        null,
        { timeout: 4000 },
      ).catch(() => {});
    }
    const noteDom = routeNotes.length ? await page.evaluate((expected) => {
      const failures = [];
      const labels = [];
      let ttsExcluded = 0;
      for (const note of expected) {
        const marker = document.getElementById(note.refId)
          || document.querySelector(`.fn-marker[data-note-id="${note.id}"]`);
        const tip = document.getElementById(note.tipId);
        const endnote = document.getElementById(note.endnoteId);
        const label = marker?.getAttribute('aria-label') || '';
        labels.push(label);
        if (!marker) failures.push(`${note.id}: marker missing`);
        if (!tip) failures.push(`${note.id}: tooltip target missing`);
        if (!endnote) failures.push(`${note.id}: publication endnote missing`);
        if (marker && marker.getAttribute('aria-controls') !== note.tipId) failures.push(`${note.id}: aria-controls drift`);
        if (marker && marker.getAttribute('aria-describedby') !== note.endnoteId) failures.push(`${note.id}: aria-describedby drift`);
        if (!label || /^Показать сноску$/iu.test(label)) failures.push(`${note.id}: indistinguishable accessible name`);
        if (marker?.hasAttribute('data-no-speech') && tip?.hasAttribute('data-no-speech')) ttsExcluded += 1;
      }
      const section = document.querySelector('[data-note-registry-endnotes]');
      return {
        markerCount: document.querySelectorAll('.fn-marker[data-note-id]:not(.map-trigger)').length,
        endnoteCount: document.querySelectorAll('[data-note-registry-endnotes] li[data-note-id]').length,
        uniqueLabelCount: new Set(labels).size,
        printPolicy: section?.getAttribute('data-print-policy') || '',
        ttsExcluded,
        failures: failures.slice(0, 20),
      };
    }, routeNotes.map((note) => ({
      id: note.id,
      refId: note.refId,
      tipId: note.tipId,
      endnoteId: note.endnoteId,
    }))) : null;
    if (noteDom) {
      if (noteDom.markerCount !== routeNotes.length) report.failures.push(`${id}: NoteRegistry marker count ${noteDom.markerCount} != ${routeNotes.length}`);
      if (noteDom.endnoteCount !== routeNotes.length) report.failures.push(`${id}: NoteRegistry endnote count ${noteDom.endnoteCount} != ${routeNotes.length}`);
      if (noteDom.uniqueLabelCount !== routeNotes.length) report.failures.push(`${id}: footnote accessible names are not unique (${noteDom.uniqueLabelCount}/${routeNotes.length})`);
      if (noteDom.printPolicy !== 'include') report.failures.push(`${id}: publication endnotes lack data-print-policy=include`);
      if (noteDom.ttsExcluded !== routeNotes.length) report.failures.push(`${id}: TTS exclusion drift (${noteDom.ttsExcluded}/${routeNotes.length})`);
      if (noteDom.failures.length) report.failures.push(`${id}: NoteRegistry relation failures: ${JSON.stringify(noteDom.failures)}`);
    }

    await page.evaluate(() => {
      const root = document.querySelector('[data-reader-range], [data-reader-root] article.article-body, [data-gill-v16] article.article-body, article.article-body, article[data-pagefind-body], main article, article');
      if (!root) return;
      const rect = root.getBoundingClientRect();
      const absoluteTop = rect.top + window.scrollY;
      const target = absoluteTop + Math.min(Math.max(rect.height * 0.32, 500), Math.max(500, rect.height - window.innerHeight));
      window.scrollTo(0, Math.max(0, target));
    });
    await page.waitForTimeout(120);
    await page.evaluate(() => {
      for (const image of document.images) {
        image.loading = 'eager';
        image.fetchPriority = 'high';
      }
    });
    await page.emulateMedia({ media: 'print' });
    const imageReadiness = await page.evaluate(async () => {
      if (document.fonts?.ready) await document.fonts.ready;
      const localImages = [...document.images].filter((image) => {
        const source = image.currentSrc || image.src || '';
        if (!source) return false;
        try { return new URL(source, location.href).origin === location.origin || source.startsWith('data:'); }
        catch { return true; }
      });
      const timeout = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      await Promise.all(localImages.map(async (image) => {
        if (!image.complete) {
          await Promise.race([
            new Promise((resolve) => {
              image.addEventListener('load', resolve, { once: true });
              image.addEventListener('error', resolve, { once: true });
            }),
            timeout(8000),
          ]);
        }
        if (typeof image.decode === 'function') {
          await Promise.race([image.decode().catch(() => {}), timeout(4000)]);
        }
      }));
      const failures = localImages.filter((image) =>
        !image.complete || ((image.currentSrc || image.src) && image.naturalWidth === 0)
      ).map((image) => ({
        src: image.currentSrc || image.src,
        complete: image.complete,
        naturalWidth: image.naturalWidth,
        naturalHeight: image.naturalHeight,
      }));
      return { total: localImages.length, failures };
    });
    if (imageReadiness.failures.length) {
      throw new Error(`PRINT IMAGE READINESS failed: ${JSON.stringify(imageReadiness)}`);
    }
    await page.waitForTimeout(120);

    const setup = await page.evaluate(({ routeIndex, tailSelector }) => {
      const api = window.GBPrintPagination;
      if (!api || api.version !== 1) return { error: 'GBPrintPagination v1 missing' };
      const runtime = api.prepare();
      const root = document.querySelector('[data-reader-range], [data-reader-root] article.article-body, [data-gill-v16] article.article-body, article.article-body, article[data-pagefind-body], main article, article');
      if (!root) return { error: 'reader root missing', runtime };
      const scope = root.parentElement || document.body;
      const visible = (node) => {
        if (!node || !node.getBoundingClientRect) return false;
        const style = getComputedStyle(node);
        const rect = node.getBoundingClientRect();
        return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 8 && rect.height > 4;
      };
      const after = (node, reference) => {
        if (!node || !reference || node === reference || node.contains(reference) || reference.contains(node)) return false;
        return !!(reference.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING);
      };
      const allAtomic = [...scope.querySelectorAll('[data-print-flow="atomic"]')].filter((node) => {
        const parent = node.parentElement?.closest('[data-print-flow="atomic"]');
        return !parent && visible(node);
      });
      // In-flow sentinel markers, not absolutely positioned ones: sibling print
      // bridges pin nodes to `position: static !important` (faces) or attach
      // their own positioning, which defeats any injected host-positioning rule
      // by specificity and leaves absolute markers floating in the page fragment
      // instead of the component. A 4px in-flow line is always exactly where
      // it is inserted — the first/last content line of the component.
      const markerStyle = document.createElement('style');
      markerStyle.id = 'gb-print-pagination-audit-markers';
      markerStyle.textContent = `@media print {
        .gb-print-audit-marker {
          position: static !important;
          display: block !important;
          width: 100% !important;
          height: 4px !important;
          line-height: 4px !important;
          margin: 0 !important;
          padding: 0 !important;
          border: 0 !important;
          overflow: visible !important;
          white-space: nowrap !important;
          font: 4px/4px monospace !important;
          letter-spacing: 0 !important;
          color: #fff !important;
          background: transparent !important;
          text-shadow: none !important;
          pointer-events: none !important;
        }
        /* An audit marker must never steer the break it measures, but it must not
           be torn away from the content it sits on either: a 4px in-flow line that
           lands on the last line box of a sheet is clipped by the page box and the
           token disappears from the text layer, which reads as a lost marker
           (CI: single-article GBP_R4_K8_E, 15->0). Each keep marker therefore holds
           to its OWN side -- the keeper for --keep-source, the target for
           --keep-target -- and nothing is said about the gap between the two, so a
           pair that really splits is still measured as split. Atomic markers stay
           completely neutral: break-after:avoid on them dragged whole components
           onto a fresh page (baptist GBP_R3_A6). */
        .gb-print-audit-marker--keep-source {
          break-before: avoid !important;
          page-break-before: avoid !important;
        }
        .gb-print-audit-marker--keep-target {
          break-after: avoid !important;
          page-break-after: avoid !important;
        }
      }`;
      document.head.appendChild(markerStyle);

      function marker(text, kind, extraClass = '') {
        const span = document.createElement('span');
        span.className = `gb-print-audit-marker gb-print-audit-marker--${kind}` + (extraClass ? ` ${extraClass}` : '');
        span.setAttribute('aria-hidden', 'true');
        span.textContent = text;
        return span;
      }

      function hosts(node) {
        if (node.matches?.('.gb-print-closing-group')) {
          return { start: node.firstElementChild || node, end: node.lastElementChild || node };
        }
        if (node.matches?.('table')) {
          const cells = [...node.querySelectorAll('th,td')];
          if (cells.length) return { start: cells[0], end: cells[cells.length - 1] };
        }
        return { start: node, end: node };
      }

      function attach(node, token, kind, extraClass = '') {
        const pair = hosts(node);
        const host = kind === 'start' ? pair.start : pair.end;
        host.classList.add('gb-print-audit-host');
        if (kind === 'start') host.prepend(marker(token, kind, extraClass));
        else host.append(marker(token, kind, extraClass));
      }

      const atomic = allAtomic.map((node, index) => {
        const base = `GBP_R${routeIndex}_A${index}`;
        node.setAttribute('data-gb-audit-id', base);
        attach(node, `${base}_S`, 'start');
        attach(node, `${base}_E`, 'end');
        const rect = node.getBoundingClientRect();
        return {
          id: base,
          tag: node.tagName.toLowerCase(),
          className: typeof node.className === 'string' ? node.className.slice(0, 120) : '',
          text: String(node.textContent || '').replace(/\s+/g, ' ').trim().replace(/GBP_R\d+_[AK]\d+_[SE]/g, '').slice(0, 120),
          height: Math.round(rect.height),
          linkedCard: node.matches('.context-links > a[href],.context-links > .gill-linked-card,.series-card'),
          breakInside: getComputedStyle(node).breakInside
        };
      });

      function nextVisibleSibling(node) {
        let next = node.nextElementSibling;
        while (next && !visible(next)) next = next.nextElementSibling;
        return next;
      }

      function firstFollowingTail(node) {
        return [...scope.querySelectorAll('[data-print-tail]')].find((candidate) => visible(candidate) && after(candidate, node)) || null;
      }

      const keeperNodes = [...scope.querySelectorAll('[data-print-keep-next]')].filter(visible);
      const keepers = [];
      for (let index = 0; index < keeperNodes.length; index += 1) {
        const node = keeperNodes[index];
        let target = nextVisibleSibling(node);
        if (!target && node.getAttribute('data-print-keep-next') === 'tail') target = firstFollowingTail(node);
        if (!target) continue;
        const base = `GBP_R${routeIndex}_K${index}`;
        attach(node, `${base}_S`, 'end', 'gb-print-audit-marker--keep-source');
        attach(target, `${base}_E`, 'start', 'gb-print-audit-marker--keep-target');
        keepers.push({
          id: base,
          tag: node.tagName.toLowerCase(),
          className: typeof node.className === 'string' ? node.className.slice(0, 100) : '',
          text: String(node.textContent || '').replace(/\s+/g, ' ').trim().replace(/GBP_R\d+_[AK]\d+_[SE]/g, '').slice(0, 100),
          targetTag: target.tagName.toLowerCase(),
          targetClassName: typeof target.className === 'string' ? target.className.slice(0, 100) : '',
          targetText: String(target.textContent || '').replace(/\s+/g, ' ').trim().replace(/GBP_R\d+_[AK]\d+_[SE]/g, '').slice(0, 100),
          breakAfter: getComputedStyle(node).breakAfter
        });
      }
      const bodyBefore = getComputedStyle(document.body, '::before');
      const printBranding = {
        content: bodyBefore.content,
        display: bodyBefore.display,
        position: bodyBefore.position,
        borderBottomWidth: bodyBefore.borderBottomWidth,
        height: bodyBefore.height
      };
      const progressChrome = [...document.querySelectorAll('#reading-progress,.h-reading-progress')].map((node) => {
        const style = getComputedStyle(node);
        const rect = node.getBoundingClientRect();
        return {
          selector: node.id ? '#' + node.id : '.' + [...node.classList].join('.'),
          display: style.display,
          visibility: style.visibility,
          position: style.position,
          width: Math.round(rect.width),
          height: Math.round(rect.height),
          opacity: style.opacity
        };
      });
      const flipCards = [...scope.querySelectorAll('.flip-card,.heart-flip-card,.error-flip-card')].filter(visible).map((node) => {
        const inner = node.querySelector('.flip-card-inner,.heart-flip-inner,.error-flip-inner');
        const faces = [...node.querySelectorAll('.flip-card-front,.flip-card-back,.heart-flip-front,.heart-flip-back,.error-flip-front,.error-flip-back')];
        const snapshot = () => {
          const innerState = inner ? getComputedStyle(inner) : null;
          const faceStates = faces.map((face) => {
            const style = getComputedStyle(face);
            const rect = face.getBoundingClientRect();
            return {
              className: typeof face.className === 'string' ? face.className.slice(0, 120) : '',
              display: style.display,
              visibility: style.visibility,
              position: style.position,
              transform: style.transform,
              breakInside: style.breakInside,
              width: Math.round(rect.width),
              height: Math.round(rect.height)
            };
          });
          return {
            flipped: node.classList.contains('flipped'),
            innerPosition: innerState?.position || '',
            innerTransform: innerState?.transform || '',
            visibleFaces: faceStates.filter((face) => face.display !== 'none' && face.visibility !== 'hidden' && face.width > 8 && face.height > 4),
            faces: faceStates
          };
        };
        const initial = snapshot();
        const wasFlipped = node.classList.contains('flipped');
        node.classList.toggle('flipped', !wasFlipped);
        const toggled = snapshot();
        node.classList.toggle('flipped', wasFlipped);
        const style = getComputedStyle(node);
        return {
          className: typeof node.className === 'string' ? node.className.slice(0, 140) : '',
          flow: node.getAttribute('data-print-flow') || '',
          breakInside: style.breakInside,
          height: Math.round(node.getBoundingClientRect().height),
          measuredHeight: node.getBoundingClientRect().height,
          atomicLimit: runtime.atomicLimitPx,
          initial,
          toggled
        };
      });
      function terminalMasked(node) {
        let cursor = node;
        while (cursor) {
          if (cursor.hasAttribute && cursor.hasAttribute('data-print-terminal-follower')) return true;
          cursor = cursor.parentElement;
        }
        return false;
      }
      // A closing group pairs the last flow block with the authored tail
      // (Soli Deo Gloria, author card). The previous sibling must be a real
      // flow block and must not be nested in a heading: otherwise the group is
      // built inside <header class="atlas-head"> and prints the closing mark
      // ABOVE the block it is supposed to follow (Gill atlas, 6/6 routes).
      const closingGroups = [...scope.querySelectorAll('.gb-print-closing-group')].map((group) => {
        const first = group.firstElementChild;
        const last = group.lastElementChild;
        return {
          parent: group.parentElement ? group.parentElement.tagName.toLowerCase() + '.' + String(group.parentElement.className || '').split(/\s+/).filter(Boolean).slice(0, 2).join('.') : null,
          firstTag: first ? first.tagName.toLowerCase() : null,
          firstClassName: first && typeof first.className === 'string' ? first.className.slice(0, 100) : '',
          firstNestedInHeading: !!(first && first.closest('header,figcaption,summary,h1,h2,h3,h4,h5,h6')),
          firstIsLabel: !!(first && first.getAttribute('data-print-keep-next') === '1') || /kicker|label|eyebrow|overline|dateline/i.test(first && typeof first.className === 'string' ? first.className : ''),
          lastIsTail: !!(last && last.matches(tailSelector)),
          nested: !!group.parentElement?.closest('.gb-print-closing-group'),
        };
      });
      const badClosingGroups = closingGroups.filter((group) => group.nested || group.firstNestedInHeading || group.firstIsLabel || !group.lastIsTail);
      const accuracyCardPresent = !!scope.querySelector('.gb-accuracy-block');
      const accuracyTailGroup = closingGroups.some((group) =>
        /\bgb-accuracy-block\b/.test(group.firstClassName) && group.lastIsTail
      );
      const publicationTrailing = [
        ...document.querySelectorAll('.gb-accuracy-block, section.related-articles, cite, nav.breadcrumb')
      ].map((node) => ({
        selector: node.tagName.toLowerCase() + '.' + String(node.className || '').split(/\s+/).filter(Boolean).slice(0, 2).join('.'),
        text: String(node.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 90),
        follower: node.hasAttribute('data-print-terminal-follower'),
        masked: terminalMasked(node)
      }));
      return { runtime, atomic, keepers, printBranding, progressChrome, flipCards, publicationTrailing, closingGroups, badClosingGroups, accuracyCardPresent, accuracyTailGroup };
    }, { routeIndex, tailSelector: TAIL_SELECTOR_FOR_AUDIT });

    if (setup.error) {
      report.failures.push(`${id}: ${setup.error}`);
      report.routes.push({ id, url, setup });
      await context.close();
      continue;
    }
    if (!setup.atomic.length) report.failures.push(`${id}: runtime classified no atomic components`);
    const badComputed = setup.atomic.filter((item) => !String(item.breakInside).includes('avoid'));
    if (badComputed.length) report.failures.push(`${id}: atomic computed style is not avoid-page: ${JSON.stringify(badComputed.slice(0, 4))}`);
    const badKeep = setup.keepers.filter((item) => !String(item.breakAfter).includes('avoid'));
    if (badKeep.length) report.failures.push(`${id}: keep-with-next computed style is not avoid-page: ${JSON.stringify(badKeep.slice(0, 4))}`);
    if (setup.badClosingGroups?.length) report.failures.push(`${id}: invalid closing group (nested, label/heading pair, or missing terminal tail): ${JSON.stringify(setup.badClosingGroups.slice(0, 4))}`);
    if (id === 'single-article' && setup.accuracyCardPresent && !setup.accuracyTailGroup) {
      report.failures.push(`${id}: feedback card was not paired with the terminal SDG block`);
    }
    const brandingContent = String(setup.printBranding?.content || '');
    if (!brandingContent.includes('ГОСПОДЬ БОГ') || setup.printBranding?.display === 'none' || setup.printBranding?.position !== 'static') {
      report.failures.push(`${id}: legitimate print branding was lost: ${JSON.stringify(setup.printBranding)}`);
    }
    const visibleProgress = (setup.progressChrome || []).filter((item) => item.display !== 'none' && item.visibility !== 'hidden' && item.opacity !== '0' && item.width > 0 && item.height > 0);
    if (visibleProgress.length) report.failures.push(`${id}: screen progress chrome remains printable: ${JSON.stringify(visibleProgress)}`);
    // GBS-PRINT-TERMINAL-REGION-HIDES-CONTENT: publication trailing blocks
    // (accuracy contact, related reading, epigraph cite, app breadcrumb) must
    // never be sealed by the terminal follower mask — they are reader content
    // on paper (the /about/ real-PDF witness of the 2026-10-29 refresh).
    const maskedPublication = (setup.publicationTrailing || []).filter((item) => item.masked || item.follower);
    if (maskedPublication.length) report.failures.push(`${id}: publication trailing block hidden by terminal mask: ${JSON.stringify(maskedPublication.slice(0, 6))}`);
    if (id === 'gill-part1' && !(setup.flipCards || []).length) report.failures.push(`${id}: reversible-card fixture missing`);
    const badCards = (setup.flipCards || []).filter((item) => {
      const modes = [item.initial, item.toggled];
      const oversized=item.measuredHeight>item.atomicLimit;
      // A card taller than the printable budget cannot be atomic as a whole:
      // forcing that tears an individual face. The card stays splittable, which
      // carries `auto` on the ROOT only, while each FACE keeps its own
      // `avoid` (asserted below) so a break can only happen BETWEEN faces.
      // Both faces must print, static and untransformed.
      return !Number.isFinite(item.measuredHeight)||!Number.isFinite(item.atomicLimit)
        || item.flow !== (oversized?'splittable':'atomic')
        // `splittable` never lifts atomicity on a card (it is scoped to
        // non-card flows), so the root keeps `avoid` in both branches. The
        // faces carry their own guard below; the card may break only between
        // them.
        || !String(item.breakInside).includes('avoid')
        || modes.some((mode) => mode.innerPosition !== 'static'
          || mode.innerTransform !== 'none'
          || mode.visibleFaces.length !== 2
          || mode.visibleFaces.some((face) => face.position !== 'static' || face.transform !== 'none'
            || !String(face.breakInside).includes('avoid')));
    });
    if (badCards.length) report.failures.push(`${id}: reversible-card print flow is not atomic/single-face: ${JSON.stringify(badCards.slice(0, 4))}`);

    const printNoteState = routeNotes.length ? await page.evaluate((expected) => {
      const failures = [];
      const normalize = (value) => String(value || '').normalize('NFKC').toLocaleLowerCase('ru-RU').replace(/\u00ad/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/\s+/g, ' ').trim();
      for (const note of expected) {
        const item = document.querySelector(`[data-note-registry-endnotes] li[data-note-id="${note.id}"]`);
        const content = item?.querySelector('.gb-note-endnotes__content');
        const style = item ? getComputedStyle(item) : null;
        const contentStyle = content ? getComputedStyle(content) : null;
        const rect = item?.getBoundingClientRect();
        const contentRect = content?.getBoundingClientRect();
        if (!item) failures.push(`${note.id}: endnote missing in print DOM`);
        else if (!style || style.display === 'none' || style.visibility === 'hidden' || !rect || rect.width <= 8 || rect.height <= 4) {
          failures.push(`${note.id}: endnote hidden in print media (${style?.display || 'missing'}/${style?.visibility || 'missing'})`);
        } else if (!content || !contentStyle || contentStyle.display === 'none' || contentStyle.visibility === 'hidden' || !contentRect || contentRect.width <= 8 || contentRect.height <= 0) {
          failures.push(`${note.id}: canonical note body hidden in print media`);
        } else if (normalize(content.textContent) !== normalize(note.text)) {
          failures.push(`${note.id}: canonical note body text drift`);
        }
      }
      return { visible: expected.length - failures.length, total: expected.length, failures: failures.slice(0, 20) };
    }, routeNotes.map((note) => ({ id: note.id, text: note.text }))) : null;
    if (printNoteState?.failures.length) {
      report.failures.push(`${id}: physical print DOM lost publication notes: ${JSON.stringify(printNoteState.failures)}`);
    }

    const markerPdf = join(MARKERS, `${id}.pdf`);
    const markerTxt = join(MARKERS, `${id}.txt`);
    await page.pdf({ path: markerPdf, format: 'A4', printBackground: true, preferCSSPageSize: true });
    execFileSync('pdftotext', ['-layout', markerPdf, markerTxt]);
    const pages = pageMap(await readFile(markerTxt, 'utf8'));
    const atomicSplits = [];
    const atomicMissing = [];
    for (const item of setup.atomic) {
      const start = pages.get(`${item.id}_S`);
      const end = pages.get(`${item.id}_E`);
      if (!start || !end) atomicMissing.push({ ...item, start: start || 0, end: end || 0 });
      else if (start !== end) atomicSplits.push({ ...item, start, end });
    }
    const pairSplits = [];
    const pairMissing = [];
    for (const item of setup.keepers) {
      const source = pages.get(`${item.id}_S`);
      const target = pages.get(`${item.id}_E`);
      if (!source || !target) pairMissing.push({ ...item, source: source || 0, target: target || 0 });
      else if (source !== target) pairSplits.push({ ...item, source, target });
    }
    if (LINKED_CARD_ROUTES.has(url)) {
      const linkedAtomics = setup.atomic.filter(item => item.linkedCard);
      if (!linkedAtomics.length) report.failures.push(`${id}: linked cards not classified as print atomics`);
      const linkedFailures = [...atomicMissing, ...atomicSplits].filter(item => item.linkedCard);
      if (linkedFailures.length) report.failures.push(`${id}: ${linkedFailures.length} related cards missing or split physical markers`);
    }
    if (enforcePaginationMarkers && atomicMissing.length) report.failures.push(`${id}: ${atomicMissing.length} atomic PDF markers missing`);
    if (enforcePaginationMarkers && atomicSplits.length) report.failures.push(`${id}: ${atomicSplits.length} atomic components split across pages`);
    if (enforcePaginationMarkers && pairMissing.length) report.failures.push(`${id}: ${pairMissing.length} keep-pair PDF markers missing ${pairMissing.map((row) => `${row.id}(${row.tag}->${row.targetTag},${row.source}->${row.target})`).join(' ')}`);
    if (enforcePaginationMarkers && pairSplits.length) report.failures.push(`${id}: ${pairSplits.length} keep-with-next pairs split across pages ${pairSplits.map((row) => `${row.id}(${row.tag}->${row.targetTag},${row.source}->${row.target})`).join(' ')}`);

    await page.evaluate(() => {
      document.querySelectorAll('.gb-print-audit-marker').forEach((node) => node.remove());
      document.querySelectorAll('[data-gb-audit-id]').forEach((node) => node.removeAttribute('data-gb-audit-id'));
      document.querySelectorAll('.gb-print-audit-host').forEach((node) => node.classList.remove('gb-print-audit-host'));
      document.getElementById('gb-print-pagination-audit-markers')?.remove();
    });
    const cleanPdf = join(OUT, `${id}.pdf`);
    const cleanTxt = join(OUT, `${id}.txt`);
    await page.pdf({ path: cleanPdf, format: 'A4', printBackground: true, preferCSSPageSize: true });
    execFileSync('pdftotext', ['-layout', cleanPdf, cleanTxt]);
    const cleanPdfText = await readFile(cleanTxt, 'utf8');
    const cleanPaper = paperFormatWitness(cleanPdf, 'A4');
    if (cleanPaper.failures.length) report.failures.push(`${id}: physical A4 page-size witness failed: ${JSON.stringify(cleanPaper.failures.slice(0, 12))}`);
    const hermHeader = id === 'single-article' ? hermHeaderWitness(cleanPdfText, HERM_HEADER_EXPECTED) : null;
    if (hermHeader?.failures.length) report.failures.push(`${id}: HERM-PAPER-CHROME: ${hermHeader.failures.join(', ')}`);
    const gillAtlas = gillAtlasTextWitness(cleanPdfText, url);
    if (gillAtlas?.failures.length) report.failures.push(`${id}: GILL-ATLAS-PAPER: ${gillAtlas.failures.join(', ')}`);
    const textProbeMissingNotes = missingPublicationNotes(cleanPdfText, routeNotes);

    const noteTokens = routeNotes.map((note, index) => ({
      id: note.id,
      token: `GBNOTE_R${routeIndex}_N${index}`,
    }));
    let missingNotes = [];
    if (noteTokens.length) {
      const tokenInstall = await page.evaluate((entries) => {
        const missing = [];
        for (const entry of entries) {
          const content = document.querySelector(`[data-note-registry-endnotes] li[data-note-id="${entry.id}"] .gb-note-endnotes__content`);
          if (!content) { missing.push(entry.id); continue; }
          const token = document.createElement('span');
          token.className = 'gb-note-print-audit-token';
          token.setAttribute('aria-hidden', 'true');
          token.style.cssText = 'font:4px/4px monospace!important;color:#fff!important;white-space:nowrap!important;';
          token.textContent = ` ${entry.token} `;
          content.append(token);
        }
        return missing;
      }, noteTokens);
      if (tokenInstall.length) report.failures.push(`${id}: could not install physical note-body witnesses: ${JSON.stringify(tokenInstall.slice(0, 8))}`);
      const notePdf = join(NOTE_MARKERS, `${id}.pdf`);
      const noteTxt = join(NOTE_MARKERS, `${id}.txt`);
      await page.pdf({ path: notePdf, format: 'A4', printBackground: true, preferCSSPageSize: true });
      execFileSync('pdftotext', ['-layout', notePdf, noteTxt]);
      const notePdfText = await readFile(noteTxt, 'utf8');
      missingNotes = routeNotes.filter((note, index) => !notePdfText.includes(noteTokens[index].token));
      if (missingNotes.length) {
        report.failures.push(`${id}: physical PDF missing ${missingNotes.length}/${routeNotes.length} canonical note-body witnesses: ${JSON.stringify(missingNotes.slice(0, 8).map((note) => note.id))}`);
      }
    }

    if (routeNotes.length && !mutationWitnessDone) {
      const mutationNote = selectMutationNote(routeNotes);
      const mutationIndex = mutationNote ? routeNotes.findIndex((note) => note.id === mutationNote.id) : -1;
      const mutationToken = mutationIndex >= 0 ? noteTokens[mutationIndex]?.token : '';
      const mutationApplied = mutationNote ? await page.evaluate((noteId) => {
        const item = document.querySelector(`[data-note-registry-endnotes] li[data-note-id="${noteId}"]`);
        if (!item) return false;
        item.dataset.gbNotePrintMutation = 'hidden';
        item.style.setProperty('display', 'none', 'important');
        return true;
      }, mutationNote.id) : false;
      if (!mutationApplied || !mutationNote || !mutationToken) {
        report.failures.push(`${id}: could not install publication-note mutation witness`);
      } else {
        const mutationPdf = join(MUTATION, `${id}-missing-note.pdf`);
        const mutationTxt = join(MUTATION, `${id}-missing-note.txt`);
        await page.pdf({ path: mutationPdf, format: 'A4', printBackground: true, preferCSSPageSize: true });
        execFileSync('pdftotext', ['-layout', mutationPdf, mutationTxt]);
        const mutationText = await readFile(mutationTxt, 'utf8');
        const missingTokenIds = noteTokens.filter((entry) => !mutationText.includes(entry.token)).map((entry) => entry.id);
        const rejected = !mutationText.includes(mutationToken)
          && noteTokens.filter((entry) => entry.id !== mutationNote.id).every((entry) => mutationText.includes(entry.token));
        report.mutationWitness = {
          route: url,
          noteId: mutationNote.id,
          rejected,
          missingNoteIds: missingTokenIds,
          pdf: `mutation/${id}-missing-note.pdf`,
        };
        if (!rejected) report.failures.push(`${id}: physical note-removal mutation was not rejected atomically`);
        await page.evaluate((noteId) => {
          const item = document.querySelector(`[data-note-registry-endnotes] li[data-note-id="${noteId}"]`);
          if (!item) return;
          item.style.removeProperty('display');
          delete item.dataset.gbNotePrintMutation;
        }, mutationNote.id);
        mutationWitnessDone = true;
      }
    }
    await page.evaluate(() => document.querySelectorAll('.gb-note-print-audit-token').forEach((node) => node.remove()));

    report.routes.push({
      id, url,
      runtime: setup.runtime,
      atomicCount: setup.atomic.length,
      keepNextCount: setup.keepers.length,
      printBranding: setup.printBranding,
      progressChrome: setup.progressChrome,
      flipCards: setup.flipCards,
      noteCount: routeNotes.length,
      noteDom,
      printNoteState,
      missingPublicationNoteIds: missingNotes.map((note) => note.id),
      hermHeader,
      cleanPaper,
      gillAtlas,
      textProbeMissingPublicationNoteIds: textProbeMissingNotes.map((note) => note.id),
      paginationAuthority: enforcePaginationMarkers,
      noteMarkerPdf: routeNotes.length ? `note-markers/${id}.pdf` : null,
      markerPdf: `markers/${id}.pdf`,
      cleanPdf: `${id}.pdf`,
      atomicMissing: atomicMissing.slice(0, 12),
      atomicSplits: atomicSplits.slice(0, 12),
      pairMissing: pairMissing.slice(0, 12),
      pairSplits: pairSplits.slice(0, 12)
    });
    await context.close();
  }
  // Real default-media PDFs: no emulateMedia('print') or CSS-size override.
  // The physical dimensions are the independent authority, not page.pdf's label.
  report.paperFormats = [];
  const formatDir = join(OUT, 'paper-formats');
  await mkdir(formatDir, { recursive: true });
  // nativeCompleteness writes its own native/preflight pair per case. Those are
  // witnesses, not paper samples: `--require-paper-formats` counts exactly the
  // format files in formatDir, and dropping the pairs in there made Step 17
  // read 20 instead of 12.
  const completenessDir = join(OUT, 'native-completeness');
  await mkdir(completenessDir, { recursive: true });
  for (const format of ['A4', 'Letter']) {
    for (const javaScriptEnabled of [true, false]) {
      const name = `herm-${format.toLowerCase()}-${javaScriptEnabled ? 'js' : 'nojs'}`;
      const context = await browser.newContext({
        viewport: { width: 1240, height: 900 }, javaScriptEnabled, serviceWorkers: 'block'
      });
      try {
        const page = await context.newPage();
        await page.route('**/*', r => r.request().url().startsWith(base + '/') ? r.continue() : r.abort());
        const url = BASE_ROUTES.find(([id]) => id === 'single-article')[1];
        const response = await page.goto(base + url, { waitUntil: 'load' });
        if (response?.status() !== 200) throw new Error('Herm route not served');
        const fallbackMenu = page.locator('[data-gb-site-menu-nojs]');
        const fallbackLinks = ['/#publikacii', '/#razbor', '/biografii/', '/articles/', '/app/', '/about/'];
        if (!javaScriptEnabled) {
          const actual = await fallbackMenu.locator('a').evaluateAll(links => links.map(a => a.getAttribute('href')));
          if (!(await fallbackMenu.isVisible()) || JSON.stringify(actual) !== JSON.stringify(fallbackLinks))
            throw new Error('No-JS screen navigation must retain all six canonical links');
        }
        await page.evaluate(async () => { await document.fonts?.ready; });
        if (javaScriptEnabled) {
          await page.waitForFunction(() => window.GBPrintPagination?.geometryVersion === 3);
          await page.evaluate(() => {
            const media = matchMedia('print');
            window.__gbPaperFormatWitness = null;
            const capture = event => {
              if (event.matches) window.__gbPaperFormatWitness = window.GBPrintPagination.getReport()?.paperGeometry || null;
            };
            if (media.addEventListener) media.addEventListener('change', capture);
            else media.addListener(capture);
          });
        }
        const pdf = join(formatDir, name + '.pdf');
        const txt = join(formatDir, name + '.txt');
        await page.pdf({ path: pdf, format, printBackground: true, preferCSSPageSize: true });
        execFileSync('pdftotext', ['-layout', pdf, txt]);
        const paper = paperFormatWitness(pdf, format);
        const pdfText = await readFile(txt, 'utf8');
        const header = hermHeaderWitness(pdfText, HERM_HEADER_EXPECTED);
        // The publications fragment is also a legitimate breadcrumb; do not ban it.
        // Inspect physical first-page annotations, not just computed print CSS.
        const menuOnlyLinks = new Set(fallbackLinks.slice(1));
        const uriTable = execFileSync('pdfinfo', ['-url', pdf], { encoding: 'utf8', env: { ...process.env, LC_ALL: 'C' }, maxBuffer: 8 * 1024 * 1024 });
        const leakedMenuLinks = uriTable.split('\n').flatMap(line => {
          const match = line.match(/^\s*1\s+Annotation\s+(\S+)\s*$/);
          if (!match) return [];
          const uri = new URL(match[1]);
          const target = uri.pathname + uri.hash;
          return uri.origin === new URL(base).origin && menuOnlyLinks.has(target) ? [target] : [];
        });
        if (leakedMenuLinks.length) report.failures.push(`${name}: screen-only navigation leaked into physical PDF: ${leakedMenuLinks.join(', ')}`);
        const pdfPages = pdfText.split('\f');
        while (pdfPages.length && !pdfPages[pdfPages.length - 1].trim()) pdfPages.pop();
        const finalPageText = pdfPages.at(-1) || '';
        const normalizedFinalPage = normalizePdfText(finalPageText);
        const requiredTerminalLabels = [
          'Нашли неточность?',
          'Богословскую или техническую',
          'Email',
          'Telegram',
          'Soli Deo Gloria'
        ];
        const missingTerminalLabels = requiredTerminalLabels.filter((label) =>
          !normalizedFinalPage.includes(normalizePdfText(label))
        );
        const terminalGroupTogether = missingTerminalLabels.length === 0;
        const runtime = javaScriptEnabled ? await page.evaluate(() => window.__gbPaperFormatWitness) : null;
        // Native beforeprint can precede the print-media viewport. Its A4
        // fallback is intentional: changing geometry after page counting can
        // truncate the PDF. Physical paper dimensions are checked separately.
        const expectedMm = format === 'A4' ? 269 : 251.4;
        // Two A4 shapes are legitimate. A native run still classifies from the
        // A4 fallback (beforeprint precedes the print-media viewport), while a
        // print-media pass re-measures the real 14mm CSS margins. Pinning A4 to
        // the fallback alone failed herm-a4-js even though the page was correct;
        // the Letter check still rejects the fallback, which is the real defect
        // it was written for (269mm measured on US Letter paper).
        const a4Source = runtime?.source === 'a4-fallback' || runtime?.source === 'print-media-14mm-css-margins';
        const runtimeOk = !javaScriptEnabled
          || (format === 'A4'
            ? (a4Source && Math.abs(runtime.contentMm - expectedMm) < 0.01)
            : (runtime?.source === 'print-media-14mm-css-margins' && Math.abs(runtime.contentMm - expectedMm) < 0.01));
        await page.waitForFunction(() => !matchMedia('print').matches
          && !document.querySelector('[data-gb-print-monolith]')
          && !document.documentElement.hasAttribute('data-gb-print-geometry-ready'));
        report.paperFormats.push({
          name, paper, header, runtime, runtimeOk, terminalGroupTogether, leakedMenuLinks,
          missingTerminalLabels, finalPage: pdfPages.length,
          pdf: 'paper-formats/' + name + '.pdf'
        });
        if (paper.failures.length || header.failures.length || !runtimeOk)
          report.failures.push(`${name}: physical format/header/runtime witness failed`);
        if (!terminalGroupTogether)
          report.failures.push(`${name}: final page does not contain the complete feedback card and terminal SDG block; missing: ${missingTerminalLabels.join(', ')}`);
      } catch (error) {
        report.failures.push(`${name}: ${String(error)}`);
      } finally {
        await context.close();
      }
    }
  }
  // Native print must not silently lose article tails after Blink counts pages.
  // Compare against a same-build, same-engine preflight, not a stale baseline.
  // The threshold is a loss detector, not a proof that every word survived.
  report.nativeCompleteness = [];
  const nativeCases = [
    ['kod-mobile', '/articles/kod-da-vinchi/', 390, 'A4', '© 2026'],
    ['gill-tablet', '/articles/dzhon-gill-chast-2-uchenyi/', 688, 'A4', 'Перевод редакции'],
    ['pastor-desktop', '/articles/20-antisovetov-pastoru/', 1440, 'A4', 'Email'],
    ['herm-letter', '/articles/hermenevticheskaya-otsenka-hristotsentrichnoy-germenevtiki/', 1240, 'Letter', 'Email'],
  ];
  for (const [name, url, width, format, tail] of nativeCases) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, serviceWorkers: 'block' });
    try {
      const render = async (emulated) => {
        const page = await context.newPage();
        await page.route('**/*', r => r.request().url().startsWith(base + '/') ? r.continue() : r.abort());
        const response = await page.goto(base + url, { waitUntil: 'load' });
        if (response?.status() !== 200) throw new Error('route not served');
        await page.evaluate(async () => { await document.fonts?.ready; });
        await page.waitForFunction(() => window.GBPrintPagination?.geometryVersion === 3);
        if (emulated) await page.emulateMedia({ media: 'print' });
        const pdf = join(completenessDir, `${name}-${emulated ? 'preflight' : 'native'}.pdf`);
        await page.pdf({ path: pdf, format, printBackground: true, preferCSSPageSize: true });
        const text = execFileSync('pdftotext', ['-layout', pdf, '-'], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
        await page.close();
        return { pdf, text, words: text.trim().split(/\s+/u).length };
      };
      const native = await render(false), reference = await render(true);
      const ratio = native.words / reference.words;
      // A high ratio can mask a lost small final page. Require the shared final
      // inscription too whenever the same-build print preflight contains it.
      const finalInscription = 'SOLI DEO GLORIA';
      const inscriptionPresent = !reference.text.toUpperCase().includes(finalInscription)
        || native.text.toUpperCase().includes(finalInscription);
      const passed = ratio >= 0.99 && native.text.includes(tail) && inscriptionPresent;
      report.nativeCompleteness.push({ name, nativeWords: native.words, referenceWords: reference.words, ratio, tail, inscriptionPresent, passed });
      if (!passed) report.failures.push(`${name}: native print lost content compared with preflight (ratio ${ratio.toFixed(4)}, tail ${native.text.includes(tail)}, final inscription ${inscriptionPresent})`);
    } catch (error) {
      report.failures.push(`${name}: native print completeness: ${String(error)}`);
    } finally {
      await context.close();
    }
  }
  // Protected Nagornaya: clean physical PDFs for the existing raster/semantic gate.
  report.nagornayaFormats = [];
  report.nagornayaOverlayPrint = [];
  const ngOverlayDir = join(OUT, 'nagornaya-open-overlays');
  await mkdir(ngOverlayDir, { recursive: true });
  for (const format of ['A4', 'Letter']) {
    for (const javaScriptEnabled of [true, false]) {
      for (const width of [390, 1240]) {
        const name = `nagornaya-${format.toLowerCase()}-${javaScriptEnabled ? 'js' : 'nojs'}-${width}`;
        const context = await browser.newContext({
          viewport: { width, height: 900 }, javaScriptEnabled, serviceWorkers: 'block'
        });
        try {
          const page = await context.newPage();
          await page.route('**/*', r => r.request().url().startsWith(base + '/') ? r.continue() : r.abort());
          const response = await page.goto(base + '/nagornaya/chast-1/', { waitUntil: 'load' });
          if (response?.status() !== 200) throw new Error('Nagornaya route not served');
          const source = await page.evaluate(async () => {
            await document.fonts?.ready;
            const matrix = document.querySelector('#nagornaya-matthew-luke-observation-matrix');
            const group = document.querySelector('[data-ng-print-heading-group]');
            return { cells: matrix?.querySelectorAll('tbody td').length, marked: !!group?.querySelector('h2[id]') };
          });
          if (source.cells !== 16 || !source.marked) throw new Error('Nagornaya source contract drift');
          const pdf = join(formatDir, name + '.pdf');
          await page.pdf({ path: pdf, format, printBackground: true, preferCSSPageSize: true });
          const paper = paperFormatWitness(pdf, format);
          // One physical Letter/mobile baseline is sufficient for the two
          // previously untracked locks. Never add these PDFs to format inventory.
          if (format === 'Letter' && javaScriptEnabled && width === 390) {
            const baselineText = execFileSync('pdftotext', ['-enc', 'UTF-8', '-layout', pdf, '-']);
            const state = (owner, opener) => page.evaluate(({ owner, opener }) => ({
              owners: window.OverlayRuntime?.snapshot().map(layer => layer.ownerId) || [],
              sources: Object.keys(window.SiteUtils?._scrollLockSources || {}).sort(),
              root: document.documentElement.getAttribute('data-scroll-locked'),
              position: getComputedStyle(document.body).position,
              expanded: document.querySelector(opener).getAttribute('aria-expanded'),
              ownerOpen: window.OverlayRuntime?.isOpen(owner) === true
            }), { owner, opener });
            for (const [owner, opener] of [['nagornaya-btoc', '#barSectionBtn'], ['nagornaya-menu', '#menuBtn']]) {
              await page.locator(opener).click();
              await page.waitForFunction(owner => window.OverlayRuntime?.isOpen(owner) &&
                document.documentElement.getAttribute('data-scroll-locked') === '1', owner);
              const before = await state(owner, opener);
              if (!before.ownerOpen || before.owners.length !== 1 || before.owners[0] !== owner ||
                  before.sources.length !== 1 || before.sources[0] !== 'overlay:' + owner ||
                  before.position !== 'fixed' || before.expanded !== 'true')
                throw new Error('Nagornaya overlay owner mismatch: ' + JSON.stringify(before));
              const lockedPdf = join(ngOverlayDir, owner + '.pdf');
              await page.pdf({ path: lockedPdf, format, printBackground: true, preferCSSPageSize: true });
              const lockedText = execFileSync('pdftotext', ['-enc', 'UTF-8', '-layout', lockedPdf, '-']);
              const after = await state(owner, opener);
              const sameText = baselineText.equals(lockedText);
              const sameState = JSON.stringify(before) === JSON.stringify(after);
              const lockedPaper = paperFormatWitness(lockedPdf, format);
              report.nagornayaOverlayPrint.push({ owner, sameText, sameState, before, after, paper: lockedPaper });
              if (!sameText || !sameState || lockedPaper.failures.length || lockedPaper.total !== paper.total)
                report.failures.push('Nagornaya open overlay print changed text, state or physical format: ' + owner);
              await page.keyboard.press('Escape');
              await page.waitForFunction(({owner,opener}) => !window.OverlayRuntime.isOpen(owner) &&
                !document.documentElement.hasAttribute('data-scroll-locked') &&
                document.querySelector(opener).getAttribute('aria-expanded') === 'false' &&
                document.activeElement === document.querySelector(opener), { owner, opener });
            }
          }
          // Inspect the actual owner after the physical PDF was generated.
          // No injected CSS and no screen/print emulation before PDF capture.
          await page.emulateMedia({ media: 'print' });
          const chrome = await page.evaluate(() => {
            const candidates = [...document.body.children].filter(el => el.matches(
              'header.fixed,aside.fixed,.skip-link,.nag-project-nav,#mobileMenu,#bottomBar,#btocOverlay,#gb-sw-toast,#nag-fn-popup,.gb-mobile-fallback-controls,.gb-anchor-copy-toast,[role="region"]:has(> #read-progress)'));
            const visible = candidates.filter(el => getComputedStyle(el).display !== 'none')
              .map(el => el.id || el.tagName + '.' + el.className);
            return { count: candidates.length, visible,
              mainVisible: document.querySelector('#main-content').getClientRects().length > 0 };
          });
          if (chrome.count < 5 || chrome.visible.length || !chrome.mainVisible)
            report.failures.push(name + ': screen chrome leaked into print ' + JSON.stringify(chrome));
          report.nagornayaFormats.push({name, source, paper, chrome, pdf: 'paper-formats/' + name + '.pdf'});
          if (paper.failures.length) report.failures.push(name + ': physical format witness failed');
        } catch (error) {
          report.failures.push(name + ': ' + String(error));
        } finally {
          await context.close();
        }
      }
    }
  }
  if (report.nagornayaFormats.length !== 8) report.failures.push('Nagornaya physical matrix incomplete');
  if (report.nagornayaOverlayPrint.length !== 2) report.failures.push('Nagornaya overlay physical matrix incomplete');

  // Existing Print Paper owner: the real Gill route, normal and deliberately
  // oversized linked card. Inspect actual PDF URI rectangles, not CSS alone.
  const gillUriDir=join(OUT,'gill-linked-card-uri');
  await mkdir(gillUriDir,{recursive:true});
  report.gillLinkedCardUri=[];
  const uriPython=process.env.GB_PRINT_URI_PYTHON||'python3';
  const uriScript=join(ROOT,'scripts/lib/print-uri-geometry.py');
  execFileSync(uriPython,[uriScript,'--self-test'],{stdio:'inherit'});
  const gillTargets=['dzhon-gill-istoricheskiy-kontekst','dzhon-gill-chast-1-chelovek',
    'dzhon-gill-chast-2-uchenyi','dzhon-gill-chast-4-ekzeget','dzhon-gill-chast-3-nasledie']
    .map(slug=>base+'/articles/'+slug+'/');
  const gillMarkers=Array.from({length:60},(_,i)=>'GILLSTRESS'+String(i+1).padStart(3,'0'));
  const gillSentence='A plain numbered paper witness preserves the exact inserted paragraph.';
  const gillRoute=base+'/articles/dzhon-gill-spravochnik/';
  const openGillPage=async(context,errors,expectDesktop)=>{
    const page=await context.newPage();
    page.on('pageerror',error=>errors.push(String(error)));
    await page.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort());
    const response=await page.goto(gillRoute,{waitUntil:'load'});
    if(response?.status()!==200)throw Error('Gill route not served');
    if(expectDesktop)await page.waitForFunction(()=>document.body.classList.contains('np-w57-ready')&&
      window.__NP_UNIVERSAL_PREVIEW__?.ready&&window.__NP_W57_ANNOTATIONS__?.ready);
    await page.evaluate(async()=>{await document.fonts?.ready;});
    if(page.url()!==gillRoute||
      await page.evaluate(()=>document.body.classList.contains('np-w57-ready'))!==expectDesktop)
      throw Error('Gill unexpected reader route or presentation');
    return page;
  };
  const requireGillCards=async page=>{
    const cards=page.locator('article.article-body .context-links');
    if(await cards.count()!==1)throw Error('Gill linked-card source missing or ambiguous');
    const actual=await cards.locator('a[href]').evaluateAll(links=>links.map(link=>link.href));
    if(JSON.stringify(actual)!==JSON.stringify(gillTargets))throw Error('Gill authored target inventory changed');
    return cards;
  };
  for(const javaScriptEnabled of [true,false]){
    let normalTargets=null;
    for(const stress of [false,true]){
      const name='gill-linked-'+(javaScriptEnabled?'js':'nojs')+'-'+(stress?'stress':'normal');
      const context=await browser.newContext({viewport:{width:1240,height:900},javaScriptEnabled,serviceWorkers:'block'});
      try {
        const errors=[];
        const page=await openGillPage(context,errors,javaScriptEnabled);
        const cards=await requireGillCards(page);
        // Full names must retain the authored description although only the
        // short title is a physical link annotation. Screen hit area remains
        // the entire card at both common responsive widths.
        if(!stress){
          const expectedNames=[
            'Исторический контекст Диссентеры, Саутварк, Козий двор (Goat’s Yard), Картер-Лейн и книги.',
            'Часть I: Человек Детство, обращение, семья и Декларация.',
            'Часть II: Учёный Экзегеза, раввинистика, Троица и Свод богословия.',
            'Часть III: Экзегет Экзегеза семи спорных текстов, полемика с Уитби, провозглашение против предложения, отвержение и долг веры.',
            'Часть IV: Наследие Уэсли, гиперкальвинизм, Америка, ислам, Рим и Сперджен.'
          ];
          // Cold entry per width: the Reader intentionally reloads when
          // crossing its desktop threshold. Do not race a discarded document
          // or disable the desktop pilot to make the screen witness pass.
          for(const width of [390,1280]){
            const screenContext=await browser.newContext({viewport:{width,height:900},javaScriptEnabled,serviceWorkers:'block'});
            try{
              const screenPage=await openGillPage(screenContext,errors,javaScriptEnabled&&width===1280);
              const screenCards=await requireGillCards(screenPage);
              for(let i=0;i<expectedNames.length;i++){
                const link=screenCards.getByRole('link',{name:expectedNames[i],exact:true});
                if(await link.count()!==1)throw Error('Gill card accessible name changed: '+i);
                await link.evaluate(a=>a.closest('.gill-linked-card')?.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'}));
                // Use the physical card, not the link box, to sample margins
                // and description. No injected CSS or event simulation.
                const witness=await link.evaluate(a=>{
                  const host=a.closest('.gill-linked-card');
                  if(!host)return {ok:false,reason:'semantic host missing'};
                  const r=host.getBoundingClientRect();
                  const points=[[r.left+5,r.top+5],[r.right-5,r.top+5],[r.left+r.width/2,r.bottom-5]];
                  const hits=points.map(([x,y])=>document.elementFromPoint(x,y)?.closest('a')===a);
                  return {ok:hits.every(Boolean)&&getComputedStyle(host).hyphens==='none',hits};
                });
                if(!witness.ok)throw Error('Gill card screen hit-area witness: '+width+'/'+i+' '+JSON.stringify(witness));
              }
              await screenCards.getByRole('link',{name:expectedNames[0],exact:true}).focus();
              for(let i=1;i<expectedNames.length;i++){
                await screenPage.keyboard.press('Tab');
                const link=screenCards.getByRole('link',{name:expectedNames[i],exact:true});
                if(!await link.evaluate(a=>document.activeElement===a&&a.matches(':focus-visible')))
                  throw Error('Gill card keyboard order/focus-visible drift: '+width+'/'+i);
              }
              if(screenPage.url()!==gillRoute)throw Error('Gill screen route changed');
            }finally{await screenContext.close();}
          }
        }
        if(stress) {
          await cards.evaluate((grid,{markers,sentence})=>{
            const first=grid.firstElementChild;
            if(!first)throw Error('Gill stress host missing');
            for(const marker of markers){
              const p=document.createElement('p');
              p.textContent=marker+' '+Array(12).fill(sentence).join(' ');
              first.appendChild(p);
            }
          },{markers:gillMarkers,sentence:gillSentence});
        }
        const pdf=join(gillUriDir,name+'.pdf');
        await page.pdf({path:pdf,format:'A4',printBackground:true,preferCSSPageSize:true,tagged:true});
        const paper=paperFormatWitness(pdf,'A4');
        const text=execFileSync('pdftotext',['-enc','UTF-8','-layout',pdf,'-'],{encoding:'utf8',maxBuffer:32*1024*1024});
        await writeFile(join(gillUriDir,name+'.txt'),text);
        const row={name,paper,errors,pdf:'gill-linked-card-uri/'+name+'.pdf'};
        report.gillLinkedCardUri.push(row);
        const counts=new Map();
        for(const marker of text.match(/\bGILLSTRESS\d{3}\b/g)||[])counts.set(marker,(counts.get(marker)||0)+1);
        row.markerCount=[...counts.values()].reduce((a,b)=>a+b,0);
        const expectedCount=stress?gillMarkers.length:0;
        if(row.markerCount!==expectedCount||counts.size!==expectedCount||
          (stress&&gillMarkers.some(marker=>counts.get(marker)!==1)))
          report.failures.push(name+': physical stress marker conservation failed');
        const compact=normalizePdfText(text),sentence=normalizePdfText(gillSentence);
        row.sentenceCount=compact.split(sentence).length-1;
        const quizNotice=normalizePdfText('Интерактивный тест доступен в электронной версии статьи.');
        const quizLoading=normalizePdfText('Тест загружается');
        row.quizNoticeCount=compact.split(quizNotice).length-1;
        row.quizLoadingCount=compact.split(quizLoading).length-1;
        if(row.quizNoticeCount!==1||row.quizLoadingCount!==0)
          report.failures.push(name+': physical quiz notice must be independent of JS');
        if(row.sentenceCount!==expectedCount*12)report.failures.push(name+': physical stress text conservation failed');
        // Compare both parsers on exactly the bytes produced above. A nonzero
        // witness status is a real contract failure, but retain its JSON.
        let raw;
        try {
          raw=execFileSync(uriPython,[uriScript,'--pdf',pdf,'--required-json',JSON.stringify(gillTargets)],
            {encoding:'utf8',maxBuffer:8*1024*1024});
        } catch(error) {
          raw=String(error.stdout||'');
          report.failures.push(name+': physical URI geometry rejected PDF');
          if(!raw)throw error;
        }
        row.geometry=JSON.parse(raw);
        if(!Array.isArray(row.geometry.targets)||row.geometry.failureCount!==0||row.geometry.pages!==paper.total)
          report.failures.push(name+': invalid physical URI geometry or page inventory');
        if(!stress)normalTargets=row.geometry.targets;
        else if(!normalTargets||JSON.stringify(normalTargets)!==JSON.stringify(row.geometry.targets))
          report.failures.push(name+': stress changed the distinct URI target inventory');
        if(paper.failures.length||errors.length)report.failures.push(name+': '+JSON.stringify({paper:paper.failures,errors}));
      }catch(error){report.failures.push(name+': '+String(error));}
      finally{await context.close();}
    }
  }
  if(report.gillLinkedCardUri.length!==4)report.failures.push('Gill physical URI profile matrix incomplete');

  // G3 finance lead: native paper, authored route, separate artifacts to
  // preserve the existing fixed paper-format matrix and independent raster gate.
  // A4 was the real split counterexample; Letter is the positive control.
  verifyG3FinanceLeadWitness();
  report.g3FinanceLead=[];
  const financeDir=join(OUT,'g3-finance-lead');
  await mkdir(financeDir,{recursive:true});
  for(const format of ['A4','Letter']){
    for(const javaScriptEnabled of [true,false]){
      for(const colorScheme of ['light','dark']){
        const name=`g3-finance-${format.toLowerCase()}-${javaScriptEnabled?'js':'nojs'}-${colorScheme}`;
        const context=await browser.newContext({viewport:{width:1240,height:900},javaScriptEnabled,colorScheme,serviceWorkers:'block'});
        try {
          const page=await context.newPage();
          const errors=[];
          page.on('pageerror',error=>errors.push(String(error)));
          await page.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort());
          const response=await page.goto(base+'/journal/dossiers/g3/',{waitUntil:'load'});
          if(response?.status()!==200)throw Error('G3 dossier route not served');
          if(await page.locator('.g3-annual-finance > .gaf-meta').count()!==1)throw Error('finance source missing or ambiguous');
          await page.evaluate(async()=>{await document.fonts?.ready;});
          const pdf=join(financeDir,name+'.pdf');
          await page.pdf({path:pdf,format,printBackground:true,preferCSSPageSize:true,tagged:true});
          const paper=paperFormatWitness(pdf,format);
          const text=execFileSync('pdftotext',['-enc','UTF-8','-layout',pdf,'-'],{encoding:'utf8',maxBuffer:16*1024*1024});
          const lead=g3FinanceLeadWitness(text,paper.total);
          await writeFile(join(financeDir,name+'.txt'),text);
          report.g3FinanceLead.push({name,paper,lead,errors,pdf:'g3-finance-lead/'+name+'.pdf'});
          if(paper.failures.length||lead.failures.length||errors.length)
            report.failures.push(name+': '+JSON.stringify({paper:paper.failures,lead:lead.failures,errors}));
        }catch(error){report.failures.push(name+': '+String(error));}
        finally{await context.close();}
      }
    }
  }
  if(report.g3FinanceLead.length!==8)report.failures.push('G3 finance physical profile matrix incomplete');

  // W42 privacy: real Product Library, fresh contexts, synthetic private
  // data only. Physical PDFs must match a clean same-route baseline.
  // This does NOT exercise the native headed dialog or opt-in W57.
  report.privateLibrary = [];
  const privacyDir = join(OUT, 'private-library');
  await mkdir(privacyDir, { recursive: true });
  const { createHash } = await import('node:crypto');
  const { mkdtemp, readdir, rm } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const privacyHash = bytes => createHash('sha256').update(bytes).digest('hex');
  async function privacyRaster(pdf, pages) {
    const dir = await mkdtemp(join(tmpdir(), 'gb-print-private-raster-'));
    try {
      execFileSync('pdftoppm', ['-r','72','-gray',pdf,join(dir,'page')],
        { timeout:120000, maxBuffer:8*1024*1024 });
      const names = (await readdir(dir)).filter(x=>/^page-\d+\.pgm$/.test(x))
        .sort((a,b)=>Number(a.match(/\d+/)[0])-Number(b.match(/\d+/)[0]));
      if (names.length !== pages) throw Error('raster page count mismatch');
      return await Promise.all(names.map(async name => privacyHash(await readFile(join(dir,name)))));
    } finally { await rm(dir,{recursive:true,force:true}); }
  }
  async function privateState(page) {
    return page.evaluate(() => {
      const keys=['gb-highlights-v1','gb-reader-notes-v1','gb-favorites','gb-library-tags-v1','gb-library-reading-v1','gb-library-revisit-v1'];
      const area=document.querySelector('#gb-hl-note-text'), editor=document.querySelector('#gb-hl-editor');
      const dialog=document.querySelector('#gb-hl-panel'), selection=getSelection();
      return {
        stores:Object.fromEntries(keys.map(k=>[k,localStorage.getItem(k)])),
        url:location.href,title:document.title,
        focus:document.activeElement?.id||null,
        scroll:[scrollX,scrollY],dialogScroll:dialog?[dialog.scrollLeft,dialog.scrollTop]:null,
        editorHidden:editor?.hidden??null,
        draft:area?.value??null,readOnly:area?.readOnly??null,
        caret:area?[area.selectionStart,area.selectionEnd,area.selectionDirection]:null,
        documentSelection:selection?.toString()||'',selectionRanges:selection?.rangeCount||0,
        printMedia:matchMedia('print').matches,
        printMarkers:document.querySelectorAll('[data-gb-print-monolith]').length,
        geometryReady:document.documentElement.hasAttribute('data-gb-print-geometry-ready')
      };
    });
  }
  async function privacyPdf(page, name) {
    const pdf = join(privacyDir,name+'.pdf');
    // No screen/print emulation or injected suppression CSS.
    await page.pdf({path:pdf,format:'A4',printBackground:true,preferCSSPageSize:true,timeout:120000});
    const text=execFileSync('pdftotext',['-enc','UTF-8','-layout',pdf,'-'],
      {encoding:'utf8',maxBuffer:32*1024*1024,timeout:120000});
    const paper=paperFormatWitness(pdf,'A4');
    if(paper.failures.length)throw Error('privacy physical page geometry failed');
    const raster=await privacyRaster(pdf,paper.total);
    return {text,textHash:privacyHash(text),raster,paper,pdf:'private-library/'+name+'.pdf'};
  }
  for (const [id,route] of BASE_ROUTES.filter(([id])=>['gill-part2','single-article'].includes(id))) {
    const context=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block'});
    const row={id,route,scope:'synthetic private QA only',checks:[],failures:[]};
    report.privateLibrary.push(row);
    try {
      await context.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort());
      const page=await context.newPage(),errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      const response=await page.goto(base+route+'?reader-pilot=0',{waitUntil:'load'});
      const source=await readFile(join(DIST,route,'index.html'));
      if(!response?.ok()||privacyHash(await response.body())!==privacyHash(source))throw Error('privacy HTTP/dist mismatch');
      row.sourceHash=privacyHash(source);
      await page.evaluate(async()=>{await document.fonts.ready;});
      await page.waitForFunction(()=>!!window.GBHighlights?.mutateLibrary&&!!window.GBPrintEngine?.prepare);
      const saved='GBPRIVATEW42SAVED'+id.replace(/[^a-z0-9]/gi,'').toUpperCase();
      const draft='GBPRIVATEW42DRAFT'+id.replace(/[^a-z0-9]/gi,'').toUpperCase();
      const clean=await privacyPdf(page,id+'-clean');
      row.clean={pdf:clean.pdf,pages:clean.paper.total,textHash:clean.textHash,raster:clean.raster};
      const compact=x=>x.normalize('NFKC').replace(/[\s\u00ad]+/g,'');
      if(!clean.text.trim()||[saved,draft].some(token=>compact(clean.text).includes(token)))throw Error('invalid clean baseline');
      await page.locator('#gb-hl-fab').click();
      await page.locator('#gb-hl-panel').waitFor({state:'visible'});
      await page.locator('#gb-hl-new-note').click();
      await page.locator('#gb-hl-note-text').fill(saved);
      await page.locator('#gb-hl-editor button[type=submit]').click();
      await page.waitForFunction(token=>JSON.parse(localStorage.getItem('gb-reader-notes-v1')||'[]').some(n=>n.text===token),saved);
      await page.locator('#gb-hl-editor').waitFor({state:'hidden'});
      await page.locator('#gb-hl-list').getByText(saved,{exact:true}).waitFor({state:'visible'});
      await page.locator('#gb-hl-new-note').click();
      const area=page.locator('#gb-hl-note-text');
      await area.fill(draft);
      await area.evaluate(el=>{el.focus({preventScroll:true});el.setSelectionRange(2,8,'forward');});
      await page.locator('#gb-hl-editor').waitFor({state:'visible'});
      const initial=await privateState(page);
      if(initial.draft!==draft||initial.focus!=='gb-hl-note-text'||initial.editorHidden||
         initial.readOnly||initial.caret?.[0]!==2||initial.caret?.[1]!==8||
         !JSON.parse(initial.stores['gb-reader-notes-v1']||'[]').some(n=>n.text===saved)||
         Object.values(initial.stores).some(raw=>raw?.includes(draft)))throw Error('private fixture not established');
      for(const attempt of ['open-draft','warm-retry']){
        const before=await privateState(page);
        if(before.draft!==draft||before.editorHidden||before.focus!=='gb-hl-note-text')throw Error('draft lost before print');
        const actual=await privacyPdf(page,id+'-'+attempt);
        await page.waitForFunction(()=>!matchMedia('print').matches);
        const after=await privateState(page);
        const leak=[saved,draft].filter(token=>compact(actual.text).includes(token));
        const textEqual=actual.text===clean.text;
        const rasterEqual=JSON.stringify(actual.raster)===JSON.stringify(clean.raster);
        const stateChanges=Object.keys(before).filter(k=>JSON.stringify(before[k])!==JSON.stringify(after[k]));
        const check={attempt,pdf:actual.pdf,pages:actual.paper.total,textHash:actual.textHash,
          raster:actual.raster,leak,textEqual,rasterEqual,stateChanges};
        row.checks.push(check);
        if(leak.length||!textEqual||!rasterEqual||stateChanges.length)
          row.failures.push(attempt+': privacy/content/raster/lifecycle mismatch');
      }
      if(errors.length)row.failures.push('page errors: '+errors.slice(0,3).join('; '));
      if(row.checks.length!==2)row.failures.push('incomplete private PDF attempts');
    }catch(error){row.failures.push(String(error));}
    finally{await context.close();}
    for(const failure of row.failures)report.failures.push(id+' W42: '+failure);
  }
  if(report.privateLibrary.length!==2)report.failures.push('W42 required private-library routes missing');

  // Print can re-enter native highlighting when the paper viewport is narrow.
  // Keep all private paint registered throughout a real PDF export, regardless
  // of whether the asynchronous range painter happens to run during the test.
  report.privateInk=[];
  for(const dark of [false,true]){
    const page=await browser.newPage({viewport:{width:900,height:900}});
    try{
      const names=['gb-hl-','np-w57-marker-','np-w57-underline-'].flatMap(prefix=>
        ['amber','sage','blue','lime','rose'].map(color=>prefix+color));
      await page.setContent('<!doctype html><html'+(dark?' class="dark"':'')+'><body style="font:16px/24px monospace">'+
        // On Linux the first glyph Л overhangs its run by one pixel. Keep it
        // inside a numbered run so print reflow cannot clip its left edge.
        names.map((name,i)=>'<p>'+String(i+1).padStart(2,'0')+'. Личная помета '+name+'</p>').join('')+'</body></html>');
      for(const path of ['css/highlights-runtime.css','reader-desktop/reader_w57.css'])
        await page.addStyleTag({path:join(DIST,path)});
      const id='ink-'+(dark?'dark':'light');
      // The registry can update before the compositor paints it. Compare decoded
      // pixels from settled screen frames, never PNG encoder output or print media.
      const screen=async phase=>{
        await page.waitForFunction(()=>matchMedia('screen').matches&&!matchMedia('print').matches);
        await page.evaluate(async()=>{
          await document.fonts.ready;
          await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())));
        });
        let previous;
        for(let i=0;i<6;i++){
          const bytes=await page.screenshot({animations:'disabled'});
          const {width,height,data}=PNG.sync.read(bytes);
          if(width!==900||height!==900)throw Error(id+' unexpected screen dimensions');
          if(previous?.equals(data)){
            await writeFile(join(privacyDir,id+'-'+phase+'.png'),bytes);
            return data;
          }
          previous=data;
        }
        throw Error(id+' unstable screen: '+phase);
      };
      const plain=await screen('plain');
      const baseline=await privacyPdf(page,id+'-clean');
      await page.evaluate(keys=>{
        const lines=document.querySelectorAll('p');
        keys.forEach((name,i)=>{
          const range=document.createRange();
          range.selectNodeContents(lines[i]);
          CSS.highlights.set(name,new Highlight(range));
        });
      },names);
      const marked=await screen('marked');
      const printed=await privacyPdf(page,id+'-registered');
      const restored=await screen('restored');
      // A single painted line must not mask a missing color or underline.
      const rows=await page.locator('p').evaluateAll(lines=>lines.map(line=>{
        const {top,bottom}=line.getBoundingClientRect();
        return [Math.floor(top),Math.ceil(bottom)];
      }));
      const missingPaint=names.filter((name,i)=>{
        const [top,bottom]=rows[i]||[];
        if(!(top>=0&&bottom>top&&bottom<=900))return true;
        const line=image=>image.subarray(top*900*4,bottom*900*4);
        return line(plain).equals(line(marked));
      });
      const row={id,missingPaint,screenPaint:missingPaint.length===0,screenRestored:marked.equals(restored),
        registered:await page.evaluate(keys=>keys.every(k=>CSS.highlights.get(k)?.size===1),names),
        textEqual:baseline.text===printed.text&&names.every(k=>printed.text.includes(k)),
        rasterEqual:JSON.stringify(baseline.raster)===JSON.stringify(printed.raster)};
      report.privateInk.push(row);
      if(!row.screenPaint||!row.screenRestored||!row.registered||!row.textEqual||!row.rasterEqual)
        report.failures.push(id+': private highlight print isolation failed '+JSON.stringify(row));
    }finally{await page.close();}
  }

  // W43: the same physical privacy witness for opt-in W57 with real
  // Analytics and linked-note editor. Keep native and pilot receipts separate.
  report.privateW57={scope:'synthetic opt-in W57 QA only',checks:[],failures:[]};
  {
    const row=report.privateW57;
    const route=BASE_ROUTES.find(([id])=>id==='gill-part2')[1];
    const context=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block'});
    try {
      await context.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort());
      const page=await context.newPage(),errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      const url=base+route+'?reader-pilot=1&paper=space&panel=open';
      const source=await readFile(join(DIST,route,'index.html'));
      const ready=async()=>{
        await page.waitForFunction(()=>window.__NP_W57_ANNOTATIONS__?.ready&&window.__NP_UNIVERSAL_PREVIEW__?.ready);
        await page.evaluate(async()=>{await document.fonts.ready;});
        await page.locator('#npUResearch').waitFor({state:'visible'});
        const section=page.locator('#npW57NotesDetails');
        if(!(await section.evaluate(el=>el.open)))await section.locator('summary').click();
        await page.waitForFunction(()=>document.querySelector('#npW57NotesDetails')?.open===true);
      };
      const response=await page.goto(url,{waitUntil:'load'});
      if(!response?.ok()||privacyHash(await response.body())!==privacyHash(source))throw Error('W57 HTTP/dist mismatch');
      row.route=route;row.sourceHash=privacyHash(source);
      await ready();
      const qid='gb-w43-private-quote',nid='gb-w43-private-note';
      const saved='GBPRIVATEW43W57SAVED',draft='GBPRIVATEW43W57DRAFT';
      const clean=await privacyPdf(page,'w57-gill-clean');
      row.clean={pdf:clean.pdf,pages:clean.paper.total,textHash:clean.textHash,raster:clean.raster};
      const compact=x=>x.normalize('NFKC').replace(/[\s\u00ad]+/g,'');
      if(!clean.text.trim()||[saved,draft].some(token=>compact(clean.text).includes(token)))throw Error('W57 clean baseline invalid');
      // Reuse actual visible selection + canonical anchor seed from the
      // existing two-tab contract; all data stays in a disposable profile.

    const seeded = await page.evaluate(async ({qid,nid,initial}) => {
      await window.GBHighlights.ensureRanges();
      const article = window.GBReaderContract?.articleRoot?.(document);
      if (!article || !window.GBReaderAnchors?.capture) throw Error('Canonical anchor owner missing');
      // Use the canonical authored-block list. An arbitrary first paragraph
      // can be below the fold, in which case GBReaderAnchors.capture correctly
      // returns null. Seed a REAL visible selection, never fake coordinates.
      let textNode = null, sourceBlock = null;
      for (const block of window.GBReaderAnchors.blocks(article)) {
        if (!block.getClientRects().length || block.closest('[hidden],[inert],[aria-hidden="true"]')) continue;
        const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
        let node;
        while ((node = walker.nextNode())) {
          const owner=node.parentElement;
          if (node.nodeValue.trim().length >= 75 &&
              !owner?.closest('.gtip,.btip,.tooltip,[hidden],[inert],[aria-hidden="true"]')) {
            textNode = node; sourceBlock = block; break;
          }
        }
        if (textNode) break;
      }
      if (!textNode || !sourceBlock) throw Error('No eligible authored source block');
      sourceBlock.scrollIntoView({block:'center',behavior:'instant'});
      const range = document.createRange();
      range.setStart(textNode, Math.min(3,textNode.length-1));
      range.setEnd(textNode, Math.min(textNode.length,58));
      const selection = window.getSelection();
      selection.removeAllRanges(); selection.addRange(range);
      const geometry=range.getBoundingClientRect();
      if (geometry.width < 2 || geometry.height < 2 ||
          geometry.bottom < 0 || geometry.top > innerHeight)
        throw Error('Fixture selection is not visible to canonical anchor capture: '+JSON.stringify({
          top:geometry.top,bottom:geometry.bottom,height:geometry.height,width:geometry.width
        }));
      const source = window.GBReaderAnchors.capture(article);
      selection.removeAllRanges();
      if (!source?.anchor || !source.text || source.text.length < 10)
        throw Error('Canonical position capture failed');
      const savedAt = Date.now();
      const q = {
        id:qid, text:source.text,articleTitle:document.title,
        url:location.origin+location.pathname,savedAt,
        before:source.anchor.prefix||'',after:source.anchor.suffix||'',
        kind:'quote',color:'amber',
        annotation:{version:1,kind:'quote',color:'amber',anchor:source.anchor,noteId:nid}
      };
      const n = {
        id:nid,text:initial,quoteId:qid,quoteText:source.text,
        articleTitle:document.title,url:q.url,savedAt
      };
      localStorage.setItem('gb-highlights-v1',JSON.stringify([q]));
      localStorage.setItem('gb-reader-notes-v1',JSON.stringify([n]));
      return {textLength:source.text.length,sourceId:qid};
    },{qid:qid,nid:nid,initial:saved});
      row.seeded=seeded;
      const reloaded=await page.reload({waitUntil:'load'});
      if(!reloaded?.ok()||privacyHash(await reloaded.body())!==row.sourceHash)throw Error('W57 reload source drift');
      await ready();
      const card=page.locator('#npW57NotesList li[data-id="'+qid+'"]');
      await card.waitFor({state:'visible'});
      const actions=await card.locator('[data-action]').evaluateAll(nodes=>nodes.map(n=>n.dataset.action).sort());
      if(JSON.stringify(actions)!==JSON.stringify(['delete','goto'])||await card.locator('.np-w57-note-preview-text').count())throw Error('W57 annotation card contract mismatch');
      // Open the existing private note via its canonical source and real selection toolbar.
      await page.evaluate(async qid=>{
        await GBHighlights.ensureRanges();
        const q=JSON.parse(localStorage.getItem('gb-highlights-v1')).find(x=>x.id===qid);
        const r=GBReaderAnchors.resolve(GBReaderContract.articleRoot(document),q.annotation.anchor);
        if(!r)throw Error('W57 saved source unresolved');
        r.startContainer.parentElement.scrollIntoView({block:'center',behavior:'instant'});
      },qid);
      await page.waitForTimeout(300);
      await page.evaluate(qid=>{
        const q=JSON.parse(localStorage.getItem('gb-highlights-v1')).find(x=>x.id===qid);
        const r=GBReaderAnchors.resolve(GBReaderContract.articleRoot(document),q.annotation.anchor);
        if(!r)throw Error('W57 saved source unresolved after scroll');
        const selection=getSelection();selection.removeAllRanges();selection.addRange(r);
        document.dispatchEvent(new Event('selectionchange'));
      },qid);
      await page.locator('#npW57SelectionToolbar [data-w57-action="note"]').click();
      const area=page.locator('#npW57NoteText');
      await area.waitFor({state:'visible'});
      if(await area.inputValue()!==saved)throw Error('W57 saved private note not restored in editor');
      await area.fill(draft);
      await area.evaluate(el=>{el.focus({preventScroll:true});el.setSelectionRange(2,8,'forward');});
      const state=async()=>{
        const general=await privateState(page);
        const w57=await page.evaluate(()=>{
          const root=document.querySelector('#npUniversalDemo'),panel=document.querySelector('#npUResearch');
          const details=document.querySelector('#npW57NotesDetails'),editor=document.querySelector('#npW57NoteEditor');
          const area=document.querySelector('#npW57NoteText');
          return{panelOpen:!!root&&!root.classList.contains('np-u-hide-right')&&!!panel?.getClientRects().length,
            panelScroll:panel?[panel.scrollLeft,panel.scrollTop]:null,detailsOpen:details?.open??null,
            editorHidden:editor?.hidden??null,draft:area?.value??null,readOnly:area?.readOnly??null,
            caret:area?[area.selectionStart,area.selectionEnd,area.selectionDirection]:null};
        });
        return{...general,w57};
      };
      const before=await state();
      if(!before.w57.panelOpen||!before.w57.detailsOpen||before.w57.editorHidden||
         before.w57.draft!==draft||before.focus!=='npW57NoteText'||before.w57.readOnly||
         before.w57.caret?.[0]!==2||before.w57.caret?.[1]!==8||
         !JSON.parse(before.stores['gb-reader-notes-v1']||'[]').some(n=>n.id===nid&&n.text===saved)||
         Object.values(before.stores).some(raw=>raw?.includes(draft)))throw Error('W57 private fixture not established');
      const actual=await privacyPdf(page,'w57-gill-private');
      await page.waitForFunction(()=>!matchMedia('print').matches);
      const after=await state();
      const check={pdf:actual.pdf,pages:actual.paper.total,textHash:actual.textHash,raster:actual.raster,
        leak:[saved,draft].filter(token=>compact(actual.text).includes(token)),
        textEqual:actual.text===clean.text,
        rasterEqual:JSON.stringify(actual.raster)===JSON.stringify(clean.raster),
        stateChanges:Object.keys(before).filter(k=>JSON.stringify(before[k])!==JSON.stringify(after[k]))};
      row.checks.push(check);
      if(check.leak.length||!check.textEqual||!check.rasterEqual||check.stateChanges.length)
        row.failures.push('W57 privacy/content/raster/lifecycle mismatch');
      if(errors.length)row.failures.push('page errors: '+errors.slice(0,3).join('; '));
    }catch(error){row.failures.push(String(error));}
    finally{await context.close();}
    if(row.checks.length!==1)row.failures.push('W57 physical comparison missing');
    for(const failure of row.failures)report.failures.push('W43: '+failure);
  }


} finally {
  await browser.close().catch(() => {});
  await new Promise((resolve) => server.close(resolve));
}

for (const url of GILL_ATLAS_ROUTE_URLS) {
  const rows = report.routes.filter(row => row.url === url);
  if (rows.length !== 1 || !rows[0].cleanPdf || !existsSync(join(OUT, rows[0].cleanPdf)) ||
      !rows[0].cleanPaper || rows[0].cleanPaper.failures.length ||
      !rows[0].gillAtlas || rows[0].gillAtlas.failures.length) {
    report.failures.push(`GILL-ATLAS-PAPER: missing or failed required physical witness for ${url}`);
  }
}
if (!mutationWitnessDone) report.failures.push('NoteRegistry mutation witness did not run');
report.distHttp = distHttpWitness;
if (!distHttpWitness.requests || distHttpWitness.missing.length)
  report.failures.push('Print Paper dist HTTP authority: missing resources '+JSON.stringify([...new Set(distHttpWitness.missing)]));
await writeFile(join(OUT, 'report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
if (report.failures.length) process.exitCode = 1;
// The artifact zip and the raw job log are fetched from blob storage, which is not
// reachable from every environment that has to read this result, so publish the
// failure list where it is always visible: the GitHub job annotation. Without this
// a red a4-paper says only "exit code 1" and the actual page defect stays hidden.
if (report.failures.length && process.env.GITHUB_ACTIONS === 'true') {
  const lines = report.failures.slice(0, 40).map((failure) => String(failure).slice(0, 900));
  const more = report.failures.length > lines.length ? ` (and ${report.failures.length - lines.length} more)` : '';
  for (const line of lines) console.log(`::error title=print-pagination-contract::${line.replace(/[\r\n]+/g, ' ')}`);
  console.log(`::error title=print-pagination-contract::${report.failures.length} failures${more}`);
}

// The BaseLayout keyboard skip link is a paper-chrome ownership boundary.
// Run its dedicated physical-PDF witness in the existing Print Paper lane,
// after the pagination server is closed; no competing workflow edits.
await import('./print-baselayout-skip-link-contract.mjs');
