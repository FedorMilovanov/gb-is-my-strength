'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { classifyConsoleError } = require('./lib/visual-audit-console-classification.cjs');

const sourceUrl = 'https://mc.yandex.ru/metrika/tag.js?id=108353327';
const consoleError = {
  message: 'Failed to load resource: net::ERR_CONNECTION_CLOSED',
  sourceUrl,
  line: 0,
  column: 0,
};
const failedRequest = {
  url: sourceUrl,
  resourceType: 'script',
  errorText: 'net::ERR_CONNECTION_CLOSED',
};

assert.deepEqual(classifyConsoleError(consoleError, [failedRequest]), {
  classification: 'sandbox-egress-blocked-third-party-metrika',
  severity: 'LOW',
  failedRequest,
}, 'only the observed Yandex Metrika egress failure receives the sandbox annotation');
assert.equal(classifyConsoleError(consoleError, []).classification, 'unclassified-console-error',
  'the console message alone is insufficient to infer sandbox egress');
assert.equal(classifyConsoleError(consoleError, [{
  ...failedRequest,
  errorText: 'net::ERR_NAME_NOT_RESOLVED',
}]).classification, 'unclassified-console-error',
  'a different network failure remains unclassified');
assert.equal(classifyConsoleError({ ...consoleError, sourceUrl: 'https://example.invalid/script.js' }, [{
  ...failedRequest,
  url: 'https://example.invalid/script.js',
}]).classification, 'unclassified-console-error',
  'other external hosts are never assumed to be harmless');
assert.equal(classifyConsoleError({
  ...consoleError,
  sourceUrl: sourceUrl.replace('108353327', '108779157'),
}, [{
  ...failedRequest,
  url: sourceUrl.replace('108353327', '108779157'),
}]).classification, 'unclassified-console-error',
  'the current consent-gated counter is not the observed retired-counter sandbox failure');
assert.equal(classifyConsoleError({
  ...consoleError,
  sourceUrl: sourceUrl + '&unexpected=1',
}, [{ ...failedRequest, url: sourceUrl + '&unexpected=1' }]).classification, 'unclassified-console-error',
  'an expanded tag URL remains unclassified without matching observed evidence');
assert.equal(classifyConsoleError({ ...consoleError, message: 'PAGE_ERROR: TypeError' }, [failedRequest]).severity, 'MEDIUM',
  'page exceptions remain actionable console errors');

const visualAudit = fs.readFileSync(path.join(__dirname, 'visual-audit.js'), 'utf8');
assert.match(visualAudit, /groupedFindings/,
  'the report must retain deduplicated presentation groups alongside raw events');
assert.match(visualAudit, /bugs:\s*bugs\.sort/,
  'the raw findings must be preserved in the report');
assert.doesNotMatch(visualAudit, /n\s*\/\s*totalCombos\s*>\s*0\.6/,
  'finding frequency must never suppress defects');
assert.match(visualAudit, /kind:\s*'console-error',[\s\S]{0,120}classification,/,
  'console events must retain explicit root-cause classifications');

console.log('Visual audit console classification contract: PASS (7 evidence cases; no frequency suppression)');
