'use strict';

const fs = require('fs');
const path = require('path');
const { loadRouteRecords } = require('./effective-route-registry');

const SURFACES = new Set(['series', 'article', 'page', 'special']);
const SERIES_SHAPES = new Set(['flat', 'book']);
const SERIES_ROUTE_TYPES = new Set(['series-article', 'series-chapter', 'series-landing', 'series-reference']);
const PAGE_ROUTE_TYPES = new Set([
  'home',
  'articles-index',
  'biographies-index',
  'hard-texts-index',
  'pastor-index',
  'maps-index',
  'confessions-index',
]);
const SPECIAL_ROUTE_TYPES = new Set(['map', 'map-landing', 'confession', 'genealogy']);
const READING_ROUTE_TYPES = new Set(['article', 'series-article', 'series-chapter']);
const LANDING_ROUTE_TYPES = new Set([
  'home',
  'articles-index',
  'biographies-index',
  'hard-texts-index',
  'pastor-index',
  'maps-index',
  'confessions-index',
  'series-landing',
]);
const REFERENCE_ROUTE_TYPES = new Set(['series-reference']);
const SERIES_FACADE = 'src/components/article-pilots/_shared/series/SeriesReaderChrome.astro';
const HISTORICAL_SERIES_IMPL = 'src/components/article-pilots/gill-series/GillSeriesChrome.astro';
const BOOK_CONFIG = 'src/components/article-pilots/_shared/series/hardTextsSeriesConfig.ts';
const MOBILE_REGISTRY_FILE = path.join(
  process.cwd(),
  'src/components/article-pilots/_shared/mobileChromeRegistry.ts'
);

function parseMobileChromeRegistry(source = fs.readFileSync(MOBILE_REGISTRY_FILE, 'utf8')) {
  const entries = new Map();
  const routeRe = /['"](\/[^'"]+\/)['"]\s*:\s*\{([^}]+)\}/g;
  let match;
  while ((match = routeRe.exec(source))) {
    const route = match[1];
    const body = match[2];
    const value = (name) => {
      const field = body.match(new RegExp(name + "\\s*:\\s*['\"]([^'\"]+)['\"]"));
      return field ? field[1] : null;
    };
    entries.set(route, {
      engine: value('engine'),
      adapter: value('adapter'),
      mount: value('mount'),
    });
  }
  return entries;
}

function resolvedImports(record) {
  return (record.inspection?.imports || []).filter((item) => item.resolved);
}

function hasResolvedImport(record, target) {
  return resolvedImports(record).some((item) => item.resolved === target);
}

function historicalImplementationLeaks(record) {
  return resolvedImports(record).filter(
    (item) => item.resolved === HISTORICAL_SERIES_IMPL
  );
}

function seriesConfigSources(record) {
  const sources = [...new Set(resolvedImports(record)
    .filter((item) => item.importer !== SERIES_FACADE)
    .map((item) => item.resolved)
    .filter((resolved) => /\/series\/[^/]*(?:SeriesConfig|seriesConfig)\.(?:ts|js)$/.test(resolved || ''))
  )].sort();
  return sources;
}

function deriveRouteRole(profile = {}) {
  if (profile.surface === 'special') return 'application';
  const routeType = profile.routeType || null;
  if (READING_ROUTE_TYPES.has(routeType)) return 'reading';
  if (LANDING_ROUTE_TYPES.has(routeType)) return 'landing';
  if (REFERENCE_ROUTE_TYPES.has(routeType)) return 'reference';
  return 'page';
}

function deriveChrome(record, mobileEntries, routeRole = deriveRouteRole(record.profile || {})) {
  const profile = record.profile || {};
  const surface = profile.surface;
  const mobile = profile.mobileChrome || mobileEntries.get(record.route) || null;
  if (mobile) return { ...mobile, owner: 'mobile-registry' };
  if (surface === 'series' && hasResolvedImport(record, SERIES_FACADE)) {
    return { engine: 'series', adapter: 'series-reader', mount: 'static', owner: 'SeriesReaderChrome' };
  }
  if (surface === 'series') {
    const adapter = routeRole === 'landing'
      ? 'series-landing'
      : routeRole === 'reference'
        ? 'series-reference'
        : 'route-native';
    return { engine: 'series', adapter, mount: 'static', owner: 'route-profile' };
  }
  if (surface === 'article') {
    return { engine: 'article', adapter: 'route-native', mount: 'static', owner: 'route-profile' };
  }
  if (surface === 'page') {
    return { engine: 'page', adapter: routeRole === 'landing' ? 'page-landing' : 'route-native', mount: 'static', owner: 'route-profile' };
  }
  return {
    engine: 'special',
    adapter: record.owner?.owner === 'built-app' ? 'built-app' : (profile.routeType || 'route-native-app'),
    mount: record.owner?.owner === 'built-app' ? 'built-app' : 'static',
    owner: record.owner?.owner === 'built-app' ? 'built-app' : 'route-profile',
  };
}

