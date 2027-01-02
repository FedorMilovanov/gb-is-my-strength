import { spread, mix, key } from './map.js';
import { nibScale } from './ink.js';

// The axis also contains literary adjacencies. Only links in the source
// may carry light. Project the same sampled curves that the pen uses.
export function branches(m, pts, { x, y, zoom, z }, accept) {
  const links = [];
  for (const r of m.auxiliaries) {
    const { a, b, e, line } = r;
    if (r.qualified || !line || !accept(a, b, e)) continue;
    const offsets = [a, b].map((id) => pts[id].map((q, k) => q - zoom * m.P[id].p[k]));
    const points = line.map(([u, v], i) => {
      const t = i / (line.length - 1);
      return [
        zoom * u + mix(offsets[0][0], offsets[1][0], t),
        zoom * v + mix(offsets[0][1], offsets[1][1], t),
      ];
    });
    links.push({ a, b, e, points, weight: r.faint ? 3 : 12 });
  }
  for (const r of m.tracks) {
    const t = spread(z),
      last = r.line.length - 1;
    for (let i = 1; i < r.ids.length; i++) {
      const a = r.ids[i - 1],
        b = r.ids[i],
        e = m.links.get(key(a, b));
      if (!e || e.evidence.assertion === 'editorial-harmonization' || !accept(a, b, e)) continue;
      const start = Math.floor(r.at(i - 1, t) * last) + 1,
        end = Math.ceil(r.at(i, t) * last);
      const points = [
        pts[a],
        ...r.line.slice(start, end).map(([u, v]) => [x + zoom * u, y + zoom * v]),
        pts[b],
      ];
      links.push({ a, b, e, points, weight: r.weight, axis: true });
    }
  }
  return links;
}

export function illuminate(ctx, links, { W, H, zoom, z, night }) {
  const pen = zoom * nibScale(z);
  const strokes = links.map(({ points, e, weight, axis }) => {
    const path = new Path2D();
    path.moveTo(...points[0]);
    for (let i = 1; i < points.length; i++) path.lineTo(...points[i]);
    return { path, e, points, r: Math.min(112, weight * pen * (axis ? 0.86 : 0.72)) };
  });
  // Leave the actual bark, speculars and paper grain visible through the
  // vignette. No CSS blur of letters and no framebuffer readback on touch.
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.fillStyle = night ? '#150d08b9' : '#f5ddb3a8';
  ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'destination-out';
  ctx.strokeStyle = '#000';
  for (const [w, opacity] of [
    [30, 0.12],
    [17, 0.26],
    [8, 0.48],
    [1, 0.96],
  ]) {
    ctx.globalAlpha = opacity;
    for (const { path, r } of strokes) {
      ctx.lineWidth = r + w;
      ctx.stroke(path);
    }
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  // A continuous translucent mordant and a narrower irregular highlight.
  // Status belongs with the text in the reading panel.
  for (const { path, points, e } of strokes) {
    const spouse = e.kind === 'spouse';
    const [sx, sy] = points[0],
      [tx, ty] = points.at(-1);
    ctx.strokeStyle = night ? '#ff8b1652' : '#69320aa8';
    ctx.lineWidth = spouse ? 3.5 : 4.7;
    ctx.stroke(path);
    const foil = ctx.createLinearGradient(sx, sy, tx, ty);
    for (const [at, color] of [
      [0, '#ffb32a'],
      [0.32, '#fffab7'],
      [0.49, '#ffca44'],
      [0.72, '#fff3a4'],
      [1, '#ffb122'],
    ])
      foil.addColorStop(at, color);
    ctx.strokeStyle = foil;
    ctx.lineWidth = spouse ? 1.55 : 2.23;
    ctx.stroke(path);
  }
  ctx.restore();
}
