import { dist, mix, pair } from './map.js';
export function random(seed = 4643) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}
const { sin, cos, PI } = Math,
  turn = 2 * PI;
// A long swatch of inky fibres. Its longitudinal coordinate is arc length,
// so a hairline cannot swim across a branch when the camera moves.
export function swatch(pen) {
  const leaf = document.createElement('canvas'),
    ctx = leaf.getContext('2d', { willReadFrequently: true });
  const bright = pen === 'root' || pen === 'mt' || pen === 'lk';
  const w = (leaf.width = 1024),
    h = (leaf.height = 256);
  const rng = random({ root: 230, mt: 107, lk: 309, ink: 133, thread: 842 }[pen] || 41);
  function streak(y, t, col, rough = 0.013, alpha = 1, partial = false) {
    const start = partial ? rng() * 1.13 - 0.13 : 0,
      end = partial ? Math.min(1, start + 0.025 + rng() * 0.4) : 1;
    const c = rng() * turn,
      g = rng() * turn,
      b = rng() * turn,
      k = rng() * 0.4 + 0.8;
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = col;
    ctx.lineWidth = t * h;
    ctx.beginPath();
    for (let i = 0; i <= 185; i++) {
      let u = mix(start, end, i / 185);
      const curve =
        rough *
        (sin(2 * turn * u + c) +
          0.54 * sin(4 * turn * u + g) +
          0.19 * sin(u * turn * 10 + b) +
          0.08 * sin(u * turn * 19 + c) +
          0.095 * (rng() - 0.5));
      const p =
        0.5 +
        y * (1 + 0.085 * sin(3 * turn * u + 0.32) + 0.067 * cos(2 * turn * u)) +
        k * curve +
        0.04 * sin(turn * u) +
        0.014 * cos(turn * 5 * u);
      ctx.lineTo(u * w, p * h);
    }
    ctx.stroke();
  }
  const hair = ['#190e09', '#160e08', '#1e1109', '#27160e', '#432515', '#462a18', '#231511', '#100b07'];
  for (let j = 0; j < 175; j++) {
    let x = rng() - 0.5;
    streak(
      x * 0.84,
      0.0014 + rng() ** 4 * 0.016,
      hair[j % 8],
      0.012 + rng() * 0.039,
      0.45 + rng() * 0.55,
      j % 4 === 0,
    );
  }
  for (let j = 0; j < 38; j++) streak(0.43 * (rng() - 0.5), 0.03 + rng() * 0.09, hair[j % 8], 0.02, 0.92);
  for (let j = 0; j < 320; j++) {
    let x = (rng() - 0.5) * 0.8;
    streak(
      x,
      0.00095 + rng() * 0.006,
      j % 5 === 0 ? '#ac8054' : hair[j % 8],
      0.011 + rng() * 0.024,
      0.16 + 0.77 * rng(),
      j % 3 !== 0,
    );
  }
  if (bright) {
    const l = pen === 'lk',
      size = l ? 0.62 : 1;
    for (let j = 0; j < 24; j++) streak(0, size * (0.45 - j * 0.012), l ? '#fff5b1' : '#ff9b0a', 0.003, 0.036);
    for (let j = 0; j < 92; j++) {
      let x = (rng() - 0.5) * size * 0.25;
      streak(
        x,
        0.004 + rng() * 0.026,
        ['#e5890d', '#fabe38', '#743003', '#ffebb1', '#f5a719'][j % 5],
        0.02,
        0.3 + rng() * 0.65,
      );
    }
    ctx.globalCompositeOperation = 'lighter';
    for (let j = 0; j < 58; j++) {
      const x = (rng() - 0.5) * size * 0.13;
      streak(x, 0.001 + rng() * 0.009, l ? '#cec2a5' : '#ffb825', 0.018, 0.14 + rng() * 0.54, true);
    }
    streak(0, size * 0.026, '#ffec89', 0.017, 0.94);
    streak(0, size * 0.009, '#fff8c4', 0.021, 0.98);
    for (let j = 0; j < 4800; j++) {
      let u = rng(),
        x = (rng() - 0.5) ** 3 * 2.7;
      ctx.globalAlpha = rng() * 0.78;
      ctx.fillStyle = l ? '#fcebb4' : '#ffce61';
      ctx.fillRect(u * w, (0.5 + 0.04 * sin(u * turn) + x) * h, rng() ** 5 * 6 + 1, rng() ** 3 * 1.6 + 0.7);
    }
  }
  ctx.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 12200; i++) {
    let x = rng() * w,
      y = rng() * h;
    ctx.globalAlpha = 0.07 + rng() * 0.56;
    ctx.fillStyle = rng() > 0.62 ? '#fde499' : '#2e160b';
    ctx.fillRect(x, y, rng() ** 4 * 5 + 1, rng() ** 4 * 1.4 + 0.4);
  }
  return leaf;
}
function bezier(p, n = 32) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n,
      u = 1 - t;
    pts.push(
      [0, 1].map(
        (k) => p[0][k] * u * u * u + 3 * p[1][k] * u * u * t + 3 * p[2][k] * u * t * t + p[3][k] * t * t * t,
      ),
    );
  }
  return pts;
}
const dir = (a, b) => {
  let l = dist(a, b) || 1;
  return [(a[1] - b[1]) / l, (b[0] - a[0]) / l];
};
const moved = (a, d, r) => [a[0] + d[0] * r, a[1] + d[1] * r];
function fibril(points, widths, rand, root = false) {
  const f = rand() * turn,
    g = rand() * turn,
    h = rand() * turn;
  return points.map((a, i) => {
    const u = i / (points.length - 1);
    const d = dir(points[Math.max(0, i - 1)], points[Math.min(points.length - 1, i + 1)]);
    let jitter =
      (0.117 * sin(turn * u + f) + 0.041 * sin(g + turn * u * 3) + 0.021 * sin(h + turn * u * 6)) *
      (root ? 0.37 : 1);
    return moved(a, d, Math.sin(PI * u) * widths[i] * jitter);
  });
}
function strip(points, widths, folded, pen, seed, base = null) {
  let sum = 0,
    steps = [];
  const list = points.map((a, i) => {
    const tangent = dir(points[Math.max(0, i - 1)], points[Math.min(points.length - 1, i + 1)]);
    const f = folded[i];
    if (i) sum += dist(a, points[i - 1]);
    steps.push(sum);
    // A fibre's excursion is part of the nib width, not the world position.
    const o = base ? [a[0] - base[i][0], a[1] - base[i][1]] : [0, 0];
    return { a: base ? base[i] : a, f: [f[0] - o[0], f[1] - o[1]], o, tangent, width: widths[i] };
  });
  const period = Math.max(50, Math.min(206, Math.max(...widths) * 9));
  list.forEach((v, i) => (v.u = seed + steps[i] / period));
  return { list, pen };
}
export function geometry(m) {
  const { v, P } = m,
    rng = random(59836),
    art = [];
  function write(points, widths, da, db, pen, fibres = 0) {
    const main = fibril(points, widths, rng, true);
    const getFold = (p) =>
      p.map((a, i) => {
        let u = i / (p.length - 1);
        const f = pair(da, db, u);
        return [a[0] + f[0], a[1] + f[1]];
      });
    for (let j = 0; j < fibres; j++) {
      const phase = rng() * turn,
        offset = (0.28 + 0.31 * rng()) * (j % 2 ? -1 : 1);
      const p = fibril(main, widths, rng).map((a, i) => {
        const d = dir(points[Math.max(0, i - 1)], points[Math.min(points.length - 1, i + 1)]);
        const u = i / (points.length - 1);
        return moved(a, d, widths[i] * offset * (0.23 + 0.82 * sin(u * PI) + 0.2 * sin(u * turn * 3 + phase)));
      });
      let w = 0.016 + rng() ** 2 * 0.135;
      art.push(
        strip(
          p,
          widths.map((t, i) => t * w * (1 + 0.6 * sin((8 * i) / widths.length + phase))),
          getFold(p),
          'thread',
          rng(),
          main,
        ),
      );
    }
    art.push(strip(main, widths, getFold(main), pen, rng()));
  }
  const diff = (id) => P[id].f.map((n, k) => n - P[id].p[k]);
  // Root strokes continue into the page and have no endpoints or interactive IDs.
  const a = P.adam.p;
  const tails = v
    ? [
        [
          [145, 847],
          [128, 880],
          [76, 960],
        ],
        [
          [133, 845],
          [68, 855],
          [-26, 852],
        ],
        [
          [154, 858],
          [227, 875],
          [256, 950],
        ],
        [
          [190, 837],
          [238, 811],
          [288, 920],
        ],
      ]
    : [
        [
          [99, 759],
          [74, 760],
          [-58, 922],
        ],
        [
          [100, 724],
          [10, 739],
          [-120, 733],
        ],
        [
          [182, 767],
          [220, 781],
          [314, 875],
        ],
        [
          [181, 778],
          [126, 826],
          [160, 908],
        ],
        [
          [69, 696],
          [59, 647],
          [-85, 626],
        ],
      ];
  for (let j = 0; j < tails.length; j++) {
    const p = bezier([a, ...tails[j].map(([x, y]) => [x * m.stretch, y])], 52);
    write(
      p,
      p.map((_, i) => (v ? 0.87 : 1.49) * (j === 0 ? 63 : 36) * (1 - i / 53) ** 0.88),
      [0, 0],
      [0, 0],
      j ? 'ink' : 'root',
      7,
    );
  }
  for (const r of m.auxiliaries.sort((a, b) => Number(b.faint) - Number(a.faint))) {
    if (r.qualified) continue;
    const from = P[r.a].p,
      to = P[r.b].p,
      l = dist(from, to),
      thick = !r.faint;
    const heavy = ['ham', 'japheth', 'levi', 'moses', 'aaron', 'joseph', 'nahor_haran'].includes(r.b);
    let radius = (heavy ? 26 : thick ? 16 : r.companion ? 6.6 : 4.7) * (v ? 0.65 : 1) * (0.84 + 0.32 * rng());
    const n = dir(from, to),
      amp = Math.min(l * 0.32, v ? 27 : 54);
    let s = r.b.charCodeAt(1) % 2 ? 1 : -1;
    let c1 = moved(pair(from, to, 0.29), n, s * amp * (0.55 + rng() * 0.53));
    let c2 = moved(pair(from, to, 0.66), n, -s * amp * (0.33 + rng() * 0.41));
    if (thick && (m.main.has(r.a) || ['ham', 'japheth', 'levi'].includes(r.a))) {
      if (v) {
        const s = Math.sign(to[0] - from[0]) || 1;
        c1 = [from[0] + s * (12 + rng() * 38), from[1] - 24 + rng() * 48];
        c2 = [to[0] - s * l * 0.42, to[1] + (rng() - 0.5) * 53];
      } else {
        const s = Math.sign(to[1] - from[1]) || 1;
        c1 = [from[0] + 35 + rng() * 23, from[1] + s * (l * 0.4 + 6)];
        c2 = [to[0] - l * 0.36, to[1] - s * l * (rng() * 0.64 - 0.23)];
      }
    }
    if (r.a === 'japheth' || r.a === 'ham' || (r.a === 'shem' && thick)) {
      const offset = (rng() * 0.32 + 0.17) * l;
      c1 = moved(pair(from, to, 0.33), n, offset * s);
      c2 = moved(pair(from, to, 0.62), n, -offset * 0.57 * s);
    }
    if (r.a === 'jacob' && !v && ['dan', 'gad', 'asher', 'naphtali'].includes(r.b)) {
      c1 = pair(from, [776 * m.stretch, 409], 0.6);
      c2 = [to[0] - 36, to[1] - 27];
    }
    const points = bezier([from, c1, c2, to], Math.max(36, Math.round(l / 3)));
    const q = rng() * turn;
    const p = points.map((a, i) => {
      const u = i / (points.length - 1);
      return moved(
        a,
        n,
        sin(PI * u) * Math.min(l * 0.052, 11) * (sin(u * turn * 1.52 + q) + 0.35 * sin(u * turn * 4 + q)),
      );
    });
    r.line = p;
    write(
      p,
      p.map((_, i) => radius * (1 - (0.75 * i) / (p.length - 1)) * (1 + 0.16 * sin(0.4 * i))),
      diff(r.a),
      diff(r.b),
      'ink',
      heavy ? 9 : thick ? 6 : 1,
    );
  }
  for (const track of m.tracks) {
    const w = track.line.map(
      (_, i) =>
        mix(track.weight, track.finish, i / (track.line.length - 1)) *
        (v ? 0.92 : 1.55) *
        (1 + 0.14 * sin(i * 0.22) + 0.04 * cos(i * 0.45)),
    );
    write(track.line, w, [0, 0], [0, 0], track.pen, track.pen === 'root' ? 24 : 13);
  }
  return art;
}
