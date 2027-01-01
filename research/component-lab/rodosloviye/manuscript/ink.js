import { clamp, dist, mix, pair } from './map.js';
// A stroke can gain detail at macro zoom without filling the whole screen.
// Apply the same width law to every material, including the fallback.
export function nibScale(z) {
  return z ** -0.545 * Math.max(1, z / 4) ** -0.23;
}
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
    h = (leaf.height = bright ? 384 : 256);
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
        0.048 * sin(turn * u) +
        0.011 * cos(turn * 5 * u);
      ctx.lineTo(u * w, p * h);
    }
    ctx.stroke();
  }
  const hair = ['#190e09', '#160e08', '#1e1109', '#27160e', '#432515', '#462a18', '#231511', '#100b07'];
  for (let j = 0; j < 175; j++) {
    let x = rng() - 0.5;
    streak(
      x * 0.76,
      0.0014 + rng() ** 4 * 0.016,
      hair[j % 8],
      0.012 + rng() * 0.039,
      0.28 + rng() * 0.57,
      j % 4 === 0,
    );
  }
  for (let j = 0; j < 38; j++) streak(0.43 * (rng() - 0.5), 0.03 + rng() * 0.09, hair[j % 8], 0.02, 0.98);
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
    // Strips of leaf are torn across the grain. Alternate clear size,
    // burnt bole and exposed metal rather than a continuous painted stripe.
    const size = pen === 'lk' ? 0.84 : 1;
    const leaf = ['#7b3205', '#b65605', '#ffdb64', '#c17815', '#56240b', '#f4ac25', '#ffef9f'];
    for (let i = 0; i < 70; i++) {
      streak(
        (rng() - 0.5) * size * 0.36,
        0.002 + rng() ** 4 * 0.027,
        leaf[i % 7],
        0.015 + rng() * 0.042,
        0.45 + rng() * 0.48,
        i % 5 !== 0,
      );
    }
    for (let i = 0; i < 44; i++)
      streak(
        (rng() - 0.5) * size * 0.116,
        0.002 + rng() ** 2 * 0.034,
        leaf[i % 7],
        0.008 + rng() * 0.02,
        0.48 + rng() * 0.4,
      );
    streak(0, size * 0.036, '#ffb818', 0.009, 0.8);
    streak(0.006, size * 0.011, '#fffada', 0.012, 0.98);
    ctx.globalCompositeOperation = 'lighter';
    for (let j = 0; j < 90; j++)
      streak(
        (rng() - 0.5) * size * 0.166,
        0.0015 + rng() ** 3 * 0.013,
        j % 3 === 0 ? '#ffffa9' : '#ffb73b',
        0.012 + rng() * 0.017,
        0.25 + rng() * 0.56,
        true,
      );
    // Detached flecks left by burnishing.
    for (let j = 0; j < 9400; j++) {
      const u = rng(),
        q = (rng() - 0.5) ** 3 * 2.45;
      ctx.globalAlpha = rng() * 0.91;
      ctx.fillStyle = j % 4 ? '#ffbb39' : '#fff193';
      ctx.fillRect(
        u * w,
        (0.5 + 0.048 * sin(turn * u) + 0.014 * cos(turn * 5 * u) + q) * h,
        rng() ** 5 * 8 + 1,
        rng() ** 3 * 3 + 0.4,
      );
    }
  }
  ctx.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 12200; i++) {
    let x = rng() * w,
      y = rng() * h;
    ctx.globalAlpha = (0.06 + rng() * 0.38) * sin((PI * y) / h);
    ctx.fillStyle = rng() > 0.68 ? '#ffe4a3' : '#271008';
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
// Average a moving nib along the paper rather than the instantaneous
// direction at a knot. The centre of each ribbon still hits the exact name.
function nib(points, i, n = 1) {
  return dir(points[Math.max(0, i - n)], points[Math.min(points.length - 1, i + n)]);
}
function fibril(points, widths, rand, radius) {
  const f = rand() * turn,
    g = rand() * turn,
    h = rand() * turn;
  return points.map((a, i) => {
    const u = i / (points.length - 1);
    const d = nib(points, i, radius);
    const jitter = 0.087 * sin(turn * u + f) + 0.028 * sin(g + turn * u * 3) + 0.009 * sin(h + turn * u * 6);
    return moved(a, d, Math.sin(PI * u) * widths[i] * jitter);
  });
}
function strip(points, widths, folded, pen, seed, base = null, radius = 1) {
  let sum = 0,
    steps = [];
  const list = points.map((a, i) => {
    const spine = base || points;
    const tangent = nib(spine, i, radius);
    const f = folded[i];
    if (i) sum += dist(a, points[i - 1]);
    steps.push(sum);
    // A fibre's excursion is part of the nib width, not the world position.
    const o = base ? [a[0] - base[i][0], a[1] - base[i][1]] : [0, 0];
    return { a: base ? base[i] : a, f: [f[0] - o[0], f[1] - o[1]], o, tangent, width: widths[i] };
  });
  const period = Math.max(65, Math.min(349, Math.max(...widths) * 8.5));
  list.forEach((v, i) => (v.u = seed + steps[i] / period));
  return { list, pen };
}
// A stroke brushing a third, unrelated dot reads like a false parent.
// Bend its centre line away, keeping the endpoints and both zoom states
// tied to the same spline. Only the cached drawing changes, never the data.
function keepClear(points, m, edge) {
  const n = points.length - 1,
    a = m.P[edge.a],
    b = m.P[edge.b];
  const reach = m.v ? 12 : 18;
  const dx = b.p[0] - a.p[0],
    dy = b.p[1] - a.p[1];
  const length = Math.hypot(dx, dy);
  const x0 = Math.min(a.p[0], b.p[0]) - length * 0.52 - reach,
    x1 = Math.max(a.p[0], b.p[0]) + length * 0.52 + reach,
    y0 = Math.min(a.p[1], b.p[1]) - length * 0.52 - reach,
    y1 = Math.max(a.p[1], b.p[1]) + length * 0.52 + reach;
  const offsets = points.map((_, i) =>
    [0, 1].map((k) => (1 - i / n) * (a.f[k] - a.p[k]) + (i / n) * (b.f[k] - b.p[k])),
  );
  for (const id of m.S) {
    if (id === edge.a || id === edge.b || m.main.has(id)) continue;
    const c = m.P[id];
    if (c.p[0] < x0 || c.p[0] > x1 || c.p[1] < y0 || c.p[1] > y1) continue;
    let nearest = reach ** 2,
      hit = 0,
      ox,
      oy;
    for (let i = 1; i < n; i++) {
      const p = points[i],
        o = offsets[i];
      for (const folded of [false, true]) {
        const x = folded ? p[0] + o[0] - c.f[0] : p[0] - c.p[0],
          y = folded ? p[1] + o[1] - c.f[1] : p[1] - c.p[1];
        const d = x * x + y * y;
        if (d < nearest) {
          nearest = d;
          hit = i;
          ox = x;
          oy = y;
        }
      }
    }
    if (!hit) continue;
    const normal = nib(points, hit, 5);
    const side = ox * normal[0] + oy * normal[1] >= 0 ? 1 : -1;
    const amount = side * (reach - Math.sqrt(nearest));
    const radius = Math.min(0.48 * n, Math.max(9, (reach * 2.35 * n) / length));
    for (let i = 1; i < n; i++) {
      const span = Math.min(radius, i < hit ? hit : n - hit);
      const u = Math.abs(i - hit) / span;
      if (u < 1) points[i] = moved(points[i], normal, amount * (0.5 + 0.5 * cos(PI * u)));
    }
  }
}

// Each child has a complete trace back to the selected name. Paint a
// common stretch only once. The forks are pen strokes, never extra people.
function branches(sheet, write) {
  const { arms, unit } = sheet,
    zero = [0, 0],
    rng = random(3248);
  sheet.tracks = [];
  sheet.sprigs = [];
  const leader = arms.find((arm) => arm.middle);
  const children = arms.filter((a) => a.kind === 'child' && a !== leader);
  const crowded = children.length > 7;
  const bend = (curve, amplitude, phase) =>
    curve.map((p, i) => {
      const t = i / (curve.length - 1);
      // Small grain rides on one long sweep. Avoid a chain of sinusoidal
      // bends or a sudden change in thickness on an enlarged branch.
      return moved(
        p,
        nib(curve, i, 5),
        amplitude *
          sin(PI * t) *
          (0.63 * sin(phase + 6.1 * t) +
            0.19 * sin(phase * 2 + 14.2 * t) +
            0.068 * sin(phase * 3 + 25 * t) +
            0.026 * sin(phase + 41 * t)),
      );
    });
  function stroke(arm, from, b, c, base, tip, prefix = []) {
    const { end, id, gold } = arm;
    const length = dist(from, end);
    const phase = rng() * turn;
    const points = bezier([from, b, c, end], Math.max(48, Math.ceil(length / 1.42)));
    const curve = bend(points, Math.min(unit * (gold ? 9 : 6), length * 0.031), phase);
    arm.start = prefix.length;
    arm.line = [...prefix, ...curve];
    const radius = base * unit;
    const widths = curve.map((_, i) => {
      const t = i / (curve.length - 1);
      const pressure =
        1 + sin(phase + 9 * t) * 0.087 + sin(phase * 2 + 18 * t) * 0.044 + sin(phase * 3 + t * 36) * 0.022;
      const taper = gold ? 1 - (1 - tip) * t : tip + (1 - tip) * (1 - t) ** 1.62;
      return radius * pressure * taper;
    });
    write(curve, widths, zero, zero, gold ? 'root' : 'ink', gold ? 12 : base > 13 ? 6 : 2);
    if (gold) sheet.tracks.push({ ids: [sheet.id, id], line: curve, pen: 'root', weight: radius });
    else if (arm.kind !== 'spouse') sheet.sprigs.push({ id, line: curve });
  }
  // The axis bends towards the next generation before it reaches the
  // name. Both gold and plain ink use the same calligraphic construction.
  if (leader) {
    const [x, y] = leader.end;
    const sway = Math.min(54 * unit, -y * 0.22);
    stroke(
      leader,
      zero,
      [-sway * 0.8, y * 0.34],
      [x + sway * 1.12, y * 0.68],
      leader.gold ? clamp((-y * 0.32) / unit, 37, 59) : 33,
      leader.gold ? 0.68 : 0.14,
    );
  }
  for (const arm of arms) {
    if (arm.kind === 'child') continue;
    const [x, y] = arm.end;
    const side = Math.sign(x) || 1;
    if (arm.kind === 'spouse') {
      stroke(arm, zero, [x * 0.5, y * 0.03], [x * 0.47, y * 1.06], 7.2, 0.27);
    } else {
      const k = Math.min(y * 0.28, 38 * unit);
      stroke(
        arm,
        zero,
        [arm.gold ? k : side * k, y * 0.47],
        [x - side * k * 0.66, y * 0.82],
        arm.gold ? clamp((y * 0.39) / unit, 32, 58) : 22,
        arm.gold ? 0.64 : 0.14,
      );
    }
  }
  for (const side of [-1, 1]) {
    const wing = children.filter((a) => Math.sign(a.end[0]) === side).sort((a, b) => a.end[1] - b.end[1]);
    if (!wing.length) continue;
    const axis = wing[0];
    for (const arm of wing) {
      const [x, y] = arm.end;
      const primary = arm === axis;
      const tree = primary ? leader : axis;
      // Split progressively along a supporting branch. Lower twigs leave
      // the trunk sooner. Never attach at the name at the end of a branch.
      let prefix = [],
        start = zero;
      if (tree && y < -16 && tree.end[1] < -32) {
        const fraction = primary ? (crowded ? 0.095 : side < 0 ? 0.24 : 0.32) : side < 0 ? 0.55 : 0.65;
        const split = y * fraction;
        const n = tree.line.findIndex((p) => p[1] <= split);
        if (n > 0) {
          prefix = tree.line.slice(0, n);
          start = tree.line[n];
        }
      }
      const dx = x - start[0],
        dy = y - start[1];
      const lift = Math.min(0.23 * Math.abs(dx), (primary ? 35 : 32) * unit);
      const tall = primary && -dy > 0.7 * Math.abs(dx);
      const b = [
        start[0] + dx * (tall ? 0.12 : 0.105 + rng() * 0.12),
        start[1] + dy * (tall ? 0.57 : 0.61) - lift * (primary ? 1.18 : 0.77),
      ];
      const c = [
        x - dx * (tall ? 0.5 : 0.31 + rng() * 0.19),
        y + (tall ? -0.08 * dy : lift * (0.25 + 0.59 * rng())),
      ];
      const base = (primary && wing.length > 1 ? 26 : 17) + rng() * 5;
      stroke(arm, start, b, c, base, 0.126, prefix);
    }
  }
}

export function geometry(m) {
  const { v, P } = m,
    rng = random(59836),
    art = [];
  const brush = random(739652);
  function write(points, widths, da, db, pen, fibres = 0) {
    const main = points,
      radius = pen === 'ink' ? 4 : Math.min(20, Math.floor(points.length / 4));
    // Keep fine strokes tangent to the central nib even at a tight turn.
    // Taking the normal of a displaced hair would turn it back on itself.

    const getFold = (p) =>
      p.map((a, i) => {
        let u = i / (p.length - 1);
        const f = pair(da, db, u);
        return [a[0] + f[0], a[1] + f[1]];
      });
    for (let j = 0; j < fibres; j++) {
      const phase = rng() * turn,
        offset = (0.182 + 0.275 * rng()) * (j % 2 ? -1 : 1);
      const p = fibril(main, widths, rng, radius).map((a, i) => {
        const d = nib(points, i, radius);
        const u = i / (points.length - 1);
        return moved(
          a,
          d,
          widths[i] *
            offset *
            (0.33 + 0.7 * sin(u * PI) + 0.14 * sin(u * turn * 2 + phase) + 0.085 * sin(i * 0.112 + phase)),
        );
      });
      let w = 0.012 + rng() ** 3 * 0.108;
      art.push(
        strip(
          p,
          widths.map((t, i) => t * w * (1 + 0.6 * sin((8 * i) / widths.length + phase))),
          getFold(p),
          'thread',
          rng(),
          main,
          radius,
        ),
      );
    }
    // A clump of bristles separates and joins again under changing pressure.
    // The thin margin opens up in two or three different places along the
    // stroke. All of these lines return to the same edge, never to a new dot.
    if (fibres >= 4) {
      const branch = pen === 'ink';
      for (let j = 0; j < (branch ? 3 : 6); j++) {
        const side = j % 2 ? 1 : -1,
          pressure = 0.6 + brush() * 0.38;
        const start = Math.floor((main.length - 1) * brush() * (branch ? 0.38 : 0.7));
        const count = Math.floor((main.length - 1 - start) * (0.48 + brush() * 0.49));
        const base = main.slice(start, start + count + 1);
        const phase = turn * brush();
        for (let hair = 0; hair < (branch ? 4 : 6); hair++) {
          const off = (brush() - 0.5) * 0.24;
          const thickness = hair === 0 ? 0.085 : 0.012 + brush() ** 2 * 0.037;
          const ws = [];
          const raised = base.map((a, i) => {
            const k = i + start,
              t = i / count,
              bell = sin(t * PI) ** 1.33;
            const rich = widths[k] * (1 + bell * 0.097 * cos(16 * t + phase));
            ws.push(0.012 + rich * thickness * bell * (1 + 0.42 * sin(t * 19 + phase)));
            const ridge = bell * (pressure + off + 0.09 * sin(t * 8 + phase) + 0.035 * sin(t * 22 + phase));
            return moved(a, nib(main, k, radius), side * rich * (0.149 + ridge * (branch ? 0.49 : 0.33)));
          });
          const fold = raised.map((p, j) => moved(p, pair(da, db, (start + j) / (main.length - 1)), 1));
          art.push(strip(raised, ws, fold, 'thread', brush(), base, radius));
        }
      }
    }
    art.push(strip(main, widths, getFold(main), pen, rng(), null, radius));
    // A split nib leaves occasional hooked, tapered pen strokes at its sides.
    // Limit their reach to the stroke silhouette; they never mark new people.
    const count = Math.floor(fibres * 1.85);
    for (let i = 0; i < count; i++) {
      const start = Math.floor(rng() * (main.length - 5)),
        n = Math.min(main.length - 1 - start, Math.floor(4 + rng() * Math.min(25, main.length / 2)));
      const base = main.slice(start, start + n + 1);
      const side = rng() > 0.5 ? 1 : -1,
        reach = 0.33 + 0.43 * rng(),
        size = 0.019 + rng() ** 3 * 0.086;
      const hair = base.map((a, j) => {
        const d = nib(main, j + start, radius);
        const u = j / n;
        return moved(
          a,
          d,
          side *
            widths[start + j] *
            (0.2 + reach * (sin(u * 2.83) * 0.443 + 0.115 * u) + 0.025 * sin(8 * u) + 0.012 * rng()),
        );
      });
      const ws = hair.map((_, j) => widths[j + start] * size * (0.015 + (1 - j / n) ** 0.74));
      const folded = hair.map((p, j) => moved(p, pair(da, db, (start + j) / (main.length - 1)), 1));
      art.push(strip(hair, ws, folded, 'thread', rng(), base));
    }
  }
  if (m.arms) {
    branches(m, write);
    return art;
  }
  m.sprigs = [];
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
  // Run the same gilded nib up through Adam, avoiding a squared-off cap
  // outside the name when the first passage fills a narrow screen.
  const source = bezier([a, ...tails[0].map(([x, y]) => [x * m.stretch, y])], 86).reverse();
  m.source = source;
  for (let j = 1; j < tails.length; j++) {
    const p = bezier([a, ...tails[j].map(([x, y]) => [x * m.stretch, y])], 52);
    write(
      p,
      p.map(
        (_, i) =>
          (v ? 1.12 : 1.78) *
          40 *
          Math.min(1, 0.16 + i * 0.18) *
          (1 - i / 53) ** 0.8 *
          (1 + 0.14 * sin(i * 0.19 + j)),
      ),
      [0, 0],
      [0, 0],
      'ink',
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
    let radius =
      (heavy ? 38 : thick ? 22 : r.companion ? 4.9 : 3.8) * (v ? 0.81 : 1.18) * (0.84 + 0.32 * rng());
    const n = dir(from, to),
      amp = Math.min(l * 0.32, v ? 27 : 54);
    // Sweep siblings in the same direction as their parent. A common tangent
    // produces a trunk that opens into boughs, while each end stays addressable.
    const s = (r.b.charCodeAt(1) + r.a.charCodeAt(0)) % 2 ? 1 : -1;
    let c1 = moved(pair(from, to, 0.28), n, s * amp * (0.38 + rng() * 0.59));
    let c2 = moved(pair(from, to, 0.63), n, -s * amp * (0.21 + rng() * 0.48));
    if (thick) {
      const par = P[m.parent.get(r.a)]?.p;
      let d = par
        ? [(from[0] - par[0]) / (dist(from, par) || 1), (from[1] - par[1]) / (dist(from, par) || 1)]
        : v
          ? [0.07, -1]
          : [0.91, -0.41];
      if (m.main.has(r.a)) d = v ? [0.1, -1] : [0.9, -0.44];
      const outward = v ? Math.sign(to[0] - from[0]) : Math.sign(to[1] - from[1]);
      const run = Math.min(l * 0.45, v ? 44 : 92);
      const fan = v ? [outward * 0.52, -0.22] : [0.12, outward * 0.65];
      c1 = moved(from, [d[0] * 0.85 + fan[0], d[1] * 0.85 + fan[1]], run);
      c2 = moved(pair(from, to, 0.58), n, amp * s * (0.47 + rng() * 0.67));
      if (m.main.has(r.a)) {
        if (v) c2 = [to[0] - outward * l * 0.27, to[1] + (rng() - 0.5) * 34];
        else c2 = [to[0] - l * 0.18, to[1] - outward * run * (rng() - 0.54)];
      } else {
        const far = l > 85;
        // A bough should leave the fork in the direction of growth before
        // bending toward the name. Use the same tangent for its siblings.
        const tilt = clamp(((to[0] - from[0]) * d[0]) / l + ((to[1] - from[1]) * d[1]) / l, -1, 1);
        const handle = run * (0.84 + 0.32 * tilt);
        c1 = moved(from, d, handle);
        c2 = moved(pair(from, to, far ? 0.42 : 0.58), n, amp * s * (far ? 0.75 : 0.46));
        if (tilt < 0.12) c2 = pair(moved(to, d, run * 0.93), from, 0.25);
      }
    }
    const points = bezier([from, c1, c2, to], Math.max(36, Math.round(l / 1.65)));
    const q = rng() * turn;
    const p = points.map((a, i) => {
      const u = i / (points.length - 1);
      return moved(
        a,
        n,
        sin(PI * u) *
          Math.min(l * (thick ? 0.041 : 0.024), 10) *
          (sin(u * turn * 0.91 + q) + 0.235 * sin(u * turn * 2.72 + q) + 0.052 * sin(u * turn * 6 + q)),
      );
    });
    if (thick) keepClear(p, m, r);
    r.line = p;
    if (thick) m.sprigs.push({ id: r.b, line: p, da: diff(r.a), db: diff(r.b) });
    write(
      p,
      p.map((_, i) => {
        const t = i / (p.length - 1);
        const socket = Math.min(1, 0.32 + Math.min(i, p.length - 1 - i) * 0.205);
        return (
          socket *
          radius *
          (0.125 + 0.87 * (1 - t) ** 1.68 + 0.1 * Math.exp(-(((1 - t) * 9) ** 2))) *
          (1 + 0.105 * sin(11 * t + q) + 0.052 * cos(23 * t + 2 * q) + 0.018 * sin(53 * t + q))
        );
      }),
      diff(r.a),
      diff(r.b),
      'ink',
      heavy ? 10 : thick ? 5 : 0,
    );
  }
  // One continuous strip through all patriarchs, including its UV coordinate.
  // A new name on the same trunk must not reset the fibres.
  let line = source.slice(),
    w = source.map(
      (_, i) =>
        (v ? 81 : 122) *
        ((i + 1) / source.length) ** 0.62 *
        (1 + 0.094 * sin(i * 0.173) + 0.05 * cos(i * 0.263)),
    );
  function flush(pen) {
    if (line.length) write(line, w, [0, 0], [0, 0], pen, pen === 'root' ? 19 : 12);
    line = [];
    w = [];
  }
  let pen = 'root',
    arc = 0;
  for (const track of m.tracks) {
    if (pen !== track.pen) {
      flush(pen);
      pen = track.pen;
    }
    const root = pen === 'root';
    for (let i = line.length ? 1 : 0; i < track.line.length; i++) {
      if (i) arc += dist(track.line[i], track.line[i - 1]);
      const t = arc / (v ? 68 : 95);
      const pressure =
        1 + 0.122 * sin(t * 3.1) + 0.078 * sin(t * 8.15 + 1) + 0.029 * cos(t * 14.2) + 0.009 * sin(t * 35);
      const size = mix(track.weight, track.finish, i / (track.line.length - 1));
      const end = track.ids.at(-1) === 'jesus' ? Math.min(1, 0.12 + (track.line.length - 1 - i) * 0.18) : 1;
      line.push(track.line[i]);
      w.push(end * size * pressure * (root ? (v ? 1.65 : 2.33) : v ? 1.48 : 2.06));
    }
  }
  flush(pen);
  return art;
}
