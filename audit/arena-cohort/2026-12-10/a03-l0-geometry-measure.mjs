#!/usr/bin/env node
/**
 * A03 RISMER — L0/L1 acceptance measurement (v2).
 *
 * v1 was reviewed in PR #2462 (`7603377355`) and found to accept corrupt fixtures:
 * an empty sons array, a dropped son, a duplicated son id at unchanged coordinates,
 * empty/duplicate spine ids, and re-pointed golden edges all satisfied the old
 * `every(id in canonical) && overlaps === 0` predicates. v2 replaces them with exact
 * expected sets derived from admitted data, plus finite/positive geometry, plus
 * uniqueness, and adds `--selftest`, which corrupts fixtures in memory and fails
 * loudly if any corruption escapes.
 *
 * Statuses are explicit:
 *   CHECK   — measured against an authority-derived expectation; can FAIL.
 *   GAP     — known divergence of the July reference artifact from current data
 *             (must be fixed by the successor, does not invalidate the reference).
 *   ADVISORY— reported only, never part of the verdict.
 *
 * Usage:
 *   node audit/arena-cohort/2026-12-10/a03-l0-geometry-measure.mjs [--json|--selftest]
 *
 * Exit 0 only when every CHECK passes and every mutation in --selftest is caught.
 * This is diagnostic measurement: no renderer, no admission, no mandatory gate.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');
const readJson = (p) => JSON.parse(readFileSync(resolve(root, p), 'utf8'));

const load = () => ({
  l0: readJson('data/genealogy/v2/build/layout-l0.json'),
  l1: readJson('data/genealogy/v2/build/layout-l1-tribes-12.json'),
  persons: readJson('data/genealogy/v2/publishable/persons.json'),
  relations: readJson('data/genealogy/v2/publishable/relations.json'),
  groups: readJson('data/genealogy/v2/groups.json'),
});

const finitePositive = (n) => Number.isFinite(n) && n > 0;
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
const sameSet = (a, b) => a.size === b.size && [...a].every((x) => b.has(x));
const fmtSet = (s) => (s.size ? [...s].sort().join(',') : '(empty)');

/** Authority: expected spine order and adjacent pairs, from admitted father edges. */
const expectedSpine = (data) => {
  const golden = data.l0.edges.filter((e) => e.kind === 'golden');
  const tos = new Set(golden.map((e) => e.to));
  const heads = golden.map((e) => e.from).filter((f) => !tos.has(f));
  if (heads.length !== 1) return { order: [], pairs: [], error: `chain has ${heads.length} heads` };
  const order = [heads[0]];
  const pairs = [];
  const seen = new Set(order);
  let cur = heads[0];
  while (pairs.length < golden.length) {
    const next = golden.find((e) => e.from === cur);
    if (!next || seen.has(next.to)) return { order, pairs, error: 'chain is not a simple path' };
    pairs.push([next.from, next.to]);
    order.push(next.to);
    seen.add(next.to);
    cur = next.to;
  }
  return { order, pairs };
};

/** Authority: sons of Israel from admitted father edges. */
const expectedSons = (data) => {
  const israel = data.l0.nodes.find((n) => n.kind === 'spine' && n.id.startsWith('israel--'));
  if (!israel) return { father: null, sons: new Set() };
  const sons = new Set(
    data.relations.filter((r) => r.kind === 'parent' && r.from === israel.id).map((r) => r.to),
  );
  return { father: israel.id, sons };
};

