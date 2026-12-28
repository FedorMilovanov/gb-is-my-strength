'use strict';

/**
 * Classify only the one directly observed sandbox egress failure. This is an
 * evidence-based annotation, not a suppression rule: every classified event
 * remains in the report. Any mismatch stays an unclassified error at MEDIUM.
 */
function classifyConsoleError(error, failedRequests = []) {
  const sourceUrl = typeof error?.sourceUrl === 'string' ? error.sourceUrl : '';
  const failedRequest = failedRequests.find((request) => request.url === sourceUrl) || null;
  let sourceHost = '';
  try {
    sourceHost = new URL(sourceUrl).hostname;
  } catch {
    // Missing or non-URL source locations remain unclassified.
  }

  const isConfirmedSandboxMetrikaFailure = error?.message === 'Failed to load resource: net::ERR_CONNECTION_CLOSED'
    && sourceUrl === 'https://mc.yandex.ru/metrika/tag.js?id=108353327'
    && sourceHost === 'mc.yandex.ru'
    && failedRequest?.url === sourceUrl
    && failedRequest?.resourceType === 'script'
    && failedRequest?.errorText === 'net::ERR_CONNECTION_CLOSED';

  return {
    classification: isConfirmedSandboxMetrikaFailure
      ? 'sandbox-egress-blocked-third-party-metrika'
      : 'unclassified-console-error',
    severity: isConfirmedSandboxMetrikaFailure ? 'LOW' : 'MEDIUM',
    failedRequest,
  };
}

module.exports = { classifyConsoleError };
