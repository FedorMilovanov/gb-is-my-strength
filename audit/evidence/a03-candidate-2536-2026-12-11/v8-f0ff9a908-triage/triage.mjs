import { chromium as pw } from '/tmp/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
const PORT = process.env.PORT || 8105;
const URL = `http://127.0.0.1:${PORT}/rodosloviye/?atlas=svg`;
const out = { ts: new Date().toISOString(), url: URL };

const browser = await pw.launch({
  executablePath: '/tmp/chromium',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
  env: { ...process.env, LD_LIBRARY_PATH: '/tmp/al2023/lib' },
});

// ---------- shared page helpers ----------
const collect = () => {
  const ownerOf = el => {
    let n = el;
    while (n && n !== document.body) {
      if (n.getAttribute) {
        const f = n.getAttribute('data-g09-fan-leaf-rect');
        if (f) return 'fanleaf:' + f;
        const m = n.getAttribute('data-g09-fan-more-rect');
        if (m) return 'fanmore:' + m;
        const c = n.getAttribute('data-g09-cluster-node');
        if (c) return 'cluster:' + c;
        const l = n.getAttribute('data-g09-legal-spine');
        if (l) return 'legal:' + l;
        const s = n.getAttribute('data-g09-spine-segment');
        if (s) return 'spine:' + s;
        if (n.tagName === 'BUTTON') return 'button:' + (n.getAttribute('aria-label') || (n.textContent || '').trim()).slice(0, 28);
        if (n.getAttribute('data-spatial-hit') === 'true') return 'hit:' + (n.getAttribute('aria-label') || n.tagName).slice(0, 28);
      }
      n = n.parentElement;
    }
    return 'other:' + el.tagName;
  };
  const rect = el => { const b = el.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; };
  const items = [];
  // scene nodes: group envelope + painted child
  for (const el of document.querySelectorAll('[data-spatial-hit="true"]')) {
    const env = rect(el);
    const kids = [...el.querySelectorAll('rect,circle,line,path,text')].filter(k => getComputedStyle(k).pointerEvents !== 'none');
    let painted = null;
    for (const k of kids) {
      const kb = rect(k);
      if (!kb.w && !kb.h) continue;
      painted = painted ? { l: Math.min(painted.l, kb.l), t: Math.min(painted.t, kb.t), r: Math.max(painted.r, kb.r), b: Math.max(painted.b, kb.b) } : { l: kb.l, t: kb.t, r: kb.r, b: kb.b };
    }
    items.push({ kind: 'scene', id: ownerOf(el), env, painted: painted || env });
  }
  // chrome controls (topbar / stage toolbars / rails)
  for (const el of document.querySelectorAll('button, [role="button"]')) {
    if (el.closest('[data-g09-scene]')) continue; // scene nodes already collected
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') continue;
    const r = rect(el);
    if (r.w < 8 || r.h < 8) continue;
    items.push({ kind: 'chrome', id: ownerOf(el), env: r, painted: r });
  }
  return items;
};

const classify = (items, maxPairs = 140) => {
  const inter = (A, B) => {
    const l = Math.max(A.l, B.l), t = Math.max(A.t, B.t), r = Math.min(A.r, B.r), b = Math.min(A.b, B.b);
    return r > l && b > t ? { l, t, r, b, w: r - l, h: b - t, area: (r - l) * (b - t) } : null;
  };
  const pairs = [];
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const A = items[i], B = items[j];
      if (A.id === B.id) continue;
      const iv = inter(A.env, B.env);
      if (!iv || iv.area < 4) continue;
      // does the *painted* geometry actually intersect too?
      const pv = inter(A.painted, B.painted);
      pairs.push({ A, B, iv, paintedOverlap: !!pv, paintedArea: pv ? Math.round(pv.area) : 0 });
    }
  }
  pairs.sort((a, b) => b.iv.area - a.iv.area);
  return pairs.slice(0, maxPairs);
};

