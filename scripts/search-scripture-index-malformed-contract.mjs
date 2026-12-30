#!/usr/bin/env node

import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync('js/search.js', 'utf8');

function extractFunction(name) {
  const start = source.indexOf(`function ${name}(`);
  assert.notEqual(start, -1, `missing ${name}`);
  const open = source.indexOf('{', start);
  let depth = 0;
  let quote = null;
  let escaped = false;
  for (let i = open; i < source.length; i += 1) {
    const char = source[i];
    if (quote) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'" || char === '`') {
      quote = char;
      continue;
    }
    if (char === '{') depth += 1;
    else if (char === '}' && --depth === 0) return source.slice(start, i + 1);
  }
  assert.fail(`unclosed ${name}`);
}

const validatorSource = extractFunction('__gbIsScriptureIndex');
const loaderSource = extractFunction('__gbLoadScriptureIndex');
const flushSource = extractFunction('__gbFlushScriptureIndex');
const keySource = extractFunction('__gbScriptureKey');
const exactSource = extractFunction('__gbExactScriptureReference');
const state = { loaded: false, loading: false, data: null, waiters: [], attempts: 0, exhausted: false };
const normalize = (value) => String(value).toLowerCase().trim();
const makeHarness = (responseBody) => {
  const run = new Function('fetch', 'AbortController', 'setTimeout', 'clearTimeout', '$',
    `var __gbScriptureIndexState = ${JSON.stringify({ ...state, waiters: [] })};\n`
      + flushSource + '\n' + validatorSource + '\n' + loaderSource + '\n' + keySource + '\n' + exactSource
      + '\nreturn { load: __gbLoadScriptureIndex, exact: __gbExactScriptureReference, state: __gbScriptureIndexState };');
  return run(
    async () => ({ ok: true, json: async () => responseBody }),
    AbortController,
    setTimeout,
    clearTimeout,
    normalize,
  );
};

async function requestIndex(index) {
  const runtime = makeHarness(index);
  let received;
  runtime.load((value) => { received = value; });
  await new Promise((resolve) => setTimeout(resolve, 0));
  return { runtime, received };
}

for (const invalidIndex of [
  { schemaVersion: 1, references: [null] },
  { schemaVersion: 1, references: [{ id: 'bytie:1', label: 'Бытие 1' }] },
  { schemaVersion: 1, references: [{ id: 'bytie:1', label: null, occurrences: [] }] },
  { schemaVersion: 1, references: [{ id: 'bytie:1', label: 'Бытие 1', occurrences: [null] }] },
  { schemaVersion: 1, references: [{ id: 'bytie:1', label: 'Бытие 1', occurrences: [{ url: 42 }] }] },
  { schemaVersion: 1, references: [{ id: 'bytie:1', label: 'Бытие 1', occurrences: [{ url: '/articles/example/', topics: {} }] }] },
  { schemaVersion: 1, references: [{ id: 'bytie:1', label: 'Бытие 1', occurrences: [{ url: '/articles/example/', topics: ['Тема', null] }] }] },
  { schemaVersion: 1, references: [{ id: 'bytie:1', label: 'Бытие 1', occurrences: [{ url: '/articles/example/', context: {} }] }] },
  { schemaVersion: 1, references: [{ id: 'bytie:1', label: 'Бытие 1', occurrences: [{ url: '/articles/example/', title: [] }] }] },
  { schemaVersion: 1, references: [{ id: 'bytie:1', label: 'Бытие 1', occurrences: [{ url: '/articles/example/', anchor: {} }] }] },
  { schemaVersion: 1, references: [{ id: 'bytie:1', label: 'Бытие 1', occurrences: [{ url: 'https://example.org/unsafe/' }] }] },
  { schemaVersion: 1, references: [{ id: 'bytie:1', label: 'Бытие 1', occurrences: [{ url: '//example.org/unsafe/' }] }] },
  { schemaVersion: 1, references: [{ id: 'bytie:1', label: 'Бытие 1', occurrences: [{ url: '/\\example.org/unsafe/' }] }] }
]) {
  const { runtime, received } = await requestIndex(invalidIndex);
  let legacyFallbackCalls = 0;
  if (!received || !runtime.exact(received, 'Бытие 1')) legacyFallbackCalls += 1;
  assert.equal(runtime.state.loaded, false, 'invalid record shape must not be cached as a loaded index');
  assert.equal(received, null, 'invalid index must resolve the loader callback as unavailable');
  assert.equal(legacyFallbackCalls, 1, 'an unavailable exact index must route to the legacy search');
}

const validIndex = { schemaVersion: 1, references: [{ id: 'bytie:1', label: 'Бытие 1', occurrences: [{ url: '/articles/example/' }] }] };
const { runtime: validRuntime, received: validReceived } = await requestIndex(validIndex);
assert.equal(validRuntime.state.loaded, true, 'valid index should still be cached');
assert.equal(validRuntime.exact(validReceived, 'Бытие 1').label, 'Бытие 1', 'valid exact references remain searchable');

const exactSearchStart = source.indexOf('function __gbSearchExactScripture(');
const exactSearchEnd = source.indexOf('function __gbOpenArticleResult(', exactSearchStart);
assert.ok(exactSearchStart >= 0 && exactSearchEnd > exactSearchStart);
assert.match(source.slice(exactSearchStart, exactSearchEnd), /__gbRenderExactScripture\(e,n\)\|\|__gbLegacySearch\(e\)/,
  'exact-search callback must fall back to legacy search when the validated index has no result');

console.log('Malformed scripture index fallback contract: PASS');
