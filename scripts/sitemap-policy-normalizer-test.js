#!/usr/bin/env node
'use strict';

const assert = require('assert/strict');
const { normalizeSitemap } = require('./sitemap-policy-normalizer');
const { seriesPolicySeeds } = require('./search-manifest-policy-normalizer');

const siteUrl = 'https://gospod-bog.ru';
const articleRoute = '/fixture-article/';
const landingRoute = '/fixture-department/';
const policyRegistry = {
  routes: {
    [articleRoute]: {
      indexPolicy: 'index',
      searchManifestPolicy: 'include',
      sitemapPolicy: 'include',
      contentKind: 'article',
    },
    [landingRoute]: {
      indexPolicy: 'index',
      searchManifestPolicy: 'exclude',
      sitemapPolicy: 'include',
      sitemapLastmod: '2026-12-11T00:00:00+03:00',
      contentKind: 'landing',
    },
  },
};
const manifest = {
  project: { url: siteUrl },
  items: [{
    id: 'fixture-article',
    type: 'article',
    url: articleRoute,
    title: 'Fixture article',
    description: 'Fixture',
    section: 'Research',
    modifiedTime: '2026-12-10T12:00:00+03:00',
    publishedTime: '2026-12-09T12:00:00+03:00',
    image: '/images/fixture.webp',
  }],
};
const productionRecords = [articleRoute, landingRoute].map((route) => ({
  route,
  owner: { status: 'production-dist' },
}));
const current = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n</urlset>\n';

const first = normalizeSitemap({ current, policyRegistry, manifest, productionRecords, siteUrl });
assert.deepEqual(first.missing, [articleRoute, landingRoute]);
assert.deepEqual(first.skipped, []);
assert.ok(first.xml.includes('<loc>https://gospod-bog.ru/fixture-department/</loc>'));
assert.ok(first.xml.includes('<lastmod>2026-12-10T09:00:00.000Z</lastmod>'));
assert.ok(first.xml.includes('<lastmod>2026-12-10T21:00:00.000Z</lastmod>'));
const landingBlock = first.xml.split('<url>').find((block) => block.includes(landingRoute));
assert.ok(landingBlock);
assert.ok(!landingBlock.includes('<image:image>'), 'sitemap-only landing may omit optional image metadata');
assert.ok(landingBlock.includes('<priority>0.7</priority>'));

const second = normalizeSitemap({
  current: first.xml,
  policyRegistry,
  manifest,
  productionRecords,
  siteUrl,
});
assert.equal(second.xml, first.xml, 'normalization must be idempotent');
assert.deepEqual(second.missing, []);
assert.deepEqual(second.stale, []);
assert.deepEqual(second.skipped, []);

const missingDatePolicy = {
  routes: {
    [landingRoute]: {
      ...policyRegistry.routes[landingRoute],
      sitemapLastmod: undefined,
    },
  },
};
const missingDate = normalizeSitemap({
  current,
  policyRegistry: missingDatePolicy,
  manifest: { project: { url: siteUrl }, items: [] },
  productionRecords: [productionRecords[1]],
  siteUrl,
});
assert.deepEqual(missingDate.missing, []);
assert.equal(missingDate.skipped[0].reason, 'SITEMAP_LASTMOD_MISSING');

const invalidDatePolicy = {
  routes: {
    [landingRoute]: {
      ...policyRegistry.routes[landingRoute],
      sitemapLastmod: 'not-a-date',
    },
  },
};
const invalidDate = normalizeSitemap({
  current,
  policyRegistry: invalidDatePolicy,
  manifest: { project: { url: siteUrl }, items: [] },
  productionRecords: [productionRecords[1]],
  siteUrl,
});
assert.equal(invalidDate.skipped[0].reason, 'INVALID_SITEMAP_LASTMOD');

for (const sitemapLastmod of [
  '0001-01-01T00:00:00+01:00',
  '9999-12-31T23:59:59-01:00',
  '2026-02-30T00:00:00Z',
  '2026-12-11T24:00:00Z',
]) {
  const result = normalizeSitemap({
    current,
    policyRegistry: { routes: { [landingRoute]: {
      ...policyRegistry.routes[landingRoute], sitemapLastmod,
    } } },
    manifest: { project: { url: siteUrl }, items: [] },
    productionRecords: [productionRecords[1]],
    siteUrl,
  });
  assert.equal(result.xml, current, sitemapLastmod);
  assert.deepEqual(result.missing, [], sitemapLastmod);
  assert.equal(result.skipped[0]?.reason, 'INVALID_SITEMAP_LASTMOD', sitemapLastmod);
}

for (const [sitemapLastmod, expected] of [
  ['0001-01-01T01:00:00+01:00', '0001-01-01T00:00:00.000Z'],
  ['9999-12-31T22:59:59-01:00', '9999-12-31T23:59:59.000Z'],
  ['2026-12-11T00:00:00+03:00', '2026-12-10T21:00:00.000Z'],
]) {
  const input = {
    current,
    policyRegistry: { routes: { [landingRoute]: {
      ...policyRegistry.routes[landingRoute], sitemapLastmod,
    } } },
    manifest: { project: { url: siteUrl }, items: [] },
    productionRecords: [productionRecords[1]],
    siteUrl,
  };
  const result = normalizeSitemap(input);
  assert.deepEqual(result.skipped, []);
  assert.deepEqual(result.missing, [landingRoute]);
  assert.ok(result.xml.includes(`<lastmod>${expected}</lastmod>`));
  const rerun = normalizeSitemap({ ...input, current: result.xml });
  assert.equal(rerun.xml, result.xml);
  assert.deepEqual(rerun.missing, []);
  assert.deepEqual(rerun.stale, []);
  assert.deepEqual(rerun.skipped, []);
}

const missingManifest = normalizeSitemap({
  current,
  policyRegistry: {
    routes: {
      [articleRoute]: policyRegistry.routes[articleRoute],
    },
  },
  manifest: { project: { url: siteUrl }, items: [] },
  productionRecords: [productionRecords[0]],
  siteUrl,
});
assert.equal(missingManifest.skipped[0].reason, 'SEARCH_MANIFEST_ITEM_MISSING');


const seededLanding = seriesPolicySeeds({
  'fixture-sitemap-only': {
    title: 'Fixture sitemap-only series',
    baseUrl: '/fixture-series/',
    parts: [],
    searchPolicy: {
      landingRoute: '/fixture-series/',
      librarySection: 'Research',
      topicCategory: 'Fixture',
      landingModifiedTime: '2026-12-11T00:00:00+03:00',
    },
  },
})[0];
assert.equal(seededLanding.policy.searchManifestPolicy, 'exclude');
assert.equal(seededLanding.policy.sitemapLastmod, '2026-12-11T00:00:00+03:00');

const optedInLanding = seriesPolicySeeds({
  'fixture-manifest-landing': {
    title: 'Fixture manifest landing',
    baseUrl: '/fixture-manifest-series/',
    parts: [],
    searchPolicy: {
      landingRoute: '/fixture-manifest-series/',
      librarySection: 'Research',
      topicCategory: 'Fixture',
      includeLandingInManifest: true,
      landingPublishedTime: '2026-12-10T00:00:00+03:00',
      landingModifiedTime: '2026-12-11T00:00:00+03:00',
    },
  },
})[0];
assert.equal(optedInLanding.policy.searchManifestPolicy, 'exclude');
assert.equal(optedInLanding.policy.sitemapLastmod, undefined, 'manifest-owned landing must not carry a second lastmod source');

console.log('✅ sitemap-only route lastmod contract and idempotence');
