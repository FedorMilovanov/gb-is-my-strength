// Compare the projected genealogy with the book actually supplied at build time.
import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { cartography, dist, spread, key, stars } from './map.js';
import { mothers, motherOf, openFamily } from './family.js';
import { geometry, nibScale } from './ink.js';
function payload(path) {
  const src = readFileSync(path, 'utf8');
  const raw = src.match(/<script id="book" type="application\/json">([\s\S]*?)<\/script>/);
  assert(raw, 'Missing folio payload in ' + path);
  return raw[1];
}
const [source, preview] = process.argv.slice(2);
const input = payload(source);
assert.equal(payload(preview), input, 'The preview must not modify the source');
const data = JSON.parse(input);
const { book, edges } = data;
const ids = Object.keys(book);
assert([154, 155].includes(ids.length));
assert.equal(edges.length, ids.length + 27);
data.conflict = (e) => !book.nahor_haran && e.from === 'nahor_serug' && e.to === 'bethuel';
// The two text-only notices must never augment the relationship graph.
const sons = edges.filter((e) => e.from === 'jacob' && e.kind === 'parent').map((e) => e.to);
assert.equal(sons.length, 12);
assert.deepEqual(
  mothers.map((m) => sons.filter((id) => motherOf(book, id) === m).length),
  [6, 2, 2, 2],
);
for (const id of sons) {
  const mother = motherOf(book, id);
  const verse = data.sources.passages[mother.ref];
  assert(verse[1].includes(book[id].name.ru.split(' (')[0]), 'Check maternal passage for ' + id);
  if (mother.id) assert(edges.some((e) => e.from === mother.id && e.to === id && e.role === 'mother'));
  else assert(!book[id].mother);
}
const status = edges.filter((e) => e.evidence.refsStatus === 'editorially-reviewed').length;
for (const shape of [
  [true, 1],
  [false, 1],
  [false, 1.56],
]) {
  const layout = cartography(data, ...shape);
  const strokes = geometry(layout);
  for (const id of ids) {
    const kin = edges
      .filter((e) => e.from === id || e.to === id)
      .map((e) => ({ e, id: e.from === id ? e.to : e.from }));
    const sheet = openFamily({
      id,
      kin,
      book,
      graph: layout,
      left: 0,
      top: 50,
      width: shape[0] ? 320 : 750,
      height: shape[0] ? 312 : 620,
      measure: (t, n) => t.length * n * 0.58,
      short: (k) => book[k].name.ru,
      role: () => '',
      order: sons,
    });
    if (!sheet) continue;
    assert.deepEqual(sheet.labels.map((n) => n.id).sort(), [id, ...kin.map((k) => k.id)].sort());
    assert(geometry(sheet).every((s) => s.list.every((n) => n.width > 0 && n.a.every(Number.isFinite))));
    for (const arm of sheet.arms) {
      // The guide belongs exclusively to the outer portion of this arm.
      assert(arm.start >= 0 && arm.start < arm.line.length - 1);
      if (arm.start > 0) {
        const fork = arm.line[arm.start];
        assert(sheet.arms.some((other) => other !== arm && other.line.some((p) => dist(p, fork) < 1e-5)));
        assert(!sheet.arms.some((other) => dist(other.end, fork) < 0.001));
      }
      assert(dist(arm.line[0], [0, 0]) < 0.001 && dist(arm.line.at(-1), arm.end) < 0.001);
      assert.equal(arm.gold, layout.joins.has(key(arm.e.from, arm.e.to)));
    }
  }
  const { P, joins, auxiliaries, M, L, missingJoins, spans, tracks } = layout;
  assert.deepEqual(Object.keys(P).sort(), ids.slice().sort());
  assert.equal(M[0], 'abram');
  assert.equal(L[0], 'adam');
  for (const list of [M, L]) {
    assert.equal(list.at(-1), 'jesus');
    for (let i = 1; i < list.length; i++) assert(joins.has(key(list[i - 1], list[i])));
  }
  assert.deepEqual(missingJoins.slice().sort(), ['cainan_2>shelah', 'heli_lk>joseph_nt']);
  const rendered = new Set([...joins].filter((x) => !missingJoins.includes(x)));
  for (const link of auxiliaries) {
    assert(!rendered.has(link.k));
    rendered.add(link.k);
    if (link.qualified) assert.equal(link.line, undefined);
    else {
      assert(dist(link.line[0], P[link.a].p) < 1e-5);
      assert(dist(link.line.at(-1), P[link.b].p) < 1e-5);
    }
  }
  assert.deepEqual(rendered, new Set(edges.map((e) => key(e.from, e.to))));
  assert.equal(rendered.size, edges.length);
  assert.deepEqual(
    spans.map((x) => [x.from, x.to]),
    [...stars.slice(1).map((id, i) => [stars[i], id]), ['david', 'jesus']],
  );
  for (const z of [1, 1.42, 2, 2.9, 11, 42]) {
    assert(Number.isFinite(nibScale(z)) && nibScale(z) > 0);
    const points = ids.map((id) => layout.locate(id, spread(z)));
    assert(points.flat().every(Number.isFinite));
    for (let i = 0; i < points.length; i++) {
      for (let j = 0; j < i; j++) assert(dist(points[i], points[j]) > 0.001, ids[i] + ' vs ' + ids[j]);
    }
  }
  for (const r of tracks) {
    // No folded names can swap places or detach from either Gospel.
    for (const t of [0, 0.16, 0.35, 0.7, 1]) {
      let last = -1;
      r.ids.forEach((id, i) => {
        const u = r.at(i, t);
        assert(u > last && u >= 0 && u <= 1);
        last = u;
        const j = u * (r.line.length - 1),
          k = Math.min(Math.floor(j), r.line.length - 2);
        const point = r.line[k].map((x, axis) => x + (j - k) * (r.line[k + 1][axis] - x));
        assert(dist(point, layout.locate(id, t)) < 0.32, 'Detached ' + id);
      });
    }
    assert(dist(r.line[0], P[r.ids[0]].p) < 1e-4);
    assert(dist(r.line.at(-1), P[r.ids.at(-1)].p) < 1e-4);
  }
  for (const stroke of strokes)
    for (const t of stroke.list) {
      assert(t.width > 0 && [...t.a, ...t.f, ...t.o, ...t.tangent, t.width, t.u].every(Number.isFinite));
    }
}
console.log('Verified source identity, list order, folds and geometry.', {
  people: ids.length,
  edges: edges.length,
  reviewed: status,
  pending: edges.length - status,
});