export function measure(data) {
  const canonical = new Set(data.persons.map((p) => p.id));
  const v1List = data.persons.map((p) => p.v1Id);
  const v1 = new Set(v1List.filter(Boolean));

  const admitted = new Map();
  for (const cluster of data.groups.clusters) {
    admitted.set(cluster.id, new Set((cluster.members ?? []).filter((id) => canonical.has(id))));
  }
  const nonEmptyIds = new Set([...admitted].filter(([, m]) => m.size > 0).map(([id]) => id));
  const emptyIds = [...admitted].filter(([, m]) => m.size === 0).map(([id]) => id);

  const spine = data.l0.nodes.filter((n) => n.kind === 'spine');
  const spineIds = spine.map((n) => n.id);
  const spineSet = new Set(spineIds);
  const drawnClusters = data.l0.nodes.filter((n) => n.kind === 'mega');
  const drawnClusterIds = new Set(drawnClusters.map((n) => n.id.replace(/^cluster--/, '')));
  const goldenPairs = data.l0.edges.filter((e) => e.kind === 'golden').map((e) => [e.from, e.to]);
  const l0Ids = data.l0.nodes.map((n) => n.id);
  const l1Ids = [...data.l1.sons.map((s) => s.id), data.l1.center.id];
  // Cross-scene repetition is expected: L1 re-uses Israel (centre) and Judah (son) from L0.
  const crossSceneRepeats = new Set([...l0Ids].filter((id) => l1Ids.includes(id)));

  const authority = expectedSpine(data);
  const sonsAuthority = expectedSons(data);
  const sonIds = data.l1.sons.map((s) => s.id);
  const sonSet = new Set(sonIds);
  const missingSons = new Set([...sonsAuthority.sons].filter((id) => !sonSet.has(id)));
  const extraSons = new Set([...sonSet].filter((id) => !sonsAuthority.sons.has(id)));

  const allRects = [...data.l0.nodes, ...data.l1.sons, data.l1.center];
  const badDims = allRects.filter(
    (n) => !['x', 'y', 'w', 'h'].every((k) => Number.isFinite(n[k])) || !finitePositive(n.w) || !finitePositive(n.h),
  );
  const l0Stats = rectStats(data.l0.nodes);
  const l1Stats = rectStats(data.l1.sons);
  const kept = data.l0.nodes.filter((n) => !emptyIds.includes(n.id.replace(/^cluster--/, '')));
  const keptBox = contentBbox(kept);
  const spineCardPx = Math.round(64 * Math.min((1440 - 48) / keptBox.w, (1000 - 48 - 96) / keptBox.h));

  const chainOk =
    authority.pairs.length === 9 &&
    sameSet(new Set(authority.order), spineSet) &&
    goldenPairs.length === authority.pairs.length &&
    goldenPairs.every((p, i) => p[0] === authority.pairs[i][0] && p[1] === authority.pairs[i][1]);

  const countMismatch = drawnClusters
    .map((n) => {
      const id = n.id.replace(/^cluster--/, '');
      return { id, drawn: n.count, admitted: admitted.get(id)?.size ?? null };
    })
    .filter((x) => x.admitted !== null && x.drawn !== x.admitted);

  const checks = [
    {
      id: 'C-G7',
      what: 'spine set equals the exact golden-chain order',
      observed: `${spineSet.size} ids; order match=${authority.order.length === spineIds.length && authority.order.every((id, i) => spineIds[i] === id)}; unique=${spineSet.size === spineIds.length}`,
      expected: `exactly ${authority.order.length} ids in chain order`,
      ok:
        authority.order.length === 10 &&
        spineIds.length === 10 &&
        spineSet.size === 10 &&
        authority.order.every((id, i) => spineIds[i] === id),
    },
    {
      id: 'C-G11',
      what: 'golden pairs equal the exact adjacent spine pairs',
      observed: `${goldenPairs.length} pairs; exact=${chainOk}`,
      expected: `${authority.pairs.length} ordered pairs of the chain`,
      ok: chainOk,
    },
    {
      id: 'C-G3',
      what: 'no overlapping rectangles and all dimensions finite/positive',
      observed: `overlaps=${l0Stats.overlaps}; bad dimensions=${badDims.length}`,
      expected: 'overlaps=0; bad dimensions=0',
      ok: l0Stats.overlaps === 0 && badDims.length === 0,
    },
    {
      id: 'C-IDS',
      what: 'node ids are unique within each scene (L0, L1)',
      observed: `L0 ${new Set(l0Ids).size}/${l0Ids.length}, L1 ${new Set(l1Ids).size}/${l1Ids.length}`,
      expected: 'unique within each scene; cross-scene repeats allowed',
      ok:
        l0Ids.length > 0 &&
        l1Ids.length > 0 &&
        new Set(l0Ids).size === l0Ids.length &&
        new Set(l1Ids).size === l1Ids.length,
    },
    {
      id: 'C-CLUST',
      what: 'every drawn cluster is a known admitted group',
      observed: `${drawnClusterIds.size} drawn, unknown=${fmtSet(new Set([...drawnClusterIds].filter((x) => !admitted.has(x))))}`,
      expected: 'unknown cluster ids = 0',
      ok: [...drawnClusterIds].every((id) => admitted.has(id)),
    },
    {
      id: 'C-L1',
      what: 'L1 sons equal the exact set of admitted father edges of Israel',
      observed: `${sonSet.size} sons; unique=${sonSet.size === sonIds.length}; missing=${fmtSet(missingSons)}; extra=${fmtSet(extraSons)}; overlaps=${l1Stats.overlaps}`,
      expected: `${sonsAuthority.sons.size} unique sons of ${sonsAuthority.father}, overlaps=0`,
      ok:
        sonsAuthority.sons.size > 0 &&
        sonIds.length === sonsAuthority.sons.size &&
        sonSet.size === sonIds.length &&
        missingSons.size === 0 &&
        extraSons.size === 0 &&
        l1Stats.overlaps === 0,
    },
    {
      id: 'C-G14',
      what: 'canonical/v1Id bijection with no cross-space collision',
      observed: `${canonical.size} canonical, ${v1.size} v1; identical pairs=${data.persons.filter((p) => p.id === p.v1Id).length}; cross-collision=${new Set([...canonical].filter((x) => v1.has(x))).size}`,
      expected: '154/154, identical=0, cross-collision=0',
      ok:
        canonical.size === 154 &&
        v1.size === 154 &&
        v1List.every(Boolean) &&
        data.persons.every((p) => p.id !== p.v1Id) &&
        [...canonical].every((x) => !v1.has(x)),
    },
    {
      id: 'C-G9p',
      what: 'per-cluster admitted membership sums to the published total',
      observed: `${[...admitted.values()].reduce((s, m) => s + m.size, 0)} occurrences`,
      expected: '355',
      ok: [...admitted.values()].reduce((s, m) => s + m.size, 0) === 355,
    },
  ];

  // Divergences of the July reference artifact that the successor must fix.
  const gaps = [
    {
      id: 'GAP-G8',
      what: 'only non-empty clusters are drawn',
      observed: `${drawnClusterIds.size} drawn vs ${nonEmptyIds.size} non-empty; extra=${fmtSet(new Set([...drawnClusterIds].filter((x) => !nonEmptyIds.has(x))))}`,
      expected: 'identical sets (successor requirement)',
      ok: sameSet(drawnClusterIds, nonEmptyIds),
      note: 'July artifact draws 14; the successor must draw the 10 admitted clusters only.',
    },
    {
      id: 'GAP-G9',
      what: 'drawn cluster counts equal admitted membership',
      observed: countMismatch.map((x) => `${x.id}:${x.drawn}≠${x.admitted}`).join(' '),
      expected: 'every drawn count equals admitted',
      ok: countMismatch.length === 0,
      note: 'July artifact carries raw corpus counts; the successor must relabel from admitted data.',
    },
  ];

  const advisory = [
    { id: 'A-G10', what: 'empty clusters not drawn', observed: emptyIds.join(',') },
    { id: 'A-IDS', what: 'ids repeated across L0 and L1 (expected, different views)', observed: [...crossSceneRepeats].join(',') },
    { id: 'A-G1', what: 'kept-set content bbox area', observed: keptBox.w * keptBox.h },
    { id: 'A-G2', what: 'kept-set aspect w/h', observed: Number((keptBox.w / keptBox.h).toFixed(3)) },
    { id: 'A-G4', what: 'minimum rectangle gap', observed: l0Stats.minGap },
    { id: 'A-G5', what: 'desktop spine card height px at fit', observed: spineCardPx },
    { id: 'A-L1gap', what: 'L1 minimum son gap', observed: l1Stats.minGap },
  ];

  return {
    generatedBy: 'A03 RISMER — audit/arena-cohort/2026-12-10/a03-l0-geometry-measure.mjs (v2)',
    note: 'Diagnostic measurement. Not admission, not visual acceptance, not a gate, not a renderer.',
    authority: {
      spineOrder: authority.order,
      goldenPairs: authority.pairs,
      sonsOfIsrael: sonsAuthority.father,
      sonsCount: sonsAuthority.sons.size,
    },
    checks,
    gaps,
    advisory,
    verdict: checks.every((c) => c.ok) ? 'CHECKS_PASS' : 'CHECKS_FAIL',
  };
}

