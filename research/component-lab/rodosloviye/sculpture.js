/*
 * A freestanding tree, grown from routes and ordered occurrences.
 * Coordinates are editorial, not absolute dates. Decorative foliage never
 * creates people. Only the indexed joints are interactive.
 *
 * Wave 4 Engine:
 * - Zero-GC typed-array tube tessellation
 * - True WebGL2 GPU Instancing (drawElementsInstanced) for foliage & person spheres
 * - Shader-side yScale (eliminates tiny-viewport mesh re-tessellation)
 * - WebGL2 context-loss / recovery handling + Canvas 2D fallback
 * - Inertial orbit decay (respecting prefers-reduced-motion)
 */
const layerRank = (name) => (name === 'leah' ? 0 : name === 'unknown' ? 1 : 2);
const modelCache = new Map();
// Read the viewport, never the width of the tree inside a desktop detail pane.
// Keep a free-standing, closed turntable in portrait and landscape on phones.
const phoneGrove = matchMedia('(max-width: 760px), (pointer: coarse) and (max-height: 580px)');
let mobileValley = false;
try {
  mobileValley = localStorage.getItem('gb-folio-base') === 'valley';
} catch {}
const portableGrove = {
  get matches() {
    return phoneGrove.matches && !mobileValley;
  },
};
function groveCached(id, chapter, layer, portable = portableGrove.matches) {
  const key = (id || '') + '|' + chapter + '|' + (layer || '') + '|' + Number(portable);
  let entry = modelCache.get(key);
  if (entry) {
    modelCache.delete(key);
    modelCache.set(key, entry);
    return entry;
  }
  const model = grove(id, chapter, layer, portable);
  entry = { model };
  if (modelCache.size >= 3) modelCache.delete(modelCache.keys().next().value);
  modelCache.set(key, entry);
  return entry;
}
// The visible reading thread and its WebGL tube follow the same 3D spine.
function sampleCord(pathVec, pathCount) {
  const spine = [];
  for (let i = 0; i < pathCount - 1; i++) {
    const ax = pathVec[i * 3],
      ay = pathVec[i * 3 + 1],
      az = pathVec[i * 3 + 2];
    const bx = pathVec[(i + 1) * 3],
      by = pathVec[(i + 1) * 3 + 1],
      bz = pathVec[(i + 1) * 3 + 2];
    const dist = Math.hypot(bx - ax, by - ay, bz - az);
    const mx = (ax + bx) * 0.5,
      my = (ay + by) * 0.5,
      mz = (az + bz) * 0.5;
    const mr = Math.hypot(mx, mz) || 1;
    const lift = dist > curvedCordThreshold ? Math.min(0.28, dist * 0.065) : 0;
    const cx = mx + (mx / mr) * lift * 0.45,
      cy = my + lift,
      cz = mz + (mz / mr) * lift * 0.45;
    const sub = 6;
    for (let s = 0; s < sub; s++) {
      const t = s / sub,
        u = 1 - t;
      spine.push([
        u * u * ax + 2 * u * t * cx + t * t * bx,
        u * u * ay + 2 * u * t * cy + t * t * by,
        u * u * az + 2 * u * t * cz + t * t * bz,
      ]);
    }
  }
  const lastIdx = (pathCount - 1) * 3;
  spine.push([pathVec[lastIdx], pathVec[lastIdx + 1], pathVec[lastIdx + 2]]);
  return spine;
}
const curvedCordThreshold = 0.65;
const pairLength = (v) => Math.hypot(v[0] - v[3], v[1] - v[4], v[2] - v[5]);
function computeTinyStretch(tiny, h, id, chapter) {
  if (!tiny) return 1;
  return Math.min(
    2.42,
    Math.max(1, ((chapter ? h - 86 : h) / Math.max(320, 390)) * (id ? 1.24 : chapter ? 0.89 : 1.31)),
  );
}
// The roots and the triangulated hillside sample the same uneven surface.
function hillside(x, z) {
  const r = Math.hypot(x, z);
  const swell =
    0.027 * Math.cos(3 * x + z * 2) +
    0.026 * Math.cos(x * 7 - z * 6) +
    0.015 * Math.sin(x * 15 + z * 7) * Math.sin(z * 12);
  return 0.18 * Math.exp(-r * r * 0.56) - 0.092 * r + 0.052 * Math.sin(2 * x + Math.cos(z * 4)) + swell;
}
function grove(id, chapter, layer, portable) {
  let seed = 7621;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const stones = [],
    points = [],
    limbs = [],
    leaves = [],
    blossoms = [],
    rings = [],
    mounds = [],
    pi = Math.PI;

  function run(a, b, c, d, n = 36) {
    return Array.from({ length: n + 1 }, (_, i) => {
      if (i === 0) return a;
      if (i === n) return d;
      const t = i / n,
        u = 1 - t;
      return a.map((v, k) => v * u * u * u + 3 * b[k] * t * u * u + 3 * c[k] * t * t * u + d[k] * t * t * t);
    });
  }
  function branch(arr, width, end = 0.009, mat = 0, detail = 8) {
    limbs.push({ arr, width, end, mat, detail });
    return arr;
  }
  function bud(name, p, mat = 0, size = 0.06, rank = 0, sub = '') {
    if (!book[name]) return;
    points.push({ name, p, mat, size, rank, sub });
    return points.at(-1);
  }
  function beads(ids, path, mat = 0, skip = 2, rank = 0) {
    ids.forEach((v, i) => {
      if ((i === 0 && skip > 0) || (i === ids.length - 1 && skip > 1)) return;
      bud(v, path[Math.round(((path.length - 1) * i) / (ids.length - 1))], mat, 0.055, rank);
    });
  }
  function foliage(pos, mat, volume = 0.66, number = 8) {
    // A fan of olive shoots. Outside shoots arch under their own weight, while
    // young growth in the middle rises towards the light. Leave the axis open.
    const facing = Math.atan2(pos[2], pos[0]);
    const radial = Math.hypot(pos[0], pos[2]);
    const outer = !id && radial > 1.65;
    // A longer windward shoot carries lateral buds in pairs at different
    // heights. Coordinate-based variation keeps the genealogy's seed intact.
    const wind = Math.sin(2.4 * pos[0] + 4.9 * pos[1] + 1.8 * pos[2]);
    const spread = Math.sin(1.7 * pos[2] - 6.2 * pos[1] - pos[0]);
    const weight = outer ? 0.5 + 0.5 * spread : 0.16;
    const axis = facing + 0.78 * wind;
    const size = volume * (outer ? 1 + 0.16 * spread : id ? 1.26 : 1);
    // Keep daylight above the high sprays when seen side-on. The crown
    // stays at its real depth. Only new foliage follows this soft profile.
    const cap = 3.06 - 0.039 * radial + 0.055 * wind;
    // Leave skylights in the upper boughs when viewed across the trunk.
    // Compress inward growth, then incline whole shoots toward open air.
    // No named joint, seed, or branch of the family graph moves.
    const upper = !id && !chapter && pos[1] > 0.85;
    const inset = upper ? Math.max(0, 1 - Math.abs(pos[2]) / 2.45) : 0;
    const lean = Math.sign(pos[2]) * inset * 0.59;
    const high = !id && !chapter && pos[1] > 1.65;
    const bendTip = (y) => {
      if (!high || y <= cap - 0.44) return y;
      return cap - 0.44 + 0.44 * Math.tanh((y - cap + 0.44) / 0.44);
    };
    let leader;
    for (let k = 0; k < number; k++) {
      const angle = axis + (k === 0 ? 0 : (k % 2 ? 1 : -1) * (0.44 + 0.27 * k)) + (rand() - 0.5) * 0.49;
      const side = Math.cos(angle - facing);
      const growth = 1 - inset * (k === 0 ? 0.11 : 0.38 - 0.11 * spread);
      const len = size * growth * (0.5 + 0.45 * rand()) * (k === 0 ? 1.32 : 1 + side * 0.11);
      const rise = rand();
      const base = k === 0 || k % 4 === 0 ? pos : leader[1 + ((k * 3) % 5)];
      const dx = Math.cos(angle) * len + size * (0.14 + 0.1 * wind),
        dz = (Math.sin(angle) + lean) * len,
        dy = (0.14 + rise * 0.78 - (side + 0.39) * weight * 0.65 + (k === 0 ? 0.19 : 0)) * size;
      const tip = [base[0] + dx, base[1] + dy, base[2] + dz];
      const archHeight = size * (0.2 + 0.22 * weight + 0.08 * wind);
      const twig = run(
        base,
        [base[0] + dx * 0.26, base[1] + dy * 0.49 + archHeight, base[2] + dz * 0.16],
        [base[0] + dx * 0.72, tip[1] + archHeight * 0.55, base[2] + dz * 0.87],
        tip,
        8,
      );
      if (high) for (let i = 1; i < twig.length; i++) twig[i][1] = bendTip(twig[i][1]);
      if (!k) leader = twig;
      branch(twig, k === 0 ? 0.024 : 0.013, 0.0025, 0, 5);
      for (let j = 1; j <= 9; j++) {
        const pAt = twig[Math.min(8, j)];
        const turn = (j % 2 ? 1 : -1) * (0.42 + rand() * 0.89) * (j === 9 ? 0.24 : 1);
        const l = size * growth * (0.35 + rand() * 0.265) * (j > 7 ? 0.81 : 1);
        const lift = rand() * 0.74 + rise * 0.41 - 0.07 - ((0.39 + weight * 0.29) * j) / 9;
        const tint = rand();
        function blade(a, size, slope, tone) {
          // Shaded inner nodes carry fewer leaves. Keep the exposed
          // terminals, and do not consume a different random sequence.
          if (j < 6 && inset > 0.32 && (k + j) % 3 === 1) return;
          leaves.push({
            p: pAt,
            delta: [
              Math.cos(a) * size,
              Math.min(size * slope, high ? cap - pAt[1] : Infinity),
              Math.sin(a) * size,
            ],
            a,
            mat: tone,
            scale: size,
          });
        }
        const a = angle + turn;
        blade(a, l, lift, tint < 0.047 ? 1 : mat);
        if ((outer || id) && j > 2 && j < 9 && j % 2 === 0)
          blade(angle - turn * 1.2, l * 0.81, lift + 0.25, mat);
        if (j >= 6 && rand() < 0.16) {
          blossoms.push({
            p: pAt,
            a,
            scale: Math.max(0.028, l * 0.22),
            mat: rand() < 0.28 ? 6 : 8,
          });
        }
      }
    }
  }
  // One continuous bole. The changes in radius are independent of the family markers.
  function trunk(path, width, end = width * 0.32) {
    const [x, y, z] = path[0];
    const collar = run([0, mounds[0][1] - 0.19, 0], [0, y - 0.22, 0], [x - 0.002, y - 0.12, z], path[0], 8);
    const bole = [...collar.slice(0, -1), ...path];
    branch(bole, width, end, 0, 52);
    // Buttresses rise from the same foot as the trunk. Each dies into a
    // different fold of the bark. The ribs carry neither joints nor names.
    if (!chapter) {
      for (let k = 0; k < 5; k++) {
        const flute = [];
        const limit = Math.floor(bole.length * (0.46 + 0.26 * Math.cos(2.4 * k)));
        for (let j = 0; j <= limit; j++) {
          const [a,b,c] = bole[j], t = j / limit;
          const angle = k * 1.257 + 0.32 - 0.84 * t + 0.15 * Math.sin(6 * t + k);
          const radius = width * (1.24 - 0.59 * Math.sqrt(t) + 0.095 * Math.sin(t * 9 + k))
            * (1 - 0.8 * t ** 5);
          flute.push([a + radius * Math.cos(angle), b, c + radius * Math.sin(angle)]);
        }
        branch(flute, width * (k % 2 ? 0.39 : 0.33), 0.01, 0, 22);
      }
    }
  }
  function arch(from, to, mat, bulk = 0.068, fol = 0.43, bend = 0.38) {
    const [x, y, z] = from,
      [u, v, t] = to;
    const path = branch(
      run(
        from,
        [x + (u - x) * 0.15, y + (v - y) * 0.78, z + (t - z) * 0.3],
        [u - (u - x) * 0.14, v - bend, t],
        to,
        27,
      ),
      bulk,
      fol ? 0.018 : bulk * 0.64,
      mat,
      bulk > 0.08 ? 14 : 8,
    );
    // A changing heading and two changes of grade break the tube silhouette.
    // The branch carries all its grafts with it. Endpoints remain welded.
    const reach = Math.hypot(u - x, t - z);
    if (!chapter && reach > 0.85 && bulk > 0.025) {
      const phase = u * 2.73 + t * 1.18 + y,
        elbow = 0.4 + 0.13 * Math.cos(phase);
      const amp = (id ? 0.047 : 0.067) * Math.min(3.2, reach);
      for (let i = 1; i < path.length - 1; i++) {
        const q = i / (path.length - 1),
          bow = Math.sin(pi * q) ** 2;
        const twist = 0.074 * Math.sin(6 * q + phase) * bow;
        const crook = Math.exp(-((q - elbow) ** 2) * 47) * Math.cos(phase);
        path[i][0] -= (t - z) * twist;
        path[i][2] += (u - x) * twist;
        path[i][1] += amp * bow * (crook + 0.28 * Math.sin(8 * q + phase) + 0.082 * Math.cos(15 * q + u));
      }
    }
    if (fol) foliage(to, mat === 0 ? 2 : mat, fol);
    return path;
  }
  function rootSystem(pos) {
    const b = pos[1] - 0.48;
    mounds.push([0, b, 0]);
    if (portable) {
      // Fit the turned stone profile. Bury each taper before the inner gilt ring.
      const surface = (r) => 0.18 - 0.041 * Math.min(r / 0.79, 1) - (0.123 * Math.max(0, r - 0.79)) / 0.89;
      const count = id ? 9 : 12;
      for (let j = 0; j < count; j++) {
        const a = (pi * 2 * (j + 0.21 * Math.cos(8 * j))) / count;
        const length = 1.49 + 0.16 * Math.cos(j * 2.7),
          bend = 0.37 * Math.sin(j * 4 + 1);
        const path = [];
        for (let i = 0; i <= 30; i++) {
          const t = i / 30,
            r = 0.048 + length * t ** 1.24;
          const phi = a + bend * t + 0.077 * Math.sin(10 * t + j);
          const y =
            surface(r) +
            (0.91 + 0.14 * Math.cos(4 * j)) * (1 - t) ** 3.3 +
            0.028 * Math.sin(t * 15 + j) * t +
            0.012 -
            0.085 * t ** 7;
          path.push([r * Math.cos(phi), b + y, r * Math.sin(phi)]);
        }
        branch(path, (id ? 0.158 : 0.24) + 0.038 * Math.sin(9 * j), 0.008, 0, 22);
        for (const [idx, direction] of [
          [13, 1],
          [18, -1],
        ]) {
          const [x, y, z] = path[idx],
            root = [];
          const start = Math.hypot(x, z);
          for (let l = 0; l <= 14; l++) {
            const t = l / 14,
              r = start + (1.57 + 0.085 * Math.sin(j * 5 + idx) - start) * t;
            const phi = Math.atan2(z, x) + direction * (0.32 * t + 0.086 * Math.sin(7 * t));
            root.push([
              r * Math.cos(phi),
              b +
                surface(r) +
                (y - b - surface(start)) * (1 - t) ** 2 +
                0.015 * Math.sin(t * 11) -
                0.04 * t ** 6,
              r * Math.sin(phi),
            ]);
          }
          branch(root, 0.079, 0.005, 0, 10);
        }
      }
      return;
    }
    // Buttress roots reach down from the bark, split and disappear into the slope.
    let state = 937;
    const random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
    const count = id ? 9 : 13;
    for (let j = 0; j < count; j++) {
      const a = (pi * 2 * (j + random() * 0.46)) / count;
      const length = (id ? 1.04 : 1.61) + random() * (id ? 0.85 : 1.18);
      const girth = (id ? 0.102 : 0.17) + random() * 0.098;
      const curl = (random() - 0.5) * 0.8;
      const stem = [];
      for (let k = 0; k <= 40; k++) {
        const t = k / 40,
          r = 0.04 + length * t ** 1.22;
        const phi = a + curl * t + 0.048 * Math.sin(10 * t + j) + 0.023 * Math.sin(18 * t);
        const x = r * Math.cos(phi),
          z = r * Math.sin(phi);
        const arch = (1 - t) ** 3.1 * (0.94 + 0.15 * Math.cos(j)) + 0.043 * Math.sin(t * 17 + j) * t;
        stem.push([x, b + hillside(x, z) + arch + 0.028 - 0.146 * t ** 6, z]);
      }
      branch(stem, girth, 0.006, 0, 22);
      for (const [k, s] of [
        [18, 1],
        [24, -1],
        [27, 1],
      ]) {
        const [x, y, z] = stem[k],
          root = [];
        for (let l = 0; l <= 15; l++) {
          const t = l / 15,
            phi = a + s * (0.54 + 0.34 * Math.cos(6 * t + j));
          const u = x + t * Math.cos(phi) * 0.81,
            v = z + t * Math.sin(phi) * 0.81;
          root.push([
            u,
            (1 - t) ** 3 * (y - b - hillside(x, z)) +
              b +
              hillside(u, v) +
              Math.sin(t * 4) * 0.027 -
              0.086 * t ** 4,
            v,
          ]);
        }
        branch(root, 0.081, 0.002, 0, 10);
      }
    }
    // Weathered limestone scree. Broken groups rather than a circular border.
    const save = seed;
    for (let i = 0; i < 32; i++) {
      const a = i * 2.39996,
        r = 0.96 + random() * 2.68;
      const x = Math.cos(a) * r,
        z = Math.sin(a) * r;
      const size = (0.068 + random() * 0.115) * (id ? 0.73 : 1);
      for (let j = 0; j < 7; j++) {
        const u = x + (random() - 0.5) * size * 4,
          v = z + (random() - 0.5) * size * 3;
        const d = size / (1 + j * 0.68);
        stones.push([u, b + hillside(u, v) - d * 0.28, v, d, a + j * 0.85]);
      }
      if (r > 1.68 && random() > 0.4) {
        for (let l = 0; l < 16; l++) {
          const angle = random() * 6.283,
            h = (0.4 + random()) * size;
          const u = x + Math.sin(angle) * h,
            v = z + Math.cos(angle) * h;
          leaves.push({
            p: [u, b + hillside(u, v) - 0.027, v],
            delta: [Math.sin(angle) * h * 0.72, h, Math.cos(angle) * h * 0.72],
            a: angle,
            scale: h * 0.54,
            mat: l % 3 ? 5 : 2,
          });
        }
      }
    }
    seed = save;
  }
  // Botanical extensions are separate from genealogical edges. Use plain
  // wood and a forked tip, with the two leaf masses at different depths.
  function oliveFork(start, end, tint, size, dir) {
    const saved = seed;
    const [x,y,z] = end, [a,b,c] = start;
    const elbow = branch(run(start, [a + (x-a)*.24,b + (y-b)*.84,c - .23],
      [x - dir*.36,y - .43,z + .26],end,22), size*.115,.013,0,10);
    foliage(end,tint,size,7);
    const fork = [x - dir*.36, y + .24, z - .62];
    branch(run(elbow[12],elbow[15],[x - dir*.23,y + .17,z - .28],fork,14),size*.062,.009,0,7);
    foliage(fork,tint,size*.78,5);
    seed = saved;
  }
  function gospels(start, finish, solo) {
    const joint = [finish[0], finish[1] - 0.49, finish[2] - 0.06];
    sequences.forEach((l, i) => {
      const ids = sequenceIds(l);
      if (i) ids.reverse();
      const list = ids.slice(ids.indexOf('david'));
      const dir = i ? 1 : -1,
        mat = i ? 3 : 4;
      const path = branch(
        Array.from({ length: 181 }, (_, j) => {
          if (!j) return start;
          if (j === 180) return joint;
          const t = j / 180;
          const a = solo ? t * 5.45 - 0.67 : t * 2.75 - 1.375;
          const r = (solo ? 2.45 : 2.04) * Math.pow(Math.sin(pi * t), 0.56) * dir;
          return [
            r * Math.cos(a) + start[0] * (1 - t) + joint[0] * t,
            start[1] + (joint[1] - start[1]) * (solo ? t : t + 0.077 * Math.sin(t * 2 * pi)),
            r * Math.sin(a) + start[2] * (1 - t) + joint[2] * t,
          ];
        }),
        solo ? 0.079 : 0.109,
        0.036,
        mat,
        9,
      );
      for (let k = 1; k < list.length - 2; k++) {
        const t = k / (list.length - 2),
          at = path[Math.round(t * 180)];
        const featured = solo ? k === 1 || k % 8 === 0 : k === 1;
        const rank = featured ? 5 : solo && k % 4 === 0 ? 2 : 0;
        const v = list[k];
        bud(v, at, mat, solo ? 0.078 : 0.05, rank, l.sourceRef.split(':')[0]);
        if (solo ? k % 2 === 1 && t < 0.92 : k % 3 === 1 && t < 0.72) {
          let len = solo ? 0.48 : 0.3;
          let to = [at[0] * (solo ? 1.18 : 1.34) + dir * len, at[1] + 0.15, at[2] + Math.cos(k) * 0.36];
          arch(at, to, mat, 0.036, solo ? 0.47 : 0.49 - 0.095 * t, 0.18);
        }
      }
      if (!solo) {
        const saved = seed;
        // A broken skyline on either side of the crown. Leave the central
        // opening free for Joseph and the two final stretches of the lists.
        oliveFork(path[113], [dir * 2.9, i ? 2.49 : 2.28, dir * 1.41], mat, .69, dir);
        oliveFork(path[132], [dir * 1.95, i ? 2.36 : 2.62, -dir * .75], 2, .54, dir);
        const to = [dir * 1.35, 2.79, i ? 0.32 : -0.32];
        const flow = arch(path[135], to, mat, 0.029, 0.33, 0.23);
        foliage(flow[18], mat, 0.31, 4);
        arch(flow[12], [dir * 1.94, 2.67, -dir * 0.44], mat, 0.025, 0.45, 0.12);
        arch(path[103], [dir * 2.41, 2.61, dir * 0.78], mat, 0.032, 0.51, 0.26);
        seed = saved;
      }
    });
    branch(run(joint, [0, joint[1] + 0.19, 0.07], [0.04, finish[1] - 0.2, 0.04], finish), 0.046, 0.024, 1);
    bud('joseph_nt', joint, 1, 0.098, solo ? 7 : 0, 'Законный отец · Мф 1');
    bud('jesus', finish, 1, 0.32, 16);
  }
  if (!id && chapter === 1) {
    const foot = [0, -2.66, 0];
    const david = [0, -2.06, 0.02];
    rootSystem(foot);
    trunk(run(foot, [-0.14, -2.44, 0.06], [0.12, -2.22, -0.04], david, 24), 0.35, 0.2);
    bud('david', david, 1, 0.195, 13);
    gospels(david, [0, 3.24, 0], true);
  } else if (!id) {
    const A = [0, -2.77, 0],
      N = [-0.27, -1.38, 0.065],
      B = [0.11, -0.47, 0.13],
      J = [-0.09, 0.38, 0.1],
      D = [0, 1.54, -0.12],
      H = [0, 3.43, 0];
    const stem = [A, N, B, J, D];
    rootSystem(A);
    const fork = {},
      spine = [];
    stem.forEach((p, i) => {
      bud(anchors[i], p, 1, i === 0 ? 0.18 : 0.157, 15 - i);
      if (i === 4) return;
      const q = stem[i + 1];
      // Shared slopes across generations. Keep every indexed joint on its own segment.
      const slopes = [
        [0, 0.04],
        [-0.12, 0.28],
        [0.15, -0.12],
        [-0.36, -0.31],
        [0.59, 0.18],
      ];
      const handle = (v, j, f) => [v[0] + slopes[j][0] * f, v[1] + f, v[2] + slopes[j][1] * f];
      const rise = (q[1] - p[1]) / 3;
      const path = run(p, handle(p, i, rise), handle(q, i + 1, -rise), q, 32);
      spine.push(...(i ? path.slice(1) : path));
      if (i === 1 || i === 2) {
        const sIdx = 18;
        const sp = path[sIdx];
        const side = i % 2 ? -1 : 1;
        arch(
          sp,
          [sp[0] + side * (1.28 - i * 0.14), sp[1] + 0.36, sp[2] + (i === 1 ? -0.92 : 0.86)],
          i === 1 ? 2 : 0,
          0.048,
          0.31,
          0.24,
        );
      }
      const lineage = downward(anchors[i], anchors[i + 1]).map((t) => t.id);
      lineage.forEach((v, j) => {
        fork[v] =
          path[
            i === 1
              ? 8 + Math.round((j * 24) / (lineage.length - 1))
              : Math.round(((j + 1) * 32) / lineage.length)
          ];
        if (j !== lineage.length - 1 && v !== 'shem') {
          const vip = { seth: 6, enoch: 5, isaac: 8, judah: 9, ruth: 5, solomon: 7, boaz: 4 }[v] || 1;
          bud(v, fork[v], 1, 0.049, vip);
        }
      });
    });
    trunk(spine, 0.59, 0.138);
    function spray(key, start, tip, mat, width, span, children, rank) {
      const path = arch(start, tip, mat, width * 1.88, 0.69);

      foliage(path[18], mat, 0.48, 5);
      if (key !== 'shem') {
        const dir = Math.sign(tip[0]);
        fan(path[22], [dir * 4.12, -0.07, tip[2] + 0.45], mat, 0.66, dir);
      }
      bud(key, key === 'shem' ? start : path[23], mat, 0.102, rank);
      children.forEach((v, j) => {
        let a = (j / Math.max(1, children.length - 1) - 0.5) * span + Math.sign(tip[0]) * 0.63;
        let dist = 0.82 + 0.48 * rand();
        let end = [
          tip[0] + Math.sin(a) * dist,
          tip[1] + 0.39 + (0.48 + rand() * 0.63) * Math.cos(a * 0.83),
          tip[2] + Math.cos(a) * dist,
        ];
        arch(path[23], end, mat, 0.059, 0.56);
        bud(v, end, mat, 0.068, ['cush', 'gomer', 'aram'].includes(v) ? 3 : 0.5);
      });
    }
    // Lateral fans grow off the outer scaffold, never in the central
    // opening under the crown. They have no named joints of their own.
    function fan(base, end, mat, size, dir) {
      const saved = seed;
      if (end[1] > 0.85) {
        const sweep = Math.sin(end[2] * 2.6 + dir * 0.81);
        end = [end[0], end[1] + sweep * 0.23, end[2] * 1.18 + Math.sign(end[2]) * 0.41];
      }
      const arm = arch(base, end, mat, 0.047, size, 0.21);
      const [x, y, z] = end;
      arch(arm[14], [x + dir * 0.37, y - 0.23, z + 0.46], mat, 0.025, size * 0.79, 0.14);
      arch(arm[20], [x - dir * 0.38, y + 0.23, z - 0.25], mat, 0.022, size * 0.76, 0.21);
      seed = saved;
    }
    // Two mature low boughs, one windward and the other closer to the reader.
    // Keep the decorative growth separate from the named family joints.
    for (const [v, x, y, z] of [
      ['cain', -2.96, -1.47, 0.65],
      ['abel', 1.98, -1.86, 1.68],
    ]) {
      const dir = Math.sign(x);
      const bend = branch(
        run(
          A,
          [x * 0.24, dir > 0 ? -1.57 : -2.75, -0.37],
          [x * 0.71, y - (dir > 0 ? 0.68 : 1.17), z + 0.34],
          [x, y, z],
          36,
        ),
        0.181,
        0.046,
        5,
        16,
      );
      for (let j = 1; j < 36; j++) {
        const q = j / 36,
          tension = Math.sin(pi * q) ** 2;
        bend[j][1] += tension * (0.113 * Math.sin(q * 7 + dir * 1.5) + 0.027 * Math.sin(16 * q + 0.7));
        bend[j][2] += 0.19 * tension * Math.cos(8 * q + dir);
      }
      bud(v, bend[36], 5, 0.078, 5);
      const saved = seed;
      oliveFork(bend[19], [x - dir*.68,y + (dir > 0 ? .43 : .23),z - .87], 2, .65, dir);
      oliveFork(bend[31], [x + dir*.79,y - .31,z + .51], 5, .61, dir);
      foliage(bend[36], 5, 0.59);
      for (const [i, dx, dy, dz] of [
        [15, -0.61, dir > 0 ? 0.15 : -0.59, -0.76],
        [24, 0.61, -0.26, -0.52],
        [29, 0.34, 0.11, 0.52],
        [33, dir > 0 ? 1.33 : 0.94, dir > 0 ? -0.11 : 0.28, -0.21],
        [27, dir > 0 ? 0.69 : 0.96, dir > 0 ? 0.43 : -0.54, -0.47],
      ]) {
        const off = arch(bend[i], [x + dx * dir, y + dy, z + dz], 5, 0.066, i === 27 ? 0.61 : 0.51, 0.31);
        foliage(off[19], 5, 0.34, 4);
        if (i === 27 || i === 15) {
          const [sx, sy, sz] = off[19];
          arch(
            off[19],
            [sx + dir * 0.39, sy + (i === 15 ? 0.43 : dir > 0 ? -0.3 : 0.12), sz + 0.34],
            5,
            0.035,
            0.43,
            0.08,
          );
        }
      }
      seed = saved;
    }
    spray('japheth', N, [-3.42, -0.57, -1.48], 3, 0.11, 3.3, book.japheth.children, 8);
    spray('ham', N, [3.55, -0.56, -1.7], 5, 0.11, 2.8, book.ham.children, 8);
    spray(
      'shem',
      fork.shem,
      [-1.88, -0.25, 1.87],
      2,
      0.104,
      2.7,
      book.shem.children.filter((x) => x !== 'arphaxad'),
      8,
    );
    for (const [v, x, z, mat] of [
      ['esau', 2.55, 1.73, 5],
      ['nahor_haran', -2.57, -2.1, 2],
    ]) {
      if (!book[v]) continue;
      const origin = fork[v === 'esau' ? 'isaac' : 'terah'];
      const end = [x, 0.51, z];
      arch(origin, end, mat, 0.1, 0.55);
      bud(v, end, mat, 0.078, 3.5);
    }
    const lines = sons.filter((s) => s !== 'judah');
    lines.forEach((v, k) => {
      const a = (k / lines.length) * 2 * pi - 0.38;
      const to = [Math.cos(a) * 3.42, 0.84 + Math.cos(a * 2) * 0.38 + rand() * 0.42, Math.sin(a) * 3.23];
      const partner = book[v].mother;
      const mat = partner === 'leah' ? 3 : partner === 'rachel' ? 2 : 5;
      const branchPath = arch(J, to, mat, 0.105, Math.abs(to[0]) < 1.6 ? 0.31 : 0.58);
      for (let j = 0; j < 2; j++) {
        const alt = branchPath[14 + 4 * j],
          r = 3.12 + rand() * 0.95,
          b = a + (j - 0.5) * 0.5;
        const tip = [r * Math.cos(b), to[1] + 0.03 + rand() * 0.68, r * Math.sin(b)];
        if (Math.abs(tip[0]) > 1.45) arch(alt, tip, mat, 0.036, 0.55, 0.27);
      }
      bud(
        v,
        to,
        mat,
        0.09,
        v === 'levi' || v === 'joseph' ? 7 : v === 'reuben' || v === 'benjamin' ? 4 : 2.5,
      );
      if (Math.abs(to[0]) > 2.45) {
        const dir = Math.sign(to[0]);
        fan(
          branchPath[20],
          [dir * (3.53 + 0.31 * Math.cos(a * 3)), to[1] + 0.64, to[2] * 0.83],
          mat,
          0.51,
          dir,
        );
      }
      if (v === 'levi') {
        const end = [to[0] * 1.17, 2.12, to[2] * 1.05];
        const walk = arch(to, end, 4, 0.049, 0.54);
        beads(['levi', ...downward('levi', 'moses').map((s) => s.id)], walk, 4, 2);
        for (let b = 4; b <= 24; b += 3) {
          const bp = walk[b];
          blossoms.push({
            p: [bp[0], bp[1] + 0.05, bp[2]],
            a: b * 0.9,
            scale: 0.062,
            mat: b % 6 === 0 ? 6 : 8,
          });
        }
        bud('moses', end, 4, 0.086, 6);
      }
      if (Math.abs(to[0]) > 1.9) foliage(branchPath[18], mat, 0.34, 4);
    });
    gospels(D, H, false);
    // Keep an explicit joint for each person. A twig always terminates at a real
    // adjacent person, never at the nearest node by Euclidean distance.
    const positions = new Map(points.map((pt) => [pt.name, pt.p]));
    function twig(person, relative, pos, mat = 2, rank = 3) {
      const start = positions.get(relative);
      const edge = index
        .get(person)
        ?.find((r) => r.id === relative && !conflict(r.e) && !interpretation(r.e));
      if (!start || !edge || positions.has(person))
        throw Error('Unresolved branch: ' + person + ' / ' + relative);
      const [x, y, z] = pos;
      const path = run(
        start,
        [start[0], start[1] + (y - start[1]) * 0.6, start[2] + (z - start[2]) * 0.44],
        [x * 0.86 + start[0] * 0.14, y - 0.07, z],
        pos,
        20,
      );
      branch(path, 0.029, 0.012, mat, 7);
      bud(person, pos, mat, 0.082, rank);
      positions.set(person, pos);
      if (book[person].gender === 'f' && person !== 'mary') {
        blossoms.push({ p: [x, y + 0.038, z], a: x + z, scale: 0.091, mat: 8 });
        foliage(pos, mat, 0.24, 3);
      }
    }
    twig('eve', 'seth', [-0.88, -2.62, 0.41], 3);
    twig('cainan_2', 'arphaxad', [-1.28, -0.85, 0.85], 3);
    twig('nimrod', 'cush', [4.07, 0.91, -0.52], 5);
    twig('sarah', 'isaac', [1.18, -0.56, 0.84], 3, 6.1);
    twig('rebekah', 'jacob', [-1.11, -0.18, 0.88], 3);
    twig('bethuel', book.nahor_haran ? 'nahor_haran' : 'rebekah', [-2.08, 0.17, -1.62]);
    twig('laban', 'bethuel', [-1.57, 0.23, -1.71]);
    twig('leah', 'laban', [-1.29, 0.43, -1.09], 3);
    // The sons flank their mother in plan. Standing her behind them keeps
    // both paths through the parents readable when viewed from above.
    const [joseph, benjamin] = ['joseph', 'benjamin'].map((name) => positions.get(name));
    const mx = (joseph[0] + benjamin[0]) / 2,
      mz = (joseph[2] + benjamin[2]) / 2;
    const outset = 1 + 1.02 / Math.hypot(mx, mz);
    twig('rachel', 'laban', [mx * outset, 0.56, mz * outset], 2);
    twig('kohath', 'levi', [2.89, 1.36, 1.71], 4);
    twig('amram', 'kohath', [3.13, 1.61, 1.87], 4);
    twig('aaron', 'amram', [3.59, 1.84, 1.63], 4);
    twig('miriam', 'jochebed', [2.28, 2.1, 2.69], 3);
    twig('eleazar', 'aaron', [3.75, 2.15, 1.21], 4);
    twig('phinehas', 'eleazar', [3.51, 2.39, 0.94], 4);
    twig('tamar', 'perez', [0.87, 0.35, 1.61], 3);
    twig('rahab', 'boaz', [-1.43, 0.95, 0.81], 3);
    twig('ruth', 'obed', [1.45, 1.02, 0.92], 3, 5);
    twig('bathsheba', 'solomon', [-1.04, 1.42, 1.57], 3);
    twig('mary', 'jesus', [1.01, 2.79, 0.39], 3, 5);
    if (positions.size !== people.length || points.length !== positions.size)
      throw Error('Incomplete 3D index');
  } else {
    const P = [0, -0.52, 0];
    const rel = index.get(id).filter((t) => !conflict(t.e));
    const lower = rel.filter((t) => t.e.to === id && t.e.kind !== 'spouse');
    const upper = rel.filter((t) => t.e.from === id && t.e.kind !== 'spouse');
    const wives = rel.filter((t) => t.e.kind === 'spouse');
    rootSystem([0, -2.69, 0]);
    trunk(run([0, -2.74, 0], [0.67, -2.34, -0.7], [-0.65, -1.37, 0.68], P), 0.409, 0.143);
    bud(id, P, 1, 0.209, 20, '');
    lower.forEach(({ id: v, e }, i) => {
      const q = [(i ? 1 : -1) * (lower.length === 1 ? 1.98 : 2.66), -2.18, (i ? -1 : 1) * 1.25];
      const mat = e.kind === 'legal-parent' ? 4 : 3;
      const descent = arch(P, q, mat, 0.129, 0.72, -0.94);
      oliveFork(descent[17], [q[0] * .92, q[1] + .42, q[2] - .83], mat, .55, i ? 1 : -1);
      foliage(descent[20], mat, 0.37, 4);
      bud(v, q, e.kind === 'legal-parent' ? 4 : 3, 0.112, 10, interpretation(e) ? 'Толкование' : label(e, v));
    });
    wives.forEach(({ id: v, e }, i) => {
      const q = [(i ? 1 : -1) * 3.25, 0.04, 1.8];
      const tint = v === 'leah' ? 3 : v === 'rachel' ? 2 : 4;
      const marriage = arch(P, q, tint, 0.104, 0.66);
      foliage(marriage[22], tint, 0.41, 4);
      bud(v, q, tint, 0.122, 10, label(e, v));
    });
    const groups = new Map();
    for (const t of upper) {
      const other = otherParent(id, t);
      if (layer && other !== layer) continue;
      if (!groups.has(other)) groups.set(other, []);
      groups.get(other).push(t);
    }
    const clusters = [...groups].sort(([a], [b]) => layerRank(a) - layerRank(b));
    clusters.forEach(([other, children], g) => {
      const mat = other === 'unknown' ? 0 : other === 'leah' ? 3 : 2;
      const t = clusters.length === 1 ? 0 : g / (clusters.length - 1) - 0.5;
      const centered = clusters.length === 3 && other === 'unknown';
      const depth = centered ? -2.54 : clusters.length === 3 ? 0.94 : t * 5.5;
      const base = [t * 5.46, centered ? 1.58 : 0.77, depth];
      // A large household needs separate levels. Grow pairs of laterals
      // along a shared stem, retaining the depth of each maternal branch.
      const tiers = clusters.length === 3 && upper.length > 8 && children.length >= 4;
      if (tiers) {
        base[0] = centered ? 1.76 : t * 4.47;
        base[1] = centered ? 2.34 : 0.92;
      }
      const bearing = arch(P, base, mat, 0.179, 0);
      if (clusters.length > 1 || children.length > 1) {
        const dir = t > 0 ? 1 : -1;
        oliveFork(bearing[20], [base[0] + dir*.31,base[1] + .29,depth - 1.11], mat, .58, dir);
      }
      // A shoot on the back of the main fork, leaving its front open for the name.
      if (!tiers && upper.length < 6) {
        const [x, y, z] = bearing[19];
        arch(bearing[19], [x - 0.38, y + 0.41, z - 0.42], mat, 0.025, 0.42, 0.12);
      }
      if (id === 'jacob') children.sort((a, b) => sons.indexOf(a.id) - sons.indexOf(b.id));
      const spine = tiers
        ? branch(
            run(
              base,
              [base[0] - 0.23, base[1] + 0.36, depth + 0.46],
              [base[0] + 0.15, 2.26, depth - 0.47],
              [base[0], centered ? 3.26 : 2.94, depth],
              24,
            ),
            0.079,
            0.035,
            mat,
            12,
          )
        : null;
      children.forEach(({ id: v, e }, j) => {
        const dx = children.length === 1 ? 0 : j / (children.length - 1) - 0.5;
        const q = [
          base[0] +
            dx *
              (clusters.length > 1 ? Math.min(centered ? 2.5 : 2.99, 1.66 + children.length * 0.25) : 5.72),
          (centered ? 2.62 : 1.5) +
            Math.cos(dx * 3) * 0.46 +
            (children.length > 3 ? (j % 2) * (children.length > 4 ? 0.87 : 0.55) - 0.17 : 0),
          base[2] + Math.sin(dx * 3) * 0.62,
        ];
        let origin = base;
        if (tiers) {
          const side = j % 2 ? 1 : -1;
          const level = Math.floor(j / 2) / Math.max(1, Math.ceil(children.length / 2) - 1);
          origin = spine[Math.round(level * 24)];
          q[0] = base[0] + side * (centered ? 0.24 : 0.26) + 0.08 * Math.cos(j);
          if (centered) q[0] += 0.77 * level;
          q[1] = origin[1] + 0.17 + side * 0.075;
          q[2] = depth + 0.68 * Math.sin(j * 2.4 + 0.63);
        } else if (clusters.length === 3 && children.length === 2) {
          q[0] = base[0] + dx * 1.88;
          q[1] = 0.95 + j * 0.64;
        }
        const path = arch(
          origin,
          q,
          mat,
          0.085,
          tiers ? 0.47 : children.length < 5 ? 0.73 : 0.53,
          tiers ? 0.08 : 0.38,
        );
        if (clusters.length < 3 || j % 3 === 1) foliage(path[13], mat, 0.31, 4);
        if (!tiers && children.length < 5) {
          const p = path[19],
            sign = dx < 0 ? -1 : 1;
          arch(p, [p[0] + sign * 0.47, p[1] + 0.56, p[2] - 0.63], mat, 0.024, 0.52, 0.06);
        }
        if (tiers && j % 2 === 0) {
          const spray = [origin[0] - 0.44, origin[1] + 0.35, origin[2] - 0.63];
          arch(origin, spray, mat, 0.024, 0.46, 0.18);
        }
        const joint = bud(
          v,
          q,
          mat,
          0.107,
          v === 'joseph' || v === 'judah' || v === 'levi' || v === 'dan' ? 9.5 : 9,
          upper.length > 5 ? '' : interpretation(e) ? 'Толкование' : label(e, v),
        );
        // The child's twig can be grafted halfway up a shared limb. Record
        // actual spline indices so the light stops before the next sibling.
        joint.approach = new Map([[bearing, bearing.length - 1]]);
        // The legible overlay follows exactly the same wood, including the
        // partial lateral, even when another bough crosses it in projection.
        joint.familyRun = [...bearing, ...(tiers ? spine.slice(1, spine.indexOf(origin) + 1) : []),
          ...path.slice(1)];
        joint.pending = !verified(e) || interpretation(e) || variantLink(e);
        if (tiers) {
          joint.arm = j % 2 ? 1 : -1;
          const graft = spine.indexOf(origin);
          if (graft > 0) joint.approach.set(spine, graft);
        }
      });
    });
    if (!upper.length) {
      // Without a recorded child, an asymmetric olive canopy continues the
      // stem. It has no family colours on the wood and no interactive buds.
      const leader = branch(
        run(P,[.56,.54,-.58],[-.85,1.08,-.85],[.22,1.92,-.42]), .169,.038,0,18);
      for (const [j,x,y,z,size] of [
        [11,-1.96,.79,-.56,.84], [15,1.83,.63,-.25,.78],
        [18,-.83,1.34,1.43,.67], [19,1.1,1.51,-1.62,.79],
        [22,-1.33,1.65,-1.28,.72], [24,1.64,1.47,.74,.72],
        [29,-.77,1.98,.12,.76], [33,.76,2.14,-.38,.71],
      ]) oliveFork(leader[j],[x,y,z],2,size,Math.sign(x));
      foliage(leader[36],2,.68,8);
    }
  }
  // The label anchors end well inside the foliage. Cache a small set of
  // extremal leaf tips, so orbital fitting does not scan all leaves per frame.
  const outline = new Map();
  for (const { p, delta } of leaves) {
    const x = p[0] + delta[0], y = p[1] + delta[1], z = p[2] + delta[2];
    const sector = Math.round(Math.atan2(z, x) * 12 / Math.PI);
    const key = Math.floor(y * 2) * 32 + sector;
    const r2 = x*x + z*z;
    if ((outline.get(key)?.r2 ?? -1) < r2) outline.set(key, { r2, tip: [x,y,z] });
  }
  const silhouette = Array.from(outline.values(), (v) => v.tip);
  return { points, limbs, leaves, blossoms, rings, mounds, stones, portable, silhouette, summit: !id };
}

