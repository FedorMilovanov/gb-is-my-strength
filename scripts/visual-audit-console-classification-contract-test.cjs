'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  classifyConsoleError,
  collectRuntimeFindings,
} = require('./lib/visual-audit-console-classification.cjs');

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
const observed = classifyConsoleError(consoleError, [failedRequest], { documentStatus: 200 });
assert.equal(observed.classification, 'identified-third-party-analytics-resource',
  'the known endpoint may be identified without attributing its failure cause');
assert.equal(observed.severity, 'MEDIUM',
  'resource identity and error frequency must not lower severity');
assert.deepEqual(observed.resourceIdentity, {
  kind: 'third-party-analytics-script',
  provider: 'Yandex Metrika',
  host: 'mc.yandex.ru',
  path: '/metrika/tag.js',
  counterId: '108353327',
}, 'the report identifies the requested resource independently of cause');
assert.deepEqual(observed.observation.failedRequest, failedRequest,
  'the matched browser network failure remains attached as evidence');
assert.deepEqual(observed.causeAssessment, {
  suspected: null,
  confirmed: null,
  status: 'not-established',
  evidence: [],
}, 'ERR_CONNECTION_CLOSED and a URL do not prove sandbox egress as root cause');

const adjudications = [
  ['confirmed-product-defect', 'Synthetic example: product defect reproduced independently', ['fixture:test-product-defect-proof']],
  ['confirmed-environment-limitation', 'Synthetic example: runner-only limitation isolated by a control', ['fixture:test-environment-proof']],
  ['confirmed-stale-fixture', 'Synthetic example: fixture route absent from the current artifact census', ['fixture:test-stale-fixture-proof']],
];
for (const [status, summary, evidence] of adjudications) {
  const assessment = classifyConsoleError(consoleError, [failedRequest], {
    documentStatus: 200,
    causeAdjudication: { status, summary, evidence },
  });
  assert.deepEqual(assessment.causeAssessment, { suspected: null, confirmed: summary, status, evidence },
    `${status} is represented only when an explicit evidence-backed adjudication is supplied`);
  assert.equal(assessment.severity, 'MEDIUM', `${status} cannot silently lower finding severity`);
  assert.equal(assessment.observation.failedRequest.errorText, failedRequest.errorText,
    `${status} does not erase the observed request failure`);
  assert.equal(assessment.productImpact.assessment, 'not-assessed',
    `${status} does not invent a product-impact assessment`);
}
assert.throws(() => classifyConsoleError(consoleError, [failedRequest], {
  causeAdjudication: { status: 'confirmed-environment-limitation', summary: 'sandbox' },
}), /requires a concise summary and at least one evidence reference/,
'cause claims without an evidence reference fail closed');
const severityAttempt = classifyConsoleError(consoleError, [failedRequest], {
  causeAdjudication: {
    status: 'confirmed-product-defect', summary: 'Reproduced defect', evidence: ['W4:test'], severity: 'LOW',
  },
});
assert.equal(severityAttempt.severity, 'MEDIUM', 'adjudication input cannot lower severity');
assert.throws(() => classifyConsoleError(consoleError, [failedRequest], {
  causeAdjudication: { status: 'sandbox', summary: 'The URL matched', evidence: ['W1:url-match'] },
}), /unsupported confirmed cause status/,
'unsupported dispositions and URL-only sandbox claims fail closed');
assert.deepEqual(observed.productImpact, {
  documentStatus: 200,
  assessment: 'not-assessed',
}, 'a successful document response does not prove analytics impact or no impact');

const noNetworkEvidence = classifyConsoleError(consoleError, []);
assert.equal(noNetworkEvidence.classification, 'identified-third-party-analytics-resource',
  'resource identity comes from the source URL, not a cause inference');
assert.equal(noNetworkEvidence.observation.failedRequest, null,
  'a console message without a matching request is not network-failure evidence');
assert.equal(noNetworkEvidence.causeAssessment.confirmed, null,
  'a URL alone never confirms a cause');

const differentNetworkError = classifyConsoleError(consoleError, [{
  ...failedRequest,
  errorText: 'net::ERR_NAME_NOT_RESOLVED',
}]);
assert.equal(differentNetworkError.severity, 'MEDIUM', 'different network errors remain actionable');
assert.equal(differentNetworkError.causeAssessment.status, 'not-established');

