#!/usr/bin/env node
/**
 * Overview projection contract for the story anchors at detail level 0.
 *
 * The five anchors keep a fixed 44px card on screen. Their dagre ranks are
 * editorially uneven (nine generations to Noah, fourteen to David), so on a short
 * map the fitted camera pulls the cards together until they overlap. The compact
 * overview rhythm is the remedy; this contract pins when it must switch on, what
 * it must guarantee, and — just as important — which shipped layouts it must
 * leave alone.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { adaptPublishableGenealogy } from '../src/components/genealogy/publishableAdapter.mjs';
import { buildLayout } from '../src/components/genealogy/layout.ts';
import {
  OVERVIEW_ANCHOR_GAP,
  centerOf,
  compactOverviewLayout,
  fitGenealogyView,
  overviewIds,
  overviewNeedsCompactLayout,
} from '../src/components/genealogy/semanticGraph.ts';
import { NODE_H, NODE_W } from '../src/components/genealogy/theme.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJson = relative => JSON.parse(fs.readFileSync(path.join(ROOT, relative), 'utf8'));
const assert = (condition, message) => { if (!condition) throw new Error(message); };

const persons = adaptPublishableGenealogy({
  persons: readJson('data/genealogy/v2/publishable/persons.json'),
  relations: readJson('data/genealogy/v2/publishable/relations.json'),
});
const { nodes } = buildLayout(persons, { showGolden: true, showLineage: 'all' });
const anchors = overviewIds(nodes);

assert([...anchors].sort().join(',') === 'abram,adam,david,jesus,noah',
  `Overview anchors drifted from the editorial story set: ${[...anchors].join(',')}`);

/** Screen gaps between adjacent anchors once the camera is fitted to `positions`. */
const fittedGaps = (ids, positions, width, height) => {
  const ordered = nodes.filter(node => ids.has(node.id))
    .sort((a, b) => centerOf(a).y - centerOf(b).y || a.id.localeCompare(b.id));
  const fitted = fitGenealogyView(ordered.map(node => {
    const spot = positions?.get(node.id);
    return spot ? { ...node, position: { x: spot.x - NODE_W / 2, y: spot.y - NODE_H / 2 } } : node;
  }), width, height);
  const gaps = [];
  for (let i = 1; i < ordered.length; i++) {
    const a = (positions?.get(ordered[i - 1].id)) ?? centerOf(ordered[i - 1]);
    const b = (positions?.get(ordered[i].id)) ?? centerOf(ordered[i]);
    gaps.push((b.y - a.y) * fitted.zoom);
  }
  return gaps;
};

// The shipped map sizes of the viewports the browser contract runs.
const SHIPPED = [
  { name: '844x390 landscape', width: 844, height: 280, compact: true },
  { name: '320x760 phone', width: 320, height: 444, compact: false },
  { name: '1024x768 tablet landscape', width: 1024, height: 463, compact: false },
  { name: '390x844 phone', width: 390, height: 528, compact: false },
  { name: '1440x1000 desktop', width: 1440, height: 695, compact: false },
];

const report = [];
for (const viewport of SHIPPED) {
  const natural = fittedGaps(anchors, null, viewport.width, viewport.height);
  const needsCompact = overviewNeedsCompactLayout(nodes, anchors, viewport.width, viewport.height);
  assert(needsCompact === viewport.compact,
    `${viewport.name}: compact overview ${viewport.compact ? 'did not switch on' : 'switched on unexpectedly'} `
    + `(natural gaps ${natural.map(gap => Math.round(gap)).join('/')}px)`);

  if (!needsCompact) {
    // Shipped layouts that already separate the anchors must stay untouched.
    assert(Math.min(...natural) >= OVERVIEW_ANCHOR_GAP,
      `${viewport.name}: anchors overlap although the compact overview stayed off`);
    report.push({ viewport: viewport.name, compact: false, minGap: Math.round(Math.min(...natural)) });
    continue;
  }

  const positions = compactOverviewLayout(nodes, anchors, viewport.height);
  const compact = fittedGaps(anchors, positions, viewport.width, viewport.height);
  assert(Math.min(...compact) >= OVERVIEW_ANCHOR_GAP,
    `${viewport.name}: compact overview still overlaps: ${compact.map(gap => Math.round(gap)).join('/')}px`);

  // Order is editorial and must survive the re-projection.
  const naturalOrder = nodes.filter(node => anchors.has(node.id))
    .sort((a, b) => centerOf(a).y - centerOf(b).y).map(node => node.id);
  const compactOrder = nodes.filter(node => anchors.has(node.id))
    .sort((a, b) => positions.get(a.id).y - positions.get(b.id).y).map(node => node.id);
  assert(compactOrder.join(',') === naturalOrder.join(','),
    `${viewport.name}: compact overview reordered the story anchors`);

  report.push({
    viewport: viewport.name,
    compact: true,
    naturalMinGap: Math.round(Math.min(...natural)),
    compactMinGap: Math.round(Math.min(...compact)),
  });
}

// Even distribution: on a map tall enough to hold the cards, the compact rhythm
// must use all of the available height — (map - camera reserve) / gaps.
const CARD_COUNT = anchors.size;
for (let height = 280; height <= 700; height += 20) {
  const available = height - 64;
  if (available < OVERVIEW_ANCHOR_GAP * (CARD_COUNT - 1)) continue;
  const positions = compactOverviewLayout(nodes, anchors, height);
  const gaps = fittedGaps(anchors, positions, 844, height);
  const expected = available / (CARD_COUNT - 1);
  assert(gaps.every(gap => Math.abs(gap - expected) < 0.5),
    `map ${height}px: compact overview wasted available height `
    + `(gaps ${gaps.map(gap => Math.round(gap)).join('/')}, expected ${expected.toFixed(1)})`);
}

// Degenerate inputs must stay inert rather than throw.
assert(overviewNeedsCompactLayout(nodes, new Set(), 844, 280) === false,
  'Compact overview switched on without anchors');
assert(compactOverviewLayout(nodes, new Set(), 280).size === 0,
  'Compact overview invented positions without anchors');
const single = new Set(['adam']);
assert(overviewNeedsCompactLayout(nodes, single, 844, 280) === false,
  'Compact overview switched on for a single anchor');
assert(compactOverviewLayout(nodes, single, 280).size === 1,
  'Compact overview lost the only anchor');

console.log(JSON.stringify({
  status: 'genealogy-overview-projection-ok',
  anchors: [...anchors].sort(),
  anchorGapPx: OVERVIEW_ANCHOR_GAP,
  viewports: report,
}, null, 2));