// Build static tube geometry + instanced descriptor buffers for leaves, blossoms, spheres, crowns & motes.
function tessellate(model) {
  const tau = Math.PI * 2;
  // Store the delicate tips first. Winter skips that index range in both passes
  // without allocating a second copy of the trunk, roots and landscape.
  const perennial = (l) => l.width > 0.026 || l.detail === 6;
  const limbs = model.limbs.filter((l) => !perennial(l)).concat(model.limbs.filter(perennial));
  let winterStart = 0;
  const rings = model.rings;
  const mounds = model.mounds || [];
  const stones = model.stones || [];
  const leaves = model.leaves;
  const blossoms = model.blossoms || [];
  const points = model.points;

  // Profile entries are radius, elevation, outward normal angle and inlay strength.
  const profile = [
    [0, 0.18, 0, 0],
    [0.79, 0.139, 0.11, 0],
    [1.68, 0.016, 0.14, 0],
    [1.73, 0.014, 0, 1],
    [1.76, 0.013, 0, 0],
    [1.91, 0.004, 0.12, 0],
    [1.94, 0.014, -0.4, 1],
    [1.986, 0.014, 0.49, 1],
    [2.015, -0.006, 1.3, 1],
    [2.015, -0.042, 1.62, 1],
    [1.98, -0.055, 2.4, 0.15],
    [1.98, -0.129, 1.6, 0],
    [2.004, -0.146, 1.25, 1],
    [1.985, -0.175, 2.03, 1],
    [1.81, -0.192, 2.49, 0.12],
    [1.71, -0.218, 3.14, 0.28],
    [0, -0.218, 3.14, 0.05],
  ];
  const M_SEGS = model.portable ? 112 : 192,
    M_RINGS = model.portable ? profile.length : 76;
  let totalVerts = 0,
    totalTris = 0;
  for (let li = 0; li < limbs.length; li++) {
    const l = limbs[li],
      len = l.arr.length,
      k = l.detail || 8;
    totalVerts += len * k;
    if (len > 1) totalTris += (len - 1) * k * 2;
  }
  totalVerts += stones.length * 28;
  totalTris += stones.length * 42;
  totalVerts += rings.length * 145 * 4;
  totalTris += rings.length * 144 * 4 * 2;
  totalVerts += mounds.length * (M_RINGS * M_SEGS + (model.portable ? 0 : 1));
  totalTris += mounds.length * ((M_RINGS - 1) * M_SEGS * 2 + (model.portable ? 0 : M_SEGS));

  const pos = new Float32Array(totalVerts * 9);
  const tri = new Uint32Array(totalTris * 3);
  let vp = 0,
    tp = 0,
    vCount = 0;

  function pushVert(px, py, pz, nx, ny, nz, mat, u = 0, v = 0) {
    const o = vp;
    pos[o] = px;
    pos[o + 1] = py;
    pos[o + 2] = pz;
    pos[o + 3] = nx;
    pos[o + 4] = ny;
    pos[o + 5] = nz;
    pos[o + 6] = mat;
    pos[o + 7] = u;
    pos[o + 8] = v;
    vp = o + 9;
    return vCount++;
  }
  function pushQuad(a, b, c, d) {
    const o = tp;
    tri[o] = a;
    tri[o + 1] = b;
    tri[o + 2] = c;
    tri[o + 3] = a;
    tri[o + 4] = c;
    tri[o + 5] = d;
    tp = o + 6;
  }
  // Raised lips around old pruning scars. Circumferential distance wraps at the seam.
  const scars = [
    [0.196, 0.96, 0.46, 0.046],
    [0.327, 3.8, 0.53, 0.059],
    [0.485, 5.86, 0.41, 0.035],
    [0.64, 2.4, 0.51, 0.041],
    [0.835, 0.33, 0.52, 0.034],
  ];
  function barkNormals(base, k, last) {
    for (let i = 0; i <= last; i++) {
      const row = base + i * k;
      for (let j = 0; j < k; j++) {
        const v = 9 * (row + j),
          a = 9 * (row + ((j + k - 1) % k)),
          b = 9 * (row + ((j + 1) % k));
        const c = i === 0 ? v : v - 9 * k,
          d = i === last ? v : v + 9 * k;
        const ax = pos[b] - pos[a],
          ay = pos[b + 1] - pos[a + 1],
          az = pos[b + 2] - pos[a + 2];
        const bx = pos[d] - pos[c],
          by = pos[d + 1] - pos[c + 1],
          bz = pos[d + 2] - pos[c + 2];
        const x = ay * bz - az * by,
          y = az * bx - ax * bz,
          z = ax * by - ay * bx;
        const length = Math.hypot(x, y, z);
        if (length < 1e-8) continue;
        const gain = (x * pos[v + 3] + y * pos[v + 4] + z * pos[v + 5] < 0 ? -1 : 1) / length;
        pos[v + 3] = x * gain;
        pos[v + 4] = y * gain;
        pos[v + 5] = z * gain;
      }
    }
  }
  function tube(arr, width, end, mat, k) {
    const base = vCount,
      len = arr.length,
      last = len - 1;
    let ux = 0,
      uy = 0,
      uz = 0,
      hasU = false;
    for (let i = 0; i < len; i++) {
      const pNext = arr[i < last ? i + 1 : last];
      const pPrev = arr[i > 0 ? i - 1 : 0];
      let dx = pNext[0] - pPrev[0],
        dy = pNext[1] - pPrev[1],
        dz = pNext[2] - pPrev[2];
      let dm = Math.hypot(dx, dy, dz) || 1;
      dx /= dm;
      dy /= dm;
      dz /= dm;
      if (!hasU) {
        if (Math.abs(dz) < 0.9) {
          ux = 0;
          uy = 0;
          uz = 1;
        } else {
          ux = 0;
          uy = 1;
          uz = 0;
        }
        hasU = true;
      }
      let vx = dy * uz - dz * uy,
        vy = dz * ux - dx * uz,
        vz = dx * uy - dy * ux;
      const vm = Math.hypot(vx, vy, vz) || 1;
      vx /= vm;
      vy /= vm;
      vz /= vm;
      ux = vy * dz - vz * dy;
      uy = vz * dx - vx * dz;
      uz = vx * dy - vy * dx;

      const along = i / last,
        bole = k === 52,
        root = k === 22;
      const r =
        (end + (width - end) * Math.pow(1 - along, bole ? 1.13 : 0.85)) *
        (bole ? 1 + 0.26 * Math.exp(-along * 11) + 0.046 * Math.cos(26 * along) : 1);
      const cur = arr[i],
        cx = cur[0],
        cy = cur[1],
        cz = cur[2];
      for (let j = 0; j < k; j++) {
        const a = (tau * j) / k,
          ca = Math.cos(a),
          sa = Math.sin(a);
        const nx = ux * ca + vx * sa,
          ny = uy * ca + vy * sa,
          nz = uz * ca + vz * sa;
        let radius = r,
          slope = 0,
          kind = mat;
        let grainAngle = a + along * 0.54;
        if (bole || root) {
          // Low frequency torsion carries the broad ribs, curls and fine fibres together.
          const twist =
            a +
            (bole ? 1.21 : 0.54) * along +
            0.148 * Math.sin(11 * along + a * 2) +
            0.052 * Math.sin(23 * along - a * 3);
          let scar = 0,
            curl = 0;
          if (bole && last >= 100) {
            for (const [t0, theta, w, h] of scars) {
              const t = (along - t0) / h;
              if (Math.abs(t) > 2.6) continue;
              const delta = a - theta + 0.18 * t;
              const x = Math.atan2(Math.sin(delta), Math.cos(delta)) / w;
              const rr = x * x + t * t;
              curl += 0.91 * x * Math.exp(-rr * 0.88);
              scar += 0.145 * Math.exp(-5 * (rr - 0.79) ** 2) - 0.18 * Math.exp(-5 * rr);
            }
          }
          grainAngle = twist + curl;
          const cleft = Math.max(0, Math.sin(6 * grainAngle + 2 * Math.cos(twist + along * 8)));
          const folds =
            0.123 * Math.cos(4 * grainAngle) +
            0.05 * Math.sin(9 * grainAngle + along * 7) -
            0.116 * cleft ** 5;
          const relief = folds + scar + 0.024 * Math.cos(13 * grainAngle + along * 13);
          radius *= 1 + (bole ? 1 : 0.74) * relief;
          kind = -1.52 - 2.85 * Math.max(-0.25, Math.min(0.24, relief));
        } else if (width > 0.055 && k >= 8) {
          const phase = a + along * 0.73 + 0.08 * Math.sin(14 * along + 2 * a);
          const f = phase * 5 + Math.sin(7 * along + a * 2);
          const g = phase * 9 + 1.4 * Math.sin(19 * along);
          const lobe = 0.104 * Math.cos(f) + 0.043 * Math.sin(g) + 0.029 * Math.cos(phase * 14);
          const shoulder = Math.exp(-((along - 0.18) ** 2) * 68);
          const collar =
            1 +
            0.34 * Math.exp(-along * 11) +
            shoulder * (0.15 + 0.09 * Math.sin(phase * 3)) +
            0.054 * Math.sin(along * 13 + 2 * phase);
          radius *= collar * (1 + 0.88 * lobe);
          grainAngle = phase;
          slope = (0.48 * Math.sin(f) - 0.38 * Math.cos(g) + 0.2 * Math.sin(phase * 14)) * 0.43;
          if (mat === 0) kind = -1.5 - lobe * 2.85;
        }
        const at = pushVert(
          cx + nx * radius,
          cy + ny * radius,
          cz + nz * radius,
          nx + slope * (vx * ca - ux * sa),
          ny + slope * (vy * ca - uy * sa),
          nz + slope * (vz * ca - uz * sa),
          kind,
          Math.cos(grainAngle),
          Math.sin(grainAngle),
        );
        if (i) {
          const next = base + i * k + ((j + 1) % k);
          pushQuad(at - k, next - k, next, at);
        }
      }
    }
    if (k >= 14) barkNormals(base, k, last);
  }
  // A pickup is tied to the exact joint object. Screen proximity and branch
  // crossings cannot turn a neighbour into part of the trace.
  const owners = new Map(points.map((pt) => [pt.p, pt.name]));
  const traces = new Map();
  const grafts = new Map();
  for (const pt of points) {
    if (!pt.approach) continue;
    for (const [arr, stop] of pt.approach) {
      if (!grafts.has(arr)) grafts.set(arr, []);
      grafts.get(arr).push([pt.name, stop]);
    }
  }
  for (const l of limbs) {
    const k = l.detail || 8;
    if (l.width > 0.026) {
      for (const [name, stop] of grafts.get(l.arr) || []) {
        const span = traces.get(name) || [];
        span.push(vCount, vCount + k * (stop + 1));
        traces.set(name, span);
      }
      for (let j = 1; j < l.arr.length; j++) {
        const name = owners.get(l.arr[j]);
        if (!name) continue;
        const span = traces.get(name) || [];
        if (span.length < (model.summit ? 4 : 6)) span.push(vCount, vCount + k * (j + 1));
        traces.set(name, span);
      }
    }
    tube(l.arr, l.width, l.end, l.mat, k);
    if (!perennial(l)) winterStart = tp;
  }
  // The two lists have their own channels. At the summit show both together.
  if (model.summit && traces.has('joseph_nt')) traces.set('jesus', traces.get('joseph_nt'));
  const ringArr = Array.from({ length: 145 }, () => [0, 0, 0]);
  for (let ri = 0; ri < rings.length; ri++) {
    const y = rings[ri][0],
      r = rings[ri][1];
    for (let j = 0; j < 145; j++) {
      const a = (tau * j) / 144;
      ringArr[j][0] = r * Math.cos(a);
      ringArr[j][1] = y;
      ringArr[j][2] = r * Math.sin(a);
    }
    tube(ringArr, 0.01, 0.01, 1, 4);
  }

  const groundStart = tp;
  for (const [x, y, z, size, seed] of stones) {
    const base = vCount;
    for (let row = 0; row < 4; row++) {
      const b = -0.57 + row * 0.715;
      for (let k = 0; k < 7; k++) {
        const a = (tau * k) / 7 + seed,
          uneven = 1 + 0.206 * Math.sin(a * 3 + seed * 3);
        const nx = Math.cos(a) * Math.cos(b),
          ny = Math.sin(b),
          nz = Math.sin(a) * Math.cos(b);
        const r = size * uneven;
        const u = pushVert(x + nx * r, y + ny * r * 0.74, z + nz * r * 0.87, nx, ny * 1.37, nz, 11);
        const v = base + row * 7 + ((k + 1) % 7);
        if (row) pushQuad(u - 7, v - 7, v, u);
      }
    }
  }
  for (const [mx, my, mz] of mounds) {
    if (model.portable) {
      for (const [r, dy, angle, trim] of profile) {
        const base = vCount;
        for (let i = 0; i < M_SEGS; i++) {
          const a = (tau * i) / M_SEGS,
            c = Math.cos(a),
            q = Math.sin(a);
          const u = pushVert(
            mx + c * r,
            my + dy,
            mz + q * r,
            c * Math.sin(angle),
            Math.cos(angle),
            q * Math.sin(angle),
            12 + trim,
          );
          const v = base + ((i + 1) % M_SEGS);
          if (r !== 0 || dy < 0) pushQuad(u - M_SEGS, v - M_SEGS, v, u);
        }
      }
      continue;
    }
    // Bake root contact in the soil's own x/z coordinates, independent of orbit.
    const contacts = new Float32Array(129 * 129);
    for (const { arr, width, detail } of limbs) {
      if (detail !== 22 && detail !== 10) continue;
      arr.forEach(([x, y, z], i) => {
        if (y < my + hillside(x, z) - 0.06) return;
        const radius = 24 * (0.068 + width * 1.9 * (1 - i / arr.length));
        const u = 64 + x * 24,
          v = 64 + z * 24;
        for (let l = Math.max(0, Math.floor(v - radius)); l <= Math.min(v + radius, 128); l++) {
          for (let k = Math.max(0, Math.floor(u - radius)); k <= Math.min(u + radius, 128); k++) {
            const t = 1 - ((u - k) ** 2 + (v - l) ** 2) / (radius * radius);
            contacts[l * 129 + k] = Math.max(contacts[l * 129 + k], 0.39 * t);
          }
        }
      });
    }
    const pole = pushVert(mx, my + hillside(0, 0), mz, 0, 1, 0, 7);
    for (let j = 1; j <= M_RINGS; j++) {
      const radius = 0.043 * j + 0.00045 * j * j + 0.004 * Math.max(0, j - 42) ** 2;
      const base = vCount;
      for (let i = 0; i < M_SEGS; i++) {
        const a = (tau * i) / M_SEGS,
          x = radius * Math.cos(a),
          z = radius * Math.sin(a);
        const e = 0.022,
          nx = hillside(x - e, z) - hillside(x + e, z),
          nz = hillside(x, z - e) - hillside(x, z + e);
        const contact =
          radius < 2.66 ? contacts[(64 + Math.round(z * 24)) * 129 + 64 + Math.round(x * 24)] : 0;
        pushVert(mx + x, my + hillside(x, z), mz + z, nx, 2 * e, nz, 7 + contact);
        const u = base + i,
          v = base + ((i + 1) % M_SEGS);
        if (j === 1) {
          tri[tp++] = pole;
          tri[tp++] = v;
          tri[tp++] = u;
        } else pushQuad(u - M_SEGS, v - M_SEGS, v, u);
      }
    }
  }
  // Deposit the semi-transparent hillside first. Its depth must mask the parts
  // of roots hidden in the slope even where the colour dissolves into the valley.
  if (mounds.length && !model.portable) {
    const ground = tri.slice(groundStart);
    tri.copyWithin(ground.length, 0, groundStart);
    tri.set(ground);
  }
  // Instance buffer for leaves: [px, py, pz, dx, dy, dz, a, mat, scale] (9 floats per leaf)
  const leafInst = new Float32Array(leaves.length * 9);
  for (let i = 0; i < leaves.length; i++) {
    const lf = leaves[i],
      o = i * 9;
    leafInst[o] = lf.p[0];
    leafInst[o + 1] = lf.p[1];
    leafInst[o + 2] = lf.p[2];
    leafInst[o + 3] = lf.delta[0];
    leafInst[o + 4] = lf.delta[1];
    leafInst[o + 5] = lf.delta[2];
    leafInst[o + 6] = lf.a;
    leafInst[o + 7] = lf.mat;
    leafInst[o + 8] = lf.scale;
  }

  // Instance buffer for almond blossoms ("Aaron's budding rod"): [px, py, pz, scale, mat, angle] (6 floats)
  const blossomInst = new Float32Array(blossoms.length * 6);
  for (let i = 0; i < blossoms.length; i++) {
    const bl = blossoms[i],
      o = i * 6;
    blossomInst[o] = bl.p[0];
    blossomInst[o + 1] = bl.p[1];
    blossomInst[o + 2] = bl.p[2];
    blossomInst[o + 3] = bl.scale;
    blossomInst[o + 4] = bl.mat;
    blossomInst[o + 5] = bl.a;
  }

  // Instance buffer for golden light motes floating softly around the canopy: 190 * [px, py, pz, seed, size]
  const moteCount = 190;
  const moteInst = new Float32Array(moteCount * 5);
  let mSeed = 9187;
  const mRand = () => (mSeed = (Math.imul(mSeed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < moteCount; i++) {
    const o = i * 5;
    const ang = mRand() * tau;
    const rad = i < 34 ? 0.32 + mRand() * 1.18 : 0.95 + mRand() * 3.45;
    const py = i < 34 ? 2.42 + mRand() * 1.62 : -2.3 + mRand() * 5.95;
    moteInst[o] = Math.cos(ang) * rad;
    moteInst[o + 1] = py;
    moteInst[o + 2] = Math.sin(ang) * rad;
    moteInst[o + 3] = mRand() * tau;
    moteInst[o + 4] = i < 34 ? 0.048 + mRand() * 0.036 : 0.025 + mRand() * 0.036;
  }

  // Instance buffer for person spheres: [px, py, pz, size, mat] (5 floats per sphere)
  // A single, hollow diadem replaces the sphere at the Gospel terminus.
  // Local family charts use the ordinary marker, including the family of Jesus.
  const sphereInst = new Float32Array(points.length * 5);
  let spheres = 0;
  let crownInst = new Float32Array(0);
  for (const pt of points) {
    if (model.summit && pt.name === 'jesus') {
      crownInst = new Float32Array([...pt.p, pt.size, 10]);
    } else {
      sphereInst.set([...pt.p, pt.size, pt.rank >= 5 ? 6 : 1], spheres++ * 5);
    }
  }

  return [
    pos,
    tri,
    leafInst,
    sphereInst,
    leaves.length,
    spheres,
    crownInst,
    crownInst.length / 5,
    blossomInst,
    blossoms.length,
    moteInst,
    moteCount,
    traces,
    winterStart,
  ];
}

// Unit geometries for GPU instancing (built once)
let _unitSphere, _unitLeaf, _unitCrown, _unitBlossom, _unitQuad;
function getUnitBlossom() {
  if (_unitBlossom) return _unitBlossom;
  // 5-petal almond blossom ("Aaron's rod")
  const petals = 5;
  const tau = Math.PI * 2;
  const verts = [];
  const tris = [];
  for (let i = 0; i < petals; i++) {
    const a = (i * tau) / petals;
    const da = tau / (petals * 2.1);
    const ca = Math.cos(a),
      sa = Math.sin(a);
    const cl = Math.cos(a - da),
      sl = Math.sin(a - da);
    const cr = Math.cos(a + da),
      sr = Math.sin(a + da);
    const base = verts.length / 6;
    const pts = [
      [0, 0.02, 0, 0, 1, 0],
      [cl * 0.72, 0.24, sl * 0.72, cl * 0.3, 0.9, sl * 0.3],
      [ca * 1.05, 0.34, sa * 1.05, ca * 0.4, 0.85, sa * 0.4],
      [cr * 0.72, 0.24, sr * 0.72, cr * 0.3, 0.9, sr * 0.3],
    ];
    for (const pt of pts) {
      const nm = Math.hypot(pt[3], pt[4], pt[5]) || 1;
      verts.push(pt[0], pt[1], pt[2], pt[3] / nm, pt[4] / nm, pt[5] / nm);
    }
    tris.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  _unitBlossom = { verts: new Float32Array(verts), tris: new Uint16Array(tris) };
  return _unitBlossom;
}
function getUnitQuad() {
  if (_unitQuad) return _unitQuad;
  _unitQuad = {
    verts: new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]),
    tris: new Uint16Array([0, 1, 2, 0, 2, 3]),
  };
  return _unitQuad;
}
function getUnitSphere() {
  if (_unitSphere) return _unitSphere;
  const n = 16,
    tau = Math.PI * 2;
  const verts = new Float32Array((n / 2 + 1) * n * 6);
  const tris = new Uint16Array((n / 2) * n * 6);
  let vp = 0,
    tp = 0;
  for (let i = 0; i <= n / 2; i++) {
    const lat = (i * tau) / n,
      slat = Math.sin(lat),
      clat = Math.cos(lat);
    for (let j = 0; j < n; j++) {
      const lon = (j * tau) / n;
      const vx = Math.cos(lon) * slat,
        vy = clat,
        vz = Math.sin(lon) * slat;
      verts[vp++] = vx;
      verts[vp++] = vy;
      verts[vp++] = vz;
      verts[vp++] = vx;
      verts[vp++] = vy;
      verts[vp++] = vz;
      if (i) {
        const at = i * n + j;
        const next = i * n + ((j + 1) % n);
        tris[tp++] = at - n;
        tris[tp++] = next - n;
        tris[tp++] = next;
        tris[tp++] = at - n;
        tris[tp++] = next;
        tris[tp++] = at;
      }
    }
  }
  _unitSphere = { verts, tris };
  return _unitSphere;
}
function getUnitLeaf() {
  if (_unitLeaf) return _unitLeaf;
  // Pairs of half blades meet along a folded rib. A short petiole opens
  // into a rounded shoulder before the recurved point.
  const stations = [
    [0, 0, 0, 0],
    [0.09, 0.038, 0.017, 0.026],
    [0.28, 0.17, 0.045, 0.094],
    [0.54, 0.223, 0.049, 0.127],
    [0.77, 0.175, 0.014, 0.072],
    [0.92, 0.084, -0.037, -0.012],
    [1, 0, -0.073, -0.073],
  ];
  const spec = [],
    faces = [];
  for (const sign of [-1, 1]) {
    const start = spec.length / 4;
    for (const [t, width, edge, rib] of stations) {
      const i = spec.length / 4;
      spec.push(t, width, edge, sign, t, 0, rib, sign);
      if (i === start) continue;
      if (i > start + 2) faces.push(i - 2, i, i - 1);
      if (t < 1) faces.push(i - 1, i, i + 1);
    }
  }
  const verts = new Float32Array(spec);
  const tris = new Uint16Array(faces);
  // Four stations preserve the central fold in a distant spray. The extra
  // index range shares the exact endpoints, normals and UVs of the close view.
  const far = [];
  for (const i of [0, stations.length * 2]) {
    far.push(i + 1, i + 4, i + 5, i + 4, i + 8, i + 5, i + 5, i + 8, i + 9, i + 8, i + 12, i + 9);
  }
  _unitLeaf = { verts, tris, both: new Uint16Array([...tris, ...far]), farCount: far.length };
  return _unitLeaf;
}
function getUnitCrown() {
  if (_unitCrown) return _unitCrown;
  // Embossed foot, scalloped wall, rolled rim and a dark inner surface.
  // Rings share edges and the eight tips rotate with the tree.
  const verts = [],
    tris = [],
    count = 8,
    segments = 16 * count;
  function lathe(profile, n = segments, x = 0, z = 0) {
    const base = verts.length / 6;
    for (let i = 0; i < n; i++) {
      const a = (i * 2 * Math.PI) / n,
        ca = Math.cos(a),
        sa = Math.sin(a);
      const crest = Math.pow(0.5 + 0.5 * Math.cos(a * count), 2.1);
      const rows = profile(crest, Math.sin(a * count));
      for (let j = 0; j < rows.length; j++) {
        const [r, h, tilt, twist = 0] = rows[j],
          nr = Math.cos(tilt),
          ny = Math.sin(tilt);
        verts.push(x + ca * r, h, z + sa * r, nr * ca - twist * sa, ny, nr * sa + twist * ca);
        if (!j) continue;
        const u = base + i * rows.length + j,
          v = base + ((i + 1) % n) * rows.length + j;
        tris.push(u - 1, u, v, v, v - 1, u - 1);
      }
    }
  }
  lathe((c, s) => [
    [0.49, -0.45, -1.5],
    [0.74, -0.45, -1.4],
    [0.81, -0.4, -0.54],
    [0.81, -0.35, 0.8],
    [0.76, -0.33, 1],
    [0.78, -0.29, -0.5],
    [0.8, -0.2, 0.35],
    [0.85, -0.17, -0.79],
    [0.86, -0.11, 0.68],
    [0.82, -0.09, 0.85],
    [0.88 + 0.09 * c, 0.01 + 0.6 * c, -0.23, -0.47 * s],
    [0.91 + 0.09 * c, 0.06 + 0.6 * c, 0.22, -0.47 * s],
    [0.88 + 0.09 * c, 0.1 + 0.6 * c, 1.3, -0.56 * s],
    [0.82 + 0.09 * c, 0.07 + 0.6 * c, 2.85],
    [0.7, -0.34, 3],
    [0.49, -0.44, 2.4],
  ]);
  for (let i = 0; i < count; i++) {
    const a = (2 * Math.PI * i) / count;
    lathe(
      () =>
        Array.from({ length: 7 }, (_, j) => {
          const t = Math.PI * (j / 6 - 0.5);
          return [0.081 * Math.cos(t), 0.724 + 0.084 * Math.sin(t), t];
        }),
      10,
      0.96 * Math.cos(a),
      0.96 * Math.sin(a),
    );
  }
  _unitCrown = { verts: new Float32Array(verts), tris: new Uint16Array(tris) };
  return _unitCrown;
}

const vertexView = `#version 300 es`;
const forestVert = `
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in float kind;
layout(location=3) in vec2 grain;
uniform highp ivec4 uWood;
uniform highp ivec2 uTwig;
uniform vec4 orbit;
uniform vec4 frame;
uniform float yScale;
out vec3 N;
out vec3 worldPos;
out float metal;
out float depth;
out vec2 leafCoord;
out float onBough;
vec3 camera(vec3 p){
 float x=p.x*orbit.x-p.z*orbit.y;
 float z=p.z*orbit.x+p.x*orbit.y;
 return vec3(x,p.y*orbit.z-z*orbit.w,z*orbit.z+p.y*orbit.w);
}
void main(){
 vec3 sp=vec3(position.x, position.y*yScale, position.z);
 vec3 q=camera(sp);
 depth=q.z;
 onBough=((gl_VertexID>=uWood.x && gl_VertexID<uWood.y) ||
   (gl_VertexID>=uWood.z && gl_VertexID<uWood.w) ||
   (gl_VertexID>=uTwig.x && gl_VertexID<uTwig.y)) ? 1. : 0.;
 float d=1.-q.z/23.;
 gl_Position=vec4(q.xy*frame.xy+frame.zw*d,-q.z*.088,d);
 N=camera(vec3(normal.x,normal.y/yScale,normal.z)); worldPos=sp; metal=kind; leafCoord=vec2(-2.,0.)+grain;
}`;

const leafInstVert = `
layout(location=0) in vec4 localSpec; // (tAlong, wingAmp, normalLift, sideSign)
layout(location=1) in vec3 instPos;
layout(location=2) in vec3 instDelta;
layout(location=3) in vec3 instMeta;  // (angle, mat, scale)
uniform vec4 orbit;
uniform vec4 frame;
uniform float yScale;
out vec3 N;
out vec3 worldPos;
out float metal;
out float depth;
out vec2 leafCoord;
out float onBough;
vec3 camera(vec3 p){
 float x=p.x*orbit.x-p.z*orbit.y;
 float z=p.z*orbit.x+p.x*orbit.y;
 return vec3(x,p.y*orbit.z-z*orbit.w,z*orbit.z+p.y*orbit.w);
}
void main(){
 float a=instMeta.x, sc=instMeta.z;
 // The wing axis is perpendicular to the actual growth direction, including polar arrangements.
 vec3 ax=normalize(vec3(-instDelta.z,0.,instDelta.x)+vec3(1e-6));
 vec3 d=vec3(instDelta.x, instDelta.y*yScale, instDelta.z);
 vec3 n0=normalize(cross(ax, d)+vec3(1e-5));
 vec3 p0=vec3(instPos.x, instPos.y*yScale, instPos.z);
 // Grow the silver face at an individual angle rather than displaying all edges at once.
 float roll=.82*sin(a*5.+instPos.y*8.)+.54*(localSpec.x-.48);
 vec3 wing=ax*cos(roll)+n0*sin(roll);
 n0=n0*cos(roll)-ax*sin(roll);
 vec3 wp=p0 + d*localSpec.x + wing*(localSpec.w*sc*localSpec.y*(1.32+.14*sin(3.*a+instPos.z))) + n0*(sc*localSpec.z);
 float flutter=.10*sin(a*7.+localSpec.x*2.7);
 vec3 wn=normalize(n0+wing*(localSpec.w*(.04+localSpec.y*1.9)+flutter)+normalize(d)*(localSpec.x-.42)*.95);
 vec3 q=camera(wp);
 depth=q.z; onBough=0.;
 float persp=1.-q.z/23.;
 gl_Position=vec4(q.xy*frame.xy+frame.zw*persp,-q.z*.088,persp);
 N=camera(wn); worldPos=wp; metal=instMeta.y; leafCoord=vec2(localSpec.x, localSpec.y*5.2);
}`;

const sphereInstVert = `#version 300 es
layout(location=0) in vec3 unitPos;
layout(location=1) in vec3 unitNorm;
layout(location=2) in vec3 instPos;
layout(location=3) in vec2 instMeta; // (size, mat)
uniform vec4 orbit;
uniform vec4 frame;
uniform float yScale;
out vec3 N;
out vec3 worldPos;
out float metal;
out float depth;
out vec2 leafCoord;
out float onBough;
vec3 camera(vec3 p){
 float x=p.x*orbit.x-p.z*orbit.y;
 float z=p.z*orbit.x+p.x*orbit.y;
 return vec3(x,p.y*orbit.z-z*orbit.w,z*orbit.z+p.y*orbit.w);
}
void main(){
 vec3 wp=vec3(instPos.x, instPos.y*yScale, instPos.z) + unitPos*instMeta.x;
 vec3 q=camera(wp);
 depth=q.z; onBough=0.;
 float persp=1.-q.z/23.;
 gl_Position=vec4(q.xy*frame.xy+frame.zw*persp,-q.z*.088,persp);
 N=camera(unitNorm); worldPos=wp; metal=instMeta.y; leafCoord=vec2(-1.,0.);
}`;

const blossomInstVert = `#version 300 es
layout(location=0) in vec3 unitPos;
layout(location=1) in vec3 unitNorm;
layout(location=2) in vec3 instPos;
layout(location=3) in vec3 instMeta; // (scale, mat, angle)
uniform vec4 orbit;
uniform vec4 frame;
uniform float yScale;
out vec3 N;
out vec3 worldPos;
out float metal;
out float depth;
out vec2 leafCoord;
out float onBough;
vec3 camera(vec3 p){
 float x=p.x*orbit.x-p.z*orbit.y;
 float z=p.z*orbit.x+p.x*orbit.y;
 return vec3(x,p.y*orbit.z-z*orbit.w,z*orbit.z+p.y*orbit.w);
}
void main(){
 float ca=cos(instMeta.z), sa=sin(instMeta.z);
 vec3 rp=vec3(unitPos.x*ca - unitPos.z*sa, unitPos.y, unitPos.z*ca + unitPos.x*sa);
 vec3 rn=vec3(unitNorm.x*ca - unitNorm.z*sa, unitNorm.y, unitNorm.z*ca + unitNorm.x*sa);
 vec3 wp=vec3(instPos.x, instPos.y*yScale, instPos.z) + rp*instMeta.x;
 vec3 q=camera(wp);
 depth=q.z; onBough=0.;
 float persp=1.-q.z/23.;
 gl_Position=vec4(q.xy*frame.xy+frame.zw*persp,-q.z*.088,persp);
 N=camera(rn); worldPos=wp; metal=instMeta.y; leafCoord=vec2(-1.,0.);
}`;

const moteVert = `#version 300 es
layout(location=0) in vec2 quadPos;
layout(location=1) in vec3 instPos;
layout(location=2) in vec2 instMeta; // (seed, size)
uniform vec4 orbit;
uniform vec4 frame;
uniform float yScale;
uniform float uTime;
out vec2 uv;
out float pulse;
vec3 camera(vec3 p){
 float x=p.x*orbit.x-p.z*orbit.y;
 float z=p.z*orbit.x+p.x*orbit.y;
 return vec3(x,p.y*orbit.z-z*orbit.w,z*orbit.z+p.y*orbit.w);
}
void main(){
 float s=instMeta.x;
 vec3 drift=vec3(
  sin(uTime*0.55 + s*1.7)*0.11,
  sin(uTime*0.42 + s*2.3)*0.14,
  cos(uTime*0.48 + s*1.3)*0.11
 );
 vec3 wp=vec3(instPos.x+drift.x, (instPos.y+drift.y)*yScale, instPos.z+drift.z);
 vec3 q=camera(wp);
 float persp=1.-q.z/23.;
 vec2 center=q.xy*frame.xy + frame.zw*persp;
 vec2 rad=quadPos * instMeta.y * frame.xy;
 gl_Position=vec4(center + rad, -q.z*.088, persp);
 uv=quadPos;
 pulse=0.55 + 0.45*sin(uTime*1.35 + s*3.1);
}`;

const moteFrag = `#version 300 es
precision highp float;
in vec2 uv;
in float pulse;
uniform float night;
out vec4 outColor;
void main(){
 float r2=dot(uv,uv);
 if(r2>1.0)discard;
 float core=exp(-r2*5.5);
 float halo=exp(-r2*1.9)*0.36;
 float a=(core+halo)*pulse*mix(0.32, 0.58, night);
 vec3 col=mix(vec3(.88,.64,.20), vec3(1.,.88,.48), core);
 outColor=vec4(col*a, a);
}`;

// Build the light view from the very same folded blades and tube positions.
// A turn of the camera never changes the contact point of a cast shadow.
const shadowVertex = (vs) =>
  vertexView +
  `
#define main grow
${vs}
#undef main
uniform mat3 sunFrame;
void main(){
 grow();
 gl_Position=vec4((sunFrame*worldPos)/6.,1.);
}`;
const depthOnly = `#version 300 es
precision highp float;
void main(){}`;
function sunlightBasis(dark) {
  const x = dark ? 0.79 : -0.81,
    y = 1,
    z = dark ? -0.31 : 0.24;
  const r = Math.hypot(x, z),
    d = Math.hypot(r, y);
  // GLSL matrices are column-major. Rows are horizontal, up, away from source.
  return new Float32Array([
    z / r,
    (-x * y) / (r * d),
    -x / d,
    0,
    r / d,
    -y / d,
    -x / r,
    (-z * y) / (r * d),
    -z / d,
  ]);
}

const forestFrag = `#version 300 es
precision highp float;
in vec3 N;
in float metal;
in vec3 worldPos;
in float depth;
in vec2 leafCoord;
in float onBough;
uniform highp ivec4 uWood;
uniform float night;
uniform float yScale;
uniform float uTime;
uniform vec3 uFocusPos;
uniform float uFocusOn;
uniform int uPathCount;
// Negative count disables the temporal pass. Zero is a year with no dated names.
uniform int uAmCount;
uniform vec3 uAmLight[16];
uniform vec3 uPathPts[16];
uniform highp sampler3D canopy;
uniform highp sampler2DShadow lightDepth;
uniform mat3 sunFrame;
uniform float texel;
// Four bilinear depth comparisons. A wider footprint on the hillside keeps
// distant leaf silhouettes soft. Only geometry can cast onto a receiver.
float daylight(vec3 local,float slope,float spread){
 vec3 uvw=.5+sunFrame*local/12.;
 if(texel<=0. || max(abs(uvw.x-.5),abs(uvw.y-.5))>.49)return 1.;
 float bias=texel*(.86+(1.-slope)*2.2)*spread;
 vec2 a=texel*spread*vec2(.88,.37), b=vec2(-a.y,a.x);
 uvw.z-=bias;
 return .25*(texture(lightDepth,uvw+vec3(a,0.))+texture(lightDepth,uvw-vec3(a,0.))+
             texture(lightDepth,uvw+vec3(b,0.))+texture(lightDepth,uvw-vec3(b,0.)));
}
uniform vec4 frame;
uniform vec4 orbit;
// Shading normals, the leaf envelope and the key light share camera coordinates.
vec3 viewDir(vec3 v){
 float z=dot(v.xz,orbit.yx);
 return vec3(v.x*orbit.x-v.z*orbit.y,v.y*orbit.z-z*orbit.w,z*orbit.z+v.y*orbit.w);
}
float terrainEdge(vec3 p){
  vec3 q=viewDir(p);
  vec2 clip=frame.zw+q.xy*frame.xy/(1.-q.z/23.);
  return smoothstep(-1.,-.84,clip.y)*(1.-smoothstep(.66,1.,abs(clip.x)));
}
out vec4 outColor;
void main(){
 vec3 n=normalize(N);
 vec3 local=vec3(worldPos.x,worldPos.y/yScale,worldPos.z);
 if(metal>9.5 && metal<10.5){
    float gold=clamp(.24+.28*n.y+.37*n.z+.17*cos(10.*n.x+1.)+.13*cos(19.*n.x),.0,1.);
    vec3 plate=mix(vec3(.34,.14,.025),vec3(1.,.75,.28),gold);
    plate=mix(plate,vec3(1.,.985,.8),smoothstep(.76,1.,gold));
    plate+=vec3(.29,.21,.08)*pow(1.-abs(n.z),2.);
    outColor=vec4(plate,1.);return;
 }
 vec3 uvw=.5+local/12.;
 float shade=texture(canopy,uvw+vec3(-.004,.012,0.)).r;
 if((leafCoord.x>=0. || (metal>7.5 && metal<8.5)) && n.z<0.)n=-n;
 vec3 noon=-vec3(sunFrame[0].z,sunFrame[1].z,sunFrame[2].z);
 vec3 L=normalize(viewDir(noon*vec3(1.,yScale,1.)));
 bool leaf=leafCoord.x>=0.;
 bool limb=!leaf && metal<5.5 && (metal<.5 || metal>1.5);
 bool ground=metal>10.5 || (metal>6.5 && metal<7.5);
 float sun=1., litArea=1.;
 if(ground || leaf || limb){
   litArea=daylight(local,abs(dot(n,L)),ground?2.45:leaf?.73:1.);
   // Broad penumbra survives minification. Transmitted sky fills the shadows.
   float ambient=texture(canopy,uvw+noon*.049).r;
   sun=mix(leaf?.22:.16,1.,litArea)*(1.-ambient*.34);
 }
 vec3 Q=normalize(vec3(.84,.26,-.36));
 vec3 bronze=vec3(.47,.279,.128);
 vec3 paint=bronze;
 if(metal>.5)paint=vec3(.97,.76,.29); // Antique gold
 if(metal>1.5)paint=vec3(.16,.46,.33); // Olive-emerald (Shem / Rachel)
 if(metal>2.5)paint=vec3(.14,.46,.57); // Mediterranean lapis-teal (Japheth / Leah / Luke)
 if(metal>3.5)paint=vec3(.75,.34,.28); // Royal pomegranate terracotta (Matthew / Levi)
 if(metal>4.5)paint=vec3(.66,.43,.18); // Cedar amber ochre (Ham / Esau)
 if(metal>5.5)paint=vec3(1.,.83,.34); // Sovereign crown leaf gold
 if(metal>6.5)paint=vec3(.76,.70,.57); // Limestone
 if(metal>7.5)paint=vec3(1.,.94,.87); // Almond blossom ("Aaron's rod")
 if(metal>8.5)paint=vec3(.92,.28,.24); // Luminous 3D kinship path cord

 // Procedural anisotropic bark furrows on wood/bronze limbs vs botanical midrib venation on leaves vs stone
 float surf=1.0;
 float specPower=28.;
 float specGain=.48;
 float fresnelTint=.25;
 if(metal>11.5){
  float key=clamp(dot(n,L)*.69+.38,.08,1.);
  float a=atan(local.z,local.x+.00001);
  float r=length(local.xz);
  float line=smoothstep(.78,.96,cos(a*48.))*(1.-smoothstep(.017,.046,abs(r-1.855)));
  float band=max(clamp(metal-12.,0.,1.),line*.87);
  vec3 lapis=mix(vec3(.016,.052,.073),vec3(.17,.335,.355),key);
  // Contact shade beneath the radiating wood and faint veins in the stone.
  float marble=sin(local.x*24.+local.z*19.+sin(local.z*12.)+3.*sin(4.*local.x+local.z));
  lapis*=(.26+.74*smoothstep(.54,1.69,r))*(.60+.40*litArea);
  lapis+=vec3(.034,.05,.05)*smoothstep(.85,1.,marble)*smoothstep(1.,1.62,r);
  vec3 gilt=mix(vec3(.5,.27,.078),vec3(1.,.876,.52),key);
  gilt+=.28*pow(max(0.,cos(a*11.)),6.);
  // During a reading the inlay must not compete with the gold connection.
  if(uPathCount>=2) band*=.12;
  // Looking down, keep the turntable in shadow under the visible crown.
  float overhead=smoothstep(.42,.93,orbit.w);
  band*=1.-.94*overhead;
  lapis*=1.-.48*overhead;
  outColor=vec4(mix(lapis,gilt,band)+.09*(1.-abs(n.z)),1.);return;
 }
 if(metal>10.5){
  float key=clamp(dot(n,L)*.6+.39,.05,1.);
  vec3 limestone=mix(vec3(.36,.22,.11),vec3(.825,.69,.495),key);
  vec3 basalt=mix(vec3(.037,.061,.079),vec3(.24,.336,.36),key);
  vec3 rock=mix(limestone,basalt,night)*(.93+.07*sin(87.*local.x+local.z*35.));
  float alpha=terrainEdge(worldPos)*
    (1.-smoothstep(1.46,4.2,length(local.xz)));
  outColor=vec4(rock*(1.-shade*.56)*(.61+.39*litArea)*alpha,alpha);return;
 }
 if(metal>6.5 && metal<7.5){
  // Gravel and eroded strata recede into the ink of the valley.
  float r=length(local.xz);
  float grit=fract(sin(dot(floor(local.xz*67.),vec2(67.1,13.8)))*4375.3);
  float drift=sin(local.x*7.+local.z*5.+sin(local.z*13.));
  float dapple=.5+.3*drift+.2*sin(local.x*24.+local.z*36.);
  float light=dot(n,L)*.35+.37+.105*dapple+.09*grit;
  float shadow=mix(.26,1.,smoothstep(.24,1.93,r))*(1.-shade*.6)*(1.-abs(metal-7.)*1.56);
  vec3 clay=mix(vec3(.33,.21,.115),vec3(.94,.77,.53),light);
  vec3 slate=mix(vec3(.03,.065,.09),vec3(.23,.36,.397),light);
  vec3 mineral=mix(clay,slate,night)*shadow;
  mineral+=vec3(.11,.087,.058)*smoothstep(.71,1.,light)*shadow;
  mineral*=mix(mix(vec3(.66,.7,.76),vec3(.53,.65,.71),night),vec3(1.),litArea);
  float fade=terrainEdge(worldPos);
  float overhead=smoothstep(.48,.95,orbit.w);
  float blend=(1.-smoothstep(1.86,mix(8.35,4.7,overhead),r+.25*drift))*fade;
  blend*=1.-.85*overhead;
  if(blend<.012 && r>3.5)discard;
  outColor=vec4(min(mineral,vec3(1.))*blend,blend);return;
 } else if(metal>7.5 && metal<8.5){
  float centerGlow=1.-smoothstep(.02,.24,length(worldPos.xz));
  paint=mix(vec3(.98,.91,.85), vec3(1.,.82,.38), .18);
  surf=1.04 + .08*centerGlow;
  specPower=24.;
  specGain=.38;
 } else if(metal>8.5){
  surf=1.08;
  specPower=48.;
  specGain=.88;
  fresnelTint=.55;
 } else if(leafCoord.x>=0.){
  // Filter the fine veins in screen space. At a distance each group reads
  // as a single mass. The folded blade becomes visible at reading scale.
  float rib=abs(leafCoord.y);
  float aa=max(.02,fwidth(rib));
  float midrib=1.-smoothstep(.015,.065+aa,rib);
  float phase=leafCoord.x*43.-rib*4.9;
  float vein=(1.-smoothstep(.7,3.8,fwidth(phase)))*smoothstep(.74,1.,cos(phase));
  float patina=.5+.5*sin(local.x*4.+local.z*5.+sin(local.y*7.));
  surf=.91+.085*patina+.07*vein+.068*midrib;
  vec3 sage=vec3(.42,.59,.32);
  if(metal>2.5)sage=vec3(.23,.52,.45);
  if(metal>3.5)sage=vec3(.70,.38,.16);
  if(metal>4.5)sage=vec3(.66,.49,.21);
  if(metal<1.5)sage=vec3(.88,.68,.23);
  paint=mix(paint,sage,.47+.35*patina);
  paint=mix(paint, vec3(.99,.88,.55), midrib*.24*clamp(1.-aa,0.,1.));
  specPower=19.;
  specGain=.055;
  fresnelTint=.48;
 } else if(limb){
  // The ridges are modelled. Add fine cambium fibres and dark seams
  // along each ridge, attenuated below the pixel footprint.
  float groove=metal<-.5?clamp((-metal-1.10)*1.23,0.,1.):.64;
  float angle=atan(leafCoord.y,leafCoord.x+2.+.001);
  float knot=.52*sin(10.*local.y+local.z*9.+angle*3.)+.18*sin(39.*local.y+angle*5.);
  float phase=angle*19.+knot*1.94+sin(angle*11.+local.y*2.)+.54*sin(6.*local.z+local.x*7.);
  float grain=sin(phase)+.35*sin(phase*2.-knot);
  float cut=1.-smoothstep(.93,4.6,fwidth(phase));
  float broad=sin(angle*11.+knot+sin(angle*3.));
  float crack=smoothstep(.57,1.05,grain);
  vec3 heartwood=paint*vec3(.62,.54,.52);
  vec3 sapwood=paint*vec3(1.38,1.52,1.64);
  paint=mix(heartwood,sapwood,groove);
  float weather=smoothstep(.15,.92,broad*.65+sin(local.x*16.+local.y*4.+sin(angle*7.))*.45);
  paint=mix(paint,vec3(.39,.375,.235),weather*.32);
  surf=.97+.15*broad+cut*(.17*sin(phase+2.)-.56*crack);
  // Broken longitudinal fibres in weathered wood, with independent filtering
  // of the coarse split and the finer lines on its two faces.
  float strands=angle*38.+sin(angle*8.+local.y*5.)*2.+1.8*knot;
  float chip=sin(local.y*31.+4.*angle+sin(local.x*20.));
  float split=sin(strands+.39*chip);
  float limit=1.-smoothstep(1.6,4.7,fwidth(strands));
  surf+=limit*(.107*split-.29*smoothstep(.76,1.,split)*(.67+.33*chip)+.065*sin(strands*2.));
  surf+=.036*sin(dot(local,vec3(57.,24.,47.))+3.*knot);
  specPower=19.;
  specGain=.095;
 } else {
  // Antique & sovereign gold joints, veins & Messiah crown
  surf=.96+.06*sin(dot(worldPos,vec3(87.,15.,-12.)));
  specPower=(metal>5.5 && metal<6.5) ? 52. : 42.;
  specGain=.69;
  fresnelTint=.68;
 }

 vec3 shapeN=normalize(local-vec3(0.,.78,0.)+vec3(0.,.18,0.));
 vec3 diffN=leafCoord.x>=0. ? normalize(mix(n,viewDir(shapeN),.32)) : n;
 float d=max(0.,dot(diffN,L)*.86+.14);
 float rim=pow(1.-max(abs(n.z),0.),2.15);
 float spec=pow(max(0.,dot(n,normalize(vec3(0.,0.,1.)+L))),specPower);
 float bounce=pow(max(0.,dot(n,normalize(vec3(0.,0.,1.)+Q))),16.);
 float sss=pow(max(0.,dot(-n,L)),1.45)*(leafCoord.x>=0. ? .42 : metal>7.5 ? .46 : .14);
 vec3 sssTint=leafCoord.x>=0. ? vec3(.78,.88,.42)*sss*.28 : vec3(0.);
 vec3 dayRim=mix(vec3(1.,.93,.76), paint, fresnelTint);
 vec3 nightRim=mix(vec3(.44,.74,.90), vec3(1.,.86,.48), step(0.5, metal)*(1.-step(1.5, metal)) + step(5.5, metal)*(1.-step(6.5, metal)));
 vec3 fresnelCol=mix(dayRim, nightRim, night*.75);
 if(metal<.5)fresnelCol*=.38;
 vec3 color=paint*surf*(.26+.80*d+.24*max(0.,dot(n,Q))+sss)+sssTint+vec3(1.,.91,.7)*(spec*specGain+bounce*.30)+rim*fresnelCol*(metal>5.5&&metal<6.5?.72:mix(.36,.44,night));
 if(metal>5.5 && metal<6.5)color+=vec3(.30,.20,.06)*mix(.38,.92,night);
 // Grazing light through foliage. Tarnished metal has a cooler low reflection
 // and a narrow warm edge. Keep these separate from the lights of named people.
 float west=max(0.,dot(n,normalize(vec3(-.8,.4,-.4))));
 float east=pow(max(0.,dot(n,normalize(vec3(.74,.52,-.36)))),2.);
 vec3 sky=mix(vec3(.77,.85,.85),vec3(.32,.68,.94),night);
 float open=1.-shade*.72;
 if(leaf){
   float wrapped=clamp(.53+.47*dot(diffN,L),0.,1.);
   float thin=pow(max(0.,dot(-n,L)),1.6);
   float tips=smoothstep(.35,1.,leafCoord.x);
   float high=smoothstep(-.55,.65,n.y);
   vec3 incident=mix(vec3(1.,.92,.68),vec3(.72,.86,.98),night);
   vec3 through=mix(vec3(1.,.77,.25),vec3(.80,.96,.58),night);
   color=paint*surf*(mix(vec3(.39,.46,.49),vec3(.15,.32,.40),night)+
                       incident*(.19+sun)*wrapped+.11*high);
   color+=sun*(paint*through*(thin*.61+.21*tips)+
               incident*(spec*.19+rim*.09)+sky*high*.095);
   // A shadow travelling across an entire spray reads at phone scale.
   float fleck=.5+.5*sin(local.z*3.4+local.x*2.7+sin(local.y*6.));
   float exposed=clamp(sun*.69+high*.18+fleck*.25,0.,1.);
   color*=mix(.74,.97,exposed)*mix(vec3(1.,.99,1.),vec3(.75,.73,.79),night);
   color+=open*vec3(1.,.72,.28)*west*west*(.09+night*.36);
   color+=night*vec3(.16,.05,.009)*smoothstep(4.5,5.,metal)*high;
   // Silver undersides and transmitted light on the outside of each spray.
   // Orient the warm reflection toward the crown, away from the sky fill.
   float outer=clamp(.53+.45*dot(diffN,viewDir(shapeN)),0.,1.);
   float skyLight=(.38+.62*high)*(.43+.57*open);
   float radiance=pow(max(0.,dot(diffN,normalize(vec3(-.57,.8,.31)))),2.);
   color+=night*skyLight*(paint*vec3(.21,.23,.27)+vec3(.055,.105,.15)*outer);
   color+=vec3(1.,.74,.34)*radiance*skyLight*(.068+night*.128);
   color+=vec3(.53,.83,.94)*night*sun*(.12*tips+.16*rim)*outer;
   color+=paint*through*(1.-sun)*(.17+.08*night)*high;
   // Light travels across a whole shoot. Keep the silvery edges in the sun,
   // soften tiny specular flashes under overlapping blades at browsing scale.
   float windowLight=smoothstep(-.68,.78,
     sin(2.38*local.x+1.51*local.y+.76*local.z)+.49*cos(4.06*local.y-1.6*local.z));
   float fringe=smoothstep(.33,.9,outer)*smoothstep(.2,.82,tips);
   vec3 moss=mix(vec3(.32,.33,.15),vec3(.11,.245,.21),night);
   vec3 family=paint*vec3(.77,.84,.72)+moss*.33;
   float small=smoothstep(.09,.43,fwidth(leafCoord.x));
   color=mix(color,family*(.51+.36*high+.21*windowLight),.13+.18*small);
   color*=.82+.19*windowLight;
   color+=vec3(1.,.75,.34)*(.055+.21*night)*windowLight*fringe*open;
   // The cool underside of olive leaves is visible through pools of sun.
   // Shade entire sprays together and limit specular noise at phone scale.
   float canopy=clamp(.14+.55*windowLight+.31*sun,0.,1.);
   vec3 sage=mix(vec3(.29,.375,.145),vec3(.115,.30,.23),night);
   vec3 silver=mix(vec3(.65,.72,.48),vec3(.43,.64,.59),night);
   vec3 olive=mix(sage*.57,silver,canopy*(.45+.55*high));
   color=mix(color,olive,.26+.14*small);
   color*=mix(vec3(.61,.74,.81),vec3(1.09,1.06,.96),canopy);
   color+=vec3(.95,.78,.32)*fringe*windowLight*sun*(.14+.09*night);
 } else if(limb) {
   // Preserve the family colour inside a warm wooden surface, with a
   // cool sky reflection in shadow and a narrow polished shoulder.
   float glint=pow(max(0.,dot(n,normalize(vec3(-.67,.51,.51)))),8.);
   vec3 key=mix(vec3(1.,.89,.72),vec3(.87,.86,1.),night);
   vec3 fill=mix(vec3(.51,.52,.57),vec3(.55,.53,.58),night);
   color=paint*surf*(fill+(.35+.73*sun)*key*d+.17*max(0.,dot(n,Q)));
   color+=open*(sky*(.08*east+.135*rim)+vec3(1.,.76,.39)*(.115*glint+.16*west));
   color+=key*spec*sun*.14;
   color*=mix(vec3(.94,.94,.96),vec3(.98,.95,.93),night);
   float skyward=smoothstep(-.2,.92,n.y);
   float crest=pow(max(dot(n,normalize(vec3(-.59,.52,.64))),0.),4.);
   color+=open*vec3(.28,.62,.85)*night*(.17*skyward+.12*rim);
   color+=vec3(1.,.68,.37)*(.07+night*.12)*crest*(.42+.58*open);
   if(metal<.5) {
     // Warm reflected light from the ground on the main ridges of the trunk.
     float face=smoothstep(-.78,.65,n.z)*smoothstep(-3.62,-2.14,local.y);
     color+=vec3(.15,.077,.034)*skyward*(1.-sun);
     color+=vec3(.185,.103,.057)*face*(.45+.55*open)*surf;
     color+=vec3(.28,.155,.069)*pow(max(0.,dot(n,normalize(vec3(-.84,.12,.43)))),4.)*open;
   }
   else color=mix(color,vec3(.34,.17,.073)*surf,.26*(1.-skyward));
   float exposedWood=smoothstep(.04,.87,.57*sun+.34*skyward+.22*open);
   color*=mix(vec3(.62,.67,.73),vec3(1.08,1.05,1.),exposedWood);
   color+=vec3(.085,.041,.013)*glint*sun;
 } else if(metal<7.5) {
   vec3 refl=reflect(vec3(0.,0.,-1.),n);
   float shine=smoothstep(.72,.99,dot(refl,normalize(vec3(-.44,.47,.77))));
   float polished=metal<.5?.13:metal>6.5?.39:.89;
   color=color*(.85+.08*d)+open*(sky*(.18*east+.16*rim)+
     polished*vec3(1.,.79,.45)*(shine*.47+west*rim*.53));
 }
 // Slim veins follow the local frame of each coloured bough.
 if(!leaf && metal>1.5 && metal<5.5){
   float vein=abs(leafCoord.x+2.);
   float strip=1.-smoothstep(.025,.069+min(.3,fwidth(vein)),vein);
   color+=strip*mix(vec3(.94,.65,.27),vec3(.86,.95,.87),step(metal,3.5))*(.14+.24*d);
 }
 // Directional light clings to the selected wood, including the hidden side
 // when the tree revolves. No new lines are drawn over unrelated branches.
 if(uWood.y>0){
    float grey=dot(color,vec3(.24,.62,.14));
    vec3 rest=mix(color,vec3(grey)*mix(vec3(1.,.96,.89),vec3(.8,.96,1.),night),leaf?.64:.23);
    rest*=leaf?.67:.86;
    color=mix(rest,color+vec3(1.,.63,.18)*(.42+.23*d+.33*rim),onBough);
 }
 // Interactive GPU golden lantern glow on focused / hovered node & adjacent collar
 if(uFocusOn>.5){
  float fDist=length(local-uFocusPos);
  float fHalo=(1.-smoothstep(.02,.62,fDist))*uFocusOn;
  float pulse=1.+.16*sin(uTime*2.3);
  color+=vec3(1.,.86,.42)*fHalo*(.46+.28*rim)*pulse;
 }
 // GPU 3D kinship path illumination ("Показать в 3D-древе")
 if(uPathCount>=2){
  float minD=999., bestT=0.;
  for(int i=0;i<15;i++){
   if(i+1>=uPathCount)break;
   vec3 pa=uPathPts[i], pb=uPathPts[i+1], ba=pb-pa;
   float denom=max(dot(ba,ba),1e-5);
   float t=clamp(dot(local-pa,ba)/denom,0.,1.);
   float dSeg=length(local-(pa+ba*t));
   if(dSeg<minD){ minD=dSeg; bestT=(float(i)+t)/float(uPathCount-1); }
  }
  float wave=.5+.5*sin(bestT*18.-uTime*3.4);
  float onPath=1.-smoothstep(.03,.28,minD);
  if(metal>8.5){
   color=mix(vec3(.84,.22,.22),vec3(1.,.88,.44),.38+.62*wave)+rim*vec3(1.,.90,.55)*.55;
  } else {
   color=mix(color*.46,color,onPath);
   color+=mix(vec3(.88,.24,.24),vec3(1.,.86,.40),.35+.45*wave+.20*rim)*onPath*.56;
  }
 }
 if(uAmCount>=0){
  float falloff=0.;
  for(int j=0;j<16;j++){
   if(j>=uAmCount)break;
   vec3 delta=local-uAmLight[j];
   falloff=max(falloff,1./(1.+18.*dot(delta,delta)));
  }
  vec3 patina=vec3(.52,.75,.80)*dot(color,vec3(.24,.62,.14));
  color=mix(mix(patina,color,.42)*.74,color,smoothstep(.04,.44,falloff));
  color+=falloff*(vec3(1.,.53,.1)*1.25+vec3(.78,.7,.41)*rim);
 }
 // Soft occlusion under the canopy, warm indirect bounce, red ochre bole under gold leaf, and highlight shoulder.
 float cavity=shade*(leaf?.245:limb?.29:metal>8.5?.14:(metal>5.5 && metal<6.5?.22:.60));
 vec3 boleTint=(metal>.5 && metal<1.5) || (metal>5.5 && metal<6.5) ? vec3(.34,.11,.05) : vec3(.14,.09,.055);
 color=color*(1.-cavity)+paint*boleTint*cavity;
 color*=mix(.98,1.10,night);
 vec3 excess=max(color-.76,vec3(0.));
 color=min(color,vec3(.76))+.24*(1.-exp(-4.15*excess));
 float fog=smoothstep(.02,4.35,-depth);
 vec3 fogTone=mix(vec3(.96,.92,.82),vec3(.07,.19,.25),night);
 // Aerial perspective across the upper sprays. Far leaves lose
 // contrast first, leaving lit wood and the nearest shoots legible.
 if(leaf){
   float farSpray=smoothstep(-.40,1.3,local.y)*(1.-smoothstep(-2.6,2.,depth));
   color*=mix(vec3(1.),mix(vec3(.86,.91,.94),vec3(.62,.72,.81),night),farSpray);
   fog+=farSpray*.67*(1.-fog);
 }
 color=mix(color,fogTone,fog*mix(.54,.42,night));
 if(metal<.5 && local.y< -2.6){
    float above=smoothstep(-3.43,-2.58,local.y);
    color=mix(color*.56,color,above);
 }
 float alpha=1.-fog*.20;
 if(leaf && local.y< -2.78){
   alpha*=.76*terrainEdge(worldPos);
 }
 outColor=vec4(color*alpha,alpha);
}`;

// Only the active sculpture needs typed arrays for context recovery.
// Keep small procedural models for navigation, never an entire mesh per visit.
let residentMesh = null;
function meshFor(model, bare) {
  if (residentMesh?.model !== model) {
    residentMesh = null;
    const [
      verts,
      indices,
      leafInst,
      sphereInst,
      leafCount,
      sphereCount,
      crownInst,
      crownCount,
      blossomInst,
      blossomCount,
      moteInst,
      moteCount,
      traces,
      winterStart,
    ] = tessellate(model);
    residentMesh = {
      model,
      verts,
      indices,
      leafInst,
      sphereInst,
      leafCount,
      sphereCount,
      crownInst,
      crownCount,
      blossomInst,
      blossomCount,
      moteInst,
      moteCount,
      traces,
      winterStart,
    };
  }
  if (!bare) return residentMesh;
  return { ...residentMesh, leafCount: 0, blossomCount: 0, moteCount: 48, density: null };
}
function getTessellatedCached(id, c) {
  return meshFor(groveCached(id, c.chapter, c.layer).model, !!c.bare);
}

// Object-space light occlusion. Rasterise nearby twigs and foliage once per mesh.
// One 48³ single-channel texture, reused on orbit and reconstructed on context restore.
function canopyDensity(mesh) {
  if (mesh.density) return mesh.density;
  const size = 48,
    data = new Uint8Array(size ** 3);
  // Deposit into the eight neighbours of the sample point. Never smear
  // along flat array offsets across a row, or count stripped sprays in winter.
  function put(x, y, z, amount) {
    x = x * 4 + 23.5;
    y = y * 4 + 23.5;
    z = z * 4 + 23.5;
    if (Math.min(x, y, z) < 0 || Math.max(x, y, z) >= size - 1) return;
    const i = Math.floor(x),
      j = Math.floor(y),
      k = Math.floor(z);
    const base = i + size * (j + size * k);
    x -= i;
    y -= j;
    z -= k;
    for (let dz = 0; dz < 2; dz++)
      for (let dy = 0; dy < 2; dy++) {
        const index = base + size * (dy + size * dz);
        const w = amount * (dz ? z : 1 - z) * (dy ? y : 1 - y);
        data[index] = Math.min(255, data[index] + Math.round(w * (1 - x)));
        data[index + 1] = Math.min(255, data[index + 1] + Math.round(w * x));
      }
  }
  for (const branch of mesh.model.limbs) {
    if (!mesh.leafCount && branch.width <= 0.026 && branch.detail !== 6) continue;
    const { arr, width, end } = branch;
    for (let j = 0; j < arr.length; j += 2) {
      const p = arr[j],
        r = width + ((end - width) * j) / (arr.length - 1);
      put(p[0], p[1], p[2], Math.min(120, 4 + 580 * r));
    }
  }
  if (mesh.leafCount)
    for (const { p, delta, scale } of mesh.model.leaves) {
      put(
        p[0] + delta[0] * 0.54,
        p[1] + delta[1] * 0.54,
        p[2] + delta[2] * 0.54,
        Math.min(78, 720 * scale * scale),
      );
    }
  mesh.density = data;
  return data;
}

function renderer(el, model, w, h, dark, yScale, bare = false) {
  let mesh,
    verts,
    indices,
    leafInst,
    sphereInst,
    sphereCount,
    crownInst,
    crownCount,
    blossomInst,
    blossomCount,
    moteInst,
    moteCount;
  let leafCount = bare ? 0 : model.leaves.length;
  let ratio;
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  function fitSurface() {
    if (model.mounds?.length) canvas.dataset.base = model.portable ? 'turntable' : 'valley';
    else delete canvas.dataset.base;
    if (canvas.parentNode !== el) el.prepend(canvas);
    // Limit oversampling on large surfaces. Never undersample CSS pixels.
    // The accessible names and guides remain DOM/SVG at display resolution.
    ratio = Math.min(2, Math.max(1.45, devicePixelRatio), Math.max(1, Math.sqrt(1300000 / (w * h))));
    const width = Math.round(w * ratio),
      height = Math.round(h * ratio);
    // Shrink before increasing either dimension on orientation changes.
    if (canvas.height > height) canvas.height = height;
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
  }
  function dropSurface() {
    canvas.remove();
    canvas.width = canvas.height = 0;
  }
  fitSurface();

  function fallback2D() {
    const ctx = canvas.getContext('2d');
    if (!ctx) return { draw() {}, isFallback: true, destroy: dropSurface };
    ctx.scale(ratio, ratio);
    // Keep a woodcut version of the same model for browsers without WebGL2.
    // Taper the silhouette along each projected spline, including the roots.
    const pigment = [
      ['#35231e', '#61402c', '#90603b', '#c18a52', '#efd299'],
      ['#774521', '#bc7326', '#e9b64d', '#ffd87c', '#fff4bd'],
      ['#143c36', '#1d5842', '#468265', '#82ab73', '#cad790'],
      ['#112e3c', '#165267', '#247f91', '#69b4bd', '#c6e8df'],
      ['#562821', '#883d32', '#b95b42', '#dd8f5b', '#f8cc8d'],
      ['#432c20', '#775027', '#a97233', '#d2a952', '#f3d996'],
    ];
    const ground = model.mounds?.[0]?.[1] ?? -Infinity;
    if (dark) {
      pigment[0] = ['#1b1820', '#37282c', '#724732', '#a87346', '#e9c48e'];
      pigment[1] = ['#69431c', '#92612a', '#ce9346', '#e8c979', '#ffe9b6'];
      pigment[2] = ['#0d282a', '#11413a', '#286055', '#588f70', '#a4bd88'];
      pigment[3] = ['#0b2732', '#103f55', '#1a6983', '#4092a3', '#96cece'];
      pigment[5] = ['#32212a', '#644227', '#95602d', '#c29446', '#e6c578'];
    }
    const wood = model.limbs
      .filter((l) => leafCount || l.width > 0.026 || l.detail === 6)
      .map((l) => {
        // The GL pass uses the soil as an occluder. Stop the pen at that surface.
        const first =
          l.detail === 52
            ? Math.max(
                0,
                l.arr.findIndex((p) => p[1] >= ground + (model.portable ? 0.14 : 0)),
              )
            : 0;
        let last = l.arr.length;
        if (model.portable && (l.detail === 22 || l.detail === 10)) {
          while (last > 2 && l.arr[last - 1][1] < ground + 0.02) last--;
        }
        const path = l.arr.slice(first, last);
        return { l, path, z: 0, pts: path.map(() => ({ x: 0, y: 0, nx: 0, ny: 0 })) };
      });
    const leaves = leafCount
      ? model.leaves.map(({ p, delta, mat, scale: length }, i) => ({
          p,
          tip: p.map((v, k) => v + delta[k]),
          size: length,
          shade:
            1.65 + (delta[1] / length) * 1.15 - (delta[0] / length) * 0.54 + 0.91 * Math.sin(13 * i + 0.3),
          ramp: pigment[mat],
        }))
      : [];
    function metal(x, y, r) {
      const g = ctx.createLinearGradient(x - r, y, x + r, y);
      for (const [t, col] of [
        [0, '#925026'],
        [0.18, '#ffde87'],
        [0.38, '#b97134'],
        [0.68, '#ffe9a8'],
        [0.82, '#e1a34b'],
        [1, '#74451f'],
      ])
        g.addColorStop(t, col);
      return g;
    }
    function disk(x, y, r, ink) {
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    return {
      draw({ project, scale, sa, ca, traceName, amLights, amCount = -1, pathCount }) {
        ctx.clearRect(0, 0, w, h);
        for (const m of model.mounds || []) {
          const at = project(m);
          const k = scale / (1 - at.z / 23);
          const rim = metal(at.x, at.y, 2 * k);
          function oval(radius, y, ink) {
            const a = project([sa * radius, m[1] + y, ca * radius]),
              b = project([-sa * radius, m[1] + y, -ca * radius]);
            ctx.fillStyle = ink;
            ctx.beginPath();
            ctx.ellipse(
              at.x,
              (a.y + b.y) * 0.5,
              k * radius,
              Math.max(k * 0.044, Math.abs(a.y - b.y) * 0.5),
              0,
              0,
              2 * Math.PI,
            );
            ctx.fill();
          }
          if (model.portable) {
            oval(1.9, -0.21, '#342819');
            oval(2, -0.18, rim);
            oval(1.995, -0.124, '#122f38');
            oval(2.012, -0.041, rim);
            oval(1.933, 0.012, dark ? '#1e4046' : '#385957');
            if (!pathCount) oval(1.747, 0.014, rim);
            const g = ctx.createRadialGradient(at.x, at.y, 0, at.x, at.y, k * 1.72);
            g.addColorStop(0, '#100e0b');
            g.addColorStop(0.55, '#112020');
            g.addColorStop(1, dark ? '#12333e' : '#254649');
            oval(1.68, 0.016, g);
          } else {
            // A diffuse contact shadow with the same broken stone boundary as the mesh.
            ctx.save();
            ctx.translate(at.x, at.y);
            ctx.scale(k, k * 0.48);
            const g = ctx.createRadialGradient(0, 0, 0.18, 0, 0, 4.36);
            g.addColorStop(0, dark ? '#070811' : '#48301f');
            g.addColorStop(0.47, dark ? '#071821bc' : '#78431e9c');
            g.addColorStop(1, dark ? '#082a3600' : '#b4814600');
            disk(0, 0, 4.36, g);
            ctx.restore();
            for (const [x, y, z, r] of model.stones || []) {
              const a = project([x, y, z]),
                size = r * k * 0.74;
              if (size < 1.3) continue;
              disk(a.x, a.y + size * 0.2, size, dark ? '#05192288' : '#54361c77');
              disk(a.x - size * 0.23, a.y - size * 0.45, size * 0.63, dark ? '#4560619a' : '#f8db9a98');
            }
          }
        }
        const point = traceName && model.points.find((m) => m.name === traceName);
        for (const item of wood) {
          const { path, l, pts } = item;
          for (let j = 0; j < path.length; j++) Object.assign(pts[j], project(path[j]));
          item.z = pts[0].z;
          if (l.detail === 22 || l.detail === 10 || l.detail === 52) {
            // Root direction relative to the trunk decides what overlaps it.
            const end = path[path.length - 1];
            item.z = l.detail === 52 ? 0 : end[2] * ca + end[0] * sa;
          }
        }
        wood.sort((a, b) => a.z - b.z);
        ctx.lineJoin = ctx.lineCap = 'round';
        for (const { l, pts } of wood) {
          const graft = point?.approach?.get(l.arr);
          const ink = pigment[graft === pts.length - 1 || (point && l.arr.indexOf(point.p) > 0) ? 1 : l.mat];
          const n = pts.length - 1;
          const width = l.width * scale;
          if (!n) continue;
          if (width < 1 || l.detail === 5) {
            ctx.lineWidth = Math.max(0.56, width * 1.1);
            ctx.strokeStyle = ink[2];
            ctx.beginPath();
            for (const a of pts) ctx.lineTo(a.x, a.y);
            ctx.stroke();
            continue;
          }
          const side = pts[n].x - pts[0].x > (pts[n].y - pts[0].y) * 0.7 ? 1 : -1;
          for (let j = 0; j <= n; j++) {
            const p = pts[j],
              u = pts[j === 0 ? 0 : j - 1],
              v = pts[j === n ? n : j + 1];
            const x = v.x - u.x,
              y = v.y - u.y;
            const size = ((l.width + (l.end - l.width) * (j / n)) * scale) / (1 - p.z / 23);
            const taper = l.detail === 52 ? 1 + 0.045 * Math.sin(j * 0.32) + 0.022 * Math.cos(j * 0.85) : 1;
            const r = (side * size * taper) / Math.max(0.0001, Math.sqrt(x * x + y * y));
            p.nx = y * r;
            p.ny = -x * r;
          }
          function band(a, b, col) {
            ctx.fillStyle = ink[col];
            ctx.beginPath();
            for (let j = 0; j <= n; j++) {
              const p = pts[j];
              ctx.lineTo(p.x + p.nx * a, p.y + p.ny * a);
            }
            for (let j = n; j >= 0; j--) {
              const p = pts[j];
              ctx.lineTo(p.x + p.nx * b, p.y + p.ny * b);
            }
            ctx.fill();
          }
          band(-1, 1, 0);
          band(-0.68, 0.92, 2);
          if (width > 2.3) {
            band(-0.84, -0.23, 1);
            band(0.19, 0.62, 3);
            if (width > 5) {
              band(0.33, 0.404, 4);
              band(-0.31, -0.23, 0);
              band(0.67, 0.8, 1);
            }
            if (width > 9) {
              band(-0.58, -0.54, 2);
              band(-0.02, 0.08, 1);
              band(0.51, 0.57, 2);
            }
          } else band(0.05, 0.46, 3);
          if (graft && graft < n) {
            ctx.beginPath();
            ctx.strokeStyle = pigment[1][3];
            ctx.lineWidth = Math.max(1.6, width);
            for (let i = 0; i <= graft; i++) ctx.lineTo(pts[i].x, pts[i].y);
            ctx.stroke();
          }
        }
        // Split a lanceolate leaf on its midrib. Small faces need just one fill.
        for (const { p, tip, size, shade, ramp } of leaves) {
          const a = project(p),
            b = project(tip);
          const dx = b.x - a.x,
            dy = b.y - a.y,
            len = Math.sqrt(dx * dx + dy * dy);
          const extent = (scale * size) / (1 - a.z / 23);
          if (len < 0.6 || a.x < -extent || a.x > w + extent || a.y < -extent || a.y > h + extent) continue;
          const s = (0.15 * extent) / len;
          const x = a.x + dx * 0.49,
            y = a.y + dy * 0.49;
          const tone = clamp(Math.round(shade + a.z * 0.23), 0, 4);
          ctx.fillStyle = ramp[tone];
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(x + dy * s, y - dx * s);
          ctx.lineTo(b.x, b.y);
          ctx.lineTo(x - dy * s, y + dx * s);
          ctx.fill();
          if (extent > 8 && len > 5) {
            ctx.fillStyle = ramp[tone === 4 ? 2 : tone + 1];
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(x + dy * s, y - dx * s);
            ctx.lineTo(b.x, b.y);
            ctx.fill();
          }
        }
        for (const { p, size, name } of model.points) {
          const a = project(p),
            d = (scale * size) / (1 - a.z / 23);
          if (model.summit && name === 'jesus') {
            ctx.save();
            ctx.translate(a.x, a.y);
            ctx.scale(d, d);
            const gold = metal(0, 0, 1);
            ctx.fillStyle = gold;
            ctx.strokeStyle = '#895021';
            ctx.lineWidth = 0.07;
            const emblem = new Path2D(
              'M-.81 .41 L-1 -.73 Q-.6 .55 -.43 -.6 Q0 .74 .43 -.6 Q.6 .55 1 -.73 L.81 .41 Q0 .61 -.81 .41 Z',
            );
            ctx.fill(emblem);
            ctx.stroke(emblem);
            ctx.fillStyle = gold;
            ctx.fillRect(-0.81, 0.22, 1.62, 0.24);
            for (const x of [-1, -0.43, 0.43, 1]) disk(x, Math.abs(x) > 0.5 ? -0.73 : -0.6, 0.105, '#ffd47e');
            ctx.restore();
            continue;
          }
          let lit = point?.p === p;
          for (let i = 0; i < amCount * 3; i += 3)
            if (
              amLights[i] === Math.fround(p[0]) &&
              amLights[i + 1] === Math.fround(p[1]) &&
              amLights[i + 2] === Math.fround(p[2])
            )
              lit = true;
          const bead = d * (lit || size > 0.082 ? 1 : 0.86);
          if (lit) disk(a.x, a.y, bead * 2.35, '#ffd07080');
          if (bead > 2) {
            const g = ctx.createRadialGradient(
              a.x - bead * 0.31,
              a.y - bead * 0.39,
              bead * 0.08,
              a.x,
              a.y,
              bead,
            );
            g.addColorStop(0, '#fffbe8');
            g.addColorStop(0.33, lit ? '#fff9c4' : '#f3c565');
            g.addColorStop(0.86, dark ? '#96531e' : '#ac691d');
            g.addColorStop(1, '#ffec9c');
            disk(a.x, a.y, bead, g);
          } else disk(a.x, a.y, bead, lit ? '#fff4c6' : '#e0ad53');
        }
      },
      isFallback: true,
      destroy: dropSurface,
    };
  }

  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, preserveDrawingBuffer: false });
  if (!gl) return fallback2D();

  function selectMesh() {
    mesh = meshFor(model, bare);
    ({
      verts,
      indices,
      leafInst,
      sphereInst,
      leafCount,
      sphereCount,
      crownInst,
      crownCount,
      blossomInst,
      blossomCount,
      moteInst,
      moteCount,
    } = mesh);
  }
  selectMesh();

  const depthPrograms = new Map();
  function drawWood() {
    const start = bare ? mesh.winterStart : 0;
    gl.drawElements(gl.TRIANGLES, indices.length - start, gl.UNSIGNED_INT, start * indices.BYTES_PER_ELEMENT);
  }

  let gpu = null;
  let lastDrawArgs = null;
  let contextLost = false;

  function buildProgram(vsSrc, fsSrc) {
    const prog = gl.createProgram();
    const compile = (type, source) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, source);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(sh));
      gl.attachShader(prog, sh);
      gl.deleteShader(sh);
    };
    compile(gl.VERTEX_SHADER, vsSrc);
    compile(gl.FRAGMENT_SHADER, fsSrc);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(prog));
    return prog;
  }

  // Reuse depth programs and the shadow texture while their resolution fits.
  // Camera movement alone never changes the object-space lighting.
  function bakeLight(tubes, blades, leafElements) {
    const basis = sunlightBasis(dark);
    const size = phoneGrove.matches ? 768 : 1280;
    const previous = gpu?.light;
    const reuse = previous?.size === size;
    if (previous && !reuse) gl.deleteTexture(previous.texture);
    const texture = reuse ? previous.texture : gl.createTexture();
    const fbo = gl.createFramebuffer();
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    const param = (key, value) => gl.texParameteri(gl.TEXTURE_2D, key, value);
    param(gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    param(gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    param(gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    param(gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    param(gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    param(gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    if (!reuse)
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.DEPTH_COMPONENT16,
        size,
        size,
        0,
        gl.DEPTH_COMPONENT,
        gl.UNSIGNED_SHORT,
        null,
      );
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, texture, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    const ready = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    function project(vertex, vao, draw) {
      if (!depthPrograms.has(vertex))
        depthPrograms.set(vertex, buildProgram(shadowVertex(vertex), depthOnly));
      const program = depthPrograms.get(vertex);
      gl.useProgram(program);
      gl.uniformMatrix3fv(gl.getUniformLocation(program, 'sunFrame'), false, basis);
      gl.uniform1f(gl.getUniformLocation(program, 'yScale'), 1);
      gl.bindVertexArray(vao);
      draw();
    }
    try {
      if (ready) {
        gl.viewport(0, 0, size, size);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        project(forestVert, tubes, drawWood);
        if (leafCount)
          project(leafInstVert, blades, () =>
            gl.drawElementsInstanced(gl.TRIANGLES, leafElements, gl.UNSIGNED_SHORT, 0, leafCount),
          );
      }
    } finally {
      gl.useProgram(null);
      gl.bindVertexArray(null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.deleteFramebuffer(fbo);
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.activeTexture(gl.TEXTURE0);
    }
    return { texture, basis, size, texel: ready ? 1 / size : 0 };
  }

  function initGPU() {
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    const makeBuf = (target, data) => {
      const b = gl.createBuffer();
      gl.bindBuffer(target, b);
      gl.bufferData(target, data, gl.STATIC_DRAW);
      return b;
    };

    const shadeVolume = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_3D, shadeVolume);
    for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) {
      gl.texParameteri(gl.TEXTURE_3D, axis, gl.CLAMP_TO_EDGE);
    }
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, 48, 48, 48, 0, gl.RED, gl.UNSIGNED_BYTE, canopyDensity(mesh));

    // 1. Tubes VAO
    const tubeProg = buildProgram(vertexView + forestVert, forestFrag);
    const tubeVao = gl.createVertexArray();
    gl.bindVertexArray(tubeVao);
    const tubeVBO = makeBuf(gl.ARRAY_BUFFER, verts);
    const tubeEBO = makeBuf(gl.ELEMENT_ARRAY_BUFFER, indices);
    [3, 3, 1, 2].forEach((sz, i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, sz, gl.FLOAT, false, 36, i === 3 ? 28 : i * 12);
    });

    // 2. Instanced Leaves VAO
    const leafProg = buildProgram(vertexView + leafInstVert, forestFrag);
    const leafVao = gl.createVertexArray();
    gl.bindVertexArray(leafVao);
    const uLeaf = getUnitLeaf();
    const leafGeoVBO = makeBuf(gl.ARRAY_BUFFER, uLeaf.verts);
    const leafGeoEBO = makeBuf(gl.ELEMENT_ARRAY_BUFFER, uLeaf.both);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 16, 0);
    const leafInstVBO = makeBuf(gl.ARRAY_BUFFER, leafInst);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 36, 0);
    gl.vertexAttribDivisor(1, 1);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 36, 12);
    gl.vertexAttribDivisor(2, 1);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 3, gl.FLOAT, false, 36, 24);
    gl.vertexAttribDivisor(3, 1);

    // 3. Instanced Spheres VAO
    const sphProg = buildProgram(sphereInstVert, forestFrag);
    const sphVao = gl.createVertexArray();
    gl.bindVertexArray(sphVao);
    const uSph = getUnitSphere();
    const sphGeoVBO = makeBuf(gl.ARRAY_BUFFER, uSph.verts);
    const sphGeoEBO = makeBuf(gl.ELEMENT_ARRAY_BUFFER, uSph.tris);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    const sphInstVBO = makeBuf(gl.ARRAY_BUFFER, sphereInst);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 20, 0);
    gl.vertexAttribDivisor(2, 1);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 2, gl.FLOAT, false, 20, 12);
    gl.vertexAttribDivisor(3, 1);

    // 4. Instanced Golden Jesse-Tree Crowns VAO
    const crVao = gl.createVertexArray();
    gl.bindVertexArray(crVao);
    const uCr = getUnitCrown();
    const crGeoVBO = makeBuf(gl.ARRAY_BUFFER, uCr.verts);
    const crGeoEBO = makeBuf(gl.ELEMENT_ARRAY_BUFFER, uCr.tris);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    const crInstVBO = makeBuf(gl.ARRAY_BUFFER, crownInst);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 20, 0);
    gl.vertexAttribDivisor(2, 1);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 2, gl.FLOAT, false, 20, 12);
    gl.vertexAttribDivisor(3, 1);

    // 5. Instanced Almond Blossoms VAO
    const blProg = buildProgram(blossomInstVert, forestFrag);
    const blVao = gl.createVertexArray();
    gl.bindVertexArray(blVao);
    const uBl = getUnitBlossom();
    const blGeoVBO = makeBuf(gl.ARRAY_BUFFER, uBl.verts);
    const blGeoEBO = makeBuf(gl.ELEMENT_ARRAY_BUFFER, uBl.tris);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    const blInstVBO = makeBuf(gl.ARRAY_BUFFER, blossomInst);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 24, 0);
    gl.vertexAttribDivisor(2, 1);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 3, gl.FLOAT, false, 24, 12);
    gl.vertexAttribDivisor(3, 1);

    // 6. Instanced Golden Light Motes VAO
    const mProg = buildProgram(moteVert, moteFrag);
    const mVao = gl.createVertexArray();
    gl.bindVertexArray(mVao);
    const uQuad = getUnitQuad();
    const mGeoVBO = makeBuf(gl.ARRAY_BUFFER, uQuad.verts);
    const mGeoEBO = makeBuf(gl.ELEMENT_ARRAY_BUFFER, uQuad.tris);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
    const mInstVBO = makeBuf(gl.ARRAY_BUFFER, moteInst);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 20, 0);
    gl.vertexAttribDivisor(1, 1);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 20, 12);
    gl.vertexAttribDivisor(2, 1);

    // 7. Dynamic 3D Kinship Path Cord VAO (reuses tubeProg with kind=9.0)
    const pathVao = gl.createVertexArray();
    gl.bindVertexArray(pathVao);
    const pathVBO = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, pathVBO);
    gl.bufferData(gl.ARRAY_BUFFER, 0, gl.DYNAMIC_DRAW);
    const pathEBO = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, pathEBO);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, 0, gl.DYNAMIC_DRAW);
    [3, 3, 1].forEach((sz, i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, sz, gl.FLOAT, false, 28, i * 12);
    });

    gl.bindVertexArray(null);

    const locs = (p) => ({
      orbit: gl.getUniformLocation(p, 'orbit'),
      frame: gl.getUniformLocation(p, 'frame'),
      yScale: gl.getUniformLocation(p, 'yScale'),
      night: gl.getUniformLocation(p, 'night'),
      uTime: gl.getUniformLocation(p, 'uTime'),
      uWood: gl.getUniformLocation(p, 'uWood'),
      uTwig: gl.getUniformLocation(p, 'uTwig'),
      uFocusPos: gl.getUniformLocation(p, 'uFocusPos'),
      uFocusOn: gl.getUniformLocation(p, 'uFocusOn'),
      uAmCount: gl.getUniformLocation(p, 'uAmCount'),
      uAmLight: gl.getUniformLocation(p, 'uAmLight[0]'),
      uPathCount: gl.getUniformLocation(p, 'uPathCount'),
      uPathPts: gl.getUniformLocation(p, 'uPathPts[0]') || gl.getUniformLocation(p, 'uPathPts'),
      canopy: gl.getUniformLocation(p, 'canopy'),
      lightDepth: gl.getUniformLocation(p, 'lightDepth'),
      sunFrame: gl.getUniformLocation(p, 'sunFrame'),
      texel: gl.getUniformLocation(p, 'texel'),
    });

    gpu = {
      light: bakeLight(tubeVao, leafVao, uLeaf.tris.length),
      shadeVolume,
      streams: { tubeVBO, tubeEBO, leafInstVBO, sphInstVBO, crInstVBO, blInstVBO, mInstVBO },
      progs: [tubeProg, leafProg, sphProg, blProg, mProg],
      vaos: [tubeVao, leafVao, sphVao, crVao, blVao, mVao, pathVao],
      bufs: [
        tubeVBO,
        tubeEBO,
        leafGeoVBO,
        leafGeoEBO,
        leafInstVBO,
        sphGeoVBO,
        sphGeoEBO,
        sphInstVBO,
        crGeoVBO,
        crGeoEBO,
        crInstVBO,
        blGeoVBO,
        blGeoEBO,
        blInstVBO,
        mGeoVBO,
        mGeoEBO,
        mInstVBO,
        pathVBO,
        pathEBO,
      ],
      locs: [locs(tubeProg), locs(leafProg), locs(sphProg), locs(blProg), locs(mProg)],
      uLeafCount: uLeaf.tris.length,
      farCount: uLeaf.farCount,
      uSphCount: uSph.tris.length,
      uCrCount: uCr.tris.length,
      uBlCount: uBl.tris.length,
      pathVBO,
      pathEBO,
      pathTriCount: 0,
      lastPathKey: '',
    };
  }

  function syncPathCord(pathVec, pathCount) {
    if (!gpu) return;
    if (pathCount < 2 || !pathVec) {
      gpu.pathTriCount = 0;
      gpu.lastPathKey = '';
      return;
    }
    let key = String(pathCount);
    for (let i = 0; i < pathCount * 3; i++) key += ',' + pathVec[i].toFixed(3);
    if (key === gpu.lastPathKey) return;
    gpu.lastPathKey = key;

    const spine = sampleCord(pathVec, pathCount);
    const k = 6,
      r = pathCount === 2 ? Math.min(0.045, 0.15 * pairLength(pathVec)) : 0.045,
      tau = Math.PI * 2;
    const len = spine.length;
    const pv = new Float32Array(len * k * 7);
    const pi = new Uint16Array((len - 1) * k * 6);
    let vp = 0,
      tp = 0,
      vc = 0;
    let ux = 0,
      uy = 0,
      uz = 0,
      hasU = false;
    for (let i = 0; i < len; i++) {
      const pNext = spine[i < len - 1 ? i + 1 : len - 1];
      const pPrev = spine[i > 0 ? i - 1 : 0];
      let dx = pNext[0] - pPrev[0],
        dy = pNext[1] - pPrev[1],
        dz = pNext[2] - pPrev[2];
      const dm = Math.hypot(dx, dy, dz) || 1;
      dx /= dm;
      dy /= dm;
      dz /= dm;
      if (!hasU) {
        if (Math.abs(dz) < 0.9) {
          ux = 0;
          uy = 0;
          uz = 1;
        } else {
          ux = 0;
          uy = 1;
          uz = 0;
        }
        hasU = true;
      }
      let vx = dy * uz - dz * uy,
        vy = dz * ux - dx * uz,
        vz = dx * uy - dy * ux;
      const vm = Math.hypot(vx, vy, vz) || 1;
      vx /= vm;
      vy /= vm;
      vz /= vm;
      ux = vy * dz - vz * dy;
      uy = vz * dx - vx * dz;
      uz = vx * dy - vy * dx;
      const cur = spine[i],
        base = vc;
      for (let j = 0; j < k; j++) {
        const a = (tau * j) / k,
          ca = Math.cos(a),
          sa = Math.sin(a);
        const nx = ux * ca + vx * sa,
          ny = uy * ca + vy * sa,
          nz = uz * ca + vz * sa;
        pv[vp++] = cur[0] + nx * r;
        pv[vp++] = cur[1] + ny * r;
        pv[vp++] = cur[2] + nz * r;
        pv[vp++] = nx;
        pv[vp++] = ny;
        pv[vp++] = nz;
        pv[vp++] = 9.0;
        const at = vc++;
        if (i) {
          const next = base + ((j + 1) % k);
          pi[tp++] = at - k;
          pi[tp++] = next - k;
          pi[tp++] = next;
          pi[tp++] = at - k;
          pi[tp++] = next;
          pi[tp++] = at;
        }
      }
    }
    // ELEMENT_ARRAY_BUFFER belongs to the currently bound VAO. Never replace
    // the crown, blossom or sphere indices while uploading the family cord.
    gl.bindVertexArray(gpu.vaos[6]);
    gl.bindBuffer(gl.ARRAY_BUFFER, gpu.pathVBO);
    gl.bufferData(gl.ARRAY_BUFFER, pv, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gpu.pathEBO);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, pi, gl.DYNAMIC_DRAW);
    gl.bindVertexArray(null);
    gpu.pathTriCount = pi.length;
  }

  function releaseGPU() {
    if (!gpu) return;
    depthPrograms.forEach((p) => gl.deleteProgram(p));
    depthPrograms.clear();
    gl.deleteTexture(gpu.shadeVolume);
    gl.deleteTexture(gpu.light.texture);
    gpu.bufs.forEach((b) => gl.deleteBuffer(b));
    gpu.vaos.forEach((v) => gl.deleteVertexArray(v));
    gpu.progs.forEach((p) => gl.deleteProgram(p));
    gpu = null;
  }

  initGPU();

  // Poll without blocking: dragging must not enqueue obsolete views behind a
  // busy GPU. A forced paint for export, recovery or a new scene still wins.
  let pending = null,
    submitted = 0;
  function busy() {
    if (!pending || contextLost) return false;
    if (gl.clientWaitSync(pending, 0, 0) === gl.TIMEOUT_EXPIRED) {
      // Decorative motion gets no slot while the previous frame is late.
      // Only a camera update may bypass a very slow fence.
      const age = performance.now() - submitted;
      if (age >= 82) ambientUntil = 0;
      if (age < 220) return true;
    }
    gl.deleteSync(pending);
    pending = null;
    return false;
  }
  let moteRaf = 0;
  let lastMoteDraw = 0,
    ambientUntil = 0;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tickMotes = (now) => {
    moteRaf = 0;
    if (contextLost || !gpu || !lastDrawArgs || document.hidden || reducedMotion) return;
    if (now > ambientUntil) return;
    if (now - lastMoteDraw >= 82) {
      // Do not race a gesture for the next free GPU slot. A new interactive
      // frame can start a fresh ambient cycle when the device catches up.
      if (busy() || now > ambientUntil) return;
      lastMoteDraw = now;
      drawImpl(lastDrawArgs, now * 0.001, true);
    }
    moteRaf = requestAnimationFrame(tickMotes);
  };

  const onLost = (e) => {
    e.preventDefault();
    contextLost = true;
    pending = null;
    depthPrograms.clear();
    if (moteRaf) cancelAnimationFrame(moteRaf);
    moteRaf = 0;
    gpu = null;
  };
  const onRestored = () => {
    contextLost = false;
    initGPU();
    if (lastDrawArgs) drawImpl(lastDrawArgs);
  };
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);

  function drawImpl(args, tSec = performance.now() * 0.001, ambient = false) {
    lastDrawArgs = args;
    if (contextLost || !gpu) return;
    const { ca, sa, ct, st, scale, ox, oy, focus, pathVec, pathCount = 0 } = args;
    const trace = mesh.traces?.get(args.traceName);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const fx = (2 * scale) / w,
      fy = (2 * scale) / h,
      fz = (ox * 2) / w - 1,
      fw = 1 - (oy * 2) / h;

    const setup = (pIdx, vIdx = pIdx) => {
      gl.useProgram(gpu.progs[pIdx]);
      gl.bindVertexArray(gpu.vaos[vIdx]);
      const u = gpu.locs[pIdx];
      gl.uniform4f(u.orbit, ca, sa, ct, st);
      gl.uniform4f(u.frame, fx, fy, fz, fw);
      gl.uniform1f(u.yScale, yScale);
      gl.uniform1f(u.night, Number(dark));
      if (u.uTime) gl.uniform1f(u.uTime, reducedMotion ? 0 : tSec);
      if (u.canopy) gl.uniform1i(u.canopy, 0);
      if (u.lightDepth) {
        gl.uniform1i(u.lightDepth, 1);
        gl.uniformMatrix3fv(u.sunFrame, false, gpu.light.basis);
        gl.uniform1f(u.texel, gpu.light.texel);
      }
      if (u.uTwig) gl.uniform2i(u.uTwig, trace?.[4] || 0, trace?.[5] || 0);
      if (u.uWood) gl.uniform4i(u.uWood, trace?.[0] || 0, trace?.[1] || 0, trace?.[2] || 0, trace?.[3] || 0);
      if (u.uFocusOn) gl.uniform1f(u.uFocusOn, focus ? 1 : 0);
      if (u.uFocusPos && focus) gl.uniform3f(u.uFocusPos, focus[0], focus[1], focus[2]);
      if (u.uAmCount) gl.uniform1i(u.uAmCount, args.amCount ?? -1);
      if (u.uAmLight && args.amCount > 0) gl.uniform3fv(u.uAmLight, args.amLights);
      if (u.uPathCount) gl.uniform1i(u.uPathCount, pathCount);
      if (u.uPathPts && pathCount >= 2 && pathVec) gl.uniform3fv(u.uPathPts, pathVec);
    };

    if (indices.length) {
      setup(0);
      drawWood();
    }
    if (leafCount) {
      setup(1);
      const far = scale * ratio < 108;
      gl.drawElementsInstanced(
        gl.TRIANGLES,
        far ? gpu.farCount : gpu.uLeafCount,
        gl.UNSIGNED_SHORT,
        far ? gpu.uLeafCount * 2 : 0,
        leafCount,
      );
    }
    if (sphereCount) {
      setup(2);
      gl.drawElementsInstanced(gl.TRIANGLES, gpu.uSphCount, gl.UNSIGNED_SHORT, 0, sphereCount);
    }
    if (crownCount) {
      setup(2, 3);
      gl.drawElementsInstanced(gl.TRIANGLES, gpu.uCrCount, gl.UNSIGNED_SHORT, 0, crownCount);
    }
    if (blossomCount) {
      setup(3, 4);
      gl.drawElementsInstanced(gl.TRIANGLES, gpu.uBlCount, gl.UNSIGNED_SHORT, 0, blossomCount);
    }
    syncPathCord(pathVec, pathCount);
    if (gpu.pathTriCount) {
      setup(0, 6);
      gl.drawElements(gl.TRIANGLES, gpu.pathTriCount, gl.UNSIGNED_SHORT, 0);
    }
    if (moteCount) {
      gl.depthMask(false);
      setup(4, 5);
      gl.drawElementsInstanced(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0, moteCount);
      gl.depthMask(true);
    }
    gl.bindVertexArray(null);
    if (pending) gl.deleteSync(pending);
    pending = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    submitted = performance.now();
    // One animation chain. A static reading surface stops consuming frames after the introduction.
    if (!ambient && !reducedMotion) {
      lastMoteDraw = performance.now();
      ambientUntil = lastMoteDraw + 4200;
    }
    if (!ambient && !reducedMotion && !moteRaf && !document.hidden) {
      moteRaf = requestAnimationFrame(tickMotes);
    }
  }

  // A scene owns labels and camera interactions. Its device can outlive them
  // during a continuous tree visit, including branch switches and resizes.
  function suspend() {
    if (moteRaf) cancelAnimationFrame(moteRaf);
    moteRaf = 0;
    lastDrawArgs = null;
    if (pending) gl.deleteSync(pending);
    pending = null;
  }

  function uploadModel() {
    const b = gpu.streams;
    const write = (buf, data, target = gl.ARRAY_BUFFER) => {
      gl.bindBuffer(target, buf);
      gl.bufferData(target, data, gl.STATIC_DRAW);
    };
    gl.bindVertexArray(gpu.vaos[0]);
    write(b.tubeVBO, verts);
    write(b.tubeEBO, indices, gl.ELEMENT_ARRAY_BUFFER);
    gl.bindVertexArray(null);
    write(b.leafInstVBO, leafInst);
    write(b.sphInstVBO, sphereInst);
    write(b.crInstVBO, crownInst);
    write(b.blInstVBO, blossomInst);
    write(b.mInstVBO, moteInst);
    gpu.lastPathKey = '';
    gpu.pathTriCount = 0;
  }
  return {
    draw: drawImpl,
    isFallback: false,
    busy,
    suspend,
    remount(nextModel, nextW, nextH, nextDark, nextScale, nextBare = false) {
      suspend();
      const changed = model !== nextModel;
      const season = bare !== nextBare;
      const relight = dark !== nextDark || gpu?.light.size !== (phoneGrove.matches ? 768 : 1280);
      model = nextModel;
      w = nextW;
      h = nextH;
      dark = nextDark;
      yScale = nextScale;
      bare = nextBare;
      fitSurface();
      if (changed || season) selectMesh();
      // A restore uses the most recent model, viewport and lighting.
      if (contextLost || !gpu) return this;
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      if (changed) uploadModel();
      if (changed || season) {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_3D, gpu.shadeVolume);
        gl.texSubImage3D(
          gl.TEXTURE_3D,
          0,
          0,
          0,
          0,
          48,
          48,
          48,
          gl.RED,
          gl.UNSIGNED_BYTE,
          canopyDensity(mesh),
        );
      }
      if (changed || season || relight) {
        gpu.light = bakeLight(gpu.vaos[0], gpu.vaos[1], gpu.uLeafCount);
      }
      return this;
    },
    destroy() {
      suspend();
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      releaseGPU();
      if (residentMesh?.model === model) residentMesh = null;
      dropSurface();
      if (!contextLost) gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}

