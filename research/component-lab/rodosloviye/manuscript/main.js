import { olives } from './olive.js';
import { openFamily, familyZoom, motherOf, mothers } from './family.js';
import { cartography, clamp, mix, ease, spread, stars, dist, order, key } from './map.js';
import { artist } from './render.js';
import { spots, paperGrain, daub } from './illumination.js';
import style from './book.css';
import paper from './paper.webp';
import gold from './seal.webp';

// sourceBook is the enclosing folio's read-only data and navigation interface.
const d = sourceBook,
  { book: B, edges: E, index, icon, escapeHTML: esc } = d;
const host = document.getElementById('ink-view');
const dom = host.attachShadow({ mode: 'open' }),
  $ = (s) => dom.querySelector(s);
const btn = (a, ic, title, cls = '', show = true) =>
  '<button type="button" class="btn ' +
  cls +
  '" data-do="' +
  a +
  '" aria-label="' +
  title +
  '" title="' +
  title +
  '">' +
  icon(ic) +
  (show ? '<span>' + title + '</span>' : '') +
  '</button>';
const ib = (a, ic, title) => btn(a, ic, title, 'ic', false);
const name = (id) => B[id].name.ru,
  short = (id) => name(id).split(' (')[0];
const cell = (id, desc, action = 'id') =>
  '<button class="r" data-' +
  action +
  '="' +
  id +
  '"><span><b>' +
  esc(name(id)) +
  '</b><small>' +
  esc(desc) +
  '</small></span>' +
  icon('right', 16) +
  '</button>';
const { entry, launch } = d;
dom.innerHTML = `<style>${style}</style>
<main id="page" tabindex="0" aria-label="Родословие. Приближайте имена. Стрелки перемещают лист, плюс и минус меняют масштаб.">
 <div id="stock"></div><div id="vellum" aria-hidden="true"></div><div id="paper"></div><div id="gpu"></div><div id="light"></div>
 <canvas id="marks" aria-hidden="true"></canvas>
 <div id="homeText"><div class="small">Книга родов</div><h1>От Адама до Христа</h1><p>${Object.keys(B).length} имён · ${E.length} связи</p></div>
 <div id="labels"></div>
 <div id="folds"></div>
</main>
<button id="mapKey" data-do="help" hidden aria-label="Как читать золотые и чернильные ветви">
 <span class="sample"><i></i>Имена в евангельских перечнях</span>
 <span class="sample"><i></i>Родственные связи</span>
 <small>Нажмите на число, чтобы раскрыть имена</small>
</button>
<header>
 <button class="brand" data-do="fit" title="Всё древо" aria-label="Родословие, всё древо">${d.treeSeal()}<span>Родословие</span></button>
 <div class="toolgroup">${btn('two', 'branch', 'Схема 2D', 'hide')}${btn('lines', 'book', 'Матфей и Лука', 'hide')}<hr>${btn('find', 'search', 'Найти имя', 'edge hide').replace('</button>', '<kbd>/</kbd></button>')}${ib('theme', 'moon', 'Сменить тему')}${ib('help', 'info', 'Как читать древо')}</div>
</header>
<footer>
 <div class="controls">${btn('branches', 'tree', 'Ветви')}${btn('route', 'path', 'Родство', 'hide')}</div>
 <div id="caption">${icon('compass')}<b>Приближайте ветви</b><span>· нажмите имя, чтобы открыть семью</span></div>
 <div class="controls">${ib('out', 'minus', 'Отдалить')}<div id="pct">100%</div>${ib('in', 'plus', 'Приблизить')}<i></i>${btn('fit', 'reset', 'Обзор', 'hide')}</div>
</footer>
<aside aria-label="Выбранное имя" id="leaf" hidden>
 <div class="top">${ib('back', 'back', 'Вернуться').replace('<button', '<button id="back"')}<span class="small">Книга родов</span><button class="sons" data-do="sons" hidden aria-label="Сыновья Иакова по матерям, Быт 35">12 сыновей ${icon('right', 13)}</button>${ib('zoom', 'reset', 'Рассмотреть')}${ib('close', 'close', 'Закрыть сведения')}</div>
 <div id="story"></div>
</aside>
<div id="pin" hidden></div>
<dialog class="book" aria-labelledby="heading"><div class="top"><h2 id="heading"></h2>${ib('dismiss', 'close', 'Закрыть')}</div><input id="find" autocomplete="off" type="search" hidden placeholder="Имя или стих" aria-label="Имя или стих"><div id="inside"></div></dialog>
<div id="status" role="status" class="sr"></div>`;
host.style.setProperty('--paperimg', 'url(' + paper + ')');
host.style.setProperty('--seal', 'url(' + gold + ')');
const grain = paperGrain($('#vellum'));
const page = $('#page'),
  leaf = $('#leaf'),
  story = $('#story'),
  modal = $('dialog'),
  inside = $('#inside'),
  find = $('#find'),
  pin = $('#pin'),
  labels = $('#labels'),
  marks = $('#marks'),
  ctx = marks.getContext('2d', { willReadFrequently: true });
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const base = document.getElementById('folio'),
  toggle = base.querySelector('[data-mode="3d"]');
let cardBounds = null;
let section = -1;
let active = false,
  frame = 0,
  flight = 0,
  m,
  engine,
  pts = {},
  shown = [],
  focus = '',
  path = [],
  pos = 0,
  stack = [],
  night = false,
  fold = false,
  locked = '',
  density = 1;
let W, H, V, x, y, z, fit, lo, hi, ratio;
const all = Object.keys(B),
  list = document.createDocumentFragment(),
  nodes = {};
const sonOrder = 'reuben simeon levi judah dan naphtali gad asher issachar zebulun joseph benjamin'.split(
  ' ',
);
const priority =
  'jesus adam jacob abram noah david moses joseph ham japheth shem levi ruth mary cain aaron solomon nathan_prince jeconiah isaac sarah judah leah rachel seth joseph_nt eve enoch nimrod esau rahab hezekiah zerubbabel shealtiel_lk jesse boaz tamar'.split(
    ' ',
  );
const degree = (id) => index.get(id)?.length || 0;
const defaultSort = all.slice().sort((a, b) => score(b) - score(a));
function score(id) {
  let q = priority.indexOf(id);
  return q < 0 ? degree(id) : 250 - q;
}
function neighbors(id) {
  return !id ? [] : index.get(id).filter((t) => !d.conflict(t.e));
}
function rel(e, id) {
  // These roles are stated explicitly in Genesis. Keep the underlying review flag.
  if (e.from === 'noah' && ['shem', 'ham', 'japheth'].includes(e.to)) return id === 'noah' ? 'Отец' : 'Сын';
  if (e.from === 'lamech_gen5' && e.to === 'noah') return id === 'noah' ? 'Сын' : 'Отец';
  return d.label(e, id);
}
for (const id of all) {
  const n = document.createElement('button');
  n.className = 'node';
  n.type = 'button';
  n.hidden = true;
  n.dataset.id = id;
  n.setAttribute('aria-label', name(id) + (d.homonymHint(id) ? ', ' + d.homonymHint(id) : ''));
  n.innerHTML = '<span>' + esc(short(id)) + '</span><small hidden></small>';
  nodes[id] = n;
  list.append(n);
}
labels.append(list);
const metrics = new Map(),
  mc = document.createElement('canvas').getContext('2d');