const otherHost = classifyConsoleError({ ...consoleError, sourceUrl: 'https://example.invalid/script.js' }, [{
  ...failedRequest,
  url: 'https://example.invalid/script.js',
}]);
assert.equal(otherHost.classification, 'unclassified-console-error',
  'other hosts are not assigned the Metrika resource identity');
assert.equal(otherHost.severity, 'MEDIUM', 'unknown resources do not get downgraded');

const newerCounterUrl = sourceUrl.replace('108353327', '108779157');
const newerCounter = classifyConsoleError({ ...consoleError, sourceUrl: newerCounterUrl }, [{
  ...failedRequest,
  url: newerCounterUrl,
}]);
assert.equal(newerCounter.resourceIdentity.provider, 'Yandex Metrika',
  'resource identity is independent of the retired counter identifier');
assert.equal(newerCounter.severity, 'MEDIUM', 'a different counter does not inherit a low severity');
assert.equal(newerCounter.causeAssessment.confirmed, null);

const expandedUrl = sourceUrl + '&unexpected=1';
const expanded = classifyConsoleError({ ...consoleError, sourceUrl: expandedUrl }, [{
  ...failedRequest,
  url: expandedUrl,
}]);
assert.equal(expanded.resourceIdentity.provider, 'Yandex Metrika',
  'query-string variation identifies the same resource path without asserting cause');
assert.equal(expanded.causeAssessment.status, 'not-established');

const pageException = {
  message: 'PAGE_ERROR: TypeError: application failure',
  sourceUrl: '',
  line: 0,
  column: 0,
};
const pageExceptionClassification = classifyConsoleError(pageException, [failedRequest]);
assert.equal(pageExceptionClassification.classification, 'unclassified-console-error');
assert.equal(pageExceptionClassification.severity, 'MEDIUM',
  'page exceptions are retained at the normal actionable severity');
assert.equal(pageExceptionClassification.observation.failedRequest, null,
  'a page exception cannot be attributed to an unrelated failed request');

const runtimeContext = {
  page: '/fixture/',
  viewport: 'mobile',
  documentStatus: null,
  environmentContext: { runner: 'contract-test', ci: false },
};
const failedNavigation = collectRuntimeFindings({
  ...runtimeContext,
  consoleErrors: [pageException],
  failedRequests: [
    { url: 'https://site.example/fixture/', resourceType: 'document', errorText: 'net::ERR_CONNECTION_RESET' },
    { url: 'https://site.example/assets/app.js', resourceType: 'script', errorText: 'net::ERR_CONNECTION_RESET' },
  ],
  networkErrors: [
    '503 https://site.example/assets/main.css',
    '404 https://site.example/favicon.ico',
  ],
});
assert.equal(failedNavigation.length, 5,
  'a thrown/timed-out navigation still reports its page exception, document/script requests and every HTTP resource error');
assert.ok(failedNavigation.every((finding) => finding.evidence.causeAssessment.status === 'not-established'),
  'observed network/HTTP failures alone remain distinct from a confirmed environment cause or product defect');
assert.deepEqual(failedNavigation.map((finding) => finding.kind).sort(), [
  'console-error', 'network-error', 'network-error', 'request-failure', 'request-failure',
]);
assert.ok(failedNavigation.every((finding) => finding.severity === 'MEDIUM'),
  'resource failures are visible without unsupported root-cause severity downgrades');
assert.ok(failedNavigation.some((finding) => finding.evidence.observation.resourceType === 'document'),
  'the primary document request failure is retained');
assert.ok(failedNavigation.some((finding) => finding.evidence.resourceIdentity.path === '/assets/app.js'),
  'a primary application script failure is retained');
assert.ok(failedNavigation.some((finding) => finding.detail.startsWith('503 ')),
  'HTTP status errors remain visible');
assert.ok(failedNavigation.some((finding) => finding.detail.includes('/favicon.ico')),
  'favicon HTTP errors are not silently filtered');
assert.ok(failedNavigation.some((finding) => finding.detail === pageException.message),
  'page exceptions remain visible after failed navigation');
