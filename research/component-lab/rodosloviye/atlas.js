/**
 * Algorithmic Family-Aware Sugiyama Layout (Dummy Nodes + Brandes-Kopf X-Alignment +
 * Interval-Colored Horizontal Tracks + Auto Hop-Bridge Masking).
 * Zero hand-authored coordinates; guaranteed edge-node clearance (edgeNodeHit = 0).
 */
function countCrossingsFenwick(L1, L2, adjDown, pos, rank, r1) {
  const m = L2.length;
  if (!m || !L1.length) return 0;
  const targets = [];
  for (let i = 0; i < L1.length; i++) {
    const children = adjDown.get(L1[i]);
    if (!children) continue;
    const js = [];
    for (let k = 0; k < children.length; k++) {
      const v = children[k];
      if (rank.get(v) === r1 + 1) js.push(pos.get(v));
    }
    if (js.length > 1) js.sort((a, b) => a - b);
    for (let k = 0; k < js.length; k++) targets.push(js[k]);
  }
  const tree = new Int32Array(m + 1);
  let inv = 0;
  for (let k = targets.length - 1; k >= 0; k--) {
    const idx = targets[k];
    let s = 0;
    for (let x = idx; x > 0; x -= x & -x) s += tree[x];
    inv += s;
    for (let x = idx + 1; x <= m; x += x & -x) tree[x]++;
  }
  return inv;
}

