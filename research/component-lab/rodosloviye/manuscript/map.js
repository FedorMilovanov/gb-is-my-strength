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
      v + 0.5 * u * (c[k] - a[k] + u * (2 * a[k] - 5 * v + 4 * c[k] - d[k] + u * (3 * (v - c[k]) + d[k] - a[k]))),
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
        shem: [430, 518],
        terah: [526, 423],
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
    ids.forEach((id, i) => mark(id, f(i / a)));
    const steps = Math.max(50, Math.round(a * 6));
    const line = Array.from({ length: steps + 1 }, (_, i) => f(i / steps));
    tracks.push({ ids, line, pen, weight, finish });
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
  common('noah', 'shem', 38, 35, ...(v ? [[201, 637]] : [[397, 516]]));
  common(
    'shem',
    'terah',
    35,
    32,
    ...(v
      ? [
          [206, 590],
          [195, 552],
        ]
      : [
          [470, 491],
          [480, 456],
        ]),
  );
  common('terah', 'abram', 32, 33, ...(v ? [[209, 511]] : [[545, 403]]));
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
            [206, 201],
            [165, 185],
            [150, 144],
            [178, 112],
            [226, 101],
          ]
        : [
            [1000, 177],
            [1059, 127],
            [1088, 82],
            [1160, 64],
            [1221, 91],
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
            [308, 200],
            [360, 177],
            [365, 133],
            [333, 98],
          ]
        : [
            [1069, 263],
            [1112, 319],
            [1201, 333],
            [1329, 292],
            [1362, 239],
            [1350, 184],
          ]),
      pin.joseph_nt,
    ],
    'lk',
    16,
    11,
  );
  path(['joseph_nt', 'jesus'], [pin.joseph_nt, ...(v ? [[282, 45]] : [[1321, 109]]), pin.jesus], 'root', 19, 14);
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
      [431, 642],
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
      [417, 722],
      [498, 735],
      [555, 684],
      [565, 633],
      [353, 771],
    ],
    [
      [343, 735],
      [398, 710],
      [408, 660],
      [366, 624],
      [346, 799],
    ],
  );
  at(
    'gomer magog madai javan tubal_jp meshech tiras',
    [
      [103, 418],
      [135, 349],
      [181, 299],
      [237, 282],
      [295, 290],
      [340, 323],
      [370, 379],
    ],
    [
      [41, 700],
      [24, 664],
      [23, 620],
      [34, 578],
      [51, 547],
      [94, 527],
      [136, 546],
    ],
  );
  at(
    'elam asshur lud_shem aram',
    [
      [554, 597],
      [604, 552],
      [571, 520],
      [531, 503],
    ],
    [
      [240, 591],
      [282, 590],
      [306, 574],
      [269, 548],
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
      [141, 429],
      [47, 407],
      [87, 397],
    ],
  );
  at(
    'leah rachel',
    [
      [678, 264],
      [713, 449],
    ],
    [
      [167, 357],
      [286, 401],
    ],
  );
  at(
    'reuben simeon issachar zebulun',
    [
      [540, 104],
      [606, 79],
      [710, 103],
      [761, 122],
    ],
    [
      [65, 338],
      [75, 307],
      [159, 264],
      [157, 301],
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
      [114, 272],
      [70, 223],
      [65, 153],
      [123, 198],
      [90, 115],
      [33, 105],
      [110, 153],
      [106, 68],
      [147, 45],
    ],
  );
  at(
    'dan naphtali gad asher joseph benjamin',
    [
      [819, 410],
      [869, 467],
      [912, 390],
      [962, 435],
      [646, 545],
      [778, 570],
    ],
    [
      [324, 347],
      [386, 369],
      [327, 299],
      [397, 301],
      [337, 457],
      [390, 404],
    ],
  );
  at(
    'tamar rahab ruth bathsheba mary',
    [
      [830, 347],
      [936, 338],
      [992, 305],
      [1063, 191],
      [1208, 211],
    ],
    [
      [300, 325],
      [188, 294],
      [195, 253],
      [293, 237],
      [349, 55],
    ],
  );

  // Ink can run along the width of a landscape phone without stretching type.
  const stretch = portrait ? 1 : clamp(aspect, 1, 1.66);
  size[0] *= stretch;
  for (const mark of Object.values(P)) {
    mark.p = [mark.p[0] * stretch, mark.p[1]];
    mark.f = mark.p;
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
  const locate = (id, t) => pair(P[id].f, P[id].p, t);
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
  return { P, S, size, locate, tracks, main, stretch, auxiliaries, spans, joins, missingJoins, M, L, v };
}
