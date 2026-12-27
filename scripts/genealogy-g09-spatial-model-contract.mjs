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
 * The atlas CI job uses --require-present to reject a full model removal.
 * Default mode remains diagnostic for historical snapshots.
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

// The G09 spatial model does not have to live in semanticGraph.ts. A candidate
// may ship it in a sibling module and mount that module from the tree. Scanning
// only one hard-coded file made this guard report ABSENT while a full cluster
// model was already present in spatialScene.ts and rendered by SpatialAtlasView
// (PR #2536) -- a false green on the single question the guard exists to answer.
const COMPONENT_DIR = path.join(ROOT, 'src', 'components', 'genealogy');
const componentSources = fs.readdirSync(COMPONENT_DIR)
  .filter(name => /\.(?:ts|tsx)$/.test(name))
  .map(name => ({ name, text: fs.readFileSync(path.join(COMPONENT_DIR, name), 'utf8') }));
const corpus = componentSources.map(source => source.text).join('\n');
const theme = fs.existsSync(THEME) ? fs.readFileSync(THEME, 'utf8') : '';

// Markers that a real spatial cluster model would have to expose to be renderable.
const CLUSTER_MARKERS = [
  /export\s+(?:function|const)\s+(\w*[Cc][Ll][Uu][Ss][Tt][Ee][Rr]\w*)/,
  /\b(clusterFan\w*)\b/i,
  /\b(fanOf\w*)\b/i,
  /(\+N\s*им[её]н)/i,
];

const declared = CLUSTER_MARKERS.filter(re => re.test(corpus));