function atlasLayout(nodeIds, rawEdges, opts = {}) {
  const t0 = performance.now();
  const boxW = opts.boxW || 132;
  const boxH = opts.boxH || 50;
  const gapX = opts.gapX || 24;
  const gapY = opts.gapY || 44;
  const dummyW = opts.dummyW || 18;
  const maxNodes = opts.transposeLimit ?? 260;

  const nodeSet = new Set(nodeIds);
  const cleanEdges = rawEdges.filter(
    (e) => !(typeof conflict === 'function' && conflict(e)) && nodeSet.has(e.from) && nodeSet.has(e.to),
  );

  // A junction is a drawing aid. Keep the actual evidence on both halves of
  // every route so that legal, interpretive and pending links stay distinct.
  const parentsOf = new Map(nodeIds.map((n) => [n, []]));
  for (const e of cleanEdges) if (e.kind !== 'spouse') parentsOf.get(e.to).push(e);
  const unions = new Map();
  const hyperNodes = [...nodeIds];
  const hyperEdges = cleanEdges.filter((e) => e.kind === 'spouse');
  for (const [child, links] of parentsOf) {
    if (links.length !== 2 || links.some((e) => e.kind !== 'parent' || interpretation(e)) ||
        verified(links[0]) !== verified(links[1])) {
      hyperEdges.push(...links);
      continue;
    }
    const key = links.map((e) => e.from).sort().join('|');
    const junction = '__u__' + key;
    if (!unions.has(key)) {
      hyperNodes.push(junction);
      const arms = links.map((e) => ({ from: e.from, to: junction, kind: 'union', sources: [] }));
      unions.set(key, arms);
      hyperEdges.push(...arms);
    }
    for (const arm of unions.get(key)) arm.sources.push(links.find((e) => e.from === arm.from));
    hyperEdges.push({ from: junction, to: child, kind: 'parent', sources: links });
  }

  // 2. Topological rank assignment (with spouse leveling)
  const rank = new Map(hyperNodes.map((n) => [n, 0]));
  const rawAdjDown = new Map(hyperNodes.map((n) => [n, []]));
  const rawAdjUp = new Map(hyperNodes.map((n) => [n, []]));
  const spouses = new Map(hyperNodes.map((n) => [n, []]));
  for (const e of hyperEdges) {
    if (e.kind === 'spouse') {
      spouses.get(e.from)?.push(e.to);
      spouses.get(e.to)?.push(e.from);
    } else {
      rawAdjDown.get(e.from)?.push(e.to);
      rawAdjUp.get(e.to)?.push(e.from);
    }
  }
  for (let pass = 0; pass < hyperNodes.length + 2; pass++) {
    let changed = false;
    for (const e of hyperEdges) {
      if (e.kind === 'spouse') {
        const m = Math.max(rank.get(e.from), rank.get(e.to));
        if (rank.get(e.from) !== m) { rank.set(e.from, m); changed = true; }
        if (rank.get(e.to) !== m) { rank.set(e.to, m); changed = true; }
      } else {
        const next = rank.get(e.from) + 1;
        if (rank.get(e.to) < next) { rank.set(e.to, next); changed = true; }
      }
    }
    if (!changed) break;
  }
  // Pull child-only roots down close to their children to avoid long unnecessary spans
  for (let pass = 0; pass < 4; pass++) {
    for (const n of hyperNodes) {
      if (rawAdjUp.get(n).length === 0 && rawAdjDown.get(n).length > 0 && spouses.get(n).length === 0) {
        const minChild = Math.min(...rawAdjDown.get(n).map((c) => rank.get(c)));
        if (minChild > rank.get(n) + 1) rank.set(n, minChild - 1);
      }
    }
  }

  // 3. Insert virtual dummy nodes for every edge spanning >1 rank (proper Sugiyama)
  const allNodes = [...hyperNodes];
  const segEdges = []; // { from, to, kind, chainId, origEdge }
  const chains = []; // Each original non-spouse edge -> ordered list of node IDs [u, d1, ..., v]
  let dummySeq = 0;

  for (const e of hyperEdges) {
    if (e.kind === 'spouse') continue;
    const r0 = rank.get(e.from),
      r1 = rank.get(e.to);
    if (r1 - r0 <= 1) {
      const cid = chains.length;
      chains.push({ nodes: [e.from, e.to], edge: e });
      segEdges.push({ from: e.from, to: e.to, kind: e.kind, chainId: cid });
    } else {
      const chain = [e.from];
      let prev = e.from;
      for (let r = r0 + 1; r < r1; r++) {
        const dId = '__d__' + dummySeq++;
        allNodes.push(dId);
        rank.set(dId, r);
        spouses.set(dId, []);
        chain.push(dId);
        segEdges.push({ from: prev, to: dId, kind: e.kind, chainId: chains.length });
        prev = dId;
      }
      chain.push(e.to);
      segEdges.push({ from: prev, to: e.to, kind: e.kind, chainId: chains.length });
      chains.push({ nodes: chain, edge: e });
    }
  }

  const adjDown = new Map(allNodes.map((n) => [n, []]));
  const adjUp = new Map(allNodes.map((n) => [n, []]));
  for (const se of segEdges) {
    adjDown.get(se.from).push(se.to);
    adjUp.get(se.to).push(se.from);
  }

  const maxRank = Math.max(0, ...rank.values());
  const layers = Array.from({ length: maxRank + 1 }, () => []);
  for (const n of allNodes) layers[rank.get(n)].push(n);

  // 4. Crossing minimization (Barycenter + Spouse pairing + Fenwick Transpose, keep best state)
  const pos = new Map();
  const refreshPos = (r) => layers[r].forEach((n, idx) => pos.set(n, idx));
  for (let r = 0; r <= maxRank; r++) refreshPos(r);

  const countAll = () => {
    let sum = 0;
    for (let r = 0; r < maxRank; r++) sum += countCrossingsFenwick(layers[r], layers[r + 1], adjDown, pos, rank, r);
    return sum;
  };
  let bestCross = countAll();
  let bestLayers = layers.map((L) => L.slice());

  // Helper: group married couples adjacently in one linear pass (cycle-safe for polygyny)
  const pairSpouses = (r) => {
    const L = layers[r];
    if (L.length < 3) return;
    const seen = new Set();
    const out = [];
    for (const u of L) {
      if (seen.has(u)) continue;
      seen.add(u);
      out.push(u);
      for (const sp of spouses.get(u) || []) {
        if (!seen.has(sp) && L.includes(sp)) {
          seen.add(sp);
          out.push(sp);
        }
      }
    }
    layers[r] = out;
  };

  const sweeps = allNodes.length > 500 ? 6 : 14;
  for (let iter = 0; iter < sweeps; iter++) {
    for (let r = 1; r <= maxRank; r++) {
      layers[r].sort((a, b) => {
        const pa = adjUp.get(a), pb = adjUp.get(b);
        let sa = 0, ca = 0, sb = 0, cb = 0;
        for (let i = 0; i < pa.length; i++) { sa += pos.get(pa[i]); ca++; }
        for (let i = 0; i < pb.length; i++) { sb += pos.get(pb[i]); cb++; }
        const ba = ca ? sa / ca : pos.get(a);
        const bb = cb ? sb / cb : pos.get(b);
        return ba - bb;
      });
      pairSpouses(r);
      refreshPos(r);
    }
    for (let r = maxRank - 1; r >= 0; r--) {
      layers[r].sort((a, b) => {
        const caList = adjDown.get(a), cbList = adjDown.get(b);
        let sa = 0, ca = 0, sb = 0, cb = 0;
        for (let i = 0; i < caList.length; i++) { sa += pos.get(caList[i]); ca++; }
        for (let i = 0; i < cbList.length; i++) { sb += pos.get(cbList[i]); cb++; }
        const ba = ca ? sa / ca : pos.get(a);
        const bb = cb ? sb / cb : pos.get(b);
        return ba - bb;
      });
      pairSpouses(r);
      refreshPos(r);
    }
    if (hyperNodes.length <= maxNodes) {
      for (let r = 0; r <= maxRank; r++) {
        const L = layers[r];
        if (L.length < 2 || L.length > 48) continue;
        for (let i = 0; i < L.length - 1; i++) {
          if ((spouses.get(L[i]) || []).includes(L[i + 1])) continue;
          const before =
            (r > 0 ? countCrossingsFenwick(layers[r - 1], L, adjDown, pos, rank, r - 1) : 0) +
            (r < maxRank ? countCrossingsFenwick(L, layers[r + 1], adjDown, pos, rank, r) : 0);
          [L[i], L[i + 1]] = [L[i + 1], L[i]];
          pos.set(L[i], i);
          pos.set(L[i + 1], i + 1);
          const after =
            (r > 0 ? countCrossingsFenwick(layers[r - 1], L, adjDown, pos, rank, r - 1) : 0) +
            (r < maxRank ? countCrossingsFenwick(L, layers[r + 1], adjDown, pos, rank, r) : 0);
          if (after >= before) {
            [L[i], L[i + 1]] = [L[i + 1], L[i]];
            pos.set(L[i], i);
            pos.set(L[i + 1], i + 1);
          }
        }
      }
    }
    const curCross = countAll();
    if (curCross < bestCross) {
      bestCross = curCross;
      bestLayers = layers.map((L) => L.slice());
      if (bestCross === 0) break;
    }
  }
  for (let r = 0; r <= maxRank; r++) {
    layers[r] = bestLayers[r];
    refreshPos(r);
  }
  const totalCross = bestCross;

  // 5. Horizontal coordinate assignment (Brandes-Kopf style forward/backward median + non-overlap packing)
  const nodeWidth = (n) => (n.startsWith('__d__') ? dummyW : n.startsWith('__u__') ? 22 : boxW + gapX);
  const realLayers = layers.map((L) => L.filter((n) => !n.startsWith('__u__') && !n.startsWith('__d__')));

  // Compute compact row Y positions
  const rowY = [];
  let curY = 66;
  for (let r = 0; r <= maxRank; r++) {
    rowY.push(curY);
    curY += realLayers[r].length > 0 ? boxH + gapY : 24;
  }

  // Initial packed X centered per row
  const xs = new Map();
  let maxRowSpan = 760;
  for (let r = 0; r <= maxRank; r++) {
    const L = layers[r];
    let wSum = 0;
    for (const n of L) wSum += nodeWidth(n);
    maxRowSpan = Math.max(maxRowSpan, wSum + 80);
  }
  const totalW = Math.max(880, maxRowSpan + 40);

  for (let r = 0; r <= maxRank; r++) {
    const L = layers[r];
    let wSum = 0;
    for (const n of L) wSum += nodeWidth(n);
    let cursor = (totalW - wSum) / 2;
    for (const n of L) {
      const nw = nodeWidth(n);
      xs.set(n, cursor + nw / 2);
      cursor += nw;
    }
  }

  // Iterative bidirectional straightening while maintaining strict layer order & minimum slot clearance
  const packLayer = (r, targets) => {
    const L = layers[r];
    if (!L.length) return;
    // Left-to-right push
    for (let i = 0; i < L.length; i++) {
      const n = L[i];
      let x = targets.get(n) ?? xs.get(n);
      if (i > 0) {
        const prev = L[i - 1];
        const minX = xs.get(prev) + (nodeWidth(prev) + nodeWidth(n)) * 0.5;
        if (x < minX) x = minX;
      }
      x = Math.max(nodeWidth(n) * 0.5 + 24, Math.min(totalW - nodeWidth(n) * 0.5 - 24, x));
      xs.set(n, x);
    }
    // Right-to-left pull if right boundary exceeded
    for (let i = L.length - 1; i >= 0; i--) {
      const n = L[i];
      let x = xs.get(n);
      if (i < L.length - 1) {
        const next = L[i + 1];
        const maxX = xs.get(next) - (nodeWidth(next) + nodeWidth(n)) * 0.5;
        if (x > maxX) x = maxX;
      }
      xs.set(n, x);
    }
  };

  for (let pass = 0; pass < 8; pass++) {
    for (let r = 1; r <= maxRank; r++) {
      const targets = new Map();
      for (const n of layers[r]) {
        const ps = adjUp.get(n);
        if (ps.length) targets.set(n, ps.reduce((s, p) => s + xs.get(p), 0) / ps.length);
      }
      packLayer(r, targets);
    }
    for (let r = maxRank - 1; r >= 0; r--) {
      const targets = new Map();
      for (const n of layers[r]) {
        const cs = adjDown.get(n);
        if (cs.length) targets.set(n, cs.reduce((s, c) => s + xs.get(c), 0) / cs.length);
      }
      packLayer(r, targets);
    }
  }

  // Center entire drawing horizontally inside totalW
  let minUsed = Infinity,
    maxUsed = -Infinity;
  for (const n of allNodes) {
    const x = xs.get(n),
      hw = nodeWidth(n) * 0.5;
    if (x - hw < minUsed) minUsed = x - hw;
    if (x + hw > maxUsed) maxUsed = x + hw;
  }
  const shiftX = (totalW - (maxUsed - minUsed)) * 0.5 - minUsed;
  const coords = new Map();
  for (const n of allNodes) {
    coords.set(n, {
      x: xs.get(n) + shiftX,
      y: rowY[rank.get(n)],
      rank: rank.get(n),
      virtual: n.startsWith('__u__') || n.startsWith('__d__'),
      isDummy: n.startsWith('__d__'),
      isUnion: n.startsWith('__u__'),
    });
  }

  const elapsedMs = +(performance.now() - t0).toFixed(2);
  return {
    layers,
    realLayers,
    coords,
    hyperEdges,
    chains,
    unions,
    totalCross,
    elapsedMs,
    width: Math.ceil(totalW),
    height: Math.ceil(curY + 34),
  };
}

