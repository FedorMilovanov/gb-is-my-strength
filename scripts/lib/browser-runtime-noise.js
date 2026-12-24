'use strict';

// Единый классификатор внешнего сетевого шума для браузерных гейтов.
//
// Зачем модуль: контракт главной страницы (scripts/home-browser-contract.mjs)
// собирал ошибки рантайма сам и падал на «Failed to load resource:
// net::ERR_CERT_AUTHORITY_INVALID» из CI, где запрос к Метрике (mc.yandex.ru)
// не проходит из-за egress-фильтра раннера. Это шум внешней телеметрии, а не
// дефект сайта, и в репозитории уже был свой классификатор — в
// scripts/home-progressive-enhancement-browser-test.js. Теперь он один, здесь,
// и используется браузерными контрактами главной страницы.
//
// Принципы (ничего не глушится «по тексту ошибки»):
// 1. Анонимное консольное «Failed to load resource» НЕ судится по тексту (в нём
//    нет URL) — оно передаётся структурным событиям page.on('response') и
//    page.on('requestfailed'), где URL есть. Там отсеивается только внешняя
//    телеметрия (Метрика), а same-origin и ошибки приложения остаются
//    фатальными.
// 2. Отдельный подтверждённый случай (scripts/home-browser-lifecycle-contract.mjs):
//    Chromium отдаёт net::ERR_ABORTED для HEAD-пробы Pagefind уже ПОСЛЕ того,
//    как успешный ответ (200) предъявлен fetch(). Исключение привязывается к
//    конкретному объекту запроса с успешным ответом — по одному тексту ошибки
//    ничего не прощается.

const assert = require('node:assert/strict');

function isTelemetryUrl(value) {
  try {
    const url = new URL(String(value || ''));
    if (!['http:', 'https:', 'wss:'].includes(url.protocol) || url.username || url.password || url.port) return false;
    return /^(?:[a-z0-9-]+\.)*mc\.yandex\.(?:com|ru)$/i.test(url.hostname)
      || url.hostname === 'hdrc.yandex.net' || url.hostname === 'mdd.yandex.net';
  } catch {
    return false;
  }
}