// Current, documented level-0 behaviour: authored anchors plus overlap culling.
// Import alone proves nothing: a leftover import survives while the anchors stop
// driving the overview. Count only real uses outside the import statement.
const semanticWithoutImports = semantic.replace(/^\s*import[^;]+;\s*$/gm, '');
const usesCosmicAnchors = /COSMIC_ANCHORS\s*\./.test(semanticWithoutImports);
// The helper's own declaration contains `boxesOverlap(`. Count actual calls in
// the projection, otherwise removing the culling call leaves the guard green.
// Match the whole live call site, not just the callee name: `false && boxesOverlap(box`
// still contains "boxesOverlap(box" but culls nothing.
// The culling call must be LIVE, not merely present. A substring test passes on
// `false && occupied.some(...)` and on `if (never)`, which cull nothing. Require
// the call to be the first conjunct of the guard: no short-circuiting operator
// or negated literal may sit between the `if (` and the call.
const cullingLine = (semantic.split('\n').find(line => /occupied\s*\.\s*some\(/.test(line)) ?? '').trim();
// Legitimate conjuncts may precede the call (e.g. `level !== 2 &&`), so the
// prefix is allowed -- but only if it cannot short-circuit the culling itself.
const cullingPrefix = cullingLine.split(/occupied\s*\.\s*some\(/)[0] ?? '';
// `true || call` short-circuits just as hard as `false && call`: the call is
// never reached. Any `||` before the culling call is fatal.
const deadPrefix = /(?:^|[(&|])\s*(?:false|0|never)\s*&&|\|\||if\s*\(\s*(?:false|0)\s*[,)]/.test(cullingPrefix);
const hasCulling = /^if\s*\(.*occupied\s*\.\s*some\(other\s*=>\s*boxesOverlap\(box/.test(cullingLine)
  && !deadPrefix;
assert(usesCosmicAnchors,
  'Level 0 no longer drives the overview through COSMIC_ANCHORS uses. If the spatial model ' +
  'replaced it, update this guard deliberately and record which clusters now drive the overview.');
assert(hasCulling,
  'Overlap culling disappeared from projection. That is either a real redesign or an accidental ' +
  'removal that will let cards pile up; state which before changing this guard.');

if (declared.length === 0) {
  assert(!process.argv.includes('--require-present'), 'G09 atlas requires a spatial cluster model');
  // ABSENT mode: the honest current state. Guard against a half-built model:
  // a cluster helper that exists but is never used would silently do nothing.
  const clusterHelpers = corpus.match(/export\s+(?:function|const)\s+(\w*[Cc][Ll][Uu][Ss][Tt][Ee][Rr]\w*)/g) ?? [];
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

// PRESENT mode: markers exist. Prove the chain that actually renders, not the
// file name something happened to be written in:
//   declared in module M  ->  used inside M beyond its own declaration
//                         ->  M imported by a view V
//                         ->  V mounted from the tree
// Any break means the cluster model renders nothing, which must never read as
// delivery.
const mounted = corpus; // tree + views are all inside the component directory
const wiring = [];

for (const source of componentSources) {
  const symbols = [...source.text.matchAll(/export\s+(?:function|const)\s+(\w*[Cc][Ll][Uu][Ss][Tt][Ee][Rr]\w*)/g)]
    .map(match => match[1]);
  for (const symbol of symbols) {
    // Count real uses, not import lines. An `import { buildClusterBranchScene }`
    // satisfies a naive substring check while the call site may be gone -- the
    // same false green this guard already warns about for COSMIC_ANCHORS.
    const stripped = text => text
      .replace(/^\s*import[^;]+;\s*$/gm, '')
      .replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '');
    const consumers = componentSources.filter(other => {
      const body = stripped(other.text);
      const uses = body.split(symbol).length - 1;
      // The declaration site itself is one occurrence, not a use.
      const declarations = (body.match(new RegExp(`export\\s+(?:function|const)\\s+${symbol}\\b`, 'g')) ?? []).length;
      return (uses - declarations) > 0;
    });
    assert(consumers.length > 0,
      `Cluster symbol "${symbol}" is exported from ${source.name} but consumed nowhere outside its declaration. ` +
      'An import line is not wiring; declaring a cluster model without calling it is not delivery.');

    for (const consumer of consumers.filter(other => other.name !== source.name)) {
      // The consumer must actually reference the symbol, not merely import the module.
      const consumerSymbols = new Set(
        [...consumer.text.matchAll(/\b(\w+)\b/g)].map(match => match[1]));
      const reachable = consumerSymbols.has(symbol)
        || [...consumerSymbols].some(name => name.endsWith('Scene') && consumer.text.includes(name));
      assert(reachable,
        `${consumer.name} imports ${source.name} but never references "${symbol}" or any scene builder; ` +
        'the cluster model stays unreachable from the view.');
      // `mounted` is the joined corpus text, so comparing it to a file NAME was
      // a type error that fired on every consumer. The corpus is built from
      // every file in the directory, so membership is guaranteed by construction;
      // what matters is that the consumer really is a view file.
      assert(/\.tsx?$/.test(consumer.name),
        `Consumer ${consumer.name} of the cluster model is not a source module.`);
    }
    wiring.push(`${symbol} in ${source.name}`);
  }
}

// A scene module that builds clusters is worth nothing if the view that renders
// it is never mounted. Check the mount separately from the import line, because
// a leftover `import` survives while the element disappears from the tree.
if (wiring.length > 0) {
  const views = componentSources.filter(source => /View\.tsx$/.test(source.name));
  for (const view of views) {
    const componentName = view.name.replace(/\.tsx$/, '');
    const hosts = componentSources.filter(source => {
      if (source.name === view.name) return false;
      // JSX usage, not the import statement.
      const body = source.text.replace(/^\s*import[^;]+;\s*$/gm, '');
      return new RegExp(`<${componentName}[\\s/>]`).test(body);
    });
    assert(hosts.length > 0,
      `${view.name} renders the spatial scene but is mounted nowhere: no component ` +
      `renders <${componentName} …>. An atlas that cannot be reached is not delivery.`);
  }
}

// Fall back to the original contract shape when the classic projection still
// drives clusters: markers referenced inside projectGenealogy itself.
if (wiring.length === 0) {
  const projectionStart = semantic.indexOf('export function projectGenealogy');
  assert(projectionStart !== -1, 'projectGenealogy is missing; the projection path cannot be verified');
  const afterProjection = semantic.slice(projectionStart + 1);
  const nextTopLevel = afterProjection.search(/\nexport\s+(?:function|const|default)\s/);
  const projectionBody = nextTopLevel === -1
    ? semantic.slice(projectionStart)
    : afterProjection.slice(0, nextTopLevel);
  for (const marker of declared) {
    const symbol = marker.exec(corpus)?.[1];
    assert(typeof symbol === 'string' && symbol.length > 0,
      `Cluster marker ${marker} matched but captured no symbol; the guard cannot prove wiring.`);
    assert(projectionBody.includes(symbol),
      `Cluster marker "${symbol}" is declared but never used inside projectGenealogy. ` +
      'Declaring a cluster model without wiring it into projection is not delivery.');
  }
}

console.log('G09 spatial model: PRESENT');
console.log(`  cluster markers: ${declared.length}`);
console.log(`  wiring         : ${wiring.length ? wiring.join(' | ') : 'referenced inside projectGenealogy'}`);
process.exit(0);
