#!/usr/bin/env node
'use strict';

/**
 * Policy-aware visual parity baseline.
 *
 * `legacy-diff` routes compare root legacy HTML with production-like dist.
 * `native-contract` routes have intentionally retired the legacy presentation;
 * their legacy-vs-dist screenshots remain diagnostic, while source/dist audits
 * and the public-surface browser matrix own the blocking verdict.
 */
const fs = require('fs');
const path = require('path');
const { resolveRoutePolicy, validateAuthority } = require('./lib/visual-parity-authority.cjs');

const ROOT = path.resolve(__dirname, '..');
const ROOT_PREFIX = `${ROOT}${path.sep}`;
const ARGS = process.argv.slice(2);
const MODE = ARGS.includes('--update') ? 'update' : 'check';
const STRICT_NEW_ROUTES = ARGS.includes('--strict-new-routes');
const ALLOWED_MODES = new Set(['legacy-diff', 'native-contract']);

function valueArg(name, fallback) {
  const inline = ARGS.find((item) => item.startsWith(`${name}=`));
  if (inline) return inline.slice(name.length + 1);
  const index = ARGS.indexOf(name);
  if (index >= 0 && ARGS[index + 1]) return ARGS[index + 1];
  return fallback;
}

function resolveInput(value) {
  return path.isAbsolute(value) ? value : path.resolve(ROOT, value);
}

const SUMMARY = resolveInput(valueArg('--summary', 'reports/visual-parity/summary.json'));
const BASELINE = resolveInput(valueArg('--baseline', 'data/visual-parity-baseline.json'));
const TOLERANCE_PCT = Number.parseFloat(valueArg('--tolerance', '0.5'));