assert.ok(failedNavigation.every((finding) =>
  JSON.stringify(finding.evidence.environmentContext) === JSON.stringify(runtimeContext.environmentContext)),
'runner context remains alongside event evidence');

const individuallyAdjudicated = collectRuntimeFindings({
  ...runtimeContext,
  failedRequests: [{
    ...failedRequest,
    causeAdjudication: {
      status: adjudications[2][0], summary: adjudications[2][1], evidence: adjudications[2][2],
    },
  }],
  consoleErrors: [{ ...pageException, causeAdjudication: {
    status: adjudications[0][0], summary: adjudications[0][1], evidence: adjudications[0][2],
  } }],
  networkErrors: [{
    detail: '503 https://site.example/assets/main.css',
    causeAdjudication: {
      status: adjudications[1][0], summary: adjudications[1][1], evidence: adjudications[1][2],
    },
  }],
});
assert.deepEqual(individuallyAdjudicated.map((finding) => finding.evidence.causeAssessment.status), [
  'confirmed-stale-fixture', 'confirmed-product-defect', 'confirmed-environment-limitation',
], 'event-level evidence keeps fixture, product, and environment conclusions attached only to their own finding');
assert.deepEqual(individuallyAdjudicated.map((finding) => finding.kind), [
  'request-failure', 'console-error', 'network-error',
], 'cause adjudication never collapses or re-labels observed network evidence');
assert.ok(individuallyAdjudicated.every((finding) => finding.severity === 'MEDIUM'),
  'event-level cause adjudication never suppresses or downgrades the corresponding raw finding');
assert.equal(individuallyAdjudicated[2].evidence.observation.status, 503,
  'structured network-error details preserve the HTTP observation');

const repeatedErrors = collectRuntimeFindings({
  ...runtimeContext,
  consoleErrors: Array.from({ length: 100 }, (_, index) => ({
    ...consoleError,
    line: index,
  })),
  failedRequests: [],
  networkErrors: [],
});
assert.equal(repeatedErrors.length, 100, 'one hundred repeated console events remain individually reportable');
assert.ok(repeatedErrors.every((event) => event.severity === 'MEDIUM'),
  'event frequency does not lower severity or suppress raw events');

const visualAudit = fs.readFileSync(path.join(__dirname, 'visual-audit.js'), 'utf8');
const runtimeModule = fs.readFileSync(path.join(__dirname, 'lib/visual-audit-console-classification.cjs'), 'utf8');
assert.match(visualAudit, /groupedFindings/, 'deduplicated summaries remain available');
assert.match(visualAudit, /bugs:\s*bugs\.sort/, 'raw findings remain in the report');
assert.doesNotMatch(visualAudit, /n\s*\/\s*totalCombos\s*>\s*0\.6/,
  'finding frequency must never suppress defects');
assert.doesNotMatch(visualAudit, /apple-touch-icon/,
  'resource-response failures must not be filtered by resource name');
assert.match(visualAudit, /collectRuntimeFindings\([\s\S]{0,450}bugs\.push\(\.\.\.runtimeFindings\)/,
  'runtime evidence is collected into raw findings');
assert.match(visualAudit, /finally\s*\{[\s\S]{0,700}collectRuntimeFindings/,
  'runtime evidence is recorded on success and on failed navigation');
assert.match(runtimeModule, /for \(const request of failedRequests\)/,
  'all request failures are retained independently of console output');
assert.match(runtimeModule, /for \(const error of consoleErrors\)/,
  'all console events, including page exceptions, are retained');
assert.match(runtimeModule, /for \(const error of networkErrors\)/,
  'HTTP response errors remain visible');
assert.match(visualAudit, /rawBugs:\s*bugs\.length/,
  'the legacy report count remains available');
assert.match(visualAudit, /filteredBugs:\s*bugs\.length/,
  'the legacy filtered count remains compatible and now equals the unsuppressed total');
assert.match(visualAudit, /severity:\s*'HIGH',[\s\S]{0,120}kind:\s*'page-status'/,
  'document-level status failures remain blocking findings');

console.log('Visual audit evidence contract: PASS (100 repeated errors; page exception; document/script/HTTP failures; cause remains unassigned)');