function layerButton(id, c, w) {
  const groups = layersFor(id);
  const total = [...groups.values()].flat().length;
  const label = c.layer && groups.has(c.layer)
    ? (c.layer === 'unknown' && id === 'jacob' ? 'Ветви' : layerName(c.layer, id)) +
        ' · ' + groups.get(c.layer).length + '/' + total
    : w < 730 ? 'Ветви · ' + total : 'Сравнить ветви';
  const chart = '<svg aria-hidden="true" viewBox="0 0 16 16" width="15" height="15">' +
    '<path d="M2 3H15M2 8H11M2 13H7" stroke="currentColor" stroke-width="2"/></svg>';
  return '<button data-act="layers" aria-haspopup="dialog" class="layerNote familyStats" ' +
    'title="Сравнить ветви" aria-label="' + (label.startsWith('Сравнить') ? 'Сравнить ветви' : 'Сравнить ветви · ' + label) + '">' +
    chart + '<span>' + label + '</span></button>';
}

function familyKey(id, c) {
  const groups = layersFor(id);
  if (groups.size <= 1) return;
  const total = [...groups.values()].flat().length;
  const label = id === 'jacob' ? 'Сыновья' : 'Дети';
  const reset = '<button aria-pressed="' + !c.layer + '" data-branch="" title="Показать всех" ' +
    'aria-label="' + label + ' · показать всех, ' + total + '">' + label + '<b>' + total + '</b></button>';
  const strip = [...groups]
    .sort(([a], [b]) => layerRank(a) - layerRank(b))
    .map(([k, ids]) => {
      const current = k === c.layer;
      const name = k === 'unknown' && id !== 'jacob' ? 'Второй родитель не указан в данных' : layerName(k, id);
      const action = current ? 'Показать всех' : 'Показать отдельно';
      return '<button aria-pressed="' + current + '" data-branch="' + k + '" title="' + name + ' · ' +
        action + '" aria-label="' + name + ', ' + ids.length + ' из ' + total + '. ' + action + '">' +
        layerName(k, id) + '<b>' + ids.length + '</b></button>';
    })
    .join('');
  $('#mast').insertAdjacentHTML(
    'beforeend',
    '<div class="branchKey" role="group" aria-label="Дети по второму родителю">' + reset + strip + '</div>',
  );
}

