import { random, nibScale } from './ink.js';
import { clamp } from './map.js';

// A second, much finer register than the baked vellum. The pores come
// into focus as the surface moves closer. Repaint only when resized.
export function paperGrain(el) {
  const canvas = document.createElement('canvas');
  const size = 384,
    rng = random(886);
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d');
  const pixels = c.createImageData(size, size);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const q = (255 * (rng() + rng())) / 2;
    pixels.data.set([q, q * 0.94, q * 0.83, 255], i);
  }
  c.putImageData(pixels, 0, 0);
  for (let i = 0; i < 2300; i++) {
    const x = rng() * size,
      y = rng() * size;
    c.strokeStyle = rng() > 0.57 ? '#fffddf77' : '#250d075a';
    c.lineWidth = 0.21 + rng() * 0.91;
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x + rng() * 5, y - 3, x + rng() ** 4 * 17, y - 5 * rng());
    c.stroke();
  }
  el.style.backgroundImage = 'url(' + canvas.toDataURL() + ')';
  return (x, y, z, night) => {
    const k = z ** 0.28;
    el.style.backgroundPosition = x / k + 'px ' + y / k + 'px';
    el.style.backgroundSize = Math.round(263 * k) + 'px';
    el.style.opacity = String((night ? 0.22 : 0.18) + 0.1 * clamp(Math.log2(z) / 3));
  };
}
// A dry-ink impression, just large enough to lead the eye to a hidden name.
// Stamp once at high resolution, then re-use across frames.
const cache = new Map();
function impression(night, index) {
  const rng = random(1417 + index * 540);
  const c = document.createElement('canvas');
  c.width = c.height = 72;
  const g = c.getContext('2d');
  g.translate(36, 36);
  // The missing name sits at the midrib of a tapered terminal leaf.
  // Shallow veins and an ochre edge survive the transition into macro view.
  const tip = 27 + 4 * rng(),
    bend = rng() * 12 - 6,
    base = -26;
  const mid = (t) => Math.sin(t * Math.PI) * bend;
  const point = (t, side) => [
    base + (tip - base) * t,
    mid(t) + side * 13 * Math.sin(t * Math.PI) ** 0.86 * (1.18 - 0.48 * t),
  ];
  const colors = night ? ['#7d471f', '#efbd6e', '#ad6c2a'] : ['#321c0c', '#956736', '#46280f'];
  for (const side of [-1, 1]) {
    g.beginPath();
    for (let i = 0; i <= 24; i++) g.lineTo(...point(i / 24, side));
    for (let i = 24; i >= 0; i--) g.lineTo(...point(i / 24, 0));
    const shade = g.createLinearGradient(-24, 0, 23, side * 11);
    shade.addColorStop(0, colors[0]);
    shade.addColorStop(0.58, colors[side > 0 ? 2 : 1]);
    shade.addColorStop(1, colors[0]);
    g.fillStyle = shade;
    g.fill();
    g.lineWidth = 1.5;
    g.strokeStyle = night ? '#ffd687' : '#381808';
    g.stroke();
    for (let j = 0; j < 21; j++) {
      const t = rng() * 0.82;
      g.beginPath();
      g.moveTo(...point(t, 0));
      g.quadraticCurveTo(...point(t + 0.13, side * 0.56), ...point(t + 0.17, side));
      g.strokeStyle = j % 3 === 0 ? '#faca80a1' : '#190e0788';
      g.lineWidth = 0.85;
      g.stroke();
    }
  }
  g.beginPath();
  g.moveTo(-34, 0);
  for (let i = 0; i <= 26; i++) g.lineTo(...point(i / 26, 0));
  g.lineWidth = 1.7;
  g.strokeStyle = night ? '#ffeb95' : '#f0b451';
  g.stroke();
  return c;
}
export function daub(ctx, x, y, r, id, night, on, angle = 0) {
  if (on) {
    ctx.beginPath();
    ctx.arc(x, y, r * 0.79, 0, Math.PI * 2);
    ctx.fillStyle = night ? '#ffd991' : '#491e07';
    ctx.fill();
    return;
  }
  const i = (id.charCodeAt(1) + id.length) % 11;
  const k = 11 * Number(night) + i;
  if (!cache.has(k)) cache.set(k, impression(night, i));
  const w = r * (1.73 + 0.16 * (i % 4));
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  if (i % 3 !== 0) {
    // A small pair of lateral blades, always meeting the same petiole.
    const flip = i % 2 === 0 ? 1 : -1;
    ctx.save();
    ctx.translate(-0.78 * w, 0);
    ctx.rotate(0.67 * flip);
    ctx.drawImage(cache.get(k), -0.11 * w, -0.72 * w, w * 1.44, w * 1.44);
    ctx.rotate(-1.48 * flip);
    ctx.drawImage(cache.get(k), -0.13 * w, -0.57 * w, w * 1.14, w * 1.14);
    ctx.restore();
  }
  ctx.drawImage(cache.get(k), -w, -w, w * 2, w * 2);
  ctx.restore();
}