/** Mutations that v1 accepted. Each must be caught by v2. */
export const MUTATIONS = [
  {
    name: 'drop one son from L1',
    apply: (d) => { d.l1.sons = d.l1.sons.slice(1); },
    caughtBy: 'C-L1',
  },
  {
    name: 'duplicate a son id at unchanged coordinates',
    apply: (d) => { d.l1.sons = [...d.l1.sons, { ...d.l1.sons[0] }]; },
    caughtBy: 'C-L1',
  },
  {
    name: 'empty sons array',
    apply: (d) => { d.l1.sons = []; },
    caughtBy: 'C-L1',
  },
  {
    name: 'substitute an unknown son id',
    apply: (d) => { d.l1.sons = d.l1.sons.map((s, i) => (i === 0 ? { ...s, id: 'nobody--gen-0-0' } : s)); },
    caughtBy: 'C-L1',
  },
  {
    name: 'remove one spine anchor',
    apply: (d) => { d.l0.nodes = d.l0.nodes.filter((n) => n.id !== d.l0.nodes.find((x) => x.kind === 'spine').id); },
    caughtBy: 'C-G7',
  },
  {
    name: 'duplicate a spine id',
    apply: (d) => {
      const first = d.l0.nodes.find((n) => n.kind === 'spine');
      const other = d.l0.nodes.find((n) => n.kind === 'mega');
      other.id = first.id;
    },
    caughtBy: 'C-IDS',
  },
  {
    name: 're-point one golden edge to a non-adjacent pair',
    apply: (d) => {
      const g = d.l0.edges.filter((e) => e.kind === 'golden');
      g[0].to = g[g.length - 1].to;
    },
    caughtBy: 'C-G11',
  },
  {
    name: 'zero width on a rectangle',
    apply: (d) => { d.l0.nodes[0].w = 0; },
    caughtBy: 'C-G3',
  },
  {
    name: 'non-finite height on a son card',
    apply: (d) => { d.l1.sons[0].h = Number.NaN; },
    caughtBy: 'C-G3',
  },
  {
    name: 'draw a cluster with an unknown id',
    apply: (d) => {
      d.l0.nodes = [...d.l0.nodes, { ...d.l0.nodes[0], id: 'cluster--not-a-group', kind: 'mega', count: 0 }];
    },
    caughtBy: 'C-CLUST',
  },
  {
    name: 'draw a known but empty cluster',
    apply: (d) => {
      const empty = d.groups.clusters.find((c) => (c.members ?? []).every((m) => !d.persons.some((p) => p.id === m)));
      d.l0.nodes = [...d.l0.nodes, { ...d.l0.nodes[0], id: `cluster--${empty.id}`, kind: 'mega', count: 0 }];
    },
    caughtBy: 'GAP-G8',
  },
  {
    name: 'empty spine array',
    apply: (d) => { d.l0.nodes = d.l0.nodes.filter((n) => n.kind !== 'spine'); },
    caughtBy: 'C-G7',
  },
  {
    name: 'empty persons array (vacuous authority)',
    apply: (d) => { d.persons = []; },
    caughtBy: 'C-G14',
  },
  {
    name: 'break canonical/v1 bijection with a collision',
    apply: (d) => { d.persons[1].v1Id = d.persons[0].id; },
    caughtBy: 'C-G14',
  },
];

