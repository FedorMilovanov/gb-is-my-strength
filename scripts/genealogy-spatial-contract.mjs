#!/usr/bin/env node
/**
 * Contract check for G09 SVG-first Spatial Atlas scene graph & seam bridge.
 * Verifies canonical v1Id resolution against publishable runtime data,
 * zero card overlaps in L0 and L1 (desktop & mobile), truthful maternal
 * status on Jacob's 12 sons, and camera-preserving L0->L1->L2->Back transitions.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  adaptPublishableGenealogy,
  adaptPublishableRelationEvidence,
} from '../src/components/genealogy/publishableAdapter.mjs';
import { atlasProjection, readAtlasView } from '../src/components/genealogy/atlasProjection.ts';
import { placeStarLabels, MAX_LABELS } from '../src/components/genealogy/atlasLabels.ts';
import { boxesOverlap } from '../src/components/genealogy/semanticGraph.ts';
import {
  buildAbrahamFamilyScene,
  buildClusterBranchScene,
  buildTribes12Scene,
  createInitialSpatialState,
  spatialEntryFromUrl,
  getClusterFanMembers,
  L0_FAN_METRICS,
  popSpatialBack,
  pushClusterNav,
  pushPersonNav,
  resolveSpatialScene,
  resolveBranchExtent,
  sceneStops,
  relativeStop,
  SPATIAL_CLUSTER_DEFS,
  UNPOPULATED_DRAFT_CLUSTERS,
} from '../src/components/genealogy/spatialScene.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const loadJson = rel => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));

export function assertGenealogySpatialContract() {
const publishablePersons = loadJson('data/genealogy/v2/publishable/persons.json');
const publishableRelations = loadJson('data/genealogy/v2/publishable/relations.json');
const publishableAssertions = loadJson('data/genealogy/v2/publishable/textual-assertions.json');
const groupsDoc = loadJson('data/genealogy/v2/groups.json');

const persons = adaptPublishableGenealogy({
  persons: publishablePersons,
  relations: publishableRelations,
});
const relations = adaptPublishableRelationEvidence({
  persons: publishablePersons,
  relations: publishableRelations,
  textualAssertions: publishableAssertions,
});

// 0. Exact-set parity between SPATIAL_CLUSTER_DEFS / UNPOPULATED_DRAFT_CLUSTERS and groups.json projected via publishable/persons.json
const pubIdToV1 = new Map(publishablePersons.map(p => [p.id, p.v1Id]));
const draftClustersById = new Map(
  (groupsDoc.clusters ?? []).filter(c => c.kind === 'cluster').map(c => [c.id, c]),
);
for (const def of SPATIAL_CLUSTER_DEFS) {
  const draftCluster = draftClustersById.get(def.id);
  assert.ok(draftCluster, `SPATIAL_CLUSTER_DEFS cluster "${def.id}" must exist in groups.json`);
  const projected = Array.from(
    new Set(draftCluster.members.map(id => pubIdToV1.get(id)).filter(Boolean)),
  ).sort();
  const curated = Array.from(new Set(def.curatedV1Members)).sort();
  assert.deepEqual(
    curated,
    projected,
    `Exact-set mismatch between SPATIAL_CLUSTER_DEFS["${def.id}"].curatedV1Members and groups.json projected through publishable/persons.json`,
  );
}
for (const unpub of UNPOPULATED_DRAFT_CLUSTERS) {
  const draftCluster = draftClustersById.get(unpub.id);
  assert.ok(draftCluster, `UNPOPULATED_DRAFT_CLUSTERS "${unpub.id}" must exist in groups.json`);
  const projected = draftCluster.members.map(id => pubIdToV1.get(id)).filter(Boolean);
  assert.equal(projected.length, 0, `Unpopulated cluster "${unpub.id}" must have 0 projected publishable members`);
}
const accountedClusterIds = new Set([
  ...SPATIAL_CLUSTER_DEFS.map(c => c.id),
  ...UNPOPULATED_DRAFT_CLUSTERS.map(c => c.id),
]);
for (const [id] of draftClustersById) {
  assert.ok(accountedClusterIds.has(id), `groups.json cluster "${id}" must be accounted for in SPATIAL_CLUSTER_DEFS or UNPOPULATED_DRAFT_CLUSTERS`);
}

function assertStops(stops, placements) {
  assert.deepEqual(stops.map(item => item.person.id), placements.map(item => item.person.id));
  assert.equal(new Set(stops.map(item => item.person.id)).size, placements.length);
  stops.forEach((item, index) => {
    const { x, y, w, h } = placements[index];
    assert.ok(w > 0 && h > 0 && Number.isFinite(x) && Number.isFinite(y));
    assert.deepEqual([item.cx, item.cy, item.w, item.h], [x + w / 2, y + h / 2, w, h]);
  });
}

// 1. L0 Spine & Clusters across desktop, portrait, and short landscape stage modes
for (const stageMode of ['desktop', 'portrait', 'landscape']) {
  const l0 = resolveSpatialScene(persons, 'all', stageMode);
  assertStops(sceneStops(l0, null, null, null), l0.anchors);
  assert.equal(l0.anchors.length, 10, `L0 (${stageMode}) must have 10 spine anchors`);
  assert.equal(l0.clusters.length, 10, `L0 (${stageMode}) must render all 10 populated clusters (no empty 0-person placeholders)`);
  assert.equal(l0.segments.length, 9, `L0 (${stageMode}) spine must have 9 typed segments`);
  const legalFinal = l0.segments.find(s => s.fromId === 'solomon' && s.toId === 'jesus');
  assert.equal(legalFinal?.kind, 'legal-final', 'Solomon->Jesus segment must be typed legal-final');
  for (const anchor of l0.anchors) {
    assert.ok(anchor.person, `Missing publishable person for spine anchor ${anchor.id}`);
  }
  for (const cluster of l0.clusters) {
    assert.ok(cluster.admittedCount > 0, `Cluster ${cluster.id} on L0 (${stageMode}) must be populated`);
    const fanSlice = getClusterFanMembers(cluster, cluster.anchorId, 3);
    assert.equal(fanSlice.totalAdmitted, cluster.admittedCount);
    const fanPoolCount = cluster.members.some(member => member.id !== cluster.anchorId)
      ? cluster.members.filter(member => member.id !== cluster.anchorId).length
      : cluster.members.length;
    assert.equal(fanSlice.shown.length + fanSlice.remainingCount, fanPoolCount,
      `Fan remainder must account for the actual anchor-excluded pool (${cluster.id}, ${stageMode})`);
    for (const member of fanSlice.shown) {
      assert.ok(cluster.members.some(m => m.id === member.id), `Fan member ${member.id} must belong to ${cluster.id}`);
    }
  }


  // G09 regression: three curated clusters contain their own anchor. The
  // anchor is not repeated in the fan, so +N must count only the remaining
  // non-anchor members while totalAdmitted retains the full cluster count.
  const expectedFanRemainders = new Map([
    ['house-of-david', { admitted: 70, remaining: 67 }],
    ['matthew-1', { admitted: 42, remaining: 39 }],
    ['luke-3', { admitted: 76, remaining: 73 }],
  ]);
  for (const [clusterId, expected] of expectedFanRemainders) {
    const cluster = l0.clusters.find(item => item.id === clusterId);
    assert.ok(cluster, `Missing G09 fan-count regression cluster ${clusterId}`);
    const slice = getClusterFanMembers(cluster, cluster.anchorId, 2);
    assert.equal(cluster.admittedCount, expected.admitted, `${clusterId}: curated admitted total must remain unchanged`);
    assert.equal(slice.totalAdmitted, expected.admitted, `${clusterId}: displayed total must include the anchor`);
    assert.equal(slice.shown.length, 2, `${clusterId}: exactly two fan people are shown`);
    assert.equal(slice.remainingCount, expected.remaining, `${clusterId}: +N must exclude the already represented anchor`);
  }

  // Control: a cluster whose anchor is not a member must keep its full pool.
  const nonMemberAnchor = l0.clusters.find(item => item.id === 'abraham-descendants');
  assert.ok(nonMemberAnchor && !nonMemberAnchor.members.some(member => member.id === nonMemberAnchor.anchorId),
    'Abraham control cluster must not contain its anchor');
  const nonMemberSlice = getClusterFanMembers(nonMemberAnchor, nonMemberAnchor.anchorId, 2);
  assert.equal(nonMemberSlice.remainingCount, nonMemberAnchor.admittedCount - nonMemberSlice.shown.length,
    'Non-member anchor must not be subtracted from the fan pool');

  // Intentional fallback: if the only member is the anchor, keep it visible
  // rather than returning an empty fan.
  const anchorOnlyPerson = persons[0];
  const anchorOnlyCluster = {
    ...nonMemberAnchor,
    anchorId: anchorOnlyPerson.id,
    members: [anchorOnlyPerson],
    admittedCount: 1,
  };
  const anchorOnlySlice = getClusterFanMembers(anchorOnlyCluster, anchorOnlyPerson.id, 2);
  assert.deepEqual(anchorOnlySlice.shown.map(person => person.id), [anchorOnlyPerson.id]);
  assert.equal(anchorOnlySlice.remainingCount, 0);
  assert.equal(anchorOnlySlice.totalAdmitted, 1);

  // Verify zero L0 card overlaps among anchors and clusters
  const l0Boxes = [
    ...l0.anchors.map(a => ({ id: `anchor:${a.id}`, x: a.x, y: a.y, width: a.w, height: a.h })),
    ...l0.clusters.map(c => ({ id: `cluster:${c.id}`, x: c.x, y: c.y, width: c.w, height: c.h })),
  ];
  for (let i = 0; i < l0Boxes.length; i++) {
    for (let j = i + 1; j < l0Boxes.length; j++) {
      assert.equal(
        boxesOverlap(l0Boxes[i], l0Boxes[j]),
        false,
        `L0 overlap (stageMode=${stageMode}) between ${l0Boxes[i].id} and ${l0Boxes[j].id}`,
      );
    }
  }
}

const l0 = resolveSpatialScene(persons, 'all', false);
const clusteredIds = new Set(l0.clusters.flatMap(c => c.members.map(m => m.id)));
const outsideIds = new Set(l0.outsidePersons.map(p => p.id));
assert.equal(clusteredIds.size, 144, 'Expected 144 unique persons across thematic clusters');
assert.equal(outsideIds.size, 11, 'Expected 11 outside-cluster admitted persons');
assert.equal(clusteredIds.size + outsideIds.size, persons.length);
const nations = l0.clusters.find(c => c.id === 'nations-of-noah');
assert.equal(nations.admittedCount, 26);
const namesakes = nations.members.filter(m => ['nahor_serug', 'nahor_haran'].includes(m.id));
assert.equal(namesakes.length, 2, 'The father and son of Terah are distinct people');
assert.equal(new Set(namesakes.map(m => m.name.ru)).size, 2, 'The two Nahors need distinct labels');
const luke = l0.clusters.find(c => c.id === 'luke-3');
assert.deepEqual(luke.members.filter(m => m.id.startsWith('nahor_')).map(m => m.id), ['nahor_serug'],
  'Luke 3:34 names the father of Terah, not the brother of Abraham');
for (const id of outsideIds) {
  assert.equal(clusteredIds.has(id), false, `Outside person ${id} must not overlap clusteredIds`);
}

// 2. L1 Jacob / 12 Tribes (Desktop, Portrait & Landscape)
for (const layoutMode of ['desktop', 'portrait', 'landscape']) {
  const tribes = buildTribes12Scene(persons, relations, layoutMode);
  assert.ok(tribes, `Jacob tribes scene must build (${layoutMode})`);
  assert.equal(tribes.sons.length, 12, `All 12 sons of Jacob must resolve (${layoutMode})`);

  // Check zero overlaps between son cards and between each son card and Jacob medallion
  const jc = tribes.jacobCenter;
  const jacobBox = { x: jc.cx - jc.r, y: jc.cy - jc.r, width: jc.r * 2, height: jc.r * 2 };
  assertStops(sceneStops(l0, tribes, null, null), [
    { ...jacobBox, person: tribes.jacob, w: jacobBox.width, h: jacobBox.height }, ...tribes.sons,
  ]);
  const sonBoxes = tribes.sons.map(s => ({ id: s.id, x: s.x, y: s.y, width: s.w, height: s.h }));
  for (let i = 0; i < sonBoxes.length; i++) {
    assert.equal(
      boxesOverlap(jacobBox, sonBoxes[i]),
      false,
      `Tribe card ${sonBoxes[i].id} overlaps Jacob medallion (mode=${layoutMode})`,
    );
    for (let j = i + 1; j < sonBoxes.length; j++) {
      assert.equal(
        boxesOverlap(sonBoxes[i], sonBoxes[j]),
        false,
        `Tribe card overlap between ${sonBoxes[i].id} and ${sonBoxes[j].id} (mode=${layoutMode})`,
      );
    }
  }

  // Truthful maternal edge guard: Bilhah & Zilpah sons must NOT have a fabricated motherRelation
  for (const son of tribes.sons) {
    if (son.scriptureMother === 'Валла' || son.scriptureMother === 'Зелфа') {
      assert.equal(son.motherRelation, null, `${son.id} must not invent a motherRelation for ${son.scriptureMother}`);
    } else {
      assert.ok(son.motherRelation, `${son.id} should retain its reviewed motherRelation for ${son.scriptureMother}`);
    }
  }
}

// Legacy history uses the environment preference. An explicit, valid
// choice belongs to the current entry and survives a reload.
const restored = { yaw: -17, tilt: 26, relief: false };
assert.deepEqual(readAtlasView(restored, false), restored);
assert.deepEqual(readAtlasView(undefined, true), { yaw: 0, tilt: 16, relief: false });
for (const data of [null, {}, { ...restored, relief: 'true' }, { ...restored, yaw: NaN },
  { ...restored, tilt: 0 }, { ...restored, yaw: 33 }, { ...restored, tilt: 35.5 }]) {
  assert.deepEqual(readAtlasView(data, false), { yaw: 0, tilt: 16, relief: true });
}

// A single matrix must drive painting, inverse pointer coordinates and depth.
for (const yaw of [-32, -15, 0, 15, 32]) for (const pitch of [0, 5, 16, 35]) {
  const view = atlasProjection(yaw, pitch);
  for (const [x, y] of [[0, 0], [-505, 392], [1127, -801]]) {
    const p = view.project(x, y);
    const back = view.project(x, y, -9);
    const inverse = view.unproject(p.x, p.y);
    const camera = { x: 72, y: -51, zoom: 0.31 }, viewport = { width: 321, height: 549 };
    const label = view.worldPoint(x, y, camera, viewport);
    const hit = view.screenPoint(label.x, label.y, viewport);
    assert.ok(Math.hypot((hit.x - camera.x) / camera.zoom - x, (hit.y - camera.y) / camera.zoom - y) < 1e-8);
    assert.ok(Math.hypot(inverse.x - x, inverse.y - y) < 1e-8);
    const floor = view.project(x + 9 * view.back.x, y + 9 * view.back.y);
    assert.ok(Math.hypot(back.x - floor.x, back.y - floor.y) < 1e-8);
    if (pitch) assert.ok(back.y > p.y, 'depth must be projected behind the label');
    if (!pitch && !yaw) assert.deepEqual(p, { x, y });
  }
}

// The same star and leader tests must hold across grid boundaries.
// Crowded candidates cannot hide an available position late in scene order.
{
  const view = atlasProjection(0, 0), camera = { zoom: .5, x: 0, y: 0 };
  const size = { width: 390, height: 610 };
  const name = (id, x, y) => ({ id, name: id, cx: x * 2, cy: y * 2, width: 56 });
  const early = [name('left', 47, 98), name('right', 68, 98), name('late', 270, 406)];
  const crowd = Array.from({ length: 330 }, (_, i) => name('edge' + i, 80, 550));
  const reserved = [{ x: 0, y: 900, w: 400, h: 320 }];
  const layout = (scene, prior = []) => placeStarLabels(scene, reserved, view, camera, size, 'left', prior);
  const simple = layout(early);
  assert.notEqual(simple[0].side, 'center', 'Neighbour across cell boundary must block the centre');
  assert.deepEqual(layout([...crowd, ...early]), simple);
  assert.deepEqual(layout([...crowd, ...early], simple), layout(early, simple));
  assert.ok(simple.some(p => p.id === 'late'));
}

// 3. L1 Abraham Family (REF09) — Desktop, Mobile Portrait & Landscape
let abrahamDesktopCount = 0;
for (const layoutMode of ['desktop', 'compact', 'landscape']) {
  const compact = layoutMode === 'compact';
  const abraham = buildAbrahamFamilyScene(persons, relations, layoutMode);
  assert.ok(abraham, `Abraham family scene must build (mode=${layoutMode})`);
  assert.equal(abraham.placements.length, 21, `Abraham family must place all 9 core figures + 12 sons (mode=${layoutMode})`);
  const names = sceneStops(l0, null, abraham, null).map(({ person, cx, cy }) => ({
    id: person.id, name: person.name.ru, cx, cy, width: 22 + person.name.ru.length * 9,
  }));
  const jacob = names.find(n => n.id === 'jacob');
  for (const [width, height] of [[320, 393], [390, 610], [630, 242], [1058, 910]]) {
    const size = { width, height };
    for (const [yaw, tilt] of [[0, 0], [0, 16], [-32, 35], [32, 35]]) {
      const view = atlasProjection(yaw, tilt);
      let previous = [];
      for (const zoom of [0.51, 0.38, 0.28]) {
        const camera = { x: width / 2 - jacob.cx * zoom, y: height / 2 - jacob.cy * zoom, zoom };
        const labels = placeStarLabels(names, [], view, camera, size, 'jacob', previous);
        assert.ok(labels.length && labels.length <= MAX_LABELS);
        assert.equal(labels[0].id, 'jacob', 'Priority name must survive decluttering');
        for (const [i, label] of labels.entries()) {
          assert.ok(label.x >= 5 && label.y >= 5 && label.x + label.width <= width - 5 && label.y + label.height <= height - 5);
          for (const earlier of labels.slice(0, i)) assert.ok(!boxesOverlap(label, earlier, 3));
          for (const n of names) {
            if (n.id === label.id) continue;
            const star = view.worldPoint(n.cx, n.cy, camera, size);
            assert.ok(!boxesOverlap(label, { x: star.x - 6, y: star.y - 6, width: 12, height: 12 }));
          }
        }
        previous = labels;
      }
    }
  }
  if (layoutMode === 'desktop') abrahamDesktopCount = abraham.placements.length;
  if (compact) {
    assert.ok(abraham.bounds.maxX - abraham.bounds.minX <= 400, 'Compact Abraham family must fit narrow mobile width');
  }
  const stops = sceneStops(l0, null, abraham, null);
  const kin = (id, key) => stops[relativeStop(stops, relations, id, key)]?.person.id;
  assert.equal(kin('jacob', 'ArrowRight'), 'esau');
  assert.equal(kin('esau', 'ArrowLeft'), 'jacob');
  assert.equal(kin('isaac', 'ArrowDown'), 'jacob');
  assert.ok(['isaac', 'rebekah'].includes(kin('jacob', 'ArrowUp')));
  assert.equal(kin('isaac', 'ArrowRight'), undefined, 'spouses are not siblings');
  assert.equal(relativeStop(stops, [], 'isaac', 'ArrowDown'), -1);
  assertStops(sceneStops(l0, null, abraham, null), abraham.placements);
  const abrahamBoxes = abraham.placements.map(p => ({ id: p.person.id, x: p.x, y: p.y, width: p.w, height: p.h }));
  for (let i = 0; i < abrahamBoxes.length; i++) {
    for (let j = i + 1; j < abrahamBoxes.length; j++) {
      assert.equal(
        boxesOverlap(abrahamBoxes[i], abrahamBoxes[j]),
        false,
        `Abraham family overlap between ${abrahamBoxes[i].id} and ${abrahamBoxes[j].id} (mode=${layoutMode})`,
      );
    }
  }
  // Verify zero crossing overlaps among interactive relation hit badges
  const badgeBoxes = [
    ...abraham.spousePairs.filter(p => p.relation).map(p => ({ id: `spouse:${p.id}`, x: p.badgeX - 10, y: p.badgeY - 10, width: 20, height: 20 })),
    ...abraham.parentEdges.filter(e => e.relation && (e.to.tier < 4 || compact)).map(e => ({ id: `parent:${e.id}`, x: e.badgeX - 9, y: e.badgeY - 9, width: 18, height: 18 })),
  ];
  for (let i = 0; i < badgeBoxes.length; i++) {
    for (let j = i + 1; j < badgeBoxes.length; j++) {
      assert.equal(
        boxesOverlap(badgeBoxes[i], badgeBoxes[j]),
        false,
        `Abraham relation hit badge overlap between ${badgeBoxes[i].id} and ${badgeBoxes[j].id} (mode=${layoutMode})`,
      );
    }
    for (const box of abrahamBoxes) {
      assert.equal(
        boxesOverlap(badgeBoxes[i], box),
        false,
        `Abraham relation hit badge ${badgeBoxes[i].id} overlaps person card ${box.id} (mode=${layoutMode})`,
      );
    }
  }
}

// 3b. L0 Desktop Fan Leaf Non-Overlap Geometry Check (matches layoutClusterFanItems)
{
  const fanBoxes = [];
  for (const c of l0.clusters) {
    const slice = getClusterFanMembers(c, c.anchorId, 2);
    if (slice.shown.length === 0) continue;
    const dir = c.side === 'left' ? -1 : 1;
    const edgeX = c.side === 'left' ? c.x : c.x + c.w;
    const cy = c.y + c.h / 2;
    const totalSlots = slice.shown.length + (slice.remainingCount > 0 ? 1 : 0);
    const { leafW, leafH, pitch, gap } = L0_FAN_METRICS;
    const startTop = cy - ((totalSlots - 1) * pitch) / 2 - leafH / 2;
    for (let idx = 0; idx < totalSlots; idx++) {
      const lx = dir === -1 ? edgeX - gap - leafW : edgeX + gap;
      const ly = startTop + idx * pitch;
      assert.ok(lx >= l0.bounds.minX && lx + leafW <= l0.bounds.maxX, `Fan box ${c.id}[${idx}] exceeds X bounds`);
      assert.ok(ly >= l0.bounds.minY && ly + leafH <= l0.bounds.maxY, `Fan box ${c.id}[${idx}] exceeds Y bounds`);
      fanBoxes.push({ id: `fan:${c.id}:${idx}`, x: lx, y: ly, width: leafW, height: leafH });
    }
  }
  const allDesktopBoxes = [
    ...l0.anchors.map(a => ({ id: `anchor:${a.id}`, x: a.x, y: a.y, width: a.w, height: a.h })),
    ...l0.clusters.map(c => ({ id: `cluster:${c.id}`, x: c.x, y: c.y, width: c.w, height: c.h })),
    ...fanBoxes,
  ];
  for (let i = 0; i < allDesktopBoxes.length; i++) {
    for (let j = i + 1; j < allDesktopBoxes.length; j++) {
      assert.equal(
        boxesOverlap(allDesktopBoxes[i], allDesktopBoxes[j]),
        false,
        `L0 desktop fan/card overlap between ${allDesktopBoxes[i].id} and ${allDesktopBoxes[j].id}`,
      );
    }
  }
}

// 4. L1 Gospel & Branch scenes (all stage modes + lineage filtering + zero card overlaps)
const matthewCluster = l0.clusters.find(c => c.id === 'matthew-1');
const lukeCluster = l0.clusters.find(c => c.id === 'luke-3');
const davidCluster = l0.clusters.find(c => c.id === 'house-of-david');
assert.equal(buildClusterBranchScene(matthewCluster, persons).cards.length, 42);
assert.equal(buildClusterBranchScene(lukeCluster, persons).cards.length, 76);
assert.equal(davidCluster.admittedCount, 70, 'House of David must include all 70 admitted members including Cosam');
assert.equal(buildClusterBranchScene(davidCluster, persons).cards.length, 70);

for (const stageMode of ['desktop', 'portrait', 'landscape']) {
  for (const cluster of [matthewCluster, lukeCluster, davidCluster]) {
    const branch = buildClusterBranchScene(cluster, persons, stageMode, relations);
    assertStops(sceneStops(l0, null, null, branch), branch.cards);
    assert.equal(branch.cards.length, cluster.admittedCount, `${cluster.id} (${stageMode}) card count parity`);
    if (stageMode === 'portrait') {
      assert.ok(branch.bounds.maxX - branch.bounds.minX <= 400, `${cluster.id} portrait must fit narrow width`);
    }
    const boxes = branch.cards.map(c => ({ id: c.person.id, x: c.x, y: c.y, width: c.w, height: c.h }));
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        assert.equal(
          boxesOverlap(boxes[i], boxes[j]),
          false,
          `Branch card overlap in ${cluster.id} (${stageMode}): ${boxes[i].id} vs ${boxes[j].id}`,
        );
      }
    }
  }
}

const l0Cainite = resolveSpatialScene(persons, 'cainite', 'desktop');
const matthewCainite = l0Cainite.clusters.find(c => c.id === 'matthew-1');
assert.equal(buildClusterBranchScene(matthewCainite, persons, 'desktop', relations).cards.length, 0,
  'Matthew 1 under cainite filter must honestly produce 0 cards');
assert.deepEqual(sceneStops(l0Cainite, null, null, buildClusterBranchScene(matthewCainite, persons, 'desktop', relations)), []);
const l0Neutral = resolveSpatialScene(persons, 'neutral', 'desktop');
const nationsNeutral = l0Neutral.clusters.find(c => c.id === 'nations-of-noah');
assert.ok(
  nationsNeutral.admittedCount > 0 && nationsNeutral.admittedCount < 25,
  'Nations of Noah under neutral filter must subset entries cleanly',
);
const nationsNeutralScene = buildClusterBranchScene(nationsNeutral, persons, 'desktop', relations);
assert.equal(nationsNeutralScene.cards.length, nationsNeutral.admittedCount);
const matthewNeutral = l0Neutral.clusters.find(c => c.id === 'matthew-1');
assert.equal(buildClusterBranchScene(matthewNeutral, persons, 'desktop', relations).cards.length, 0);

// Sweep complete segments, including the turns at column and row breaks.
// A route must stay out of every card's interior, even its own endpoints.
let checkedLinks = 0;
let familyLinks = 0;
let relationBadges = 0;
for (const stageMode of ['portrait', 'desktop', 'landscape']) {
  for (const filter of ['all', 'messianic', 'neutral', 'cainite']) {
    const scene = resolveSpatialScene(persons, filter, stageMode);
    for (const cluster of scene.clusters) {
      if (cluster.l1Kind === 'tribes-12') continue;
      const branch = buildClusterBranchScene(cluster, persons, stageMode, relations);
      const cards = new Map(branch.cards.map(c => [c.person.id, c]));
      const expected = branch.mode === 'gospel'
        ? branch.cards.slice(1).filter((c, i) => c.order === branch.cards[i].order + 1).length
        : branch.cards.reduce((sum, { person }) => sum + [person.father, person.mother].filter(id => cards.has(id)).length, 0)
          + relations.filter(r => r.kind === 'legal-parent' && cards.has(r.from) && cards.has(r.to)).length;
      assert.equal(branch.edges.length, expected, 'Routing must preserve the admitted connections');
      const segments = [];
      const badges = [];
      for (const edge of branch.edges) {
        const label = [stageMode, filter, cluster.id, edge.fromId, edge.toId].join(' / ');
        const from = cards.get(edge.fromId);
        const to = cards.get(edge.toId);
        assert.ok(from && to, label);
        if (branch.mode === 'gospel') {
          assert.equal(to.order, from.order + 1, label);
          assert.equal(edge.role, 'sequence', label);
          assert.equal(edge.relation, null, label);
        } else if (edge.role === 'legal') {
          assert.equal(edge.relation?.kind, 'legal-parent');
          assert.equal(edge.relation.from, edge.fromId);
          assert.equal(edge.relation.to, edge.toId);
          assert.notEqual(to.person.father, edge.fromId, label);
        } else {
          assert.equal(to.person[edge.role], edge.fromId, label);
        }
        if (branch.mode === 'grid') {
          familyLinks++;
          if (edge.relation && branch.cluster.admittedCount <= 28) {
            for (const card of cards.values()) {
              const dx = Math.max(0, card.x - edge.badgeX, edge.badgeX - card.x - card.w);
              const dy = Math.max(0, card.y - edge.badgeY, edge.badgeY - card.y - card.h);
              assert.ok(Math.hypot(dx, dy) >= 10, label + ' badge covers ' + card.person.id);
            }
            assert.ok(badges.every(b => Math.hypot(b.badgeX - edge.badgeX, b.badgeY - edge.badgeY) >= 20),
              label + ' covers another relation badge');
            badges.push(edge);
            relationBadges++;
          }
        }
        assert.match(edge.path, /^M -?[\d.]+ -?[\d.]+( L -?[\d.]+ -?[\d.]+)+$/, label);
        const points = edge.path.slice(2).split(' L ').map(pair => pair.split(' ').map(Number));
        const onCard = ([x, y], c) => x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h;
        assert.ok(onCard(points[0], from) && onCard(points.at(-1), to), label);
        for (let i = 1; i < points.length; i++) {
          const [x, y] = points[i - 1];
          const [u, v] = points[i];
          assert.ok(x === u || y === v, label);
          // Compare the rendered paths, independently of the routing algorithm.
          // Reusing the same trunk for siblings is fine. A different parent
          // sharing that trunk creates an apparent family that does not exist.
          if (branch.mode === 'grid' && (x !== u || y !== v)) {
            const vertical = x === u;
            const fixed = vertical ? x : y;
            const start = vertical ? Math.min(y, v) : Math.min(x, u);
            const end = vertical ? Math.max(y, v) : Math.max(x, u);
            const collision = segments.find(s => s.parent !== edge.fromId && s.vertical === vertical &&
              Math.abs(s.fixed - fixed) < 4 && start < s.end && s.start < end);
            assert.ok(!collision, label + ' shares a segment with ' + collision?.parent);
            segments.push({ vertical, fixed, start, end, parent: edge.fromId });
          }
          for (const c of branch.cards) {
            const inside = Math.max(x, u) > c.x && Math.min(x, u) < c.x + c.w &&
              Math.max(y, v) > c.y && Math.min(y, v) < c.y + c.h;
            assert.equal(inside, false, label + ' crosses ' + c.person.id);
          }
        }
        checkedLinks++;
      }
    }
  }
}

// 5. Camera-preserving L0 -> L1 -> L2 -> Back -> Back state machine
const camL0 = { x: 420, y: 80, zoom: 0.58 };
const camL1 = { x: 510, y: 340, zoom: 0.78 };
let state = createInitialSpatialState();
state = pushClusterNav(state, 'tribes-12', camL0);
assert.equal(state.level, 'l1');
assert.equal(state.clusterId, 'tribes-12');
state = pushPersonNav(state, 'judah', camL1);
assert.equal(state.level, 'l2');
assert.equal(state.activePersonId, 'judah');
assert.equal(state.clusterId, 'tribes-12');

const backToL1 = popSpatialBack(state);
assert.equal(backToL1.next.level, 'l1');
assert.equal(backToL1.next.clusterId, 'tribes-12');
assert.deepEqual(backToL1.restoredCamera, camL1);

const backToL0 = popSpatialBack(backToL1.next);
assert.equal(backToL0.next.level, 'l0');
assert.equal(backToL0.next.clusterId, null);
assert.deepEqual(backToL0.restoredCamera, camL0);

assert.equal(resolveBranchExtent('abraham-descendants', 'full'), 'full');
assert.equal(resolveBranchExtent('abraham-descendants', 'unknown'), undefined);
assert.equal(resolveBranchExtent('tribes-12', 'full'), undefined);
const familyCluster = l0.clusters.find(c => c.id === 'abraham-descendants');
const extended = buildClusterBranchScene(familyCluster, persons, 'portrait', relations);
assert.equal(extended.cards.length, 102);
assert.equal(extended.edges.length, 105);
assertStops(sceneStops(l0, null, null, extended), extended.cards);
assert.equal(extended.edges.find(e => e.toId === 'mary' && e.fromId === 'heli_lk')?.relation?.evidence.confidence, 'disputed');
assert.equal(extended.edges.find(e => e.toId === 'jesus' && e.fromId === 'joseph_nt')?.role, 'legal');
const branchNav = { ...pushClusterNav(createInitialSpatialState(), familyCluster.id, camL0), extent: 'full' };
const branchPerson = pushPersonNav(branchNav, 'jesus', camL1);
assert.equal(branchPerson.extent, 'full');
assert.equal(popSpatialBack(branchPerson).next.extent, 'full');
assert.equal(popSpatialBack(branchNav).next.extent, undefined);
assert.equal(pushClusterNav(branchNav, 'tribes-12', camL1).extent, undefined);

const deepLink = spatialEntryFromUrl(new URLSearchParams('cluster=abraham-family&extent=full'), 'mary');
const toFamily = popSpatialBack(deepLink);
assert.equal(toFamily.next.level, 'l1');
assert.equal(toFamily.next.clusterId, 'abraham-descendants');
assert.equal(toFamily.next.extent, 'full');
assert.equal(toFamily.restoredCamera, null, 'Direct links have no recorded camera');
const toOverview = popSpatialBack(toFamily.next);
assert.deepEqual(toOverview.next.history, []);
assert.equal(toOverview.next.level, 'l0');
assert.equal(toOverview.restoredCamera, null);
assert.equal(popSpatialBack(spatialEntryFromUrl(new URLSearchParams(), 'jacob')).restoredCamera, null);

const summary = {
  status: 'genealogy-spatial-contract-ok',
  checkedLinks,
  familyLinks,
  relationBadges,
  anchors: l0.anchors.length,
  clusters: l0.clusters.length,
  clusteredPersons: clusteredIds.size,
  outsidePersons: outsideIds.size,
  tribes12Sons: 12,
  abrahamPlacements: abrahamDesktopCount,
};
return summary;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  console.log(JSON.stringify(assertGenealogySpatialContract(), null, 2));
}
