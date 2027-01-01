import { dist, ease, spread } from './map.js';
import { random, nibScale } from './ink.js';

// Original engraved olive sprigs. The ornaments stay on the ink, have
// pointed ends, and never take part in name placement or hit testing.
// Cache an impression at a larger resolution than the deepest zoom uses.
const plates = new Map();
function cut(index, night) {
  const key = index + (night ? 16 : 0);
  if (plates.has(key)) return plates.get(key);
  const c = document.createElement('canvas');
  c.width = 396;
  c.height = 324;
  const g = c.getContext('2d');
  const rng = random(3271 + index * 257993);
  g.scale(3, 3);
  g.translate(7, 54);
  const ink = night ? '#deab59' : '#432510';
  const paint = night
    ? [
        ['#6e471e', '#ebbd66', '#42240e'],
        ['#492912', '#ce9035', '#5f390b'],
        ['#705628', '#e7c582', '#3b2917'],
      ]
    : [
        ['#3c3517', '#ad8a3c', '#39200c'],
        ['#5b340d', '#e2ad4e', '#552a0a'],
        ['#39321d', '#8e8045', '#362916'],
      ];
  const foil = night ? '#ffeb9d' : '#ffc858';
  // The pointed end, central vein and oblique cuts all follow the
  // same arched midrib. Alternate the burnished and shaded faces.
  function blade(x, y, angle, length, width, tone) {
    g.save();
    g.translate(x, y);
    g.rotate(angle);
    g.scale(length / 60, width / 13);
    const bend = rng() * 15 - 7;
    const crest = rng() * 0.22 + 0.38;
    const edge = (t, side) => {
      const u = Math.sin(t * Math.PI);
      const rib = bend * u + 1.65 * Math.sin(t * 5.5) * u;
      const d = (side > 0 ? 5.7 : 7.3) * u ** 0.93 * (1 + (crest - 0.5) * 3 * (2 * t - 1));
      return [t * 60, rib + side * d];
    };
    const colors = paint[tone];
    for (const side of [-1, 1]) {
      g.beginPath();
      for (let j = 0; j <= 32; j++) g.lineTo(...edge(j / 32, side));
      for (let j = 32; j >= 0; j--) g.lineTo(...edge(j / 32, 0));
      g.closePath();
      const wash = g.createLinearGradient(0, 0, 55, side * 3);
      wash.addColorStop(0, colors[2]);
      wash.addColorStop(0.35, colors[side > 0 ? 0 : 1]);
      wash.addColorStop(0.69, colors[side > 0 ? 2 : 0]);
      wash.addColorStop(1, colors[1]);
      g.fillStyle = wash;
      g.fill();
      g.lineWidth = 0.71;
      g.strokeStyle = night ? '#cf9447' : '#361f0b';
      g.stroke();
      g.save();
      g.clip();
      for (let j = 0; j < 52; j++) {
        const t = rng() * 0.92;
        g.beginPath();
        g.moveTo(...edge(t, 0));
        g.quadraticCurveTo(...edge(t + 0.071, side * 0.52), ...edge(Math.min(t + 0.17, 1), side));
        g.strokeStyle = j % 3 === 0 ? foil : colors[1];
        g.lineWidth = rng() * 0.45 + 0.13;
        g.globalAlpha = rng() * 0.69 + 0.25;
        g.stroke();
      }
      g.restore();
    }
    g.beginPath();
    for (let i = 0; i < 32; i++) g.lineTo(...edge(i / 32, 0));
    g.strokeStyle = foil;
    g.lineWidth = 0.83;
    g.stroke();
    g.restore();
  }
  const bow = rng() * 25 - 10;
  const stem = (t) => [t * 82, Math.sin(Math.PI * t) * bow - t * 3];
  g.beginPath();
  for (let i = 0; i <= 40; i++) g.lineTo(...stem(i / 40));
  g.strokeStyle = ink;
  g.lineWidth = 2;
  g.stroke();
  g.strokeStyle = foil;
  g.lineWidth = 0.65;
  g.stroke();
  const count = 3 + (index % 4);
  for (let i = 0; i < count; i++) {
    const t = 0.095 + (0.66 * (i + 0.5 * rng())) / count;
    const s = i % 2 ? 1 : -1;
    const dir = s * (0.47 + 0.55 * rng()) + Math.cos(Math.PI * t) * 0.13;
    const length = 32 + 15 * rng() - t * 4;
    blade(...stem(t), dir, length, 8 + 6 * rng(), Math.floor(3 * rng()));
  }
  blade(...stem(0.77), -bow * 0.027 + 0.07, 46 + 5 * rng(), 9 + 5 * rng(), index % 3);
  plates.set(key, c);
  return c;
}

