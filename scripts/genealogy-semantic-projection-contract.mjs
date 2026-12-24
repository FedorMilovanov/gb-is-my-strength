import assert from 'node:assert/strict';
import { buildLayout } from '../src/components/genealogy/layout.ts';
import { boxesOverlap, centerOf, fitGenealogyView, overviewIds, projectGenealogy } from '../src/components/genealogy/semanticGraph.ts';

export function assertGenealogySemanticProjectionContract(persons) {
  const { nodes, edges, goldenPath } = buildLayout(persons, { showGolden: true, showLineage: 'all' });
  const anchors = overviewIds(nodes);
  const required = ['adam', 'noah', 'abram', 'david', 'jesus'];
  assert.deepEqual([...anchors].sort(), [...required].sort(), 'The five canonical story anchors must be present in the runtime layout');

  const rows = nodes.filter(node => anchors.has(node.id))
    .map(node => ({ id: node.id, center: centerOf(node) }))
    .sort((a, b) => a.center.y - b.center.y || a.id.localeCompare(b.id));
  const fit = fitGenealogyView(nodes.filter(node => anchors.has(node.id)), 320, 393);
  const zoom = fit.zoom;
  const width = 144 / zoom;
  const height = 44 / zoom;
  const collisionPairs = [];
  for (let i = 0; i < rows.length; i += 1) {
    for (let j = i + 1; j < rows.length; j += 1) {
      const dx = rows[j].center.x - rows[i].center.x;
      const dy = rows[j].center.y - rows[i].center.y;
      const first = { x: rows[i].center.x - width / 2, y: rows[i].center.y - height / 2, width, height };
      const second = { x: rows[j].center.x - width / 2, y: rows[j].center.y - height / 2, width, height };
      if (boxesOverlap(first, second)) collisionPairs.push({
        first: rows[i].id, second: rows[j].id,
        worldDx: Number(dx.toFixed(3)), worldDy: Number(dy.toFixed(3)),
        screenDx: Number((dx * zoom).toFixed(3)), screenDy: Number((dy * zoom).toFixed(3)),
        overlapScreenX: Number((144 - Math.abs(dx * zoom)).toFixed(3)),
        overlapScreenY: Number((44 - Math.abs(dy * zoom)).toFixed(3)),
      });
    }
  }
  console.log('[genealogy semantic] L0 anchor centers and collision pairs:', JSON.stringify({ zoom, rows, collisionPairs }));

  assert.deepEqual(collisionPairs.map(pair => [pair.first, pair.second]), [['adam', 'noah']],
    'The original 320x393 initial fit must retain its measured Adam/Noah collision witness');
  const l0 = projectGenealogy(nodes, edges, zoom, [], goldenPath);
  assert.deepEqual([...l0.visibleIds].sort(), [...required].sort(),
    'L0 must never suppress one of the five mandatory story anchors');
  assert.equal(l0.positions.size, required.length, 'L0 must publish projected centers for all five story anchors');
  const actualPositions = required.map(id => ({ id, center: l0.positions.get(id) ?? centerOf(nodes.find(node => node.id === id)) }));
  console.log('[genealogy semantic] L0 projected anchor centers after reflow:', JSON.stringify(actualPositions));
  const actualBoxes = actualPositions.map(({ id, center }) => ({
    id, box: { x: center.x - width / 2, y: center.y - height / 2, width, height },
  }));
  for (let i = 0; i < actualBoxes.length; i += 1) {
    for (let j = i + 1; j < actualBoxes.length; j += 1) {
      assert.equal(boxesOverlap(actualBoxes[i].box, actualBoxes[j].box, 8 / zoom), false,
        `Actual L0 anchor cards overlap after reflow: ${actualBoxes[i].id} / ${actualBoxes[j].id}`);
    }
  }

  // Negative control: force Noah onto Adam's exact graph position. The previous
  // collision-suppression implementation dropped one of the mandatory anchors.
  const mutationNodes = nodes.map(node => {
    if (node.id !== 'noah') return node;
    const adam = nodes.find(candidate => candidate.id === 'adam');
    return { ...node, position: { ...adam.position } };
  });
  const mutated = projectGenealogy(mutationNodes, edges, zoom, [], goldenPath);
  assert.deepEqual([...mutated.visibleIds].sort(), [...required].sort(),
    'Negative fixture: even coincident mandatory anchors must be retained and reflowed');
  const moved = required.map(id => ({ id, center: mutated.positions?.get(id) ?? centerOf(mutationNodes.find(node => node.id === id)) }));
  const screenBoxes = moved.map(({ id, center }) => ({
    id, box: { x: center.x - width / 2, y: center.y - height / 2, width, height },
  }));
  for (let i = 0; i < screenBoxes.length; i += 1) {
    for (let j = i + 1; j < screenBoxes.length; j += 1) {
      assert.equal(boxesOverlap(screenBoxes[i].box, screenBoxes[j].box, 8 / zoom), false,
        `Mandatory anchor cards overlap after L0 reflow: ${screenBoxes[i].id} / ${screenBoxes[j].id}`);
    }
  }

  const l1 = projectGenealogy(nodes, edges, 0.5, [], goldenPath);
  const l2 = projectGenealogy(nodes, edges, 1, [], goldenPath);
  assert.equal(l1.level, 1, 'Zoom 0.5 must resolve to L1');
  assert.equal(l2.level, 2, 'Zoom 1 must resolve to L2');
  assert.equal(l2.visibleIds.size, nodes.length, 'L2 must retain every genealogy person');
  assert.equal(l1.positions.size, 0, 'L1 must preserve original Dagre positions');
  assert.equal(l2.positions.size, 0, 'L2 must preserve original Dagre positions');
  return { anchors: required, fit, collisionPairs, l0: [...l0.visibleIds], l1Count: l1.visibleIds.size, l2Count: l2.visibleIds.size };
}