async function triage(page, label) {
  await page.evaluate(() => document.querySelector('[data-g09-scene="l0"]')?.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(500);
  const items = await page.evaluate(collect);
  const pairs = await page.evaluate(({ items, maxPairs }) => {
    const ownerOf = el => {
      let n = el;
      while (n && n !== document.body) {
        if (n.getAttribute) {
          const f = n.getAttribute('data-g09-fan-leaf-rect'); if (f) return 'fanleaf:' + f;
          const m = n.getAttribute('data-g09-fan-more-rect'); if (m) return 'fanmore:' + m;
          const c = n.getAttribute('data-g09-cluster-node'); if (c) return 'cluster:' + c;
          const l = n.getAttribute('data-g09-legal-spine'); if (l) return 'legal:' + l;
          if (n.tagName === 'BUTTON') return 'button:' + (n.getAttribute('aria-label') || (n.textContent || '').trim()).slice(0, 28);
          if (n.getAttribute('data-spatial-hit') === 'true') return 'hit:' + (n.getAttribute('aria-label') || n.tagName).slice(0, 28);
        }
        n = n.parentElement;
      }
      return 'other:' + el.tagName;
    };
    const inter = (A, B) => { const l = Math.max(A.l, B.l), t = Math.max(A.t, B.t), r = Math.min(A.r, B.r), b = Math.min(A.b, B.b); return r > l && b > t ? { l, t, r, b, w: r - l, h: b - t, area: (r - l) * (b - t) } : null; };
    const res = [];
    for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
      const A = items[i], B = items[j];
      if (A.id === B.id) continue;
      const iv = inter(A.env, B.env); if (!iv || iv.area < 4) continue;
      const pv = inter(A.painted, B.painted);
      // sample points inside the intersection
      const pts = [[0.5, 0.5], [0.25, 0.5], [0.75, 0.5], [0.5, 0.25], [0.5, 0.75]].map(([fx, fy]) => ({ x: Math.round(iv.l + iv.w * fx), y: Math.round(iv.t + iv.h * fy) }));
      const samples = pts.map(p => {
        const top = document.elementFromPoint(p.x, p.y);
        return { x: p.x, y: p.y, top: top ? ownerOf(top) : 'none' };
      });
      const counts = {};
      for (const s of samples) counts[s.top] = (counts[s.top] || 0) + 1;
      const topId = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
      let verdict;
      if (topId === A.id) verdict = 'B-under-A';
      else if (topId === B.id) verdict = 'A-under-B';
      else if (topId.startsWith('other:') || topId === 'none') verdict = 'third-party/dead';
      else verdict = 'third-party:' + topId;
      res.push({ a: A.id, b: B.id, aKind: A.kind, bKind: B.kind, area: Math.round(iv.area), painted: !!pv, paintedArea: pv ? Math.round(pv.area) : 0, verdict, winner: topId, samples });
    }
    res.sort((x, y) => y.area - x.area);
    return res.slice(0, maxPairs);
  }, { items, maxPairs: 140 });

  // aggregate
  const agg = {};
  for (const p of pairs) agg[p.verdict.split(':')[0]] = (agg[p.verdict.split(':')[0]] || 0) + 1;
  out[label] = { items: items.length, sceneItems: items.filter(i => i.kind === 'scene').length, chromeItems: items.filter(i => i.kind === 'chrome').length, pairs: pairs.length, agg, top: pairs.slice(0, 12) };
}

// ---------- desktop / mobile / landscape triage ----------
for (const [w, h, name] of [[1440, 1000, 'desktop'], [390, 844, 'mobile'], [844, 390, 'landscape']]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 900 });
  const page = await ctx.newPage();
  await page.goto(URL, { waitUntil: 'networkidle', timeout: 90000 });
  await page.waitForTimeout(800);
  await triage(page, name);
  await page.screenshot({ path: `/tmp/shots8/${name}-triage.png` });
  await ctx.close();
}

// ---------- F-C2: theme toggle validity + header overlap ----------
const themeProbe = async (page, label) => {
  return await page.evaluate(() => {
    const t = document.querySelector('#themeToggle');
    const info = el => {
      if (!el) return null;
      const b = el.getBoundingClientRect(); const cs = getComputedStyle(el);
      return { l: +b.left.toFixed(1), t: +b.top.toFixed(1), w: +b.width.toFixed(1), h: +b.height.toFixed(1), display: cs.display, visibility: cs.visibility, opacity: cs.opacity, pe: cs.pointerEvents, inViewport: b.width > 0 && b.height > 0 && b.top >= 0 && b.bottom <= innerHeight && b.left >= 0 && b.right <= innerWidth, label: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 30) };
    };
    const controls = [...document.querySelectorAll('button, [role="button"], a[href]')].filter(el => {
      if (t && (el === t || el.contains(t) || t.contains(el))) return false;
      const b = el.getBoundingClientRect(); const cs = getComputedStyle(el);
      return b.width > 8 && b.height > 8 && cs.display !== 'none' && cs.visibility !== 'hidden' && cs.opacity !== '0';
    }).map(el => ({ el, r: el.getBoundingClientRect(), name: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 26) }));
    const tb = t ? t.getBoundingClientRect() : null;
    const overlaps = [];
    if (tb && tb.width > 0 && tb.height > 0) {
      for (const c of controls) {
        const l = Math.max(tb.left, c.r.left), r = Math.min(tb.right, c.r.right), tp = Math.max(tb.top, c.r.top), b = Math.min(tb.bottom, c.r.bottom);
        if (r > l && b > tp) {
          const cx = Math.round((l + r) / 2), cy = Math.round((tp + b) / 2);
          const top = document.elementFromPoint(cx, cy);
          overlaps.push({ with: c.name, area: Math.round((r - l) * (b - tp)), cx, cy, topEl: top ? (top.tagName + '|' + (top.getAttribute('aria-label') || top.id || top.className || '').toString().slice(0, 30)) : 'none', topIsToggle: top ? (top === t || t.contains(top)) : false });
        }
      }
    }
    return { toggle: info(t), controlsInHeader: controls.filter(c => c.r.top < 120).length, overlaps };
  });
};
for (const [w, h, name] of [[1440, 1000, 'desktop'], [390, 844, 'mobile'], [844, 390, 'landscape']]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 900 });
  const page = await ctx.newPage();
  await page.goto(URL, { waitUntil: 'networkidle', timeout: 90000 });
  await page.waitForTimeout(500);
  out['theme_' + name + '_top'] = await themeProbe(page, name);
  await page.evaluate(() => document.querySelector('[data-g09-scene="l0"]')?.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(800);
  out['theme_' + name + '_scrolled'] = await themeProbe(page, name);
  const t = await page.$('#themeToggle');
  if (t) {
    const b = await t.boundingBox();
    if (b && b.width > 0 && b.height > 0) {
      await t.click({ timeout: 3000 }).catch(() => {});
      await page.waitForTimeout(700);
      out['theme_' + name + '_afterClick'] = await themeProbe(page, name);
    }
  }
  await ctx.close();
}

await browser.close();
fs.mkdirSync('/tmp/shots8', { recursive: true });
fs.writeFileSync('/tmp/shots8/triage.json', JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 1).slice(0, 7000));
