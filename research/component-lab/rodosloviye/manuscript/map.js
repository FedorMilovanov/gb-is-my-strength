// Coordinates are editorial. All membership comes from the active book and its two lists.
export const clamp = (n, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n));
export const mix = (a, b, t) => a + (b - a) * t;
export const pair = (a, b, t) => a.map((v, k) => mix(v, b[k], t));
export function ease(t) {
  t = clamp(t);
  return t * t * (3 - 2 * t);
}
export const spread = (z) => ease(Math.log2(z) / 1.52);
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const key = (a, b) => a + '>' + b;
export const stars = ['adam', 'noah', 'abram', 'jacob', 'david', 'jesus'];
export const order =
  'adam noah abram isaac jacob judah levi moses david solomon nathan_prince joseph_nt mary jesus'.split(' ');
const names = (s) => s.split(' ');
function curve(p, t) {
  const n = p.length - 1,
    i = Math.min(n - 1, Math.floor(t * n)),
    u = t * n - i;
  const a = p[Math.max(0, i - 1)],
    b = p[i],
    c = p[i + 1],
    d = p[Math.min(i + 2, n)];
  return b.map(
    (v, k) =>
      v +
      0.5 * u * (c[k] - a[k] + u * (2 * a[k] - 5 * v + 4 * c[k] - d[k] + u * (3 * (v - c[k]) + d[k] - a[k]))),
  );
}
function sample(p, n = 200) {
  const pts = [],
    lens = [0];
  for (let i = 0; i <= n; i++) {
    pts.push(curve(p, i / n));
    if (i) lens.push(lens[i - 1] + dist(pts[i], pts[i - 1]));
  }
  return (t) => {
    const x = t * lens[n];
    let i = 1;
    while (i < n && lens[i] < x) i++;
    return pair(pts[i - 1], pts[i], (x - lens[i - 1]) / (lens[i] - lens[i - 1] || 1));
  };
}
export function cartography(d, portrait, aspect = 1) {
  const { book: B, edges: E, sequences: seq } = d;
  const M = seq.find((s) => s.id === 'matthew').occurrences.map((t) => t.sourcePersonId);
  const L = seq
    .find((s) => s.id === 'luke')
    .occurrences.map((t) => t.sourcePersonId)
    .reverse();
  const S = Object.keys(B),
    size = portrait ? [460, 900] : [1440, 820],
    P = {},
    tracks = [],
    joins = new Set(),
    links = new Map(E.map((e) => [key(e.from, e.to), e]));
  const mark = (id, p, f) => {
    if (!B[id]) return;
    P[id] = { id, p, f: f || p };
  };
  function place(ids, coordinates) {
    names(ids).forEach((id, j) => mark(id, coordinates[j]));
  }
  const v = portrait;
  // The trunk is a reading order, not a series of inferred fathers. The two
  // textual adjacencies missing in the graph are handled as such in the reader.
  const pin = v
    ? {
        adam: [148, 811],
        noah: [192, 658],
        shem: [198, 614],
        terah: [219, 524],
        abram: [210, 478],
        isaac: [225, 432],
        jacob: [229, 373],
        judah: [241, 325],
        david: [251, 230],
        joseph_nt: [281, 63],
        jesus: [290, 26],
      }
    : {
        adam: [151, 676],
        noah: [369, 534],
        shem: [426, 514],
        terah: [526, 424],
        abram: [578, 395],
        isaac: [651, 370],
        jacob: [735, 337],
        judah: [800, 287],
        david: [987, 228],
        joseph_nt: [1295, 128],
        jesus: [1351, 65],
      };
  function path(ids, pts, pen, weight, finish = weight) {
    const f = sample(pts),
      a = ids.length - 1;
    // Give each son of David the first clear span on his own branch.
    // As the page opens, move *all* names monotonically along the original
    // curve. The camera, highlights and hit targets share the same parameter.
    const fork = pen !== 'root';
    const first = fork ? (v ? (pen === 'mt' ? 0.363 : 0.449) : 0.261) : 1 / a;
    const at = (i, t) => (i === 0 ? 0 : mix(first + ((1 - first) * (i - 1)) / Math.max(1, a - 1), i / a, t));
    ids.forEach((id, i) => {
      mark(id, f(i / a), f(at(i, 0)));
      if (fork && i && i < a)
        P[id].slide = (t) => {
          const [x, y] = f(at(i, t));
          return [x * stretch, y];
        };
    });
    const length = pts.slice(1).reduce((n, p, i) => n + dist(pts[i], p), 0);
    const steps = Math.max(24, Math.ceil(length / 1.82), a * 5);
    const line = Array.from({ length: steps + 1 }, (_, i) => f(i / steps));
    tracks.push({ ids, line, pen, weight, finish, at });
    for (let i = 0; i < a; i++) joins.add(key(ids[i], ids[i + 1]));
  }
  const common = (a, b, w, fin, ...p) =>
    path(L.slice(L.indexOf(a), L.indexOf(b) + 1), [pin[a], ...p, pin[b]], 'root', w, fin);
  common(
    'adam',
    'noah',
    51,
    38,
    ...(v
      ? [
          [169, 770],
          [160, 730],
          [190, 686],
        ]
      : [
          [208, 610],
          [287, 580],
          [312, 550],
        ]),
  );
  common('noah', 'shem', 38, 35, ...(v ? [[191, 637]] : [[401, 525]]));
  common(
    'shem',
    'terah',
    35,
    32,
    ...(v
      ? [
          [205, 590],
          [201, 552],
        ]
      : [
          [464, 486],
          [484, 451],
        ]),
  );
  common('terah', 'abram', 32, 33, ...(v ? [[220, 503]] : [[551, 406]]));
  common('abram', 'isaac', 33, 29, ...(v ? [[224, 456]] : [[613, 372]]));
  common('isaac', 'jacob', 29, 28, ...(v ? [[217, 401]] : [[700, 365]]));
  common('jacob', 'judah', 28, 25, ...(v ? [[225, 349]] : [[762, 305]]));
  common(
    'judah',
    'david',
    25,
    24,
    ...(v
      ? [
          [258, 290],
          [238, 255],
        ]
      : [
          [841, 256],
          [918, 254],
        ]),
  );
  path(
    M.slice(M.indexOf('david'), -1),
    [
      pin.david,
      ...(v
        ? [
            [197, 196],
            [155, 174],
            [141, 147],
            [182, 135],
            [211, 99],
          ]
        : [
            [1010, 166],
            [1078, 127],
            [1128, 68],
            [1195, 74],
            [1239, 119],
          ]),
      pin.joseph_nt,
    ],
    'mt',
    18,
    12,
  );
  path(
    L.slice(L.indexOf('david'), -1),
    [
      pin.david,
      ...(v
        ? [
            [310, 199],
            [356, 167],
            [357, 127],
            [312, 91],
          ]
        : [
            [1069, 288],
            [1164, 297],
            [1219, 224],
            [1258, 205],
            [1281, 178],
            [1287, 151],
          ]),
      pin.joseph_nt,
    ],
    'lk',
    16,
    11,
  );
  path(
    ['joseph_nt', 'jesus'],
    [pin.joseph_nt, ...(v ? [[282, 45]] : [[1321, 109]]), pin.jesus],
    'root',
    19,
    14,
  );
  const at = (s, t, u) => place(s, v ? u : t);
  at(
    'eve cain abel',
    [
      [100, 610],
      [43, 572],
      [64, 509],
    ],
    [
      [89, 788],
      [39, 780],
      [59, 735],
    ],
  );
  at(
    'ham japheth',
    [
      [444, 651],
      [272, 421],
    ],
    [
      [300, 681],
      [109, 636],
    ],
  );
  at(
    'cush mizraim put canaan nimrod',
    [
      [415, 722],
      [546, 777],
      [632, 740],
      [648, 651],
      [353, 771],
    ],
    [
      [310, 737],
      [415, 708],
      [399, 642],
      [366, 624],
      [346, 799],
    ],
  );
  at(
    'gomer magog madai javan tubal_jp meshech tiras',
    [
      [53, 405],
      [148, 359],
      [95, 254],
      [169, 282],
      [299, 251],
      [376, 301],
      [386, 404],
    ],
    [
      [24, 694],
      [42, 653],
      [8, 598],
      [58, 592],
      [40, 531],
      [88, 541],
      [128, 532],
    ],
  );
  at(
    'elam asshur lud_shem aram',
    [
      [563, 610],
      [667, 630],
      [611, 531],
      [531, 503],
    ],
    [
      [260, 599],
      [343, 583],
      [391, 524],
      [287, 544],
    ],
  );
  at(
    'sarah nahor_haran bethuel rebekah esau laban',
    [
      [571, 324],
      [440, 331],
      [430, 265],
      [540, 260],
      [525, 172],
      [482, 193],
    ],
    [
      [163, 476],
      [126, 497],
      [76, 458],
      [140, 424],
      [47, 407],
      [87, 397],
    ],
  );
  at(
    'leah rachel',
    [
      [672, 286],
      [812, 396],
    ],
    [
      [153, 383],
      [307, 385],
    ],
  );
  at(
    'reuben simeon issachar zebulun',
    [
      [580, 218],
      [610, 181],
      [692, 153],
      [746, 118],
    ],
    [
      [145, 343],
      [141, 309],
      [153, 241],
      [175, 207],
    ],
  );
  at(
    'levi kohath amram jochebed aaron moses miriam eleazar phinehas',
    [
      [655, 130],
      [752, 55],
      [861, 80],
      [791, 162],
      [901, 113],
      [904, 37],
      [876, 192],
      [945, 93],
      [970, 50],
    ],
    [
      [134, 275],
      [42, 225],
      [41, 153],
      [78, 201],
      [90, 115],
      [33, 105],
      [86, 155],
      [106, 68],
      [147, 45],
    ],
  );
  at(
    'dan naphtali gad asher joseph benjamin',
    [
      [858, 358],
      [915, 392],
      [938, 455],
      [880, 507],
      [716, 512],
      [802, 485],
    ],
    [
      [306, 226],
      [319, 263],
      [316, 343],
      [313, 303],
      [307, 421],
      [317, 466],
    ],
  );
  at(
    'tamar rahab ruth bathsheba mary',
    [
      [830, 347],
      [936, 338],
      [992, 305],
      [1070, 213],
      [1155, 186],
    ],
    [
      [270, 328],
      [188, 294],
      [195, 253],
      [288, 254],
      [349, 55],
    ],
  );

  // Ink can run along the width of a landscape phone without stretching type.
  const stretch = portrait ? 1 : clamp(aspect, 1, 1.66);
  size[0] *= stretch;
  for (const mark of Object.values(P)) {
    mark.p = [mark.p[0] * stretch, mark.p[1]];
    mark.f = [mark.f[0] * stretch, mark.f[1]];
  }
  for (const r of tracks) r.line = r.line.map(([x, y]) => [x * stretch, y]);
  const missing = S.filter((id) => !P[id]);
  if (missing.length) throw Error('Missing layout: ' + missing.join(','));
  const grow = (id, focus, t) => {
    if (P[id] && P[focus]) P[id].f = pair(P[id].p, P[focus].p, t);
  };
  const main = new Set([...M, ...L]);
  for (const id of S)
    if (!main.has(id)) {
      const par = B[id].father;
      if (par && P[par]) grow(id, par, id === 'moses' ? 0.095 : 0.18);
    }
  // A shared world space. A visible junction moves along with the connecting
  // geometry as the small families occupy their preallocated areas.
  const locate = (id, t) => (P[id].slide ? P[id].slide(t) : pair(P[id].f, P[id].p, t));
  const auxiliaries = [];
  for (const e of E) {
    const a = e.from,
      b = e.to,
      k = key(a, b);
    if (joins.has(k)) continue;
    const qualified = d.conflict(e) || e.evidence.assertion === 'editorial-harmonization';
    const companion = e.kind === 'spouse',
      mother = e.role === 'mother';
    const faint = qualified || companion || mother || (main.has(a) && main.has(b));
    auxiliaries.push({ e, a, b, k, faint, qualified, companion, mother });
  }
  const missingJoins = [...joins].filter((k) => !links.has(k));
  if (missingJoins.some((k) => !['heli_lk>joseph_nt', 'cainan_2>shelah'].includes(k)))
    throw Error('Unknown text-only link');
  if (auxiliaries.length + joins.size - missingJoins.length !== E.length) throw Error('Relation coverage');
  const parts = stars.slice(1).map((id, i) => {
    const list = i < 2 ? L : M;
    return list.slice(list.indexOf(stars[i]), list.indexOf(id) + 1);
  });
  parts.push(L.slice(L.indexOf('david')));
  const spans = parts.map((ids, i) => ({
    ids,
    ref: i === 0 || i === 1 || i === 5 ? 'Лк 3' : 'Мф 1',
    from: ids[0],
    to: ids.at(-1),
  }));
  const parent = new Map(S.map((id) => [id, B[id].father]));
  return {
    P,
    S,
    size,
    locate,
    tracks,
    parent,
    main,
    stretch,
    auxiliaries,
    spans,
    joins,
    links,
    missingJoins,
    M,
    L,
    v,
  };
}
