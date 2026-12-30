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
  function foliage(pos, mat, volume = 0.6, number = 7) {
    for (let k = 0; k < number; k++) {
      let angle = pi * 2 * (k / number + rand() * 0.1),
        len = volume * (0.46 + 0.63 * rand());
      const dx = Math.cos(angle) * len,
        dz = Math.sin(angle) * len,
        dy = (0.34 + rand() * 0.72) * volume;
      const tip = [pos[0] + dx, pos[1] + dy, pos[2] + dz];
      const twig = run(
        pos,
        [pos[0] + dx * 0.12, pos[1] + dy * 0.73, pos[2] + dz * 0.13],
        [pos[0] + dx * 0.82, pos[1] + dy * 0.6, pos[2] + dz * 0.88],
        tip,
        8,
      );
      branch(twig, 0.013, 0.0022, 0, 5);
      for (let j = 1; j <= 8; j++) {
        const a = angle + (j % 2 ? 1 : -1) * (0.32 + rand() * 0.92);
        const l = volume * (0.25 + rand() * 0.27);
        leaves.push({
          p: twig[j],
          delta: [Math.cos(a) * l, l * (0.12 + rand() * 0.96), Math.sin(a) * l],
          a,
          mat: rand() < 0.24 ? 1 : mat,
          scale: l,
        });
        if (j >= 6 && rand() < 0.14) {
          blossoms.push({
            p: [twig[j][0] + Math.cos(a) * l * 0.45, twig[j][1] + l * 0.3, twig[j][2] + Math.sin(a) * l * 0.45],
            a,
            scale: Math.max(0.032, l * 0.28),
            mat: rand() < 0.25 ? 6 : 8,
          });
        }
      }
    }
  }
  function trunk(path, taper, n = 9) {
    branch(path, taper * 1.16, taper * 0.46, 0, 16);
    for (let j = 0; j < n; j++) {
      const silk = path.map(([x, y, z], i) => {
        const t = i / (path.length - 1),
          a = (2 * pi * j) / n + t * 5.2;
        const flare = t < 0.2 ? 1 + Math.pow(1 - t / 0.2, 2) * 0.34 : 1;
        const r = (0.96 + 0.26 * Math.cos(9 * t + j)) * (1 - 0.52 * t) * taper * flare;
        return [x + Math.cos(a) * r, y, z + Math.sin(a) * r];
      });
      branch(silk, taper * 0.25, taper * 0.11, j % 3 === 0 ? 1 : 0, 6);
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
    for (let j = 0; j < 24; j++) {
      const a = (j * pi) / 12 + (rand() - 0.5) * 0.08,
        r = 0.96 + rand() * 1.22,
        x = r * Math.cos(a),
        z = r * Math.sin(a);
      const rootPath = run(
        pos,
        [x * 0.11, b - 0.17, z * 0.09],
        [x * 0.65, b + 0.17, z * 0.69],
        [x, b, z],
        24,
      );
      branch(rootPath, 0.096 + rand() * 0.092, 0.008, j % 4 === 0 ? 1 : 0, 8);
      // Fine secondary rootlet branching outward near soil ring
      const mid = rootPath[13];
      const a2 = a + (j % 2 ? 0.34 : -0.34);
      const r2 = r + 0.24 + rand() * 0.26;
      branch(
        run(
          mid,
          [mid[0] * 1.08, b + 0.08, mid[2] * 1.08],
          [r2 * 0.88 * Math.cos(a2), b - 0.02, r2 * 0.88 * Math.sin(a2)],
          [r2 * Math.cos(a2), b - 0.04, r2 * Math.sin(a2)],
          10,
        ),
        0.028,
        0.004,
        0,
        5,
      );
    }
    rings.push([pos[1] - 0.55, 2.06], [pos[1] - 0.55, 2.18], [pos[1] - 0.55, 2.31]);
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
        solo ? 0.052 : 0.047,
        0.022,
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
        if (k % 3 === 1) {
          let len = solo ? 0.43 : 0.28;
          let to = [at[0] * (solo ? 1.18 : 1.34) + dir * len, at[1] + 0.14, at[2] + Math.cos(k) * 0.35];
          arch(at, to, mat, 0.026, solo ? 0.42 : 0.43, 0.18);
        }
      }
    });
    branch(run(joint, [0, joint[1] + 0.19, 0.07], [0.04, finish[1] - 0.2, 0.04], finish), 0.05, 0.038, 1);
    bud('joseph_nt', joint, 0, 0.094, solo ? 7 : 0, 'Законный отец · Мф 1');
    bud('jesus', finish, 1, 0.167, 16);
  }
  if (!id && chapter === 1) {
    const david = [0, -2.62, 0];
    rootSystem(david);
    bud('david', david, 0, 0.18, 12);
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
      trunk(path, 0.183 - i * 0.03);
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
      const path = arch(start, tip, mat, width, 0.7);
      foliage(path[15], mat, 0.67, 5);
      bud(key, key === 'shem' ? start : path[23], mat, 0.102, rank);
      children.forEach((v, j) => {
        let a = (j / Math.max(1, children.length - 1) - 0.5) * span + Math.sign(tip[0]) * 0.63;
        let dist = 0.82 + 0.48 * rand();
        let end = [
          tip[0] + Math.sin(a) * dist,
          tip[1] + 0.39 + (0.48 + rand() * 0.63) * Math.cos(a * 0.83),
          tip[2] + Math.cos(a) * dist,
        ];
        arch(path[23], end, mat, 0.042, 0.65);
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
      const branchPath = arch(J, to, mat, 0.052, Math.abs(to[0]) < 1.6 ? 0.46 : 0.73);
      for (let j = 0; j < 2; j++) {
        const alt = branchPath[14 + 4 * j],
          r = 3.12 + rand() * 0.95,
          b = a + (j - 0.5) * 0.5;
        const tip = [r * Math.cos(b), to[1] + 0.03 + rand() * 0.68, r * Math.sin(b)];
        if (Math.abs(tip[0]) > 1.45) arch(alt, tip, mat, 0.021, 0.64, 0.27);
      }
      bud(v, to, mat, 0.09, v === 'levi' || v === 'joseph' ? 7 : v === 'reuben' || v === 'benjamin' ? 4 : 2.5);
      if (v === 'levi') {
        const end = [to[0] * 1.17, 2.12, to[2] * 1.05];
        const walk = arch(to, end, 4, 0.044, 0.48);
        beads(['levi', ...downward('levi', 'moses').map((s) => s.id)], walk, 4, 2);
        bud('moses', end, 4, 0.086, 6);
      }
      if (Math.abs(to[0]) > 1.5) foliage(branchPath[16], mat, 0.35, 4);
    });
    gospels(D, H, false);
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
            (children.length > 3 ? (j % 2) * 0.55 - 0.17 : 0),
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
  const blossoms = bare ? [] : (model.blossoms || []);
  const points = model.points;

  // Profile of the turned plinth: radius, height relative to the roots, outward normal.
  const profile = [[.85,-.055,0],[1.87,-.065,.03],[2.25,-.078,.06],[2.33,-.085,.14],
    [2.38,-.115,.76],[2.38,-.14,.99],[2.34,-.16,.52],[2.34,-.239,.998],
    [2.39,-.25,.36],[2.41,-.27,.85],[2.41,-.295,.99],[2.35,-.32,.56]];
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
    const centerIdx = pushVert(mx,my-.05,mz,0,1,0,7);
    const ringBase = [];
    for(const [radius,level,nr] of profile){
      ringBase.push(vCount);
      for(let si=0;si<M_SEGS;si++){
        const a=tau*si/M_SEGS,c=Math.cos(a),q=Math.sin(a);
        pushVert(mx+radius*c,my+level,mz+radius*q,nr*c,Math.sqrt(1-nr*nr),nr*q,7);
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

  // Instance buffer for golden light motes floating softly around the canopy: 140 * [px, py, pz, seed, size]
  const moteCount = bare ? 40 : 140;
  const moteInst = new Float32Array(moteCount * 5);
  let mSeed = 9187;
  const mRand = () => (mSeed = (Math.imul(mSeed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < moteCount; i++) {
    const o = i * 5;
    const ang = mRand() * tau;
    const rad = i < 24 ? 0.35 + mRand() * 1.1 : 1.0 + mRand() * 3.3;
    const py = i < 24 ? 2.45 + mRand() * 1.55 : -2.2 + mRand() * 5.8;
    moteInst[o] = Math.cos(ang) * rad;
    moteInst[o + 1] = py;
    moteInst[o + 2] = Math.sin(ang) * rad;
    moteInst[o + 3] = mRand() * tau;
    moteInst[o + 4] = i < 24 ? 0.045 + mRand() * 0.032 : 0.024 + mRand() * 0.034;
  }

  // Instance buffer for person spheres: [px, py, pz, size, mat] (5 floats per sphere)
  const sphereInst = new Float32Array(points.length * 5);
  const crownNodes = [];
  const crownedSet = new Set([
    'adam', 'noah', 'abram', 'isaac', 'jacob', 'judah', 'david', 'solomon',
    'hezekiah', 'josiah', 'mary', 'joseph_nt', 'jesus', 'moses', 'ruth',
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
    const ca = Math.cos(a), sa = Math.sin(a);
    const cl = Math.cos(a - da), sl = Math.sin(a - da);
    const cr = Math.cos(a + da), sr = Math.sin(a + da);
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
    0.00, 0.000,  0.000, -1, // 0 base
    0.24, 0.145, -0.036, -1, // 1 wing1
    0.24, 0.000,  0.032, -1, // 2 ridge1
    0.52, 0.195, -0.072, -1, // 3 wing2
    0.52, 0.000,  0.044, -1, // 4 ridge2
    0.80, 0.105, -0.052, -1, // 5 wing3
    0.80, 0.000,  0.022, -1, // 6 ridge3
    1.00, 0.000, -0.038, -1, // 7 tapered drooping tip
    // Right half (+1): mirror
    0.00, 0.000,  0.000,  1, // 8 base
    0.24, 0.145, -0.036,  1, // 9 wing1
    0.24, 0.000,  0.032,  1, // 10 ridge1
    0.52, 0.195, -0.072,  1, // 11 wing2
    0.52, 0.000,  0.044,  1, // 12 ridge2
    0.80, 0.105, -0.052,  1, // 13 wing3
    0.80, 0.000,  0.022,  1, // 14 ridge3
    1.00, 0.000, -0.038,  1, // 15 tip
  ]);
  const tris = new Uint16Array([
    0, 1, 2,
    1, 3, 2, 3, 4, 2,
    3, 5, 4, 5, 6, 4,
    5, 7, 6,
    8, 10, 9,
    9, 10, 11, 11, 10, 12,
    11, 12, 13, 13, 12, 14,
    13, 14, 15,
  ]);
  _unitLeaf = { verts, tris };
  return _unitLeaf;
}
function getUnitCrown() {
  if (_unitCrown) return _unitCrown;
  // Two offset whorls. Curled petals catch light on the rim and shade the central bead.
  const verts=[],tris=[];
  for(let layer=0;layer<2;layer++){
    const count=layer?6:9;
    for(let i=0;i<count;i++){
      const angle=Math.PI*2*(i+.33*layer)/count;
      const base=verts.length/6;
      for(let step=0;step<=5;step++){
        const t=step/5;
        for(let l=-1;l<=1;l++){
          const a=angle+l*(.05+.95*Math.pow(Math.sin(Math.PI*t),.69))*Math.PI/count;
          const radius=.27+t*(layer?.55:.82),height=-.13+(layer?.75:.38)*t*t+.14*Math.sin(Math.PI*t)+.06*l*l;
          const u=Math.cos(a),v=Math.sin(a),slope=.26+t*(layer?1:.5);
          const x=-u*slope+l*v*.36,z=-v*slope-l*u*.36;
          const n=Math.hypot(x,1,z);
          verts.push(radius*u,height,radius*v,x/n,1/n,z/n);
          if(step && l>-1){
            const q=base+step*3+l+1;
            tris.push(q-4,q-3,q,q-4,q,q-1);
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
uniform highp sampler3D canopy;
out vec4 outColor;
void main(){
 vec3 n=normalize(N);
 vec3 local=vec3(worldPos.x,worldPos.y/yScale,worldPos.z);
 vec3 uvw=.5+local/12.;
 float shade=texture(canopy,uvw+vec3(-.004,.012,0.)).r;
 if(n.z<0.)n=-n;
 vec3 L=normalize(vec3(-.42,.78,.49));
 vec3 Q=normalize(vec3(.86,.24,-.32));
 float d=dot(n,L);
 float rim=pow(1.-max(n.z,0.),2.2);
 vec3 bronze=vec3(.80,.535,.24);
 vec3 paint=bronze;
 if(metal>.5)paint=vec3(1.,.785,.34);
 if(metal>1.5)paint=vec3(.23,.60,.48);
 if(metal>2.5)paint=vec3(.22,.62,.68);
 if(metal>3.5)paint=vec3(.85,.52,.41);
 if(metal>4.5)paint=vec3(.70,.47,.24);
 if(metal>5.5)paint=vec3(1.,.80,.30);
 if(metal>6.5)paint=vec3(.76,.70,.57); // Jerusalem limestone pedestal
 if(metal>7.5)paint=vec3(1.,.95,.88); // Almond blossom ("Aaron's rod")

 // Procedural anisotropic bark furrows on wood/bronze limbs vs botanical midrib venation on leaves vs moss on stone
 float surf=1.0;
 if(metal>6.5 && metal<7.5){
  float angle=atan(local.z,local.x);
  float flute=pow(.5+.5*cos(angle*96.),3.);
  float grain=sin(dot(local,vec3(44.,37.,-31.))+.4*sin(23.*local.z));
  float r=length(local.xz);
  float rimBand=smoothstep(2.346,2.38,r);
  float inset=1.-smoothstep(.006,.017,abs(r-2.24));
  paint=mix(vec3(.33,.22,.115),vec3(.07,.16,.17),night);
  paint=mix(paint,vec3(.88,.64,.31),max(inset,rimBand*.92));
  surf=.84+.06*grain+.5*flute*(1.-n.y*n.y);
 } else if(metal>7.5){
  float centerGlow=1.-smoothstep(.02,.24,length(worldPos.xz));
  paint=mix(vec3(.98,.91,.85), vec3(1.,.82,.38), .14);
  surf=1.02 + .06*centerGlow;
 } else if(leafCoord.x>=0.){
  // Botanical leaf: luminous central vein + fine oblique lateral veins + translucent sun-kissed tip
  float midrib=1.-smoothstep(.02,.16,leafCoord.y);
  float latVein=sin((leafCoord.x*18.-leafCoord.y*7.)*3.14159)*.5+.5;
  float patina=sin(9.*local.x+local.z*5.+sin(local.y*11.))*.5+.5;
  surf=.80 + .16*midrib + .07*latVein+.12*patina;
  paint=mix(paint,vec3(.83,.89,.53),.08*patina);
  paint=mix(paint, vec3(1.,.89,.54), midrib*.26 + leafCoord.x*.10);
 } else if(metal<.5 || (metal>3.5 && metal<5.5)){
  // Olive/cedar bark: longitudinal anisotropic grain + recessed dark fissures + warm ridge patina
  float ang=atan(worldPos.z, worldPos.x)*5.0;
  float warp=sin(worldPos.y*6.5 + ang*1.4)*.55 + cos(worldPos.y*13.0 - ang*2.1)*.25;
  float furrow=sin(ang*3.2 + warp*2.6 + worldPos.x*11.0 + worldPos.z*11.0);
  float ridge=smoothstep(-.45,.75,furrow);
  float micro=.95+.05*sin(dot(worldPos,vec3(54.,19.,-41.)));
  surf=(.78 + .32*ridge)*micro;
  paint=mix(paint*.78, paint*1.12, ridge);
 } else {
  surf=.95+.05*sin(dot(worldPos,vec3(87.,15.,-12.)));
 }

 float spec=pow(max(0.,dot(n,normalize(vec3(0.,0.,1.)+L))),metal>5.5&&metal<6.5?36.:28.);
 float bounce=pow(max(0.,dot(n,normalize(vec3(0.,0.,1.)+Q))),16.);
 float sss=pow(max(0.,dot(-n,L)),1.5)*(leafCoord.x>=0. ? .34 : metal>7.5 ? .42 : .20);
 vec3 color=paint*surf*(.30+.78*max(0.,d)+.20*max(0.,dot(n,Q))+sss)+vec3(1.,.91,.7)*(spec*(metal>6.5&&metal<7.5?.22:.68)+bounce*.34)+rim*paint*(metal>5.5&&metal<6.5?.60:.44);
 if(metal>5.5 && metal<6.5)color+=vec3(.28,.18,.06)*mix(.35,.83,night);
 // Soft occlusion under the canopy, warm indirect bounce and a highlight shoulder.
 float cavity=shade*(metal>5.5 && metal<6.5?.24:.56);
 color=color*(1.-cavity)+paint*vec3(.16,.105,.065)*cavity;
 color*=mix(.98,1.09,night);
 vec3 excess=max(color-.76,vec3(0.));
 color=min(color,vec3(.76))+.24*(1.-exp(-4.15*excess));
 float fog=smoothstep(.45,5.4,-depth);
 vec3 fogTone=mix(vec3(.96,.92,.82),vec3(.07,.19,.25),night);
 color=mix(color,fogTone,fog*.46);
 float alpha=1.-fog*.22;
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
  if(mesh.density)return mesh.density;
  const size=48, data=new Uint8Array(size**3);
  function put([x,y,z],amount){
    x=Math.floor(x*4+24);y=Math.floor(y*4+24);z=Math.floor(z*4+24);
    if(Math.min(x,y,z)<1||Math.max(x,y,z)>46)return;
    const k=x+size*(y+size*z);
    data[k]=Math.min(255,data[k]+amount);
    for(const step of [1,-1,48,-48,2304,-2304]){
      data[k+step]=Math.min(255,data[k+step]+amount*.25);
    }
  }
  for(const branch of mesh.model.limbs){
    for(let j=0;j<branch.arr.length;j+=2)put(branch.arr[j],Math.min(55,6+branch.width*270));
  }
  if(mesh.leafCount)for(const leaf of mesh.model.leaves)put(leaf.p,24);
  const density=new Uint8Array(data.length);
  for(let i=0;i<data.length;i++){
    density[i]=Math.round(data[i]*.42+(data[i+48]||0)*.36+(data[i+95]||0)*.22);
  }
  mesh.density=density;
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
  el.append(canvas);
  const ratio = Math.min(2, Math.max(1.45, devicePixelRatio));
  canvas.width = Math.round(w * ratio);
  canvas.height = Math.round(h * ratio);

  function fallback2D() {
    const ctx = canvas.getContext('2d');
    if (!ctx) return { draw() {}, destroy() {} };
    ctx.scale(ratio, ratio);
    const palette = ['#ad7230', '#d3a758', '#47896e', '#3d8eaf', '#b7749f', '#ba6932'];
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

    const shadeVolume=gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_3D,shadeVolume);
    for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T,gl.TEXTURE_WRAP_R]){
      gl.texParameteri(gl.TEXTURE_3D,axis,gl.CLAMP_TO_EDGE);
    }
    gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texImage3D(gl.TEXTURE_3D,0,gl.R8,48,48,48,0,gl.RED,gl.UNSIGNED_BYTE,canopyDensity(mesh));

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

    gl.bindVertexArray(null);

    const locs = (p) => ({
      orbit: gl.getUniformLocation(p, 'orbit'),
      frame: gl.getUniformLocation(p, 'frame'),
      yScale: gl.getUniformLocation(p, 'yScale'),
      night: gl.getUniformLocation(p, 'night'),
      uTime: gl.getUniformLocation(p, 'uTime'),
    });

    gpu = {
      shadeVolume,
      progs: [tubeProg, leafProg, sphProg, blProg, mProg],
      vaos: [tubeVao, leafVao, sphVao, crVao, blVao, mVao],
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
      ],
      locs: [locs(tubeProg), locs(leafProg), locs(sphProg), locs(blProg), locs(mProg)],
      uLeafCount: uLeaf.tris.length,
      uSphCount: uSph.tris.length,
      uCrCount: uCr.tris.length,
      uBlCount: uBl.tris.length,
    };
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
  let lastMoteDraw = 0, ambientUntil = 0;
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
    const { ca, sa, ct, st, scale, ox, oy } = args;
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

function sculpture(stage, w, h, id, c, theme, pathIds = null) {
  const dark = theme === 'dark',
    tiny = w < 620;
  const yScale = computeTinyStretch(tiny, h, id, c.chapter);
  const mesh = getTessellatedCached(id, c);
  const model = mesh.model;
  stage.replaceChildren();
  const gl = renderer(stage, mesh, w, h, dark, yScale);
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
        (c.chapter === 0) +
        '">Всё древо</button><button data-space="1" aria-pressed="' +
        (c.chapter === 1) +
        '">Два перечня</button></div>'
      : '') +
    '<button data-act="above" aria-label="Вид сверху" class="viewAbove">' +
    icon('turn', 17) +
    ' <span>Вид сверху</span></button>';
  if (id) {
    const groups = layersFor(id);
    if (groups.size > 1) {
      $('#legend').insertAdjacentHTML(
        'afterbegin',
        '<button data-act="layers" class="layerNote">' +
          (c.layer
            ? layerName(c.layer) + ' · ' + groups.get(c.layer).length
            : h < 290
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
      '<button data-act="clear-atlas-path" class="layerNote" title="Снять подсветку пути родства">Путь: ' +
        escapeHTML(short(pathIds[0])) +
        ' → ' +
        escapeHTML(short(pathIds.at(-1))) +
        ' ✕</button>',
    );
  }
  const countBadge = document.createElement('span');
  countBadge.className = 'labelMeter';
  $('#legend').append(countBadge);
  const panel = stage.querySelector('.exhibit');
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
        const bucket = pickGrid.get((cx + dx) + ',' + (cy + dy));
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
    gl.draw({ ca, sa, ct, st, scale, ox, oy, project });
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
    const highlights = counter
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
        const dPath = pts.map((pt, i) => (i ? 'L' : 'M') + pt.x.toFixed(1) + ' ' + pt.y.toFixed(1)).join(' ');
        marks +=
          '<path d="' +
          dPath +
          '" fill="none" stroke="var(--wine)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" opacity="0.92"/>';
        for (const [k, pt] of pts.entries()) {
          const endPt = k === 0 || k === pts.length - 1;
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
        marks += '<path d="' + ringPts.join(' ') + 'Z" fill="none" stroke="var(--rule)" stroke-width="0.7" stroke-dasharray="3 6" opacity="0.45"/>';
      }
    }

    for (let i = 0; i < sorted.length; i++) {
      const m = sorted[i],
        el = nodes[i],
        p = joints[i],
        big = el.classList.contains('primary');
      if (p.x < 0 || p.x > w || p.y < 0 || p.y > h) {
        el.hidden = true;
        continue;
      }
      if (m.rank > 0) {
        const glow = (m.name === 'jesus' && !id ? 33 : big ? 20 : 8) * Math.min(1, usableH / 340);
        marks += '<circle cx="' + p.x + '" cy="' + p.y + '" r="' + glow + '" fill="url(#halo)"/>';
        if (m.name === 'jesus' && !id) {
          const mr = Math.min(1, usableH / 380);
          marks +=
            '<ellipse cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" rx="' + (19 * mr).toFixed(1) + '" ry="' + (29 * mr).toFixed(1) + '" fill="none" stroke="var(--gold)" stroke-width="1.2" opacity="0.65"/>' +
            '<ellipse cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" rx="' + (25 * mr).toFixed(1) + '" ry="' + (37 * mr).toFixed(1) + '" fill="none" stroke="var(--gold)" stroke-width="0.7" stroke-dasharray="3 4" opacity="0.5"/>';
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
          (tiny && id && !c.layer && c.z < 1.16 && model.points.length > 13 && m.rank < 9.5) ||
          (!id && !c.chapter && c.z < 1.2 && (usableH < 300 || tiny ? !big : !c.bare && m.rank < 6)))
      ) {
        el.hidden = true;
        continue;
      }
      const charW = tiny ? (id ? 6.6 : 7.2) : big ? 10.6 : 8.8;
      const bw = Math.max(
        tiny ? 46 : 60,
        book[m.name].name.ru.split(' (')[0].length * charW + (tiny ? 12 : 18),
        m.sub.length * (tiny ? 5.2 : 6.4) + 12,
      );
      const bh = m.sub ? (tiny ? 34 : 40) : tiny ? 24 : 30;
      const dir = p.x >= ox ? 1 : -1;
      let rect;
      const alongMargin = !id && !c.chapter && w >= 560 && usableH < 300 && c.z < 1.2;
      const gap = alongMargin ? 4.65 * scale : (big ? (tiny ? 12 : 26) : tiny ? 8 : 15) + scale * m.size;
      const left = reserved ? reserved - 10 : 2;
      const side = Math.abs(p.x - ox) < scale * 0.45 ? (i % 2 ? 1 : -1) : dir;
      const center = id === m.name && model.points.length > 4;
      const offsets = [
        ...(center ? [[0, 0.85], [0, -1]] : []),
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
        ...(id
          ? [
              [0, -1.85],
              [0, 1.85],
              [-side * 1.35, -1.2],
              [side * 1.35, -2.1],
              [0, -2.6],
              [0, 2.5],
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
              sorted[k].rank >= m.rank &&
              Math.abs(q.x - x) < bw * 0.48 &&
              Math.abs(q.y - y) < bh * 0.44,
          )
        )
          continue;
        const end = {
          x: Math.abs(d) > 0.1 ? x - Math.sign(d) * (bw * 0.48 - 2) : x,
          y: Math.abs(d) > 0.1 ? y : y - Math.sign(y - p.y) * bh * 0.48,
        };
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
    if (!id && !c.chapter) {
      const threadIds = ['adam', 'noah', 'shem', 'abram', 'isaac', 'jacob', 'judah', 'david', 'solomon', 'jesus'];
      const threadPts = threadIds.map((tid) => joints[sorted.findIndex((s) => s.name === tid)]).filter(Boolean);
      if (threadPts.length > 2) {
        const dThread = threadPts.map((pt, idx) => (idx ? 'L' : 'M') + pt.x.toFixed(1) + ' ' + pt.y.toFixed(1)).join(' ');
        marks =
          '<path class="goldenThread" d="' +
          dThread +
          '" fill="none" stroke="var(--gold)" stroke-width="1.5" stroke-dasharray="4 4" opacity="0.45"/>' +
          marks;
      }
    }
    if (compassEl) {
      const deg = Math.round((((c.yaw * 180) / Math.PI) % 360 + 360) % 360);
      const needle = compassEl.querySelector('.needle');
      if (needle) needle.setAttribute('transform', 'rotate(' + deg + ' 20 20)');
      const degEl = compassEl.querySelector('.deg');
      if (degEl) degEl.textContent = deg + '°';
      compassEl.setAttribute('aria-label', deg + '° · Сбросить вид 3D');
    }
    countBadge.textContent =
      model.points.length > count && !tiny ? 'Подписано ' + count + ' из ' + model.points.length : '';
    countBadge.title='Число подписей и узлов в текущем виде. В книге всего имён — '+people.length;
    guides.innerHTML =
      '<defs><radialGradient id="halo"><stop stop-color="#fff5a8" stop-opacity=".85"/><stop offset="1" stop-color="#ffab31" stop-opacity="0"/></radialGradient></defs>' +
      marks;
    const b = $('.viewAbove span');
    if (b) {
      b.textContent = c.tilt > 0.75 ? 'Вид сбоку' : 'Вид сверху';
      b.parentElement.setAttribute('aria-label', b.textContent);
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
  paintNow();
  return {
    paint,
    pick,
    setHover,
    dispose() {
      cancelAnimationFrame(drawId);
      gl.destroy();
    },
  };
}
