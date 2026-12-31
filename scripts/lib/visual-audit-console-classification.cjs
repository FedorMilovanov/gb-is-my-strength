'use strict';

const METRIKA_HOST = 'mc.yandex.ru';
const METRIKA_PATH = '/metrika/tag.js';

function resourceIdentity(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl) return null;

  try {
    const url = new URL(rawUrl);
    const isMetrikaTag = url.hostname === METRIKA_HOST && url.pathname === METRIKA_PATH;
    return {
      kind: isMetrikaTag ? 'third-party-analytics-script' : 'resource',
      provider: isMetrikaTag ? 'Yandex Metrika' : null,
      host: url.hostname,
      path: url.pathname,
      counterId: isMetrikaTag ? url.searchParams.get('id') : null,
    };
  } catch {
    return null;
  }
}

const CONFIRMED_CAUSE_STATUSES = new Set([
  'confirmed-product-defect',
  'confirmed-environment-limitation',
  'confirmed-stale-fixture',
]);

function causeAssessment(adjudication = null) {
  if (adjudication == null) {
    return { suspected: null, confirmed: null, status: 'not-established', evidence: [] };
  }
  if (!adjudication || typeof adjudication !== 'object' || Array.isArray(adjudication)) {
    throw new TypeError('cause adjudication must be an explicit evidence-backed object');
  }

  const status = adjudication.status;
  const summary = typeof adjudication.summary === 'string' ? adjudication.summary.trim() : '';
  const evidence = Array.isArray(adjudication.evidence)
    ? adjudication.evidence.filter((item) => typeof item === 'string').map((item) => item.trim()).filter(Boolean)
    : [];
  if (!CONFIRMED_CAUSE_STATUSES.has(status)) {
    throw new TypeError(`unsupported confirmed cause status: ${String(status)}`);
  }
  if (!summary || evidence.length === 0) {
    throw new TypeError('confirmed cause requires a concise summary and at least one evidence reference');
  }

  // This is caller-supplied adjudication, never inferred from URLs, error text,
  // frequency, or runner labels. It describes cause only; it does not erase the
  // observation or change severity/product-impact assessment.
  return { suspected: null, confirmed: summary, status, evidence };
}

function eventCauseAdjudication(event) {
  return event && typeof event === 'object' ? event.causeAdjudication || null : null;
}

function productImpact(documentStatus) {
  return {
    documentStatus: Number.isInteger(documentStatus) ? documentStatus : null,
    assessment: 'not-assessed',
  };
}

function classifyConsoleError(error, failedRequests = [], context = {}) {
  const sourceUrl = typeof error?.sourceUrl === 'string' ? error.sourceUrl : '';
  const failedRequest = failedRequests.find((request) => request.url === sourceUrl) || null;
  const identity = resourceIdentity(sourceUrl);

  return {
    classification: identity?.provider
      ? 'identified-third-party-analytics-resource'
      : 'unclassified-console-error',
    // URL identity and an error string do not establish severity, cause, or impact.
    severity: 'MEDIUM',
    observation: {
      message: typeof error?.message === 'string' ? error.message : String(error),
      sourceUrl: sourceUrl || null,
      line: Number.isInteger(error?.line) ? error.line : 0,
      column: Number.isInteger(error?.column) ? error.column : 0,
      failedRequest: failedRequest ? {
        url: failedRequest.url,
        resourceType: failedRequest.resourceType || 'unknown',
        errorText: failedRequest.errorText || 'unknown',
      } : null,
    },
    resourceIdentity: identity,
    causeAssessment: causeAssessment(context.causeAdjudication),
    productImpact: productImpact(context.documentStatus),
  };
}

function collectRuntimeFindings({
  consoleErrors = [],
  failedRequests = [],
  networkErrors = [],
  page,
  viewport,
  documentStatus = null,
  environmentContext = {},
}) {
  const findings = [];
  const impact = productImpact(documentStatus);

  for (const request of failedRequests) {
    const observation = {
      url: typeof request?.url === 'string' ? request.url : '',
      resourceType: typeof request?.resourceType === 'string' ? request.resourceType : 'unknown',
      errorText: typeof request?.errorText === 'string' ? request.errorText : 'unknown',
    };
    findings.push({
      severity: 'MEDIUM',
      page,
      viewport,
      kind: 'request-failure',
      detail: `${observation.errorText} ${observation.url}`.slice(0, 240),
      evidence: {
        observation,
        resourceIdentity: resourceIdentity(observation.url),
        causeAssessment: causeAssessment(eventCauseAdjudication(request)),
        productImpact: impact,
        environmentContext,
      },
    });
  }

  for (const error of consoleErrors) {
    const classified = classifyConsoleError(error, failedRequests, {
      documentStatus,
      causeAdjudication: eventCauseAdjudication(error),
    });
    findings.push({
      severity: classified.severity,
      page,
      viewport,
      kind: 'console-error',
      classification: classified.classification,
      // Preserve the existing human-readable detail while adding structured evidence.
      detail: classified.observation.message.slice(0, 240),
      evidence: {
        observation: classified.observation,
        resourceIdentity: classified.resourceIdentity,
        causeAssessment: classified.causeAssessment,
        productImpact: classified.productImpact,
        environmentContext,
      },
    });
  }

  for (const error of networkErrors) {
    const detailText = typeof error === 'string'
      ? error
      : typeof error?.detail === 'string' ? error.detail : String(error);
    const detail = detailText.slice(0, 240);
    const match = detailText.match(/^(\d{3})\s+(https?:\/\/\S+)$/);
    findings.push({
      severity: 'MEDIUM',
      page,
      viewport,
      kind: 'network-error',
      detail,
      evidence: {
        observation: {
          status: match ? Number(match[1]) : null,
          url: match ? match[2] : null,
        },
        resourceIdentity: match ? resourceIdentity(match[2]) : null,
        causeAssessment: causeAssessment(eventCauseAdjudication(error)),
        productImpact: impact,
        environmentContext,
      },
    });
  }

  return findings;
}

module.exports = { classifyConsoleError, collectRuntimeFindings, resourceIdentity };
