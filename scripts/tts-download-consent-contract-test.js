#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const read = (relative) => fs.readFileSync(path.join(ROOT, relative), 'utf8');
const revision = (source) => crypto.createHash('md5').update(source).digest('hex').slice(0, 8);

function ordered(source, values) {
  let cursor = -1;
  for (const value of values) {
    cursor = source.indexOf(value, cursor + 1);
    if (cursor < 0) return false;
  }
  return true;
}

function validate(engine, worker, css) {
  const problems = [];
  const requireText = (label, source, value) => { if (!source.includes(value)) problems.push(label); };
  const requireRegex = (label, source, pattern) => { if (!pattern.test(source)) problems.push(label); };

  for (const [label, value] of [
    ['engine: persistent opt-out key', "MODEL_DOWNLOAD_OPTOUT_KEY = 'gbx-vosk-warmup'"],
    ['engine: persistent refusal recorded', 'setModelDownloadOptOut(true);'],
    ['engine: per-document client id', 'var CLIENT_ID ='],
    ['engine: SharedWorker preferred', "new SharedWorker(WORKER_SRC, 'gb-vosk-tts')"],
    ['engine: Dedicated Worker fallback', "new Worker(WORKER_SRC, { name: 'gb-vosk-tts' })"],
    ['engine: worker mode exposed', 'workerMode: state.workerMode'],
    ['engine: SharedWorker heartbeat', "type: 'ping', clientId: CLIENT_ID"],
    ['engine: addressed protocol', 'message.clientId = CLIENT_ID;'],
    ['engine: terminal load cancellation', "send({ type: 'cancel-load' });"],
    ['engine: terminal local teardown', 'terminateWorker(error);'],
    ['engine: compact refusal action', "actionLabel = 'Не загружать'"],
    ['engine: playback truth gate', 'function resolvePlaybackTruth()'],
    ['engine: verified active reassurance copy', 'Системный голос уже работает'],
    ['engine: unstarted loading copy without speech claim', 'Локальная модель · около 280 МБ'],
    ['engine: user cancellation distinguished', 'userCancelled: true'],
    ['engine: status lifecycle event', 'gb:vosk-status'],
  ]) requireText(label, engine, value);
  if (/else if \(name === 'loading'\)[\s\S]{0,160}meta = 'Системный голос уже работает/.test(engine)) {
    problems.push('engine: loading unconditionally claims system voice works');
  }

  if (!ordered(engine, [
    "new SharedWorker(WORKER_SRC, 'gb-vosk-tts')",
    "new Worker(WORKER_SRC, { name: 'gb-vosk-tts' })",
  ])) problems.push('engine: SharedWorker is not attempted before Dedicated Worker');
  if (!ordered(engine, [
    'function cancelLoading(options)',
    "send({ type: 'cancel-load' });",
    'terminateWorker(error);',
    "finishStatus('cancelled');",
  ])) problems.push('engine: cancellation order drifted');
  requireRegex('engine: opt-out checked before worker start', engine, /if\s*\(modelDownloadOptedOut\(\)\)[\s\S]{0,300}Promise\.reject\(createCancelledError/);

  for (const [label, value] of [
    ['worker: shared scope support', "var IS_SHARED_SCOPE = 'onconnect' in self;"],
    ['worker: MessagePort registry', 'var clients = new Map();'],
    ['worker: stale-client TTL', 'var CLIENT_TTL_MS = 120000;'],
    ['worker: stale-client pruning', 'function pruneClients()'],
    ['worker: MessagePort attach', 'function attachPort(port)'],
    ['worker: addressed send', 'function send(port, type, detail, transfer)'],
    ['worker: unique cross-client job key', 'function messageJobKey(port, message)'],
    ['worker: load-client ownership', 'loadClients: new Set()'],
    ['worker: serialized ONNX synthesis', 'synthQueue: Promise.resolve()'],
    ['worker: SharedWorker connect listener', 'self.onconnect = function (event)'],
    ['worker: Dedicated Worker adapter', 'var dedicatedPort ='],
    ['worker: abort controller', 'new AbortController()'],
    ['worker: abortable model request', "fetch(MODEL_URL, state.loadController ? { signal: state.loadController.signal } : undefined)"],
    ['worker: integrity verification', "self.crypto.subtle.digest('SHA-256', buffer)"],
    ['worker: archive extraction', 'self.fflate.unzipSync'],
    ['worker: IndexedDB cache read', 'function idbGet(key)'],
    ['worker: IndexedDB cache write', 'function idbSet(key, value)'],
    ['worker: ONNX sessions', 'self.ort.InferenceSession.create'],
    ['worker: addressed transferable WAV', "send(port, 'audio', { id: id, wav: buffer }, [buffer]);"],
  ]) requireText(label, worker, value);
  if (!ordered(worker, [
    'state.synthQueue = state.synthQueue.catch(function () {})',
    'return synthesize(message, port);',
  ])) problems.push('worker: synthesis is not serialized through the queue');

  if (/InferenceSession|unzipSync|model-quant\.zip|indexedDB\.open|readerVoskFetch|installOneShotUnzip/.test(engine)) {
    problems.push('engine: heavyweight model ownership leaked into document client');
  }
  if (/\b(?:alert|confirm|prompt)\s*\(/.test(engine)) problems.push('engine: blocking browser dialog is forbidden');

  for (const [label, pattern] of [
    ['css: fixed compact card', /\.gb-tts-download-notice\{[\s\S]{0,500}position:fixed/],
    ['css: bounded mobile width', /width:min\(430px,calc\(100vw - 24px\)\)/],
    ['css: informational root non-blocking', /\.gb-tts-download-notice\.is-visible\{[\s\S]{0,180}pointer-events:none/],
    ['css: action clickable', /\.gb-tts-download-notice__action\{[\s\S]{0,140}pointer-events:auto/],
    ['css: dark theme', /html\.dark \.gb-tts-download-notice/],
    ['css: coarse target', /@media \(pointer:coarse\)[\s\S]{0,160}min-height:44px/],
    ['css: mobile controls clearance', /@media \(max-width:480px\)[\s\S]{0,300}bottom:max\(92px/],
    ['css: reduced motion', /@media \(prefers-reduced-motion:reduce\)/],
    ['css: keyboard focus', /\.gb-tts-download-notice__action:focus-visible/],
  ]) requireRegex(label, css, pattern);

  const cssMatch = engine.match(/NOTICE_CSS_URL\s*=\s*['"][^'"]+\?v=([a-f0-9]{8})['"]/);
  if (!cssMatch || cssMatch[1] !== revision(css)) problems.push(`engine: stylesheet revision drift (${cssMatch?.[1] || 'missing'} != ${revision(css)})`);
  const workerMatch = engine.match(/WORKER_SRC\s*=\s*['"][^'"]+\?v=([a-f0-9]{8})['"]/);
  if (!workerMatch || workerMatch[1] !== revision(worker)) problems.push(`engine: Worker revision drift (${workerMatch?.[1] || 'missing'} != ${revision(worker)})`);

  return problems;
}

const sources = {
  engine: read('js/vosk-tts-engine.js'),
  worker: read('js/vosk-tts-worker.js'),
  css: read('css/tts-download-notice.css'),
};
assert.deepEqual(validate(sources.engine, sources.worker, sources.css), [], 'baseline SharedWorker consent contract must pass');

const mutations = [
  ['SharedWorker preference removed', { engine: sources.engine.replace("new SharedWorker(WORKER_SRC, 'gb-vosk-tts')", 'null') }],
  ['Dedicated fallback removed', { engine: sources.engine.replace("new Worker(WORKER_SRC, { name: 'gb-vosk-tts' })", 'null') }],
  ['client id removed', { engine: sources.engine.replace('message.clientId = CLIENT_ID;', '') }],
  ['heartbeat removed', { engine: sources.engine.replace("type: 'ping', clientId: CLIENT_ID", "type: 'noop'") }],
  ['stale-client pruning removed', { worker: sources.worker.replace('function pruneClients()', 'function missingPruneClients()') }],
  ['worker job isolation removed', { worker: sources.worker.replace('function messageJobKey(port, message)', 'function missingJobKey(port, message)') }],
  ['synthesis queue removed', { worker: sources.worker.replace('synthQueue: Promise.resolve()', 'synthQueue: null') }],
  ['worker network request loses AbortSignal', { worker: sources.worker.replace('{ signal: state.loadController.signal }', '{}') }],
  ['persistent refusal removed', { engine: sources.engine.replace('setModelDownloadOptOut(true)', 'void 0') }],
  ['cancel stops being terminal', { engine: sources.engine.replace(/(function cancelLoading\(options\)[\s\S]{0,800}?)terminateWorker\(error\);/, '$1void error;') }],
  ['ONNX returns to document client', { engine: `${sources.engine}\nort.InferenceSession.create(new ArrayBuffer(0));` }],
  ['notice intercepts PLAY', { css: sources.css.replace('pointer-events:none;\n  transform:translate(-50%,0)', 'pointer-events:auto;\n  transform:translate(-50%,0)') }],
  ['stylesheet revision drifts', { engine: sources.engine.replace(/(NOTICE_CSS_URL\s*=\s*['"][^'"]+\?v=)[a-f0-9]{8}/, '$100000000') }],
  ['Worker revision drifts', { engine: sources.engine.replace(/(WORKER_SRC\s*=\s*['"][^'"]+\?v=)[a-f0-9]{8}/, '$100000000') }],
  ['unconditional loading playback claim returns', { engine: sources.engine.replace(/else if \(name === 'loading'\)[\s\S]{0,220}meta = truth\.nativeStarted/, "else if (name === 'loading') {\ntitle = 'Улучшенный голос загружается';\nmeta = 'Системный голос уже работает · около 280 МБ';\n//") }],
];

for (const [name, changes] of mutations) {
  const problems = validate(changes.engine || sources.engine, changes.worker || sources.worker, changes.css || sources.css);
  assert.ok(problems.length > 0, `${name}: mutation must be rejected`);
}

console.log(`TTS SharedWorker-first consent contract: PASS (${mutations.length} adversarial mutations rejected).`);

// Legacy article player: execute the real closure with deterministic timers and
// speech events. No browser, network, or production mutation is needed here.
const vm = require('node:vm');
function legacyFixture(source, initialVoices = true, policy = null, paragraphCount = 7) {
  const start = source.indexOf(';!function(){"use strict";\n/* §1.2 TTS');
  const end = source.indexOf(';!function(){"use strict";\n/* §1.5', start);
  assert.ok(start >= 0 && end > start, 'legacy TTS closure not found');
  let now = 0, id = 0;
  const jobs = new Map();
  const timer = (fn, ms, repeat = false) => {
    const key = ++id;
    jobs.set(key, { fn, at: now + ms, ms, repeat });
    return key;
  };
  const clear = key => jobs.delete(key);
  function advance(ms) {
    const target = now + ms;
    let guard = 0;
    for (;;) {
      const next = [...jobs].sort((a, b) => a[1].at - b[1].at)[0];
      if (!next || next[1].at > target) break;
      assert.ok(++guard < 10000, 'timer loop did not converge');
      const [key, job] = next;
      now = job.at;
      if (job.repeat) job.at += job.ms;
      else jobs.delete(key);
      job.fn();
    }
    now = target;
  }
  function eventTarget() {
    const events = new Map();
    return {
      addEventListener(name, fn) { if (!events.has(name)) events.set(name, new Set()); events.get(name).add(fn); },
      removeEventListener(name, fn) { events.get(name)?.delete(fn); },
      emit(name, event) { for (const fn of [...(events.get(name) || [])]) fn(event); },
      count(name) { return events.get(name)?.size || 0; },
    };
  }
  function element(text = '') {
    const classes = new Set();
    return Object.assign(eventTarget(), {
      textContent: text, style: {},
      classList: { add: x => classes.add(x), remove: x => classes.delete(x), contains: x => classes.has(x) },
      setAttribute() {}, getAttribute() { return null; }, scrollIntoView() {}, closest() { return null; },
    });
  }
  const elements = new Map(), overlay = element();
  overlay.querySelector = selector => {
    if (!elements.has(selector)) elements.set(selector, element());
    return elements.get(selector);
  };
  const paras = Array.from({ length: paragraphCount }, (_, i) => element('A substantive paragraph for reading with index ' + i));
  const body = element();
  body.querySelectorAll = selector => selector === 'p' ? paras : paras.filter(p => p.classList.contains('gbx-speaking'));
  body.querySelector = () => null;
  const document = Object.assign(eventTarget(), { body: element(), querySelector: s => s === 'article' ? body : null, createElement: () => overlay, hidden: false });
  let mounted = false;
  document.body.appendChild = () => { mounted = true; };
  document.body.getAttribute = name => name === 'data-tts-policy' ? policy : null;
  const window = eventTarget(), speech = eventTarget();
  const russianVoice = { name: 'Russian', lang: 'ru-RU' };
  const m = { speaks: [], cancels: 0, pauses: 0, resumes: 0, voices: initialVoices ? [russianVoice] : [], active: null, sticky: false };
  Object.assign(speech, {
    getVoices: () => m.voices,
    speak(u) { m.speaks.push(u); m.active = u; },
    cancel() { m.cancels++; m.active = null; },
    pause() { m.pauses++; }, resume() { m.resumes++; },
  });
  Object.defineProperty(speech, 'speaking', { get: () => m.sticky || !!m.active });
  window.speechSynthesis = speech;
  vm.runInNewContext(source.slice(start, end), {
    window, document, location: { pathname: '/nagornaya/nakhodki/' }, navigator: { userAgent: 'Chrome' },
    localStorage: { getItem() { return null; }, setItem() {} }, speechSynthesis: speech,
    SpeechSynthesisUtterance: class { constructor(text) { this.text = text; } },
    setTimeout: (fn, ms) => timer(fn, ms), clearTimeout: clear,
    setInterval: (fn, ms) => timer(fn, ms, true), clearInterval: clear,
  });
  const click = selector => overlay.querySelector(selector).emit('click');
  return {
    m, advance, mounted, play: () => click('.gbx-tts-play'), close: () => click('.gbx-tts-close'), speed: () => click('.gbx-tts-speed'),
    hide: () => window.emit('pagehide', { persisted: true }), show: () => window.emit('pageshow', { persisted: true }),
    emitVoices: () => speech.emit('voiceschanged'), listeners: () => speech.count('voiceschanged'),
    visibility: hidden => { document.hidden = hidden; document.emit('visibilitychange'); },
    highlights: () => body.querySelectorAll('.gbx-speaking').length,
  };
}
const legacySource = read('js/site.js');
const legacyCases = [
  ['close-before-start', true, x => { x.play(); x.close(); x.advance(240); return x.m.speaks.length === 0; }],
  ['pause-before-start', true, x => { x.play(); x.play(); x.advance(240); return x.m.speaks.length === 0; }],
  ['pagehide-before-start', true, x => { x.play(); const c = x.m.cancels; x.hide(); x.advance(240); return x.m.speaks.length === 0 && x.m.cancels > c; }],
  ['close-during-speed', true, x => { x.play(); x.advance(110); x.speed(); x.close(); x.advance(400); return x.m.speaks.length === 1; }],
  ['pagehide-during-nested-retry', true, x => { x.play(); x.advance(110); x.m.sticky = true; x.speed(); x.advance(140); const c = x.m.cancels; x.hide(); x.m.sticky = false; x.advance(350); return x.m.speaks.length === 1 && x.m.cancels > c; }],
  ['voice-event-after-close', false, x => { x.play(); x.close(); x.m.voices = [{ name: 'Russian', lang: 'ru-RU' }]; x.emitVoices(); x.advance(250); return x.m.speaks.length === 0 && x.listeners() === 1; }],
  ['voice-poll-after-pagehide', false, x => { x.play(); const c = x.m.cancels; x.hide(); x.advance(3200); return x.m.speaks.length === 0 && x.m.cancels > c && x.listeners() === 1; }],
  ['normal-start-pause-resume', true, x => { x.play(); x.advance(120); const c = x.m.cancels; x.play(); x.advance(100); x.play(); x.advance(150); return x.m.speaks.length === 2 && x.m.speaks[0].text === x.m.speaks[1].text && x.m.cancels > c; }],
  ['speed-restarts-once', true, x => { x.play(); x.advance(110); x.speed(); x.speed(); x.advance(420); return x.m.speaks.length === 2 && x.m.speaks[1].rate === 1.5 && x.m.speaks[0].text === x.m.speaks[1].text; }],
  ['pagehide-explicit-replay', true, x => { x.play(); x.advance(110); const old = x.m.active, c = x.m.cancels; x.hide(); x.show(); old.onend(); x.advance(150); const stopped = x.m.speaks.length === 1 && x.m.cancels > c; x.play(); x.advance(150); return stopped && x.m.speaks.length === 2 && x.m.speaks[0].text === x.m.speaks[1].text; }],
  ['normal-next-paragraph', true, x => { x.play(); x.advance(110); x.m.active.onend(); x.advance(100); return x.m.speaks.length === 2 && x.m.speaks[0].text !== x.m.speaks[1].text; }],
  ['close-reopen-replay', true, x => { x.play(); x.advance(110); x.close(); x.play(); x.play(); x.advance(150); return x.m.speaks.length === 2 && x.m.speaks[0].text === x.m.speaks[1].text; }],
  ['voice-arrives-and-starts-once', false, x => { x.play(); x.m.voices = [{ name: 'Russian', lang: 'ru-RU' }]; x.emitVoices(); x.advance(3200); return x.m.speaks.length === 1 && x.listeners() === 1; }],
  ['no-voice-timeout-and-listener-cleanup', false, x => { x.play(); x.advance(3100); return x.m.speaks.length === 1 && x.listeners() === 1; }],
  ['late-old-end-after-speed', true, x => { x.play(); x.advance(100); const old = x.m.active; x.speed(); old.onend(); x.advance(300); return x.m.speaks.length === 2 && x.m.speaks[0].text === x.m.speaks[1].text; }],
  ['pagehide-stops-keepalive-and-highlight', true, x => { x.play(); x.advance(120); x.hide(); const c = x.m.cancels, pauses = x.m.pauses, resumes = x.m.resumes; x.advance(26000); return x.m.speaks.length === 1 && x.m.cancels === c && x.m.pauses === pauses && x.m.resumes === resumes && x.highlights() === 0; }],
  ['hidden-keepalive-stays-paused', true, x => { x.play(); x.advance(150); x.visibility(true); const p=x.m.pauses,r=x.m.resumes; x.advance(40000); return x.m.pauses===p && x.m.resumes===r; }],
  ['visible-return-resumes-and-keeps-alive', true, x => { x.play(); x.advance(150); x.visibility(true); x.advance(14000); const r=x.m.resumes; x.visibility(false); const resumed=x.m.resumes===r+1; x.advance(13000); return resumed && x.m.resumes===r+2 && x.m.speaks.length===1; }],
  ['hidden-pagehide-remains-stopped', true, x => { x.play(); x.advance(150); x.visibility(true); x.hide(); const r=x.m.resumes,c=x.m.cancels; x.advance(40000); x.visibility(false); return x.m.resumes===r && x.m.cancels===c && x.m.speaks.length===1; }],
  ['visible-keepalive-preserved', true, x => { x.play(); x.advance(150); const r=x.m.resumes,p=x.m.pauses; x.advance(14000); return x.m.resumes===r+1 && x.m.pauses===p+1; }],
];
const legacyFailures = [];
for (const [name, voices, check] of legacyCases) {
  const fixture = legacyFixture(legacySource, voices);
  if (!check(fixture)) legacyFailures.push(name);
}
for (const [policy, count, mounted] of [['disabled', 7, false], ['required', 7, true], [null, 2, false]]) {
  if (legacyFixture(legacySource, true, policy, count).mounted !== mounted) legacyFailures.push('capability ' + policy + '/' + count);
}
console.log(`Legacy TTS lifecycle/capability: ${legacyCases.length + 3 - legacyFailures.length}/${legacyCases.length + 3} passed`);
assert.deepEqual(legacyFailures, [], 'legacy TTS lifecycle/capability regressions');

function createStatusNoticeVm({ speechSynthesis = undefined, hasUtterance = false, readerState = null } = {}) {
  const listeners = new Map();
  const dispatched = [];
  const makeNode = (tagName = 'div') => {
    const attrs = new Map();
    const classes = new Set();
    const children = [];
    const nodeListeners = new Map();
    const toAttr = (prop) => 'data-' + String(prop).replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());
    const toProp = (attr) => attr.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
    const dataset = new Proxy({}, {
      get(_, prop) { return attrs.get(toAttr(prop)); },
      set(_, prop, val) { attrs.set(toAttr(prop), String(val)); return true; },
      deleteProperty(_, prop) { attrs.delete(toAttr(prop)); return true; },
    });
    const node = {
      tagName: String(tagName).toUpperCase(),
      hidden: false,
      textContent: '',
      children,
      dataset,
      style: {},
      get className() { return Array.from(classes).join(' '); },
      set className(value) {
        classes.clear();
        String(value || '').split(/\s+/).filter(Boolean).forEach((c) => classes.add(c));
      },
      classList: {
        add: (...names) => names.forEach((n) => classes.add(n)),
        remove: (...names) => names.forEach((n) => classes.delete(n)),
        contains: (n) => classes.has(n),
      },
      setAttribute(name, value) {
        const str = String(value);
        attrs.set(name, str);
        if (name === 'class') {
          classes.clear();
          str.split(/\s+/).filter(Boolean).forEach((c) => classes.add(c));
        }
      },
      getAttribute(name) {
        if (name === 'class') return Array.from(classes).join(' ');
        return attrs.has(name) ? attrs.get(name) : null;
      },
      removeAttribute(name) { attrs.delete(name); },
      appendChild(child) { children.push(child); child.parentNode = node; return child; },
      addEventListener(type, fn) {
        if (!nodeListeners.has(type)) nodeListeners.set(type, []);
        nodeListeners.get(type).push(fn);
      },
      matches: () => false,
      contains: (target) => children.some((c) => c === target || c.contains(target)),
      querySelector(sel) {
        for (const child of children) {
          if (sel.startsWith('.') && child.classList.contains(sel.slice(1))) return child;
          const m = sel.match(/^([a-z]+)\[([^=\]]+)="([^"]+)"\]$/i);
          if (m && child.tagName === m[1].toUpperCase() && child.getAttribute(m[2]) === m[3]) return child;
          const nested = child.querySelector(sel);
          if (nested) return nested;
        }
        return null;
      },
      set innerHTML(_) {
        children.length = 0;
        const icon = makeNode('span'); icon.setAttribute('class', 'gb-tts-download-notice__icon');
        const copy = makeNode('span'); copy.setAttribute('class', 'gb-tts-download-notice__copy');
        const title = makeNode('strong'); title.setAttribute('class', 'gb-tts-download-notice__title');
        const meta = makeNode('span'); meta.setAttribute('class', 'gb-tts-download-notice__meta');
        copy.appendChild(title);
        copy.appendChild(meta);
        const action = makeNode('button'); action.setAttribute('class', 'gb-tts-download-notice__action');
        node.appendChild(icon);
        node.appendChild(copy);
        node.appendChild(action);
      },
    };
    return node;
  };

  const head = makeNode('head');
  const body = makeNode('body');
  const documentElement = makeNode('html');
  documentElement.appendChild(head);
  documentElement.appendChild(body);
  const document = {
    head,
    body,
    documentElement,
    activeElement: null,
    createElement: (tag) => makeNode(tag),
    querySelector: (sel) => body.querySelector(sel) || head.querySelector(sel),
  };

  let activeReaderState = readerState;
  const windowObj = {
    location: { href: 'https://gospod-bog.ru/articles/test/', pathname: '/articles/test/' },
    navigator: {},
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    CustomEvent: class CustomEvent { constructor(type, init = {}) { this.type = type; this.detail = init.detail; } },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    dispatchEvent(evt) {
      dispatched.push(evt);
      for (const fn of listeners.get(evt.type) || []) fn(evt);
      return true;
    },
    GBReaderTTS: { getState: () => activeReaderState },
  };
  if (speechSynthesis) windowObj.speechSynthesis = speechSynthesis;
  if (hasUtterance) windowObj.SpeechSynthesisUtterance = function SpeechSynthesisUtterance() {};

  const ctx = {
    window: windowObj,
    document,
    navigator: windowObj.navigator,
    localStorage: windowObj.localStorage,
    CustomEvent: windowObj.CustomEvent,
    location: windowObj.location,
    setTimeout: () => 1,
    clearTimeout: () => {},
    performance: { now: () => 0 },
    console: { warn() {}, error() {}, log() {} },
  };
  if (speechSynthesis) ctx.speechSynthesis = speechSynthesis;
  if (hasUtterance) ctx.SpeechSynthesisUtterance = windowObj.SpeechSynthesisUtterance;
  windowObj.window = windowObj;
  windowObj.document = document;
  vm.createContext(ctx);
  vm.runInContext(sources.engine, ctx);

  const cluster = read('js/floating-cluster-controller.js');
  const start = cluster.indexOf('  function resolveFallbackPlaybackTruth() {');
  const end = cluster.indexOf('  function showVoskStatus(', start);
  assert.ok(start !== -1 && end !== -1, 'fallback status functions missing in floating-cluster-controller.js');
  let fallbackTtsState = {
    engine: activeReaderState && activeReaderState.engine || null,
    paused: false,
    utterance: null,
    chunks: [],
    nativePlaybackStarted: Boolean(activeReaderState && activeReaderState.nativePlaybackStarted),
    nativePlaybackError: activeReaderState && activeReaderState.nativePlaybackError || null,
    voskPlaybackStarted: Boolean(activeReaderState && activeReaderState.voskPlaybackStarted),
  };
  const fallbackHarness = `
    var fallbackTtsNoticeTimer = null;
    var TTS_NOTICE_CSS_SRC = '/css/tts-download-notice.css?v=test';
    var ttsState = __getTtsState();
    function qs(sel) { return document.querySelector(sel); }
    function speechAvailability() {
      if (!('speechSynthesis' in window) || typeof window.SpeechSynthesisUtterance !== 'function') return 'unavailable';
      try {
        var vs = window.speechSynthesis && typeof window.speechSynthesis.getVoices === 'function' ? window.speechSynthesis.getVoices() : null;
        if (Array.isArray(vs) && vs.length && !vs.some(function (v) { return v && /^ru\\b/i.test(v.lang || ''); })) return 'no-voice';
      } catch (_) {}
      return 'available';
    }
    function ensureFallbackTtsNoticeStyles() {}
    function getFallbackTtsNotice() {
      var el = qs('.gb-tts-download-notice');
      if (!el) {
        el = document.createElement('div');
        el.className = 'gb-tts-download-notice';
        el.innerHTML = 'x';
        document.body.appendChild(el);
      }
      return el;
    }
    ${cluster.slice(start, end)}
    window.__showFallbackTtsStatus = showFallbackTtsStatus;
  `;
  ctx.__getTtsState = () => fallbackTtsState;
  vm.runInContext(fallbackHarness, ctx);

  return {
    engine: windowObj.VoskTTSEngine,
    showFallback: (s, opts) => windowObj.__showFallbackTtsStatus(s, opts),
    setReaderState(next) {
      activeReaderState = next;
      fallbackTtsState.engine = next && next.engine || null;
      fallbackTtsState.nativePlaybackStarted = Boolean(next && next.nativePlaybackStarted);
      fallbackTtsState.nativePlaybackError = next && next.nativePlaybackError || null;
      fallbackTtsState.voskPlaybackStarted = Boolean(next && next.voskPlaybackStarted);
      windowObj.dispatchEvent(new windowObj.CustomEvent('gb:tts-playback-truth', { detail: next }));
    },
    readNotice() {
      const el = document.querySelector('.gb-tts-download-notice');
      return {
        state: el.getAttribute('data-state'),
        nativeState: el.getAttribute('data-native-state'),
        title: el.querySelector('.gb-tts-download-notice__title').textContent,
        meta: el.querySelector('.gb-tts-download-notice__meta').textContent,
      };
    },
    dispatched,
  };
}

const forbiddenFalseActiveRe = /(Системный голос уже работает|Сейчас системный голос|Сейчас используется системный голос|Системный голос работает|Системный голос продолжает работать|Работает улучшенный голос)/;

{
  // Negative control 1: no speechSynthesis API at all
  const vmEnv = createStatusNoticeVm({
    readerState: { engine: null, phase: 'idle', nativePlaybackStarted: false, nativePlaybackError: null, voskPlaybackStarted: false, speechAvailability: 'unavailable' },
  });
  for (const st of ['preparing', 'connected', 'loading', 'disabled', 'save-data', 'cancelled', 'error', 'browser', 'selected']) {
    vmEnv.engine.showStatus(st);
    const r = vmEnv.readNotice();
    assert.doesNotMatch(`${r.title} | ${r.meta}`, forbiddenFalseActiveRe, `engine ${st} falsely claimed active playback without speech API`);
    assert.equal(r.nativeState, 'unavailable', `engine ${st} nativeState should be unavailable`);
    vmEnv.showFallback(st);
    const f = vmEnv.readNotice();
    assert.doesNotMatch(`${f.title} | ${f.meta}`, forbiddenFalseActiveRe, `fallback ${st} falsely claimed active playback without speech API`);
  }
}

{
  // Negative control 2: speechSynthesis exists, speak() has not fired onstart yet
  const vmEnv = createStatusNoticeVm({
    speechSynthesis: { getVoices: () => [{ lang: 'ru-RU', name: 'Russian' }] },
    hasUtterance: true,
    readerState: { engine: 'webspeech', phase: 'starting', nativePlaybackStarted: false, nativePlaybackError: null, voskPlaybackStarted: false, speechAvailability: 'available' },
  });
  vmEnv.engine.showStatus('browser');
  const b = vmEnv.readNotice();
  assert.equal(b.title, 'Запускаем системный голос');
  assert.equal(b.nativeState, 'unstarted');
  vmEnv.engine.showStatus('loading');
  assert.equal(vmEnv.readNotice().meta, 'Локальная модель · около 280 МБ');
  vmEnv.engine.showStatus('selected');
  assert.equal(vmEnv.readNotice().state, 'ready');
  assert.equal(vmEnv.readNotice().title, 'Улучшенный голос выбран');
  vmEnv.showFallback('browser');
  assert.equal(vmEnv.readNotice().title, 'Запускаем системный голос');
  vmEnv.showFallback('selected');
  assert.equal(vmEnv.readNotice().state, 'ready');
  assert.equal(vmEnv.readNotice().title, 'Улучшенный голос выбран');
}

{
  // Negative control 3 & 4: no Russian voice, and native playback error
  const noVoiceVm = createStatusNoticeVm({
    speechSynthesis: { getVoices: () => [{ lang: 'en-US', name: 'English' }] },
    hasUtterance: true,
    readerState: { engine: 'webspeech', phase: 'idle', nativePlaybackStarted: false, nativePlaybackError: null, voskPlaybackStarted: false, speechAvailability: 'no-voice' },
  });
  noVoiceVm.engine.showStatus('preparing');
  assert.equal(noVoiceVm.readNotice().nativeState, 'no-voice');
  assert.match(noVoiceVm.readNotice().meta, /нет доступного русского голоса/);

  const errVm = createStatusNoticeVm({
    speechSynthesis: { getVoices: () => [{ lang: 'ru-RU', name: 'Russian' }] },
    hasUtterance: true,
    readerState: { engine: 'webspeech', phase: 'idle', nativePlaybackStarted: false, nativePlaybackError: 'audio-busy', voskPlaybackStarted: false, speechAvailability: 'available' },
  });
  errVm.engine.showStatus('browser');
  assert.equal(errVm.readNotice().state, 'error');
  assert.equal(errVm.readNotice().title, 'Системный голос не запустился');
  errVm.engine.showStatus('error');
  assert.equal(errVm.readNotice().meta, 'Системный голос также завершился ошибкой');
}

{
  // Positive control 1 & live refresh: notice opens unstarted, then transitions live on gb:tts-playback-truth
  const vmEnv = createStatusNoticeVm({
    speechSynthesis: { getVoices: () => [{ lang: 'ru-RU', name: 'Russian' }] },
    hasUtterance: true,
    readerState: { engine: 'webspeech', phase: 'starting', nativePlaybackStarted: false, nativePlaybackError: null, voskPlaybackStarted: false, speechAvailability: 'available' },
  });
  vmEnv.engine.showStatus('loading');
  assert.equal(vmEnv.readNotice().meta, 'Локальная модель · около 280 МБ');
  vmEnv.setReaderState({ engine: 'webspeech', phase: 'playing', nativePlaybackStarted: true, nativePlaybackError: null, voskPlaybackStarted: false, speechAvailability: 'available' });
  const live = vmEnv.readNotice();
  assert.equal(live.nativeState, 'active');
  assert.equal(live.meta, 'Системный голос уже работает · около 280 МБ');
  vmEnv.engine.showStatus('browser');
  assert.equal(vmEnv.readNotice().title, 'Сейчас системный голос');
  vmEnv.showFallback('browser');
  assert.equal(vmEnv.readNotice().title, 'Сейчас системный голос');
  vmEnv.engine.showStatus('disabled');
  assert.equal(vmEnv.readNotice().meta, 'Сейчас используется системный голос');
  vmEnv.engine.showStatus('save-data');
  assert.equal(vmEnv.readNotice().meta, 'Системный голос работает · модель около 280 МБ');
  vmEnv.engine.showStatus('error');
  assert.equal(vmEnv.readNotice().meta, 'Системный голос продолжает работать');
}

{
  // Positive control 2: Vosk only claims Работает улучшенный голос after voskPlaybackStarted === true
  const vmEnv = createStatusNoticeVm({
    readerState: { engine: 'vosk', phase: 'playing', nativePlaybackStarted: false, nativePlaybackError: null, voskPlaybackStarted: true, speechAvailability: 'unavailable' },
  });
  vmEnv.engine.showStatus('selected');
  assert.equal(vmEnv.readNotice().state, 'selected');
  assert.equal(vmEnv.readNotice().title, 'Работает улучшенный голос');
  vmEnv.showFallback('selected');
  assert.equal(vmEnv.readNotice().state, 'selected');
  assert.equal(vmEnv.readNotice().title, 'Работает улучшенный голос');
}
console.log('TTS playback-truth notice VM matrix: 6/6 scenarios passed');
