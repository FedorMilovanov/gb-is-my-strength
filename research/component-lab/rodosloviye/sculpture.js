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
function groveCached(id, chapter, layer) {
  const key = (id || '') + '|' + chapter + '|' + (layer || '');
  let entry = modelCache.get(key);
  if (entry) return entry;
  const model = grove(id, chapter, layer);
  entry = { model, meshFull: null, meshBare: null };
  if (modelCache.size > 16) modelCache.delete(modelCache.keys().next().value);
  modelCache.set(key, entry);
  return entry;
}
function computeTinyStretch(tiny, h, id, chapter) {
  if (!tiny) return 1;
  return Math.min(
    2.42,
    Math.max(1, ((chapter ? h - 86 : h) / Math.max(320, 390)) * (id ? 1.24 : chapter ? 0.89 : 1.31)),
  );
}
function grove(id, chapter, layer) {
  let seed = 7621;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const points = [],
    limbs = [],
    leaves = [],
    blossoms = [],
    rings = [],
    mounds = [],
    pi = Math.PI;

  function run(a, b, c, d, n = 36) {
    return Array.from({ length: n + 1 }, (_, i) => {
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
  }
  function beads(ids, path, mat = 0, skip = 2, rank = 0) {
    ids.forEach((v, i) => {
      if ((i === 0 && skip > 0) || (i === ids.length - 1 && skip > 1)) return;
      bud(v, path[Math.round(((path.length - 1) * i) / (ids.length - 1))], mat, 0.055, rank);
    });
  }
  function foliage(pos, mat, volume = 0.66, number = 8) {
    for (let k = 0; k < number; k++) {
      let angle = pi * 2 * (k / number + rand() * 0.1),
        len = volume * (0.48 + 0.65 * rand());
      const dx = Math.cos(angle) * len,
        dz = Math.sin(angle) * len,
        dy = (0.34 + rand() * 0.74) * volume;
      const tip = [pos[0] + dx, pos[1] + dy, pos[2] + dz];
      const twig = run(
        pos,
        [pos[0] + dx * 0.12, pos[1] + dy * 0.73, pos[2] + dz * 0.13],
        [pos[0] + dx * 0.82, pos[1] + dy * 0.6, pos[2] + dz * 0.88],
        tip,
        8,
      );
      branch(twig, 0.015, 0.0025, 0, 5);
      for (let j = 1; j <= 9; j++) {
        const idx = Math.min(8, j);
        const a = angle + (j % 2 ? 1 : -1) * (0.3 + rand() * 0.94);
        const l = volume * (0.27 + rand() * 0.29);
        const pAt = j === 9 ? tip : twig[idx];
        leaves.push({
          p: pAt,
          delta: [Math.cos(a) * l, l * (0.12 + rand() * 0.96), Math.sin(a) * l],
          a,
          mat: rand() < 0.22 ? 1 : mat,
          scale: l,
        });
        if (j >= 6 && rand() < 0.16) {
          blossoms.push({
            p: [pAt[0] + Math.cos(a) * l * 0.45, pAt[1] + l * 0.3, pAt[2] + Math.sin(a) * l * 0.45],
            a,
            scale: Math.max(0.034, l * 0.3),
            mat: rand() < 0.28 ? 6 : 8,
          });
        }
      }
    }
  }
  function trunk(path, taper, n = 11) {
    branch(path, taper * 1.24, taper * 0.48, 0, 16);
    for (let j = 0; j < n; j++) {
      const silk = path.map(([x, y, z], i) => {
        const t = i / (path.length - 1),
          a = (2 * pi * j) / n + t * 5.6;
        const flare = t < 0.24 ? 1 + Math.pow(1 - t / 0.24, 2) * 0.48 : 1;
        const r = (0.98 + 0.28 * Math.cos(10 * t + j)) * (1 - 0.5 * t) * taper * flare;
        return [x + Math.cos(a) * r, y, z + Math.sin(a) * r];
      });
      branch(silk, taper * 0.27, taper * 0.11, j % 4 === 0 ? 1 : 0, 6);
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
    );
    if (fol) foliage(to, mat === 0 ? 2 : mat, fol);
    return path;
  }
  function rootSystem(pos) {
    const b = pos[1] - 0.52;
    for (let j = 0; j < 28; j++) {
      const a = (j * pi) / 14 + (rand() - 0.5) * 0.08,
        r = 1.02 + rand() * 1.25,
        x = r * Math.cos(a),
        z = r * Math.sin(a);
      const rootPath = run(pos, [x * 0.13, b - 0.15, z * 0.11], [x * 0.66, b + 0.19, z * 0.7], [x, b, z], 24);
      branch(rootPath, 0.108 + rand() * 0.098, 0.009, j % 4 === 0 ? 1 : 0, 8);
      // Fine secondary rootlet branching outward near soil ring
      const mid = rootPath[12];
      const a2 = a + (j % 2 ? 0.34 : -0.34);
      const r2 = r + 0.24 + rand() * 0.26;
      branch(
        run(
          mid,
          [mid[0] * 1.08, b + 0.09, mid[2] * 1.08],
          [r2 * 0.88 * Math.cos(a2), b - 0.01, r2 * 0.88 * Math.sin(a2)],
          [r2 * Math.cos(a2), b - 0.03, r2 * Math.sin(a2)],
          10,
        ),
        0.032,
        0.0045,
        0,
        5,
      );
    }
    rings.push([pos[1] - 0.55, 2.02], [pos[1] - 0.55, 2.13], [pos[1] - 0.55, 2.24], [pos[1] - 0.55, 2.33]);
    mounds.push([pos[0], pos[1] - 0.52, pos[2]]);
  }
  function gospels(start, finish, solo) {
    const joint = [finish[0] - 0.05, finish[1] - 0.47, finish[2] - 0.16];
    sequences.forEach((l, i) => {
      const ids = sequenceIds(l);
      if (i) ids.reverse();
      const list = ids.slice(ids.indexOf('david'));
      const dir = i ? 1 : -1,
        mat = i ? 3 : 4;
      const path = branch(
        Array.from({ length: 181 }, (_, j) => {
          const t = j / 180;
          const a = solo ? t * 5.45 - 0.67 : t * 2.85 - 1.42;
          const r = (solo ? 2.45 : 2.04) * Math.pow(Math.sin(pi * t), 0.56) * dir;
          return [
            r * Math.cos(a) + joint[0] * t,
            start[1] + (joint[1] - start[1]) * t,
            r * Math.sin(a) + joint[2] * t,
          ];
        }),
        solo ? 0.064 : 0.052,
        0.025,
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
        if (solo ? k % 2 === 1 : k % 3 === 1) {
          let len = solo ? 0.48 : 0.3;
          let to = [at[0] * (solo ? 1.18 : 1.34) + dir * len, at[1] + 0.15, at[2] + Math.cos(k) * 0.36];
          arch(at, to, mat, solo ? 0.031 : 0.027, solo ? 0.48 : 0.45, 0.18);
        }
      }
    });
    branch(run(joint, [0, joint[1] + 0.19, 0.07], [0.04, finish[1] - 0.2, 0.04], finish), 0.056, 0.042, 1);
    bud('joseph_nt', joint, 1, 0.098, solo ? 7 : 0, 'Законный отец · Мф 1');
    bud('jesus', finish, 1, 0.172, 16);
  }
  if (!id && chapter === 1) {
    const foot = [0, -2.66, 0];
    const david = [0, -2.06, 0.02];
    rootSystem(foot);
    trunk(run(foot, [-0.14, -2.44, 0.06], [0.12, -2.22, -0.04], david, 24), 0.195, 9);
    bud('david', david, 1, 0.195, 13);
    gospels(david, [0, 3.24, 0], true);
  } else if (!id) {
    const A = [0, -2.77, 0],
      N = [-0.19, -1.47, 0],
      B = [0.16, -0.55, 0.13],
      J = [-0.06, 0.24, 0.1],
      D = [0, 1.36, -0.12],
      H = [0, 3.45, 0];
    const stem = [A, N, B, J, D];
    rootSystem(A);
    const fork = {};
    stem.forEach((p, i) => {
      bud(anchors[i], p, 1, i === 0 ? 0.18 : 0.157, 15 - i);
      if (i === 4) return;
      const q = stem[i + 1],
        dx = i % 2 ? 0.28 : -0.24;
      let path = run(p, [p[0] - dx, p[1] + 0.36, p[2] + 0.08], [q[0] + dx, q[1] - 0.32, q[2] - 0.15], q, 32);
      if (i === 1) {
        const shem = [-0.74, -1.05, 0.33];
        path = [
          ...run(N, [-0.29, -1.32, 0.1], [-0.65, -1.27, 0.28], shem, 8).slice(0, -1),
          ...run(shem, [-0.64, -0.75, 0.48], [0.05, -0.97, 0.2], B, 24),
        ];
      }
      trunk(path, 0.235 - i * 0.032);
      if (i < 3) {
        const sIdx = i === 0 ? 17 : 18;
        const sp = path[sIdx];
        const side = i % 2 ? -1 : 1;
        arch(
          sp,
          [sp[0] + side * (1.28 - i * 0.14), sp[1] + 0.36, sp[2] + (i === 1 ? -0.92 : 0.86)],
          i === 1 ? 2 : 0,
          0.048,
          0.54,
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
    function spray(key, start, tip, mat, width, span, children, rank) {
      const path = arch(start, tip, mat, width * 1.12, 0.76);
      foliage(path[9], mat, 0.54, 5);
      foliage(path[17], mat, 0.72, 6);
      bud(key, key === 'shem' ? start : path[23], mat, 0.102, rank);
      children.forEach((v, j) => {
        let a = (j / Math.max(1, children.length - 1) - 0.5) * span + Math.sign(tip[0]) * 0.63;
        let dist = 0.82 + 0.48 * rand();
        let end = [
          tip[0] + Math.sin(a) * dist,
          tip[1] + 0.39 + (0.48 + rand() * 0.63) * Math.cos(a * 0.83),
          tip[2] + Math.cos(a) * dist,
        ];
        arch(path[23], end, mat, 0.048, 0.68);
        bud(v, end, mat, 0.068, ['cush', 'gomer', 'aram'].includes(v) ? 3 : 0.5);
      });
    }
    for (const [v, x, z] of [
      ['cain', -2.24, 1.2],
      ['abel', 1.8, 1.63],
    ]) {
      const end = [x, -1.52, z];
      arch(A, end, 5, 0.069, 0.72);
      bud(v, end, 5, 0.078, 5);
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
      arch(origin, end, mat, 0.068, 0.64);
      bud(v, end, mat, 0.078, 3.5);
    }
    const lines = sons.filter((s) => s !== 'judah');
    lines.forEach((v, k) => {
      const a = (k / lines.length) * 2 * pi - 0.38;
      const to = [Math.cos(a) * 3.42, 0.84 + Math.cos(a * 2) * 0.38 + rand() * 0.42, Math.sin(a) * 3.23];
      const partner = book[v].mother;
      const mat = partner === 'leah' ? 3 : partner === 'rachel' ? 2 : 5;
      const branchPath = arch(J, to, mat, 0.058, Math.abs(to[0]) < 1.6 ? 0.52 : 0.78);
      for (let j = 0; j < 2; j++) {
        const alt = branchPath[14 + 4 * j],
          r = 3.12 + rand() * 0.95,
          b = a + (j - 0.5) * 0.5;
        const tip = [r * Math.cos(b), to[1] + 0.03 + rand() * 0.68, r * Math.sin(b)];
        if (Math.abs(tip[0]) > 1.45) arch(alt, tip, mat, 0.025, 0.68, 0.27);
      }
      bud(
        v,
        to,
        mat,
        0.09,
        v === 'levi' || v === 'joseph' ? 7 : v === 'reuben' || v === 'benjamin' ? 4 : 2.5,
      );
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
      if (Math.abs(to[0]) > 1.4) foliage(branchPath[15], mat, 0.42, 5);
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
      if (book[person].gender === 'f') {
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
    twig('rachel', 'laban', [-0.67, 0.51, -1.95], 2);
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
    twig('mary', 'jesus', [0.74, 2.99, 0.39], 3, 5);
    if (positions.size !== people.length || points.length !== positions.size)
      throw Error('Incomplete 3D index');
  } else {
    const P = [0, -0.52, 0];
    const rel = index.get(id).filter((t) => !conflict(t.e));
    const lower = rel.filter((t) => t.e.to === id && t.e.kind !== 'spouse');
    const upper = rel.filter((t) => t.e.from === id && t.e.kind !== 'spouse');
    const wives = rel.filter((t) => t.e.kind === 'spouse');
    rootSystem([0, -2.69, 0]);
    trunk(run([0, -2.74, 0], [0.67, -2.34, -0.7], [-0.65, -1.37, 0.68], P), 0.15);
    bud(id, P, 1, 0.209, 20, '');
    lower.forEach(({ id: v, e }, i) => {
      const q = [(i ? 1 : -1) * (lower.length === 1 ? 1.98 : 2.66), -2.18, (i ? -1 : 1) * 1.25];
      arch(P, q, e.kind === 'legal-parent' ? 4 : 3, 0.094, 0.61, -0.94);
      bud(v, q, e.kind === 'legal-parent' ? 4 : 3, 0.112, 10, interpretation(e) ? 'Толкование' : label(e, v));
    });
    wives.forEach(({ id: v, e }, i) => {
      const q = [(i ? 1 : -1) * 3.25, 0.04, 1.8];
      const tint = v === 'leah' ? 3 : v === 'rachel' ? 2 : 4;
      arch(P, q, tint, 0.063, 0.52);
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
      arch(P, base, mat, 0.114, 0);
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
        const path = arch(base, q, mat, 0.065, children.length < 5 ? 0.56 : 0.39);
        if (clusters.length < 3 || j % 3 === 1) foliage(path[13], mat, 0.31, 4);
        bud(
          v,
          q,
          mat,
          0.107,
          v === 'joseph' || v === 'judah' || v === 'levi' || v === 'dan' ? 9.5 : 9,
          upper.length > 5 ? '' : interpretation(e) ? 'Толкование' : label(e, v),
        );
      });
    });
    if (!upper.length) {
      for (let k = -3; k <= 3; k++) {
        const q = [k * 0.74, 1.1 + Math.cos(k * 0.47), Math.sin(k * 2) * 1.4];
        arch(P, q, 1, 0.057, 0.69);
      }
    }
  }
  return { points, limbs, leaves, blossoms, rings, mounds };
}

// Build static tube geometry + instanced descriptor buffers for leaves, blossoms, spheres, crowns & motes.
function tessellate(model, bare = false) {
  const tau = Math.PI * 2;
  const limbs = bare ? model.limbs.filter((l) => l.width > 0.026 || l.detail === 6) : model.limbs;
  const rings = model.rings;
  const mounds = model.mounds || [];
  const leaves = bare ? [] : model.leaves;
  const blossoms = bare ? [] : model.blossoms || [];
  const points = model.points;

  // Profile of the turned plinth: radius, height relative to the roots, outward normal.
  const profile = [
    [0.85, -0.055, 0],
    [1.87, -0.065, 0.03],
    [2.25, -0.078, 0.06],
    [2.33, -0.085, 0.14],
    [2.38, -0.115, 0.76],
    [2.38, -0.14, 0.99],
    [2.34, -0.16, 0.52],
    [2.34, -0.239, 0.998],
    [2.39, -0.25, 0.36],
    [2.41, -0.27, 0.85],
    [2.41, -0.295, 0.99],
    [2.35, -0.32, 0.56],
  ];
  const M_SEGS = 192;
  const M_RINGS = profile.length;
  let totalVerts = 0,
    totalTris = 0;
  for (let li = 0; li < limbs.length; li++) {
    const l = limbs[li],
      len = l.arr.length,
      k = l.detail || 8;
    totalVerts += len * k;
    if (len > 1) totalTris += (len - 1) * k * 2;
  }
  totalVerts += rings.length * 145 * 4;
  totalTris += rings.length * 144 * 4 * 2;
  totalVerts += mounds.length * (M_RINGS * M_SEGS + 1);
  totalTris += mounds.length * ((M_RINGS - 1) * M_SEGS * 2 + M_SEGS);

  const pos = new Float32Array(totalVerts * 7);
  const tri = new Uint32Array(totalTris * 3);
  let vp = 0,
    tp = 0,
    vCount = 0;

  function pushVert(px, py, pz, nx, ny, nz, mat) {
    const o = vp;
    pos[o] = px;
    pos[o + 1] = py;
    pos[o + 2] = pz;
    pos[o + 3] = nx;
    pos[o + 4] = ny;
    pos[o + 5] = nz;
    pos[o + 6] = mat;
    vp = o + 7;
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

      const r =
        (end + (width - end) * Math.pow(1 - i / last, 0.85)) *
        (k === 16 && i < 6 ? 1 + Math.pow(1 - i / 5, 2) * 0.24 : 1);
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
        const at = pushVert(cx + nx * r, cy + ny * r, cz + nz * r, nx, ny, nz, mat);
        if (i) {
          const next = base + i * k + ((j + 1) % k);
          pushQuad(at - k, next - k, next, at);
        }
      }
    }
  }
  for (let li = 0; li < limbs.length; li++) {
    const l = limbs[li];
    tube(l.arr, l.width, l.end, l.mat, l.detail || 8);
  }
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

  // Sculpted Jerusalem-limestone terrace mound under roots ("Root of Jesse")
  for (let mi = 0; mi < mounds.length; mi++) {
    const [mx, my, mz] = mounds[mi];
    const centerIdx = pushVert(mx, my - 0.05, mz, 0, 1, 0, 7);
    const ringBase = [];
    for (const [radius, level, nr] of profile) {
      ringBase.push(vCount);
      for (let si = 0; si < M_SEGS; si++) {
        const a = (tau * si) / M_SEGS,
          c = Math.cos(a),
          q = Math.sin(a);
        pushVert(mx + radius * c, my + level, mz + radius * q, nr * c, Math.sqrt(1 - nr * nr), nr * q, 7);
      }
    }
    for (let si = 0; si < M_SEGS; si++) {
      const next = (si + 1) % M_SEGS;
      tri[tp++] = centerIdx;
      tri[tp++] = ringBase[0] + next;
      tri[tp++] = ringBase[0] + si;
    }
    for (let ri = 1; ri < M_RINGS; ri++) {
      const prevR = ringBase[ri - 1];
      const curR = ringBase[ri];
      for (let si = 0; si < M_SEGS; si++) {
        const next = (si + 1) % M_SEGS;
        pushQuad(prevR + si, prevR + next, curR + next, curR + si);
      }
    }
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
  const moteCount = bare ? 48 : 190;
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
  const sphereInst = new Float32Array(points.length * 5);
  const crownNodes = [];
  const crownedSet = new Set([
    'adam',
    'noah',
    'abram',
    'isaac',
    'jacob',
    'judah',
    'david',
    'solomon',
    'hezekiah',
    'josiah',
    'mary',
    'joseph_nt',
    'jesus',
    'moses',
    'ruth',
  ]);
  for (let i = 0; i < points.length; i++) {
    const pt = points[i],
      o = i * 5;
    sphereInst[o] = pt.p[0];
    sphereInst[o + 1] = pt.p[1];
    sphereInst[o + 2] = pt.p[2];
    sphereInst[o + 3] = pt.size;
    sphereInst[o + 4] = pt.rank ? 6 : 1;
    if (!bare && (pt.rank >= 4.5 || crownedSet.has(pt.name))) {
      crownNodes.push({
        p: pt.p,
        size: pt.size * (pt.name === 'jesus' ? 2.35 : pt.rank >= 10 ? 1.95 : 1.7),
        mat: 6,
      });
      if (pt.name === 'jesus') {
        crownNodes.push({
          p: [pt.p[0], pt.p[1] + pt.size * 0.35, pt.p[2]],
          size: pt.size * 3.15,
          mat: 6,
        });
      }
    }
  }
  const crownInst = new Float32Array(crownNodes.length * 5);
  for (let i = 0; i < crownNodes.length; i++) {
    const cn = crownNodes[i],
      o = i * 5;
    crownInst[o] = cn.p[0];
    crownInst[o + 1] = cn.p[1];
    crownInst[o + 2] = cn.p[2];
    crownInst[o + 3] = cn.size;
    crownInst[o + 4] = cn.mat;
  }

  return [
    pos,
    tri,
    leafInst,
    sphereInst,
    leaves.length,
    points.length,
    crownInst,
    crownNodes.length,
    blossomInst,
    blossoms.length,
    moteInst,
    moteCount,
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
  // Curved botanical olive/laurel leaf with 5 lengthwise stations, central midrib ridge, and tapered tip.
  // Encoded as (tAlong, wingAmp, normalLift, sideSign)
  const verts = new Float32Array([
    // Left half (-1): base + 3 stations (wing, ridge) + tip = 8 verts
    0.0,
    0.0,
    0.0,
    -1, // 0 base
    0.24,
    0.145,
    -0.036,
    -1, // 1 wing1
    0.24,
    0.0,
    0.032,
    -1, // 2 ridge1
    0.52,
    0.195,
    -0.072,
    -1, // 3 wing2
    0.52,
    0.0,
    0.044,
    -1, // 4 ridge2
    0.8,
    0.105,
    -0.052,
    -1, // 5 wing3
    0.8,
    0.0,
    0.022,
    -1, // 6 ridge3
    1.0,
    0.0,
    -0.038,
    -1, // 7 tapered drooping tip
    // Right half (+1): mirror
    0.0,
    0.0,
    0.0,
    1, // 8 base
    0.24,
    0.145,
    -0.036,
    1, // 9 wing1
    0.24,
    0.0,
    0.032,
    1, // 10 ridge1
    0.52,
    0.195,
    -0.072,
    1, // 11 wing2
    0.52,
    0.0,
    0.044,
    1, // 12 ridge2
    0.8,
    0.105,
    -0.052,
    1, // 13 wing3
    0.8,
    0.0,
    0.022,
    1, // 14 ridge3
    1.0,
    0.0,
    -0.038,
    1, // 15 tip
  ]);
  const tris = new Uint16Array([
    0, 1, 2, 1, 3, 2, 3, 4, 2, 3, 5, 4, 5, 6, 4, 5, 7, 6, 8, 10, 9, 9, 10, 11, 11, 10, 12, 11, 12, 13, 13, 12,
    14, 13, 14, 15,
  ]);
  _unitLeaf = { verts, tris };
  return _unitLeaf;
}
function getUnitCrown() {
  if (_unitCrown) return _unitCrown;
  // Two offset whorls. Curled petals catch light on the rim and shade the central bead.
  const verts = [],
    tris = [];
  for (let layer = 0; layer < 2; layer++) {
    const count = layer ? 6 : 9;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * (i + 0.33 * layer)) / count;
      const base = verts.length / 6;
      for (let step = 0; step <= 5; step++) {
        const t = step / 5;
        for (let l = -1; l <= 1; l++) {
          const a = angle + (l * (0.05 + 0.95 * Math.pow(Math.sin(Math.PI * t), 0.69)) * Math.PI) / count;
          const radius = 0.27 + t * (layer ? 0.55 : 0.82),
            height = -0.13 + (layer ? 0.75 : 0.38) * t * t + 0.14 * Math.sin(Math.PI * t) + 0.06 * l * l;
          const u = Math.cos(a),
            v = Math.sin(a),
            slope = 0.26 + t * (layer ? 1 : 0.5);
          const x = -u * slope + l * v * 0.36,
            z = -v * slope - l * u * 0.36;
          const n = Math.hypot(x, 1, z);
          verts.push(radius * u, height, radius * v, x / n, 1 / n, z / n);
          if (step && l > -1) {
            const q = base + step * 3 + l + 1;
            tris.push(q - 4, q - 3, q, q - 4, q, q - 1);
          }
        }
      }
    }
  }
  _unitCrown = { verts: new Float32Array(verts), tris: new Uint16Array(tris) };
  return _unitCrown;
}

const forestVert = `#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in float kind;
uniform vec4 orbit;
uniform vec4 frame;
uniform float yScale;
out vec3 N;
out vec3 worldPos;
out float metal;
out float depth;
out vec2 leafCoord;
vec3 camera(vec3 p){
 float x=p.x*orbit.x-p.z*orbit.y;
 float z=p.z*orbit.x+p.x*orbit.y;
 return vec3(x,p.y*orbit.z-z*orbit.w,z*orbit.z+p.y*orbit.w);
}
void main(){
 vec3 sp=vec3(position.x, position.y*yScale, position.z);
 vec3 q=camera(sp);
 depth=q.z;
 float d=1.-q.z/23.;
 gl_Position=vec4(q.xy*frame.xy+frame.zw*d,-q.z*.088,d);
 N=camera(normal); worldPos=sp; metal=kind; leafCoord=vec2(-1.,0.);
}`;

const leafInstVert = `#version 300 es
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
 vec3 wp=p0 + d*localSpec.x + ax*(localSpec.w*sc*localSpec.y) + n0*(sc*localSpec.z);
 float flutter=.20*sin(a*7.+localSpec.x*2.7);
 vec3 wn=normalize(n0+ax*(localSpec.w*(.14+localSpec.y*2.1)+flutter)+normalize(d)*(localSpec.x-.36)*.76);
 vec3 q=camera(wp);
 depth=q.z;
 float persp=1.-q.z/23.;
 gl_Position=vec4(q.xy*frame.xy+frame.zw*persp,-q.z*.088,persp);
 N=camera(wn); worldPos=wp; metal=instMeta.y; leafCoord=vec2(localSpec.x, abs(localSpec.y)*4.8);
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
vec3 camera(vec3 p){
 float x=p.x*orbit.x-p.z*orbit.y;
 float z=p.z*orbit.x+p.x*orbit.y;
 return vec3(x,p.y*orbit.z-z*orbit.w,z*orbit.z+p.y*orbit.w);
}
void main(){
 vec3 wp=vec3(instPos.x, instPos.y*yScale, instPos.z) + unitPos*instMeta.x;
 vec3 q=camera(wp);
 depth=q.z;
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
 depth=q.z;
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

const forestFrag = `#version 300 es
precision highp float;
in vec3 N;
in float metal;
in vec3 worldPos;
in float depth;
in vec2 leafCoord;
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
uniform vec4 orbit;
// Shading normals, the leaf envelope and the key light share camera coordinates.
vec3 viewDir(vec3 v){
 float z=dot(v.xz,orbit.yx);
 return vec3(v.x*orbit.x-v.z*orbit.y,v.y*orbit.z-z*orbit.w,z*orbit.z+v.y*orbit.w);
}
out vec4 outColor;
void main(){
 vec3 n=normalize(N);
 vec3 local=vec3(worldPos.x,worldPos.y/yScale,worldPos.z);
 vec3 uvw=.5+local/12.;
 float shade=texture(canopy,uvw+vec3(-.004,.012,0.)).r;
 if((leafCoord.x>=0. || (metal>7.5 && metal<8.5)) && n.z<0.)n=-n;
 vec3 L=normalize(vec3(-.62,.76,.53));
 vec3 Q=normalize(vec3(.84,.26,-.36));
 vec3 bronze=vec3(.56,.36,.16);
 vec3 paint=bronze;
 if(metal>.5)paint=vec3(.97,.76,.29); // Antique gold
 if(metal>1.5)paint=vec3(.16,.46,.33); // Olive-emerald (Shem / Rachel)
 if(metal>2.5)paint=vec3(.14,.46,.57); // Mediterranean lapis-teal (Japheth / Leah / Luke)
 if(metal>3.5)paint=vec3(.75,.34,.28); // Royal pomegranate terracotta (Matthew / Levi)
 if(metal>4.5)paint=vec3(.66,.43,.18); // Cedar amber ochre (Ham / Esau)
 if(metal>5.5)paint=vec3(1.,.83,.34); // Sovereign crown leaf gold
 if(metal>6.5)paint=vec3(.76,.70,.57); // Jerusalem limestone pedestal
 if(metal>7.5)paint=vec3(1.,.94,.87); // Almond blossom ("Aaron's rod")
 if(metal>8.5)paint=vec3(.92,.28,.24); // Luminous 3D kinship path cord

 // Procedural anisotropic bark furrows on wood/bronze limbs vs botanical midrib venation on leaves vs stone
 float surf=1.0;
 float specPower=28.;
 float specGain=.48;
 float fresnelTint=.25;
 if(metal>6.5 && metal<7.5){
  float angle=atan(local.z,local.x);
  float flute=pow(.5+.5*cos(angle*96.),3.);
  float grain=sin(dot(local,vec3(44.,37.,-31.))+.4*sin(23.*local.z));
  float r=length(local.xz);
  float rimBand=smoothstep(2.355,2.39,r);
  float inset=1.-smoothstep(.006,.017,abs(r-2.24));
  float innerRing=1.-smoothstep(.005,.014,abs(r-2.02));
  paint=mix(vec3(.28,.19,.105),vec3(.06,.14,.16),night);
  paint=mix(paint,vec3(.94,.71,.33),max(max(inset,innerRing*.85),rimBand*.94));
  surf=.82+.07*grain+.54*flute*(1.-n.y*n.y);
  specPower=18.;
  specGain=mix(.16,.64,max(inset,rimBand));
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
  // Botanical olive/laurel leaf: warm central vein + lateral veins + silver-sage sheen & sunlit tip
  float midrib=1.-smoothstep(.02,.15,leafCoord.y);
  float latVein=sin((leafCoord.x*18.-leafCoord.y*7.)*3.14159)*.5+.5;
  float patina=sin(8.*local.x+local.z*5.+sin(local.y*11.))*.5+.5;
  surf=.82 + .18*midrib + .08*latVein + .12*patina;
  vec3 leafTip=metal>2.5 && metal<3.5 ? vec3(.48,.80,.78) : metal>4.5 ? vec3(.94,.74,.36) : vec3(.62,.78,.45);
  paint=mix(paint, leafTip, .16*patina + leafCoord.x*.22);
  paint=mix(paint, vec3(1.,.90,.55), midrib*.28);
  specPower=28.;
  specGain=.24;
  fresnelTint=.34;
 } else if(metal<.5 || (metal>3.5 && metal<5.5)){
  // Aged olive/cedar bark: deep dark fissures + warm amber-bronze ridges + height-warmed crown transition
  float ang=atan(worldPos.z, worldPos.x)*5.0;
  float warp=sin(worldPos.y*6.5 + ang*1.4)*.58 + cos(worldPos.y*13.0 - ang*2.1)*.26;
  float phase=ang*3.4 + warp*2.7 + worldPos.x*11.0 + worldPos.z*11.0;
  float furrow=sin(phase);
  float ridge=smoothstep(-.40,.72,furrow);
  float micro=.94+.06*sin(dot(worldPos,vec3(54.,19.,-41.)));
  vec3 tang=normalize(vec3(-worldPos.z,.18,worldPos.x)+vec3(1e-4));
  n=normalize(n + viewDir(tang)*(cos(phase)*.16));
  surf=(.68 + .42*ridge)*micro;
  paint=mix(paint*.62, paint*1.18, ridge);
  specPower=20.;
  specGain=.32;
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
 if(metal>6.5 && metal<7.5)fresnelCol*=.32;
 vec3 color=paint*surf*(.26+.80*d+.24*max(0.,dot(n,Q))+sss)+sssTint+vec3(1.,.91,.7)*(spec*specGain+bounce*.30)+rim*fresnelCol*(metal>5.5&&metal<6.5?.72:mix(.44,.58,night));
 if(metal>5.5 && metal<6.5)color+=vec3(.30,.20,.06)*mix(.38,.92,night);
 // Grazing light through foliage. Tarnished metal has a cooler low reflection
 // and a narrow warm edge. Keep these separate from the lights of named people.
 bool leaf=leafCoord.x>=0.;
 float west=max(0.,dot(n,normalize(vec3(-.8,.4,-.4))));
 float east=pow(max(0.,dot(n,normalize(vec3(.74,.52,-.36)))),2.);
 vec3 sky=mix(vec3(.77,.85,.85),vec3(.32,.68,.94),night);
 float open=1.-shade*.72;
 if(leaf){
   color*=vec3(.90,.94,.92)*(.84+.19*d);
   color+=open*(vec3(.99,.74,.28)*west*west*.38+sky*east*.36);
 } else if(metal<7.5) {
   vec3 refl=reflect(vec3(0.,0.,-1.),n);
   float shine=smoothstep(.72,.99,dot(refl,normalize(vec3(-.44,.47,.77))));
   float polished=metal<.5?.24:metal>6.5?.39:.89;
   color=color*(.85+.08*d)+open*(sky*(.18*east+.16*rim)+
     polished*vec3(1.,.79,.45)*(shine*.47+west*rim*.53));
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
   color=mix(color*.62,color,onPath);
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
 float cavity=shade*(metal>8.5?.14:(metal>5.5 && metal<6.5?.22:.60));
 vec3 boleTint=(metal>.5 && metal<1.5) || (metal>5.5 && metal<6.5) ? vec3(.34,.11,.05) : vec3(.14,.09,.055);
 color=color*(1.-cavity)+paint*boleTint*cavity;
 color*=mix(.98,1.10,night);
 vec3 excess=max(color-.76,vec3(0.));
 color=min(color,vec3(.76))+.24*(1.-exp(-4.15*excess));
 float fog=smoothstep(.15,4.6,-depth);
 vec3 fogTone=mix(vec3(.96,.92,.82),vec3(.07,.19,.25),night);
 color=mix(color,fogTone,fog*.55);
 float alpha=1.-fog*.20;
 outColor=vec4(color*alpha,alpha);
}`;

function getTessellatedCached(id, c) {
  const entry = groveCached(id, c.chapter, c.layer);
  const slot = c.bare ? 'meshBare' : 'meshFull';
  if (!entry[slot]) {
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
    ] = tessellate(entry.model, !!c.bare);
    entry[slot] = {
      model: entry.model,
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
    };
  }
  return entry[slot];
}

// Object-space light occlusion. Rasterise nearby twigs and foliage once per mesh.
// One 48³ single-channel texture, reused on orbit and reconstructed on context restore.
function canopyDensity(mesh) {
  if (mesh.density) return mesh.density;
  const size = 48,
    data = new Uint8Array(size ** 3);
  function put([x, y, z], amount) {
    x = Math.floor(x * 4 + 24);
    y = Math.floor(y * 4 + 24);
    z = Math.floor(z * 4 + 24);
    if (Math.min(x, y, z) < 1 || Math.max(x, y, z) > 46) return;
    const k = x + size * (y + size * z);
    data[k] = Math.min(255, data[k] + amount);
    for (const step of [1, -1, 48, -48, 2304, -2304]) {
      data[k + step] = Math.min(255, data[k + step] + amount * 0.25);
    }
  }
  for (const branch of mesh.model.limbs) {
    for (let j = 0; j < branch.arr.length; j += 2) put(branch.arr[j], Math.min(55, 6 + branch.width * 270));
  }
  if (mesh.leafCount) for (const leaf of mesh.model.leaves) put(leaf.p, 24);
  const density = new Uint8Array(data.length);
  for (let i = 0; i < data.length; i++) {
    density[i] = Math.round(data[i] * 0.42 + (data[i + 48] || 0) * 0.36 + (data[i + 95] || 0) * 0.22);
  }
  mesh.density = density;
  return density;
}

function renderer(el, mesh, w, h, dark, yScale) {
  const {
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
  } = mesh;
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  el.prepend(canvas);
  const ratio = Math.min(2, Math.max(1.45, devicePixelRatio));
  canvas.width = Math.round(w * ratio);
  canvas.height = Math.round(h * ratio);

  function fallback2D() {
    const ctx = canvas.getContext('2d');
    if (!ctx) return { draw() {}, destroy() {} };
    ctx.scale(ratio, ratio);
    const palette = ['#8f5c29', '#eab949', '#2b7554', '#247591', '#bf5747', '#a86e2e'];
    return {
      draw({ project, scale }) {
        ctx.clearRect(0, 0, w, h);
        const sorted = model.limbs
          .map((l) => ({ ...l, pts: l.arr.map(([x, y, z]) => project([x, y * yScale, z])) }))
          .sort((a, b) => a.pts[0].z - b.pts[0].z);
        for (const l of sorted) {
          ctx.strokeStyle = palette[l.mat];
          ctx.beginPath();
          for (const v of l.pts) ctx.lineTo(v.x, v.y);
          ctx.lineWidth = Math.max(0.6, l.width * scale);
          ctx.stroke();
        }
        for (const { p, delta, mat } of model.leaves) {
          const sp = [p[0], p[1] * yScale, p[2]];
          const a = project(sp),
            b = project([sp[0] + delta[0], sp[1] + delta[1] * yScale, sp[2] + delta[2]]);
          ctx.fillStyle = palette[mat];
          ctx.beginPath();
          ctx.ellipse(
            a.x,
            a.y,
            Math.abs(b.x - a.x) * 0.54,
            scale * 0.025,
            Math.atan2(b.y - a.y, b.x - a.x),
            0,
            Math.PI * 2,
          );
          ctx.fill();
        }
        for (const { p, size } of model.points) {
          const a = project([p[0], p[1] * yScale, p[2]]);
          ctx.fillStyle = palette[1];
          ctx.beginPath();
          ctx.arc(a.x, a.y, size * scale, 0, Math.PI * 2);
          ctx.fill();
        }
      },
      isFallback: true,
      destroy() {},
    };
  }

  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, preserveDrawingBuffer: false });
  if (!gl) return fallback2D();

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
    const tubeProg = buildProgram(forestVert, forestFrag);
    const tubeVao = gl.createVertexArray();
    gl.bindVertexArray(tubeVao);
    const tubeVBO = makeBuf(gl.ARRAY_BUFFER, verts);
    const tubeEBO = makeBuf(gl.ELEMENT_ARRAY_BUFFER, indices);
    [3, 3, 1].forEach((sz, i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, sz, gl.FLOAT, false, 28, i * 12);
    });

    // 2. Instanced Leaves VAO
    const leafProg = buildProgram(leafInstVert, forestFrag);
    const leafVao = gl.createVertexArray();
    gl.bindVertexArray(leafVao);
    const uLeaf = getUnitLeaf();
    const leafGeoVBO = makeBuf(gl.ARRAY_BUFFER, uLeaf.verts);
    const leafGeoEBO = makeBuf(gl.ELEMENT_ARRAY_BUFFER, uLeaf.tris);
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
      uFocusPos: gl.getUniformLocation(p, 'uFocusPos'),
      uFocusOn: gl.getUniformLocation(p, 'uFocusOn'),
      uAmCount: gl.getUniformLocation(p, 'uAmCount'),
      uAmLight: gl.getUniformLocation(p, 'uAmLight[0]'),
      uPathCount: gl.getUniformLocation(p, 'uPathCount'),
      uPathPts: gl.getUniformLocation(p, 'uPathPts[0]') || gl.getUniformLocation(p, 'uPathPts'),
      canopy: gl.getUniformLocation(p, 'canopy'),
    });

    gpu = {
      shadeVolume,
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
      const lift = dist > 0.65 ? Math.min(0.28, dist * 0.065) : 0;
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

    const k = 6,
      r = 0.045,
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
    gl.bindBuffer(gl.ARRAY_BUFFER, gpu.pathVBO);
    gl.bufferData(gl.ARRAY_BUFFER, pv, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gpu.pathEBO);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, pi, gl.DYNAMIC_DRAW);
    gpu.pathTriCount = pi.length;
  }

  function releaseGPU() {
    if (!gpu) return;
    gl.deleteTexture(gpu.shadeVolume);
    gpu.bufs.forEach((b) => gl.deleteBuffer(b));
    gpu.vaos.forEach((v) => gl.deleteVertexArray(v));
    gpu.progs.forEach((p) => gl.deleteProgram(p));
    gpu = null;
  }

  initGPU();

  let moteRaf = 0;
  let lastMoteDraw = 0,
    ambientUntil = 0;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tickMotes = (now) => {
    moteRaf = 0;
    if (contextLost || !gpu || !lastDrawArgs || document.hidden || reducedMotion) return;
    if (now > ambientUntil) return;
    if (now - lastMoteDraw >= 82) {
      lastMoteDraw = now;
      drawImpl(lastDrawArgs, now * 0.001, true);
    }
    moteRaf = requestAnimationFrame(tickMotes);
  };

  const onLost = (e) => {
    e.preventDefault();
    contextLost = true;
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
      if (u.uFocusOn) gl.uniform1f(u.uFocusOn, focus ? 1 : 0);
      if (u.uFocusPos && focus) gl.uniform3f(u.uFocusPos, focus[0], focus[1], focus[2]);
      if (u.uAmCount) gl.uniform1i(u.uAmCount, args.amCount ?? -1);
      if (u.uAmLight && args.amCount > 0) gl.uniform3fv(u.uAmLight, args.amLights);
      if (u.uPathCount) gl.uniform1i(u.uPathCount, pathCount);
      if (u.uPathPts && pathCount >= 2 && pathVec) gl.uniform3fv(u.uPathPts, pathVec);
    };

    if (indices.length) {
      setup(0);
      gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_INT, 0);
    }
    if (leafCount) {
      setup(1);
      gl.drawElementsInstanced(gl.TRIANGLES, gpu.uLeafCount, gl.UNSIGNED_SHORT, 0, leafCount);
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
    // One animation chain. A static reading surface stops consuming frames after the introduction.
    if (!ambient && !reducedMotion) {
      lastMoteDraw = performance.now();
      ambientUntil = lastMoteDraw + 4200;
    }
    if (!ambient && !reducedMotion && !moteRaf && !document.hidden) {
      moteRaf = requestAnimationFrame(tickMotes);
    }
  }

  return {
    draw: drawImpl,
    isFallback: false,
    destroy() {
      if (moteRaf) cancelAnimationFrame(moteRaf);
      moteRaf = 0;
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      releaseGPU();
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}

function familyKey(id, c) {
  const groups = layersFor(id);
  if (groups.size <= 1) return;
  const strip = [...groups]
    .sort(([a], [b]) => layerRank(a) - layerRank(b))
    .map(
      ([k, ids]) =>
        '<button aria-pressed="' +
        (k === c.layer) +
        '" data-branch="' +
        k +
        '" title="' +
        (c.layer === k
          ? 'Вернуть все ветви'
          : k === 'unknown'
            ? 'Второй родитель не указан в данных'
            : layerName(k)) +
        '">' +
        layerName(k) +
        '<b>' +
        ids.length +
        '</b></button>',
    )
    .join('');
  $('#mast').insertAdjacentHTML(
    'beforeend',
    '<div class="branchKey" role="group" aria-label="Дети по второму родителю">' + strip + '</div>',
  );
}

// The same plinth and projected footprint are used on the opening spread and the tree.
function mountGround(stage, model) {
  const ground = model.mounds.map(() => {
    const shadow = document.createElement('div');
    shadow.className = 'ground';
    stage.prepend(shadow);
    return shadow;
  });
  return (project, scale, yScale, st, ct) => {
    model.mounds.forEach(([mx, my, mz], i) => {
      const level = my - 0.327;
      const foot = project([mx, level, mz]);
      const radius = (scale * 2.41) / (1 - foot.z / 23);
      const flatten = Math.abs(st - (level * yScale * ct) / (23 - foot.z));
      const wid = radius * 1.39,
        high = radius * (flatten * 1.19 + 0.062);
      ground[i].style.transform =
        'translate(' +
        (foot.x + radius * 0.05) +
        'px,' +
        (foot.y + radius * 0.018) +
        'px) scale(' +
        wid +
        ',' +
        high +
        ')';
      ground[i].style.opacity = String(clamp((flatten + 0.05) * 4, 0.16, 1));
    });
  };
}
function sculpture(stage, w, h, id, c, theme, pathIds = null) {
  const dark = theme === 'dark',
    tiny = w < 620;
  const timelineActive = !id && !c.chapter && Number.isInteger(c.am);
  const femaleLayer = !id && !c.chapter && c.women;
  const temporal = timelineActive || femaleLayer;
  const mesh = getTessellatedCached(id, c);
  const model = mesh.model;
  stage.replaceChildren();
  const overlay = document.createElement('div');
  overlay.className = 'callouts';
  stage.append(overlay);

  const sorted = model.points.slice().sort((a, b) => b.rank - a.rank);
  const html = sorted.map((m) => {
    const main = m.name === id || anchors.includes(m.name);
    const rev = index.get(m.name).some((t) => verified(t.e));
    const nm = short(m.name);
    return (
      '<button data-person="' +
      m.name +
      '" class="joint ' +
      (main ? 'primary ' : '') +
      (rev ? 'reviewed' : 'unreviewed') +
      '" aria-label="' +
      escapeHTML(nm + (m.sub ? ' ' + m.sub : '')) +
      '" hidden><span>' +
      nm +
      '</span>' +
      (m.sub ? ' <small>' + escapeHTML(m.sub) + '</small>' : '') +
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
  if (id) {
    const groups = layersFor(id);
    if (groups.size > 1) {
      $('#legend').insertAdjacentHTML(
        'afterbegin',
        '<button data-act="layers" class="layerNote">' +
          (c.layer
            ? layerName(c.layer) + ' · ' + groups.get(c.layer).length
            : w < 360
              ? 'Ветви'
              : h < 290 || w < 730
                ? 'Ветви семьи'
                : 'По второму родителю') +
          ' ' +
          icon('info', 15) +
          '</button>',
      );
    }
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
      '<div class="exhibit"><h2>Выберите ветвь</h2>' +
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
        '<button data-guide="sons"><span>IV</span>Четыре матери</button><p>Поверните древо, наведите на имя или скройте листву.</p><button class="branches" data-space="1"><small>От Давида ко Христу</small><span class="copper">Матфей</span><span class="turquoise">Лука</span></button></div>',
    );
  }
  if (!id && pathIds?.length >= 2) {
    $('#legend').insertAdjacentHTML(
      'beforeend',
      '<button data-act="clear-atlas-path" class="layerNote" title="Снять подсветку пути родства"><span>' +
        escapeHTML(short(pathIds[0])) +
        ' → ' +
        escapeHTML(short(pathIds.at(-1))) +
        '</span> ✕</button>' +
        '<button data-atlas-path="' +
        escapeHTML(pathIds[0] + ',' + pathIds.at(-1)) +
        '" class="layerNote" title="Открыть этот путь в 2D-атласе">В атласе</button>',
    );
  }
  const countBadge = document.createElement('span');
  countBadge.className = 'labelMeter';
  $('#legend').append(countBadge);
  const panel = stage.querySelector('.exhibit');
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
  const steps = sequences.map((l, i) => {
    const ids = sequenceIds(l);
    if (i) ids.reverse();
    return ids.slice(ids.indexOf('david'));
  });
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
      '"><p>Сопоставление по доле прочитанного текста. У Луки порядок развёрнут. Высота не означает дату.</p><div class="mobileNote">Доля текста · у Луки обратный порядок</div>';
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
  const yScale = computeTinyStretch(tiny, h, id, c.chapter);
  const gl = renderer(stage, mesh, w, h, dark, yScale);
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
  const contact = mountGround(stage, model);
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
  function paintNow() {
    const ca = Math.cos(c.yaw),
      sa = Math.sin(c.yaw),
      ct = Math.cos(c.tilt),
      st = Math.sin(c.tilt);

    const usableH = compactCompare ? h - 102 : h;
    let scale =
      Math.min(
        stageWidth / (id ? 10.95 : c.chapter ? 7.55 : 11.15),
        usableH / (tiny && counter ? 11.2 : 8.31),
      ) * c.z;
    const ox = oX + c.x,
      oy = usableH * 0.495 + c.y;
    function project([x, y, z]) {
      const sy = y * yScale;
      const depth = z * ca + x * sa,
        qz = depth * ct + sy * st;
      const k = scale / (1 - qz / 23);
      return { x: ox + (x * ca - z * sa) * k, y: oy - (sy * ct - depth * st) * k, z: qz };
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
    contact(project, scale, yScale, st, ct);
    const focusTarget = hoverName || id || null;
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
      pathVec,
      pathCount,
      amCount,
      amLights,
    });
    let marks = '',
      count = 0;
    const maxLabels = id
      ? Math.max(model.points.length, 24)
      : usableH < 300 && w >= 540
        ? 14
        : tiny
          ? c.z >= 1.35
            ? 22
            : 15
          : c.z >= 1.35
            ? 46
            : 30;
    const highlights = temporal
      ? amIds
      : counter
        ? steps.map((ids) => ids[Math.round(((c.position ?? 1) / 42) * (ids.length - 1))])
        : pathIds || [];
    if (counter)
      for (const m of sorted.filter((m) => highlights.includes(m.name))) {
        const { x, y } = project(m.p);
        marks +=
          '<circle cx="' +
          x +
          '" cy="' +
          y +
          '" r="14" fill="url(#halo)" stroke="var(--gold)" stroke-width="2"/>';
      }
    if (!counter && pathIds?.length >= 2) {
      const idxMap = new Map(sorted.map((m, idx) => [m.name, idx]));
      const pts = pathIds
        .map((pid) => {
          const m = sorted[idxMap.get(pid)];
          return m ? project(m.p) : null;
        })
        .filter(Boolean);
      if (pts.length >= 2) {
        if (gl.isFallback) {
          const dPath = pts
            .map((pt, i) => (i ? 'L' : 'M') + pt.x.toFixed(1) + ' ' + pt.y.toFixed(1))
            .join(' ');
          marks +=
            '<path d="' +
            dPath +
            '" fill="none" stroke="var(--wine)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" opacity="0.92"/>';
        }
        for (const [k, pt] of pts.entries()) {
          const endPt = k === 0 || k === pts.length - 1;
          if (endPt) {
            marks +=
              '<circle cx="' +
              pt.x.toFixed(1) +
              '" cy="' +
              pt.y.toFixed(1) +
              '" r="11" fill="none" stroke="var(--wine)" stroke-width="1.6" stroke-dasharray="3 3" opacity="0.82"/>';
          }
          marks +=
            '<circle cx="' +
            pt.x.toFixed(1) +
            '" cy="' +
            pt.y.toFixed(1) +
            '" r="' +
            (endPt ? '6.5' : '3.8') +
            '" fill="' +
            (endPt ? 'var(--wine)' : 'var(--gold)') +
            '" stroke="var(--header)" stroke-width="1.4"/>';
        }
      }
    }
    const blocked = [],
      joints = sorted.map((m) => project(m.p));
    visible = joints.map((p, i) => ({ ...p, name: sorted[i].name })).sort((a, b) => b.z - a.z);
    pickGrid = new Map();
    for (const item of visible) {
      const gk = Math.floor(item.x / PICK_CELL) + ',' + Math.floor(item.y / PICK_CELL);
      let b = pickGrid.get(gk);
      if (!b) pickGrid.set(gk, (b = []));
      b.push(item);
    }

    // Subtle spatial generation rings on overview tree
    if (!id && !c.chapter && !tiny && Math.abs(c.tilt) < 0.7) {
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
        const ha = highlights.includes(ma.name) ? 1 : 0;
        const hb = highlights.includes(mb.name) ? 1 : 0;
        if (hb !== ha) return hb - ha;
        const dr = mb.rank - ma.rank;
        if (Math.abs(dr) > 0.75) return dr;
        return joints[ib].z - joints[ia].z;
      });
    for (const i of labelOrder) {
      const m = sorted[i],
        el = nodes[i],
        p = joints[i],
        big = el.classList.contains('primary');
      if (p.x < 0 || p.x > w || p.y < 0 || p.y > h) {
        el.hidden = true;
        continue;
      }
      if (temporal && !amIds.includes(m.name)) {
        el.hidden = true;
        continue;
      }
      if (temporal)
        marks +=
          '<circle cx="' +
          p.x +
          '" cy="' +
          p.y +
          '" r="13" stroke="var(--green)" stroke-width="1.5" fill="url(#halo)"/>';
      if (m.rank > 0 && !temporal) {
        const glow = (m.name === 'jesus' && !id ? 33 : big ? 20 : 8) * Math.min(1, usableH / 340);
        marks += '<circle cx="' + p.x + '" cy="' + p.y + '" r="' + glow + '" fill="url(#halo)"/>';
        if (m.name === 'jesus' && !id) {
          const mr = Math.min(1, usableH / 380);
          marks +=
            '<ellipse cx="' +
            p.x.toFixed(1) +
            '" cy="' +
            p.y.toFixed(1) +
            '" rx="' +
            (19 * mr).toFixed(1) +
            '" ry="' +
            (29 * mr).toFixed(1) +
            '" fill="none" stroke="var(--gold)" stroke-width="1.2" opacity="0.65"/>' +
            '<ellipse cx="' +
            p.x.toFixed(1) +
            '" cy="' +
            p.y.toFixed(1) +
            '" rx="' +
            (25 * mr).toFixed(1) +
            '" ry="' +
            (37 * mr).toFixed(1) +
            '" fill="none" stroke="var(--gold)" stroke-width="0.7" stroke-dasharray="3 4" opacity="0.5"/>';
          for (let j = 0; j < 24; j++) {
            const a = (j * Math.PI) / 12,
              l = (j % 6 === 0 ? 36 : j % 2 ? 14 : 22) * mr,
              dx = Math.sin(a),
              dy = Math.cos(a);
            marks += line(
              'M' + (p.x + dx * 4) + ' ' + (p.y + dy * 4) + 'l' + dx * l + ' ' + dy * l,
              'var(--gold)',
              'twig',
            );
          }
        }
      }
      if (
        !highlights.includes(m.name) &&
        ((!m.rank && c.z < 1.38) ||
          count >= maxLabels ||
          (tiny &&
            usableH < 405 &&
            id &&
            !c.layer &&
            c.z < 1.16 &&
            model.points.length > 13 &&
            m.rank < 9.5) ||
          (!id && !c.chapter && c.z < 1.2 && (usableH < 300 || tiny ? !big : !c.bare && m.rank < 6)))
      ) {
        el.hidden = true;
        continue;
      }
      const { bw, bh } = extents[i];
      const dir = p.x >= ox ? 1 : -1;
      let rect;
      const alongMargin = !id && !c.chapter && w >= 560 && usableH < 300 && c.z < 1.2;
      const gap = alongMargin ? 4.65 * scale : (big ? (tiny ? 12 : 26) : tiny ? 8 : 15) + scale * m.size;
      const left = reserved ? reserved - 10 : 2;
      const side = Math.abs(p.x - ox) < scale * 0.45 ? (i % 2 ? 1 : -1) : dir;
      const center = id === m.name && model.points.length > 4;
      const offsets = [
        ...(center
          ? [
              [0, 0.85],
              [0, -1],
            ]
          : []),
        [side, 0],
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
        ...(highlights.includes(m.name) || id ? spread : []),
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
        if (x - bw / 2 < left || x + bw / 2 > w - 3 || y - bh / 2 < 2 || y + bh / 2 > usableH - 2) continue;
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
              (temporal ? highlights.includes(sorted[k].name) : sorted[k].rank >= m.rank) &&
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
              throughLabel(r, p, end) ||
              throughLabel(candidate, r.from, r.end) ||
              segCross(p, end, r.from, r.end),
          )
        )
          continue;
        rect = candidate;
        break;
      }
      if (!rect) {
        el.hidden = true;
        continue;
      }
      const { x, y, end } = rect;
      blocked.push(rect);
      count++;
      el.hidden = false;
      el.style.transform = 'translate(' + x + 'px,' + y + 'px) translate(-50%,-50%)';

      marks += line(
        'M' + p.x + ' ' + p.y + 'L' + end.x + ' ' + end.y,
        big ? 'var(--gold)' : 'var(--muted)',
        'twig',
      );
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
    if (hoverName) {
      const hItem = visible.find((v) => v.name === hoverName);
      if (hItem) {
        marks +=
          '<circle cx="' +
          hItem.x +
          '" cy="' +
          hItem.y +
          '" r="11" fill="none" stroke="var(--gold)" stroke-width="2" opacity="0.9"/>' +
          '<circle cx="' +
          hItem.x +
          '" cy="' +
          hItem.y +
          '" r="16" fill="none" stroke="var(--gold)" stroke-width="1" stroke-dasharray="3 3" opacity="0.7"/>';
        const hint = homonymHint(hoverName);
        tip.innerHTML =
          '<strong>' +
          short(hoverName) +
          (hint ? ' <em>(' + escapeHTML(hint) + ')</em>' : '') +
          '</strong><small>' +
          reference(hoverName) +
          '</small>';
        tip.hidden = false;
        const tx = clamp(hItem.x, 85, w - 85);
        const ty = hItem.y > 68 ? hItem.y - 24 : hItem.y + 34;
        tip.style.transform = 'translate(' + tx + 'px,' + ty + 'px) translate(-50%,-100%)';
      } else {
        tip.hidden = true;
      }
    } else {
      tip.hidden = true;
    }
    if (!id && !c.chapter && !temporal && !pathIds?.length) {
      const threadIds = [
        'adam',
        'noah',
        'shem',
        'abram',
        'isaac',
        'jacob',
        'judah',
        'david',
        'solomon',
        'jesus',
      ];
      const threadPts = threadIds
        .map((tid) => joints[sorted.findIndex((s) => s.name === tid)])
        .filter(Boolean);
      if (threadPts.length > 2) {
        const dThread = threadPts
          .map((pt, idx) => (idx ? 'L' : 'M') + pt.x.toFixed(1) + ' ' + pt.y.toFixed(1))
          .join(' ');
        marks =
          '<path class="goldenThread" d="' +
          dThread +
          '" fill="none" stroke="var(--gold)" stroke-width="1.5" stroke-dasharray="4 4" opacity="0.45"/>' +
          marks;
      }
    }
    if (compassEl) {
      const deg = Math.round(((((c.yaw * 180) / Math.PI) % 360) + 360) % 360);
      const needle = compassEl.querySelector('.needle');
      if (needle) needle.setAttribute('transform', 'rotate(' + deg + ' 20 20)');
      const degEl = compassEl.querySelector('.deg');
      if (degEl) degEl.textContent = deg + '°';
      compassEl.setAttribute('aria-label', deg + '° · Сбросить вид 3D');
    }
    countBadge.textContent =
      model.points.length > count && !tiny ? 'Подписано ' + count + ' из ' + model.points.length : '';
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
    if (!drawId)
      drawId = requestAnimationFrame(() => {
        drawId = 0;
        paintNow();
      });
  }
  function setHover(name) {
    if (hoverName === name) return;
    hoverName = name || null;
    paintNow();
  }
  overlay.addEventListener('pointerover', (e) => {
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
  return {
    paint,
    measureNames() {
      measureNames();
      paintNow();
    },
    renderNow: paintNow,
    pick,
    setHover,
    dispose() {
      cancelAnimationFrame(drawId);
      const fieldEl = document.getElementById('field');
      if (fieldEl) {
        fieldEl.style.setProperty('--land-x', '0px');
        fieldEl.style.setProperty('--land-y', '0px');
      }
      gl.destroy();
    },
  };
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
