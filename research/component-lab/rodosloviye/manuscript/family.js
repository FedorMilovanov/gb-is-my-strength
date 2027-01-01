import { clamp, key } from './map.js';

// Local plate, in CSS pixels at the resting zoom. Only direct relations of
// the selected person can enter. The same label buttons serve both scales.
export const familyZoom = 2.6;
// Genesis 35:23–26 is already in the folio. The last two women have
// textual mentions only. No person, parent edge or review state is created.
export const mothers = [
  { id: 'leah', name: 'Лия', genitive: 'Лии', ref: 'GEN.35.23' },
  { id: 'rachel', name: 'Рахиль', genitive: 'Рахили', ref: 'GEN.35.24' },
  { name: 'Валла', genitive: 'Валлы', ref: 'GEN.35.25', mentions: ['dan', 'naphtali'] },
  { name: 'Зелфа', genitive: 'Зелфы', ref: 'GEN.35.26', mentions: ['gad', 'asher'] },
];
export function motherOf(book, id) {
  return mothers.find((row) => (row.id ? book[id].mother === row.id : row.mentions.includes(id)));
}
export function openFamily({
  id,
  kin,
  graph,
  book,
  left,
  top,
  width: W,
  height: H,
  measure,
  short,
  role,
  order,
}) {
  const links = kin.map(({ id: other, e }) => ({
    id: other,
    e,
    role: role(e, other),
    gold: graph.joins.has(key(e.from, e.to)),
    kind: e.kind === 'spouse' ? 'spouse' : e.from === id ? 'child' : 'parent',
  }));
  const children = links.filter((x) => x.kind === 'child');
  if (children.length < 3 || W < 274 || H < 234) return null;
  const parents = links.filter((x) => x.kind === 'parent').sort((a, b) => Number(b.gold) - Number(a.gold));
  const companions = links.filter((x) => x.kind === 'spouse');
  children.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  const middle =
    children.find((x) => x.gold) || (children.length % 2 ? children[Math.floor(children.length / 2)] : null);
  const wings = children.filter((x) => x !== middle);
  if (id === 'jacob') {
    for (const child of children) {
      const mother = motherOf(book, child.id);
      if (mother) child.role = 'Сын ' + mother.genitive;
    }
    wings.sort((a, b) => Number(book[b.id].mother === 'leah') - Number(book[a.id].mother === 'leah'));
  }
  // Retain order on the two sides. Do not treat a spouse as a parent of
  // nearby children. Each stroke starts at the person actually selected.
  const sides = [wings.slice(0, Math.floor(wings.length / 2)), wings.slice(Math.floor(wings.length / 2))];
  const rows = sides[1].length,
    dense = rows > 4;
  const unit = Math.min(W / 386, H / 432);
  const text = clamp(Math.round(unit * 20), 16, 29);
  const stepY = (H - 6) / 8;
  const axis = W / 2,
    bottom = dense ? H - 3 - stepY * 0.5 : H - Math.min(48, H * 0.083);
  const condensed = dense && stepY < 44;
  const level = dense ? 3 + stepY * 5.25 : H * (companions.length ? 0.52 : 0.585);
  const center = [left + axis, top + level];
  const labels = [],
    arms = [];
  function label(item, X, Y, size, cap, maxH, kind) {
    const who = item.id,
      main = who === id;
    let hint = item.role || '';
    if (kind === 'child' && (condensed || maxH < 38) && hint.startsWith('Сын')) hint = '';
    if (!main && dense) maxH = Math.min(maxH, stepY - 5);
    if (!main && hint && maxH < 38) size = Math.min(size, 16);
    const pad = main ? clamp(W * 0.086, 23, 48) : clamp(W * 0.06, 15, 34);
    const length = () => Math.max(measure(short(who), size), hint ? measure(hint, 10, true) * 1.12 : 0) + pad;
    while (size > 14 && length() > cap) size--;
    const w = length(),
      h = Math.min(maxH, Math.ceil(size * (main ? 1.83 : 1.28) + (main ? 10 : hint ? 22 : 9)));
    const x = clamp(X, w / 2 + 6, W - w / 2 - 6),
      y = clamp(Y, h / 2 + 4, H - h / 2 - 4);
    const t = { id: who, x: x - axis, y: y - level, font: size, w, h, big: main, role: hint, kind };
    labels.push(t);
    if (!main) arms.push({ ...item, end: [t.x, t.y] });
    return t;
  }
  const main = label(
    { id },
    axis,
    level,
    clamp(Math.round(unit * 37), 24, 54),
    W * (dense ? 0.324 : 0.55),
    H * (dense ? 0.2 : 0.27),
    'focus',
  );
  const topY = dense ? 3 + stepY * 0.5 : Math.min(H * 0.13, Math.max(28, text * 1.76));
  if (middle) label(middle, axis + (dense ? -0.018 : 0.021) * W, topY, text + 1, W * 0.36, H * 0.21, 'child');
  for (const [which, items] of sides.entries()) {
    if (!items.length) continue;
    const sign = which ? 1 : -1;
    const high = rows === 1 ? H * 0.28 : rows === 2 ? H * 0.163 : topY + (dense ? 0 : H * 0.039);
    const low = rows === 1 ? high : dense ? 3 + stepY * 5.5 : level - H * 0.077;
    const step = (low - high) / Math.max(1, items.length - 1);
    const maxH = items.length === 1 ? H * 0.21 : step - 5;
    items.forEach((item, i) => {
      const u = items.length === 1 ? 0.58 : i / (items.length - 1);
      const bend = Math.sin(Math.PI * (u * 0.87 + 0.065));
      const span = 0.316 + 0.058 * bend + Math.sin((i + which) * 3.58) * 0.027;
      const X = axis + sign * W * span,
        Y = high + i * step;
      const near = Math.abs(Y - level) < main.h * 0.5 + Math.min(38, maxH * 0.5);
      const cap = near ? (W - main.w) / 2 - 15 : W * 0.307;
      label(item, X, Y, text, cap, maxH, 'child');
    });
  }
  for (const [i, t] of companions.entries()) {
    const s = i ? 1 : -1;
    label(
      t,
      axis + s * W * (dense ? 0.296 : 0.293),
      dense ? 3 + stepY * 6.5 : H * 0.706,
      text,
      W * 0.39,
      H * 0.184,
      'spouse',
    );
  }
  for (const [i, t] of parents.entries()) {
    const offset = parents.length === 1 ? (companions.length ? 0.061 : -0.018) : i ? -0.213 : 0.16;
    label(t, axis + W * offset, bottom, text, W * (parents.length === 1 ? 0.59 : 0.31), H * 0.19, 'parent');
  }
  return { id, labels, arms, center, tracks: [], unit: clamp(unit, 0.74, 1.56) };
}
