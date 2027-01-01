#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const REPORTS = path.join(ROOT, 'reports');
fs.mkdirSync(REPORTS, { recursive: true });
assert.ok(fs.existsSync(DIST), 'production-like dist is required');

const ROUTES = [
  { id: 'herm', route: '/articles/hermenevticheskaya-otsenka-hristotsentrichnoy-germenevtiki/', expectSummary: true, expectSchema: true },
  { id: 'gill', route: '/articles/dzhon-gill-chast-1-chelovek/' },
  // SYS-READER-PROJECTION-SPEAKABLE-AUTHORITY-OVERWRITE: route-authored
  // speakable selectors are the authority. Antisovetov keeps its in-root
  // '.series-overview' (the zero-match '.article-lead' is pruned); Diotrefy
  // loses the bare '.summary-card' because every match is outside the
  // reader root or policy-excluded (the outside-root same-class aside is
  // the negative fixture), keeping 'h1' + '#pastoral-conclusion'.
  { id: 'antisovetov', route: '/articles/20-antisovetov-pastoru/', expectAuthored: ['h1', '.series-overview', '[data-speakable]'] },
  { id: 'diotrefy', route: '/articles/diotrefy-nashego-vremeni/', expectAuthored: ['h1', '#pastoral-conclusion'] },
];
const VIEWPORTS = [
  { id: 'desktop', width: 1440, height: 900 },
  { id: 'mobile', width: 390, height: 844 },
];
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.woff2': 'font/woff2', '.bin': 'application/octet-stream',
};

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const pathname = decodeURIComponent((req.url || '/').split('?')[0]);
      let target = path.join(DIST, pathname.replace(/^\/+/, ''));
      if (pathname.endsWith('/')) target = path.join(target, 'index.html');
      if (!path.extname(target)) target = path.join(target, 'index.html');
      if (!target.startsWith(DIST) || !fs.existsSync(target) || fs.statSync(target).isDirectory()) {
        res.writeHead(404); res.end('not found'); return;
      }
      res.writeHead(200, {
        'content-type': MIME[path.extname(target)] || 'application/octet-stream',
        'cache-control': 'no-store',
      });
      fs.createReadStream(target).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, origin: `http://127.0.0.1:${server.address().port}` });
    });
  });
}

function record(checks, id, area, description, pass, evidence = null) {
  checks.push({ id, area, description, pass: Boolean(pass), evidence });
}

async function installSpeechFixture(context) {
  await context.addInitScript(() => {
    try {
      localStorage.setItem('gbx-vosk-warmup', 'off');
      localStorage.setItem('gb:audio:rate', '1');
      localStorage.setItem('gb:audio:speaker', '3');
    } catch {}
    window.__readerProjectionSpeech = { speaks: 0, cancels: 0, lastText: '', texts: [] };
    function FakeUtterance(text) {
      this.text = String(text || '');
      this.lang = 'ru-RU';
      this.rate = 1;
      this.pitch = 1;
      this.onboundary = null;
      this.onend = null;
      this.onerror = null;
    }
    const speech = {
      getVoices: () => [{ name: 'Projection Fixture Russian', lang: 'ru-RU', localService: true }],
      speak: (utterance) => {
        window.__readerProjectionSpeech.speaks += 1;
        window.__readerProjectionSpeech.lastText = String(utterance.text || '');
        window.__readerProjectionSpeech.texts.push(window.__readerProjectionSpeech.lastText);
        window.__readerProjectionSpeech.active = utterance;
      },
      cancel: () => {
        window.__readerProjectionSpeech.cancels += 1;
        window.__readerProjectionSpeech.active = null;
      },
      pause: () => {},
      resume: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
    };
    try { Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, value: FakeUtterance }); }
    catch { window.SpeechSynthesisUtterance = FakeUtterance; }
    try { Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: speech }); }
    catch { window.speechSynthesis = speech; }
  });
}

async function snapshot(page) {
  return page.evaluate(() => {
    const api = window.GBReaderProjection;
    const root = api?.getRoot?.();
    const ledger = api?.getLedger?.() || null;
    const section = api?.getCurrentSection?.() || null;
    const selectors = api?.getSpeakableSelectors?.() || [];
    const schemaSelectors = [];
    document.querySelectorAll('script[type="application/ld+json"]').forEach((script) => {
      let payload;
      try { payload = JSON.parse(script.textContent || 'null'); } catch { return; }
      const visit = (value) => {
        if (!value || typeof value !== 'object') return;
        if (value.speakable?.cssSelector) schemaSelectors.push(value.speakable.cssSelector);
        Object.values(value).forEach(visit);
      };
      visit(payload);
    });
    return {
      apiVersion: api?.version || null,
      ready: document.documentElement.getAttribute('data-gb-reader-projection-ready'),
      root: Boolean(root),
      rootProjection: root?.getAttribute('data-reader-projection') || null,
      rootInclude: root?.getAttribute('data-reader-include') || null,
      searchPolicy: root?.getAttribute('data-search-policy') || null,
      speakablePolicy: root?.getAttribute('data-speakable-policy') || null,
      printPolicy: root?.getAttribute('data-print-policy') || null,
      notePolicy: root?.getAttribute('data-reader-note-policy') || null,
      sectionCount: root?.querySelectorAll('[data-reader-section]').length || 0,
      summaryCount: root?.querySelectorAll('[data-reader-summary="include"]').length || 0,
      ttsOwner: window.GBReaderTTS?.version || null,
      controlsOwner: window.GBReaderControlsA11y?.version || null,
      selectors,
      schemaSelectors,
      effectiveSelectors: api?.getEffectiveSpeakableSelectors?.() || [],
      authoredStamped: (() => {
        const stamped = document.querySelector('script[data-gb-authored-speakable]')?.getAttribute('data-gb-authored-speakable');
        try { return stamped ? JSON.parse(stamped) : null; } catch { return null; }
      })(),
      // Strict bidirectional parity: (a) emitted schema selectors match
      // getEffectiveSpeakableSelectors() and remain within the canonical or
      // route-authored authority; (b) every emitted selector matches at least
      // one node in the document (no dead selectors); and (c) the union of
      // document.querySelectorAll(selector) equals getSpeakableNodes() in both
      // directions (no outside-root or policy-excluded leaks).
      speakableTargetsEqual: (() => {
        if (!api?.getSpeakableNodes || !api?.getEffectiveSpeakableSelectors) return false;
        const flat = schemaSelectors.flat();
        const effective = api.getEffectiveSpeakableSelectors();
        const canon = ['h1', '.article-lead', '.summary-card', '[data-speakable]'];
        const authoredStamped = (() => {
          const stamped = document.querySelector('script[data-gb-authored-speakable]')?.getAttribute('data-gb-authored-speakable');
          try { return stamped ? JSON.parse(stamped) : []; } catch { return []; }
        })();
        if (flat.length === 0 || JSON.stringify(flat) !== JSON.stringify(effective)) return false;
        const legal = flat.every((selector) => canon.includes(selector) || authoredStamped.includes(selector));
        const apiNodes = api.getSpeakableNodes();
        const apiSet = new Set(apiNodes);
        if (apiNodes.length === 0) return false;
        const docTargetSet = new Set();
        const nonEmptyEach = flat.every((selector) => {
          let matched;
          try { matched = Array.from(document.querySelectorAll(selector)); } catch { return false; }
          if (matched.length === 0) return false;
          matched.forEach((node) => docTargetSet.add(node));
          return matched.every((node) => apiSet.has(node));
        });
        const exactBothDirections = docTargetSet.size === apiSet.size
          && Array.from(apiSet).every((node) => docTargetSet.has(node))
          && Array.from(docTargetSet).every((node) => apiSet.has(node));
        return legal && nonEmptyEach && exactBothDirections;
      })(),
      section,
      ledger,
      ttsFirst: api?.getTtsSegments?.()[0]?.text || '',
      searchLength: api?.getSearchText?.().length || 0,
      printCount: api?.getPrintNodes?.().length || 0,
      speakableCount: api?.getSpeakableNodes?.().length || 0,
    };
  });
}

