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

function causeAssessment() {
  return { suspected: null, confirmed: null, status: 'not-established' };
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
    causeAssessment: causeAssessment(),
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
        causeAssessment: causeAssessment(),
        productImpact: impact,
        environmentContext,
      },
    });
  }

  for (const error of consoleErrors) {
    const classified = classifyConsoleError(error, failedRequests, { documentStatus });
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
    const detail = String(error).slice(0, 240);
    const match = String(error).match(/^(\d{3})\s+(https?:\/\/\S+)$/);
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
        causeAssessment: causeAssessment(),
        productImpact: impact,
        environmentContext,
      },
    });
  }

  return findings;
}

module.exports = { classifyConsoleError, collectRuntimeFindings, resourceIdentity };
