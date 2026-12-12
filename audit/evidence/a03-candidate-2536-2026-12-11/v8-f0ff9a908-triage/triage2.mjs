import { chromium as pw } from '/tmp/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
const PORT = process.env.PORT || 8105;
const URL = `http://127.0.0.1:${PORT}/rodosloviye/?atlas=svg`;
const out = { ts: new Date().toISOString() };

const browser = await pw.launch({ executablePath: '/tmp/chromium', args: ['--no-sandbox', '--disable-dev-shm-usage'], env: { ...process.env, LD_LIBRARY_PATH: '/tmp/al2023/lib' } });

const audit = () => {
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
  const nodes = [];
  const seen = new Set();
  const push = (el, kind) => {
    const id = ownerOf(el);
    if (seen.has(id)) return; seen.add(id);
    const b = el.getBoundingClientRect();
    if (b.width < 2 || b.height < 2) return;
    nodes.push({ id, kind, l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height });
  };
  for (const el of document.querySelectorAll('[data-spatial-hit="true"]')) push(el, 'scene');
  for (const el of document.querySelectorAll('[data-g09-fan-leaf-rect], [data-g09-fan-more-rect]')) push(el, 'leaf');
  for (const el of document.querySelectorAll('button')) {
    if (el.closest('[data-g09-scene]')) continue;
    const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') continue;
    const b = el.getBoundingClientRect(); if (b.width < 10 || b.height < 10) continue;
    push(el, 'chrome');
  }
  const res = [];
  for (const n of nodes) {
    if (n.r < 0 || n.b < 0 || n.l > innerWidth || n.t > innerHeight) { res.push({ ...n, visible: false }); continue; }
    const xs = [0.15, 0.5, 0.85], ys = [0.2, 0.5, 0.8];
    let own = 0, total = 0; const blockers = {};
    for (const fy of ys) for (const fx of xs) {
      const x = Math.round(n.l + n.w * fx), y = Math.round(n.t + n.h * fy);
      if (x < 0 || y < 0 || x > innerWidth - 1 || y > innerHeight - 1) continue;
      total++;
      const top = document.elementFromPoint(x, y);
      const o = top ? ownerOf(top) : 'none';
      if (o === n.id) own++; else blockers[o] = (blockers[o] || 0) + 1;
    }
    res.push({ ...n, visible: true, samples: total, ownSamples: own, usable: total ? +(own / total).toFixed(2) : null, blockers });
  }
  return res;
};

async function run(w, h, name, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 900 });
  const page = await ctx.newPage();
  await page.goto(URL, { waitUntil: 'networkidle', timeout: 90000 });
  await page.waitForTimeout(700);
  if (opts.enter) {
    const p = await page.evaluate(n => {
      const el = [...document.querySelectorAll('[data-g09-cluster-node]')].find(e => (e.getAttribute('aria-label') || '').includes(n));
      if (!el) return null; const b = el.getBoundingClientRect();
      return { x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2) };
    }, opts.enter);
    if (p) { await page.mouse.click(p.x, p.y); await page.waitForTimeout(1100); }
  }
  await page.evaluate(() => document.querySelector('[data-g09-scene]')?.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(600);
  const nodes = await page.evaluate(audit);
  const visible = nodes.filter(n => n.visible);
  const blocked = visible.filter(n => n.usable !== null && n.usable < 1);
  out[name] = {
    total: nodes.length, visible: visible.length,
    fullyUsable: visible.filter(n => n.usable === 1).length,
    partiallyBlocked: blocked.length,
    byKind: visible.reduce((a, n) => { const k = n.kind + (n.usable === 1 ? ':ok' : ':blocked'); a[k] = (a[k] || 0) + 1; return a; }, {}),
    worst: blocked.sort((a, b) => a.usable - b.usable).slice(0, 10).map(n => ({ id: n.id, kind: n.kind, usable: n.usable, w: +n.w.toFixed(1), h: +n.h.toFixed(1), blockers: n.blockers })),
  };
  if (opts.clickWorst) {
    const target = blocked.filter(n => n.kind === 'scene').sort((a, b) => a.usable - b.usable)[0];
    if (target) {
      const before = await page.evaluate(() => ({ scene: document.querySelector('[data-g09-scene]')?.getAttribute('data-g09-scene'), panel: !!document.querySelector('[data-genealogy-relation-details]'), h: (document.querySelector('.g09-topbar__breadcrumbs')?.textContent || '').slice(0, 40) }));
      await page.mouse.click(Math.round(target.l + target.w / 2), Math.round(target.t + target.h / 2));
      await page.waitForTimeout(900);
      const after = await page.evaluate(() => ({ scene: document.querySelector('[data-g09-scene]')?.getAttribute('data-g09-scene'), panel: !!document.querySelector('[data-genealogy-relation-details]'), h: (document.querySelector('.g09-topbar__breadcrumbs')?.textContent || '').slice(0, 40), detail: !!document.querySelector('[data-g09-detail], .g09-detail'), body: document.body.innerText.slice(0, 0) }));
      out[name].clickWorst = { target: target.id, before, after, changed: JSON.stringify(before) !== JSON.stringify(after) };
    }
  }
  await page.screenshot({ path: `/tmp/shots8/${name}-audit.png` });
  await ctx.close();
}

await run(1440, 1000, 'desktop', { clickWorst: true });
await run(390, 844, 'mobile');
await run(844, 390, 'landscape');
await run(1440, 1000, 'desktop_l1_tribes', { enter: '12 колен Израиля', clickWorst: true });

await browser.close();
fs.writeFileSync('/tmp/shots8/triage2.json', JSON.stringify(out, null, 2));
for (const [k, v] of Object.entries(out)) console.log(k, JSON.stringify({ total: v.total, visible: v.visible, fully: v.fullyUsable, blocked: v.partiallyBlocked, byKind: v.byKind, clickWorst: v.clickWorst }).slice(0, 700));