async function runRouteCase(browser, origin, route, viewport, checks) {
  const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height } });
  await installSpeechFixture(context);
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(String(error?.stack || error)));
  const response=await page.goto(`${origin}${route.route}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => window.GBReaderProjection?.version === 1, null, { timeout: 15000 });
  const expectedArgon=viewport.id==='desktop'&&await page.evaluate(()=>!!document.querySelector('[data-gb-reader-desktop-bootstrap]'));
  if(expectedArgon)await page.waitForFunction(()=>document.body.classList.contains('np-w57-ready')&&!!window.__NP_UNIVERSAL_PREVIEW__?.ready&&!!window.__NP_W57_ANNOTATIONS__?.ready);
  await page.evaluate(() => window.GBReaderProjection.refresh());
  await page.waitForTimeout(120);
  const state = await snapshot(page);
  const prefix = `${route.id}-${viewport.id}`;

  record(checks, `${prefix}-01`, 'owner', 'ReaderProjection v1 is installed', state.apiVersion === 1, state);
  record(checks, `${prefix}-02`, 'owner', 'projection ready marker is exact', state.ready === '1', state.ready);
  record(checks, `${prefix}-03`, 'root', 'reader root is resolved', state.root, state);
  record(checks, `${prefix}-04`, 'root', 'reader root is version-marked', state.rootProjection === '1', state.rootProjection);
  record(checks, `${prefix}-05`, 'root', 'reader root has article include policy', state.rootInclude === 'article', state.rootInclude);
  record(checks, `${prefix}-06`, 'policy', 'search policy is explicit', state.searchPolicy === 'include', state.searchPolicy);
  record(checks, `${prefix}-07`, 'policy', 'speakable policy is explicit', state.speakablePolicy === 'include', state.speakablePolicy);
  record(checks, `${prefix}-08`, 'policy', 'print policy is explicit', state.printPolicy === 'include', state.printPolicy);
  record(checks, `${prefix}-09`, 'policy', 'note policy is explicit', state.notePolicy === 'exclude', state.notePolicy);
  record(checks, `${prefix}-10`, 'sections', 'at least one section is projected', state.sectionCount > 0, state.sectionCount);
  record(checks, `${prefix}-11`, 'tts', 'TTS projection is non-empty', Boolean(state.ttsFirst && state.ledger?.tts > 0), state.ledger);
  record(checks, `${prefix}-12`, 'search', 'search representation is non-empty', state.searchLength > 100, state.searchLength);
  record(checks, `${prefix}-13`, 'print', 'print representation is non-empty', state.printCount > 0, state.printCount);
  record(checks, `${prefix}-14`, 'speakable', 'canonical speakable selectors are exact', JSON.stringify(state.selectors) === JSON.stringify(['h1', '.article-lead', '.summary-card', '[data-speakable]']), state.selectors);
  record(checks, `${prefix}-15`, 'speakable', 'speakable representation is non-empty', state.speakableCount > 0 && state.ledger?.speakable === state.speakableCount, { speakableCount: state.speakableCount, ledgerSpeakable: state.ledger?.speakable });
  record(checks, `${prefix}-16`, 'sections', 'current section has a label', Boolean(state.section?.label), state.section);
  record(checks, `${prefix}-17`, 'preservation', 'canonical TTS owner remains installed', Number(state.ttsOwner) >= 2, state.ttsOwner);
  record(checks, `${prefix}-18`, 'preservation', 'controls accessibility owner remains installed', Number(state.controlsOwner) >= 1, state.controlsOwner);
  record(checks, `${prefix}-19`, 'runtime', 'no uncaught page errors', pageErrors.length === 0, pageErrors);
  if (route.expectSummary) {
    record(checks, `${prefix}-20`, 'summary', 'summary is explicitly included', state.summaryCount >= 1, state.summaryCount);
  } else {
    record(checks, `${prefix}-20`, 'summary', 'summary ledger is truthful', state.summaryCount === Number(state.ledger?.summary || 0), { marker: state.summaryCount, ledger: state.ledger?.summary });
  }
  if (route.expectSchema) {
    const exact = state.schemaSelectors.some((selectors) => JSON.stringify(selectors) === JSON.stringify(state.effectiveSelectors))
      && state.effectiveSelectors.length > 0
      && state.effectiveSelectors.every((selector) => state.selectors.includes(selector));
    record(checks, `${prefix}-21`, 'speakable', 'JSON-LD speakable uses pruned canonical selectors', exact, { effective: state.effectiveSelectors, schema: state.schemaSelectors });
  } else {
    record(checks, `${prefix}-21`, 'speakable', 'schema absence does not invent selectors', state.schemaSelectors.every(Array.isArray), state.schemaSelectors);
  }
  if (route.expectAuthored) {
    const preserved = state.schemaSelectors.some((selectors) => JSON.stringify(selectors) === JSON.stringify(route.expectAuthored));
    record(checks, `${prefix}-22`, 'speakable', 'authored speakable selectors survive runtime sync (no silent replacement)', preserved, state.schemaSelectors);
  }
  if (state.schemaSelectors.length > 0) {
    record(checks, `${prefix}-23`, 'speakable', 'emitted selectors match document targets and canonical speakable nodes in both directions', state.speakableTargetsEqual === true, { effective: state.effectiveSelectors, schema: state.schemaSelectors });
  }

  if(route.id==='antisovetov'){
    const summary=await page.evaluate(html=>{
      const ssr=new DOMParser().parseFromString(html,'text/html');
      const original=ssr.querySelector('.summary-card[data-speakable]');
      const root=GBReaderProjection.getRoot();
      const cards=[...root.querySelectorAll('.summary-card[data-speakable]')];
      const live=cards[0];
      const text=card=>[...(card?.querySelectorAll('.summary-card__text')||[])].map(node=>{
        const copy=node.cloneNode(true);
        copy.querySelectorAll('.gtip,.btip,.tooltip,[aria-hidden="true"]').forEach(el=>el.remove());
        return copy.textContent.replace(/\s+/g,' ').trim();
      });
      return {original:text(original),live:text(live),count:cards.length,
        hidden:live?.hidden,rendered:!!live?.getClientRects().length,
        authored:live?.dataset.npUCentralOverview,
        duplicate:!!document.querySelector('details[data-np-u-central-overview]'),
        projected:GBReaderProjection.getSpeakableNodes().includes(live)};
    },await response.text());
    record(checks,prefix+'-24','speakable','all authored summary theses and their original semantic owner survive desktop and mobile',
      summary.original.length>0&&JSON.stringify(summary.original)===JSON.stringify(summary.live)&&summary.count===1&&summary.hidden===false&&summary.rendered&&summary.projected&&(!expectedArgon||(summary.authored==='authored'&&!summary.duplicate)),summary);
  }

  await page.screenshot({ path: path.join(REPORTS, `reader-projection-${prefix}.png`), fullPage: false });
  await context.close();
}

async function runBridgeCase(browser, origin, checks) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await installSpeechFixture(context);
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(String(error?.stack || error)));
  await page.goto(`${origin}${ROUTES[0].route}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => window.GBReaderProjection?.version === 1 && window.GBReaderTTS?.version >= 2, null, { timeout: 15000 });

  const bridge = await page.evaluate(() => {
    const api = window.GBReaderProjection;
    const root = api.getRoot();
    const selector = api.policy.blockSelector;
    root.querySelectorAll(selector).forEach((node) => node.setAttribute('data-reader-exclude', 'fixture-existing'));
    const include = document.createElement('p');
    include.id = 'reader-projection-fixture-include';
    include.setAttribute('data-reader-include', 'body');
    include.textContent = 'ПРОЕКЦИЯ ВКЛЮЧЕНА';
    const exclude = document.createElement('p');
    exclude.id = 'reader-projection-fixture-exclude';
    exclude.setAttribute('data-reader-exclude', 'fixture');
    exclude.textContent = 'ПРОЕКЦИЯ ИСКЛЮЧЕНА';
    root.prepend(exclude);
    root.prepend(include);
    const report = api.refresh();
    const segments = api.getTtsSegments();
    const search = api.getSearchText();
    const print = api.getPrintNodes().map((node) => node.id);
    return {
      report,
      segments: segments.map((segment) => ({ text: segment.text, kind: segment.kind, sectionId: segment.sectionId, sectionLabel: segment.sectionLabel })),
      search,
      print,
      excludeNoSpeech: exclude.hasAttribute('data-no-speech'),
      includeNoSpeech: include.hasAttribute('data-no-speech'),
      excludedInSegments: segments.some((segment) => segment.text.includes('ПРОЕКЦИЯ ИСКЛЮЧЕНА')),
      includedInSegments: segments.some((segment) => segment.text.includes('ПРОЕКЦИЯ ВКЛЮЧЕНА')),
    };
  });

  record(checks, 'bridge-01', 'bridge', 'explicit exclusion materializes data-no-speech', bridge.excludeNoSpeech, bridge);
  record(checks, 'bridge-02', 'bridge', 'explicit include remains speech-visible', !bridge.includeNoSpeech, bridge);
  record(checks, 'bridge-03', 'bridge', 'included fixture enters TTS segments', bridge.includedInSegments, bridge.segments);
  record(checks, 'bridge-04', 'bridge', 'excluded fixture stays out of TTS segments', !bridge.excludedInSegments, bridge.segments);
  record(checks, 'bridge-05', 'bridge', 'fixture projection has exactly one segment', bridge.segments.length === 1, bridge.segments);
  record(checks, 'bridge-06', 'bridge', 'fixture segment text is exact', bridge.segments[0]?.text === 'ПРОЕКЦИЯ ВКЛЮЧЕНА', bridge.segments);
  record(checks, 'bridge-07', 'bridge', 'fixture segment keeps paragraph kind', bridge.segments[0]?.kind === 'paragraph', bridge.segments);
  record(checks, 'bridge-08', 'bridge', 'fixture segment keeps section label', Boolean(bridge.segments[0]?.sectionLabel), bridge.segments);
  record(checks, 'bridge-09', 'bridge', 'search includes projected content', bridge.search.includes('ПРОЕКЦИЯ ВКЛЮЧЕНА'), bridge.search);
  record(checks, 'bridge-10', 'bridge', 'search excludes reader-excluded content', !bridge.search.includes('ПРОЕКЦИЯ ИСКЛЮЧЕНА'), bridge.search);
  record(checks, 'bridge-11', 'bridge', 'print includes projected content', bridge.print.includes('reader-projection-fixture-include'), bridge.print);
  record(checks, 'bridge-12', 'bridge', 'print excludes reader-excluded content', !bridge.print.includes('reader-projection-fixture-exclude'), bridge.print);
  record(checks, 'bridge-13', 'bridge', 'ledger reports one TTS segment', bridge.report.tts === 1, bridge.report);

  await page.evaluate(() => {
    window.GBReaderTTS.stop();
    window.__readerProjectionSpeech.speaks = 0;
    window.__readerProjectionSpeech.lastText = '';
    window.__readerProjectionSpeech.texts = [];
    window.GBReaderTTS.play();
  });
  await page.waitForTimeout(160);
  const speech = await page.evaluate(() => ({
    ...window.__readerProjectionSpeech,
    phase: window.GBReaderTTS.getState().phase,
  }));
  record(checks, 'bridge-14', 'tts-runtime', 'canonical TTS speaks once from projected DOM', speech.speaks === 1, speech);
  record(checks, 'bridge-15', 'tts-runtime', 'canonical TTS speaks included projection text', speech.lastText === 'ПРОЕКЦИЯ ВКЛЮЧЕНА', speech);
  record(checks, 'bridge-16', 'tts-runtime', 'canonical TTS does not speak excluded text', !speech.texts.some((text) => text.includes('ПРОЕКЦИЯ ИСКЛЮЧЕНА')), speech);
  record(checks, 'bridge-17', 'tts-runtime', 'canonical TTS enters active phase', ['starting', 'playing'].includes(speech.phase), speech);
  record(checks, 'bridge-18', 'runtime', 'bridge case has no uncaught page errors', pageErrors.length === 0, pageErrors);
  await page.screenshot({ path: path.join(REPORTS, 'reader-projection-bridge-mobile.png'), fullPage: false });
  await context.close();
}

