#!/usr/bin/env node
/**
 * A03 RISMER — L0/L1 acceptance measurement.
 *
 * Reproduces the geometry criteria G1..G5, G7..G11 from
 *   audit/arena-cohort/2026-12-10/A03-L0-ACCEPTANCE-CRITERIA.md
 * against repository data. Pure measurement: no rendering, no DOM, no deps.
 *
 * Usage:
 *   node audit/arena-cohort/2026-12-10/a03-l0-geometry-measure.mjs [--json]
 *
 * Exit code 0 when every measured criterion passes, 1 when any fails.
 * Evidence, not admission: a PASS here never authorizes a merge or a
 * visual acceptance claim.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');
const read = (p) => JSON.parse(readFileSync(resolve(root, p), 'utf8'));

const l0 = read('data/genealogy/v2/build/layout-l0.json');
const l1 = read('data/genealogy/v2/build/layout-l1-tribes-12.json');
const persons = read('data/genealogy/v2/publishable/persons.json');
const groups = read('data/genealogy/v2/groups.json');

const canonical = new Set(persons.map((p) => p.id));
const v1 = persons.map((p) => p.v1Id);

const overlapArea = (a, b) =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

const gapBetween = (a, b) => {
  const dx = Math.max(0, Math.max(a.x, b.x) - Math.min(a.x + a.w, b.x + b.w));
  const dy = Math.max(0, Math.max(a.y, b.y) - Math.min(a.y + a.h, b.y + b.h));
  return Math.hypot(dx, dy);
};

const rectStats = (nodes) => {
  let overlaps = 0;
  let minGap = Infinity;
  for (let i = 0; i < nodes.length; i += 1) {
    for (let j = i + 1; j < nodes.length; j += 1) {
      if (overlapArea(nodes[i], nodes[j]) > 0) overlaps += 1;
      const g = gapBetween(nodes[i], nodes[j]);
      if (g < minGap) minGap = g;
    }
  }
  return { overlaps, minGap: Number.isFinite(minGap) ? Number(minGap.toFixed(2)) : null };
};

const contentBbox = (nodes) => {
  const x0 = Math.min(...nodes.map((n) => n.x));
  const y0 = Math.min(...nodes.map((n) => n.y));
  const x1 = Math.max(...nodes.map((n) => n.x + n.w));
  const y1 = Math.max(...nodes.map((n) => n.y + n.h));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
};

const admittedByCluster = new Map();
for (const cluster of groups.clusters) {
  const admitted = (cluster.members ?? []).filter((id) => canonical.has(id));
  admittedByCluster.set(cluster.id, admitted);
}
const nonEmptyClusters = [...admittedByCluster.entries()].filter(([, m]) => m.length > 0);
const emptyClusters = [...admittedByCluster.entries()].filter(([, m]) => m.length === 0);
const clusterOccurrences = nonEmptyClusters.reduce((sum, [, m]) => sum + m.length, 0);
const clusteredPersons = new Set(nonEmptyClusters.flatMap(([, m]) => m));

const emptyIds = new Set(emptyClusters.map(([id]) => `cluster--${id}`));
const kept = l0.nodes.filter((n) => !emptyIds.has(n.id));

const spineIds = l0.nodes.filter((n) => n.kind === 'spine').map((n) => n.id);
const golden = l0.edges.filter((e) => e.kind === 'golden');
const sonIds = l1.sons.map((s) => s.id);

const fit = (bbox, vw, vh, chrome, margin = 24) => {
  const s = Math.min((vw - margin * 2) / bbox.w, (vh - margin * 2 - chrome) / bbox.h);
  return {
    viewport: `${vw}x${vh}`,
    scale: Number(s.toFixed(3)),
    spineCardPx: `${Math.round(168 * s)}x${Math.round(64 * s)}`,
    clusterPx: `${Math.round(210 * s)}x${Math.round(76 * s)}`,
    minGapPx: Math.round(46 * s),
  };
};

const fullBox = contentBbox(l0.nodes);
const keptBox = contentBbox(kept);
const l0Stats = rectStats(l0.nodes);
const keptStats = rectStats(kept);
const l1Stats = rectStats(l1.sons);

const criteria = [
  { id: 'G1', metric: 'content bbox area (kept 20)', value: keptBox.w * keptBox.h, threshold: '<= 1_300_000', ok: keptBox.w * keptBox.h <= 1_300_000 },
  { id: 'G2', metric: 'aspect w/h (kept 20)', value: Number((keptBox.w / keptBox.h).toFixed(3)), threshold: '0.85..1.05', ok: keptBox.w / keptBox.h >= 0.85 && keptBox.w / keptBox.h <= 1.05 },
  { id: 'G3', metric: 'overlapping rect pairs (24 / kept 20)', value: `${l0Stats.overlaps} / ${keptStats.overlaps}`, threshold: '0 / 0', ok: l0Stats.overlaps === 0 && keptStats.overlaps === 0 },
  { id: 'G4', metric: 'min rect gap (kept 20)', value: keptStats.minGap, threshold: '>= 32', ok: keptStats.minGap >= 32 },
  { id: 'G5', metric: 'desktop fit card height px (kept 20)', value: Math.round(64 * Math.min((1440 - 48) / keptBox.w, (1000 - 48 - 96) / keptBox.h)), threshold: '>= 46', ok: 64 * Math.min((1440 - 48) / keptBox.w, (1000 - 48 - 96) / keptBox.h) >= 46 },
  { id: 'G7', metric: 'spine anchors resolvable in canonical ids', value: `${spineIds.filter((id) => canonical.has(id)).length}/${spineIds.length}`, threshold: '10/10', ok: spineIds.every((id) => canonical.has(id)) },
  { id: 'G8', metric: 'non-empty clusters', value: nonEmptyClusters.length, threshold: '= 10', ok: nonEmptyClusters.length === 10 },
  { id: 'G9', metric: 'admitted cluster occurrences', value: clusterOccurrences, threshold: '= 355', ok: clusterOccurrences === 355 },
  { id: 'G10', metric: 'empty clusters still drawn', value: emptyClusters.length, threshold: 'reported, not drawn', ok: true },
  { id: 'G11', metric: 'golden spine edges', value: golden.length, threshold: '= 9', ok: golden.length === 9 },
  { id: 'G14', metric: 'canonical/v1 bijection', value: `${canonical.size}/${new Set(v1).size}`, threshold: '154/154, 0 collisions', ok: canonical.size === 154 && new Set(v1).size === 154 && v1.every((x) => x) },
  { id: 'L1', metric: 'sons resolvable / overlaps / min gap', value: `${sonIds.filter((id) => canonical.has(id)).length}/${sonIds.length} ${l1Stats.overlaps} ${l1Stats.minGap}`, threshold: '12/12, 0, >= 11 (reported)', ok: sonIds.every((id) => canonical.has(id)) && l1Stats.overlaps === 0 },
];

const report = {
  generatedBy: 'A03 RISMER — audit/arena-cohort/2026-12-10/a03-l0-geometry-measure.mjs',
  source: 'data/genealogy/v2/build/{layout-l0,layout-l1-tribes-12}.json, data/genealogy/v2/{groups.json,publishable/persons.json}',
  note: 'Measurement only. Not admission, not visual acceptance, not a renderer.',
  corpus: { persons: persons.length, canonicalIds: canonical.size, v1Ids: new Set(v1).size, identicalPairs: persons.filter((p) => p.id === p.v1Id).length, clusteredPersons: clusteredPersons.size, outsideClusters: canonical.size - clusteredPersons.size },
  l0: { nodes: l0.nodes.length, kept: kept.length, kinds: { spine: l0.nodes.filter((n) => n.kind === 'spine').length, mega: l0.nodes.filter((n) => n.kind === 'mega').length }, edges: golden.length, declaredBbox: l0.bbox, fullContentBbox: fullBox, keptContentBbox: keptBox, fullStats: l0Stats, keptStats },
  clusters: {
    total: groups.clusters.length,
    nonEmpty: nonEmptyClusters.map(([id, m]) => ({ id, admitted: m.length })).sort((a, b) => b.admitted - a.admitted),
    empty: emptyClusters.map(([id]) => id),
  },
  l1: { center: l1.center.id, sons: l1.sons.length, stats: l1Stats, bbox: l1.bbox, distinctAngles: new Set(l1.sons.map((s) => s.angle)).size },
  fit: [fit(keptBox, 1440, 1000, 96), fit(keptBox, 390, 844, 160), fit(keptBox, 844, 390, 128)],
  criteria,
  verdict: criteria.every((c) => c.ok) ? 'MEASURED_PASS' : 'MEASURED_FAIL',
};

if (process.argv.includes('--json')) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log(`corpus: ${report.corpus.persons} persons | canonical=${report.corpus.canonicalIds} v1=${report.corpus.v1Ids} identicalPairs=${report.corpus.identicalPairs}`);
  console.log(`clusters: ${nonEmptyClusters.length} non-empty, ${emptyClusters.length} empty, ${clusterOccurrences} occurrences, ${clusteredPersons.size} persons, ${report.corpus.outsideClusters} outside`);
  console.log(`L0: ${l0.nodes.length} rects (kept ${kept.length}) | full ${fullBox.w}x${fullBox.h} | kept ${keptBox.w}x${keptBox.h} | overlaps ${l0Stats.overlaps}/${keptStats.overlaps} | minGap ${keptStats.minGap}`);
  console.log('fit (kept 20):');
  for (const f of report.fit) console.log(`  ${f.viewport.padEnd(10)} scale=${f.scale} spine=${f.spineCardPx} cluster=${f.clusterPx} gap=${f.minGapPx}px`);
  console.log('criteria:');
  for (const c of criteria) console.log(`  ${c.ok ? 'PASS' : 'FAIL'} ${c.id.padEnd(4)} ${c.metric}: ${c.value} (${c.threshold})`);
  console.log(`verdict: ${report.verdict}`);
}
process.exitCode = report.verdict === 'MEASURED_PASS' ? 0 : 1;