export function olives(ctx, m, chosen, { x, y, zoom, z, W, H, night, top, bottom }) {
  if (!m.sprigs?.length) return;
  const family = !!m.arms;
  const show = family ? ease((z - 0.7) / 0.28) : ease((z - 1.25) / 1.44);
  if (!show) return;
  const occupied = [];
  const pen = zoom * nibScale(z);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, top, W, H - top - bottom);
  ctx.clip();
  ctx.imageSmoothingQuality = 'high';
  for (const item of m.sprigs) {
    const { id, line } = item;
    const n = line.length - 1;
    // At intermediate zoom the non-axial names slide out from the
    // folded position. Use exactly the interpolation of the vertex shader.
    const delta = family ? 0 : 1 - spread(z);
    const at = (i) =>
      delta === 0
        ? line[i]
        : line[i].map((v, k) => v + delta * ((1 - i / n) * item.da[k] + (i / n) * item.db[k]));
    const size = dist(at(0), at(n)) * zoom;
    if (size < 55) continue;
    const seed = random([...id].reduce((v, ch) => (v * 31 + ch.charCodeAt(0)) | 0, 452));
    const side = seed() < 0.5 ? 1 : -1;
    const slots = [0.39 + 0.16 * seed(), 0.65 + 0.11 * seed(), 0.22 + 0.08 * seed(), 0.86];
    for (let j = 0; j < slots.length; j++) {
      const sign = j % 2 ? -side : side;
      const index = Math.floor(seed() * 12);
      const angle = sign * (0.48 + seed() * 0.63);
      const length = (family ? 58 * m.unit : 26) * z ** 0.56 * (0.8 + seed() * 0.55) * (j ? 0.79 : 1);
      const a = show * ease((size - 52 - j * 103) / 72);
      if (!a) continue;
      const i = Math.round(n * slots[j]);
      const [u, v] = at(i),
        px = x + zoom * u,
        py = y + zoom * v;
      const l = Math.min(138, size * 0.4, length);
      if (px < -l || px > W + l || py < -l || py > H + l) continue;
      const b = at(Math.min(i + 4, n)),
        c = at(Math.max(0, i - 4));
      const dir = angle + Math.atan2(b[1] - c[1], b[0] - c[0]);
      const cx = px + l * 0.47 * Math.cos(dir),
        cy = py + l * 0.47 * Math.sin(dir);
      // Fade a sprig into the paper as a guide or a name reaches it.
      let fade = 1;
      for (const q of chosen.values()) {
        const dx = Math.abs(cx - q.x) - q.w * 0.5,
          dy = Math.abs(cy - q.y) - q.h * 0.5;
        fade = Math.min(fade, ease(Math.max(dx, dy) / (0.37 * l)));
      }
      // A spray crossing the golden axis obscures the narrative stroke.
      // Keep that narrow band clear even when the page rotates.
      if (family) {
        for (const track of m.tracks) {
          for (let k = 0; k < track.line.length; k += 5) {
            const q = track.line[k];
            const d = Math.hypot(cx - x - zoom * q[0], cy - y - zoom * q[1]);
            fade = Math.min(fade, ease((d - 0.28 * track.weight * pen) / (0.32 * l)));
          }
        }
      }
      if (family && fade) {
        // Do not lay a leaf over another relationship at a fork.
        for (const neighbor of m.sprigs) {
          if (neighbor === item) continue;
          for (let k = 0; k < neighbor.line.length; k += 5) {
            const q = neighbor.line[k];
            const d = Math.hypot(cx - x - zoom * q[0], cy - y - zoom * q[1]);
            fade = Math.min(fade, ease((d - 0.09 * l) / (0.23 * l)));
          }
        }
      }
      if (!fade || occupied.some(([a, b, r]) => Math.hypot(cx - a, cy - b) < (r + l) * 0.34)) continue;
      occupied.push([cx, cy, l]);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(dir);
      ctx.globalAlpha = fade * a * (night ? 0.89 : 0.96);
      const k = l / 115;
      ctx.drawImage(cut(index, night), -7 * k, -54 * k, 132 * k, 108 * k);
      ctx.restore();
    }
  }
  ctx.restore();
}