function loadJson(file, fallback) {
  if (!fs.existsSync(file)) return fallback;
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

// The capture inventory is evidence, not a consequence of successfully measured pairs.
// Historical summaries without a manifest require an explicit --routes argument.
function parseRequestedRoutes(value) {
  return value.split(/[,\s]+/).map(route => route.trim()).filter(Boolean).map(route => {
    if (!route.startsWith('/')) route = '/' + route;
    if (!route.endsWith('/') && !/\.[a-z0-9]+$/i.test(route)) route += '/';
    return route;
  });
}

function routeInventory(routes, label) {
  if (!Array.isArray(routes) || routes.length === 0) throw new Error(label + ': missing route inventory');
  if (routes.some(route => typeof route !== 'string' || !route.startsWith('/') || /[\s?#]/.test(route))) {
    throw new Error(label + ': invalid route');
  }
  if (new Set(routes).size !== routes.length) throw new Error(label + ': duplicate route');
  return new Set(routes);
}

function flatten(summary, requestedRoutes = null) {
  if (!summary || typeof summary !== 'object' || Array.isArray(summary)) throw new Error('invalid screenshot summary');
  if (summary.liveHomeOnly) throw new Error('live Home matrix is not a legacy-vs-dist comparison');
  if (summary.error || (summary.captureFailed !== undefined && summary.captureFailed !== 0)
      || (summary.failed !== undefined && (!Number.isInteger(summary.failed) || summary.failed < 0))) {
    throw new Error('capture reported failure');
  }
  const manifest = summary.requestedRoutes === undefined ? null : routeInventory(summary.requestedRoutes, 'summary requestedRoutes');
  const explicit = requestedRoutes === null ? null : routeInventory(parseRequestedRoutes(requestedRoutes), '--routes');
  if (!manifest && !explicit) throw new Error('missing requestedRoutes; specify --routes for a historical summary');
  if (manifest && explicit && (manifest.size !== explicit.size || [...manifest].some(route => !explicit.has(route)))) {
    throw new Error('summary route manifest disagrees with --routes');
  }
  const expected = explicit || manifest;
  if (!Array.isArray(summary.routes) || summary.routes.length === 0) throw new Error('missing capture results');
  const out = Object.create(null);
  for (const routeResult of summary.routes) {
    if (!routeResult || !expected.has(routeResult.route)) throw new Error('unexpected capture route: ' + routeResult?.route);
    if (Object.hasOwn(out, routeResult.route)) throw new Error('duplicate capture route: ' + routeResult.route);
    const measurements = routeResult.viewports;
    if (!measurements || typeof measurements !== 'object' || Array.isArray(measurements)
        || Object.keys(measurements).sort().join(',') !== 'desktop,mobile') {
      throw new Error(routeResult.route + ': missing or unexpected viewport; desktop and mobile required');
    }
    const viewports = {};
    for (const viewport of ['desktop', 'mobile']) {
      const result = measurements[viewport];
      if (!result || result.error || !Number.isFinite(result.diffPct) || result.diffPct < 0 || result.diffPct > 100) {
        throw new Error(routeResult.route + ' ' + viewport + ': missing or invalid diffPct / capture error');
      }
      viewports[viewport] = +result.diffPct.toFixed(4);
    }
    out[routeResult.route] = viewports;
  }
  for (const route of expected) {
    if (!Object.hasOwn(out, route)) throw new Error('missing capture route: ' + route);
  }
  return out;
}

function validateGuardPath(route, guard) {
  if (typeof guard !== 'string' || !guard.trim()) return `${route}: native-contract guard must be a non-empty repository path`;
  if (path.isAbsolute(guard)) return `${route}: native-contract guard must be repository-relative: ${guard}`;
  const resolved = path.resolve(ROOT, guard);
  if (!resolved.startsWith(ROOT_PREFIX)) return `${route}: native-contract guard escapes repository root: ${guard}`;
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) return `${route}: native-contract guard file does not exist: ${guard}`;
  return null;
}

function validateRouteModes(baseline) {
  const problems = [];
  for (const [route, policy] of Object.entries(baseline.routeModes || {})) {
    const mode = policy?.mode;
    if (!ALLOWED_MODES.has(mode)) {
      problems.push(`${route}: unknown visual comparison mode ${JSON.stringify(mode)}`);
      continue;
    }
    if (mode === 'native-contract') {
      if (typeof policy.reason !== 'string' || policy.reason.trim().length < 12) {
        problems.push(`${route}: native-contract requires a concrete reason`);
      }
      if (!Array.isArray(policy.requiredGuards) || policy.requiredGuards.length < 2) {
        problems.push(`${route}: native-contract requires at least two named blocking guards`);
      } else {
        if (new Set(policy.requiredGuards).size !== policy.requiredGuards.length) {
          problems.push(`${route}: native-contract requiredGuards must be unique`);
        }
        for (const guard of policy.requiredGuards) {
          const guardProblem = validateGuardPath(route, guard);
          if (guardProblem) problems.push(guardProblem);
        }
      }
    }
  }
  return problems;
}

if (!Number.isFinite(TOLERANCE_PCT) || TOLERANCE_PCT < 0) {
  console.error(`❌ invalid tolerance: ${TOLERANCE_PCT}`);
  process.exit(2);
}
if (!fs.existsSync(SUMMARY)) {
  console.error(`❌ screenshot summary missing: ${path.relative(ROOT, SUMMARY)}`);
  process.exit(2);
}

let current, existing;
try {
  current = flatten(loadJson(SUMMARY, null), valueArg('--routes', null));
  existing = loadJson(BASELINE, null);
} catch (error) {
  console.error('❌ invalid visual evidence: ' + error.message);
  process.exit(2);
}

if (MODE === 'update') {
  if (process.env.OWNER_APPROVED !== 'true') {
    console.error('❌ baseline update requires OWNER_APPROVED=true');
    process.exit(2);
  }
  const baseline = {
    ...(existing || {}),
    note: existing?.note || 'Owner-approved pixel-diff baseline per route. Higher legacy-diff than baseline+tolerance fails CI.',
    tolerancePct: Number.isFinite(existing?.tolerancePct) ? existing.tolerancePct : TOLERANCE_PCT,
    updatedAt: new Date().toISOString().slice(0, 10),
    routes: current,
  };
  const policyProblems = validateRouteModes(baseline);
  if (policyProblems.length) {
    policyProblems.forEach((problem) => console.error(`❌ ${problem}`));
    process.exit(2);
  }
  fs.mkdirSync(path.dirname(BASELINE), { recursive: true });
  fs.writeFileSync(BASELINE, `${JSON.stringify(baseline, null, 2)}\n`);
  console.log(`✅ baseline measurements updated: ${path.relative(ROOT, BASELINE)} (${Object.keys(current).length} route(s))`);
  process.exit(0);
}

if (!existing) {
  console.error(`❌ baseline missing: ${path.relative(ROOT, BASELINE)}`);
  process.exit(2);
}

// Share the production authority resolver, including its guard validation.
// A historical pixel entry alone must never reassign ownership to legacy HTML.
const policyInput = {
  root: ROOT,
  ownership: loadJson(path.join(ROOT, 'migration/page-ownership.json'), null),
  authority: loadJson(path.join(ROOT, 'data/visual-parity-authority.json'), null),
  baseline: existing,
};
if (!Object.keys(policyInput.ownership?.routes || {}).length || !policyInput.authority) {
  console.error('❌ missing visual parity authority or route inventory');
  process.exit(2);
}
const problems = [...validateRouteModes(existing), ...validateAuthority(policyInput).problems];
if (problems.length) {
  problems.forEach(problem => console.error(`❌ ${problem}`));
  process.exit(1);
}
const tol = Number.isFinite(existing.tolerancePct) ? existing.tolerancePct : TOLERANCE_PCT;

for (const [route, viewports] of Object.entries(current)) {
  const { mode, requiredGuards } = resolveRoutePolicy({ ...policyInput, route });
  if (mode === 'native-contract' || mode === 'built-app-contract') {
    console.log(`ℹ️ ${route}: ${mode}; legacy diff is diagnostic only (${requiredGuards.join(', ')})`);
    continue;
  }

  const baselineViewports = existing.routes?.[route];
  if (!baselineViewports) {
    const detail = `${route}: no legacy-diff baseline entry (current ${JSON.stringify(viewports)})`;
    if (STRICT_NEW_ROUTES) problems.push(detail);
    else console.log(`ℹ️ ${detail}; advisory until explicit owner review`);
    continue;
  }

  for (const [viewport, pct] of Object.entries(viewports)) {
    const baselinePct = baselineViewports[viewport];
    if (typeof baselinePct !== 'number') {
      const detail = `${route} ${viewport}: no baseline value (current ${pct}%)`;
      if (STRICT_NEW_ROUTES) problems.push(detail);
      else console.log(`ℹ️ ${detail}`);
      continue;
    }
    const allowed = baselinePct + tol;
    if (pct > allowed) {
      problems.push(`${route} ${viewport}: ${pct.toFixed(3)}% > baseline ${baselinePct.toFixed(3)}% + tolerance ${tol}% (allowed ≤ ${allowed.toFixed(3)}%)`);
      console.log(`❌ ${route} ${viewport}: ${pct.toFixed(3)}% > allowed ${allowed.toFixed(3)}%`);
    } else {
      console.log(`✅ ${route} ${viewport}: ${pct.toFixed(3)}% ≤ allowed ${allowed.toFixed(3)}%`);
    }
  }
}

if (problems.length) {
  for (const problem of problems) console.error(`  ❌ ${problem}`);
  console.error(`\n❌ visual parity policy failed: ${problems.length} problem(s)`);
  process.exit(1);
}
console.log(`\n✅ visual parity policy passed (legacy tolerance +${tol}%; native-contract routes delegated to existing named guards)`);
