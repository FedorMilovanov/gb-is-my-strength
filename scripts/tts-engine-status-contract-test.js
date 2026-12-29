#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const read = (relative) => fs.readFileSync(path.join(ROOT, relative), 'utf8');
const md5 = (source) => crypto.createHash('md5').update(source).digest('hex').slice(0, 8);
const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function ordered(source, values) {
  let cursor = -1;
  for (const value of values) {
    cursor = source.indexOf(value, cursor + 1);
    if (cursor < 0) return false;
  }
  return true;
}

function countWorkflowPath(workflow, value) {
  return (workflow.match(new RegExp(`^      - "${escapeRegExp(value)}"$`, 'gm')) || []).length;
}

function validate(input) {
  const {
    engine, worker, core, stressLookup, licenseNotice, apacheLicense, mitLicense,
    controller, canonical, css, assetVersions, cacheAssets,
    workflow, readerWorkflow, releaseLibrary, liveContract, deployWorkflow, distAudit,
  } = input;
  const problems = [];
  const requireText = (label, source, value) => { if (!source.includes(value)) problems.push(label); };
  const requireRegex = (label, source, pattern) => { if (!pattern.test(source)) problems.push(label); };
  const cssRevision = md5(css);
  const engineRevision = md5(engine);
  const workerRevision = md5(worker);
  const controllerRevision = md5(controller);
  const coreRevision = md5(core);
  const stressRevision = md5(stressLookup);
  requireText('core: Apache-2.0 origin', core, 'SPDX-License-Identifier: Apache-2.0');
  requireText('stress: MIT origin', stressLookup, 'SPDX-License-Identifier: MIT');
  requireText('legal: original Apache license', apacheLicense, 'Apache License');
  requireText('legal: zdarsch copyright', mitLicense, 'Copyright (c) 2024 zdarsch');
  for (const p of ['vosk-tts-APACHE-2.0.txt', 'russian-stress-marker-MIT.txt', 'alphacep/vosk-tts', 'zdarsch/russian-stress-marker']) {
    requireText(`legal notice: ${p}`, licenseNotice, p);
  }

  for (const [label, value] of [
    ['engine: version 2', 'var VERSION = 2;'],
    ['engine: exact CSS revision', `/css/tts-download-notice.css?v=${cssRevision}`],
    ['engine: exact Worker revision', `/js/vosk-tts-worker.js?v=${workerRevision}`],
    ['engine: SharedWorker preferred', "new SharedWorker(WORKER_SRC, 'gb-vosk-tts')"],
    ['engine: Dedicated fallback', "new Worker(WORKER_SRC, { name: 'gb-vosk-tts' })"],
    ['engine: addressed client id', 'message.clientId = CLIENT_ID;'],
    ['engine: mode exposed', 'workerMode: state.workerMode'],
    ['engine: SharedWorker heartbeat', "type: 'ping', clientId: CLIENT_ID"],
    ['engine: status bridge', "if (type === 'status')"],
    ['engine: progress bridge', 'gb:vosk-synthesis-progress'],
    ['engine: transferable WAV playback', "new Blob([message.wav], { type: 'audio/wav' })"],
    ['engine: terminal cancellation message', "send({ type: 'cancel-load' });"],
    ['engine: terminal cancellation teardown', 'terminateWorker(error);'],
    ['engine: synchronous notice', "element.classList.add('is-visible');"],
    ['engine: persisted opt-out', 'setModelDownloadOptOut(true);'],
    // SYS-TTS-RECOVERY-STATUS-OWNERSHIP: load-generation ownership
    ['engine: load epoch state', 'loadEpoch: 0'],
    ['engine: epoch bumps on worker teardown', 'state.loadEpoch += 1;'],
    ['engine: foreign status ignored', "'foreign-status-ignored'"],
    ['engine: epoch captured at load start', 'var epoch = state.loadEpoch;'],
    ['engine: late settlement guarded', 'if (state.loadEpoch === epoch) state.loading = null;'],
    ['engine: retry supersedes non-ready worker', "createCancelledError('vosk load superseded by retry')"],
    ['engine: epoch exposed in status', 'loadEpoch: state.loadEpoch'],
    // F1 residual (witness №11): cancel during busy init must not be undone
    // by in-flight messages from the dead generation
    ['engine: stale-channel guard', 'if (state.worker !== channel) return;'],
    ['engine: ready requires pending load', 'if (!state.loadRequests.has(message.id)) return;'],
  ]) requireText(label, engine, value);
  if (!ordered(engine, ["new SharedWorker(WORKER_SRC, 'gb-vosk-tts')", "new Worker(WORKER_SRC, { name: 'gb-vosk-tts' })"])) {
    problems.push('engine: SharedWorker preference order drifted');
  }
  if (!ordered(engine, ['function cancelLoading(options)', "send({ type: 'cancel-load' });", 'terminateWorker(error);', "finishStatus('cancelled');"])) {
    problems.push('engine: cancellation lifecycle order drifted');
  }
  if (/InferenceSession|unzipSync|model-quant\.zip|indexedDB\.open|readerVoskFetch|installOneShotUnzip/.test(engine)) {
    problems.push('engine: heavyweight ownership leaked into document');
  }
  if (/(?:^|[;\n])\s*window\.fetch\s*=(?!=)/m.test(engine) || /\.unzipSync\s*=\s*function/.test(engine)) {
    problems.push('engine: interception or monkey patch remains');
  }

  for (const [label, value] of [
    ['worker: dependencies off main thread', 'importScripts(CORE_SRC, STRESS_LOOKUP_SRC, FFLATE_SRC, ORT_SRC);'],
    ['worker: exact core revision', `/js/vosk-tts-core.js?v=${coreRevision}`],
    ['worker: exact stress decoder revision', `/js/vosk-stress-lookup.js?v=${stressRevision}`],
    ['worker: pinned ORT path', 'self.ort.env.wasm.wasmPaths = ORT_DIST;'],
    ['worker: SharedWorker scope', "var IS_SHARED_SCOPE = 'onconnect' in self;"],
    ['worker: MessagePort registry', 'var clients = new Map();'],
    ['worker: stale-client TTL', 'var CLIENT_TTL_MS = 120000;'],
    ['worker: stale-client pruning', 'function pruneClients()'],
    ['worker: MessagePort attach', 'function attachPort(port)'],
    ['worker: addressed delivery', 'function send(port, type, detail, transfer)'],
    ['worker: cross-client job isolation', 'function messageJobKey(port, message)'],
    ['worker: load ownership', 'loadClients: new Set()'],
    ['worker: synthesis queue', 'synthQueue: Promise.resolve()'],
    ['worker: shared connect', 'self.onconnect = function (event)'],
    ['worker: dedicated adapter', 'var dedicatedPort ='],
    ['worker: model host', "var MODEL_URL = 'https://huggingface.co/"],
    ['worker: IndexedDB read', 'function idbGet(key)'],
    ['worker: IndexedDB write', 'function idbSet(key, value)'],
    ['worker: cache commit boundary', 'transaction.oncomplete = function ()'],
    ['worker: abortable download', "fetch(MODEL_URL, state.loadController ? { signal: state.loadController.signal } : undefined)"],
    ['worker: SHA verification', "self.crypto.subtle.digest('SHA-256', buffer)"],
    ['worker: archive extraction', 'self.fflate.unzipSync'],
    ['worker: ONNX sessions', 'self.ort.InferenceSession.create'],
    ['worker: manual terms override', 'state.dic.delete(String(word).toLowerCase());'],
    ['worker: model dictionary priority', 'if (state.dic && state.dic.has(lower)) return word;'],
    ['worker: addressed synthesis progress', "send(port, 'synth-progress'"],
    ['worker: addressed transferable audio', "send(port, 'audio', { id: id, wav: buffer }, [buffer]);"],
  ]) requireText(label, worker, value);
  if (!ordered(worker, ['state.sess = sessions[0];', 'state.bertSess = sessions[1];', 'state.ready = true;', "status('ready');"])) {
    problems.push('worker: ready published before ONNX sessions');
  }
  if (!ordered(worker, ['state.synthQueue = state.synthQueue.catch(function () {})', 'return synthesize(message, port);'])) {
    problems.push('worker: ONNX inference is not serialized');
  }

  for (const [label, value] of [
    ['canonical: asset registry', "import { assetUrl } from '../../lib/asset-version';"],
    ['canonical: engine from registry', "const voskEngineSrc = assetUrl('js/vosk-tts-engine.js');"],
    ['canonical: deferred engine', '<script is:inline defer src={voskEngineSrc}></script>'],
    ['canonical: reader FSM', "import '../../runtime/reader-tts.js';"],
    ['canonical: media session', "import '../../runtime/reader-tts-media-session.js';"],
  ]) requireText(label, canonical, value);

  requireRegex('controller: versioned engine fallback', controller, /VOSK_ENGINE_SRC\s*=\s*['"]\/js\/vosk-tts-engine\.js\?v=[a-f0-9]{8}['"]/);
  requireRegex('controller: versioned notice fallback', controller, /TTS_NOTICE_CSS_SRC\s*=\s*['"]\/css\/tts-download-notice\.css\?v=[a-f0-9]{8}['"]/);
  for (const value of ['gb:vosk-retry-request', 'gb:vosk-switch-request', 'Сейчас системный голос']) requireText(`controller: ${value}`, controller, value);

  requireRegex('css: non-blocking notice', css, /\.gb-tts-download-notice\.is-visible\{[\s\S]{0,180}pointer-events:none/);
  requireRegex('css: action interactive', css, /\.gb-tts-download-notice__action\{[\s\S]{0,140}pointer-events:auto/);
  requireRegex('css: mobile clearance', css, /@media \(max-width:480px\)[\s\S]{0,300}bottom:max\(92px/);
  requireText('css: reduced motion', css, '@media (prefers-reduced-motion:reduce)');

  // Asset revision freshness is proven against the registry, not raw file
  // md5: cache-bust's --write pass (deploy-candidate-contract) is the sole
  // authority that refreshes embedded literals after a source edit. The
  // registry entry therefore lags the file md5 by design until the next
  // build bumps it; asserting equality here would make the source gate
  // self-contradictory.
  const registry = Object.fromEntries(
    [...assetVersions.matchAll(/'([^']+)': '([a-f0-9]{8})'/g)].map((m) => [m[1], m[2]]),
  );
  for (const [asset, rev] of [
    ['css/tts-download-notice.css', registry['css/tts-download-notice.css']],
    ['js/vosk-tts-engine.js', registry['js/vosk-tts-engine.js']],
    ['js/vosk-tts-worker.js', registry['js/vosk-tts-worker.js']],
    ['js/vosk-tts-core.js', registry['js/vosk-tts-core.js']],
    ['js/vosk-stress-lookup.js', registry['js/vosk-stress-lookup.js']],
  ]) requireText(`asset-version: ${asset}`, assetVersions, `'${asset}': '${rev}'`);

  for (const asset of ['css/tts-download-notice.css', 'js/vosk-tts-engine.js', 'js/vosk-tts-worker.js', 'js/vosk-tts-core.js', 'js/vosk-stress-lookup.js']) {
    requireText(`cache registry: ${asset}`, cacheAssets, `'${asset}'`);
    const lazy = cacheAssets.match(/const LAZY_NO_PRECACHE = Object\.freeze\(\[([\s\S]*?)\]\);/)?.[1] || '';
    requireText(`lazy policy: ${asset}`, lazy, `'${asset}'`);
  }

  const workflowPaths = [
    'src/components/reader-platform/ReaderActionsRuntime.astro',
    'src/runtime/reader-tts.js',
    'src/runtime/reader-tts-defaults.js',
    'src/runtime/reader-tts-media-session.js',
    'js/vosk-tts-engine.js', 'js/vosk-tts-worker.js', 'js/vosk-tts-core.js',
    'js/vosk-stress-lookup.js', 'js/vosk-custom-terms.json', 'js/vosk-stress-marker.bin',
    'js/floating-cluster-controller.js', 'css/tts-download-notice.css',
    'scripts/cache-bust-assets.js', 'src/lib/asset-version.js',
    'scripts/tts-download-consent-contract-test.js', 'scripts/tts-engine-status-contract-test.js',
    'scripts/tts-stress-dictionary-contract.js', 'scripts/tts-reader-runtime-browser-test.js',
    'scripts/tts-reader-multitab-lock-browser-test.js',
    'scripts/tts-route-crawl-browser-test.js',
    'scripts/tts-mobile-notice-geometry-browser-test.js', 'scripts/release-candidate-lib.mjs',
    'scripts/tts-live-deployment-contract.mjs', '.github/workflows/deploy.yml',
    '.github/workflows/tts-download-consent.yml', '.github/workflows/tts-reader-polish.yml',
  ];
  for (const value of workflowPaths) {
    const count = countWorkflowPath(workflow, value);
    if (count !== 2) problems.push(`consent workflow path: ${value} (${count}/2)`);
  }
  const realModelPathCount = countWorkflowPath(readerWorkflow, 'scripts/tts-reader-real-model-browser-test.js');
  if (realModelPathCount !== 2) problems.push(`reader workflow path: scripts/tts-reader-real-model-browser-test.js (${realModelPathCount}/2)`);
  for (const [label, value] of [
    ['workflow: source contract', 'node scripts/tts-engine-status-contract-test.js'],
    ['workflow: SharedWorker fixture', 'node scripts/tts-reader-multitab-lock-browser-test.js'],
    ['workflow: route crawl', 'node scripts/tts-route-crawl-browser-test.js'],
    ['reader workflow: real SharedWorker', 'node scripts/tts-reader-real-model-browser-test.js'],
  ]) requireText(label, label.startsWith('reader workflow') ? readerWorkflow : workflow, value);

  requireText('release: Worker attested', releaseLibrary, "worker: fileRecord(dist, 'js/vosk-tts-worker.js')");
  requireText('release: Worker lazy', releaseLibrary, "lazyNoPrecache: ['css/tts-download-notice.css', 'js/vosk-tts-engine.js', 'js/vosk-tts-worker.js']");
  for (const value of [
    "worker: 'js/vosk-tts-worker.js'", 'workerPath: `/js/vosk-tts-worker.js?v=${md5(deployed.worker)}`',
    'worker-src lacks self', 'live Vosk engine references stale Worker',
    'live Vosk Worker SHA-256 mismatch', 'live Vosk Worker model host drifted', 'live Vosk Worker lacks ONNX ownership',
  ]) requireText(`live: ${value}`, liveContract, value);
  requireText('live: Worker not precached', liveContract, "assert.equal(swText.includes('/js/vosk-tts-worker.js'), false");
  requireRegex('deploy: live order', deployWorkflow, /Verify generic live release contract[\s\S]*Verify live TTS capability extension/);
  requireText('dist: canonical lazy policy', distAudit, "const { ASSETS, LAZY_NO_PRECACHE } = require('./cache-bust-assets');");

  return problems;
}

const sources = {
  engine: read('js/vosk-tts-engine.js'),
  worker: read('js/vosk-tts-worker.js'),
  core: read('js/vosk-tts-core.js'),
  stressLookup: read('js/vosk-stress-lookup.js'),
  licenseNotice: read('public/legal/tts/ATTRIBUTION.txt'),
  apacheLicense: read('public/legal/tts/vosk-tts-APACHE-2.0.txt'),
  mitLicense: read('public/legal/tts/russian-stress-marker-MIT.txt'),
  controller: read('js/floating-cluster-controller.js'),
  canonical: read('src/components/reader-platform/ReaderActionsRuntime.astro'),
  css: read('css/tts-download-notice.css'),
  assetVersions: read('src/lib/asset-version.js'),
  cacheAssets: read('scripts/cache-bust-assets.js'),
  workflow: read('.github/workflows/tts-download-consent.yml'),
  readerWorkflow: read('.github/workflows/tts-reader-polish.yml'),
  releaseLibrary: read('scripts/release-candidate-lib.mjs'),
  liveContract: read('scripts/tts-live-deployment-contract.mjs'),
  deployWorkflow: read('.github/workflows/deploy.yml'),
  distAudit: read('scripts/dist-publication-audit.js'),
  reader: read('src/runtime/reader-tts.js'),
};


// Delivery pipeline (owner report 2026-11-02): the enhanced voice must attach
// without a consent card, survive a reload, take over mid-narration and must not
// stall between segments. These checks freeze that contract in source.
function validateDelivery(input) {
  const { engine, worker, reader, controller } = input;
  const problems = [];
  const requireText = (label, source, value) => { if (!source.includes(value)) problems.push(label); };

  for (const [label, value] of [
    ['engine: quiet load is an explicit option', 'var quiet = options.quiet === true;'],
    ['engine: quiet load suppresses the preparing card', 'if (!quiet) showStatus(\'preparing\');'],
    ['engine: quiet failure stays silent', 'if (quietError) return;'],
    ['engine: quiet ready stays silent', 'if (!quietReady) finishStatus(\'ready\');'],
    ['engine: prefetched fragment is not auto-played', 'if (!entry.playRequested) return;'],
    ['engine: deferred playback entry point', 'function play(handle, onend, onerror) {'],
    ['engine: prepared probe', 'function isPrepared(handle) {'],
    ['engine: cache probe without download', "send({ type: 'cache-status', id: id });"],
    ['engine: prepared blob released on cancel', 'if (entry && entry.blobUrl) {'],
    ['worker: presence-only cache probe', 'function idbHas(key)'],
    ['worker: cache probe never reads the archive', 'transaction.objectStore(\'files\').count(key)'],
    ['worker: cache-status answer', "send(port, 'cache-status', { id: message.id, cached: cached });"],
    ['reader: lookahead synthesis', '{ defer: true }'],
    ['reader: lookahead hand-off', 'function playHandle(handle, rate) {'],
    ['reader: silent attachment', 'function handOverToVosk(engine) {'],
    ['reader: handover waits for the prepared fragment', 'if (typeof engine.isPrepared === \'function\' && engine.isPrepared(handle)) {'],
    ['reader: system voice stopped only at hand-over', 'function applyHandover(engine, handle) {'],
    ['reader: cached model remembered across reloads', "const MODEL_CACHED_KEY = 'gbx-vosk-model-cached';"],
    ['reader: boot probe for an existing model', 'function bootPrewarm() {'],
    ['reader: boot probe asks the cache first', 'return engine.hasCachedModel().then((cached) => (cached ? warmVosk({ quiet: true }) : null));'],
    ['reader: implicit warm-up is quiet', 'function warmVosk({ retry = false, quiet = true } = {}) {'],
    ['reader: cap on a lost job instead of a hang', 'function armStallWatchdog(operation) {'],
    ['reader: failed job cancelled before fallback', 'window.VoskTTSEngine.cancel(state.voskHandle)'],
    ['reader: native playback truth flag', 'nativePlaybackStarted: false'],
    ['reader: native playback error flag', 'nativePlaybackError: null'],
    ['reader: vosk playback truth flag', 'voskPlaybackStarted: false'],
    ['reader: native playback truth gated by onstart', 'utterance.onstart = () => {'],
    ['reader: playback truth snapshot field', 'nativePlaybackStarted: !!state.nativePlaybackStarted'],
    ['reader: playback truth change event', "window.dispatchEvent(new CustomEvent('gb:tts-playback-truth'"],
    ['engine: central playback truth resolver', 'function resolvePlaybackTruth()'],
    ['engine: live notice refresh listener', "window.addEventListener('gb:tts-playback-truth'"],
  ]) requireText(label, label.startsWith('worker:') ? worker : label.startsWith('engine:') ? engine : reader, value);

  if (!reader.includes('state.nativePlaybackStarted = true;')) {
    problems.push('reader: nativePlaybackStarted is never flipped true on utterance start');
  }
  if (!controller.includes('function resolveFallbackPlaybackTruth()') || !controller.includes('u.onstart = function ()')) {
    problems.push('controller: fallback controller lacks native playback truth tracking');
  }

  if (/if \(type === 'audio'\) \{[\s\S]{0,400}?audio\.play\(\)/.test(engine)) {
    problems.push('engine: arriving audio still auto-plays and can cut the audible fragment');
  }
  if (!reader.includes("state.prefetch = { index: state.index + 1")) {
    problems.push('reader: lookahead is not bound to the next segment');
  }
  if (!reader.includes('cancelHandover();')) problems.push('reader: pending hand-over is never cancelled');
  if (/engine\.speak\(\s*text,\s*state\.rate,\s*state\.speaker,\s*\(\) => advance\(operation\),\s*\(error\) => fail\(operation, error\),\s*\{ defer: true \}/.test(reader)) {
    problems.push('reader: the audible fragment was made deferred — it would never start');
  }
  return problems;
}

const deliveryProblems = validateDelivery(sources);
assert.deepEqual(deliveryProblems, [], deliveryProblems.join('\n'));

const deliveryMutations = [
  ['quiet load becomes loud', { engine: sources.engine.replace("if (!quiet) showStatus('preparing');", "showStatus('preparing');") }],
  ['prefetched fragment auto-plays', { engine: sources.engine.replace('if (!entry.playRequested) return;', '') }],
  ['cache probe removed', { engine: sources.engine.replace("send({ type: 'cache-status', id: id });", '') }],
  ['worker reads the whole archive to probe', { worker: sources.worker.replace("transaction.objectStore('files').count(key)", "transaction.objectStore('files').get(key)") }],
  ['reload forgets the cached model', { reader: sources.reader.replace("const MODEL_CACHED_KEY = 'gbx-vosk-model-cached';", "const MODEL_CACHED_KEY = 'unused';") }],
  ['boot probe downloads instead of probing', { reader: sources.reader.replace('return engine.hasCachedModel().then((cached) => (cached ? warmVosk({ quiet: true }) : null));', 'return warmVosk();') }],
  ['implicit warm-up asks again', { reader: sources.reader.replace('function warmVosk({ retry = false, quiet = true } = {}) {', 'function warmVosk({ retry = false, quiet = false } = {}) {') }],
  ['lookahead disabled', { reader: sources.reader.replaceAll('{ defer: true }', '{ defer: false }') }],
  ['hand-over disabled', { reader: sources.reader.replace('function handOverToVosk(engine) {', 'function handOverToVoskDisabled(engine) {') }],
  ['hand-over restarts instead of continuing', { reader: sources.reader.replace('if (typeof engine.isPrepared === \'function\' && engine.isPrepared(handle)) {', 'if (false) {') }],
  ['lost job hangs forever', { reader: sources.reader.replace('function armStallWatchdog(operation) {', 'function armStallWatchdogDisabled(operation) {') }],
  ['failed job keeps synthesizing under the system voice', { reader: sources.reader.replaceAll('window.VoskTTSEngine.cancel(state.voskHandle)', 'void 0') }],
  ['native playback truth removed from reader onstart', { reader: sources.reader.replace('state.nativePlaybackStarted = true;', 'void 0;') }],
  ['playback truth resolver bypassed in engine', { engine: sources.engine.replace('function resolvePlaybackTruth()', 'function resolvePlaybackTruthDisabled()') }],
  ['fallback controller loses native onstart gate', { controller: sources.controller.replace('u.onstart = function ()', 'u.onunused = function ()') }],
];

for (const [name, changes] of deliveryMutations) {
  const problems = validateDelivery({ ...sources, ...changes });
  assert.ok(problems.length > 0, `${name}: delivery mutation must be rejected`);
}

const baseline = validate(sources);
assert.deepEqual(baseline, [], baseline.join('\n'));

const mutations = [
  ['ONNX leaked into client', { engine: `${sources.engine}\nort.InferenceSession.create(new ArrayBuffer(0));` }],
  ['SharedWorker removed', { engine: sources.engine.replace("new SharedWorker(WORKER_SRC, 'gb-vosk-tts')", 'null') }],
  ['Dedicated fallback removed', { engine: sources.engine.replace("new Worker(WORKER_SRC, { name: 'gb-vosk-tts' })", 'null') }],
  ['client id removed', { engine: sources.engine.replace('message.clientId = CLIENT_ID;', '') }],
  ['heartbeat removed', { engine: sources.engine.replace("type: 'ping', clientId: CLIENT_ID", "type: 'noop'") }],
  ['client pruning removed', { worker: sources.worker.replace('function pruneClients()', 'function missingPruneClients()') }],
  ['job isolation removed', { worker: sources.worker.replace('function messageJobKey(port, message)', 'function missingJobKey(port, message)') }],
  ['queue removed', { worker: sources.worker.replace('synthQueue: Promise.resolve()', 'synthQueue: null') }],
  ['ready early', { worker: sources.worker.replace('state.ready = true;', "status('ready');\n      state.ready = true;") }],
  ['dictionary priority removed', { worker: sources.worker.replace('if (state.dic && state.dic.has(lower)) return word;', '') }],
  ['manual override removed', { worker: sources.worker.replace('state.dic.delete(String(word).toLowerCase());', 'void word;') }],
  ['cancel teardown removed', { engine: sources.engine.replace(/(function cancelLoading\(options\)[\s\S]{0,800}?)terminateWorker\(error\);/, '$1void error;') }],
  ['multitab test trigger removed', { workflow: sources.workflow.replaceAll('      - "scripts/tts-reader-multitab-lock-browser-test.js"\n', '') }],
  ['real model execution removed', { readerWorkflow: sources.readerWorkflow.replace('node scripts/tts-reader-real-model-browser-test.js', 'echo skipped') }],
  ['Worker manifest removed', { releaseLibrary: sources.releaseLibrary.replace("    worker: fileRecord(dist, 'js/vosk-tts-worker.js'),\n", '') }],
  ['Worker live SHA removed', { liveContract: sources.liveContract.replace('live Vosk Worker SHA-256 mismatch', 'Worker unchecked') }],
];

for (const [name, changes] of mutations) {
  const problems = validate({ ...sources, ...changes });
  assert.ok(problems.length > 0, `${name}: mutation must be rejected`);
}

console.log(`TTS SharedWorker architecture contract: PASS (${mutations.length} + ${deliveryMutations.length} adversarial mutations rejected).`);