function settingsCapability(record, chrome, routeRole) {
  const surface = record.profile?.surface;
  if (surface === 'special') return 'global-preferences+special-bridge';
  if (routeRole === 'reading' && (hasResolvedImport(record, SERIES_FACADE) || chrome.engine === 'series' || chrome.engine === 'article')) {
    return 'reader-ui';
  }
  return 'global-preferences';
}

function derivePublicSurfaceEntry(record, mobileEntries = parseMobileChromeRegistry()) {
  const profile = record.profile || {};
  const routeRole = deriveRouteRole(profile);
  const chrome = deriveChrome(record, mobileEntries, routeRole);
  const configSources = profile.surface === 'series' ? seriesConfigSources(record) : [];
  return {
    route: record.route,
    surface: profile.surface || null,
    seriesShape: profile.seriesShape || null,
    routeType: profile.routeType || null,
    routeRole,
    migrationLane: profile.migrationLane || null,
    section: profile.section || null,
    legacyStatus: profile.legacyStatus || null,
    owner: record.owner?.owner || null,
    status: record.owner?.status || null,
    source: record.sourceRel || record.owner?.source || null,
    profileFile: record.profileFile || null,
    chrome,
    settingsCapability: settingsCapability(record, chrome, routeRole),
    configSources,
    facts: {
      importsSeriesFacade: hasResolvedImport(record, SERIES_FACADE),
      importsBookConfig: hasResolvedImport(record, BOOK_CONFIG),
      hasExplicitSeriesConfig: configSources.some((source) => !source.endsWith('/seriesConfig.ts')),
      historicalImplementationLeaks: historicalImplementationLeaks(record).map(
        (item) => `${item.importer} -> ${item.resolved}`
      ),
    },
  };
}

function validatePublicSurfaceRecord(record, entry, mobileEntries) {
  const errors = [];
  const profile = record.profile || {};
  const surface = profile.surface;
  const shape = profile.seriesShape;
  const routeType = profile.routeType || null;
  const routeRole = entry.routeRole;
  const isProduction = record.owner?.status === 'production-dist' || profile.currentStatus === 'production-dist';
  const issue = (message) => errors.push(`${record.route}: ${message}`);

  if (profile.surfaceContractVersion !== 1) issue('surfaceContractVersion must be 1');
  if (!SURFACES.has(surface)) issue(`invalid or missing surface: ${surface || '<missing>'}`);
  if (surface === 'series') {
    if (!SERIES_SHAPES.has(shape)) issue(`series requires seriesShape flat|book, got ${shape || '<missing>'}`);
  } else if (shape != null) {
    issue(`non-series surface must not declare seriesShape (${shape})`);
  }

  if (isProduction) {
    for (const field of ['routeType', 'migrationLane', 'section']) {
      if (profile[field] === 'unknown') issue(`production profile must not declare ${field}=unknown`);
    }
  }

  if (isProduction && surface === 'series' && routeRole === 'reading') {
    if (!entry.facts.importsSeriesFacade) issue('Series chapter requires the common SeriesReaderChrome');
    if (!entry.facts.hasExplicitSeriesConfig) issue('Series chapter requires its own explicit SeriesConfig');
  }
  if (entry.facts.importsSeriesFacade && surface !== 'series') {
    issue('SeriesReaderChrome import requires surface=series');
  }
  if (entry.facts.importsBookConfig && !(surface === 'series' && shape === 'book')) {
    issue('hardTextsSeriesConfig import requires surface=series and seriesShape=book');
  }
  if (surface === 'series' && shape === 'book' && !entry.facts.hasExplicitSeriesConfig) {
    issue('seriesShape=book requires a resolved explicit series config import');
  }
  if (entry.facts.historicalImplementationLeaks.length) {
    issue(`retired GillSeriesChrome import forbidden: ${entry.facts.historicalImplementationLeaks.join(', ')}`);
  }

  if (SERIES_ROUTE_TYPES.has(routeType) && surface !== 'series') {
    issue(`routeType=${routeType} requires surface=series`);
  }
  if (PAGE_ROUTE_TYPES.has(routeType) && surface !== 'page') {
    issue(`routeType=${routeType} requires surface=page`);
  }
  if (SPECIAL_ROUTE_TYPES.has(routeType) && surface !== 'special') {
    issue(`routeType=${routeType} requires surface=special`);
  }
  if (routeType === 'series-landing' && profile.migrationLane !== 'landing') {
    issue('routeType=series-landing requires migrationLane=landing');
  }
  if (routeType === 'series-reference' && profile.migrationLane !== 'reference') {
    issue('routeType=series-reference requires migrationLane=reference');
  }
  if (routeRole === 'landing') {
    const allowedLandingAdapters = surface === 'series'
      ? new Set(['series-landing'])
      : new Set(['page-landing', 'default-page']);
    if (!allowedLandingAdapters.has(entry.chrome.adapter)) {
      issue(`landing route requires landing adapter, got ${entry.chrome.adapter}`);
    }
  }
  if (routeRole === 'reference' && entry.chrome.adapter !== 'series-reference') {
    issue(`reference route requires series-reference adapter, got ${entry.chrome.adapter}`);
  }
  if (record.owner?.owner === 'built-app' && surface !== 'special') {
    issue('built-app owner requires surface=special');
  }
  if (surface === 'article' && routeType !== 'article') {
    issue(`surface=article requires routeType=article, got ${routeType || '<missing>'}`);
  }
  if ((surface === 'page' || surface === 'special') && entry.facts.importsSeriesFacade) {
    issue(`${surface} surface must not import SeriesReaderChrome`);
  }

  const mobile = profile.mobileChrome || mobileEntries.get(record.route) || null;
  if (mobile?.engine === 'series' && surface !== 'series') issue('mobile engine=series requires surface=series');
  if (mobile?.engine === 'article' && surface !== 'article') issue('mobile engine=article requires surface=article');
  if (mobile?.engine === 'page' && !['page', 'special'].includes(surface)) {
    issue(`mobile engine=page is incompatible with surface=${surface}`);
  }

  if (profile.route && profile.route !== record.route) issue(`profile.route drift: ${profile.route}`);
  if (profile.source && record.owner?.source && profile.source !== record.owner.source) {
    issue(`profile.source drift: ${profile.source} != ${record.owner.source}`);
  }
  return errors;
}