function width(txt, size, small = false) {
  const key = small + '|' + txt + '|' + size;
  if (!metrics.has(key)) {
    mc.font = '600 ' + size + 'px ' + (small ? 'Inter' : 'CormorantGaramond');
    metrics.set(key, Math.ceil(mc.measureText(txt).width));
  }
  return metrics.get(key);
}
function renderSoon() {
  if (active && !frame)
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (active) paint();
    });
}
function dimensions(initial = false) {
  const old = m,
    ow = W,
    oh = H,
    oz = z;
  W = host.clientWidth;
  H = host.clientHeight;
  if (!W || !H) return;
  V = W / H < 0.93;
  const phone = W <= 740 || H <= 480;
  lo = phone ? 49 : W < 981 ? 58 : 66;
  hi = phone ? 55 : W < 981 ? 57 : 64;
  const stretch = V ? 1 : Math.round(clamp((((W - 24) / (H - lo - hi)) * 820) / 1440, 1, 1.66) * 25) / 25;
  if (!m || m.v !== V || m.stretch !== stretch) {
    m = cartography(d, V, stretch);
    engine?.reset(m);
  }
  const [w, h] = m.size;
  fit = Math.max(0.06, Math.min((W - (V ? 1 : 24)) / w, (H - lo - hi - (V ? 4 : 0)) / h));
  ratio = clamp(fit, 0.74, 1.3);
  density = Math.min(Math.max(1.33, devicePixelRatio || 1), 2.25);
  marks.width = Math.round(W * density);
  marks.height = Math.round(H * density);
  prepareFamily();
  const home = overview();
  if (!initial && !focus && path.length) {
    ({ x, y, z } = pathFrame());
  } else if (initial || !old || oz <= 1.01) {
    ({ x, y, z } = home);
  } else {
    const id =
      focus ||
      m.S.reduce((a, b) =>
        dist([ow / 2, oh / 2], pts[b] || [1e9, 1e9]) < dist([ow / 2, oh / 2], pts[a] || [1e9, 1e9]) ? b : a,
      );
    const [u, v] = pts[id] || [ow / 2, oh / 2];
    const [w, h] = m.locate(id, spread(oz));
    const center = focus ? target() : [(W * u) / ow, (H * v) / oh];
    x = center[0] - w * oz * fit;
    y = center[1] - h * oz * fit;
  }
  if (sheet && z > 2.04) limit();
  if (!engine) engine = artist($('#gpu'), m, renderSoon, entry.get('renderer'));
  renderSoon();
}
function overview() {
  return { z: 1, x: (W - m.size[0] * fit) / 2, y: lo + (H - lo - hi - m.size[1] * fit) / 2 };
}
function stacked() {
  return W <= 740 && H > W;
}
let sheet = null;
function prepareFamily() {
  sheet = null;
  const kin = neighbors(focus);
  const count = kin.filter(({ e }) => e.kind === 'parent' && e.from === focus).length;
  leaf.classList.toggle('many', !!focus && count >= 6 && !path.length);
  if (!focus || path.length || leaf.hidden || (stacked() && fold) || count < 3) return;
  const rect = leaf.getBoundingClientRect();
  const left = stacked() ? 0 : rect.right + 9,
    bottom = stacked() ? rect.top - 10 : H - hi;
  sheet = openFamily({
    id: focus,
    graph: m,
    book: B,
    kin,
    short,
    measure: width,
    role: rel,
    order: sonOrder,
    left,
    top: lo,
    width: W - left,
    height: bottom - lo,
  });
}
function target() {
  if (sheet) return sheet.center;
  if (!focus || leaf.hidden) return [W * 0.5, (lo + H - hi) / 2];
  // Put endpoints closer to the edge so the family stays in view.
  const right = W,
    left = stacked() ? 0 : leaf.offsetWidth + padLeft();
  const bottom = H - hi - (stacked() ? leaf.offsetHeight + 7 : 0);
  const [u, v] = m.P[focus].p;
  const side = clamp((u / m.size[0] - 0.5) * 0.8, -0.165, 0.165);
  const level = clamp((v / m.size[1] - 0.5) * 0.62, -0.205, 0.205);
  const room = Math.max(0, right - left - 176);
  const tall = Math.max(0, bottom - lo - 94);
  return [(right + left) / 2 + side * room, (bottom + lo) / 2 + level * tall];
}
function padLeft() {
  return Math.max(12, W * 0.02);
}
function cancel() {
  cancelAnimationFrame(flight);
  flight = 0;
}
function cam() {
  return { x, y, z };
}
function fly(goal, instant = false, anchor = '') {
  cancel();
  const from = cam(),
    begin = performance.now(),
    duration = instant || reduced.matches ? 0 : Math.min(890, 320 + 170 * Math.abs(Math.log(goal.z / z)));
  const p = anchor && m.locate(anchor, spread(from.z)),
    q = anchor && m.locate(anchor, spread(goal.z));
  function step(now) {
    const u = duration ? ease((now - begin) / duration) : 1;
    z = Math.exp(mix(Math.log(from.z), Math.log(goal.z), u));
    if (anchor) {
      const t = m.locate(anchor, spread(z));
      x = mix(from.x + p[0] * fit * from.z, goal.x + q[0] * fit * goal.z, u) - t[0] * fit * z;
      y = mix(from.y + p[1] * fit * from.z, goal.y + q[1] * fit * goal.z, u) - t[1] * fit * z;
    } else {
      const a = Math.abs(goal.z - from.z) < 0.00001 ? u : (z - from.z) / (goal.z - from.z);
      x = mix(from.x, goal.x, a);
      y = mix(from.y, goal.y, a);
    }
    renderSoon();
    if (u < 1) flight = requestAnimationFrame(step);
    else {
      flight = 0;
      z = goal.z;
      x = goal.x;
      y = goal.y;
      settle();
    }
  }
  step(begin);
}
function aim(id, scale = 0, instant = false) {
  const [a, b] = target();
  const familyScale = () => {
    if (!m.main.has(id) && degree(id) < 2) return V ? 2.4 : 3.1;
    if (m.main.has(id) && !priority.includes(id)) return V ? 11 : 7;
    const radius = neighbors(id)
      .filter((e) => !d.interpretation(e.e))
      .map(({ id: k }) => {
        const f = m.P[k].p,
          q = m.P[id].p;
        return Math.max(
          (Math.abs(f[0] - q[0]) * fit) /
            Math.max(1, (f[0] < q[0] ? a - (stacked() ? 0 : leaf.offsetWidth + padLeft()) : W - a) - 42),
          (Math.abs(f[1] - q[1]) * fit) /
            Math.max(1, (f[1] < q[1] ? b - lo : H - hi - (stacked() ? leaf.offsetHeight + 7 : 0) - b) - 25),
        );
      })
      .sort((a, b) => a - b);
    const metric = radius[Math.max(0, Math.ceil((radius.length - 1) * 0.86))] || 0.3;
    return clamp(1 / metric, V ? 1.49 : 1.65, V ? 3.5 : 3.05);
  };
  const n = scale || (sheet ? familyZoom : familyScale());
  const [u, v] = m.locate(id, spread(n));
  fly({ x: a - u * fit * n, y: b - v * fit * n, z: n }, instant, id);
}
function limit() {
  const o = overview();
  if (z <= 1.0001) {
    x = o.x;
    y = o.y;
    return;
  }
  if (sheet && z > 2.04) {
    const origin = m.locate(focus, spread(z)),
      scale = z / familyZoom;
    const rect = leaf.getBoundingClientRect();
    const left = stacked() ? 6 : rect.right + 12,
      bottom = stacked() ? rect.top - 10 : H - hi;
    // Keep at least one family member in reach, even after a long flick.
    let nearest = Infinity,
      dx = 0,
      dy = 0;
    for (const node of sheet.labels) {
      const k = clamp(scale ** 0.415, 1, 1.63);
      const px = x + origin[0] * z * fit + scale * node.x,
        py = y + origin[1] * z * fit + scale * node.y;
      const u = clamp(px, left + (k * node.w) / 2, W - 6 - (k * node.w) / 2) - px;
      const v = clamp(py, lo + 3 + (k * node.h) / 2, bottom - 3 - (k * node.h) / 2) - py;
      const delta = u * u + v * v;
      if (delta < nearest) {
        nearest = delta;
        dx = u;
        dy = v;
      }
    }
    x += dx;
    y += dy;
    return;
  }
  const a = Math.min(W * 0.53, (z - 1) * W * 0.55),
    b = Math.min(H * 0.53, (z - 1) * H * 0.55);
  x = clamp(x, W - o.x - m.size[0] * fit * z - a, o.x + a);
  y = clamp(y, H - (H - o.y - m.size[1] * fit) - m.size[1] * fit * z - b, o.y + b);
}
function magnify(k, at, delta = [0, 0], id = '') {
  cancel();
  const n = clamp(z * k, 1, 42);
  if (n <= 1.0001 && section >= 0) {
    section = -1;
    path = [];
    panel();
  }
  // Family arms use local coordinates about a moving anchor. Account for
  // both offsets so a pinch stays centred on the name under the fingers.
  const locate = (id, k) => {
    const sheetNode = sheet && k > 2.03 && z > 2.03 && n > 2.03 && sheet.labels.find((l) => l.id === id);
    if (!sheetNode) return m.locate(id, spread(k));
    const a = m.locate(focus, spread(k));
    return [a[0] + sheetNode.x / (familyZoom * fit), a[1] + sheetNode.y / (familyZoom * fit)];
  };
  const p = id && locate(id, z),
    q = id && locate(id, n);
  if (id) {
    x += delta[0] + fit * (p[0] * z - q[0] * n);
    y += delta[1] + fit * (p[1] * z - q[1] * n);
  } else {
    x = at[0] + ((x - at[0]) * n) / z + delta[0];
    y = at[1] + ((y - at[1]) * n) / z + delta[1];
  }
  z = n;
  limit();
  renderSoon();
}
function buttonsScale(k) {
  const here = focus || '',
    center = (here && pts[here]) || target();
  const nz = clamp(z * k, 1, 42),
    old = cam();
  magnify(k, center, [0, 0], here);
  const next = cam();
  ({ x, y, z } = old);
  fly(nz === 1 ? overview() : next, false, here);
}

