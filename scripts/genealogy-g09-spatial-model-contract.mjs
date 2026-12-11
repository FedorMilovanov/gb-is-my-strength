#!/usr/bin/env node
/**
 * G09 spatial-model presence contract (honesty gate).
 *
 * The owner's G09 spec asks for a dedicated full-window atlas workspace with
 * *meaningful spatial clusters* and a semantic zoom that collapses a group into
 * a fan of dots and expands it into real names. As of main 43fc2d9af none of
 * that exists: level 0 still ships `COSMIC_ANCHORS` plus greedy overlap
 * suppression, and there is no cluster model at all.
 *
 * That absence is currently unrecorded. Which means "G09 is delivered" can be
 * claimed by a green CI run that never touched the graph model — and a future
 * transplant can quietly drop the first honest increment without tripping a
 * guard. This contract makes the state explicit in both directions:
 *
 *   - while the spatial model is ABSENT, it passes only if the absence is
 *     complete and self-consistent (no half-introduced cluster machinery that
 *     nothing renders);
 *   - once a cluster model IS introduced, it must declare itself by exporting
 *     the markers below, and this guard flips to requiring them to be wired
 *     into projection rather than merely declared.
 *
 * It asserts no editorial content and takes no position on which clusters
 * should exist -- that is the product owner's call, and W36/#2513 already show
 * the draft taxonomy does not map onto the 154-person publishable projection.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SEMANTIC = path.join(ROOT, 'src', 'components', 'genealogy', 'semanticGraph.ts');
const THEME = path.join(ROOT, 'src', 'components', 'genealogy', 'theme.ts');

const read = file => {
  if (!fs.existsSync(file)) throw new Error(`Missing required source: ${path.relative(ROOT, file)}`);
  return fs.readFileSync(file, 'utf8');
};
const assert = (condition, message) => { if (!condition) throw new Error(message); };

const semantic = read(SEMANTIC);
const theme = fs.existsSync(THEME) ? fs.readFileSync(THEME, 'utf8') : '';

// Markers that a real spatial cluster model would have to expose to be renderable.
const CLUSTER_MARKERS = [
  /export\s+(?:function|const)\s+(\w*[Cc]luster\w*)/,
  /\b(clusterFan\w*)\b/i,
  /\b(fanOf\w*)\b/i,
  /(\+N\s*им[её]н)/i,
];

const declared = CLUSTER_MARKERS.filter(re => re.test(semantic));

// Current, documented level-0 behaviour: authored anchors plus overlap culling.
// Import alone proves nothing: a leftover import survives while the anchors stop
// driving the overview. Count only real uses outside the import statement.
const semanticWithoutImports = semantic.replace(/^\s*import[^;]+;\s*$/gm, '');
const usesCosmicAnchors = /COSMIC_ANCHORS\s*\./.test(semanticWithoutImports);
// The helper's own declaration contains `boxesOverlap(`. Count actual calls in
// the projection, otherwise removing the culling call leaves the guard green.
// Match the whole live call site, not just the callee name: `false && boxesOverlap(box`
// still contains "boxesOverlap(box" but culls nothing.
const hasCulling = /occupied\.some\(other\s*=>\s*boxesOverlap\(box/.test(semantic);
assert(usesCosmicAnchors,
  'Level 0 no longer drives the overview through COSMIC_ANCHORS uses. If the spatial model ' +
  'replaced it, update this guard deliberately and record which clusters now drive the overview.');
assert(hasCulling,
  'Overlap culling disappeared from projection. That is either a real redesign or an accidental ' +
  'removal that will let cards pile up; state which before changing this guard.');

if (declared.length === 0) {
  // ABSENT mode: the honest current state. Guard against a half-built model:
  // a cluster helper that exists but is never used would silently do nothing.
  const clusterHelpers = semantic.match(/export\s+(?:function|const)\s+(\w*[Cc]luster\w*)/g) ?? [];
  assert(clusterHelpers.length === 0,
    `Cluster helpers are declared but the guard does not yet see them wired into projection: ${clusterHelpers.join(', ')}. ` +
    'A declared-but-unused cluster model renders nothing and must not be counted as delivery.');
  console.log('G09 spatial model: ABSENT (documented state)');
  console.log('  level-0 driver : COSMIC_ANCHORS + greedy overlap culling');
  console.log('  cluster markers: none');
  console.log('  meaning        : the atlas overview is an anchor list, not a clustered spatial map');
  console.log('  guard          : if a cluster model is introduced, it must be exported AND wired');
  process.exit(0);
}

// PRESENT mode: markers exist. Require them to actually be referenced by the
// projection path, so a stray export cannot pass as an implementation.
const projectionStart = semantic.indexOf('export function projectGenealogy');
assert(projectionStart !== -1, 'projectGenealogy is missing; the projection path cannot be verified');
// The body must stop at the next top-level declaration. Slicing to EOF would
// swallow every later helper and let an unused export look "wired".
const afterProjection = semantic.slice(projectionStart + 1);
const nextTopLevel = afterProjection.search(/\nexport\s+(?:function|const|default)\s/);
const projectionBody = nextTopLevel === -1
  ? semantic.slice(projectionStart)
  : afterProjection.slice(0, nextTopLevel);

for (const marker of declared) {
  const symbol = marker.exec(semantic)?.[1];
  assert(typeof symbol === 'string' && symbol.length > 0,
    `Cluster marker ${marker} matched but captured no symbol; the guard cannot prove wiring.`);
  // A marker is only meaningful if projectGenealogy actually references it.
  assert(projectionBody.includes(symbol),
    `Cluster marker "${symbol}" is declared but never used inside projectGenealogy. ` +
    'Declaring a cluster model without wiring it into projection is not delivery.');
}

console.log('G09 spatial model: PRESENT');
console.log(`  cluster markers: ${declared.length}`);
console.log('  wiring         : referenced inside projectGenealogy');
process.exit(0);