function buildPublicSurfaceRegistry(options = {}) {
  const loaded = options.loaded || loadRouteRecords();
  const records = options.records || loaded.records;
  const mobileEntries = options.mobileEntries || parseMobileChromeRegistry();
  const expectedRoutes = options.expectedRoutes || Object.keys(loaded.ownership?.routes || {});
  const entries = records.map((record) => derivePublicSurfaceEntry(record, mobileEntries));
  const errors = [];
  const routeSet = new Set(entries.map((entry) => entry.route));

  for (let index = 0; index < records.length; index += 1) {
    errors.push(...validatePublicSurfaceRecord(records[index], entries[index], mobileEntries));
  }
  for (const route of expectedRoutes) {
    if (!routeSet.has(route)) errors.push(`${route}: missing from public surface registry`);
  }
  for (const route of routeSet) {
    if (!expectedRoutes.includes(route)) errors.push(`${route}: registry route absent from page ownership`);
  }
  for (const route of mobileEntries.keys()) {
    if (!routeSet.has(route)) errors.push(`${route}: mobile registry route absent from public surface registry`);
  }

  const counts = entries.reduce((acc, entry) => {
    acc[entry.surface || '<missing>'] = (acc[entry.surface || '<missing>'] || 0) + 1;
    return acc;
  }, {});
  const shapeCounts = entries
    .filter((entry) => entry.surface === 'series')
    .reduce((acc, entry) => {
      acc[entry.seriesShape || '<missing>'] = (acc[entry.seriesShape || '<missing>'] || 0) + 1;
      return acc;
    }, {});
  const roleCounts = entries.reduce((acc, entry) => {
    acc[entry.routeRole || '<missing>'] = (acc[entry.routeRole || '<missing>'] || 0) + 1;
    return acc;
  }, {});

  return { entries, errors, counts, shapeCounts, roleCounts, mobileEntries };
}

module.exports = {
  SURFACES,
  SERIES_SHAPES,
  SERIES_ROUTE_TYPES,
  PAGE_ROUTE_TYPES,
  SPECIAL_ROUTE_TYPES,
  READING_ROUTE_TYPES,
  LANDING_ROUTE_TYPES,
  REFERENCE_ROUTE_TYPES,
  SERIES_FACADE,
  HISTORICAL_SERIES_IMPL,
  BOOK_CONFIG,
  parseMobileChromeRegistry,
  deriveRouteRole,
  derivePublicSurfaceEntry,
  validatePublicSurfaceRecord,
  buildPublicSurfaceRegistry,
};