const artText = (txt, px, py, size, opacity) => {
  ctx.globalAlpha = opacity;
  ctx.fillStyle = night ? '#ffe1a6' : '#422005';
  ctx.font = '600 ' + size + 'px CormorantGaramond';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = night ? '#1f0c03' : '#fbda9a';
  ctx.shadowBlur = 6;
  ctx.fillText(txt, px, py);
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1;
};
function highlight(a, b, line, opacity = 1, fade = false, fixed = false) {
  const k = fit * z;
  ctx.beginPath();
  ctx.moveTo(...pts[a]);
  if (line)
    for (let i = 1; i < line.length - 1; i++) {
      if (fixed) {
        ctx.lineTo(x + line[i][0] * k, y + line[i][1] * k);
        continue;
      }
      let f = i / (line.length - 1),
        p = line[i],
        A = pts[a],
        B = pts[b];
      let u = p[0] - (1 - f) * m.P[a].p[0] - f * m.P[b].p[0],
        v = p[1] - (1 - f) * m.P[a].p[1] - f * m.P[b].p[1];
      ctx.lineTo((1 - f) * A[0] + f * B[0] + u * k, (1 - f) * A[1] + f * B[1] + v * k);
    }
  ctx.lineTo(...pts[b]);
  ctx.globalAlpha = opacity;
  ctx.lineCap = 'round';
  if (fade) ctx.setLineDash([1, 3.5]);
  if (path.length && !focus && section < 0) {
    ctx.strokeStyle = night ? '#6c3613' : '#70370e';
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.strokeStyle = '#ffc23c';
    ctx.lineWidth = 5.8;
    ctx.stroke();
  } else {
    ctx.strokeStyle = '#662d09';
    ctx.lineWidth = fade ? 2.35 : 3.75;
    ctx.stroke();
  }
  ctx.strokeStyle = '#ffcb46';
  ctx.shadowColor = '#ffad09';
  ctx.shadowBlur = 7;
  ctx.lineWidth = fade ? 1.65 : 2.6;
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.lineWidth = 1;
  ctx.strokeStyle = fade ? '#ffc155' : '#fff9c6';
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.setLineDash([]);
}
function adorn(chosen, zoom) {
  ctx.setTransform(density, 0, 0, density, 0, 0);
  ctx.clearRect(0, 0, W, H);
  if (!path.length) olives(ctx, m, chosen, { W, H, x, y, zoom, z, night, top: lo, bottom: hi });
  spots(ctx, m, chosen, { W, H, x, y, zoom, z, night });
  if ((focus && !sheet) || path.length) {
    if (path.length && !focus && section < 0) {
      ctx.fillStyle = night ? '#140e094c' : '#f7ddac55';
      ctx.fillRect(0, 0, W, H);
    }
    const activeSet = new Set(path.slice(1).flatMap((b, i) => [key(path[i], b), key(b, path[i])]));
    for (const aux of m.auxiliaries) {
      const isRoute = activeSet.has(aux.k);
      if (!isRoute && aux.a !== focus && aux.b !== focus) continue;
      if (d.conflict(aux.e)) continue;
      if (aux.qualified) {
        ctx.setLineDash([2, 5]);
        ctx.strokeStyle = night ? '#ddac5a' : '#553207';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(...pts[aux.a]);
        ctx.lineTo(...pts[aux.b]);
        ctx.stroke();
        ctx.setLineDash([]);
      } else
        highlight(
          aux.a,
          aux.b,
          aux.line,
          isRoute ? 1 : 0.84,
          !aux.companion && d.status(aux.e) !== 'Сверено',
        );
    }
    for (const r of m.tracks) {
      const l = r.ids.length - 1;
      for (let i = 0; i < l; i++) {
        let a = r.ids[i],
          b = r.ids[i + 1];
        if (activeSet.has(key(a, b)) || a === focus || b === focus)
          highlight(
            a,
            b,
            r.line.slice(
              Math.floor(r.at(i, spread(z)) * (r.line.length - 1)),
              Math.ceil(r.at(i + 1, spread(z)) * (r.line.length - 1)) + 1,
            ),
            1,
            false,
            true,
          );
      }
    }
  }
  for (const id of m.S) {
    let [px, py] = pts[id];
    if (px < -120 || px > W + 120 || py < -100 || py > H + 100) continue;
    const on = m.main.has(id);
    if (chosen.has(id)) {
      const q = chosen.get(id);
      if (q.lead) {
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.quadraticCurveTo(
          px + (q.x - px) * 0.44 - (q.y - py) * 0.18,
          py + (q.y - py) * 0.44 + (q.x - px) * 0.18,
          q.x,
          q.y,
        );
        ctx.strokeStyle = night ? '#ffd478' : '#3e210e';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(px, py, 3.8, 0, Math.PI * 2);
        ctx.fillStyle = '#ffcb59';
        ctx.fill();
        ctx.stroke();
      }
      continue;
    }
    const q = clamp(fit ** 0.39, 0.7, 1.23);
    const r = (on ? 2.45 : 6.25) * q * clamp(z ** 0.55, 1, 2.4);
    if (on && z < 1.2 && !focus) continue;
    ctx.globalAlpha = on ? clamp(0.06 + (z - 1) * 0.43, 0.08, 1) : 1;
    daub(ctx, px, py, r, id, night, on);
    ctx.globalAlpha = 1;
  }
  if (z < 1.12 && !focus && !path.length && H > 500 && !V && W > 870) {
    const a = 0.87 * (1 - ease((z - 1) * 8.33));
    for (let [name, xx, yy] of [['До потопа', 322, 678]]) {
      const px = x + xx * m.stretch * fit * z,
        py = y + yy * fit * z;
      if (
        ![...chosen.values()].some(
          (r) => Math.abs(r.x - px) < r.w / 2 + 56 * ratio && Math.abs(r.y - py) < r.h / 2 + 13 * ratio,
        )
      )
        artText(name, px, py, Math.round(20 * ratio), a);
    }
  }
}