// Paper-specific policy: explicit local opt-in is independent of speech/search,
 // but cannot resurrect hidden content or a paper-excluded ancestor.
async function runPrintPolicyCase(browser, origin, checks) {
  const cases = [
    { id: 'teen', route: '/articles/podrostok-za-kadrom-dvoynaya-zhizn/', selector: '.teen-correction-boundary', kind: 'include', warning: 'Это не линия экстренной помощи и не служба защиты.' },
    { id: 'teen-bibliography', route: '/articles/podrostok-za-kadrom-dvoynaya-zhizn/', selector: '.sources-block', kind: 'include', warning: 'Источники и сверка' },
    { id: 'apostasy', route: '/articles/otstuplenie-chto-govorit-bibliya/', selector: '.apostasy-correction-boundary', kind: 'include', warning: 'Это не линия экстренной помощи и не пастырская консультация.' },
    { id: 'quiz', route: '/articles/diotrefy-nashego-vremeni/', selector: '#quiz.quiz-wrapper', kind: 'exclude' },
    { id: 'heart', route: '/articles/sovest-vnutrenniy-sud/', selector: 'figure.gbs2-hero:not(.gbs2-noimg)', kind: 'image-caption' },
    { id: 'heart-guard-image', route: '/articles/kak-hranit-serdce/', selector: 'figure.gbs2-hero:not(.gbs2-noimg)', kind: 'image-caption' },
    { id: 'heart-image', route: '/articles/krajne-li-isporcheno-serdce/', selector: 'figure.gbs2-hero:not(.gbs2-noimg)', kind: 'image-caption' },
    { id: 'hard-text-image', route: '/hard-texts/angely-pod-mrakom-iuda-6-7-2-petra-2/', selector: 'figure.gbs2-hero:not(.gbs2-noimg)', kind: 'image-caption' },
    { id: 'gill-atlas', route: '/articles/dzhon-gill-chast-1-chelovek/', selector: '.gill-atlas', kind: 'atlas', warning: 'Порядок чтения, а не хронология событий.' },
    { id: 'g3-matrix-status', route: '/journal/dossiers/g3/history/', selector: '.gm-status', kind: 'status' },
  ];
  for (const item of cases) {
    const context = await browser.newContext({ viewport: { width: 794, height: 1123 } });
    try {
      const page = await context.newPage();
      await page.goto(origin + item.route, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => !!window.GBReaderProjection);
      if (item.kind === 'status') {
        await page.waitForFunction(selector => {
          const el = document.querySelector(selector);
          return el && !el.hidden && Boolean(el.textContent.trim());
        }, item.selector);
      }
      await page.evaluate(async () => { await document.fonts.ready; });
      await page.emulateMedia({ media: 'print' });
      const state = await page.evaluate(({ selector, warning }) => {
        const api = window.GBReaderProjection;
        const el = document.querySelector(selector);
        if (!el) return { present: false };
        const nodes = api.getPrintNodes().filter(node => node === el || el.contains(node));
        const visible = node => node.getClientRects().length > 0 && getComputedStyle(node).visibility !== 'hidden';
        const caption = el.querySelector('figcaption');
        const image = el.querySelector('img');
        const imageRect = image?.getBoundingClientRect();
        const captionRect = caption?.getBoundingClientRect();
        return { present: true, policy: el.getAttribute('data-print-policy'),
          visible: visible(el), height: el.getBoundingClientRect().height,
          count: nodes.length, allVisible: nodes.every(visible),
          speech: api.getTtsSegments().some(segment => el.contains(segment.element)),
          speakable: api.getSpeakableNodes().some(node => el.contains(node)),
          warningPresent: Boolean(warning && el.textContent.replace(/\s+/g, ' ').includes(warning)),
          searchContainsWarning: Boolean(warning && api.getSearchText().includes(warning)),
          atlasMembers: [...el.querySelectorAll('.atlas-title,.atlas-intro,.atlas-list .atlas-row,.atlas-foot p')].map(node => ({ projected: nodes.includes(node), visible: visible(node) })),
           captionVisible: caption ? visible(caption) : false,
          captionProjected: caption ? nodes.includes(caption) : false,
          captionPosition: caption ? getComputedStyle(caption).position : null,
          imageVisible: image ? visible(image) : false,
          captionBelowImage: Boolean(imageRect && captionRect && captionRect.top >= imageRect.bottom - 1) };
      }, item);
      const pass = item.kind === 'include'
        ? state.present && state.policy === 'include' && state.warningPresent && state.visible && state.count > 0 && state.allVisible && !state.speech && !state.speakable && !state.searchContainsWarning
        : item.kind === 'atlas'
          ? state.present && state.policy === 'include' && state.warningPresent && state.visible && state.atlasMembers.length === 9 && state.atlasMembers.every(node => node.projected && node.visible) && !state.speech && !state.speakable && !state.searchContainsWarning
        : item.kind === 'exclude'
          ? state.present && !state.visible && state.count === 0
          : item.kind === 'status'
            ? state.present && state.policy === 'exclude' && !state.visible && state.count === 0
            : item.kind === 'image-caption'
              ? state.present && state.imageVisible && state.captionVisible && state.captionProjected && state.captionPosition === 'static' && state.captionBelowImage
              : state.present && state.visible && state.height < 80 && state.captionVisible && state.captionProjected;
      record(checks, 'paper-policy-' + item.id, 'print-search', 'authored paper policy matches rendered route', pass, state);

      if (item.id === 'teen') {
        const fixtures = await page.evaluate(() => {
          const api = window.GBReaderProjection;
          const root = api.getRoot();
          const holder = document.createElement('section');
          holder.innerHTML = `<section data-reader-exclude data-print-policy="include">
            <p id="paper-yes">PRINT_ONLY_MARKER</p>
            <p id="paper-nested" data-reader-exclude>NESTED_READER_EXCLUSION</p>
            <section data-print-policy="exclude"><p id="paper-hard" data-reader-exclude data-print-policy="include">HARD_EXCLUSION</p></section>
            <section hidden><p id="paper-hidden" data-reader-exclude data-print-policy="include">HIDDEN_EXCLUSION</p></section>
            <section aria-hidden="true"><p id="paper-aria" data-reader-exclude data-print-policy="include">ARIA_EXCLUSION</p></section>
            <nav><p id="paper-nav" data-reader-exclude data-print-policy="include">NAV_EXCLUSION</p></nav>
          </section><p id="paper-root-default" data-reader-exclude>ROOT_DEFAULT_EXCLUSION</p>
          <section data-reader-exclude><p id="paper-soft-ancestor" data-reader-exclude data-print-policy="include">ANCESTOR_EXCLUSION</p></section>
          <div class="quiz-wrapper"><p id="paper-quiz" data-reader-exclude data-print-policy="include">QUIZ_EXCLUSION</p></div>
           <section data-pagefind-ignore data-print-policy="include">
             <nav data-print-policy="include"><p id="paper-editorial-nav">EDITORIAL_NAV_MARKER</p></nav>
             <footer data-print-policy="include"><p id="paper-editorial-footer">EDITORIAL_FOOTER_MARKER</p></footer>
             <nav><p id="paper-child-nav" data-print-policy="include">CHILD_CANNOT_ADMIT_NAV</p></nav>
             <footer><p id="paper-child-footer" data-print-policy="include">CHILD_CANNOT_ADMIT_FOOTER</p></footer>
             <aside data-print-policy="include"><p id="paper-hard-aside">HARD_ASIDE_EXCLUSION</p></aside>
             <nav data-print-policy="include" hidden><p id="paper-hidden-nav">HIDDEN_NAV_EXCLUSION</p></nav>
           </section>
          <p id="paper-normal">NORMAL_PAPER_MARKER</p>`;
          root.append(holder);
          api.refresh();
          const result = { print: api.getPrintNodes().filter(node => holder.contains(node)).map(node => node.id),
            speech: api.getTtsSegments().some(segment => /PRINT_ONLY_MARKER|EDITORIAL_NAV_MARKER|EDITORIAL_FOOTER_MARKER/.test(segment.text)),
            search: /PRINT_ONLY_MARKER|EDITORIAL_NAV_MARKER|EDITORIAL_FOOTER_MARKER/.test(api.getSearchText()) };
          holder.remove();
          api.refresh();
          return result;
        });
        record(checks, 'paper-policy-precedence', 'print-search', 'local print include wins only its own soft exclusion; hard and nested exclusions win',
          JSON.stringify(fixtures.print) === JSON.stringify(['paper-yes', 'paper-editorial-nav', 'paper-editorial-footer', 'paper-normal']) && !fixtures.speech && !fixtures.search, fixtures);
      }
    } finally { await context.close(); }
  }
}