// Compatibility for the structured REQUEST/HTTP strings used by catalog tests.
// The first URL is the request URL, never a later URL inside its query or path.
function isExternalTelemetryNetworkNoise(text) {
  const value = String(text || '').trim();
  const index = value.search(/(?:https?|wss):\/\//i);
  if (index < 0) return false;
  const prefix = value.slice(0, index);
  const url = value.slice(index);
  return /^(?:REQUEST(?: [^\r\n]+)?|HTTP [45]\d\d [a-z]+) $/i.test(prefix)
    && /^\S+$/.test(url) && isTelemetryUrl(url);
}

function isGenericResourceConsoleError(text) {
  return /^Failed to load resource:/i.test(String(text || '').trim());
}

// Preconnect failures are console-only: the engine logs
// 'Failed to preconnect to <url>. Error: …' without a resource location and
// without any page.on('requestfailed')/response event (no request is ever
// issued), so there is no structured event to correlate against. The only URL
// is inside the message text — it must pass the canonical telemetry host
// check before anything is waived; same-origin or unknown-host preconnects
// stay fatal.
function isTelemetryPreconnectConsoleError(text) {
  const match = /^Failed to preconnect to (\S+)/i.exec(String(text || '').trim());
  // The engine terminates the embedded URL with sentence punctuation
  // ('https://mc.yandex.ru/.'), which would otherwise leak into the hostname.
  return Boolean(match) && isTelemetryUrl(match[1].replace(/[.,;:!?]+$/, ''));
}

function createSuccessfulHeadRegistry() {
  const successfulHeadResponses = new WeakSet();
  return {
    noteResponse(response) {
      const request = response.request();
      if (request.method() === 'HEAD' && response.status() < 400) successfulHeadResponses.add(request);
    },
    isKnownSuccessfulHeadAbort(request) {
      const failure = request.failure();
      return request.method() === 'HEAD'
        && failure?.errorText === 'net::ERR_ABORTED'
        && successfulHeadResponses.has(request);
    },
  };
}

function monitorRuntime(page, bucket, options = {}) {
  const isIgnoredConsole = typeof options.isIgnoredConsole === 'function' ? options.isIgnoredConsole : () => false;
  const headRegistry = createSuccessfulHeadRegistry();
  const allowedResourceFailures = new Set();
  const pendingResourceMessages = [];
  function noteAllowedFailure(url, detail) {
    allowedResourceFailures.add(url);
    if (Array.isArray(options.networkDiagnostics)) options.networkDiagnostics.push({ url, detail });
    for (let i = pendingResourceMessages.length - 1; i >= 0; i--) {
      const entry = pendingResourceMessages[i];
      if (entry.url !== url) continue;
      const at = bucket.indexOf(entry.detail);
      if (at >= 0) bucket.splice(at, 1);
      pendingResourceMessages.splice(i, 1);
    }
  }
  page.on('pageerror', (error) => bucket.push(`pageerror: ${error.message}`));
  page.on('response', (response) => {
    headRegistry.noteResponse(response);
    if (response.status() < 400) return;
    const url = response.url();
    const detail = `HTTP ${response.status()} ${response.request().resourceType()} ${url}`;
    if (isTelemetryUrl(url)) noteAllowedFailure(url, detail);
    else bucket.push(`response: ${detail}`);
  });
  page.on('requestfailed', (request) => {
    const failure = request.failure();
    const url = request.url();
    const detail = `REQUEST ${(failure && failure.errorText) || 'failed'} ${request.resourceType()} ${url}`;
    if (isTelemetryUrl(url)) {
      noteAllowedFailure(url, detail);
      return;
    }
    if (headRegistry.isKnownSuccessfulHeadAbort(request)) {
      if (Array.isArray(options.clientAborts)) options.clientAborts.push(detail);
      noteAllowedFailure(url, detail);
      return;
    }
    bucket.push(`requestfailed: ${detail}`);
  });
  page.on('console', (message) => {
    const text = message.text();
    if (isIgnoredConsole(text, message)) return;
    if (isTelemetryPreconnectConsoleError(text)) return;
    const locationUrl = (message.location?.() || {}).url || '';
    // A console resource error is removable only when its exact resource URL
    // has an allowed structured failure. No count/text-only anonymous waiver.
    if (isGenericResourceConsoleError(text)) {
      const detail = `console: ${text}${locationUrl ? ' [' + locationUrl + ']' : ''}`;
      if (locationUrl && allowedResourceFailures.has(locationUrl)) return;
      bucket.push(detail);
      if (locationUrl) pendingResourceMessages.push({ url: locationUrl, detail });
      return;
    }
    bucket.push(`console: ${text}`);
  });
}

// Самотесты: выполняются при каждом подключении модуля, поэтому ослабление
// правила ломает гейт сразу, а не молча пропускает шум или дефект.
assert.equal(isExternalTelemetryNetworkNoise('HTTP 500 image https://mc.yandex.ru/watch/123'), true,
  'structured Yandex HTTP failures must be classified as external telemetry noise');
assert.equal(isExternalTelemetryNetworkNoise('HTTP 500 script http://127.0.0.1:4321/js/app.js'), false,
  'same-origin HTTP failures must remain fatal');
assert.equal(isExternalTelemetryNetworkNoise('Uncaught TypeError: application crashed at https://mc.yandex.com/runtime.js'), false,
  'application errors must remain fatal even when text mentions Yandex');
assert.equal(isExternalTelemetryNetworkNoise('REQUEST net::ERR_CERT_AUTHORITY_INVALID xhr https://hdrc.yandex.net/'), true,
  'Yandex Metrica hdrc transport failures must be classified as external telemetry noise');
assert.equal(isExternalTelemetryNetworkNoise('REQUEST net::ERR_CERT_AUTHORITY_INVALID xhr https://mdd.yandex.net/'), true,
  'Yandex Metrica mdd transport failures must be classified as external telemetry noise');
assert.equal(isExternalTelemetryNetworkNoise('REQUEST net::ERR_CERT_AUTHORITY_INVALID xhr https://api.yandex.net/'), false,
  'unrelated yandex.net application requests must remain fatal');
assert.equal(isExternalTelemetryNetworkNoise('REQUEST net::ERR_CERT_AUTHORITY_INVALID script http://127.0.0.1:4321/pagefind/pagefind.js'), false,
  'same-origin transport failures must remain fatal');
assert.equal(isGenericResourceConsoleError('Failed to load resource: the server responded with a status of 500 ()'), true,
  'anonymous resource console failures must be delegated to structured network events');
assert.equal(isGenericResourceConsoleError('Failed to load resource: net::ERR_CERT_AUTHORITY_INVALID'), true,
  'anonymous transport console failures must be delegated to structured network events');
assert.equal(isGenericResourceConsoleError('Uncaught TypeError: Failed to load resource is not a function'), false,
  'application errors must never be delegated away');
assert.equal(isTelemetryPreconnectConsoleError(
  'Failed to preconnect to https://mc.yandex.ru/. Error: Peer failed to perform TLS handshake: The TLS connection was non-properly terminated.'), true,
  'Yandex Metrica preconnect failures must be classified as external telemetry noise');
assert.equal(isTelemetryPreconnectConsoleError('Failed to preconnect to https://mc.yandex.com/. Error: x'), true,
  'mc.yandex.com preconnect failures must be classified as external telemetry noise');
assert.equal(isTelemetryPreconnectConsoleError('Failed to preconnect to http://127.0.0.1:4321/. Error: x'), false,
  'same-origin preconnect failures must remain fatal');
assert.equal(isTelemetryPreconnectConsoleError('Failed to preconnect to https://mc.yandex.ru.evil.example/. Error: x'), false,
  'telemetry-lookalike hosts must remain fatal');
assert.equal(isTelemetryPreconnectConsoleError('Uncaught Error: Failed to preconnect to https://mc.yandex.ru/ in app code'), false,
  'application errors mentioning preconnect must never be delegated away');

{
  const registry = createSuccessfulHeadRegistry();
  const makeRequest = (method, errorText) => ({ method: () => method, failure: () => ({ errorText }) });
  const headOk = makeRequest('HEAD', 'net::ERR_ABORTED');
  registry.noteResponse({ request: () => headOk, status: () => 200 });
  assert.equal(registry.isKnownSuccessfulHeadAbort(headOk), true,
    'a HEAD probe with a successful response may be reported as a spurious abort');
  assert.equal(registry.isKnownSuccessfulHeadAbort(makeRequest('HEAD', 'net::ERR_ABORTED')), false,
    'a HEAD abort without a successful response must remain fatal');
  const getAbort = makeRequest('GET', 'net::ERR_ABORTED');
  registry.noteResponse({ request: () => getAbort, status: () => 200 });
  assert.equal(registry.isKnownSuccessfulHeadAbort(getAbort), false,
    'a GET abort must remain fatal even when a response was seen');
  const headTransport = makeRequest('HEAD', 'net::ERR_CONNECTION_CLOSED');
  registry.noteResponse({ request: () => headTransport, status: () => 200 });
  assert.equal(registry.isKnownSuccessfulHeadAbort(headTransport), false,
    'transport failures must remain fatal');
  const headErrorStatus = makeRequest('HEAD', 'net::ERR_ABORTED');
  registry.noteResponse({ request: () => headErrorStatus, status: () => 503 });
  assert.equal(registry.isKnownSuccessfulHeadAbort(headErrorStatus), false,
    'a HEAD abort after an error status must remain fatal');
}


assert.equal(isExternalTelemetryNetworkNoise('REQUEST image https://mc.yandex.ru/watch/123'), true);
for (const url of [
  'http://127.0.0.1:4321/redirect?url=https://mdd.yandex.net/',
  'https://unrelated.example/path/https://mc.yandex.ru/',
  'https://mdd.yandex.net@unrelated.example/',
  'https://mc.yandex.ru.evil.example/',
  'https://mdd.yandex.net:444/',
  'https://api.yandex.net/',
]) {
  assert.equal(isTelemetryUrl(url), false, url);
  assert.equal(isExternalTelemetryNetworkNoise('REQUEST net::ERR_FAILED xhr ' + url), false, url);
}
{
  const { EventEmitter } = require('node:events');
  const page = new EventEmitter(), bucket = [], diagnostics = [];
  monitorRuntime(page, bucket, { networkDiagnostics: diagnostics });
  const provider = 'https://mdd.yandex.net/';
  const local = 'http://127.0.0.1:4321/fail?url=' + provider;
  const request = url => ({ url: () => url, method: () => 'GET', resourceType: () => 'fetch', failure: () => ({ errorText: 'net::ERR_FAILED' }) });
  const consoleError = url => ({ text: () => 'Failed to load resource: net::ERR_FAILED', location: () => ({ url }) });
  page.emit('console', consoleError(provider));
  page.emit('requestfailed', request(provider));
  assert.deepEqual(bucket, [], 'correlate console-before-network by exact URL');
  page.emit('console', consoleError(provider));
  assert.deepEqual(bucket, [], 'correlate network-before-console by exact URL');
  page.emit('requestfailed', request(local));
  page.emit('console', consoleError(local));
  page.emit('console', consoleError(''));
  page.emit('pageerror', new Error('application crashed at ' + provider));
  page.emit('response', { request: () => request(local), url: () => local, status: () => 404 });
  assert.equal(bucket.length, 5, 'local network, local console, anonymous console, pageerror and HTTP 404 remain fatal');
  assert.equal(diagnostics.length, 1, 'allowed structured failures remain recorded');
}
{
  const { EventEmitter } = require('node:events');
  const page = new EventEmitter(), bucket = [];
  monitorRuntime(page, bucket, {});
  const preconnect = url => ({ text: () => `Failed to preconnect to ${url}/. Error: Peer failed to perform TLS handshake.`, location: () => ({ url: 'http://127.0.0.1:4321/' }) });
  page.emit('console', preconnect('https://mc.yandex.ru'));
  assert.deepEqual(bucket, [], 'telemetry preconnect console noise must be waived');
  page.emit('console', preconnect('http://127.0.0.1:4321'));
  assert.equal(bucket.length, 1, 'same-origin preconnect console failures must remain fatal');
}

module.exports = {
  isTelemetryUrl,
  isExternalTelemetryNetworkNoise,
  isGenericResourceConsoleError,
  isTelemetryPreconnectConsoleError,
  createSuccessfulHeadRegistry,
  monitorRuntime,
};