const folded = $('#folds');
const gaps = Array.from({ length: 6 }, (_, i) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.hidden = true;
  b.className = 'interval';
  b.dataset.gap = i;
  folded.append(b);
  return b;
});
function intervals(chosen, free) {
  m.spans.forEach((s, i) => {
    const b = gaps[i],
      ids = s.ids;
    b.hidden = true;
    if (
      focus ||
      path.length ||
      z > 1.48 ||
      !chosen.has(s.from) ||
      !chosen.has(s.to) ||
      ids.slice(1, -1).some((id) => chosen.has(id))
    )
      return;
    if (ids.length < 5) return;
    const width = V || W < 1040 ? 39 : 62,
      height = V ? 24 : 27;
    // At small heights, the nearest integer index can sit behind a seal.
    // Slide the interval control along the real stroke, never onto a side branch.
    const options = [0.5, 0.46, 0.54, 0.42, 0.58, 0.38, 0.62].map((t) => {
      const a = t * (ids.length - 1),
        k = Math.floor(a),
        r = pts[ids[k]],
        q = pts[ids[k + 1]];
      return { x: mix(r[0], q[0], a - k), y: mix(r[1], q[1], a - k), w: width, h: height };
    });
    const found = options.find(free);
    if (!found) return;
    const { x, y } = found;
    const txt = plural(ids.length - 2);
    b.hidden = false;
    b.textContent = V || W < 1040 ? '+' + (ids.length - 2) : txt;
    b.title = short(s.from) + ' → ' + short(s.to) + ' · ' + txt + ' между ними. Приблизить';
    b.setAttribute('aria-label', b.title);
    b.style.cssText = 'left:' + x + 'px;top:' + y + 'px;width:' + width + 'px;height:' + height + 'px';
  });
}
function unveil(i, push = true) {
  if (modal.open) modal.close();
  if (push) remember();
  section = i;
  const s = m.spans[i];
  path = s.ids.slice();
  pos = 0;
  focus = '';
  fold = false;
  panel();
  fly(pathFrame(), !push);
  persist(push);
  $('#status').textContent =
    short(s.from) + ' → ' + short(s.to) + ' · ' + plural(s.ids.length - 2) + ' между ними';
  page.focus({ preventScroll: true });
}
function indexPassage() {
  const s = m.spans[section];
  const seq = d.sequences.find((v) => v.id === (s.ref === 'Мф 1' ? 'matthew' : 'luke'));
  const ordered = s.ids
    .map((id, i) => {
      const row = seq.occurrences.find((o) => o.sourcePersonId === id);
      return cell(id, i + 1 + ' · ' + row.ref + ' · ' + row.name);
    })
    .join('');
  openDialog(
    short(s.from) + ' → ' + short(s.to),
    '<p>' +
      s.ref +
      ' · ' +
      plural(s.ids.length) +
      ' с началом и концом отрезка. Выберите имя для чтения.</p>' +
      ordered,
  );
}
function familyFrame() {
  if (!sheet || z <= 1.65) return null;
  const [a, b] = pts[focus],
    scale = z / familyZoom;
  const alpha = ease((z - 1.65) / 0.81);
  // A direct crossfade compounds the opacity of dozens of ink fibres.
  // Lower the old impression first and then let the new forks open.
  const background = 1 - 0.988 * ease(alpha / 0.58);
  const foreground = ease((alpha - 0.26) / 0.65);
  return { sheet, scale, alpha, background, foreground, x: a, y: b };
}
function paintFamily(f) {
  const chosen = new Map(),
    scale = f.scale;
  const box = leaf.getBoundingClientRect(),
    left = stacked() ? 0 : box.right + 5,
    bottom = stacked() ? box.top - 6 : H - hi + 3;
  const items = sheet.labels.slice().sort((a, b) => Number(b.id === focus) - Number(a.id === focus));
  for (const node of items) {
    const x = f.x + scale * node.x,
      y = f.y + scale * node.y;
    const k = scale < 1 ? Math.max(0.908, scale) : Math.min(1.63, scale ** 0.415);
    const rec = { ...node, x, y, w: node.w * k, h: node.h * k, font: node.font * k };
    pts[node.id] = [x, y];
    if (x - rec.w / 2 < left + 2 || x + rec.w / 2 > W - 2 || y - rec.h / 2 < lo - 2 || y + rec.h / 2 > bottom)
      continue;
    if (
      [...chosen.values()].some(
        (t) => Math.abs(t.x - x) * 2 < t.w + rec.w + 3 && Math.abs(t.y - y) * 2 < t.h + rec.h + 3,
      )
    )
      continue;
    chosen.set(node.id, rec);
  }
  ctx.setTransform(density, 0, 0, density, 0, 0);
  ctx.clearRect(0, 0, W, H);
  spots(ctx, sheet, chosen, { W, H, x: f.x, y: f.y, zoom: scale, z: scale, night });
  if (scale > 1.04) {
    // Use real ink at the edge as the anchor, also when the focus itself
    // has left the screen. Never invent sibling-to-sibling shortcuts.
    const inset = 7;
    const margin = (x, y) => Math.min(x - left, W - x, y - lo, bottom - y);
    // Rank the whole perimeter, so a long column of children cannot
    // consume every guide before their other relatives get a turn.
    const empty = sheet.arms.filter((a) => !chosen.has(a.id));
    const pool = chosen.has(focus) ? empty : sheet.arms.slice();
    const priority = (arm) => {
      const [x, y] = pts[arm.id];
      const distance = Math.min(
        ...[...chosen.values()].map((q) =>
          Math.hypot((pts[q.id][0] - x) / (W - left), (pts[q.id][1] - y) / (bottom - lo)),
        ),
      );
      return (
        (arm.gold ? 4 : arm.kind === 'parent' ? 3 : arm.kind === 'spouse' ? 2 : 0) + Math.min(1, distance)
      );
    };
    let count = 0;
    const guideLimit = bottom - lo < 420 || W - left < 355 ? 8 : W - left < 610 ? 10 : 12;
    while (pool.length && count < guideLimit) {
      const arm = pool.splice(
        pool.reduce((i, candidate, j) => (priority(candidate) > priority(pool[i]) ? j : i), 0),
        1,
      )[0];
      const toward = chosen.has(arm.id) && !chosen.has(focus);
      const id = toward ? focus : arm.id;
      if (chosen.has(id) || !arm.line || margin(...pts[id]) > 45) continue;
      const h = 32,
        font = W < 620 ? 16 : 18,
        w = width(short(id), font) + 29;
      const [tx, ty] = pts[id];
      for (let j = 0; j < arm.line.length - (toward ? 0 : arm.start); j++) {
        const [u, v] = arm.line[toward ? j : arm.line.length - 1 - j];
        const x = f.x + scale * u,
          y = f.y + scale * v;
        if (margin(x, y) > Math.max(70, w / 2 + inset + 10)) break;
        // A label at a fork must not straddle the gilded axis and
        // suggest that a lateral twig belongs to the central line.
        if (
          !toward &&
          !arm.gold &&
          sheet.tracks.some((track) =>
            track.line.some(
              (p, i) =>
                i % 5 === 0 &&
                Math.abs(f.x + scale * p[0] - x) < w / 2 + 6 &&
                Math.abs(f.y + scale * p[1] - y) < h / 2 + 4,
            ),
          )
        )
          continue;
        if (
          x - w / 2 < left + inset ||
          x + w / 2 > W - inset ||
          y - h / 2 < lo + inset ||
          y + h / 2 > bottom - inset
        )
          continue;
        if (
          [...chosen.values()].some(
            (t) => Math.abs(t.x - x) * 2 < t.w + w + 10 && Math.abs(t.y - y) * 2 < t.h + h + 10,
          )
        )
          continue;
        count++;
        const guide =
          Math.abs(tx - x) > Math.abs(ty - y) ? (tx < x ? 'left' : 'right') : ty < y ? 'top' : 'bottom';
        chosen.set(id, { id, x, y, w, h, guide, font, role: '', big: false });
        break;
      }
    }
  }
  olives(ctx, sheet, chosen, { W, H, x: f.x, y: f.y, zoom: scale, z: scale, night, top: lo, bottom: hi });
  for (const arm of sheet.arms) {
    if (!chosen.has(arm.id)) {
      const [x, y] = pts[arm.id];
      daub(ctx, x, y, 8, arm.id, night, arm.gold);
    }
  }
  applyLabels(chosen);
  shown = [...chosen.values()];
  for (const b of gaps) b.hidden = true;
}
function paint() {
  const zoom = z * fit,
    t = spread(z);
  for (const id of all) {
    const a = m.locate(id, t);
    pts[id] = [x + a[0] * zoom, y + a[1] * zoom];
  }
  const stock = $('#stock'),
    w = Math.max(W * 1.07, ((H * 1728) / 1344) * 1.07) * Math.pow(z, 0.36),
    h = (w * 1344) / 1728;
  stock.style.backgroundSize = w + 'px ' + h + 'px';
  stock.style.backgroundPosition =
    clamp((W / 2 - x) / (m.size[0] * zoom), 0, 1) * 100 +
    '% ' +
    clamp((H / 2 - y) / (m.size[1] * zoom), 0, 1) * 100 +
    '%';
  grain(x, y, z, night);
  page.classList.toggle('detail', z >= 2.9);
  page.classList.toggle('moving', !!flight || (drag && fingers.size > 0));
  const family = familyFrame();
  const local = family && family.alpha >= 0.45;
  page.classList.toggle('family', !!local);
  const pigment = local ? family.foreground : (family?.background ?? 1);
  marks.style.opacity = String(pigment);
  labels.style.setProperty('--reading', String(0.52 + 0.48 * pigment));
  engine.draw({ W, H, x, y, z, fit, night, family });
  const showLegend = !focus && !path.length && !V && W >= 880 && H >= 535 && z <= 1.16;
  $('#homeText').style.opacity = showLegend ? String(1 - ease((z - 1) * 6.25)) : '0';
  $('#mapKey').hidden = !showLegend || W < 1070 || H < 623 || z > 1.015;
  $('#caption').hidden = !!focus || !!path.length;
  $('#pct').textContent = Math.round(z * 100) + '%';
  $('[data-do=out]').disabled = z <= 1.00001;
  $('[data-do=in]').disabled = z >= 41.9999;
  if (local) return paintFamily(family);
  const kin = new Map(neighbors(focus).map((e) => [e.id, e.e]));
  const household = [...kin.keys()].sort((a, b) => score(b) - score(a));
  const trace = path.length && !focus && threadCode() === 'kin' ? path : [];
  const passage = section >= 0 ? path : [];
  // Put the two Gospel annotations ahead of nearby secondary names.
  const fork = !focus && !path.length && z < 2.35;
  const priorityList = new Set(
    [
      locked,
      focus,
      ...trace,
      ...[passage[0], passage.at(-1)],
      ...passage,
      ...stars.filter(() => !focus && !trace.length),
      !focus && !path.length && 'isaac',
      fork && 'solomon',
      fork && 'nathan_prince',
      path[pos - 1],
      path[pos + 1],
      ...household,
      ...defaultSort,
    ].filter(Boolean),
  );
  cardBounds = focus ? leaf.getBoundingClientRect() : null;
  const buttonRect = pin.hidden ? null : pin.getBoundingClientRect();
  let taken = [],
    chosen = new Map();
  const tiny = W < 600 || H < 500;
  const gap = tiny ? 4 : 6;
  // Admission is determined by available area, not a hard cap on name count.
  const overlap = (a, b) =>
    Math.abs(a.x - b.x) * 2 < a.w + b.w + gap * 2 && Math.abs(a.y - b.y) * 2 < a.h + b.h + gap * 2;
  const collisions = (r) => taken.some((o) => overlap(o, r));
  const fits = (r) => {
    const u = r.w / 2,
      v = r.h / 2;
    if (
      buttonRect &&
      r.x + u > buttonRect.left - 4 &&
      r.y + v > buttonRect.top - 4 &&
      r.y - v < buttonRect.bottom + 4
    )
      return false;
    if (r.y - v < lo - 2 || r.y + v > H - hi + 4 || r.x - u < 4 || r.x + u > W - 4) return false;
    return (
      !cardBounds ||
      r.x - u > cardBounds.right + 4 ||
      r.y + v < cardBounds.top - 4 ||
      r.y - v > cardBounds.bottom + 4
    );
  };
  for (const id of priorityList) {
    const [ax, ay] = pts[id];
    if (ax < -180 || ax > W + 180 || ay < -110 || ay > H + 110) continue;
    const isFocus = id === focus,
      K = kin.has(id) && !d.interpretation(kin.get(id)),
      main = stars.includes(id),
      forced = isFocus || id === locked;
    const son = fork && (id === 'solomon' || id === 'nathan_prince');
    const single = id === 'isaac' && !focus && !path.length && z <= 2.4;
    const reading = passage.includes(id);
    const next = focus && path.length && (path[pos - 1] === id || path[pos + 1] === id);
    const big = main || isFocus || (trace.length && [trace[0], trace.at(-1)].includes(id));
    const small = V || tiny;
    let font =
      reading && !big
        ? small
          ? 17
          : 20
        : big
          ? Math.round((small ? 21 : 28) * clamp(ratio, 0.84, 1.27) * clamp(z ** 0.27, 1, 1.56))
          : (small ? 16 : 18) + Math.round(clamp(2.4 * Math.log2(z), 0, 8));
    if (!reading && !focus && !path.length && big)
      font += Math.round((small ? 11 : 16) * ease((z - 1.6) / 3.2));
    const tex = short(id);
    let role = K && z > 1.32 ? rel(kin.get(id), id) : '';
    if (son || (focus === 'david' && ['solomon', 'nathan_prince'].includes(id))) {
      role = son && W <= 340 ? (id === 'solomon' ? 'Мф 1' : 'Лк 3') : id === 'solomon' ? 'Матфей' : 'Лука';
    }
    if (role.length > 13 && small) role = '';
    const p = priority.indexOf(id);
    const strut = big ? font * (V ? 1.67 : 1.75) : font * 1.25;
    const bw =
      Math.max(width(tex, font), role ? width(role, 10, true) * 1.13 : 0) +
      (big ? (small ? 26 : 36) : small ? 20 : 25);
    const bh = Math.round((big ? strut + (small ? 13 : 19) : strut + 6) + (role ? 14 : 0));
    const rect = { x: ax, y: ay, w: bw, h: bh, id, font, big, role };
    if (son && ax >= 0 && ax <= W && ay >= lo && ay <= H - hi && (collisions(rect) || !fits(rect))) {
      // Keep references and names together in the collision solver.
      const side = id === 'solomon' ? -1 : 1;
      const [cx, cy] = pts.david;
      const large = tiny ? 40 : 56;
      const along = clamp(zoom * 62, 33, 76);
      const offsets = V
        ? [
            [side * (bw / 2 + large * 1.35), -along * 1.04],
            [side * (bw / 2 + large * 0.84), -along * 0.91],
            [side * (bw / 2 + large * 0.86), -along * 0.41],
            [side * (bw / 2 + large * 0.65), -along * 1.14],
            [side * (bw / 2 + large), 0],
          ]
        : [
            [along * 1.32, side * (large + bh * 0.63)],
            [along * 0.79, side * (large + bh * 0.45)],
            [along * 1.76, side * (large * 0.77 + bh * 0.53)],
            [along * 0.34, side * (large + bh * 0.46)],
          ];
      for (const [dx, dy] of offsets) {
        const r = { ...rect, x: clamp(cx + dx, bw / 2 + 6, W - bw / 2 - 6), y: cy + dy };
        if (fits(r) && !collisions(r)) {
          Object.assign(rect, r, { lead: true });
          break;
        }
      }
    }
    // Reserve the main landmarks before admitting secondary names.
    if ((main || trace.includes(id)) && !focus && z < 1.045) {
      const gutter = V ? 7 : Math.min(26, W * 0.021),
        u = clamp(ax, bw / 2 + gutter, W - bw / 2 - gutter),
        v = clamp(ay, lo + bh / 2 + 2, H - hi - bh / 2 - 2);
      rect.x = u;
      rect.y = v;
      if (collisions(rect)) {
        const first = taken.find((o) => overlap(o, rect));
        const dx = rect.x < first.x ? -1 : 1,
          dy = rect.y < first.y ? -1 : 1;
        for (const [x, y] of [
          [first.x + dx * (first.w / 2 + bw / 2 + gap + 1), v],
          [u, first.y + dy * (first.h / 2 + bh / 2 + gap + 1)],
        ]) {
          const q = { ...rect, x, y };
          if (fits(q) && !collisions(q)) {
            rect.x = x;
            rect.y = y;
            rect.lead = true;
            break;
          }
        }
      }
    }
    if (!forced) {
      // If the local step is shorter than the typeset name, use a
      // marginal label with a short leader across the line of descent.
      if (
        (single || (reading && z > 1.08)) &&
        (collisions(rect) || !fits(rect)) &&
        ax > 0 &&
        ax < W &&
        ay > lo &&
        ay < H - hi
      ) {
        const line = single ? m.spans[2].ids : passage;
        const j = line.indexOf(id);
        const a = pts[line[Math.max(0, j - 1)]],
          b = pts[line[Math.min(line.length - 1, j + 1)]];
        const normal = Math.atan2(b[1] - a[1], b[0] - a[0]) + Math.PI / 2;
        let placed = false;
        for (const off of [37, 57, 79, 103, 127, 154]) {
          for (const skew of [0, Math.PI, 0.32, Math.PI + 0.32, -0.32, Math.PI - 0.32]) {
            const r = {
              ...rect,
              x: ax + off * Math.cos(normal + skew),
              y: ay + off * Math.sin(normal + skew),
            };
            if (!fits(r) || collisions(r)) continue;
            Object.assign(rect, r, { lead: true });
            placed = true;
            break;
          }
          if (placed) break;
        }
      }
      if (
        (K || next) &&
        z > 1.32 &&
        (!fits(rect) || collisions(rect)) &&
        ax > 4 &&
        ax < W - 4 &&
        ay >= lo &&
        ay <= H - hi
      ) {
        // Keep the true join on the genealogy. Only the name may leave it.
        const theta = Math.atan2(ay - pts[focus][1], ax - pts[focus][0]);
        let first = false;
        for (const extension of [29, 52, 80, 109, 141]) {
          for (const angle of [0, 0.48, -0.48, 0.9, -0.9, 1.3, -1.3]) {
            const tryLabel = {
              ...rect,
              x: ax + extension * Math.cos(theta + angle),
              y: ay + extension * Math.sin(theta + angle),
            };
            if (!fits(tryLabel) || collisions(tryLabel)) continue;
            rect.x = tryLabel.x;
            rect.y = tryLabel.y;
            rect.lead = true;
            first = true;
            break;
          }
          if (first) break;
        }
      }
      if (!fits(rect)) continue;
      if (section >= 0 && !reading && !main && z > 1.1 && !priority.slice(0, 16).includes(id)) continue;
      if (!main && !K && !single && !son && !path.includes(id)) {
        const target =
          p === -1
            ? m.main.has(id)
              ? 1.54
              : 1.26
            : p < 11
              ? 0
              : p < 16
                ? V
                  ? 1.35
                  : 0
                : p < 24
                  ? 1.24
                  : 1.48;
        if (z < target && !['hezekiah', 'zerubbabel', 'naum_lk', 'shealtiel_lk'].includes(id)) continue;
      }
    }
    if (collisions(rect)) continue;
    taken.push(rect);
    chosen.set(id, rect);
  }
  if (z >= 2.9 && !focus && !path.length) {
    // At this scale spread() is 1. Follow the actual centre line up to
    // the first visible part of a relative's branch near the boundary.
    const inset = V ? 10 : 17;
    const edge = (x, y) => x < inset || x > W - inset || y < lo || y > H - hi;
    const candidates = m.auxiliaries
      .filter((r) => r.line && !r.qualified && chosen.has(r.a) !== chosen.has(r.b))
      .map((r) => {
        const forward = chosen.has(r.a);
        return { start: forward ? r.a : r.b, id: forward ? r.b : r.a, line: r.line, forward };
      })
      .sort((a, b) => score(b.start) - score(a.start) || score(b.id) - score(a.id));
    let count = 0;
    for (const { start, id, line, forward } of candidates) {
      if (count >= (V ? 5 : 7)) break;
      if (chosen.has(id) || chosen.get(start)?.guide || !edge(...pts[id])) continue;
      const font = V ? 17 : 19,
        w = width(short(id), font) + 36,
        h = V ? 32 : 34;
      const [a, b] = pts[id];
      let entered = false;
      for (let j = 0; j < line.length; j++) {
        const [u, v] = line[forward ? line.length - 1 - j : j];
        const px = x + u * zoom,
          py = y + v * zoom;
        if (!entered && edge(px, py)) continue;
        entered = true;
        const margin = Math.min(px, W - px, py - lo, H - hi - py);
        if (margin > Math.min(96, W * 0.25) || margin < 0) break;
        const guide =
          Math.abs(a - px) > Math.abs(b - py) ? (a < px ? 'left' : 'right') : b < py ? 'top' : 'bottom';
        const q = { id, x: px, y: py, w, h, font, guide, big: false, role: '' };
        if (!fits(q) || collisions(q) || margin < inset) continue;
        taken.push(q);
        chosen.set(id, q);
        count++;
        break;
      }
    }
  }
  applyLabels(chosen);
  shown = taken.slice();
  intervals(chosen, (r) => {
    if (!fits(r) || collisions(r)) return false;
    taken.push({ ...r, id: null });
    return true;
  });
  adorn(chosen, zoom);
}