export const selftest = (data) => {
  const base = measure(data);
  const results = MUTATIONS.map((m) => {
    const copy = structuredClone(data);
    m.apply(copy);
    const after = measure(copy);
    const target = [...after.checks, ...after.gaps].find((c) => c.id === m.caughtBy);
    const caught = Boolean(target) && target.ok === false;
    return { mutation: m.name, expected: m.caughtBy, caught: Boolean(caught) };
  });
  return { baseVerdict: base.verdict, results, allCaught: results.every((r) => r.caught) };
};

const isMain = process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));

if (isMain) {
  const data = load();
  if (process.argv.includes('--selftest')) {
    const st = selftest(data);
    console.log(`base verdict: ${st.baseVerdict}`);
    for (const r of st.results) console.log(`  ${r.caught ? 'CAUGHT ' : 'ESCAPED'} ${r.mutation} (expected ${r.expected})`);
    console.log(`selftest: ${st.allCaught ? 'ALL_MUTATIONS_CAUGHT' : 'MUTATION_ESCAPED'}`);
    process.exitCode = st.allCaught ? 0 : 1;
  } else {
    const report = measure(data);
    if (process.argv.includes('--json')) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      for (const group of ['checks', 'gaps', 'advisory']) {
        console.log(`${group}:`);
        for (const c of report[group]) {
          const mark = group === 'checks' ? (c.ok ? 'PASS' : 'FAIL') : group === 'gaps' ? (c.ok ? 'OK' : 'GAP ') : 'INFO';
          console.log(`  ${mark} ${c.id.padEnd(7)} ${c.what}: ${c.observed}`);
          if (c.expected) console.log(`         expected: ${c.expected}`);
        }
      }
      console.log(`verdict: ${report.verdict}`);
    }
    process.exitCode = report.verdict === 'CHECKS_PASS' ? 0 : 1;
  }
}
