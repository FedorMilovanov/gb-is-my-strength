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
    ['engine: ordinary voice reassurance', 'Системный голос уже работает'],
    ['engine: user cancellation distinguished', 'userCancelled: true'],
    ['engine: status lifecycle event', 'gb:vosk-status'],
  ]) requireText(label, engine, value);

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