function applyLabels(chosen) {
  for (const id of all) {
    const el = nodes[id],
      rec = chosen.get(id);
    if (!rec) {
      if (!el.hidden) el.hidden = true;
      continue;
    }
    const { x: a, y: b, font, big, w, h, role } = rec;
    if ((el.dataset.guide || '') !== (rec.guide || '')) {
      if (rec.guide) {
        el.dataset.guide = rec.guide;
        el.setAttribute('aria-description', 'Продолжение ветви за границей экрана. Открыть семью.');
      } else {
        delete el.dataset.guide;
        el.removeAttribute('aria-description');
      }
    }
    if (rec.description || rec.role) el.setAttribute('aria-description', rec.description || rec.role);
    else if (!rec.guide) el.removeAttribute('aria-description');
    const cls = 'node ' + (big ? 'dark' : 'pale') + (id === focus ? ' chosen' : '');
    if (el.className !== cls) el.className = cls;
    if (el.hidden) el.hidden = false;
    const sub = el.lastElementChild;
    if (sub.textContent !== role) {
      sub.textContent = role;
      sub.hidden = !role;
    }
    el.style.cssText =
      'transform:translate3d(' +
      (a - w / 2) +
      'px,' +
      (b - h / 2) +
      'px,0);font-size:' +
      font +
      'px;width:' +
      w +
      'px;height:' +
      h +
      'px';
  }
}

