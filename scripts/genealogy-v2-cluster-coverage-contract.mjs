#!/usr/bin/env node
/**
 * Cluster coverage contract (G09 spatial clusters).
 *
 * The phase-1 draft `data/genealogy/v2/groups.json` addresses the FULL v2 corpus
 * (3056 persons), but the atlas runtime only draws the PUBLISHABLE projection
 * (154 persons). Every draft member resolves inside the corpus, yet most of them
 * do not exist in the atlas at render time — so a cluster can look populated in
 * the data file and be empty (or nearly empty) on the canvas.
 *
 * This contract makes that gap explicit and reproducible instead of silent.
 *
 * Modes:
 *   default            -> report coverage, fail only on structural corruption
 *   --require-coverage -> additionally fail when any cluster renders empty
 *                         in the atlas (used once clusters are truly authored
 *                         against the publishable projection)
 *
 * It does NOT assert editorial admission. Membership quality is a human call
 * (see W36); this file only proves whether the numbers on the canvas can add up.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const V2 = path.join(ROOT, 'data', 'genealogy', 'v2');
const GROUPS = path.join(V2, 'groups.json');
const CORPUS = path.join(V2, 'persons.json');
const PUBLISHABLE = path.join(V2, 'publishable', 'persons.json');

const readJson = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const fail = message => { throw new Error(message); };
const assert = (condition, message) => { if (!condition) fail(message); };

const requireCoverage = process.argv.includes('--require-coverage');

const groups = readJson(GROUPS);
const corpusIds = new Set(readJson(CORPUS).map(person => person.id));
const publishableIds = new Set(readJson(PUBLISHABLE).map(person => person.id));

assert(groups && typeof groups === 'object' && !Array.isArray(groups),
  'groups.json must be an object');
assert(Array.isArray(groups.clusters), 'groups.json must carry a clusters array');
assert(groups.clusters.length > 0, 'groups.json must define at least one cluster');

const seenClusterIds = new Set();
const rows = [];
const dangling = [];
const emptyInAtlas = [];

for (const cluster of groups.clusters) {
  assert(typeof cluster.id === 'string' && cluster.id.length > 0,
    'Every cluster must have a non-empty string id');
  assert(!seenClusterIds.has(cluster.id),
    `Duplicate cluster id: ${cluster.id}`);
  seenClusterIds.add(cluster.id);

  assert(typeof cluster.titleRu === 'string' && cluster.titleRu.length > 0,
    `Cluster ${cluster.id} must have a non-empty Russian title`);
  assert(Array.isArray(cluster.members),
    `Cluster ${cluster.id} must carry a members array`);
  assert(Number.isInteger(cluster.count) && cluster.count >= 0,
    `Cluster ${cluster.id} must carry an integer count`);
  assert(cluster.count === cluster.members.length,
    `Cluster ${cluster.id} count (${cluster.count}) disagrees with members length (${cluster.members.length})`);

  assert(new Set(cluster.members).size === cluster.members.length,
    `Cluster ${cluster.id} lists a member more than once`);

  // Hard integrity: every declared member must exist in the authored corpus.
  // A member that exists nowhere is a broken reference, not a coverage gap.
  for (const member of cluster.members) {
    if (!corpusIds.has(member)) dangling.push({ cluster: cluster.id, member });
  }

  const inAtlas = cluster.members.filter(member => publishableIds.has(member));
  if (inAtlas.length === 0 && cluster.members.length > 0) emptyInAtlas.push(cluster.id);

  rows.push({
    id: cluster.id,
    members: cluster.members.length,
    inCorpus: cluster.members.length - dangling.filter(entry => entry.cluster === cluster.id).length,
    inAtlas: inAtlas.length,
  });
}

assert(dangling.length === 0,
  `Cluster members must exist in data/genealogy/v2/persons.json: ${JSON.stringify(dangling.slice(0, 8))}`);

// Coverage accounting over the atlas surface.
const occurrences = new Map();
for (const cluster of groups.clusters) {
  for (const member of cluster.members) {
    if (!publishableIds.has(member)) continue;
    occurrences.set(member, (occurrences.get(member) ?? 0) + 1);
  }
}
const atlasMemberships = [...occurrences.values()].reduce((sum, value) => sum + value, 0);
const coveredPersons = occurrences.size;
const multiClusterPersons = [...occurrences.values()].filter(value => value > 1).length;
const uncoveredPersons = [...publishableIds].filter(id => !occurrences.has(id));

const totalMemberships = groups.clusters.reduce((sum, cluster) => sum + cluster.members.length, 0);
const atlasShare = totalMemberships === 0 ? 0 : atlasMemberships / totalMemberships;

// Report (always, so the gap is visible in CI logs rather than only in a review).
console.log('cluster coverage vs publishable atlas projection:');
for (const row of rows) {
  const flag = row.inAtlas === 0 ? '  <-- renders empty' : '';
  console.log(`  ${row.id.padEnd(26)} members ${String(row.members).padStart(4)}  in-corpus ${String(row.inCorpus).padStart(4)}  in-atlas ${String(row.inAtlas).padStart(4)}${flag}`);
}
console.log('');
console.log(`  total memberships      : ${totalMemberships}`);
console.log(`  reachable in atlas     : ${atlasMemberships} (${(atlasShare * 100).toFixed(1)}%)`);
console.log(`  unique persons in atlas: ${coveredPersons} / ${publishableIds.size}`);
console.log(`  persons in >1 cluster  : ${multiClusterPersons}`);
console.log(`  atlas persons uncovered: ${uncoveredPersons.length}`);
console.log(`  clusters empty in atlas: ${emptyInAtlas.length}${emptyInAtlas.length ? ` -> ${emptyInAtlas.join(', ')}` : ''}`);

if (requireCoverage) {
  assert(emptyInAtlas.length === 0,
    `Clusters must not render empty in the publishable atlas: ${emptyInAtlas.join(', ')}`);
}

process.exit(0);
