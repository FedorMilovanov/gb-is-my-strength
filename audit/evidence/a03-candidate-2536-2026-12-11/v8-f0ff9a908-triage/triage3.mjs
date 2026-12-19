import { chromium as pw } from '/tmp/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
const PORT = process.env.PORT || 8105;
const URL = `http://127.0.0.1:${PORT}/rodosloviye/?atlas=svg`;
const out = { ts: new Date().toISOString() };
const browser = await pw.launch({ executablePath: '/tmp/chromium', args: ['--no-sandbox', '--disable-dev-shm-usage'], env: { ...process.env, LD_LIBRARY_PATH: '/tmp/al2023/lib' } });

const auditPainted = () => {
  const ownerOf = el => {
    let n = el;
    while (n && n !== document.body) {
      if (n.getAttribute) {
        if (n.getAttribute('data-g09-fan-leaf-rect')) return 'fanleaf:' + n.getAttribute('data-g09-fan-leaf-rect');
        if (n.getAttribute('data-g09-fan-more-rect')) return 'fanmore:' + n.getAttribute('data-g09-fan-more-rect');
        if (n.getAttribute('data-g09-cluster-node')) return 'cluster:' + n.getAttribute('data-g09-cluster-node');
        if (n.getAttribute('data-g09-legal-spine')) return 'legal:' + n.getAttribute('data-g09-legal-spine');
        if (n.tagName === 'BUTTON') return 'button:' + (n.getAttribute('aria-label') || (n.textContent || '').trim()).slice(0, 26);
        if (n.getAttribute('data-spatial-hit') === 'true') return 'hit:' + (n.getAttribute('aria-label') || n.tagName).slice(0, 26);
      }
      n = n.parentElement;
    }
    return 'other:' + el.tagName;
  };
  const res = [];
  const seen = new Set();
  for (const el of document.querySelectorAll('[data-spatial-hit="true"]')) {
    const id = ownerOf(el);
    if (seen.has(id)) continue; seen.add(id);
    const env = el.getBoundingClientRect();
    if (env.width < 2 || env.height < 2) continue;
    // painted geometry: union of children that are not pointer-events:none
    let u = null;
    for (const k of el.querySelectorAll('rect,circle,line,path,text,ellipse')) {
      if (getComputedStyle(k).pointerEvents === 'none') continue;
      const b = k.getBoundingClientRect();
      if (!b.width && !b.height) continue;
      u = u ? { l: Math.min(u.l, b.left), t: Math.min(u.t, b.top), r: Math.max(u.r, b.right), b: Math.max(u.b, b.bottom) } : { l: b.left, t: b.top, r: b.right, b: b.bottom };
    }
    const painted = u || { l: env.left, t: env.top, r: env.right, b: env.bottom };
    const grid = (R) => {
      let own = 0, total = 0; const blockers = {};
      for (const fy of [0.1, 0.3, 0.5, 0.7, 0.9]) for (const fx of [0.1, 0.3, 0.5, 0.7, 0.9]) {
        const x = Math.round(R.l + (R.r - R.l) * fx), y = Math.round(R.t + (R.b - R.t) * fy);
        if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
        total++;
        const top = document.elementFromPoint(x, y);
        const o = top ? ownerOf(top) : 'none';
        if (o === id) own++; else blockers[o] = (blockers[o] || 0) + 1;
      }
      return { total, own, usable: total ? +(own / total).toFixed(2) : null, blockers };
    };
    res.push({ id, kind: el.hasAttribute('data-g09-fan-leaf-rect') ? 'leaf' : el.hasAttribute('data-g09-cluster-node') ? 'cluster' : el.hasAttribute('data-g09-legal-spine') ? 'legal' : 'node', env: { w: Math.round(env.width), h: Math.round(env.height) }, painted: { w: Math.round(painted.r - painted.l), h: Math.round(painted.b - painted.t) }, paintedGrid: grid(painted), envGrid: grid({ l: env.left, t: env.top, r: env.right, b: env.bottom }) });
  }
  // chrome: floating controls only (fixed position)
  for (const el of document.querySelectorAll('button')) {
    if (el.closest('[data-g09-scene]')) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') continue;
    const b = el.getBoundingClientRect();
    if (b.width < 10 || b.height < 10) continue;
    const id = ownerOf(el);
    if (seen.has(id)) continue; seen.add(id);
    const g = gridOf(el, id);
    res.push({ id, kind: 'chrome:' + cs.position, rect: { l: Math.round(b.left), t: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height) }, ...g });
    function gridOf(node, nodeId) {
      let own = 0, total = 0; const blockers = {};
      for (const fy of [0.15, 0.5, 0.85]) for (const fx of [0.15, 0.5, 0.85]) {
        const x = Math.round(b.left + b.width * fx), y = Math.round(b.top + b.height * fy);
        if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
        total++;
        const top = document.elementFromPoint(x, y);
        const o = top ? ownerOf(top) : 'none';
        if (o === nodeId) own++; else blockers[o] = (blockers[o] || 0) + 1;
      }
      return { grid: { total, own, usable: total ? +(own / total).toFixed(2) : null, blockers } };
    }
  }
  return res;
};