async function runSummaryPublicationCase(browser, origin, checks) {
  for (const [id, route] of [
    ['nagornaya', '/nagornaya/chast-1/'],
    ['herm', '/articles/hermenevticheskaya-otsenka-hristotsentrichnoy-germenevtiki/'],
  ]) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
    try {
      const page = await context.newPage();
      await page.goto(origin + route, { waitUntil: 'domcontentloaded' });
      const toggle = page.locator('.summary-card[data-gb-summary-owner="1"] .gb-summary-toggle').first();
      await toggle.waitFor();
      await page.waitForFunction(() => window.GBReaderProjection && document.querySelector(
        '.summary-card[data-reader-summary="include"][data-gb-summary-open="false"] .gb-summary-motion[inert]'));
      const snapshot = () => page.evaluate(() => {
        const api = GBReaderProjection;
        const card = document.querySelector('.summary-card[data-gb-summary-owner="1"]');
        const list = card.querySelector('.summary-card__body');
        const panel = list.parentElement;
        const theses = [...list.querySelectorAll(':scope > li')].map(e => e.textContent.replace(/\s+/g,' ').trim());
        return { open: card.dataset.gbSummaryOpen, hidden: panel.getAttribute('aria-hidden'), inert: panel.inert,
          print: api.getPrintNodes().filter(e => list.contains(e)).map(e => e.textContent.replace(/\s+/g,' ').trim()),
          search: api.getSearchText(), tts: api.getTtsSegments().filter(s => list.contains(s.element)).map(s => s.text),
          theses, speakable: api.getEffectiveSpeakableSelectors() };
      });
      const closed = await snapshot();
      await toggle.focus(); await page.keyboard.press('Enter');
      const open = await snapshot();
      record(checks, 'summary-publication-' + id, 'print-search', 'canonical summary paper/search independent of fold; speech and screen disclosure unchanged',
        closed.open === 'false' && closed.hidden === 'true' && closed.inert && open.open === 'true' && open.hidden === 'false' && !open.inert &&
        closed.theses.length === 5 && JSON.stringify(closed.theses) === JSON.stringify(open.theses) &&
        JSON.stringify(closed.print) === JSON.stringify(open.print) && JSON.stringify(closed.print) === JSON.stringify(closed.theses) &&
        closed.search === open.search && closed.theses.every(t => closed.search.includes(t)) &&
        closed.tts.length === 0 && open.tts.length === 5 &&
        JSON.stringify(closed.speakable) === JSON.stringify(open.speakable), { closed, open });
      await page.keyboard.press('Space');
      const reclosed = await snapshot();
      record(checks, 'summary-publication-reclosed-' + id, 'print-search', 'keyboard reclosure restores all projections',
        JSON.stringify(reclosed) === JSON.stringify(closed), { route, print: reclosed.print, tts: reclosed.tts });
      const negative = await page.evaluate(() => {
        const api = GBReaderProjection;
        const card = document.querySelector('.summary-card[data-gb-summary-owner="1"]');
        const list = card.querySelector('.summary-card__body');
        const panel = list.parentElement;
        const root = api.getRoot();
        const button = card.querySelector('.gb-summary-toggle');
        const attrs = ['hidden', 'data-reader-exclude', 'data-search-policy', 'data-print-policy', 'data-no-speech'];
        const previous = attrs.map(name => [name, panel.getAttribute(name)]);
        const screen = () => [card.dataset.gbSummaryOpen, panel.getAttribute('aria-hidden'), panel.inert, button.getAttribute('aria-expanded')];
        const closedScreen = JSON.stringify(['false', 'true', true, 'false']);
        const beforeScreen = screen();
        const fixture = document.createElement('li');
        fixture.innerHTML = '<p id="summary-projection-positive">SUMMARY_POSITIVE <span hidden>SUMMARY_INLINE_HIDDEN</span><span data-search-policy="exclude">SUMMARY_INLINE_SEARCH</span></p>' +
          '<p id="summary-projection-hidden" hidden>SUMMARY_HIDDEN</p><p id="summary-projection-aria" aria-hidden="true" data-print-policy="include">SUMMARY_ARIA</p>' +
          '<p id="summary-projection-reader" data-reader-exclude>SUMMARY_READER</p><p id="summary-projection-search" data-search-policy="exclude">SUMMARY_SEARCH_ONLY_EXCLUDE</p>' +
          '<p id="summary-projection-print" data-print-policy="exclude">SUMMARY_PRINT_ONLY_EXCLUDE</p><div class="quiz-wrapper"><p id="summary-projection-quiz">SUMMARY_QUIZ</p></div>';
        const fake = document.createElement('section');
        fake.innerHTML = '<div class="gb-summary-motion" aria-hidden="true" inert><p id="summary-projection-fake">SUMMARY_FAKE</p></div>';
        const restore = () => previous.forEach(([name, value]) => value === null ? panel.removeAttribute(name) : panel.setAttribute(name, value));
        const capture = () => {
          api.refresh();
          const print = api.getPrintNodes().filter(e => fixture.contains(e) || fake.contains(e)).map(e => e.id);
          const search = api.getSearchText();
          const tts = api.getTtsSegments().some(s => fixture.contains(s.element) || fake.contains(s.element));
          return { print, searchPositive: search.includes('SUMMARY_POSITIVE'),
            searchPrintOnly: search.includes('SUMMARY_PRINT_ONLY_EXCLUDE'),
            searchLeak: /SUMMARY_(?:INLINE_HIDDEN|INLINE_SEARCH|HIDDEN|ARIA|READER|SEARCH_ONLY_EXCLUDE|QUIZ|FAKE)/.test(search),
            tts, noSpeech: panel.hasAttribute('data-no-speech'), closed: JSON.stringify(screen()) === closedScreen };
        };
        const states = {};
        // Each override is tested on the same closed, genuinely owned panel;
        // refresh() materializes data-no-speech from data-reader-exclude.
        // Restore authored AND derived attributes between independent fixtures.
        try {
          list.append(fixture); root.append(fake);
          for (const [name, attr, value] of [
            ['normal', null, null], ['hidden', 'hidden', ''],
            ['reader-exclude', 'data-reader-exclude', ''],
            ['search-exclude', 'data-search-policy', 'exclude'],
            ['print-exclude', 'data-print-policy', 'exclude'],
            ['no-speech', 'data-no-speech', ''],
          ]) {
            restore();
            if (attr) panel.setAttribute(attr, value);
            states[name] = capture();
          }
          restore();
          const target = button.getAttribute('aria-controls');
          try {
            button.setAttribute('aria-controls', target + '-unrelated');
            states.mismatched = capture();
          } finally {
            button.setAttribute('aria-controls', target);
          }
          states.restored = capture();
        } finally {
          restore(); fixture.remove(); fake.remove(); api.refresh();
        }
        return { states, unmodified: previous.every(([, value]) => value === null),
          closedBefore: JSON.stringify(beforeScreen) === closedScreen,
          closedAfter: JSON.stringify(screen()) === closedScreen,
          attrsRestored: previous.every(([name, value]) => panel.getAttribute(name) === value),
          noFixtureLeak: !/SUMMARY_(?:POSITIVE|INLINE_HIDDEN|INLINE_SEARCH|HIDDEN|ARIA|READER|SEARCH_ONLY_EXCLUDE|PRINT_ONLY_EXCLUDE|QUIZ|FAKE)/.test(api.getSearchText()) };
      });
      const permittedPrint = ['summary-projection-positive','summary-projection-search'];
      const statePass = (state, print, search) => state?.closed === true &&
        JSON.stringify(state.print) === JSON.stringify(print ? permittedPrint : []) &&
        state.searchPositive === search && state.searchPrintOnly === search && !state.searchLeak && !state.tts;
      for (const [name, print, search] of [
        ['normal', true, true], ['hidden', false, false], ['reader-exclude', false, false],
        ['search-exclude', true, false], ['print-exclude', false, true], ['no-speech', false, false], ['mismatched', false, false],
      ]) {
        record(checks, 'summary-publication-' + (name === 'normal' ? 'negative-' : 'precedence-' + name + '-') + id,
          'print-search', 'owned fold respects nested/fake exclusions and explicit panel policy: ' + name,
          negative.unmodified && negative.closedBefore && statePass(negative.states[name], print, search) &&
          negative.states[name].noSpeech === (name === 'reader-exclude' || name === 'no-speech'), negative.states[name]);
      }
      record(checks, 'summary-publication-precedence-restored-' + id, 'print-search', 'restore exact panel policy; remove diagnostic fixtures; preserve closed disclosure',
        negative.attrsRestored && negative.closedAfter && negative.noFixtureLeak && statePass(negative.states.restored, true, true) &&
        !negative.states.restored.noSpeech, negative);
    } finally { await context.close(); }
  }
}