function sculpture(
  stage,
  w,
  h,
  id,
  c,
  theme,
  pathIds = null,
  landing = null,
  reading = null,
  retained = null,
) {
  const dark = theme === 'dark',
    tiny = w < 620;
  const timelineActive = !id && !c.chapter && Number.isInteger(c.am);
  const femaleLayer = !id && !c.chapter && c.women;
  const temporal = timelineActive || femaleLayer;
  const model = groveCached(id, c.chapter, c.layer).model;
  let retired = false;
  if (!model.portable) c.tilt = Math.max(-0.04, c.tilt);
  stage.replaceChildren();
  const overlay = document.createElement('div');
  overlay.className = 'callouts';
  stage.append(overlay);

  const sorted = model.points.slice().sort((a, b) => b.rank - a.rank);
  const html = sorted.map((m) => {
    const main = id ? m.name === id : anchors.includes(m.name);
    // A marker in the family view describes only this specific relationship.
    const relation =
      id && m.name !== id ? index.get(id).find((t) => t.id === m.name && !conflict(t.e))?.e : null;
    const rev = relation
      ? verified(relation) && !interpretation(relation)
      : index.get(m.name).some((t) => verified(t.e));
    const role = relation ? label(relation, m.name) : m.sub;
    // The short family panel has room for a role below the few featured
    // names. The full view on a narrow phone needs all twelve names first.
    const showRole =
      m.sub || (relation && ((w >= 680 && h >= 508) || (tiny && fullFamily !== id && w >= 355 && h >= 266)));
    const nm = short(m.name);
    return (
      '<button data-person="' +
      m.name +
      '" class="joint ' +
      (main ? 'primary ' : '') +
      (id && main ? 'chosen ' : '') +
      (id && main ? '' : rev ? 'reviewed' : 'unreviewed') +
      '" aria-label="' +
      escapeHTML(nm + (role ? ' · ' + role : '') + (relation ? ' · ' + status(relation) : '')) +
      '" hidden><span>' +
      nm +
      '</span>' +
      (showRole ? ' <small>' + escapeHTML(m.sub || role) + '</small>' : '') +
      '</button>'
    );
  });
  overlay.innerHTML = html.join('');
  const nodes = [...overlay.children];
  const guides = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  guides.setAttribute('class', 'chart');
  guides.setAttribute('aria-hidden', 'true');
  overlay.prepend(guides);
  const tip = document.createElement('div');
  tip.className = 'hoverTip';
  tip.hidden = true;
  overlay.append(tip);
  let compassEl = null;
  if (!tiny && h >= 280) {
    compassEl = document.createElement('button');
    compassEl.className = 'camCompass';
    compassEl.dataset.act = 'reset';
    compassEl.title = 'Ориентация 3D · Нажмите для сброса вида';
    compassEl.setAttribute('aria-label', 'Сбросить вид 3D (ориентация 0°)');
    compassEl.innerHTML =
      '<svg viewBox="0 0 40 40" width="38" height="38" aria-hidden="true">' +
      '<circle cx="20" cy="20" r="17" fill="none" stroke="var(--rule)" stroke-width="1"/>' +
      '<g class="needle"><path d="M20 6 L23.5 20 L20 17.5 L16.5 20 Z" fill="var(--gold)"/>' +
      '<path d="M20 34 L23 20 L20 22.5 L17 20 Z" fill="var(--muted)" opacity="0.5"/></g>' +
      '<circle cx="20" cy="20" r="2" fill="var(--ink)"/>' +
      '</svg><span class="deg" aria-hidden="true"></span>';
    stage.append(compassEl);
  }
  if (!id && !c.chapter && !tiny && h >= 380) {
    const ruler = document.createElement('nav');
    ruler.className = 'eraRuler';
    ruler.setAttribute('aria-label', 'Поколенческие вехи');
    const eras = [
      ['jesus', 'VI', 'Христос'],
      ['david', 'V', 'Давид'],
      ['jacob', 'IV', 'Иаков'],
      ['abram', 'III', 'Авраам'],
      ['noah', 'II', 'Ной'],
      ['adam', 'I', 'Адам'],
    ];
    ruler.innerHTML = eras
      .map(([k, r, n]) => '<button data-person="' + k + '"><b>' + r + '</b><span>' + n + '</span></button>')
      .join('');
    stage.append(ruler);
  }
  let hoverName = null;
  $('#legend').innerHTML =
    (!id
      ? '<div class="sectionToggle"><button data-space="0" aria-pressed="' +
        (c.chapter === 0 && !temporal) +
        '">Всё древо</button><button data-space="1" aria-pressed="' +
        (c.chapter === 1) +
        '">Два перечня</button><button data-co="on" aria-pressed="' +
        Boolean(timelineActive) +
        '">Годы</button></div>'
      : '') +
    '<button data-act="above" aria-label="Вид сверху" class="viewAbove">' +
    icon('turn', 17) +
    ' <span>Вид сверху</span></button>' +
    '<button data-act="export-png" aria-label="Сохранить PNG" title="Сохранить 3D-вид как PNG" class="exportPng">' +
    '<span>PNG</span></button>';

  // Retain every real bend in the selected route. The context overlay follows
  // the same 3D joints as the gold cord, without the shader's 16-point limit.
  // The paths reuse the same joints and camera. Only the overlay changes
  // when the reader selects another line. Curves are sampled once per scene.
  function projectablePath(path) {
    if (!path || path.names.length < 3) return null;
    const points = path.names.map((name) => model.points.find((m) => m.name === name)?.p);
    if (!points.every(Boolean)) return null;
    return {
      ...path,
      points,
      curves: path.steps.map((_, j) => sampleCord([...points[j], ...points[j + 1]], 2)),
    };
  }
  let primary = projectablePath(reading),
    alternate = projectablePath(reading?.other),
    trackB = reading?.trackB;
  const links = primary?.curves;
  let wide = !!(links && reading.wide);
  let frame = wide ? 1 : 0,
    frameAnim = 0;
  function switchFrame(value) {
    cancelAnimationFrame(frameAnim);
    wide = value;
    showFrameAction();
    Object.assign(c, { x: 0, y: 0, z: 1 });
    const from = frame,
      to = wide ? 1 : 0;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      frame = to;
      paint();
      return;
    }
    const start = performance.now();
    function fly(now) {
      const t = clamp((now - start) / 430, 0, 1);
      frame = from + (to - from) * t * t * (3 - 2 * t);
      paintNow();
      if (t < 1) frameAnim = requestAnimationFrame(fly);
    }
    frameAnim = requestAnimationFrame(fly);
  }
  let frameButton;
  function showFrameAction() {
    frameButton.innerHTML = icon(wide ? 'search' : 'path', 17) + (wide ? 'К паре' : 'Весь путь');
    frameButton.title = wide ? 'Приблизить выбранную пару' : 'Показать весь путь на древе';
  }
  if (links) {
    frameButton = document.createElement('button');
    frameButton.className = 'framePath';
    frameButton.dataset.walk = 'wide';
    showFrameAction();
    $('#legend').prepend(frameButton);
  }
  // Pick against the actual projected curves, also after rotation and zoom.
  let onScreen = [];
  function pickRoute(x, y) {
    if (!wide) return null;
    let best = tiny ? 14 : 9,
      hit = null;
    onScreen.forEach(({ pts, index, other }) => {
      for (let k = 1; k < pts.length; k++) {
        const a = pts[k - 1],
          b = pts[k];
        const dx = b.x - a.x,
          dy = b.y - a.y;
        const u = clamp(((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
        const dist = Math.hypot(x - a.x - u * dx, y - a.y - u * dy);
        if (dist < best) {
          best = dist;
          hit = { index, other };
        }
      }
    });
    return hit;
  }
  function pickLink(x, y) {
    return pickRoute(x, y)?.index ?? -1;
  }
  const routeTints = ['#96f1de', '#ffae96'];
  function contextInk(project, at) {
    onScreen = [];
    const ink = ['<g class="routeTrace" fill="none" stroke-linecap="round" stroke-linejoin="round">'],
      beads = [];
    function trace(branch, other) {
      branch.curves.forEach((curve, j) => {
        const shared = alternate && primary.steps[j].e === alternate.steps[j].e;
        if (other && shared) return;
        const tint = shared ? '#fff3cd' : routeTints[Number(other !== !!trackB)];
        const pts = curve.map(project);
        const pt = pts[0];
        const fromCrown = model.summit && branch.names[j] === 'jesus',
          toCrown = model.summit && branch.names[j + 1] === 'jesus';
        if (fromCrown) pts.splice(0, 2);
        if (toCrown) pts.splice(-2);
        onScreen.push({ pts, index: j, other });
        if (!other && j === at) {
          const center = pts[Math.floor(pts.length / 2)];
          ink.push(
            `<circle class="activeGlow" cx="${center.x}" cy="${center.y}" r="${tiny ? 19 : 27}" fill="url(#halo)"/>`,
          );
        }
        if (other || j !== at || fromCrown || toCrown) {
          const line = pts
            .map(({ x, y }, k) => (k ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1))
            .join(' ');
          const dash = verified(branch.steps[j].e) ? '' : ' stroke-dasharray="4.5 4"';
          const width = other && j === at ? 2.85 : 1.95;
          ink.push(
            `<g ${other ? 'data-alt-link' : 'data-link'}="${j}"${dash}><path d="${line}" stroke="#05272b" stroke-width="${width + 2.1}" opacity=".85"/><path d="${line}" stroke="${tint}" stroke-width="${width}"/></g>`,
          );
        }
        if (
          j === 0 ||
          j === at ||
          j === at + 1 ||
          fromCrown ||
          (other && branch.names[j] === primary.names[j])
        )
          return;
        beads.push(
          `<circle cx="${pt.x}" cy="${pt.y}" r="2.6" fill="${tint}" stroke="#103d39" stroke-width="1.2"/>`,
        );
      });
    }
    trace(primary, false);
    if (alternate) trace(alternate, true);
    return ink.join('') + beads.join('') + '</g>';
  }
  if (id && layersFor(id).size > 1) {
    $('#legend').insertAdjacentHTML('afterbegin', layerButton(id, c, w));
  }
  if (!id && !c.chapter) {
    $('#legend').insertAdjacentHTML(
      'beforeend',
      '<button class="leaves" aria-pressed="' +
        !c.bare +
        '" data-act="leaves" aria-label="Листва"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M5 18C1 6 13 7 20 3c1 10-2 19-15 15ZM3 22 15 10"/></svg><span>Листва</span></button>',
    );
    const ids = ['noah', 'jacob', 'david'];
    const names = ['Народы от Ноя', 'Двенадцать сыновей', 'Дом Давида'];
    stage.insertAdjacentHTML(
      'beforeend',
      '<div class="exhibit"><h2><button class="expandBranches" data-act="families" aria-haspopup="dialog">Выберите ветвь ' +
        icon('list', 17) +
        '</button></h2>' +
        ids
          .map(
            (k, i) =>
              '<button data-person="' +
              k +
              '"><span>' +
              ['I', 'II', 'III'][i] +
              '</span>' +
              names[i] +
              '</button>',
          )
          .join('') +
        '<button data-guide="sons"><span>IV</span>Четыре матери</button><p>Наведите на имя, чтобы увидеть его ветвь.</p><button class="branches" data-space="1"><small>От Давида ко Христу</small><span class="copper">Матфей</span><span class="turquoise">Лука</span></button></div>',
    );
  }
  const overviewNames = !id && !temporal && !pathIds && !c.chapter && $('#mast h1');
  const moreNames = (id && !view.child) || overviewNames ? document.createElement('button') : null;
  if (moreNames) {
    moreNames.hidden = true;
    moreNames.dataset.act = 'hidden-names';
    moreNames.setAttribute('aria-haspopup', 'dialog');
    $('#mast h1').append(moreNames);
  }
  const countBadge = document.createElement('span');
  countBadge.className = 'labelMeter';
  $('#legend').append(countBadge);
  const panel = stage.querySelector('.exhibit');
  const help = !temporal && !c.chapter && !id && panel?.offsetWidth ? panel.querySelector('p') : null;
  const ribbon =
    !pathIds && !temporal && !c.chapter && !id && !help ? document.querySelector('#mast .eyebrow') : null;
  const ribbonDefault = ribbon?.textContent;
  // A press, keyboard focus or hover can answer "whose child?" without
  // opening a sheet. The permanent heading still determines the stage size.
  const mast = document.querySelector('#mast');
  const peek = document.createElement('div');
  peek.className = 'parentPeek';
  peek.hidden = true;
  peek.setAttribute('role', 'status');
  if (!id && !temporal && !pathIds && !c.chapter && mast.clientHeight >= 54) mast.append(peek);
  function showParents(name) {
    if (!peek.isConnected) return;
    peek.hidden = true;
    peek.replaceChildren();
    if (!name) return;
    const parents = index.get(name).filter(({ e }) => e.to === name && e.kind !== 'spouse' && !conflict(e));
    if (!parents.length) return;
    const heading = document.createElement('strong');
    const hint = homonymHint(name);
    heading.textContent = short(name) + (hint ? ' · ' + hint : '');
    peek.append(heading);
    for (const { id: parent, e } of parents) {
      const row = document.createElement('span');
      const role = document.createElement('small');
      role.textContent = label(e, parent);
      row.append(role, short(parent));
      if (!verified(e)) {
        const note = document.createElement('em');
        note.textContent = 'На сверке';
        row.append(note);
      }
      peek.append(row);
    }
    peek.hidden = false;
    // In a short landscape header or with enlarged type, keep the normal
    // name and reference instead of clipping the status of an assertion.
    if (peek.scrollWidth > peek.clientWidth || peek.scrollHeight > mast.clientHeight) peek.hidden = true;
  }
  if (help) help.classList.add('traceHelp');
  const instructions = help?.textContent;
  // The year selects a set of independent lights. No path is inferred between contemporaries.
  const amLights = new Float32Array(16 * 3);
  let amIds = [];
  if (femaleLayer) {
    amIds = people.filter((x) => x.gender === 'f').map((x) => x.id);
    panel.innerHTML =
      '<h2>Ветви семьи</h2>' +
      ['eve', 'sarah', 'jochebed', 'ruth', 'bathsheba', 'mary']
        .map(
          (id) =>
            '<button data-guide="explore" data-from="' + id + '" data-matron="1">' + short(id) + '</button>',
        )
        .join('') +
      '<p>Подсвечены все женщины книги. Откройте имя, чтобы различить проверенные и ожидающие сверки связи.</p>';
    $('#mast').insertAdjacentHTML(
      'beforeend',
      '<button class="toMothers" data-guide="explore" data-matron="1" data-from="leah">Материнские линии ' +
        icon('next', 16) +
        '</button>',
    );
  }
  if (timelineActive) {
    const mast = $('#mast');
    mast.innerHTML =
      '<h1>Современники</h1><div class="amDial"><output></output><input type="range" min="0" max="4000" step="1" aria-label="Год от Адама"><span>4000</span><button aria-label="Годы и места" title="Годы и места" class="amBook">' +
      icon('book', 18) +
      '</button></div><div class="amList"  aria-live="polite"></div>';
    const knob = mast.querySelector('input');
    const dial = mast.querySelector('output');
    const names = mast.querySelector('.amList');
    mast.querySelector('.amBook').onclick = (e) => {
      e.stopPropagation();
      begin('explore', true, null, {
        d: 'time',
        year: c.am,
        person: amIds[0] || 'abram',
        pair: amIds.at(-1) || 'jacob',
      });
    };
    const epochs = [
      ['Адам и Ламех', 890],
      ['Перед потопом', 1650],
      ['Рождение Авраама', 2008],
      ['Исаак и Сарра', 2120],
      ['Иаков и Авраам', 2168],
      ['Давид', 2950],
    ];
    panel.innerHTML =
      '<h2>Годы жизни</h2>' +
      epochs
        .map(([caption, y]) => '<button data-am="' + y + '"><span>' + y + '</span> ' + caption + '</button>')
        .join('') +
      '<p>Шкала от Адама по масоретскому тексту. Совпадение лет не означает встречи. Датированы ' +
      research.dates.length +
      ' из ' +
      people.length +
      '.</p>';
    const setYear = (am, update = true) => {
      c.am = am;
      knob.value = am;
      dial.textContent = am + ' AM';
      amIds = explore.lives(am);
      knob.setAttribute('aria-valuetext', am + ' от Адама, имён на шкале — ' + amIds.length);
      names.innerHTML =
        amIds
          .map((k) => {
            const age = am - research.dates.find(([id]) => id === k)[1];
            return (
              '<button data-person="' +
              k +
              '" aria-label="' +
              short(k) +
              ', возраст по шкале — ' +
              age +
              '">' +
              short(k) +
              ' <small>' +
              age +
              '</small></button>'
            );
          })
          .join('') || 'На шкале нет имён за этот год';
      if (update) {
        paint();
        writeState();
      }
    };
    setYear(c.am, false);
    knob.oninput = () => setYear(Number(knob.value));
    panel.querySelectorAll('[data-am]').forEach(
      (b) =>
        (b.onclick = (e) => {
          e.stopPropagation();
          setYear(Number(b.dataset.am));
        }),
    );
  }
  const steps = recordsFromDavid().map((entries) => entries.map((o) => o.sourcePersonId));
  let counter;
  if (c.chapter && !id) {
    counter = document.createElement('div');
    counter.className = 'stepper';
    const markup = () =>
      steps
        .map((ids, i) => {
          const k = Math.round(((c.position ?? 1) / 42) * (ids.length - 1));
          const key = ids[k];
          const ref = occurrence(sequences[i], key).ref;
          return (
            '<button data-person="' +
            key +
            '"><span>' +
            ref +
            ' · ' +
            (k + 1) +
            ' / ' +
            ids.length +
            '</span>' +
            title(key) +
            '</button>'
          );
        })
        .join('');
    counter.innerHTML =
      '<div class="caps">От Давида до Христа</div><div class="comparison">' +
      markup() +
      '</div><input type="range" min="0" max="42" aria-label="Доля пройденного текста" value="' +
      (c.position ?? 1) +
      '"><p>Сопоставление по доле прочитанного текста. У Луки порядок развёрнут. Высота не означает дату.</p><div class="compareRead"><span class="mobileNote">У Луки обратный порядок</span><button data-act="gospel">Сравнить списки →</button></div>';
    stage.append(counter);
    counter.querySelector('input').addEventListener('input', (e) => {
      c.position = +e.target.value;
      counter.querySelector('.comparison').innerHTML = markup();
      paint();
      writeState();
    });
  }
  // The preceding panel can have a different intrinsic width (notably a kinship path).
  // Establish the drawing buffer after both new bars and the heading have taken their places.
  w = stage.clientWidth || w;
  h = stage.clientHeight || h;
  const household = id && !c.layer && model.points.length > 13 && fullFamily === id;
  const wideFamily = household && w > h * 1.85;
  const yScale = wideFamily
    ? clamp((h / w) * 1.85, 0.59, 1)
    : household && tiny
      ? clamp((h / w) * 1.24, 1, 2.42)
      : computeTinyStretch(tiny, h, id, c.chapter);
  const gl = retained
    ? retained.remount(model, w, h, dark, yScale, !!c.bare)
    : renderer(stage, model, w, h, dark, yScale, !!c.bare);
  // Read actual shaped Cyrillic widths once per layout, never during an orbit.
  let extents;
  function measureNames() {
    const initial = nodes.map((node) => node.hidden);
    for (const node of nodes) node.hidden = false;
    extents = nodes.map((node) => ({ bw: node.offsetWidth + 2, bh: node.offsetHeight + 1 }));
    nodes.forEach((node, i) => {
      node.hidden = initial[i];
    });
  }
  measureNames();

  const compactCompare = counter && w <= 890 && h > 260;
  const reserved =
    counter && !compactCompare
      ? w > 890
        ? 288
        : 184
      : panel?.offsetWidth
        ? panel.offsetWidth + w * 0.04
        : 0;
  let visible = [];
  let pickGrid = new Map();
  const PICK_CELL = 36;
  function pick(x, y) {
    let key,
      distance = tiny ? 20 : 16;
    const cx = Math.floor(x / PICK_CELL),
      cy = Math.floor(y / PICK_CELL);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const bucket = pickGrid.get(cx + dx + ',' + (cy + dy));
        if (!bucket) continue;
        for (const item of bucket) {
          const d = Math.hypot(x - item.x, y - item.y);
          if (d < distance) {
            distance = d;
            key = item.name;
          }
        }
      }
    }
    return key;
  }
  const mobileNames = new Set(['shem', 'ham', 'japheth', 'isaac', 'moses']);
  const stageWidth = w - reserved;
  const oX = reserved + stageWidth / 2;
  function throughLabel({ x, y, bw, bh }, from, to) {
    const radiusX = bw * 0.45,
      radiusY = bh * 0.39;
    if (
      Math.max(from.x, to.x) < x - radiusX ||
      Math.min(from.x, to.x) > x + radiusX ||
      Math.max(from.y, to.y) < y - radiusY ||
      Math.min(from.y, to.y) > y + radiusY
    )
      return false;
    const dx = to.x - from.x,
      dy = to.y - from.y;
    return Math.abs(dx * (from.y - y) - dy * (from.x - x)) <= Math.abs(dx) * radiusY + Math.abs(dy) * radiusX;
  }
  function segCross(a1, a2, b1, b2) {
    const den = (a1.x - a2.x) * (b1.y - b2.y) - (a1.y - a2.y) * (b1.x - b2.x);
    if (Math.abs(den) < 1e-4) return false;
    const t = ((a1.x - b1.x) * (b1.y - b2.y) - (a1.y - b1.y) * (b1.x - b2.x)) / den;
    const u = -((a1.x - a2.x) * (a1.y - b1.y) - (a1.y - a2.y) * (a1.x - b1.x)) / den;
    return t > 0.04 && t < 0.96 && u > 0.04 && u < 0.96;
  }
  // Extra leader positions are only needed for a compact cluster of selected people.
  const spread = [];
  for (const distance of [1.32, 1.76, 2.24, 2.8]) {
    for (let i = 0; i < 20; i++) {
      const a = (i * Math.PI) / 10;
      spread.push([distance * Math.cos(a), distance * Math.sin(a) * 1.48]);
    }
  }
  // The fork stays under the eye while perspective, scale and orientation settle.
  // Interpolate the projection itself so the wood, joints and hit targets move together.
  const pivot = landing && model.points.find((m) => m.name === landing.name)?.p;
  const origin = pivot && stage.getBoundingClientRect();
  let approach = pivot ? 1 : 0,
    flight = 0;
  function settle() {
    cancelAnimationFrame(flight);
    stage.removeAttribute('data-arriving');
    if (approach) {
      approach = 0;
      cancelAnimationFrame(drawId);
      drawId = 0;
      paintNow();
    }
  }
  function paintNow() {
    if (retired) return;
    const yaw = c.yaw + approach * (id ? -0.21 : 0.16);
    const ca = Math.cos(yaw),
      sa = Math.sin(yaw),
      ct = Math.cos(c.tilt),
      st = Math.sin(c.tilt);

    const usableH = compactCompare ? h - 102 : h;
    let scale =
      Math.min(
        stageWidth / (id ? 10.95 : c.chapter ? 7.55 : 11.15),
        usableH / (tiny && counter ? 11.2 : wideFamily ? 8.31 * yScale : 8.31),
      ) * c.z;
    let ox = oX + c.x,
      oy = usableH * 0.495 + c.y;
    function project([x, y, z]) {
      const sy = y * yScale;
      const depth = z * ca + x * sa,
        qz = depth * ct + sy * st;
      const k = scale / (1 - qz / 23);
      return { x: ox + (x * ca - z * sa) * k, y: oy - (sy * ct - depth * st) * k, z: qz };
    }
    // Respect manual zoom and pan. The limiting scale is computed for
    // the unzoomed tree, with a small margin around the highest leaf tips.
    if (!pathIds && !temporal && !c.chapter && !c.bare && Math.abs(st) > .25) {
      let fit = 1;
      for (const p of model.silhouette) {
        const { x, y } = project(p);
        fit = Math.max(fit, Math.abs(x - ox) / (stageWidth * .466 * c.z),
          Math.abs(y - oy) / (usableH * .464 * c.z));
      }
      scale /= 1 + (fit - 1) * clamp((Math.abs(st) - .25) / .32, 0, 1);
    }
    const routeIndex = frame > 0 && primary ? primary.names.indexOf(pathIds[0]) : -1;
    const onTree = routeIndex >= 0 && primary.names[routeIndex + 1] === pathIds[1];
    const companionNames =
      onTree && alternate
        ? alternate.names.slice(routeIndex, routeIndex + 2).filter((name) => !pathIds.includes(name))
        : [];
    const ends = onTree ? [primary.names[0], primary.names.at(-1), ...companionNames] : [];
    const baseScale = scale,
      baseX = ox,
      baseY = oy;
    if (onTree) {
      const points = primary.points.concat(alternate?.points || []).map(project);
      // Include the summit even when the path ends on a lower bough.
      const apex = model.points.find((m) => m.name === 'jesus');
      if (apex && usableH > 280 && primary.points.length > 4) {
        points.push(project(apex.p));
        for (const [, ground] of model.mounds) {
          // Include the near edge of the rotating foot in the vertical fit.
          const radius = model.portable ? 2.015 : 0;
          points.push(project([sa * radius, ground - (model.portable ? 0.22 : 0), ca * radius]));
        }
      }
      const xs = points.map((p) => p.x),
        ys = points.map((p) => p.y);
      const wPath = Math.max(...xs) - Math.min(...xs),
        hPath = Math.max(...ys) - Math.min(...ys);
      const fit = Math.min(
        alternate && primary.points.length <= 5 ? (tiny ? 2.36 : 1.75) : tiny ? 1.3 : 1.17,
        (Math.max(100, stageWidth - (tiny ? 72 : 164)) * c.z) / Math.max(1, wPath),
        (Math.max(78, usableH - (usableH < 280 ? 68 : tiny ? 85 : 123)) * c.z) / Math.max(1, hPath),
      );
      ox -= ((Math.min(...xs) + Math.max(...xs)) / 2 - ox) * fit;
      oy -= ((Math.min(...ys) + Math.max(...ys)) / 2 - oy) * fit;
      scale *= fit;
    }
    const allScale = scale,
      allX = ox,
      allY = oy;
    if (pathIds?.length === 2 && (!onTree || frame < 1)) {
      scale = baseScale;
      ox = baseX;
      oy = baseY;
      const pair = pathIds.map((id) => model.points.find((m) => m.name === id));
      if (pair.every(Boolean)) {
        const [a, b] = pair.map((m) => project(m.p));
        // The small engraved joints along a Gospel line may be only a few
        // pixels apart. Bring their branch closer without moving the joints.
        const span = Math.hypot(b.x - a.x, b.y - a.y) / c.z;
        const framing = Math.min(
          clamp(76 / Math.max(1, span), tiny ? 2.16 : 1.9, tiny ? 3.72 : 2.86),
          (Math.max(130, stageWidth - 154) * c.z) / (Math.abs(b.x - a.x) || 1),
          (Math.max(88, usableH - 140) * c.z) / (Math.abs(b.y - a.y) || 1),
        );
        scale *= framing;
        ox -= ((a.x + b.x) * 0.5 - ox) * framing;
        oy -= ((a.y + b.y) * 0.5 - oy) * framing;
      }
    }
    if (onTree && frame < 1) {
      scale += (allScale - scale) * frame;
      ox += (allX - ox) * frame;
      oy += (allY - oy) * frame;
    }
    if (id) {
      let fit = 1;
      for (const { p } of model.points) {
        const { x, y } = project(p);
        fit = Math.max(
          fit,
          Math.abs(y - oy) / (usableH * 0.408 * c.z),
          Math.abs(x - ox) / (stageWidth * 0.446 * c.z),
        );
      }
      scale /= fit;
    }

    if (pivot) overlay.style.opacity = String(1 - 0.8 * approach);
    if (approach) {
      scale *= 1 + (id ? -0.28 : 0.23) * approach;
      const at = project(pivot);
      ox += (clamp(landing.x - origin.left, w * 0.2, w * 0.8) - at.x) * approach;
      oy += (clamp(landing.y - origin.top, h * 0.21, h * 0.72) - at.y) * approach;
    }
    const chosen = id && view.child;
    const focusTarget = chosen || hoverName || (approach && landing.name) || id || null;
    const focusPt = focusTarget ? model.points.find((m) => m.name === focusTarget)?.p || null : null;
    const pathVec = new Float32Array(48);
    let pathCount = 0;
    if (!id && !c.chapter && pathIds?.length >= 2) {
      const rawPts = pathIds.map((pid) => model.points.find((m) => m.name === pid)?.p).filter(Boolean);
      const sampled =
        rawPts.length <= 16
          ? rawPts
          : Array.from({ length: 16 }, (_, k) => rawPts[Math.round((k * (rawPts.length - 1)) / 15)]);
      pathCount = sampled.length;
      for (let k = 0; k < pathCount; k++) {
        pathVec[k * 3] = sampled[k][0];
        pathVec[k * 3 + 1] = sampled[k][1];
        pathVec[k * 3 + 2] = sampled[k][2];
      }
    }
    let amCount = temporal ? 0 : -1;
    if (temporal)
      for (const m of sorted) {
        if (amIds.includes(m.name) && amCount < 16) amLights.set(m.p, 3 * amCount++);
      }
    gl.draw({
      ca,
      sa,
      ct,
      st,
      scale,
      ox,
      oy,
      project,
      focus: focusPt,
      traceName: !temporal && !pathCount ? chosen || hoverName : null,
      pathVec,
      pathCount,
      amCount,
      amLights,
    });
    onScreen = [];
    let marks = onTree ? contextInk(project, routeIndex) : '',
      count = 0;
    if (chosen) {
      const joint = model.points.find((m) => m.name === chosen);
      if (joint?.familyRun) {
        const d = joint.familyRun.map(project).map(({ x, y }) => x.toFixed(1) + ',' + y.toFixed(1)).join(' ');
        marks += `<g class="branchThread" fill="none" stroke-linecap="round" stroke-linejoin="round"
          ${joint.pending ? 'stroke-dasharray="5 5"' : ''}>
          <polyline points="${d}" stroke="#3b2411" stroke-width="4" opacity=".8"/>
          <polyline points="${d}" stroke="#fff1a3" stroke-width="2"/></g>`;
      }
    }
    const studying = !id && !temporal && !c.chapter && c.z > 1.16;
    stage.classList.toggle('treeStudy', studying && reserved > 0);
    stage.classList.toggle('treeCrop', !pathIds && (c.z > 1.16 || Math.abs(c.y) > 8));
    // Keep an airy opening on a small phone. Removing the leaves also
    // opens a denser reading scale, without having to zoom the camera.
    const extraNames = tiny && w >= 355 && usableH >= 426;

    const maxLabels = id
      ? Math.max(model.points.length, 24)
      : usableH < 300 && w >= 540
        ? 14
        : studying && !pathIds?.length
          ? tiny
            ? 13
            : Math.min(24, Math.max(14, Math.round((stageWidth * usableH) / 33400)))
          : tiny
            ? c.z >= 1.35
              ? 22
              : 15
            : c.z >= 1.35
              ? 46
              : 30;
    const highlights = chosen ? [id, chosen] : temporal
      ? amIds
      : counter
        ? steps.map((ids) => ids[Math.round(((c.position ?? 1) / 42) * (ids.length - 1))])
        : pathIds || [];
    if (counter)
      for (const m of sorted.filter((m) => highlights.includes(m.name) && m.name !== 'jesus')) {
        const { x, y } = project(m.p);
        marks +=
          '<circle cx="' +
          x +
          '" cy="' +
          y +
          '" r="14" fill="url(#halo)" stroke="var(--gold)" stroke-width="2"/>';
      }
    let thread = null;
    let pairDistance = Infinity,
      midY = 0;
    if (!counter && pathIds?.length >= 2) {
      const idxMap = new Map(sorted.map((m, idx) => [m.name, idx]));
      const pts = pathIds
        .map((pid) => {
          const m = sorted[idxMap.get(pid)];
          return m ? project(m.p) : null;
        })
        .filter(Boolean);
      if (pts.length >= 2) {
        const crowned = model.summit && pathIds.includes('jesus');
        if (pts.length === 2 && !crowned) {
          pairDistance = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          midY = (pts[0].y + pts[1].y) / 2;
        }
        // A foreground limb can hide the cord. Keep a fine, continuous
        // highlight on its projected centreline, never across the diadem.
        if (pathCount >= 2 && !crowned) {
          thread = sampleCord(pathVec, pathCount).map(project);
          const dPath = thread
            .map((pt, i) => (i ? 'L' : 'M') + pt.x.toFixed(1) + ' ' + pt.y.toFixed(1))
            .join(' ');
          const fade = onTree || gl.isFallback ? 1 : clamp(1.11 - pairDistance / 460, 0.74, 1);
          marks += `<g class="readingCord" opacity="${fade}" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${dPath}" stroke="#512d16" stroke-width="3.7"/><path d="${dPath}" stroke="#ffe296" stroke-width="${onTree ? 2.85 : 1.85}"/></g>`;
        }
      }
    }
    const blocked = [],
      joints = sorted.map((m) => project(m.p));
    visible = joints.map((p, i) => ({ ...p, name: sorted[i].name })).sort((a, b) => b.z - a.z);
    pickGrid = new Map();
    for (const item of visible) {
      // A filtered-out name has no hit target, even under a visible label.
      if (temporal && !amIds.includes(item.name)) continue;
      // The rest of the tree is context while a pair is being read.
      if (chosen && !highlights.includes(item.name)) continue;
      if (pathIds && !highlights.includes(item.name) && !ends.includes(item.name)) continue;
      const gk = Math.floor(item.x / PICK_CELL) + ',' + Math.floor(item.y / PICK_CELL);
      let b = pickGrid.get(gk);
      if (!b) pickGrid.set(gk, (b = []));
      b.push(item);
    }

    // Subtle spatial generation rings on overview tree
    if (!id && !c.chapter && !tiny && !onTree && Math.abs(c.tilt) < 0.7) {
      for (const anchorY of [-1.47, -0.55, 0.24, 1.36]) {
        const ringPts = [];
        for (let a = 0; a <= 24; a++) {
          const ang = (a / 24) * Math.PI * 2;
          const pt = project([Math.cos(ang) * 3.8, anchorY, Math.sin(ang) * 3.8]);
          ringPts.push((a ? 'L' : 'M') + pt.x.toFixed(1) + ' ' + pt.y.toFixed(1));
        }
        marks +=
          '<path d="' +
          ringPts.join(' ') +
          'Z" fill="none" stroke="var(--rule)" stroke-width="0.7" stroke-dasharray="3 6" opacity="0.45"/>';
      }
    }

    const labelOrder = sorted
      .map((_, idx) => idx)
      .sort((ia, ib) => {
        const ma = sorted[ia],
          mb = sorted[ib];
        const ha = highlights.includes(ma.name) ? 2 : ends.includes(ma.name) ? 1 : 0;
        const hb = highlights.includes(mb.name) ? 2 : ends.includes(mb.name) ? 1 : 0;
        if (hb !== ha) return hb - ha;
        // Place the widest names on a shared fork before the short ones.
        if (household && ma.rank < 10 && mb.rank < 10) return extents[ib].bw - extents[ia].bw;
        const dr = mb.rank - ma.rank;
        if (Math.abs(dr) > 0.75) return dr;
        return joints[ib].z - joints[ia].z;
      });
    if (model.summit) {
      const apex = model.points.find((m) => m.name === 'jesus'),
        p = project(apex.p);
      const d = (scale * apex.size) / (1 - p.z / 23);
      blocked.push({ x: p.x, y: p.y, bw: 2 * d + 6, bh: 1.85 * d + 6 });
    }
    for (const i of labelOrder) {
      const m = sorted[i],
        el = nodes[i],
        p = joints[i],
        big = el.classList.contains('primary');
      if (chosen) {
        el.classList.toggle('branchTip', m.name === chosen);
        if (!highlights.includes(m.name)) {
          el.hidden = true;
          continue;
        }
      }
      const endpoint = ends.includes(m.name) && !pathIds.includes(m.name);
      if (pathIds) {
        el.classList.toggle('routeEnd', endpoint);
        el.classList.toggle('routeOther', companionNames.includes(m.name));
        el.classList.toggle('routeCoral', companionNames.includes(m.name) && !trackB);
        const pos = pathIds.indexOf(m.name);
        el.classList.toggle('pathName', pos >= 0);
        if (pos < 0 && !endpoint) {
          el.hidden = true;
          continue;
        }
      }
      if (p.x < 0 || p.x > w || p.y < 0 || p.y > h) {
        el.hidden = true;
        continue;
      }
      if (temporal && !amIds.includes(m.name)) {
        el.hidden = true;
        continue;
      }
      if (temporal && !(model.summit && m.name === 'jesus'))
        marks +=
          '<circle cx="' +
          p.x +
          '" cy="' +
          p.y +
          '" r="13" stroke="var(--green)" stroke-width="1.5" fill="url(#halo)"/>';
      const summit = model.summit && m.name === 'jesus';
      if (m.rank >= 4 && !temporal && !summit && !pathIds) {
        const glow = (big ? 14 : 6) * Math.min(1, usableH / 340);
        marks += '<circle cx="' + p.x + '" cy="' + p.y + '" r="' + glow + '" fill="url(#halo)"/>';
      }
      if (
        !endpoint &&
        !highlights.includes(m.name) &&
        ((!m.rank && c.z < 1.38) ||
          count >= maxLabels ||
          (tiny &&
            usableH < 405 &&
            !fullFamily &&
            id &&
            !c.layer &&
            c.z < 1.16 &&
            model.points.length > 13 &&
            m.rank < 9.5) ||
          (!id &&
            !c.chapter &&
            c.z < 1.2 &&
            !big &&
            (usableH < 300 || (!c.bare && (tiny ? !extraNames || !mobileNames.has(m.name) : m.rank < 6)))))
      ) {
        el.hidden = true;
        continue;
      }
      const { bw, bh } = extents[i];
      const dir = p.x >= ox ? 1 : -1;
      let rect, reserve;
      const alongMargin = !pathIds && !id && !c.chapter && w >= 560 && usableH < 300 && c.z < 1.2;
      const spreadPair = clamp((64 - pairDistance) / 43, 0, 1);
      const gap = summit
        ? (w < 365 ? 10 : 15) + (scale * m.size) / (1 - p.z / 23)
        : alongMargin
          ? 4.65 * scale
          : (big ? (tiny ? 12 : 26) : household ? (w < 365 ? 3 : 6) : id && tiny ? 5 : tiny ? 8 : 15) +
            scale * m.size +
            spreadPair * (tiny ? 22 : 47);
      const left = reserved ? reserved - 10 : 2;
      const rightBound = !pathIds && studying && !tiny && h >= 380 ? w - 124 : w - 3;
      const side = pathIds ? (p.x < oX ? -1 : 1) : Math.abs(p.x - ox) < scale * 0.45 ? (i % 2 ? 1 : -1) : dir;
      const center = id === m.name && model.points.length > 4;
      const tier = m.arm && Math.cos(c.yaw) > 0.94;
      const offsets = [
        ...(tier
          ? [
              [m.arm, 0],
              [m.arm, -0.52],
              [m.arm, 0.52],
              [m.arm, -1.16],
              [m.arm, 1.16],
              [0, -1.12],
              [0, 1.12],
            ]
          : []),
        ...(!c.bare &&
        !id &&
        !pathIds &&
        !temporal &&
        tiny &&
        c.z < 1.2 &&
        ['japheth', 'ham'].includes(m.name)
          ? [[side, -0.83]]
          : []),
        ...(spreadPair > 0 ? [[side, (p.y < midY ? -1 : 1) * spreadPair * 0.96]] : []),
        ...(center
          ? [
              [0, 0.85],
              [0, -1],
            ]
          : []),
        [side, 0],
        ...(summit
          ? [
              [-side, 0],
              [0, -(gap + 0.5 * bh) / (0.92 * bh)],
            ]
          : []),
        [side, -0.75],
        [side, 0.75],
        [-side, 0],
        [-side, -0.75],
        [-side, 0.75],
        [side, -1.5],
        [side, 1.5],
        [0, -1],
        [0, 1],
        [-side, -1.5],
        [-side, 1.5],
        [side * 1.45, -0.35],
        [side * 1.45, 0.35],
        ...(highlights.includes(m.name) || id || endpoint ? spread : []),
        ...(id || highlights.includes(m.name)
          ? [
              [0, -1.85],
              [0, 1.85],
              [-side * 1.35, -1.2],
              [side * 1.35, -2.1],
              [0, -2.6],
              [0, 2.5],
              [-side, 2.4],
              [side, 2.4],
              [-side, -2.4],
              [side, -2.4],
              [side * 2.25, 0],
              [-side * 2.25, 0],
              [side * 2.25, -1.4],
              [-side * 2.25, 1.4],
              [side * 2.25, 1.4],
              [-side * 2.25, -1.4],
            ]
          : []),
      ];
      for (const [d, dy] of offsets) {
        const x = p.x + (bw * 0.5 + gap) * d;
        const y = (alongMargin ? clamp(p.y, bh / 2 + 2, usableH - bh / 2 - 2) : p.y) + dy * (bh * 0.92);
        if (x - bw / 2 < left || x + bw / 2 > rightBound || y - bh / 2 < 2 || y + bh / 2 > usableH - 2)
          continue;
        if (
          blocked.some(
            (r) => Math.abs(r.x - x) < (r.bw + bw) * 0.5 + 3 && Math.abs(r.y - y) < (r.bh + bh) * 0.5 + 3,
          )
        )
          continue;
        if (
          joints.some(
            (q, k) =>
              k !== i &&
              (temporal || pathIds
                ? highlights.includes(sorted[k].name) || ends.includes(sorted[k].name)
                : sorted[k].rank >= m.rank || (tier && sorted[k].arm)) &&
              Math.abs(q.x - x) < bw * 0.5 + 2 &&
              Math.abs(q.y - y) < bh * 0.5 + 2,
          )
        )
          continue;
        const edgeRatio = 1 / Math.max(1, Math.abs(x - p.x) / (bw / 2 - 2), Math.abs(y - p.y) / (bh / 2 - 2));
        const end = { x: x + (p.x - x) * edgeRatio, y: y + (p.y - y) * edgeRatio };
        const candidate = { x, y, bw, bh, from: p, end };
        if (
          blocked.some(
            (r) =>
              !summit &&
              (throughLabel(r, p, end) ||
                (r.from && (throughLabel(candidate, r.from, r.end) || segCross(p, end, r.from, r.end)))),
          )
        )
          continue;
        // Reserve both paths, including the unselected route. Otherwise the
        // second parent's name can cover the very curve used to select them.
        const crosses = (points) => points.some((q, k) => k && throughLabel(candidate, points[k - 1], q));
        if (
          (thread && crosses(thread)) ||
          (onTree && alternate && onScreen.some(({ pts }) => crosses(pts)))
        ) {
          reserve ??= candidate;
          continue;
        }
        rect = candidate;
        break;
      }
      rect ??= reserve;
      if (!rect) {
        el.hidden = true;
        continue;
      }
      const { x, y, end } = rect;
      blocked.push(summit ? { x, y, bw, bh } : rect);
      count++;
      el.hidden = false;
      el.style.transform = 'translate(' + x + 'px,' + y + 'px) translate(-50%,-50%)';

      if (summit) continue;
      if (endpoint) {
        const color = companionNames.includes(m.name) ? routeTints[trackB ? 0 : 1] : '#91ead8';
        marks += `<path d="M${p.x} ${p.y}L${end.x} ${end.y}" stroke="#092e31" stroke-width="3"/><path d="M${p.x} ${p.y}L${end.x} ${end.y}" stroke="${color}" stroke-width="1.5"/><circle cx="${p.x}" cy="${p.y}" r="4" fill="${color}" stroke="#092e31" stroke-width="1.4"/>`;
        continue;
      }
      if (pathIds) {
        const d = `M${p.x} ${p.y}L${end.x} ${end.y}`;
        const radius = Math.min(5.3, pairDistance * (onTree ? 0.36 : 0.23));
        const ring = Math.min(9.4, pairDistance * 0.39);
        const alpha = clamp((pairDistance - 9) / 15, 0, 1);
        marks += `<g class="pairPin" data-pin="${m.name}" fill="none"><path d="${d}" stroke="#442816" stroke-width="3"/><path d="${d}" stroke="#ffda86" stroke-width="1.5"/>
          <circle cx="${p.x}" cy="${p.y}" r="${ring}" stroke="#ffda86" stroke-width="1.2" opacity="${alpha}"/>
          <circle cx="${p.x}" cy="${p.y}" r="${radius}" fill="#ffeaab" stroke="#764416" stroke-width="${Math.min(radius * 0.45, 1.6)}"/></g>`;
        continue;
      }
      const leader = 'M' + p.x + ' ' + p.y + 'L' + end.x + ' ' + end.y;
      marks +=
        '<path d="' +
        leader +
        '" stroke="' +
        (dark ? '#09151c' : '#fff8e4') +
        '" stroke-width="3.3" opacity=".8"/>';
      marks += line(leader, big ? 'var(--gold)' : dark ? '#f6de9e' : '#704015', 'twig');
      marks +=
        '<circle cx="' +
        p.x +
        '" cy="' +
        p.y +
        '" r="' +
        (big ? 4.5 : 2.7) +
        '" fill="' +
        (dark ? '#fff7c5' : '#ffefb0') +
        '" stroke="#b48136"/>';
    }
    tip.hidden = true;
    if (hoverName && !kinEdge(hoverName)) {
      const at = sorted.findIndex((m) => m.name === hoverName);
      const hItem = joints[at];
      if (hItem) {
        const hint = homonymHint(hoverName);
        const title = short(hoverName) + (hint ? ' (' + hint + ')' : '');
        const stamp = hoverName === 'jesus' ? 'Мф 1:16' : book[hoverName].first;
        if (ribbon && peek.hidden)
          ribbon.textContent = title.length + stamp.length < 29 ? title + ' · ' + stamp : stamp;
        if (help) help.textContent = title + ' · ' + stamp;
        if (nodes[at].hidden || (!help && !ribbon?.offsetWidth)) {
          tip.innerHTML =
            '<strong>' + escapeHTML(title) + '</strong><small>' + escapeHTML(stamp) + '</small>';
          tip.hidden = false;
          const bw = tip.offsetWidth,
            bh = tip.offsetHeight;
          const left = Math.max(6, reserved);
          const places = [];
          for (const [a, b] of [
            [0, -1],
            [0, 1],
            [1, 0],
            [-1, 0],
            [1, -1],
            [-1, -1],
            [1, 1],
            [-1, 1],
            [0, -2],
            [0, 2],
          ]) {
            const x = clamp(hItem.x + a * (bw * 0.5 + 22), left + bw * 0.5, w - bw * 0.5 - 6);
            const y = clamp(hItem.y + b * (bh * 0.5 + 24), bh * 0.5 + 3, usableH - bh * 0.5 - 3);
            const cost = blocked.reduce(
              (v, r) =>
                v +
                (Math.abs(x - r.x) < (r.bw + bw) * 0.5 + 3 && Math.abs(y - r.y) < (r.bh + bh) * 0.5 + 3
                  ? 1
                  : 0),
              0,
            );
            if (Math.abs(x - hItem.x) > bw * 0.5 + 10 || Math.abs(y - hItem.y) > bh * 0.5 + 10)
              places.push({ x, y, cost });
          }
          const location = places.sort((a, b) => a.cost - b.cost)[0];
          if (!location || (location.cost && !nodes[at].hidden)) tip.hidden = true;
          else tip.style.transform = `translate(${location.x}px,${location.y}px) translate(-50%,-50%)`;
        }
      }
    } else {
      if (help) help.textContent = instructions;
      if (ribbon) ribbon.textContent = ribbonDefault;
    }
    if (compassEl) {
      const deg = Math.round(((((c.yaw * 180) / Math.PI) % 360) + 360) % 360);
      const needle = compassEl.querySelector('.needle');
      if (needle) needle.setAttribute('transform', 'rotate(' + deg + ' 20 20)');
      const degEl = compassEl.querySelector('.deg');
      if (degEl) degEl.textContent = deg + '°';
      compassEl.setAttribute('aria-label', deg + '° · Сбросить вид 3D');
    }
    if (moreNames) {
      // A distant overview suppresses most labels by design. Only list
      // landmarks lost to projection, never all 155 people at once.
      const hidden = nodes.filter((n, i) => n.hidden && (id ||
        n.classList.contains('primary') || (usableH >= 300 &&
        (tiny ? extraNames && mobileNames.has(n.dataset.person) : sorted[i].rank >= 6))));
      const keys = hidden.map((n) => n.dataset.person).join(',');
      if (moreNames.dataset.names !== keys) {
        const names = hidden.map((n) => short(n.dataset.person)).join(', ');
        moreNames.dataset.names = keys;
        moreNames.hidden = !hidden.length;
        moreNames.title = names;
        const onlySons = id === 'jacob' && hidden.every(n => sons.includes(n.dataset.person));
        const count = hidden.length;
        moreNames.textContent = 'Ещё ' + count + (onlySons && innerWidth >= 374
          ? (count === 1 ? ' сын' : count >= 2 && count <= 4 ? ' сына' : ' сыновей') : '');
        moreNames.setAttribute('aria-label', 'Скрытые имена · ' + names);
      }
    }
    countBadge.textContent =
      !id && model.points.length > count && !tiny ? 'Подписано ' + count + ' из ' + model.points.length : '';
    if (femaleLayer) countBadge.textContent = 'Женщин в книге · ' + amIds.length;
    if (timelineActive) countBadge.textContent = 'Возраст в годах · ' + c.am + ' AM';
    countBadge.title = 'Число подписей и узлов в текущем виде. В книге всего имён — ' + people.length;
    guides.innerHTML =
      '<defs><radialGradient id="halo"><stop stop-color="#fff5a8" stop-opacity=".85"/><stop offset="1" stop-color="#ffab31" stop-opacity="0"/></radialGradient></defs>' +
      marks;
    const b = $('.viewAbove span');
    if (b) {
      b.textContent = c.tilt > 0.75 ? 'Вид сбоку' : 'Вид сверху';
      b.parentElement.setAttribute('aria-label', b.textContent);
    }
    const fieldEl = document.getElementById('field');
    if (fieldEl) {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
        fieldEl.style.setProperty('--land-x', '0px');
        fieldEl.style.setProperty('--land-y', '0px');
      } else {
        fieldEl.style.setProperty('--land-x', clamp(-Math.sin(c.yaw) * 18, -22, 22).toFixed(2) + 'px');
        fieldEl.style.setProperty('--land-y', clamp((c.tilt - 0.1) * 10, -8, 8).toFixed(2) + 'px');
      }
    }
  }
  let drawId;
  function paint() {
    if (!drawId && !retired)
      drawId = requestAnimationFrame(() => {
        drawId = 0;
        if (gl.busy?.()) return paint();
        paintNow();
      });
  }
  function setHover(name) {
    if (retired || view.child) return;
    if (hoverName === name) return;
    overlay.querySelector('.joint.tracing')?.classList.remove('tracing');
    hoverName = name || null;
    showParents(hoverName);
    if (id) {
      const joint = hoverName && visible.find((p) => p.name === hoverName);
      showKinPreview(hoverName, joint ? joint.y + stage.getBoundingClientRect().top : undefined);
    }
    const i = sorted.findIndex((m) => m.name === hoverName);
    if (i >= 0) nodes[i].classList.add('tracing');
    paint();
  }
  overlay.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'touch' || fingers.size) return;
    const b = e.target.closest('.joint[data-person]');
    if (b) setHover(b.dataset.person);
  });
  overlay.addEventListener('pointerout', (e) => {
    const b = e.target.closest('.joint[data-person]');
    if (b && !b.contains(e.relatedTarget)) setHover(null);
  });
  for (const box of [panel, stage.querySelector('.eraRuler')].filter(Boolean)) {
    box.addEventListener('pointerover', (e) => {
      const b = e.target.closest('[data-person]');
      if (b) setHover(b.dataset.person);
    });
    box.addEventListener('pointerout', (e) => {
      const b = e.target.closest('[data-person]');
      if (b && !b.contains(e.relatedTarget)) {
        const next = e.relatedTarget?.closest?.('[data-person]');
        setHover(next && box.contains(next) ? next.dataset.person : null);
      }
    });
  }
  paintNow();
  if (approach) {
    const begin = performance.now();
    stage.dataset.arriving = landing.name;
    const advance = (time) => {
      const u = clamp((time - begin) / 390, 0, 1);
      if (u >= 1 || matchMedia('(prefers-reduced-motion: reduce)').matches) return settle();
      approach = (1 - u) ** 3;
      paint();
      flight = requestAnimationFrame(advance);
    };
    flight = requestAnimationFrame(advance);
    for (const ev of ['pointerdown', 'wheel', 'keydown'])
      stage.addEventListener(ev, settle, { passive: true });
  }
  return {
    paint,
    point(name) {
      const point = visible.find((p) => p.name === name);
      if (!point || point.x < 0 || point.x > w || point.y < 0 || point.y > h) return null;
      const rect = stage.getBoundingClientRect();
      return { name, x: rect.left + point.x, y: rect.top + point.y };
    },
    measureNames() {
      const old = extents;
      measureNames();
      if (extents.some(({ bw, bh }, i) => old[i].bw !== bw || old[i].bh !== bh)) paint();
    },
    pickLink,
    pickRoute,
    swapPaths() {
      if (alternate) {
        [primary, alternate] = [alternate, primary];
        trackB = !trackB;
      }
    },
    setPathWide(value) {
      if (links) switchFrame(value);
    },
    followPair(ids) {
      pathIds = ids;
      Object.assign(c, { x: 0, y: 0, z: 1 });
      paint();
    },
    renderNow: paintNow,
    // app.js sends coordinates relative to the stage centre. The tree's
    // optical centre excludes the branch menu and the comparison strip.
    zoomAt(px, py, ratio) {
      settle();
      const usableH = compactCompare ? h - 102 : h;
      c.x += (px + w / 2 - oX - c.x) * (1 - ratio);
      c.y += (py + h / 2 - usableH * 0.495 - c.y) * (1 - ratio);
    },
    pick,
    setHover,
    device: gl.isFallback ? null : gl,
    dispose(keep = false) {
      retired = true;
      cancelAnimationFrame(frameAnim);
      cancelAnimationFrame(flight);
      stage.removeAttribute('data-arriving');
      if (pivot) for (const ev of ['pointerdown', 'wheel', 'keydown']) stage.removeEventListener(ev, settle);
      cancelAnimationFrame(drawId);
      peek.remove();
      stage.classList.remove('treeStudy', 'treeCrop');
      const fieldEl = document.getElementById('field');
      if (fieldEl) {
        fieldEl.style.setProperty('--land-x', '0px');
        fieldEl.style.setProperty('--land-y', '0px');
      }
      if (keep) gl.suspend();
      else gl.destroy();
      if (overlay.parentNode === stage) stage.replaceChildren();
    },
  };
}
// Small family loops can fold flat in a frontal view. Select an oblique
// view that separates the two sides at the fork without moving any joint.
function weaveCamera(start, paths) {
  if (paths[0].steps.length > 4) return { yaw: 0.14, tilt: 0.14 };
  const points = groveCached(null, 0, '').model.points;
  const ids = [...new Set([start, ...paths.flatMap((p) => p.steps.map((s) => s.id))])];
  const coords = ids.map((id) => points.find((m) => m.name === id).p);
  const segments = paths.flatMap((path) =>
    path.steps.map((s, i) => [ids.indexOf(i ? path.steps[i - 1].id : start), ids.indexOf(s.id)]),
  );
  const shortLoop = ids.length === 4 && paths.every((p) => p.steps.length === 2);
  const portrait = innerWidth < 620 && innerWidth < innerHeight;
  // The target scene is not mounted yet when following an address. Estimate
  // its portrait height for scoring only. Drawing and picking use the measured stage.
  const stretch = computeTinyStretch(portrait, innerHeight * 0.52, null, 0);
  let pose,
    best = -Infinity;
  for (let k = 0; k < 32; k++) {
    const yaw = (k * Math.PI) / 16,
      ca = Math.cos(yaw),
      sa = Math.sin(yaw);
    for (const tilt of [0.18, 0.36, 0.56, 0.71, 0.83]) {
      const ct = Math.cos(tilt),
        st = Math.sin(tilt);
      const near = coords.map(([x, y, z]) => z * ca + x * sa);
      const screen = coords.map(([x, y, z], i) => {
        const d = 1 - (near[i] * ct + y * stretch * st) / 23;
        return [(x * ca - z * sa) / d, (y * stretch * ct - near[i] * st) / d];
      });
      let score = (near.reduce((a, b) => a + b, 0) / near.length) * 0.15 - tilt * 0.78;
      // On a two-step loop, open up the gap between the two intermediaries
      // and reserve the longer screen dimension for the longer diagonal.
      if (shortLoop) {
        const [start, a, end, b] = screen;
        const spanX = Math.abs(a[0] - b[0]),
          spanY = Math.abs(a[1] - b[1]);
        score += 0.73 * (portrait ? spanY : spanX);
        score += 0.38 * (portrait ? start[0] - end[0] : start[1] - end[1]);
      }
      for (let j = 0; j < screen.length; j++) {
        const [x, y] = screen[j];
        for (let l = 0; l < j; l++)
          score += Math.log(Math.max(0.04, Math.hypot(x - screen[l][0], y - screen[l][1])));
      }
      // Penalise projected crossings, never edit the relationship graph.
      const area = ([x, y], [u, v], [p, q]) => (u - x) * (q - y) - (v - y) * (p - x);
      for (let j = 0; j < segments.length; j++) {
        const [a, b] = segments[j].map((k) => screen[k]);
        for (let l = 0; l < j; l++) {
          const [c, d] = segments[l].map((k) => screen[k]);
          if (area(a, b, c) * area(a, b, d) < 0 && area(c, d, a) * area(c, d, b) < 0) score -= 4;
        }
      }
      if (score > best) {
        best = score;
        pose = { yaw, tilt };
      }
    }
  }
  return pose;
}
function optimalPathCam(pa, pb) {
  const yaw = optimalPathYaw(pa, pb);
  const path = route(pa, pb);
  if (!path?.length) return { yaw };
  const ids = [pa, ...path.map((s) => s.id)];
  const pts = groveCached(null, 0, '').model.points;
  const coords = ids.map((k) => pts.find((m) => m.name === k)?.p).filter(Boolean);
  if (coords.length < 2) return { yaw };
  let minY = Infinity,
    maxY = -Infinity,
    minX = Infinity,
    maxX = -Infinity,
    minZ = Infinity,
    maxZ = -Infinity,
    sumY = 0;
  for (const p of coords) {
    if (p[0] < minX) minX = p[0];
    if (p[0] > maxX) maxX = p[0];
    if (p[1] < minY) minY = p[1];
    if (p[1] > maxY) maxY = p[1];
    if (p[2] < minZ) minZ = p[2];
    if (p[2] > maxZ) maxZ = p[2];
    sumY += p[1];
  }
  const avgY = sumY / coords.length;
  const spanY = maxY - minY;
  const spanXZ = Math.hypot(maxX - minX, maxZ - minZ);
  return {
    yaw,
    tilt: avgY > 1.1 ? 0.16 : 0.1,
    z: spanY < 3.0 && spanXZ < 4.8 ? 1.16 : 1.0,
  };
}
function optimalPathYaw(pa, pb) {
  const path = route(pa, pb);
  if (!path?.length) return 0.24;
  const ids = [pa, ...path.map((s) => s.id)];
  const pts = groveCached(null, 0, '').model.points;
  const coords = ids.map((k) => pts.find((m) => m.name === k)?.p).filter(Boolean);
  if (coords.length < 2) return 0.24;
  let cx = 0,
    cz = 0;
  for (const p of coords) {
    cx += p[0];
    cz += p[2];
  }
  cx /= coords.length;
  cz /= coords.length;
  const dx = coords.at(-1)[0] - coords[0][0],
    dz = coords.at(-1)[2] - coords[0][2];
  if (Math.hypot(cx, cz) < 0.18 && Math.hypot(dx, dz) < 0.35) return 0.24;
  let yaw = Math.hypot(dx, dz) > 0.35 ? Math.atan2(-dz, dx) : Math.atan2(cx, cz);
  if (cz * Math.cos(yaw) + cx * Math.sin(yaw) < 0) yaw += Math.PI;
  return yaw;
}