for (const [w, h, name] of [[1440, 1000, 'desktop'], [390, 844, 'mobile'], [844, 390, 'landscape']]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 900 });
  const page = await ctx.newPage();
  await page.goto(URL, { waitUntil: 'networkidle', timeout: 90000 });
  await page.evaluate(() => document.querySelector('[data-g09-scene="l0"]')?.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(800);
  const items = await page.evaluate(auditPainted);
  const scenes = items.filter(i => !i.kind.startsWith('chrome'));
  const chrome = items.filter(i => i.kind.startsWith('chrome'));
  out[name] = {
    sceneNodes: scenes.length,
    paintedOk: scenes.filter(i => i.paintedGrid.usable === 1).length,
    paintedBlocked: scenes.filter(i => i.paintedGrid.usable !== null && i.paintedGrid.usable < 1).length,
    envBlockedOnly: scenes.filter(i => i.paintedGrid.usable === 1 && i.envGrid.usable < 1).length,
    worstPainted: scenes.filter(i => i.paintedGrid.usable < 1).sort((a, b) => a.paintedGrid.usable - b.paintedGrid.usable).slice(0, 8).map(i => ({ id: i.id, kind: i.kind, usable: i.paintedGrid.usable, blockers: i.paintedGrid.blockers, painted: i.painted })),
    chrome: chrome.map(c => ({ id: c.id, kind: c.kind, rect: c.rect, usable: c.grid.usable, blockers: c.grid.blockers })),
  };
  // click tests on the two lowest-scoring chrome controls and one blocked scene node
  const tests = [];
  for (const c of chrome.filter(c => c.grid.usable < 1).slice(0, 2)) {
    const cx = Math.round(c.rect.l + c.rect.w / 2), cy = Math.round(c.rect.t + c.rect.h / 2);
    const before = await page.evaluate(() => ({ theme: document.documentElement.getAttribute('data-theme') || document.body.className.slice(0, 30), search: !!document.querySelector('input[type="search"]:focus, [role="search"] input:focus') }));
    await page.mouse.click(cx, cy);
    await page.waitForTimeout(600);
    const after = await page.evaluate(() => ({ theme: document.documentElement.getAttribute('data-theme') || document.body.className.slice(0, 30), search: !!document.querySelector('input[type="search"]:focus, [role="search"] input:focus'), dialog: !!document.querySelector('[role="dialog"], dialog[open]') }));
    tests.push({ control: c.id, cx, cy, changed: JSON.stringify(before) !== JSON.stringify(after), before, after });
  }
  out[name].clickTests = tests;
  await ctx.close();
}
await browser.close();
fs.writeFileSync('/tmp/shots8/triage3.json', JSON.stringify(out, null, 2));
for (const k of ['desktop', 'mobile', 'landscape']) {
  const v = out[k];
  console.log(k, JSON.stringify({ sceneNodes: v.sceneNodes, paintedOk: v.paintedOk, paintedBlocked: v.paintedBlocked, envBlockedOnly: v.envBlockedOnly, clickTests: v.clickTests }));
  console.log('  worst', JSON.stringify(v.worstPainted.slice(0, 3)));
  console.log('  chrome', JSON.stringify(v.chrome.slice(0, 6)));
}