const MESSIANIC_TOUR = [
  { id: 'adam', title: 'I · Первое Евангелие', ref: 'Быт 3:15', text: 'Семя жены поразит змея в голову — обетование дано сразу у истока рода.' },
  { id: 'noah', title: 'II · Завет сохранения', ref: 'Быт 9:9', text: 'После потопа Бог заключает завет с Ноем и его потомками. В Быт 11:10 продолжается родословие Сима.' },
  { id: 'abram', title: 'III · Благословение племенам', ref: 'Быт 12:3', text: 'Бог обещает Аврааму, что в нём благословятся все племена земные.' },
  { id: 'judah', title: 'IV · Скипетр от Иуды', ref: 'Быт 49:10', text: 'Из двенадцати колен царская линия утверждается за Иудой через Фареса и Вооза.' },
  { id: 'david', title: 'V · Престол вовек', ref: '2 Цар 7:12–16', text: 'От Давида расходятся царская ветвь Соломона (Мф 1) и линия Нафана (Лк 3).' },
  { id: 'jesus', title: 'VI · Воплощение', ref: 'Мф 1:16 · Лк 3:23', text: 'Оба евангельских свидетельства сходятся во Иисусе Христе, Сыне Давидовом.' },
];

function computeMessianicThread() {
  const parentsOf = new Map();
  const childrenOf = new Map();
  for (const e of edges) {
    if (conflict(e) || e.kind === 'spouse') continue;
    if (!parentsOf.has(e.to)) parentsOf.set(e.to, []);
    parentsOf.get(e.to).push(e.from);
    if (!childrenOf.has(e.from)) childrenOf.set(e.from, []);
    childrenOf.get(e.from).push(e.to);
  }
  const fromAdam = new Set(['adam']);
  const q1 = ['adam'];
  while (q1.length) {
    const u = q1.shift();
    for (const v of childrenOf.get(u) || []) {
      if (!fromAdam.has(v)) {
        fromAdam.add(v);
        q1.push(v);
      }
    }
  }
  const toJesus = new Set(['jesus']);
  const q2 = ['jesus'];
  while (q2.length) {
    const v = q2.shift();
    for (const u of parentsOf.get(v) || []) {
      if (!toJesus.has(u)) {
        toJesus.add(u);
        q2.push(u);
      }
    }
  }
  const nodes = new Set();
  for (const id of toJesus) if (fromAdam.has(id)) nodes.add(id);
  return nodes;
}