function snapshot() {
  return { id: focus, path: path.slice(), section, pos, fold, scroll: story.scrollTop, cam: cam(), W, H };
}
function remember() {
  stack.push(snapshot());
  if (stack.length > 60) stack.shift();
}
function persist(push = false) {
  if (!active) return;
  const url = new URL(location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('mode', 'manuscript');
  if (focus) url.searchParams.set('person', focus);
  if (section >= 0) url.searchParams.set('span', section + 1);
  else if (path.length > 1) {
    url.searchParams.set('thread', threadCode());
    url.searchParams.set('pair', path[0] + ',' + path.at(-1));
    url.searchParams.set('step', pos + 1);
  }
  const args = { ink: snapshot(), depth: stack.length };
  try {
    history[push ? 'pushState' : 'replaceState'](args, '', url);
  } catch {
    try {
      history[push ? 'pushState' : 'replaceState'](args, '');
    } catch {}
  }
}
function switchTheme(value) {
  night = value;
  host.classList.toggle('night', night);
  const theme = $('[data-do=theme]');
  theme.innerHTML = icon(night ? 'sun' : 'moon');
  theme.setAttribute('aria-label', night ? 'Светлый лист' : 'Вечерний лист');
  renderSoon();
}
function threadCode() {
  if (!path.length) return '';
  if (section >= 0) return 'section';
  if (same(path, m.M)) return 'mt';
  if (same(path, m.L)) return 'lk';
  return 'kin';
}
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const plural = (n) => {
  const c = new Intl.PluralRules('ru').select(n);
  return n + ' ' + ({ one: 'имя', few: 'имени', many: 'имён' }[c] || 'имён');
};
function routeRow() {
  const code = threadCode(),
    seq = code === 'mt' ? 0 : code === 'lk' ? 1 : -1;
  const a = path[pos],
    b = path[pos + 1];
  if (seq >= 0) {
    const row = d.sequences[seq].occurrences.find((o) => o.sourcePersonId === a);
    return (seq ? 'Лука' : 'Матфей') + ' · ' + row.ref + ' · ' + (pos + 1) + ' из ' + path.length;
  }
  const e = b && neighbors(a).find((q) => q.id === b)?.e;
  return (
    pos +
    1 +
    ' из ' +
    path.length +
    (e ? ' · ' + short(b) + ' — ' + rel(e, b).toLowerCase() + ' · ' + d.status(e) : ' · конец пути')
  );
}
function note(id) {
  if (!id) return '';
  const more = {
    dan: 'Валла · Быт 35:25',
    naphtali: 'Валла · Быт 35:25',
    gad: 'Зелфа · Быт 35:26',
    asher: 'Зелфа · Быт 35:26',
  };
  if (more[id]) return 'Мать по тексту — ' + more[id] + '. Отдельной записи в графе пока нет.';
  if (id === 'jacob')
    return 'Сыновья Валлы — Дан и Неффалим. Сыновья Зелфы — Гад и Асир. Обе матери упомянуты в Быт 35:25–26 и пока не имеют отдельных узлов.';
  if (id === 'manasseh')
    return 'Мф 1:10. Это царь Иудеи, сын Езекии. Его тёзка Манассия, сын Иосифа из Быт 46:20, в граф не включён.';
  if (id === 'judah')
    return 'Быт 46:12 называет Ира, Онана, Шелу, Фареса и Зару. Из этих пяти сыновей в схему пока включён Фарес.';
  if (id === 'joseph')
    return 'В Быт 46:20 названы его сыновья Манассия и Ефрем. В этом срезе нет их отдельных записей.';
  if (id === 'cainan_2' || id === 'shelah' || id === 'arphaxad')
    return 'Лк 3:35–36 включает Каинана между Арфаксадом и Салой. В графе есть связь Арфаксада с Салой. Соседство имён в перечне показано отдельно от отцовства.';
  if (id === 'heli_lk' || id === 'mary')
    return 'Связь Илия с Марией — толкование. Лк 3:23 прямо не называет его отцом Марии.';
  if (id === 'jesus' || id === 'joseph_nt')
    return 'Иосиф — законный отец. В Мф 1:16 Иосиф назван мужем Марии, от которой родился Иисус Христос.';
  return '';
}
function panel() {
  leaf.hidden = !focus;
  $('#back').disabled = !stack.length;
  pin.hidden = !path.length;
  leaf.classList.toggle('big', fold);
  labelZoom();
  $('#leaf .top .small').hidden = focus === 'jacob';
  $('#leaf .sons').hidden = focus !== 'jacob';
  if (!focus) {
    sheet = null;
    story.replaceChildren();
    if (section >= 0) {
      const s = m.spans[section];
      pin.innerHTML = btn('passage', 'book', s.ref + ' · ' + short(s.from) + ' → ' + short(s.to), 'edge');
      return;
    }
    pin.innerHTML = path.length
      ? '<div class="trail">' +
        (threadCode() === 'kin'
          ? esc(short(path[0]) + ' → ' + short(path.at(-1)))
          : threadCode() === 'mt'
            ? 'По Матфею'
            : 'По Луке') +
        '</div>' +
        btn('resume', 'path', 'К шагу ' + (pos + 1), 'edge')
      : '';
    return;
  }
  const near = neighbors(focus),
    related = near.slice().sort((a, b) => {
      const rank = (t) =>
        t.e.kind === 'spouse' ? 1 : t.e.to === focus ? 0 : 2 + (sonOrder.indexOf(t.id) + 1) * 0.01;
      return rank(a) - rank(b);
    });
  const family = related.map((t) => cell(t.id, rel(t.e, t.id) + ' · ' + d.status(t.e))).join('');
  let rows = '';
  for (const s of d.sequences) {
    const j = s.occurrences.findIndex((o) => o.sourcePersonId === focus);
    if (j === -1) continue;
    const occurrence = s.occurrences[j];
    const ref = d.sources.citations[occurrence.ref] || [];
    rows +=
      '<details><summary>' +
      esc(occurrence.ref) +
      ' · место ' +
      (j + 1) +
      ' из ' +
      s.occurrences.length +
      '</summary><p>' +
      esc(
        s.occurrences
          .slice(Math.max(0, j - 1), j + 2)
          .map((o) => o.name)
          .join(' → '),
      ) +
      '</p>' +
      ref.map((k) => '<p>' + esc(d.sources.passages[k][1]) + '</p>').join('') +
      '</details>';
  }
  const cite = related
    .map(({ e, id }) => {
      const refs = e.evidence.refs?.length
        ? e.evidence.refs
        : [
            e.from === 'noah'
              ? 'Быт 5:32'
              : e.from === 'lamech_gen5' && e.to === 'noah'
                ? 'Быт 5:28–29'
                : d.edgeRef(e),
          ].filter(Boolean);
      const verses = [...new Set(refs.flatMap((s) => d.sources.citations[s] || []))];
      return (
        '<details><summary>' +
        esc(name(id)) +
        ' · ' +
        d.status(e) +
        '</summary><div class="cite">' +
        esc(rel(e, id)) +
        ' · ' +
        esc(refs.join(', ') || 'Ссылка для этой связи пока не сверена') +
        '</div>' +
        (e.note ? '<p>' + esc(e.note) + '</p>' : '') +
        verses
          .map(
            (k) =>
              '<p><b>' + esc(d.sources.passages[k][0]) + '</b> ' + esc(d.sources.passages[k][1]) + '</p>',
          )
          .join('') +
        '</details>'
      );
    })
    .join('');
  const top = path.length
    ? '<div class="walk"><div class="cite" aria-live="polite">' +
      esc(routeRow()) +
      '</div><div class="steps">' +
      btn('prev', 'prev', 'Раньше') +
      btn('next', 'next', 'Дальше') +
      '</div></div>'
    : '';
  const routeBtn = btn('from', 'path', 'Найти родство', 'edge');
  const hint = d.homonymHint(focus);
  const down = related.filter(
    (t) => t.e.from === focus && ['parent', 'legal-parent'].includes(t.e.kind) && !d.interpretation(t.e),
  );
  const children = down.length
    ? '<button class="kin" data-do="family">К связям ' + icon('next', 13) + '</button>'
    : '';
  const lead = related
    .filter((t) => t.e.to === focus && t.e.kind !== 'spouse' && !d.interpretation(t.e))
    .map(
      ({ id, e }) =>
        '<button class="kin" data-id="' +
        id +
        '">' +
        esc(rel(e, id)) +
        ' · <b>' +
        esc(short(id)) +
        '</b></button>',
    )
    .join('');
  story.innerHTML =
    '<div class="summary">' +
    top +
    '<h2 tabindex="-1">' +
    esc(name(focus)) +
    '</h2>' +
    (hint ? '<div class="cite">' + esc(hint) + '</div>' : '') +
    (lead || children ? '<div class="lead">' + lead + children + '</div>' : '') +
    '<div class="cite refs">' +
    esc(d.readingRef(focus)) +
    '</div>' +
    '<p>' +
    esc(d.reading(focus)) +
    '</p></div>' +
    '<h3>Ближайшие связи</h3>' +
    family +
    (note(focus) ? '<p class="note">' + esc(note(focus)) + '</p>' : '') +
    '<div class="acts">' +
    routeBtn +
    btn('two', 'branch', 'Схема 2D', 'edge') +
    '</div>' +
    (rows ? '<h3>Место в перечне</h3>' + rows : '') +
    '<h3>Основания связей</h3>' +
    cite +
    '<p class="cite">Сверка относится к конкретной связи. Отсутствие записи не исключает родства.</p>';
  story.scrollTop = 0;
  if (path.length) {
    $('[data-do=prev]').disabled = !pos;
    $('[data-do=next]').disabled = pos >= path.length - 1;
    pin.innerHTML = btn('allPath', 'path', 'Показать путь', 'edge');
  }
  prepareFamily();
  $('#status').textContent = name(focus) + ' · ' + (path.length ? routeRow() : d.readingRef(focus));
}
function select(id, push = true, immediate = false) {
  if (!Object.hasOwn(B, id)) return;
  if (modal.open) modal.close();
  if (push) remember();
  // Start at the label the reader touched, including a marginal guide.
  // The expanded family and the parent map have different coordinates.
  if (!immediate && page.classList.contains('family')) {
    const source = shown.find((n) => n.id === id);
    if (source) {
      const [u, v] = m.locate(id, spread(z));
      x = source.x - u * fit * z;
      y = source.y - v * fit * z;
    }
  }
  section = -1;
  focus = id;
  fold = false;
  path = [];
  pos = 0;
  panel();
  aim(id, 0, immediate);
  if (push) persist(true);
}
function fitAll(push = true) {
  if (modal.open) modal.close();
  if (push && (focus || path.length || z > 1.001)) remember();
  section = -1;
  focus = '';
  fold = false;
  path = [];
  pos = 0;
  panel();
  fly(overview());
  persist(push);
}
function restore(s) {
  if (!s) return fitAll(false);
  focus = s.id || '';
  path = s.path || [];
  section = s.section ?? -1;
  pos = s.pos || 0;
  fold = !!s.fold;
  panel();
  story.scrollTop = s.scroll || 0;
  if (s.cam && s.W === W && s.H === H) fly(s.cam);
  else if (focus) aim(focus);
  else fly(pathFrame());
}
function follow(a, i = 0, rememberStep = true) {
  if (!a?.length) return;
  if (modal.open) modal.close();
  if (rememberStep) remember();
  section = -1;
  path = a;
  pos = clamp(i, 0, a.length - 1);
  focus = path[pos];
  fold = false;
  panel();
  aim(focus, m.main.has(focus) && !stars.includes(focus) ? (V ? 9 : 5) : 0);
  persist(rememberStep);
}
function kinRoute(a, b) {
  const direct = d.route(a, b, (e) => !d.interpretation(e));
  if (!direct || d.crossedReadings(direct)) return null;
  const options = d
    .kinshipOptions(a, b)
    .filter((r) => r.steps.every((t) => !d.interpretation(t.e)) && !d.crossedReadings(r.steps));
  const checked = options.find((r) => r.steps.every((t) => d.verified(t.e)));
  return checked?.steps || options[0]?.steps || direct;
}
function route(a, b) {
  if (a === b) return select(a);
  const steps = kinRoute(a, b);
  if (!steps) {
    inside.innerHTML =
      '<p>В этом срезе нет непрерывного пути без толкований или смешения разных чтений. Выберите другое имя.</p>';
    return;
  }
  follow([a, ...steps.map((o) => o.id)]);
}
function openDialog(head, content, search = false) {
  $('#heading').textContent = head;
  inside.innerHTML = content;
  find.hidden = !search;
  find.value = '';
  if (!modal.open) modal.showModal();
  inside.scrollTop = 0;
  if (search) find.focus();
  else $('[data-do=dismiss]').focus();
}
let picker = '',
  origin = '';
function search(mode = '', from = '') {
  picker = mode;
  origin = from;
  openDialog(
    mode === 'start'
      ? 'От кого начать?'
      : mode === 'end'
        ? 'Связь с ' + short(from) + ' · выберите имя'
        : 'Найти имя',
    '',
    true,
  );
  results();
}
function results() {
  const found = d.findPeople(find.value);
  inside.innerHTML = found.length
    ? found.map((b) => cell(b.id, d.homonymHint(b.id) || d.readingRef(b.id), 'pick')).join('')
    : '<p>Имя не найдено. Попробуйте другое написание или ссылку на стих.</p>';
  inside.scrollTop = 0;
}
find.addEventListener('input', results);

function showChapters() {
  const caps = [
    'Первое семейство',
    'Сим, Хам и Иафет',
    'Начало патриархов',
    'Иаков и Исав',
    'Двенадцать сыновей',
    'Линия к Давиду',
    'Левиты',
    'Семья Моисея',
    'Развилка двух перечней',
    'Перечень Матфея',
    'Перечень Луки',
    'Муж Марии',
    'Мать Иисуса',
    'Рождение Христа',
  ];
  openDialog(
    'Ветви рода',
    '<div class="list">' +
      order.map((id, i) => cell(id, caps[i])).join('') +
      '</div><div class="acts">' +
      btn('find', 'list', 'Все имена', 'edge') +
      btn('lines', 'book', 'Два перечня', 'edge') +
      '</div>',
  );
}
function showSources() {
  openDialog(
    'От Давида до Христа',
    '<p>Два пути проходят через разных сыновей Давида. Выберите перечень, чтобы идти по именам в направлении к Христу.</p>' +
      '<button class="r" data-do="mt"><span><b>Матфей · через Соломона</b><small>Мф 1 · от Авраама · ' +
      plural(m.M.length) +
      '</small></span>' +
      icon('right') +
      '</button>' +
      '<button class="r" data-do="lk"><span><b>Лука · через Нафана</b><small>Лк 3 · от Адама · ' +
      plural(m.L.length) +
      ' · в обратном порядке</small></span>' +
      icon('right') +
      '</button>' +
      '<h3>Раскрыть участок</h3>' +
      m.spans
        .map(
          (s, i) =>
            '<button data-span="' +
            i +
            '" class="r"><span><b>' +
            esc(short(s.from)) +
            ' → ' +
            esc(short(s.to)) +
            '</b><small>' +
            s.ref +
            ' · между ними ' +
            plural(s.ids.length - 2) +
            '</small></span>' +
            icon('right') +
            '</button>',
        )
        .join('') +
      '<p class="cite">Место в перечне не всегда означает прямое отцовство. Текст Луки читается здесь от предков к потомкам.</p>',
  );
}
function help() {
  openDialog(
    'Как читать древо',
    '<p>Ведите по листу, чтобы перемещаться. Разведите пальцы над именем или используйте колесо. Число на золотой ветви показывает, сколько имён свёрнуто. Нажмите на него или приблизьте ветвь. Раскроются промежуточные имена и боковые ветви. Для возврата нажмите «Обзор».</p><h3>Золотая линия</h3><p>Порядок имён в евангельских перечнях. После Давида верхняя ветвь на широком листе и левая на узком идёт через Соломона. Другая проходит через Нафана. Многим поколениям на общем плане соответствует один штрих. Золото не означает биологическое отцовство или статус сверки.</p><h3>Чернильные ветви</h3><p>Семьи и связи в срезе GB. Нажмите на имя. В листке человека видны роли, источник и статус каждой связи. Точки на ветви раскрываются при приближении. У края листа стрелка возле имени ведёт к родственнику за пределами экрана. Толкования не участвуют в поиске пути.</p><h3>Большая семья</h3><p>Если в книге указаны трое детей или больше, вокруг выбранного имени раскрывается семья. Подписи объясняют родство с человеком в центре. У Иакова кнопка «12 сыновей» показывает, кто родился от каждой матери, и открывает стихи Быт 35. Закройте сведения, чтобы снова увидеть ветвь на общем листе.</p><h3>Клавиатура</h3><p>Поиск открывается клавишей /. Стрелки сдвигают лист, + и − меняют масштаб. Home возвращает обзор. Escape закрывает окно или возвращает к прежнему месту.</p><div class="acts">' +
      btn('lines', 'book', 'Перечни', 'edge') +
      btn('two', 'branch', 'Схема 2D', 'edge') +
      '</div>',
  );
}

// Keep the legacy view dormant while this sheet is active. Its explicit URLs
// remain usable and switching to the printed chart passes the actual person.
const skip = document.querySelector('a.skip');
function activate() {
  active = true;
  host.hidden = false;
  base.inert = true;
  skip.inert = true;
  switchTheme(d.ownTheme() === 'dark');
  d.setNight(night);
  dimensions(true);
  page.focus({ preventScroll: true });
}
function suspend() {
  if (modal.open) modal.close();
  cancel();
  fingers.clear();
  locked = '';
  active = false;
  host.hidden = true;
  base.inert = false;
  skip.inert = false;
}
function intoChart() {
  const id = focus || null;
  suspend();

  d.enter(id, '2d');
  const url = new URL(location.href);
  for (const k of ['thread', 'step', 'pair', 'renderer', 'span']) url.searchParams.delete(k);
  try {
    history.replaceState(history.state, '', url);
  } catch {}
}
function back() {
  if (modal.open) {
    modal.close();
    return;
  }
  if (stack.length) {
    restore(stack.pop());
    persist();
  } else if (focus || path.length || z > 1) fitAll(false);
}
function pathFrame() {
  if (!path.length) return overview();
  // The fold depends on zoom, so refine the bounding rectangle.
  let n = 1,
    bounds;
  function frame(scale) {
    const pts = path.map((id) => m.locate(id, spread(scale)));
    const xs = pts.map((p) => p[0]),
      ys = pts.map((p) => p[1]);
    const [u, v, w, h] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    return { w: w - u, h: h - v, mx: (w + u) / 2, my: (h + v) / 2 };
  }
  for (let i = 0; i < 4; i++) {
    bounds = frame(n);
    n = clamp(
      Math.min(
        (W - 176) / (Math.max(1, bounds.w) * fit),
        (H - hi - lo - 160) / (Math.max(1, bounds.h) * fit),
      ),
      1,
      10,
    );
  }
  if (n <= 1.05) return overview();
  bounds = frame(n);
  return { x: W / 2 - bounds.mx * n * fit, y: (lo + H - hi - 48) / 2 - bounds.my * n * fit, z: n };
}
function showPath() {
  remember();
  focus = '';
  fold = false;
  panel();
  fly(pathFrame());
  persist(true);
}
function sonsByMother() {
  const children = neighbors('jacob')
    .filter(({ e }) => e.from === 'jacob' && e.kind === 'parent')
    .sort((a, b) => sonOrder.indexOf(a.id) - sonOrder.indexOf(b.id));
  const content = mothers
    .map((row) => {
      const [ref, verse] = d.sources.passages[row.ref];
      const group = children.filter(({ id }) => motherOf(B, id) === row);
      return (
        '<section class="mother"><h3>' +
        esc(row.name) +
        '<span>' +
        esc(ref) +
        '</span></h3>' +
        '<div>' +
        group.map(({ id }) => '<button data-id="' + id + '">' + esc(short(id)) + '</button>').join('') +
        '</div>' +
        '<details><summary>Читать стих</summary><p>' +
        esc(verse) +
        '</p></details></section>'
      );
    })
    .join('');
  openDialog(
    'Сыновья Иакова',
    content +
      '<p class="cite">Валла и Зелфа названы в тексте. Отдельных записей о них пока нет. Статус сверки каждой связи указан в семье.</p>',
  );
}
const actions = {
  sons: sonsByMother,
  passage: indexPassage,
  fit: () => fitAll(),
  two: intoChart,
  family: () => {
    if (stacked() && !fold) actions.zoom();
    const h = story.querySelector('h3');
    h.tabIndex = -1;
    h.focus({ preventScroll: true });
    story.scrollTop += h.getBoundingClientRect().top - story.getBoundingClientRect().top - 9;
  },
  theme: () => {
    switchTheme(!night);
    d.setNight(night);
    try {
      localStorage.setItem('gb-folio-theme', night ? 'dark' : 'light');
    } catch {}
  },
  find: () => search(),
  lines: showSources,
  branches: showChapters,
  help,
  route: () => search('start'),
  from: () => search('end', focus),
  in: () => buttonsScale(1.55),
  out: () => buttonsScale(1 / 1.55),
  zoom: () => {
    if (stacked()) {
      fold = !fold;
      leaf.classList.toggle('big', fold);
      labelZoom();
    }
    prepareFamily();
    aim(focus, sheet ? familyZoom : z);
    persist();
  },
  mt: () => follow(m.M),
  lk: () => follow(m.L),
  prev: () => follow(path, pos - 1, false),
  next: () => follow(path, pos + 1, false),
  allPath: showPath,
  resume: () => follow(path, pos),
  dismiss: () => modal.close(),
  back,
  close: () => {
    remember();
    focus = '';
    path = [];
    pos = 0;
    fold = false;
    panel();
    persist(true);
    page.focus({ preventScroll: true });
    renderSoon();
  },
};
function labelZoom() {
  const b = $('[data-do=zoom]'),
    txt = stacked() ? (fold ? 'Свернуть' : 'Подробнее') : 'К имени';
  b.title = txt;
  b.setAttribute('aria-label', txt);
  b.innerHTML = '<span>' + txt + '</span>' + icon('reset', 15);
  if (stacked()) b.setAttribute('aria-expanded', String(fold));
  else b.removeAttribute('aria-expanded');
}
let blockUntil = 0;
dom.addEventListener('click', (e) => {
  e.stopPropagation();
  const b = e.target.closest('button');
  if (e.target === modal) {
    const r = modal.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) modal.close();
    return;
  }
  if (page.contains(e.target) && e.detail && performance.now() < blockUntil) return;
  if (!b) {
    if (page.contains(e.target) && e.detail) {
      const id = nearby([e.clientX, e.clientY], true);
      if (id) select(id);
    }
    return;
  }
  const a = b.dataset;
  if (a.do) actions[a.do]?.();
  else if (a.gap != null) unveil(+a.gap);
  else if (a.id) select(a.id);
  else if (a.pick) {
    if (picker === 'start') search('end', a.pick);
    else if (picker === 'end') route(origin, a.pick);
    else select(a.pick);
  } else if (a.span != null) {
    const s = m.spans[+a.span],
      full = s.ref === 'Мф 1' ? m.M : m.L;
    follow(full, full.indexOf(s.from));
  }
  if (!e.detail && active && !modal.open) {
    const sameAction = (a.do === 'prev' || a.do === 'next') && $('[data-do=' + a.do + ']:not(:disabled)');
    const to =
      sameAction ||
      (focus && !b.isConnected
        ? $('#story h2')
        : focus && (a.id || a.pick || a.span || a.do === 'lk' || a.do === 'mt')
          ? $('#story h2')
          : null);
    if (to) to.focus({ preventScroll: true });
    else if (!dom.activeElement) page.focus({ preventScroll: true });
  }
});
function nearby(a, includePoint = false) {
  const u = shown.find((r) => Math.abs(a[0] - r.x) <= r.w / 2 + 4 && Math.abs(a[1] - r.y) <= r.h / 2 + 4);
  if (u) return u.guide ? '' : u.id;
  if (!includePoint) return '';
  let best = 14,
    id = '';
  for (let k of page.classList.contains('family') ? sheet?.labels.map((l) => l.id) || [] : all) {
    const delta = dist(pts[k], a);
    if (delta < best) {
      best = delta;
      id = k;
    }
  }
  return id;
}
const fingers = new Map();
let drag = false,
  startAt,
  saveTimer = 0;
