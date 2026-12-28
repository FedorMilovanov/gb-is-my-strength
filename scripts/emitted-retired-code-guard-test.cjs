'use strict';

const assert = require('node:assert/strict');
const { findRetiredCodeResidue } = require('./lib/emitted-retired-code-guard.cjs');

assert.deepEqual(findRetiredCodeResidue([
  { path: 'js/site-consent.js', content: 'window.ym(108779157, "init", { webvisor: false });' },
  { path: 'index.html', content: '<script src="/js/site-consent.js"></script>' },
  { path: 'docs/example.md', content: 'quiz_answer 108353327' },
]), [], 'current consent counter is allowed and non-emitted docs are outside scope');
assert.deepEqual(findRetiredCodeResidue([
  { path: 'js/retired.js', content: 'function quiz_answer() {}' },
  { path: 'articles/page/index.html', content: '<script>var counter=108353327</script>' },
  { path: 'assets/mention.txt', content: '108353327' },
]), [
  'js/retired.js: quiz_answer',
  'articles/page/index.html: legacy Yandex counter 108353327',
], 'retired identifiers are rejected only in emitted JavaScript and HTML');
console.log('Emitted retired-code guard: PASS (JS/HTML negative fixtures, current counter allowlist, non-emitted exclusion)');