async function runSpeakableAuthorityCase(browser, origin, checks) {
  // 1. No-runtime positive control: /articles/lot-i-sodom/ ships all 4 canonical
  // selectors and every selector resolves to allowed in-scope nodes even without JS.
  {
    const noJsContext = await browser.newContext({ viewport: { width: 1440, height: 900 }, javaScriptEnabled: false });
    try {
      const page = await noJsContext.newPage();
      await page.goto(`${origin}/articles/lot-i-sodom/`, { waitUntil: 'domcontentloaded', timeout: 60000 });
      const raw = await page.evaluate(() => {
        const schemaSelectors = [];
        document.querySelectorAll('script[type="application/ld+json"]').forEach((script) => {
          let payload;
          try { payload = JSON.parse(script.textContent || 'null'); } catch { return; }
          const visit = (value) => {
            if (!value || typeof value !== 'object') return;
            if (value.speakable?.cssSelector) schemaSelectors.push(value.speakable.cssSelector);
            Object.values(value).forEach(visit);
          };
          visit(payload);
        });
        const flat = schemaSelectors.flat();
        const root = document.querySelector('[data-reader-root] article.article-body, article.article-body');
        const owner = root?.closest('[data-reader-root],main') || root;
        const excludeSel = 'nav,aside,footer,[hidden],[aria-hidden="true"],[data-pagefind-ignore],[data-reader-exclude],[data-no-speech],[data-speakable-policy="exclude"]';
        const perSelector = flat.map((selector) => {
          const matches = Array.from(document.querySelectorAll(selector));
          const allowed = matches.length > 0 && matches.every((node) => {
            if (!owner || !owner.contains(node)) return false;
            if (!root.contains(node) && !node.matches('h1,.article-lead')) return false;
            return !node.closest(excludeSel);
          });
          return { selector, count: matches.length, allowed };
        });
        return { flat, perSelector, ok: flat.length === 4 && perSelector.every((entry) => entry.allowed) };
      });
      const jsContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      await installSpeechFixture(jsContext);
      try {
        const jsPage = await jsContext.newPage();
        await jsPage.goto(`${origin}/articles/lot-i-sodom/`, { waitUntil: 'domcontentloaded', timeout: 60000 });
        await jsPage.waitForFunction(
          () => window.GBReaderProjection?.version === 1 && document.documentElement.getAttribute('data-gb-reader-projection-ready') === '1',
          null,
          { timeout: 15000 },
        );
        const expectedArgon = await jsPage.evaluate(() => Boolean(document.querySelector('[data-gb-reader-desktop-bootstrap]')));
        if (expectedArgon) {
          await jsPage.waitForFunction(
            () => document.body.classList.contains('np-w57-ready') && Boolean(window.__NP_UNIVERSAL_PREVIEW__?.ready) && Boolean(window.__NP_W57_ANNOTATIONS__?.ready),
            null,
            { timeout: 15000 },
          );
        }
        await jsPage.evaluate(() => window.GBReaderProjection.refresh());
        const jsState = await snapshot(jsPage);
        record(
          checks,
          'speakable-auth-01',
          'speakable',
          'no-runtime positive control on Lot ships zero dead selectors and keeps full bidirectional parity after runtime sync',
          raw.ok
            && JSON.stringify(jsState.effectiveSelectors) === JSON.stringify(['h1', '.article-lead', '.summary-card', '[data-speakable]'])
            && jsState.speakableTargetsEqual === true,
          { raw, jsEffective: jsState.effectiveSelectors, jsTargetsEqual: jsState.speakableTargetsEqual },
        );
      } finally {
        await jsContext.close();
      }
    } finally {
      await noJsContext.close();
    }
  }

  // 2. Zero-match default pruning: Hermenevtika authors the generic 4-selector list,
  // but has no .article-lead; runtime must prune .article-lead rather than returning early.
  {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await installSpeechFixture(context);
    try {
      const page = await context.newPage();
      await page.goto(`${origin}${ROUTES[0].route}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await page.waitForFunction(
        () => window.GBReaderProjection?.version === 1 && document.documentElement.getAttribute('data-gb-reader-projection-ready') === '1',
        null,
        { timeout: 15000 },
      );
      const expectedArgon = await page.evaluate(() => Boolean(document.querySelector('[data-gb-reader-desktop-bootstrap]')));
      if (expectedArgon) {
        await page.waitForFunction(
          () => document.body.classList.contains('np-w57-ready') && Boolean(window.__NP_UNIVERSAL_PREVIEW__?.ready) && Boolean(window.__NP_W57_ANNOTATIONS__?.ready),
          null,
          { timeout: 15000 },
        );
      }
      await page.evaluate(() => window.GBReaderProjection.refresh());
      const state = await snapshot(page);
      const leadCount = await page.evaluate(() => document.querySelectorAll('.article-lead').length);
      record(
        checks,
        'speakable-auth-02',
        'speakable',
        'zero-match generic default selector (.article-lead) is pruned on Hermenevtika',
        leadCount === 0
          && JSON.stringify(state.authoredStamped) === JSON.stringify(['h1', '.article-lead', '.summary-card', '[data-speakable]'])
          && JSON.stringify(state.effectiveSelectors) === JSON.stringify(['h1', '.summary-card', '[data-speakable]'])
          && JSON.stringify(state.schemaSelectors) === JSON.stringify([['h1', '.summary-card', '[data-speakable]']])
          && state.speakableTargetsEqual === true,
        { leadCount, authoredStamped: state.authoredStamped, effective: state.effectiveSelectors, schema: state.schemaSelectors, targetsEqual: state.speakableTargetsEqual },
      );
    } finally {
      await context.close();
    }
  }

  // 3. Same-class outside-root negative fixture on both non-default (Antisovetov)
  // and default-derived (Hermenevtika) routes: injecting an outside-root <aside>
  // sharing a speakable class must prune that class selector so global document
  // queries never leak outside-root nodes, and removing the aside restores it.
  for (const fixtureCase of [
    { id: 'antisovetov', route: '/articles/20-antisovetov-pastoru/', leakClass: 'series-overview', before: ['h1', '.series-overview', '[data-speakable]'], during: ['h1', '[data-speakable]'] },
    { id: 'herm', route: '/articles/hermenevticheskaya-otsenka-hristotsentrichnoy-germenevtiki/', leakClass: 'summary-card', before: ['h1', '.summary-card', '[data-speakable]'], during: ['h1', '[data-speakable]'] },
  ]) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await installSpeechFixture(context);
    try {
      const page = await context.newPage();
      await page.goto(`${origin}${fixtureCase.route}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await page.waitForFunction(
        () => window.GBReaderProjection?.version === 1 && document.documentElement.getAttribute('data-gb-reader-projection-ready') === '1',
        null,
        { timeout: 15000 },
      );
      await page.evaluate(() => window.GBReaderProjection.refresh());
      const before = await snapshot(page);
      await page.evaluate((leakClass) => {
        const leakAside = document.createElement('aside');
        leakAside.id = 'speakable-outside-leak-fixture';
        leakAside.className = leakClass;
        leakAside.textContent = 'OUTSIDE_ROOT_LEAK_FIXTURE';
        document.body.append(leakAside);
        window.GBReaderProjection.refresh();
      }, fixtureCase.leakClass);
      const during = await snapshot(page);
      const leakTargetReached = await page.evaluate(() => {
        const leakAside = document.getElementById('speakable-outside-leak-fixture');
        if (!leakAside) return true;
        const selectors = [];
        document.querySelectorAll('script[type="application/ld+json"]').forEach((script) => {
          try {
            const payload = JSON.parse(script.textContent || 'null');
            const visit = (value) => {
              if (!value || typeof value !== 'object') return;
              if (Array.isArray(value.speakable?.cssSelector)) selectors.push(...value.speakable.cssSelector);
              Object.values(value).forEach(visit);
            };
            visit(payload);
          } catch {}
        });
        return selectors.some((sel) => {
          try { return Array.from(document.querySelectorAll(sel)).includes(leakAside); } catch { return false; }
        }) || window.GBReaderProjection.getSpeakableNodes().includes(leakAside);
      });
      await page.evaluate(() => {
        document.getElementById('speakable-outside-leak-fixture')?.remove();
        window.GBReaderProjection.refresh();
      });
      const after = await snapshot(page);
      record(
        checks,
        `speakable-auth-03-${fixtureCase.id}`,
        'speakable',
        `same-class outside-root aside (${fixtureCase.leakClass}) is blocked from emitted schema and restored on removal`,
        JSON.stringify(before.effectiveSelectors) === JSON.stringify(fixtureCase.before)
          && JSON.stringify(during.effectiveSelectors) === JSON.stringify(fixtureCase.during)
          && JSON.stringify(during.schemaSelectors) === JSON.stringify([fixtureCase.during])
          && during.speakableTargetsEqual === true
          && leakTargetReached === false
          && JSON.stringify(after.effectiveSelectors) === JSON.stringify(fixtureCase.before)
          && after.speakableTargetsEqual === true,
        { before: before.effectiveSelectors, during: during.effectiveSelectors, after: after.effectiveSelectors, leakTargetReached, duringEqual: during.speakableTargetsEqual },
      );
    } finally {
      await context.close();
    }
  }

  // 4. All-dead / all-excluded authored list negative fixture: no dead fallback
  // may survive into getEffectiveSpeakableSelectors() or schemaSelectors.
  {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await installSpeechFixture(context);
    try {
      const page = await context.newPage();
      await page.goto(`${origin}${ROUTES[0].route}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await page.waitForFunction(
        () => window.GBReaderProjection?.version === 1 && document.documentElement.getAttribute('data-gb-reader-projection-ready') === '1',
        null,
        { timeout: 15000 },
      );
      const stampedFound = await page.evaluate(() => {
        const script = document.querySelector('script[data-gb-authored-speakable]');
        if (!script) return false;
        script.setAttribute('data-gb-authored-speakable', JSON.stringify(['.nonexistent-speakable-fixture', 'aside']));
        window.GBReaderProjection.refresh();
        return true;
      });
      const state = await snapshot(page);
      record(
        checks,
        'speakable-auth-04',
        'speakable',
        'all-dead or excluded authored selectors leave zero dead selectors in effective list or JSON-LD',
        stampedFound
          && state.effectiveSelectors.length === 0
          && state.speakableCount === 0
          && state.schemaSelectors.length === 0,
        { stampedFound, effective: state.effectiveSelectors, speakableCount: state.speakableCount, schemaSelectors: state.schemaSelectors },
      );
    } finally {
      await context.close();
    }
  }
}

const { server, origin } = await startServer();
const browser = await chromium.launch({ headless: true });
const checks = [];
try {
  for (const route of ROUTES) {
    for (const viewport of VIEWPORTS) await runRouteCase(browser, origin, route, viewport, checks);
  }
  await runBridgeCase(browser, origin, checks);
  await runPrintPolicyCase(browser, origin, checks);
  await runSummaryPublicationCase(browser, origin, checks);
  await runSpeakableAuthorityCase(browser, origin, checks);
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}

assert.ok(checks.length >= 140, `ReaderProjection browser contract requires at least 140 checks, got ${checks.length}`);
assert.equal(new Set(checks.map((item) => item.id)).size, checks.length, 'browser check IDs must be unique');
const failed = checks.filter((item) => !item.pass);
const summary = {
  sha: process.env.GITHUB_SHA || null,
  routes: ROUTES.length,
  viewports: VIEWPORTS.length,
  checks: checks.length,
  passed: checks.length - failed.length,
  failed: failed.length,
};
fs.writeFileSync(path.join(REPORTS, 'reader-projection-browser-contract.json'), JSON.stringify({ summary, checks }, null, 2));
const markdown = [
  '# ReaderProjection browser contract', '',
  `- SHA: \`${summary.sha || 'local'}\``,
  `- Routes: **${summary.routes}**`,
  `- Viewports: **${summary.viewports}**`,
  `- Checks: **${summary.checks}**`,
  `- Passed: **${summary.passed}**`,
  `- Failed: **${summary.failed}**`, '',
  '| ID | Area | Result | Description |',
  '|---|---|---|---|',
  ...checks.map((item) => `| ${item.id} | ${item.area} | ${item.pass ? 'PASS' : 'FAIL'} | ${item.description.replace(/\|/g, '\\|')} |`),
].join('\n');
fs.writeFileSync(path.join(REPORTS, 'reader-projection-browser-contract.md'), markdown);
checks.forEach((item) => console.log(`[READER-PROJECTION-BROWSER] ${item.pass ? 'PASS' : 'FAIL'} ${item.id} ${item.area} :: ${item.description}`));
console.log('[READER-PROJECTION-BROWSER-SUMMARY]', JSON.stringify(summary));
assert.equal(failed.length, 0, `ReaderProjection browser contract failed: ${failed.map((item) => item.id).join(', ')}`);
console.log('ReaderProjection browser contract: PASS');