function settle() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    if (active && !flight) persist();
  }, 180);
}
function pairGesture() {
  const [p, q] = [...fingers.values()];
  return { mid: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], span: Math.max(3, dist(p, q)) };
}
page.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || fingers.size >= 2) return;
  cancel();
  const pt = [e.clientX, e.clientY];
  if (!fingers.size) {
    startAt = pt;
    drag = false;
    blockUntil = 0;
  }
  fingers.set(e.pointerId, pt);
  if (fingers.size === 2) {
    locked = nearby(pairGesture().mid, true);
    drag = true;
  }
  // A primary tap must reach the same button on release.
  e.target.setPointerCapture(e.pointerId);
});
page.addEventListener('pointermove', (e) => {
  const a = fingers.get(e.pointerId);
  if (!a) return;
  const b = [e.clientX, e.clientY];
  if (fingers.size === 2) {
    const before = pairGesture();
    fingers.set(e.pointerId, b);
    const after = pairGesture();
    magnify(
      after.span / before.span,
      before.mid,
      after.mid.map((n, k) => n - before.mid[k]),
      locked,
    );
  } else {
    if (!drag && dist(startAt, b) < 4) return;
    drag = true;
    fingers.set(e.pointerId, b);
    x += b[0] - a[0];
    y += b[1] - a[1];
    limit();
    renderSoon();
  }
});
function release(e) {
  if (!fingers.delete(e.pointerId)) return;
  if (drag) blockUntil = performance.now() + 360;
  if (!fingers.size) {
    locked = '';
    settle();
    renderSoon();
  }
}
for (let event of ['pointerup', 'pointercancel', 'lostpointercapture']) page.addEventListener(event, release);
page.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    const a = [e.clientX, e.clientY];
    const v = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? H : 1);
    magnify(Math.exp(clamp(-v * (e.ctrlKey ? 0.009 : 0.0019), -0.75, 0.75)), a, [0, 0], nearby(a, true));
    settle();
  },
  { passive: false },
);
document.addEventListener(
  'keydown',
  (e) => {
    if (!active) return;
    if (e.metaKey || e.altKey || e.ctrlKey) return;
    e.stopImmediatePropagation();
    if (modal.open) {
      if (e.key === 'Escape') {
        e.preventDefault();
        modal.close();
      } else if (e.key === 'Enter' && dom.activeElement === find && !e.isComposing) {
        e.preventDefault();
        inside.querySelector('button')?.click();
      }
      return;
    }
    if (e.key === 'Escape') back();
    else if (e.key === '/') search();
    else if (e.key === '+' || e.key === '=') actions.in();
    else if (e.key === '-' || e.key === '−') actions.out();
    else if (leaf.contains(dom.activeElement)) return;
    else if (e.key === 'Home') fitAll();
    else if (e.key.startsWith('Arrow')) {
      cancel();
      x += e.key === 'ArrowRight' ? -63 : e.key === 'ArrowLeft' ? 63 : 0;
      y += e.key === 'ArrowDown' ? -63 : e.key === 'ArrowUp' ? 63 : 0;
      limit();
      renderSoon();
      settle();
    } else return;
    e.preventDefault();
  },
  true,
);
window.addEventListener(
  'popstate',
  (e) => {
    if (!e.state?.ink) {
      if (active) suspend();
      return;
    }
    e.stopImmediatePropagation();
    if (!active) activate();
    if (modal.open) modal.close();
    stack = stack.slice(0, e.state.depth);
    restore(e.state.ink);
  },
  true,
);
window.addEventListener('resize', () => {
  if (!active) return;
  cancel();
  dimensions();
  labelZoom();
  settle();
});
if (toggle) {
  const oldText = toggle.innerHTML;
  function switchLabel() {
    if (!active && toggle.getAttribute('aria-pressed') === 'true') {
      toggle.innerHTML = oldText;
      toggle.removeAttribute('aria-label');
      return;
    }
    toggle.innerHTML = icon('tree') + '<span>Древо</span>';
    toggle.setAttribute('aria-label', 'Открыть рукопись');
  }
  switchLabel();
  new MutationObserver(switchLabel).observe(toggle, { attributes: true, attributeFilter: ['aria-pressed'] });
  toggle.addEventListener(
    'click',
    (e) => {
      if (toggle.getAttribute('aria-pressed') === 'true') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      const id = d.selected();
      stack = [];
      section = -1;
      path = [];
      pos = 0;
      focus = '';
      fold = false;
      activate();
      if (id) select(id, false, true);
      else panel();
      persist(true);
    },
    true,
  );
}

if (launch) {
  activate();
  const id = d.known(entry.get('person')),
    pair = (entry.get('pair') || '').split(',').map(d.known);
  const i = Math.max(0, (parseInt(entry.get('step'), 10) || 1) - 1);
  const code = entry.get('thread');
  const segment = Number(entry.get('span')) - 1;
  if (Number.isInteger(segment) && m.spans[segment] && !id) unveil(segment, false);
  else if (code === 'mt' || code === 'lk') follow(code === 'mt' ? m.M : m.L, i, false);
  else if (code === 'kin' && pair.length === 2 && pair.every(Boolean) && pair[0] !== pair[1]) {
    const steps = kinRoute(pair[0], pair[1]);
    if (steps) follow([pair[0], ...steps.map((o) => o.id)], i, false);
    else if (id) select(id, false, true);
  } else if (id) select(id, false, true);
  if (!id && path.length && section < 0) {
    focus = '';
    panel();
    fly(pathFrame(), true);
  }
  persist();
}
document.fonts.ready.then(() => {
  metrics.clear();
  if (active && sheet) prepareFamily();
  renderSoon();
});
