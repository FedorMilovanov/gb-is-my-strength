/*
 * map-scientific-variants.js — Level-0 renderability guard for route.scientific_variants (A08 KANON Phase 3).
 *
 * Root cause addressed (KANON-SYS-03): karty/_engine/map-engine.js renderTabContent('sci') reads
 * STRICTLY `variants[place.id]` when a place panel is opened. Any key that is not an existing
 * `places[].id` in the SAME route is 100% unreachable dead content: before Phase 3, 29 keys across
 * 8 unlocked maps were invisible (misspelled ids like `ephesus` vs `ephesus_rev`, `bethzur` vs
 * `beth_zur`, `timnath` vs `timnah`, or off-route cities like `philippi` inside `early-church`).
 * Neither validate-map-routes.js (row shape/status/meta.stats only) nor atlas-inventory.js
 * (empty `if (!placeIds.has(key)) {}` stub) failed on an unlinked key.
 *
 * Contract enforced fail-closed on ALL 11 governed routes (zero legacy budget):
 *   1) every scientific_variants key resolves to a non-ctx/non-region `places[].id` of that route;
 *   2) legacy `route.variants` alias, if present, must not diverge from `route.scientific_variants`;
 *   3) custom Astro adapters (IshodMap.astro `route.scientific_variants.<key> = ...` and
 *      IshodStaticProjection.astro `PLACE_OVERRIDDEN`) may only override keys backed by a real place id;
 *   4) meta.stats.scientific_variants, when declared, equals total rows (not keys).
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { isDeepStrictEqual } = require('node:util');

const ROOT = path.resolve(__dirname, '..', '..');

function routePlaceIds(route) {
  return new Set(
    (route.places || [])
      .filter((p) => p && typeof p.id === 'string' && p.id && p.type !== 'ctx' && p.type !== 'region')
      .map((p) => p.id),
  );
}

function countRows(sv) {
  if (!sv || typeof sv !== 'object' || Array.isArray(sv)) return 0;
  return Object.values(sv).reduce((sum, rows) => sum + (Array.isArray(rows) ? rows.length : 0), 0);
}

function checkRouteScientificVariants(rel, route) {
  const findings = [];
  const placeIds = routePlaceIds(route);
  const sv = route.scientific_variants;
  if (sv !== undefined) {
    if (!sv || typeof sv !== 'object' || Array.isArray(sv)) {
      findings.push({ code: 'sv-not-object', path: 'scientific_variants', message: 'scientific_variants must be an object keyed by place.id' });
    } else {
      for (const [key, rows] of Object.entries(sv)) {
        if (!placeIds.has(key)) {
          findings.push({
            code: 'sv-dead-key',
            path: `scientific_variants.${key}`,
            message: `unreachable key «${key}»: no route place with id «${key}» (map-engine.js renders only variants[place.id]; ${Array.isArray(rows) ? rows.length : 0} row(s) invisible)`,
          });
        } else if (Array.isArray(rows) && rows.length === 0) {
          findings.push({ code: 'sv-empty-group', path: `scientific_variants.${key}`, message: 'empty scientific_variants array' });
        }
      }
    }
  }
  if (route.variants !== undefined && !isDeepStrictEqual(route.variants, sv)) {
    findings.push({ code: 'sv-alias-divergence', path: 'variants', message: 'legacy route.variants alias diverges from route.scientific_variants' });
  }
  const declared = route.meta?.stats?.scientific_variants;
  if (Number.isFinite(declared) && declared !== countRows(sv)) {
    findings.push({
      code: 'sv-meta-row-mismatch',
      path: 'meta.stats.scientific_variants',
      message: `declared ${declared} != actual row count ${countRows(sv)}`,
    });
  }
  return findings;
}

function checkIshodAdapterOverrides(ishodRoute, options = {}) {
  const root = options.root || ROOT;
  const findings = [];
  const placeIds = routePlaceIds(ishodRoute);
  const adapterPath = path.join(root, 'src/components/karty/ishod/IshodMap.astro');
  const staticPath = path.join(root, 'src/components/karty/ishod/IshodStaticProjection.astro');
  if (fs.existsSync(adapterPath)) {
    const src = fs.readFileSync(adapterPath, 'utf8');
    for (const m of src.matchAll(/route\.scientific_variants\.([A-Za-z0-9_]+)\s*=/g)) {
      if (!placeIds.has(m[1])) {
        findings.push({ code: 'sv-adapter-orphan-override', path: 'src/components/karty/ishod/IshodMap.astro', message: `adapter overrides scientific_variants.${m[1]} without a matching route place` });
      }
    }
  }
  if (fs.existsSync(staticPath)) {
    const src = fs.readFileSync(staticPath, 'utf8');
    const m = src.match(/const\s+PLACE_OVERRIDDEN\s*=\s*['"]([^'"]+)['"]/);
    if (m && !placeIds.has(m[1])) {
      findings.push({ code: 'sv-static-orphan-override', path: 'src/components/karty/ishod/IshodStaticProjection.astro', message: `PLACE_OVERRIDDEN «${m[1]}» is not a route place id` });
    }
  }
  return findings;
}

function checkScientificVariantFiles(routeFiles, options = {}) {
  const root = options.root || ROOT;
  const errors = [];
  let totalKeys = 0;
  let linkedKeys = 0;
  let totalRows = 0;
  let adapterChecks = 0;
  for (const file of routeFiles) {
    const abs = path.isAbsolute(file) ? file : path.join(root, file);
    const rel = path.relative(root, abs).replace(/\\/g, '/');
    const route = JSON.parse(fs.readFileSync(abs, 'utf8'));
    const placeIds = routePlaceIds(route);
    const sv = route.scientific_variants && typeof route.scientific_variants === 'object' && !Array.isArray(route.scientific_variants)
      ? route.scientific_variants : {};
    totalKeys += Object.keys(sv).length;
    linkedKeys += Object.keys(sv).filter((k) => placeIds.has(k)).length;
    totalRows += countRows(sv);
    const findings = checkRouteScientificVariants(rel, route);
    if (rel === 'karty/ishod/route.json') {
      adapterChecks++;
      findings.push(...checkIshodAdapterOverrides(route, { root }));
    }
    for (const f of findings) errors.push(`${rel} [${f.code}] ${f.path}: ${f.message}`);
  }
  return { ok: errors.length === 0, files: routeFiles.length, totalKeys, linkedKeys, totalRows, adapterChecks, errors };
}

module.exports = {
  ROOT,
  routePlaceIds,
  countRows,
  checkRouteScientificVariants,
  checkIshodAdapterOverrides,
  checkScientificVariantFiles,
};