function pool(ctx, x, y, w, h, angle, alpha) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(w, h);
  ctx.globalAlpha = alpha;
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, '#ffffbf');
  g.addColorStop(0.083, '#ffec76da');
  g.addColorStop(0.24, '#ffac29a1');
  g.addColorStop(0.58, '#ff820c36');
  g.addColorStop(1, '#ff6a0600');
  ctx.fillStyle = g;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

export function spots(ctx, m, chosen, { W, H, x, y, zoom, z, night }) {
  ctx.globalCompositeOperation = 'lighter';
  const reach = zoom * nibScale(z);
  // Distance on paper, not the number of segments used by tessellation,
  // controls the glints. Avoid blooming a whole row of close-set names.
  for (const track of m.tracks) {
    const main = track.pen === 'root';
    let arc = 0,
      next = 9;
    for (let j = 1; j < track.line.length; j++) {
      const [a, b] = track.line[j],
        p = track.line[j - 1];
      arc += Math.hypot(a - p[0], b - p[1]);
      if (arc < next) continue;
      const q = Math.cos(arc * 0.091 + track.weight) ** 6;
      next = arc + 9 + q * 12;
      const px = x + zoom * a,
        py = y + zoom * b;
      const w = reach * (main ? 35 : 21);
      if (px < -w || py < -w || px > W + w || py > H + w) continue;
      const theta = Math.atan2(b - p[1], a - p[0]);
      pool(ctx, px, py, w * 1.22, w * 0.74, theta, (night ? 0.15 : 0.098) + 0.44 * q);
      if (q > 0.37) {
        // The core streak follows the tangent. The brightest sparks only
        // appear when there is room to see leaf inclusions.
        pool(ctx, px, py, w * 0.62, w * 0.108, theta, q * 0.77);
        const seed = random(j * 39 + track.weight);
        const size = clamp(Math.log2(z) * 0.5, 0.15, 1);
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(theta);
        for (let n = 0; n < 31; n++) {
          const a = (seed() - 0.5) * w * 1.55,
            b = (seed() - 0.5) * w * (main ? 1.56 : 1);
          const d = (0.3 + seed() ** 4 * 1.13) * size;
          ctx.fillStyle = n % 4 ? '#ffcb59' : '#fffecc';
          ctx.globalAlpha = 0.22 + seed() * 0.72;
          ctx.fillRect(a, b, 1.6 * d, d);
        }
        ctx.restore();
      }
    }
  }
  const a = chosen.get('adam');
  if (a?.big && m.source) {
    for (let i = 3; i < m.source.length - 1; i += 7) {
      const u = m.source[i],
        px = x + zoom * u[0],
        py = y + zoom * u[1];
      if (px < 0 || py > H) continue;
      const r = reach * (28 + 21 * Math.sin(i / 15) ** 2);
      pool(ctx, px, py, r, r * 0.75, 0, 0.29);
    }
  }
  // Specular contact where the moving gold touches a bezel.
  for (const t of m.tracks) {
    for (const end of [0, 1]) {
      const id = end ? t.ids.at(-1) : t.ids[0];
      const q = chosen.get(id);
      if (!q?.big || q.lead) continue;
      const points = t.line;
      contact(ctx, q, points, end, x, y, zoom);
    }
  }
  ctx.globalCompositeOperation = 'source-over';
}

// The selected branch reflects light into the same bezel as the main axis.
// Only illuminate the points where an actual relation meets the name.
export function glints(ctx, family, q) {
  if (!q || q.guide || q.lead) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const axial = family.filter((r) => r.axis);
  for (const r of axial.length ? axial : family.slice(0, 2)) contact(ctx, q, r.points, r.b === q.id, 0, 0, 1);
  ctx.restore();
}
function contact(ctx, q, points, end, x, y, zoom) {
  let prev = null;
  for (let i = 0; i < points.length; i++) {
    const p = points[end ? points.length - 1 - i : i],
      px = x + p[0] * zoom,
      py = y + p[1] * zoom;
    const d = Math.hypot(((px - q.x) * 2) / q.w, ((py - q.y) * 2) / q.h);
    if (d >= 0.99 && prev) {
      const a = Math.atan2(py - prev[1], px - prev[0]);
      const r = clamp(q.h * 0.67, 20, 69);
      const u = (0.99 - prev[2]) / (d - prev[2]);
      const cx = prev[0] + u * (px - prev[0]),
        cy = prev[1] + u * (py - prev[1]);
      pool(ctx, cx, cy, r * 1.36, r * 0.92, a, 0.68);
      pool(ctx, cx, cy, r * 0.83, r * 0.19, a, 1);
      break;
    }
    prev = [px, py, d];
  }
}
