#!/usr/bin/env node
// A07 / SIFT — resilience of the Scripture occurrence index loader (C3).
//
// js/search.js keeps the exact-occurrence index in __gbScriptureIndexState. Before this contract
// the loader had no timeout and marked a failed fetch as loaded (`loaded = true`, `data = null`),
// so one transient network error disabled exact Scripture results for the whole session and left
// "Ищу точные вхождения…" on screen when the request never settled.
//
// The contract extracts the real state object and the two loader functions from js/search.js and
// runs them against a stubbed fetch with fake timers:
//   1. concurrent callers share one request;
//   2. a transient failure is retried once and then succeeds;
//   3. two failures stop the retries (no infinite refetch) and answer immediately;
//   4. a request that never settles is aborted and answers null without hanging.
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SEARCH_JS = path.join(ROOT, 'js/search.js');
const failures = [];

function fail(message) {
  failures.push(message);
  console.error(`SEARCH SCRIPTURE INDEX RESILIENCE FAILED: ${message}`);
}

function extractFunction(source, name) {
  const start = source.indexOf(`function ${name}(`);
  if (start < 0) throw new Error(`js/search.js: function ${name}() not found`);
  let depth = 0;
  for (let index = source.indexOf('{', start); index < source.length; index += 1) {
    const character = source[index];
    if (character === '\\') {
      index += 1;
      continue;
    }
    if (character === '{') depth += 1;
    else if (character === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(start, index + 1);
    }
  }
  throw new Error(`js/search.js: unbalanced braces in ${name}()`);
}

const VALID_INDEX = { schemaVersion: 1, references: [{ id: 'ioanna-3-16', label: 'Иоанна 3:16', occurrences: [] }] };

function createHarness(responder) {
  const source = fs.readFileSync(SEARCH_JS, 'utf8');
  const stateLiteral = source.match(/__gbScriptureIndexState=\{[^}]*\}/);
  if (!stateLiteral) throw new Error('js/search.js: __gbScriptureIndexState literal not found');
  const timers = [];
  const calls = [];
  const aborted = [];
  class FakeAbortController {
    constructor() {
      this.signal = { aborted: false };
      this.abort = () => {
        this.signal.aborted = true;
        aborted.push(true);
      };
    }
  }
  const fakeSetTimeout = (callback, delay) => {
    timers.push({ callback, delay });
    return timers.length - 1;
  };
  const fakeClearTimeout = (id) => {
    if (timers[id]) timers[id].callback = null;
  };
  const fakeFetch = (url, options) => {
    calls.push({ url, options });
    return responder(calls.length - 1, options);
  };
  const factory = new Function(
    'fetch',
    'setTimeout',
    'clearTimeout',
    'AbortController',
    `var ${stateLiteral[0]}; ${extractFunction(source, '__gbFlushScriptureIndex')} ${extractFunction(source, '__gbIsScriptureIndex')} ${extractFunction(source, '__gbLoadScriptureIndex')}`
    + ' return { state: __gbScriptureIndexState, load: __gbLoadScriptureIndex };',
  );
  const runtime = factory(fakeFetch, fakeSetTimeout, fakeClearTimeout, FakeAbortController);
  const runTimers = () => {
    const pending = timers.splice(0, timers.length);
    for (const timer of pending) if (timer.callback) timer.callback();
  };
  return { ...runtime, calls, aborted, runTimers, timers };
}

const settle = () => new Promise((resolve) => setImmediate(resolve));

async function main() {
  // 1. Concurrent callers share one request.
  {
    let resolveFetch;
    const harness = createHarness(() => new Promise((resolve) => { resolveFetch = resolve; }));
    const seen = [];
    harness.load((value) => seen.push(value));
    harness.load((value) => seen.push(value));
    if (harness.calls.length !== 1) fail(`two concurrent callers made ${harness.calls.length} requests, expected 1`);
    resolveFetch({ ok: true, json: async () => VALID_INDEX });
    await settle();
    await settle();
    if (seen.length !== 2) fail(`two concurrent callers received ${seen.length} answers, expected 2`);
    if (!seen.every((value) => value && value.schemaVersion === 1)) fail('concurrent callers did not receive the parsed index');
    if (harness.state.loaded !== true) fail('a successful load must mark the index as loaded');
    const cached = [];
    harness.load((value) => cached.push(value));
    if (harness.calls.length !== 1) fail('a cached index must not trigger another request');
    if (!cached.length || !cached[0]) fail('a cached index must be delivered synchronously');
  }

  // 2. Transient failure is retried once, then succeeds.
  {
    const harness = createHarness((call) => (call === 0
      ? Promise.reject(new Error('network down'))
      : Promise.resolve({ ok: true, json: async () => VALID_INDEX })));
    const first = [];
    harness.load((value) => first.push(value));
    await settle();
    await settle();
    if (harness.calls.length !== 1) fail(`a failed load made ${harness.calls.length} requests, expected 1 before the retry`);
    if (!first.length || first[0] !== null) fail('a failed load must answer null to the waiting caller');
    if (harness.state.loaded !== false) fail('a failed load must not leave the index marked as loaded');
    const second = [];
    harness.load((value) => second.push(value));
    await settle();
    await settle();
    if (harness.calls.length !== 2) fail(`the retry made ${harness.calls.length} requests in total, expected 2`);
    if (!second.length || !second[0] || second[0].schemaVersion !== 1) fail('the retry after a transient failure must deliver the index');
  }

  // 3. Two failures stop retries and answer immediately.
  {
    const harness = createHarness(() => Promise.reject(new Error('still down')));
    harness.load(() => {});
    await settle();
    await settle();
    harness.load(() => {});
    await settle();
    await settle();
    if (harness.calls.length !== 2) fail(`two failures made ${harness.calls.length} requests, expected 2`);
    const third = [];
    harness.load((value) => third.push(value));
    await settle();
    if (harness.calls.length !== 2) fail('after two failures the loader must stop hitting the network');
    if (third.length !== 1 || third[0] !== null) fail('after two failures the loader must answer null immediately');
  }

  // 4. A request that never settles is aborted and answered.
  {
    const harness = createHarness(() => new Promise(() => {}));
    const answers = [];
    harness.load((value) => answers.push(value));
    if (!harness.timers.length) {
      fail('a pending request must arm a timeout');
    } else {
      const [timer] = harness.timers;
      if (!(timer.delay > 0)) fail(`the timeout must be positive, got ${timer.delay}`);
      harness.runTimers();
      await settle();
      if (!answers.length || answers[0] !== null) fail('an aborted request must answer null');
      if (!harness.aborted.length) fail('an aborted request must abort its fetch through AbortController');
      if (harness.state.loading !== false) fail('an aborted request must release the loading flag');
      if (harness.state.loaded !== false) fail('an aborted request must not mark the index as loaded');
    }
  }

  if (failures.length) {
    console.error(`Search Scripture index resilience contract failed: ${failures.length} problem(s).`);
    process.exit(1);
  }
  console.log('Search Scripture index resilience contract passed: shared in-flight request, retry after a transient failure, bounded retries, timeout with abort.');
}

main().catch((error) => {
  console.error(`SEARCH SCRIPTURE INDEX RESILIENCE FAILED: ${error.message}`);
  process.exit(1);
});
