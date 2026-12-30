/*
 * A freestanding tree, grown from routes and ordered occurrences.
 * Coordinates are editorial, not absolute dates. Decorative foliage never
 * creates people. Only the indexed joints are interactive.
 */
const layerRank = (name) => (name === 'leah' ? 0 : name === 'unknown' ? 1 : 2);
function grove(id, chapter, layer) {
  let seed = 7621;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const points = [],
    limbs = [],
    leaves = [],
    rings = [],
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
    // Separate arcing twigs with alternating folded leaf pairs.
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
      branch(twig, 0.012, 0.002, 0, 4);
      for (let j = 2; j <= 8; j++) {
        const a = angle + (j % 2 ? 1 : -1) * (0.35 + rand() * 0.9);
        const l = volume * (0.24 + rand() * 0.25);
        leaves.push({
          p: twig[j],
          delta: [Math.cos(a) * l, l * (0.14 + rand()), Math.sin(a) * l],
          a,
          mat: rand() < 0.21 ? 1 : mat,
          scale: l,
        });
      }
    }
  }
  function trunk(path, taper, n = 7) {
    branch(path, taper, taper * 0.48, 0, 12);
    for (let j = 0; j < n; j++) {
      const silk = path.map(([x, y, z], i) => {
        const t = i / (path.length - 1),
          a = (2 * pi * j) / n + t * 4.8;
        const r = (0.94 + 0.23 * Math.cos(8 * t + j)) * (1 - 0.5 * t) * taper;
        return [x + Math.cos(a) * r, y, z + Math.sin(a) * r];
      });
      branch(silk, taper * 0.24, taper * 0.115, j % 3 === 0 ? 1 : 0, 6);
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
    for (let j = 0; j < 20; j++) {
      let a = (j * pi) / 10,
        r = 0.94 + rand() * 1.14,
        x = r * Math.cos(a),
        z = r * Math.sin(a);
      let b = pos[1] - 0.52;
      branch(
        run(pos, [x * 0.09, b - 0.19, z * 0.07], [x * 0.67, b + 0.14, z * 0.71], [x, b, z], 22),
        0.088 + rand() * 0.086,
        0.008,
        j % 5 === 0 ? 1 : 0,
        7,
      );
    }
    rings.push([pos[1] - 0.55, 2.13], [pos[1] - 0.55, 2.24]);
  }
  function gospels(start, finish, solo) {
    const joint = [finish[0] - 0.05, finish[1] - 0.47, finish[2] - 0.16];
    sequences.forEach((l, i) => {
      const ids = sequenceIds(l);
      if (i) ids.reverse();
      const list = ids.slice(ids.indexOf('david'));
      const dir = i ? 1 : -1,
        mat = i ? 3 : 4;
      // Two independent textual sequences wind around the same axis.
      // Shared endpoints are literal. Equal heights do not assert contemporaneity.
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
        const v = list[k];
        bud(v, at, mat, solo ? 0.078 : 0.05, featured ? 5 : 0, l.sourceRef.split(':')[0]);
        if (k % 3 === 1) {
          let len = solo ? 0.43 : 0.28;
          let to = [at[0] * (solo ? 1.18 : 1.34) + dir * len, at[1] + 0.14, at[2] + Math.cos(k) * 0.35];
          arch(at, to, mat, 0.026, solo ? 0.42 : 0.43, 0.18);
        }
      }
    });
    branch(run(joint, [0, joint[1] + 0.19, 0.07], [0.04, finish[1] - 0.2, 0.04], finish), 0.05, 0.038, 1);
    bud('joseph_nt', joint, 0, 0.094, solo ? 7 : 0, 'Мф 1 · Лк 3');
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
      // A real fork on the trunk keeps Shem on the route to Abraham.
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
        if (j !== lineage.length - 1 && v !== 'shem') bud(v, fork[v], 1, 0.049);
      });
    });
    // Descendant groups occupy independent azimuths. There is deliberately
    // no marriage-to-parent inference when selecting these branches.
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
        bud(v, end, mat, 0.068, ['cush', 'gomer', 'aram'].includes(v) ? 3 : 0);
      });
    }
    for (const [v, x, z] of [
      ['cain', -2.24, 1.2],
      ['abel', 1.8, 1.63],
    ]) {
      const end = [x, -1.52, z];
      arch(A, end, 5, 0.069, 0.72);
      bud(v, end, 5, 0.078, 4);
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
      bud(v, end, mat, 0.078, 3);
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
      bud(v, to, mat, 0.09, v === 'levi' || v === 'joseph' ? 7 : 2);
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
      arch(P, q, 3, 0.094, 0.61, -0.94);
      bud(v, q, 3, 0.112, 10, interpretation(e) ? 'Толкование' : label(e, v));
    });
    wives.forEach(({ id: v, e }, i) => {
      const q = [(i ? 1 : -1) * 3.25, 0.04, 1.8];
      const tint = v === 'leah' ? 3 : v === 'rachel' ? 2 : 4;
      arch(P, q, tint, 0.063, 0.52);
      bud(v, q, tint, 0.122, 10, label(e, v));
    });
    // In the family view the second parent determines a shared plane.
    // Missing testimony stays in its own group and is never attributed.
    const groups = new Map();
    for (const t of upper) {
      const other = otherParent(id, t);
      if (layer && other !== layer) continue;
      if (!groups.has(other)) groups.set(other, []);
      groups.get(other).push(t);
    }
    const clusters = [...groups].sort(([a], [b]) => layerRank(a) - layerRank(b));
    // In a frontal view, put children over the named parent. Keep the
    // unassigned group on its own axis in the back, above the others.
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
      // A decorative crown at a terminal, with no person markers.
      for (let k = -3; k <= 3; k++) {
        const q = [k * 0.74, 1.1 + Math.cos(k * 0.47), Math.sin(k * 2) * 1.4];
        arch(P, q, 1, 0.057, 0.69);
      }
    }
  }
  return { points, limbs, leaves, rings };
}
// Sweep tapered tubes in a transported frame. Fold leaves down their veins.
// Mesh data is uploaded once per model. The same transform drives the type.
function tessellate(model) {
  const pos = [],
    tri = [],
    tau = Math.PI * 2;
  const plus = (p, n, s) => p.map((x, i) => x + n[i] * s);
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = (v) => {
    let m = Math.hypot(...v) || 1;
    return v.map((x) => x / m);
  };
  function vert(p, n, mat) {
    let ix = pos.length / 7;
    pos.push(...p, ...n, mat);
    return ix;
  }
  function quad(a, b, c, d) {
    tri.push(a, b, c, a, c, d);
  }
  function tube({ arr, width, end, mat, detail: k }) {
    let base = pos.length / 7,
      u;
    for (let i = 0; i < arr.length; i++) {
      const dir = unit(plus(arr[Math.min(arr.length - 1, i + 1)], arr[Math.max(0, i - 1)], -1));
      if (!u) u = Math.abs(dir[2]) < 0.9 ? [0, 0, 1] : [0, 1, 0];
      const v = unit(cross(dir, u));
      u = cross(v, dir);
      let r = end + (width - end) * Math.pow(1 - i / (arr.length - 1), 0.85);
      for (let j = 0; j < k; j++) {
        const a = (tau * j) / k,
          n = u.map((x, q) => x * Math.cos(a) + v[q] * Math.sin(a));
        const at = vert(plus(arr[i], n, r), n, mat);
        if (i) {
          const next = base + i * k + ((j + 1) % k);
          quad(at - k, next - k, next, at);
        }
      }
    }
  }
  for (const l of model.limbs) tube(l);
  for (const [y, r] of model.rings) {
    const arr = Array.from({ length: 145 }, (_, j) => [
      r * Math.cos((tau * j) / 144),
      y,
      r * Math.sin((tau * j) / 144),
    ]);
    tube({ arr, width: 0.01, end: 0.01, mat: 1, detail: 4 });
  }
  for (const { p, delta, a, mat, scale } of model.leaves) {
    const axis = [-Math.sin(a), 0, Math.cos(a)],
      normal = unit(cross(axis, delta));
    const mid = plus(p, delta, 0.42),
      tip = plus(p, delta, 1);
    for (const s of [-1, 1]) {
      const n = unit(plus(normal, axis, s * 0.5));
      const e = plus(plus(mid, axis, s * scale * 0.16), normal, -scale * 0.076);
      quad(
        vert(p, n, mat),
        vert(e, n, mat),
        vert(tip, n, mat),
        vert(plus(mid, normal, scale * 0.039), n, mat),
      );
    }
  }
  for (const { p, size, mat, rank } of model.points) {
    const n = rank ? 16 : 8,
      base = pos.length / 7;
    for (let i = 0; i <= n / 2; i++)
      for (let j = 0; j < n; j++) {
        let lat = (i * tau) / n,
          lon = (j * tau) / n;
        const v = [Math.cos(lon) * Math.sin(lat), Math.cos(lat), Math.sin(lon) * Math.sin(lat)];
        const at = vert(plus(p, v, size), v, rank ? 6 : 1);
        if (i) {
          const next = base + i * n + ((j + 1) % n);
          quad(at - n, next - n, next, at);
        }
      }
  }
  return [new Float32Array(pos), new Uint32Array(tri)];
}
const forestVert = `#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in float kind;
uniform vec4 orbit;
uniform vec4 frame;
out vec3 N;
out vec3 worldPos;
out float metal;
out float depth;
vec3 camera(vec3 p){
 float x=p.x*orbit.x-p.z*orbit.y;
 float z=p.z*orbit.x+p.x*orbit.y;
 return vec3(x,p.y*orbit.z-z*orbit.w,z*orbit.z+p.y*orbit.w);
}
void main(){
 vec3 q=camera(position);
 depth=q.z;
 float d=1.-q.z/23.;
 gl_Position=vec4(q.xy*frame.xy+frame.zw*d,-q.z*.088,d);
 N=camera(normal); worldPos=position; metal=kind;
}`;
const forestFrag = `#version 300 es
precision highp float;
in vec3 N;
in float metal;
in vec3 worldPos;
in float depth;
uniform float night;
out vec4 outColor;
void main(){
 vec3 n=normalize(N);
 if(n.z<0.)n=-n;
 vec3 L=normalize(vec3(-.44,.75,.53));
 vec3 Q=normalize(vec3(.89,.22,-.27));
 float d=dot(n,L);
 float rim=pow(1.-max(n.z,0.),2.3);
 vec3 bronze=vec3(.80,.535,.237);
 vec3 paint=bronze;
 if(metal>.5)paint=vec3(1.,.758,.314);
 if(metal>1.5)paint=vec3(.24,.56,.47);
 if(metal>2.5)paint=vec3(.22,.585,.635);
 if(metal>3.5)paint=vec3(.82,.505,.415);
 if(metal>4.5)paint=vec3(.7,.47,.23);
 if(metal>5.5)paint=vec3(1.,.744,.258);
 float spec=pow(max(0.,dot(n,normalize(vec3(0.,0.,1.)+L))),25.);
 float bounce=pow(max(0.,dot(n,normalize(vec3(0.,0.,1.)+Q))),16.);
 float vein=.94+.059*sin(dot(worldPos,vec3(87.,15.,-12.)));
 vec3 color=paint*vein*(.27+.79*max(0.,d)+.18*max(0.,dot(n,Q)))+vec3(1.,.9,.68)*(spec*.58+bounce*.34)+rim*paint*.41;
 if(metal>5.5)color+=vec3(.3,.21,.03)*night;
 color*=mix(.82,1.,night);
 float fog=smoothstep(.35,5.,-depth);
 color=mix(color,mix(vec3(.95,.91,.79),vec3(.05,.17,.22),night),fog*.63);
 outColor=vec4(color,1.);
}`;
function renderer(el, model, w, h, dark) {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  el.append(canvas);
  const ratio = Math.min(2, Math.max(1.45, devicePixelRatio));
  canvas.width = Math.round(w * ratio);
  canvas.height = Math.round(h * ratio);
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, preserveDrawingBuffer: false });
  if (!gl) {
    const ctx = canvas.getContext('2d');
    ctx.scale(ratio, ratio);
    const palette = ['#ad7230', '#d3a758', '#47896e', '#3d8eaf', '#b7749f', '#ba6932'];
    return {
      draw({ project, scale }) {
        ctx.clearRect(0, 0, w, h);
        const sorted = model.limbs
          .map((l) => ({ ...l, pts: l.arr.map(project) }))
          .sort((a, b) => a.pts[0].z - b.pts[0].z);
        for (const l of sorted) {
          ctx.strokeStyle = palette[l.mat];
          ctx.beginPath();
          for (const v of l.pts) ctx.lineTo(v.x, v.y);
          ctx.lineWidth = Math.max(0.6, l.width * scale);
          ctx.stroke();
        }
        for (const { p, delta, mat } of model.leaves) {
          const a = project(p),
            b = project(p.map((q, i) => q + delta[i]));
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
          const a = project(p);
          ctx.fillStyle = palette[1];
          ctx.beginPath();
          ctx.arc(a.x, a.y, size * scale, 0, Math.PI * 2);
          ctx.fill();
        }
      },
      destroy() {},
    };
  }
  const prog = gl.createProgram();
  function attach(type, source) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, source);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(sh));
    gl.attachShader(prog, sh);
    gl.deleteShader(sh);
  }
  attach(gl.VERTEX_SHADER, forestVert);
  attach(gl.FRAGMENT_SHADER, forestFrag);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);
  gl.enable(gl.DEPTH_TEST);
  const [verts, indices] = tessellate(model);
  const buffers = [gl.ARRAY_BUFFER, gl.ELEMENT_ARRAY_BUFFER].map((target, i) => {
    const b = gl.createBuffer();
    gl.bindBuffer(target, b);
    gl.bufferData(target, i ? indices : verts, gl.STATIC_DRAW);
    return b;
  });
  [3, 3, 1].forEach((size, i) => {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, size, gl.FLOAT, false, 28, i * 12);
  });
  const uniform = (n) => gl.getUniformLocation(prog, n),
    orbit = uniform('orbit'),
    box = uniform('frame');
  gl.uniform1f(uniform('night'), Number(dark));
  return {
    draw({ ca, sa, ct, st, scale, ox, oy }) {
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform4f(orbit, ca, sa, ct, st);
      gl.uniform4f(box, (2 * scale) / w, (2 * scale) / h, (ox * 2) / w - 1, 1 - (oy * 2) / h);
      gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_INT, 0);
    },
    destroy() {
      buffers.forEach((b) => gl.deleteBuffer(b));
      gl.deleteProgram(prog);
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
function sculpture(stage, w, h, id, c, theme) {
  const dark = theme === 'dark',
    model = grove(id, c.chapter, c.layer),
    tiny = w < 620;
  if (c.bare) {
    model.leaves.length = 0;
    // Remove only fine shoots. Genealogy routes, gospel strands and joints are invariant.
    model.limbs = model.limbs.filter((l) => l.width > 0.026 || l.detail === 6);
  }
  stage.replaceChildren();
  // Make the actual object taller in portrait, before meshing or projection.
  if (tiny) {
    const stretch = Math.min(
      2.42,
      Math.max(1, ((c.chapter ? h - 86 : h) / w) * (id ? 1.24 : c.chapter ? 0.89 : 1.31)),
    );
    const touched = new Set();
    function lift(p) {
      if (!touched.has(p)) {
        p[1] *= stretch;
        touched.add(p);
      }
    }
    model.limbs.forEach((l) => l.arr.forEach(lift));
    model.points.forEach((m) => lift(m.p));
    model.leaves.forEach((l) => lift(l.p));
    model.rings.forEach((l) => (l[0] *= stretch));
  }
  const gl = renderer(stage, model, w, h, dark);
  const overlay = document.createElement('div');
  overlay.className = 'callouts';
  stage.append(overlay);

  const sorted = model.points.slice().sort((a, b) => b.rank - a.rank);
  const html = sorted.map((m, i) => {
    const main = m.name === id || anchors.includes(m.name);
    return (
      '<button data-person="' +
      m.name +
      '" class="joint ' +
      (main ? 'primary' : '') +
      '" aria-label="' +
      title(m.name) +
      '" hidden><span>' +
      short(m.name) +
      '</span>' +
      (m.sub ? '<small>' + escapeHTML(m.sub) + '</small>' : '') +
      '</button>'
    );
  });
  overlay.innerHTML = html.join('');
  const nodes = [...overlay.children];
  const guides = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  guides.setAttribute('class', 'chart');
  guides.setAttribute('aria-hidden', 'true');
  overlay.prepend(guides);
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
      '<div class="exhibit"><h3>Выберите ветвь</h3>' +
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
        '<p>Поверните древо или скройте листву. Золотые узлы открывают семьи.</p><button class="branches" data-space="1"><small>От Давида ко Христу</small><span class="copper">Матфей</span><span class="turquoise">Лука</span></button></div>',
    );
  }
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
  function pick(x, y) {
    let key,
      distance = tiny ? 17 : 11;
    for (const item of visible) {
      const d = Math.hypot(x - item.x, y - item.y);
      if (d < distance) {
        distance = d;
        key = item.name;
      }
    }
    return key;
  }
  const stageWidth = w - reserved;
  const oX = reserved + stageWidth / 2;
  function throughLabel({ x, y, bw, bh }, from, to) {
    const radiusX = bw * 0.44,
      radiusY = bh * 0.38;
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
      const depth = z * ca + x * sa,
        qz = depth * ct + y * st;
      const k = scale / (1 - qz / 23);
      return { x: ox + (x * ca - z * sa) * k, y: oy - (y * ct - depth * st) * k, z: qz };
    }
    // At steep inclinations, a rear branch can rise past the top of
    // the viewport. Fit with the very same perspective used by the shader.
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
    const highlights = counter
      ? steps.map((ids) => ids[Math.round(((c.position ?? 1) / 42) * (ids.length - 1))])
      : [];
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
    const blocked = [],
      joints = sorted.map((m) => project(m.p));
    visible = joints.map((p, i) => ({ ...p, name: sorted[i].name })).sort((a, b) => b.z - a.z);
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
          for (let j = 0; j < 24; j++) {
            const a = (j * Math.PI) / 12,
              l = (j % 6 === 0 ? 36 : j % 2 ? 14 : 22) * Math.min(1, usableH / 380),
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
          count >= (tiny ? (id ? 15 : 12) : 19) ||
          (tiny && id && !c.layer && c.z < 1.16 && model.points.length > 13 && m.rank < 9.5) ||
          (!id && !c.chapter && c.z < 1.2 && (usableH < 300 ? !big : !c.bare && m.rank < (tiny ? 8 : 6))))
      ) {
        el.hidden = true;
        continue;
      }
      const bw = Math.max(
        tiny ? 56 : 64,
        book[m.name].name.ru.split(' (')[0].length * (tiny ? 7.8 : big ? 11 : 9.6) + 16,
        m.sub.length * (tiny ? 5.5 : 6.5) + 10,
      );
      const bh = m.sub ? 42 : tiny ? 29 : 34;
      const dir = p.x > ox ? 1 : -1;
      let rect;
      const alongMargin = !id && !c.chapter && w >= 560 && usableH < 300 && c.z < 1.2;
      const gap = alongMargin ? 4.65 * scale : (big ? (tiny ? 16 : 31) : tiny ? 9 : 17) + scale * m.size;
      const left = reserved ? reserved - 12 : 0;
      const side = Math.abs(p.x - ox) < scale * 0.5 ? (i % 2 ? 1 : -1) : dir;
      const center = id === m.name && model.points.length > 4;
      for (const [d, dy] of [
        ...(center ? [[0, 1]] : []),
        [side, 0],
        [-side, 0],
        [side, -1],
        [side, 1],
        [-side, -1],
        [-side, 1],
        [side, -2],
        [side, 2],
        [0, -1],
        [0, 1],
        ...(id
          ? [
              [0, -2],
              [-side, -2],
              [0, 2],
              [side, -3],
              [0, -3],
              [0, 3],
              [-side, 2],
            ]
          : []),
      ]) {
        const x = p.x + (bw * 0.5 + gap) * d;
        const y = (alongMargin ? clamp(p.y, bh / 2 + 2, usableH - bh / 2 - 2) : p.y) + dy * (bh * 0.91);
        if (x - bw / 2 < left || x + bw / 2 > w - 2 || y - bh / 2 < 1 || y + bh / 2 > usableH - 1) continue;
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
              Math.abs(q.x - x) < bw * 0.49 &&
              Math.abs(q.y - y) < bh * 0.45,
          )
        )
          continue;
        const end = { x: x - d * (bw * 0.48 - 3), y: d ? y : y - Math.sign(y - p.y) * bh * 0.49 };
        const candidate = { x, y, bw, bh, from: p, end };
        if (blocked.some((r) => throughLabel(r, p, end) || throughLabel(candidate, r.from, r.end))) continue;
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
  paintNow();
  return {
    paint,
    pick,
    dispose() {
      cancelAnimationFrame(drawId);
      gl.destroy();
    },
  };
}