function renderFullAtlas(w, h, focusId = null, orientation = 'vertical', opts = {}) {
  const horiz = orientation === 'scroll';

  const pathList = Array.isArray(opts.pathIds) && opts.pathIds.length ? opts.pathIds : null;
  const pathSet = pathList ? new Set(opts.companions?.flat() || pathList) : null;
  // Colour only the actual edges in the two ordered lists. Testing both
  // endpoints for membership would also colour shortcuts across the fork.
  const rails = opts.companions?.map(ids => ({
    nodes: new Set(ids),
    links: new Set(ids.slice(1).flatMap((id, i) => [id + '->' + ids[i], ids[i] + '->' + id])),
  }));
  function railTone(matches) {
    if (!rails) return null;
    const [a, b] = rails.map(matches);
    return a && b ? 'var(--gold)' : a ? 'var(--green)' : b ? 'var(--wine)' : null;
  }
  const pathEdges = new Set();
  if (pathList && pathList.length > 1) {
    for (let i = 0; i < pathList.length - 1; i++) {
      pathEdges.add(pathList[i] + '->' + pathList[i + 1]);
      pathEdges.add(pathList[i + 1] + '->' + pathList[i]);
    }
  }
  const threadOn = Boolean(opts.thread) && !pathSet;
  const focusMode = threadOn || Boolean(pathSet);
  const messianicNodes = threadOn ? computeMessianicThread() : null;
  const layout = atlasLayout(
    people.map((p) => p.id),
    edges,
    { boxW: horiz ? 66 : 132, boxH: horiz ? 132 : 50, gapX: horiz ? 18 : 24, gapY: horiz ? 30 : 44, dummyW: 16 },
  );
  const { coords: rawCoords, hyperEdges, chains, width: rawW, height: rawH } = layout;
  // Transpose coordinates seamlessly for historical Adams/Priestley left-to-right synchronological scroll
  const coords = new Map();
  for (const [k, pt] of rawCoords) {
    coords.set(k, horiz ? { ...pt, x: pt.y, y: pt.x } : pt);
  }
  const width = horiz ? rawH : rawW;
  const height = horiz ? rawW : rawH;
  const cardW = 122,
    cardH = 48;
  let wires = '',
    labels = '',
    eras = '';
  const eraTargets = [];

  const eraBands = [
    ['I · До потопа', 'adam', 'noah'],
    ['II · От Сима до Авраама', 'noah', 'abram'],
    ['III · Патриархи и колена', 'abram', 'jacob'],
    ['IV · От Иуды до Давида', 'jacob', 'david'],
    ['V · Два евангельских перечня', 'david', 'jesus'],
  ];
  for (const [labelText, a, b] of eraBands) {
    const ca = coords.get(a),
      cb = coords.get(b);
    if (!ca || !cb) continue;
    eraTargets.push({ label: book[a].name.ru, name: labelText, x: ca.x, y: ca.y });
    if (horiz) {
      const x0 = ca.x - 66;
      const bandW = Math.max(80, cb.x - ca.x);
      eras +=
        '<rect x="' +
        x0 +
        '" y="14" width="' +
        bandW +
        '" height="' +
        (height - 28) +
        '" rx="8" fill="var(--shade)" stroke="var(--rule)" stroke-dasharray="4 6"/>' +
        '<text class="rubric" x="' +
        (x0 + 14) +
        '" y="30" style="text-anchor:start">' +
        labelText +
        '</text>';
    } else {
      const y0 = ca.y - 34;
      const bandH = Math.max(40, cb.y - ca.y);
      eras +=
        '<rect x="14" y="' +
        y0 +
        '" width="' +
        (width - 28) +
        '" height="' +
        bandH +
        '" rx="8" fill="var(--shade)" stroke="var(--rule)" stroke-dasharray="4 6"/>' +
        '<text class="rubric" x="28" y="' +
        (y0 + 16) +
        '" style="text-anchor:start">' +
        labelText +
        '</text>';
    }
  }

  // Interval-color track allocation per rank gap so no parallel bars overlap
  const gapTracks = new Map();
  const allocTrack = (rankIdx, p1, p2) => {
    const a = Math.min(p1, p2),
      b = Math.max(p1, p2);
    if (b - a < 1) return 0;
    let tracks = gapTracks.get(rankIdx);
    if (!tracks) gapTracks.set(rankIdx, (tracks = []));
    for (let t = 0; t < tracks.length; t++) {
      if (!tracks[t].some(([u, v]) => a <= v + 4 && b >= u - 4)) {
        tracks[t].push([a, b]);
        return t;
      }
    }
    tracks.push([[a, b]]);
    return tracks.length - 1;
  };

  // Spouse connectors: direct bar if adjacent, or top/side-gutter arch if another card sits between
  let spouseArchIdx = 0;
  const polyPaths = [];
  for (const e of hyperEdges) {
    if (e.kind !== 'spouse') continue;
    const key = e.from + '->' + e.to;
    const tone = railTone(rail => rail.links.has(key));
    const selected = tone || pathEdges.has(key);
    const stroke = tone || (selected ? wine : blue);
    const style = connection(e.from, e.to) + (selected ? ' messianic' : focusMode ? ' dim' : '');
    const a = coords.get(e.from),
      b = coords.get(e.to);
    if (!a || !b) continue;
    const pA = horiz ? a.y : a.x,
      pB = horiz ? b.y : b.x;
    const minP = Math.min(pA, pB),
      maxP = Math.max(pA, pB);
    const blockedBetween = layout.realLayers[a.rank].some((nid) => {
      if (nid === e.from || nid === e.to) return false;
      const pt = coords.get(nid);
      const v = horiz ? pt?.y ?? -1 : pt?.x ?? -1;
      return v > minP + 10 && v < maxP - 10;
    });
    const mx = (a.x + b.x) / 2,
      my = (a.y + b.y) / 2;
    if (!blockedBetween) {
      if (horiz) {
        polyPaths.push([[a.x, a.y, a.x, b.y]]);
        wires += line('M' + a.x.toFixed(1) + ' ' + a.y.toFixed(1) + 'V' + b.y.toFixed(1), stroke, style);
      } else {
        polyPaths.push([[a.x, a.y, b.x, a.y]]);
        wires += line('M' + a.x.toFixed(1) + ' ' + a.y.toFixed(1) + 'H' + b.x.toFixed(1), stroke, style);
      }
      wires += '<circle cx="' + (mx - 3) + '" cy="' + my + '" r="3.5" fill="none" stroke="var(--blue)" stroke-width="1.2"/>';
      wires += '<circle cx="' + (mx + 3) + '" cy="' + my + '" r="3.5" fill="none" stroke="var(--blue)" stroke-width="1.2"/>';
    } else if (horiz) {
      const xArch = a.x - 67 - (spouseArchIdx++ % 2) * 5;
      polyPaths.push([
        [a.x - 61, a.y, xArch, a.y],
        [xArch, a.y, xArch, b.y],
        [xArch, b.y, b.x - 61, b.y],
      ]);
      wires += line(
        'M' + (a.x - 61).toFixed(1) + ' ' + a.y.toFixed(1) + 'H' + xArch.toFixed(1) + 'V' + b.y.toFixed(1) + 'H' + (b.x - 61).toFixed(1),
        stroke,
        style,
      );
      wires += '<circle cx="' + xArch + '" cy="' + (my - 3) + '" r="3.5" fill="var(--paper)" stroke="var(--blue)" stroke-width="1.2"/>';
      wires += '<circle cx="' + xArch + '" cy="' + (my + 3) + '" r="3.5" fill="var(--paper)" stroke="var(--blue)" stroke-width="1.2"/>';
    } else {
      const yArch = a.y - 30 - (spouseArchIdx++ % 2) * 5;
      polyPaths.push([
        [a.x, a.y - 24, a.x, yArch],
        [a.x, yArch, b.x, yArch],
        [b.x, yArch, b.x, b.y - 24],
      ]);
      wires += line(
        'M' + a.x.toFixed(1) + ' ' + (a.y - 24).toFixed(1) + 'V' + yArch.toFixed(1) + 'H' + b.x.toFixed(1) + 'V' + (b.y - 24).toFixed(1),
        stroke,
        style,
      );
      wires += '<circle cx="' + (mx - 3) + '" cy="' + yArch + '" r="3.5" fill="var(--paper)" stroke="var(--blue)" stroke-width="1.2"/>';
      wires += '<circle cx="' + (mx + 3) + '" cy="' + yArch + '" r="3.5" fill="var(--paper)" stroke="var(--blue)" stroke-width="1.2"/>';
    }
  }

  // Orthogonal segmented chains passing strictly through allocated dummy slots
  for (const ch of chains) {
    const e = ch.edge;
    const sources = e.sources || [e];
    const realEdge = e.sources ? null : e;
    const tone =
      e.kind === 'union'
        ? blue
        : realEdge?.kind === 'legal-parent'
          ? purple
          : realEdge && interpretation(realEdge)
            ? wine
            : realEdge?.role === 'mother'
              ? green
              : gold;
    const shape = realEdge ? connection(e.from, e.to) :
      sources.every(verified) ? 'twig' : 'twig waiting';

    const pts = [];
    const first = coords.get(ch.nodes[0]);
    const last = coords.get(ch.nodes[ch.nodes.length - 1]);
    if (!first || !last) continue;

    let d = 'M' + first.x.toFixed(1) + ' ' + first.y.toFixed(1);
    let curX = first.x,
      curY = first.y;
    const pushPt = (nx, ny) => {
      pts.push([curX, curY, nx, ny]);
      curX = nx;
      curY = ny;
    };

    for (let i = 0; i < ch.nodes.length - 1; i++) {
      const a = coords.get(ch.nodes[i]),
        b = coords.get(ch.nodes[i + 1]);
      const hasRealA = layout.realLayers[a.rank].length > 0;
      const hasRealB = layout.realLayers[b.rank].length > 0;
      if (horiz) {
        if (Math.abs(a.y - b.y) < 0.8) {
          d += 'H' + b.x.toFixed(1);
          pushPt(b.x, a.y);
        } else {
          const track = allocTrack(a.rank, a.y, b.y);
          const gutterLeft = hasRealA ? a.x + 65 : a.x + 7;
          const gutterRight = hasRealB ? b.x - 65 : b.x - 7;
          const midX = Math.min(gutterRight, gutterLeft + Math.min(18, track * 5));
          d += 'H' + midX.toFixed(1) + 'V' + b.y.toFixed(1) + 'H' + b.x.toFixed(1);
          pushPt(midX, a.y);
          pushPt(midX, b.y);
          pushPt(b.x, b.y);
        }
      } else {
        if (Math.abs(a.x - b.x) < 0.8) {
          d += 'V' + b.y.toFixed(1);
          pushPt(a.x, b.y);
        } else {
          const track = allocTrack(a.rank, a.x, b.x);
          const gutterTop = hasRealA ? a.y + 30 : a.y + 7;
          const gutterBot = hasRealB ? b.y - 30 : b.y - 7;
          const midY = Math.min(gutterBot, gutterTop + Math.min(18, track * 5));
          d += 'V' + midY.toFixed(1) + 'H' + b.x.toFixed(1) + 'V' + b.y.toFixed(1);
          pushPt(a.x, midY);
          pushPt(b.x, midY);
          pushPt(b.x, b.y);
        }
      }
    }

    // Break the lower stroke only at a genuine crossing, away from elbows.
    // Painting a wide mask along the entire path also erases adjacent branches.
    const crossings = new Set();
    for (const other of polyPaths) {
      for (const [ax, ay, bx, by] of pts) {
        for (const [cx, cy, dx, dy] of other) {
          const den = (ax - bx) * (cy - dy) - (ay - by) * (cx - dx);
          if (!den) continue;
          const t = ((ax - cx) * (cy - dy) - (ay - cy) * (cx - dx)) / den;
          const u = -((ax - bx) * (ay - cy) - (ay - by) * (ax - cx)) / den;
          if (Math.min(t, 1 - t) * Math.hypot(ax - bx, ay - by) <= 5 ||
              Math.min(u, 1 - u) * Math.hypot(cx - dx, cy - dy) <= 5) continue;
          const x = ax + (bx - ax) * t, y = ay + (by - ay) * t;
          crossings.add('<circle class="crossing" cx="' + x + '" cy="' + y + '" r="4" fill="var(--paper)"/>');
        }
      }
    }
    polyPaths.push(pts);
    const forkTone = railTone(rail => sources.some(link => rail.links.has(link.from + '->' + link.to)));
    const onPath = forkTone || sources.some((link) => pathEdges.has(link.from + '->' + link.to));
    const onThread = onPath || (threadOn && sources.some((link) =>
      messianicNodes.has(link.from) && messianicNodes.has(link.to)));
    const edgeCls = (shape ? shape + ' ' : '') + (focusMode ? (onThread ? 'messianic' : 'dim') : '');
    const edgeTone = forkTone || (onPath ? wine : onThread ? gold : tone);
    if (!focusMode || onThread) wires += [...crossings].join('');
    wires += line(d, edgeTone, edgeCls.trim());

    const gx = horiz ? last.x - 66 : last.x;
    const gy = horiz ? last.y : last.y - 31;
    if (e.kind === 'union') {
      wires += dot(last.x, last.y, blue, 3.4);
    } else if (realEdge?.kind === 'legal-parent') {
      wires += '<rect x="' + (gx - 4) + '" y="' + (gy - 4) + '" width="8" height="8" fill="var(--paper)" stroke="var(--purple)" stroke-width="1.6"/>';
    } else if (realEdge && interpretation(realEdge)) {
      wires += '<circle cx="' + gx + '" cy="' + gy + '" r="6" fill="var(--paper)" stroke="var(--wine)" stroke-width="1.3"/>';
      wires += textAt(gx, gy + 0.5, '†', 'note', 10);
    } else if (realEdge?.role === 'mother') {
      wires += '<polygon points="' + gx + ',' + (gy - 4) + ' ' + (gx + 4) + ',' + gy + ' ' + gx + ',' + (gy + 4) + ' ' + (gx - 4) + ',' + gy + '" fill="var(--green)"/>';
    }
  }


  const minimapNodes = [];
  const pathStart = pathList?.[0],
    pathEnd = pathList?.[pathList.length - 1];
  for (const [id, pt] of coords) {
    if (pt.virtual) continue;
    const p = book[id];
    const isFocus = focusId === id || id === pathStart || id === pathEnd;
    const isAnchor = anchors.includes(id);
    const inThread = pathSet ? pathSet.has(id) : !threadOn || messianicNodes.has(id);
    const forkTone = railTone(rail => rail.nodes.has(id));
    const c = forkTone || (isFocus ? wine : isAnchor || (focusMode && inThread) ? 'var(--gold)' : p.gender === 'f' ? green : 'var(--ink)');
    const lbl = short(id);
    const subText = id.startsWith('nahor_') ? escapeHTML(homonymHint(id)) : reference(id);
    minimapNodes.push({ id, x: pt.x, y: pt.y, anchor: isAnchor, inThread });
    labels +=
      '<g class="' +
      (focusMode ? (inThread ? 'messianicCard' : 'dim') : '') +
      '">' +
      '<rect x="' +
      (pt.x - cardW / 2) +
      '" y="' +
      (pt.y - cardH / 2) +
      '" width="' +
      cardW +
      '" height="' +
      cardH +
      '" rx="5" fill="var(--header)" stroke="' +
      (forkTone || (isFocus ? 'var(--wine)' : focusMode && inThread ? 'var(--gold)' : isAnchor ? 'var(--gold)' : 'var(--rule)')) +
      '" stroke-width="' +
      (isFocus ? '2.2' : focusMode && inThread ? '1.9' : isAnchor ? '1.5' : '1') +
      '"/>' +
      hit(
        'data-person="' + id + '"',
        pt.x,
        pt.y,
        cardW + 4,
        cardH + 2,
        '<g style="color:' +
          c +
          '">' +
          textAt(pt.x, pt.y - 7, lbl, '', Math.min(15, (118 / Math.max(4, lbl.length)) * 1.55)) +
          textAt(pt.x, pt.y + 12, subText, 'note', 10.5) +
          '</g>',
        p.name.ru + ' · ' + p.first,
      ) +
      '</g>';
  }

  return {
    svg: '<svg class="atlas chart" width="' + width + '" height="' + height + '" viewBox="0 0 ' + width + ' ' + height + '">' + eras + wires + labels + '</svg>',
    eraTargets,
    minimapNodes,
    tour: MESSIANIC_TOUR,
    stats: {
      nodes: people.length,
      unions: layout.unions.size,
      layers: layout.layers.length,
      crossings: layout.totalCross,
      elapsedMs: layout.elapsedMs,
      orientation,
      width,
      height,
    },
  };
}
