#!/usr/bin/env node
'use strict';

const assert = require('assert/strict');
const {
  auditSearchIndexPolicy,
  validatePolicyShape,
} = require('./lib/search-index-policy-contract');

const route = '/fixture/';
const record = {
  route,
  owner: { status: 'production-dist' },
};
const policy = {
  indexPolicy: 'index',
  pagefindPolicy: 'include',
  searchManifestPolicy: 'include',
  sitemapPolicy: 'include',
  rssPolicy: 'exclude',
  contentKind: 'article',
  librarySection: 'Богословие',
  topicCategory: 'Тест',
};
const observed = {
  route,
  dist: {
    exists: true,
    noindex: false,
    pagefindBodyCount: 1,
    pagefindMetaCount: 0,
    pagefindFilterCount: 0,
  },
  membership: {
    searchManifest: true,
    sitemap: true,
    rss: false,
  },
};

function audit(registry, observations = [observed], records = [record]) {
  return auditSearchIndexPolicy({
    registry,
    productionRecords: records,
    observations,
  });
}

const clean = audit({ version: 1, routes: { [route]: policy } });
assert.deepEqual(clean.problems, [], clean.problems.join('\n'));
assert.equal(clean.productionRouteCount, 1);
assert.equal(clean.policyRouteCount, 1);

const missing = audit({ version: 1, routes: {} });
assert.ok(missing.problems.some((problem) => problem.includes('production route missing policy')));

const unexpected = audit({
  version: 1,
  routes: {
    [route]: policy,
    '/ghost/': policy,
  },
});
assert.ok(unexpected.problems.some((problem) => problem.includes('policy exists for non-production route')));

const invalidKind = validatePolicyShape(route, { ...policy, contentKind: 'essay' });
assert.ok(invalidKind.some((problem) => problem.includes('invalid contentKind')));

const noindexLeak = validatePolicyShape(route, {
  ...policy,
  indexPolicy: 'noindex',
  pagefindPolicy: 'include',
  searchManifestPolicy: 'include',
  sitemapPolicy: 'include',
  rssPolicy: 'include',
});
assert.equal(noindexLeak.filter((problem) => problem.includes('noindex requires')).length, 4);

const robotsDrift = audit(
  { version: 1, routes: { [route]: policy } },
  [{ ...observed, dist: { ...observed.dist, noindex: true } }]
);
assert.ok(robotsDrift.problems.some((problem) => problem.includes('dist.noindex=true')));

const pagefindDrift = audit(
  { version: 1, routes: { [route]: policy } },
  [{ ...observed, dist: { ...observed.dist, pagefindBodyCount: 0 } }]
);
assert.ok(pagefindDrift.problems.some((problem) => problem.includes('no data-pagefind-body')));

const manifestDrift = audit(
  { version: 1, routes: { [route]: policy } },
  [{ ...observed, membership: { ...observed.membership, searchManifest: false } }]
);
assert.ok(manifestDrift.problems.some((problem) => problem.includes('searchManifestPolicy=include')));

const sitemapDrift = audit(
  { version: 1, routes: { [route]: policy } },
  [{ ...observed, membership: { ...observed.membership, sitemap: false } }]
);
assert.ok(sitemapDrift.problems.some((problem) => problem.includes('sitemapPolicy=include')));

const rssDrift = audit(
  { version: 1, routes: { [route]: { ...policy, rssPolicy: 'include' } } },
  [observed]
);
assert.ok(rssDrift.problems.some((problem) => problem.includes('rssPolicy=include')));


const sitemapOnlyPolicy = {
  ...policy,
  searchManifestPolicy: 'exclude',
  sitemapPolicy: 'include',
  sitemapLastmod: '2026-12-11T00:00:00+03:00',
};
const sitemapOnlyObserved = {
  ...observed,
  membership: { searchManifest: false, sitemap: true, rss: false },
};
const sitemapOnlyClean = audit(
  { version: 1, routes: { [route]: sitemapOnlyPolicy } },
  [sitemapOnlyObserved]
);
assert.deepEqual(sitemapOnlyClean.problems, [], sitemapOnlyClean.problems.join('\n'));

const sitemapOnlyMissingDate = audit(
  { version: 1, routes: { [route]: { ...sitemapOnlyPolicy, sitemapLastmod: undefined } } },
  [sitemapOnlyObserved]
);
assert.ok(sitemapOnlyMissingDate.problems.some((problem) => problem.includes('requires sitemapLastmod')));

const sitemapLastmodBadFormat = validatePolicyShape(route, {
  ...sitemapOnlyPolicy,
  sitemapLastmod: 'yesterday',
});
assert.ok(sitemapLastmodBadFormat.some((problem) => problem.includes('ISO-8601')));

const invalidSitemapLastmods = [
  '0000-02-29T00:00:00Z',
  '1900-02-29T00:00:00Z',
  '2025-02-29T00:00:00Z',
  '2026-02-30T00:00:00Z',
  '2026-04-31T00:00:00+03:00',
  '2026-00-01T00:00:00Z',
  '2026-13-01T00:00:00Z',
  '2026-01-00T00:00:00Z',
  '2026-12-11T24:00:00Z',
  '2026-12-11T23:60:00Z',
  '2026-12-11T23:59:60Z',
  '2026-12-11T00:00:00+24:00',
  '2026-12-11T00:00:00+03:60',
  '2026-12-11T00:00:00',
  '0001-01-01T00:00:00+01:00',
  '9999-12-31T23:59:59-01:00',
];
const validSitemapLastmods = [
  '0001-01-01T00:00:00Z',
  '0001-01-01T01:00:00+01:00',
  '9999-12-31T22:59:59-01:00',
  '0096-02-29T00:00:00Z',
  '2000-02-29T00:00:00Z',
  '2024-02-29T00:00:00Z',
  '2026-12-11T00:00:00+03:00',
  '2026-12-31T23:59:59.999-05:00',
  '2026-01-01T00:00:00.1+14:00',
];
for (const sitemapLastmod of invalidSitemapLastmods) {
  const problems = validatePolicyShape(route, { ...sitemapOnlyPolicy, sitemapLastmod });
  assert.ok(problems.some((problem) => problem.includes('ISO-8601')), `Accepted invalid lastmod: ${sitemapLastmod}`);
}
for (const sitemapLastmod of validSitemapLastmods) {
  assert.deepEqual(validatePolicyShape(route, { ...sitemapOnlyPolicy, sitemapLastmod }), [], sitemapLastmod);
}

const sitemapLastmodWrongOwner = validatePolicyShape(route, {
  ...policy,
  sitemapLastmod: '2026-12-11T00:00:00+03:00',
});
assert.ok(sitemapLastmodWrongOwner.some((problem) => problem.includes('requires searchManifestPolicy=exclude')));

console.log('✅ search/index policy mutation contract');
