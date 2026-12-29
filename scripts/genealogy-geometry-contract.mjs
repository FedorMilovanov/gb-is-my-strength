#!/usr/bin/env node
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { buildLayout } from '../src/components/genealogy/layout.ts';
import { projectGenealogy, overviewIds, fitGenealogyView, centerOf, boxesOverlap, getDetailLevel, MIN_ZOOM } from '../src/components/genealogy/semanticGraph.ts';
import { NODE_W, NODE_H } from '../src/components/genealogy/theme.ts';
import { readGenealogyRuntimePersons } from './genealogy-runtime-fixture.mjs';

export function assertGenealogyGeometryContract() {
  const persons = readGenealogyRuntimePersons();
  const full = buildLayout(persons, { showGolden: true, showLineage: 'all' });
  const positions = new Map(full.nodes.map(node => [node.id, node.position]));
  for (const lineage of ['all', 'messianic', 'cainite', 'neutral']) {
    const layout = buildLayout(persons, { showGolden: true, showLineage: lineage });
    for (const node of layout.nodes) {
      assert.deepEqual(node.position, positions.get(node.id), `${node.id} moved under filter ${lineage}`);
      assert.ok(Number.isFinite(node.position.x) && Number.isFinite(node.position.y));
    }
    for (let i = 0; i < layout.nodes.length; i++) for (let j = i + 1; j < layout.nodes.length; j++) {
      const a = layout.nodes[i], b = layout.nodes[j];
      assert.equal(boxesOverlap({ ...a.position, width: NODE_W, height: NODE_H },
        { ...b.position, width: NODE_W, height: NODE_H }), false, `${lineage}: overlapping ${a.id}/${b.id}`);
    }
    for (const edge of layout.edges) {
      const parent = layout.nodes.find(n => n.id === edge.source), child = layout.nodes.find(n => n.id === edge.target);
      assert.ok(child.position.y >= parent.position.y + NODE_H, `${edge.id}: child must follow parent with a card gap`);
    }
  }
  const withoutChronology = buildLayout(persons.map(person => ({ ...person, chronology: null })), { showGolden: true, showLineage: 'all' });
  assert.deepEqual(withoutChronology.nodes.map(n => n.position), full.nodes.map(n => n.position), 'Unknown birth dates must not move families');

  // Exact pair-set equality. A total and a uniqueness check are not enough: a
  // wrong pair can hide behind a right count. The layout must draw exactly the
  // parent relations the runtime admits — no invented edge, no missing one.
  const admittedParentPairs = new Set();
  for (const person of persons) {
    if (person.father) admittedParentPairs.add(`${person.father}->${person.id}`);
    if (person.mother) admittedParentPairs.add(`${person.mother}->${person.id}`);
  }
  const layoutParentPairs = full.edges.map(edge => `${edge.source}->${edge.target}`);
  assert.equal(new Set(layoutParentPairs).size, layoutParentPairs.length, 'Layout edges must be unique parent pairs');
  assert.deepEqual([...new Set(layoutParentPairs)].sort(), [...admittedParentPairs].sort(),
    'Layout edges diverge from the admitted runtime parent pairs');
  // Named controls so the comparison itself cannot silently go vacuous.
  assert.ok(admittedParentPairs.has('adam->seth'), 'Positive control: Adam -> Seth must be an admitted parent pair');
  assert.ok(layoutParentPairs.includes('adam->seth'), 'Positive control: Adam -> Seth must be drawn as an edge');
  assert.ok(!admittedParentPairs.has('seth->adam'), 'Negative control: reversed Seth -> Adam must not be admitted');
  assert.ok(!layoutParentPairs.includes('seth->adam'), 'Negative control: reversed Seth -> Adam must not be drawn');
  const edgeSet = new Set(full.edges.map(e => `${e.source}->${e.target}`));
  // Compare the EXACT set of accepted parent pairs to the layout edge set, not
  // just the count. A count plus a uniqueness check cannot tell a correct graph
  // from one where a legitimate edge was dropped and a wrong one added in its
  // place - the total still matches. Expected pairs come from the runtime adapter,
  // so this stays honest when the data legitimately changes (170 here: 171 at
  // #2447, minus the two false links Jochebed->Amram and Rahab->Salmon that #2450
  // removes, plus the one Levi->Jochebed it adds).
  const expectedPairs = persons.flatMap(person =>
    [person.father, person.mother]
      .filter(parentId => parentId && persons.some(candidate => candidate.id === parentId))
      .map(parentId => `${parentId}->${person.id}`))
    .sort();
  assert.deepEqual([...edgeSet].sort(), expectedPairs,
    'Layout parent edges must equal the accepted runtime parent pairs exactly');
  // Set equality alone answers "which pairs", not "how many edges carry them".
  // A duplicated (source,target) edge collapses into the same Set member, so the
  // graph would still match while rendering two lines between one parent and
  // child. Real edge multiplicity must be asserted next to exact pair equality:
  // 170 accepted pairs must be carried by exactly 170 layout edges.
  assert.equal(full.edges.length, edgeSet.size,
    'Layout graph must contain no duplicate parent edge (edge count must equal unique pair count)');
  assert.equal(full.edges.length, expectedPairs.length,
    'Layout edge count must equal the accepted parent pair count');
  // Bounded negative witness, so the multiplicity guard is proven live rather
  // than merely assumed. Take the real graph, append a duplicate of one existing
  // pair, and show both halves explicitly: the set comparison still passes (that
  // is exactly the false-PASS this fix exists for), while the count assertion
  // fires. Without this witness the contract would only be shown to accept good
  // input, not shown to reject a duplicated pair.
  const duplicatedEdges = [...full.edges, full.edges[0]];
  const duplicatedPairs = new Set(duplicatedEdges.map(edge => `${edge.source}->${edge.target}`));
  assert.deepEqual([...duplicatedPairs].sort(), expectedPairs,
    'Duplicate-pair witness must still satisfy set equality (that is the defect being guarded)');
  assert.equal(duplicatedPairs.size, full.edges.length,
    'Duplicate parent edge must not add a new pair to the set');
  assert.notEqual(duplicatedEdges.length, duplicatedPairs.size,
    'Duplicate-pair witness must be rejected by edge count; the multiplicity guard is not live');
  // Named witnesses, so a future edit that silently restores a false link fails
  // with the pair's name in the message instead of a bare set diff.
  assert.ok(edgeSet.has('levi->jochebed'), 'Missing accepted Levi->Jochebed parent edge');
  assert.ok(!edgeSet.has('jochebed->amram'), 'False Jochebed->Amram parent edge restored');
  assert.ok(!edgeSet.has('rahab->salmon'), 'False Rahab->Salmon parent edge restored');
  const routeSignatures = new Set();
  for (const edge of full.edges) {
    const points = edge.data?.routePoints;
    assert.ok(Array.isArray(points) && points.length >= 2, `${edge.id}: missing Dagre route`);
    assert.ok(points.every(p => Number.isFinite(p.x) && Number.isFinite(p.y)), `${edge.id}: invalid route coordinates`);
    const signature = JSON.stringify(points);
    assert.ok(!routeSignatures.has(signature), `${edge.id}: duplicate complete route`);
    routeSignatures.add(signature);
  }
  for (const id of ['eve', 'tamar']) {
    assert.ok(full.edges.some(e => e.source === id), `${id}: accepted maternal edge missing from layout`);
  }
  assert.equal(edgeSet.has('joseph_nt->jesus'), false, 'Legal father must remain outside biological layout');
  const anchors = ['adam', 'noah', 'abram', 'david', 'jesus'];
  // W14 Noah recovery. Measure the same reflow the renderer consumes,
  // including the historical 320 × 393 canvas and a forced collision.
  function assertOverview(nodes, camera, size) {
    const projection = projectGenealogy(nodes, full.edges, camera.zoom, [], full.goldenPath);
    assert.deepEqual([...projection.visibleIds].sort(), [...anchors].sort());
    assert.deepEqual([...projection.positions.keys()], anchors, 'Overview must retain story order');
    const boxes = [];
    for (const [id, point] of projection.positions) {
      const x = point.x * camera.zoom + camera.x, y = point.y * camera.zoom + camera.y;
      assert.ok(x >= 72 && x <= size.width - 72 && y >= 26 && y <= size.height - 26, `${id}: overview label cropped`);
      const box = { id, x: x - 72, y: y - 22, width: 144, height: 44 };
      for (const other of boxes) {
        assert.ok(!boxesOverlap(box, other, 4), `Overview clearance lost between ${id} and ${other.id}`);
      }
      boxes.push(box);
    }
    return projection;
  }
  const coincident = full.nodes.map(node => node.id === 'noah'
    ? { ...node, position: { ...positions.get('adam') } } : node);
  for (const size of [{ width: 320, height: 393 }, { width: 320, height: 430 }, { width: 390, height: 550 }, { width: 1440, height: 700 }]) {
    const camera = fitGenealogyView(full.nodes.filter(n => overviewIds(full.nodes).has(n.id)), size.width, size.height);
    assert.ok(camera.zoom >= MIN_ZOOM && getDetailLevel(camera.zoom) === 0, 'Overview is not reachable');
    const projection = assertOverview(full.nodes, camera, size);
    assertOverview(coincident, camera, size);
    assert.deepEqual([...projection.visibleIds], anchors, 'Overview must retain the five story anchors');
    assert.equal(projection.edges.length, 4, 'Overview must connect consecutive story anchors');
    for (const id of anchors) {
      const center = centerOf(full.nodes.find(n => n.id === id));
      const x = center.x * camera.zoom + camera.x, y = center.y * camera.zoom + camera.y;
      assert.ok(x >= 72 && x <= size.width - 72 && y >= 26 && y <= size.height - 26, `${id}: overview label cropped`);
    }
    for (const edge of projection.edges) {
      assert.equal(edge.data.collapsed, true);
      assert.equal(edge.data.hiddenCount, edge.data.pathIds.length - 2);
      for (let i = 1; i < edge.data.pathIds.length; i++) {
        assert.ok(edgeSet.has(`${edge.data.pathIds[i - 1]}->${edge.data.pathIds[i]}`), 'Folded path invented a relationship');
      }
    }
  }
  for (const zoom of [0.3, 0.45, 0.69, 0.7, 1, 3]) {
    const p = projectGenealogy(full.nodes, full.edges, zoom, [], full.goldenPath);
    assert.equal(p.positions.size, 0, 'Unfolded scenes must preserve their measured coordinates');
    const selected = full.nodes.filter(n => p.visibleIds.has(n.id)).map(centerOf);
    for (let i = 0; i < selected.length; i++) for (let j = i + 1; j < selected.length; j++) {
      const box = c => ({ x: c.x - p.width / 2, y: c.y - p.height / 2, width: p.width, height: p.height });
      assert.equal(boxesOverlap(box(selected[i]), box(selected[j])), false, `Semantic labels collide at zoom ${zoom}`);
    }
    if (zoom >= 0.7) assert.equal(p.visibleIds.size, persons.length);
  }
  const noGold = buildLayout(persons, { showGolden: false, showLineage: 'all' });
  assert.deepEqual([...projectGenealogy(noGold.nodes, noGold.edges, 0.04, [], noGold.goldenPath).visibleIds], anchors);
  assert.equal(buildLayout([], { showGolden: true, showLineage: 'all' }).nodes.length, 0);
  return { persons: persons.length, overlapPairs: 0, overviewAnchors: anchors.length };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log('Genealogy geometry contract: PASS', assertGenealogyGeometryContract());
}
