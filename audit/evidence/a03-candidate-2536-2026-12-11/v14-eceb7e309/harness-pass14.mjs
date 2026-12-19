import { chromium } from '/tmp/infra/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';

const BASE = process.env.BASE || 'http://127.0.0.1:8113';
const OUT = '/tmp/pw14';
const args = ['--no-sandbox', '--disable-dev-shm-usage', '--disable-setuid-sandbox', '--disable-gpu', '--font-render-hinting=none'];
const results = { base: BASE, source: process.env.SOURCE_SHA || '' };
const browser = await chromium.launch({ executablePath: '/tmp/chromium', args });
const r1 = v => +v.toFixed(1);

async function open(w, h, { mobile = false, url = '/rodosloviye/?atlas=svg', scroll = true, waitSpatial = true } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: mobile, hasTouch: mobile, colorScheme: 'light' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e).slice(0, 160)));
  const t0 = Date.now();
  await page.goto(`${BASE}${url}`, { waitUntil: 'networkidle', timeout: 90000 });
  const loadMs = Date.now() - t0;
  if (waitSpatial) {
    await page.locator('[data-g09-spatial]').waitFor({ state: 'visible', timeout: 60000 });
  } else {
    await page.locator('.react-flow__node, [data-g09-spatial]').first().waitFor({ state: 'attached', timeout: 60000 }).catch(() => {});
  }
  const readyMs = Date.now() - t0;
  if (scroll) {
    await page.locator('[data-g09-spatial]').evaluate(el => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
    await page.waitForTimeout(600);
  }
  return { ctx, page, errors, loadMs, readyMs };
}

const sceneInfo = () => {
  const spatial = document.querySelector('[data-g09-spatial]');
  const anchor = document.querySelector('[data-g09-anchor]');
  const txt = anchor ? [...anchor.querySelectorAll('*')].find(n => !n.children.length && (n.textContent || '').trim()) : null;
  const rr = txt ? (() => { const g = document.createRange(); g.selectNodeContents(txt); return g.getBoundingClientRect(); })() : null;
  const m = (() => { let el = anchor; while (el && el !== document.body) { const t = getComputedStyle(el).transform;
    if (t && t.startsWith('matrix')) { const p = t.match(/matrix\(([^)]+)\)/)[1].split(',').map(Number); return p[0]; } el = el.parentElement; } return null; })();
  return {
    scale: m ? +m.toFixed(4) : null,
    anchor: anchor ? (() => { const b = anchor.getBoundingClientRect(); return { w: +b.width.toFixed(1), h: +b.height.toFixed(1) }; })() : null,
    nameFont: txt ? getComputedStyle(txt).fontSize : null,
    nameRendered: rr ? { w: +rr.width.toFixed(1), h: +rr.height.toFixed(1) } : null,
    level: spatial?.getAttribute('data-g09-level') ?? null,
    stage: spatial ? (() => { const b = spatial.getBoundingClientRect(); return { w: Math.round(b.width), h: Math.round(b.height) }; })() : null,
  };
};

async function leavesInfo(page) {
  return page.evaluate(() => {
    const l = [...document.querySelectorAll('[data-g09-fan-leaf-rect]')].map(el => { const b = el.getBoundingClientRect(); return { w: b.width, h: b.height }; });
    const m = [...document.querySelectorAll('[data-g09-fan-more-rect]')].map(el => { const b = el.getBoundingClientRect(); return { w: b.width, h: b.height }; });
    const all = [...l, ...m];
    return { leaves: l.length, chips: m.length, minW: all.length ? +Math.min(...all.map(x => x.w)).toFixed(1) : null,
      minH: all.length ? +Math.min(...all.map(x => x.h)).toFixed(1) : null, below36: all.filter(x => x.w < 36 || x.h < 36).length };
  });
}

// ---------- A. geometry ----------
for (const [tag, w, h] of [['1440x1000', 1440, 1000], ['1024x768', 1024, 768], ['768x1024', 768, 1024]]) {
  const { ctx, page, errors, readyMs } = await open(w, h);
  const out = { pageErrors: errors, readyMs };
  try {
    out.scene = await page.evaluate(sceneInfo);
    out.fan = await leavesInfo(page);
    await page.screenshot({ path: `${OUT}/l0-${tag}.png` });
  } catch (e) { out.error = String(e).slice(0, 300); }
  results['l0-' + tag] = out;
  await ctx.close();
}

// ---------- B. portrait REF09 + floating chrome ----------
{
  const { ctx, page, errors, readyMs } = await open(390, 844, { mobile: true });
  const out = { pageErrors: errors, readyMs };
  try {
    if (!await page.locator('[data-g09-quick-cluster="abraham-descendants"]').count()) {
      await page.locator('[data-g09-nav-toggle]').click(); await page.waitForTimeout(400);
    }
    await page.locator('[data-g09-quick-cluster="abraham-descendants"]').click();
    await page.locator('[data-g09-scene="l1-abraham-family"]').waitFor({ state: 'visible', timeout: 20000 });
    await page.waitForTimeout(700);
    out.ref09 = await page.evaluate(() => {
      const cards = [...document.querySelectorAll('[data-g09-family-person]')].map(el => {
        const b = el.getBoundingClientRect();
        const t = [...el.querySelectorAll('*')].filter(n => !n.children.length && (n.textContent || '').trim());
        const sizes = t.map(n => parseFloat(getComputedStyle(n).fontSize)).filter(v => v > 0);
        return { w: b.width, h: b.height, font: sizes.length ? Math.max(...sizes) : null,
          inScreen: b.y < 844 && b.y + b.height > 0 && b.x < 390 && b.x + b.width > 0 };
      });
      const fc = document.querySelector('#gbFloatingControls');
      const fcb = fc ? fc.getBoundingClientRect() : null;
      const mcp = [...document.querySelectorAll('.mcp-top, .mcp-search')].filter(el => el.offsetWidth > 0).map(el => {
        const r = el.getBoundingClientRect(); return { cls: String(el.className).slice(0, 20), x: r.x, y: r.y, w: r.width, h: r.height }; });
      const ov = (a, b) => { const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x); const hh = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y); return w > 0 && hh > 0 ? Math.round(w * hh) : 0; };
      const fcBox = fcb ? { x: fcb.x, y: fcb.y, w: fcb.width, h: fcb.height } : null;
      return {
        cards: cards.length, inScreen: cards.filter(c => c.inScreen).length,
        minW: cards.length ? +Math.min(...cards.map(c => c.w)).toFixed(1) : null,
        minH: cards.length ? +Math.min(...cards.map(c => c.h)).toFixed(1) : null,
        fonts: [...new Set(cards.map(c => c.font).filter(Boolean))].sort((a, b) => a - b),
        below36: cards.filter(c => c.w < 36 || c.h < 36).length,
        floating: fcBox ? { x: +fcBox.x.toFixed(1), y: +fcBox.y.toFixed(1), w: Math.round(fcBox.w), h: Math.round(fcBox.h),
          collisions: mcp.map(m => ({ cls: m.cls, area: ov(fcBox, m) })).filter(c => c.area > 0) } : null,
      };
    });
    await page.screenshot({ path: `${OUT}/ref09-390x844.png` });
  } catch (e) { out.error = String(e).slice(0, 400); }
  results.portrait = out;
  await ctx.close();
}

// ---------- C. landscape REF09 ----------
{
  const { ctx, page, errors, readyMs } = await open(844, 390);
  const out = { pageErrors: errors, readyMs };
  try {
    out.sceneL0 = await page.evaluate(sceneInfo);
    if (!await page.locator('[data-g09-quick-cluster="abraham-descendants"]').count()) {
      await page.locator('[data-g09-nav-toggle]').click(); await page.waitForTimeout(400);
    }
    await page.locator('[data-g09-quick-cluster="abraham-descendants"]').click();
    await page.waitForTimeout(900);
    out.ref09 = await page.evaluate(() => {
      const cards = [...document.querySelectorAll('[data-g09-family-person]')].map(el => {
        const b = el.getBoundingClientRect();
        const t = [...el.querySelectorAll('*')].find(n => !n.children.length && (n.textContent || '').trim());
        const rr = t ? (() => { const g = document.createRange(); g.selectNodeContents(t); return g.getBoundingClientRect(); })() : null;
        return { w: +b.width.toFixed(1), h: +b.height.toFixed(1), font: t ? getComputedStyle(t).fontSize : null, textH: rr ? +rr.height.toFixed(1) : null };
      });
      const anchor = document.querySelector('[data-g09-family-person]');
      const scale = (() => { let el = anchor; while (el && el !== document.body) { const t = getComputedStyle(el).transform;
        if (t && t.startsWith('matrix')) return +t.match(/matrix\(([^)]+)\)/)[1].split(',')[0]; el = el.parentElement; } return null; })();
      return { cards: cards.length, minW: cards.length ? +Math.min(...cards.map(c => c.w)).toFixed(1) : null,
        minH: cards.length ? +Math.min(...cards.map(c => c.h)).toFixed(1) : null,
        textH: [...new Set(cards.map(c => c.textH))], scale: scale ? +scale.toFixed(4) : null,
        below36: cards.filter(c => c.w < 36 || c.h < 36).length };
    });
    await page.screenshot({ path: `${OUT}/ref09-844x390.png` });
  } catch (e) { out.error = String(e).slice(0, 400); }
  results.landscape = out;
  await ctx.close();
}

// ---------- D. REF06 ----------
for (const [tag, w, h, mob] of [['1440x1000', 1440, 1000, false], ['390x844', 390, 844, true]]) {
  const { ctx, page, errors } = await open(w, h, { mobile: mob });
  const out = { pageErrors: errors };
  try {
    if (!await page.locator('[data-g09-quick-cluster="tribes-12"]').count()) {
      await page.locator('[data-g09-nav-toggle]').click(); await page.waitForTimeout(400);
    }
    await page.locator('[data-g09-quick-cluster="tribes-12"]').click();
    await page.waitForTimeout(900);
    out.tribes = await page.evaluate(() => {
      const sons = [...document.querySelectorAll('[data-g09-tribe-son]')].map(el => {
        const b = el.getBoundingClientRect();
        const t = [...el.querySelectorAll('*')].find(n => !n.children.length && (n.textContent || '').trim());
        const rr = t ? (() => { const g = document.createRange(); g.selectNodeContents(t); return g.getBoundingClientRect(); })() : null;
        return { w: +b.width.toFixed(1), h: +b.height.toFixed(1), font: t ? getComputedStyle(t).fontSize : null, textH: rr ? +rr.height.toFixed(1) : null };
      });
      return { count: sons.length, minW: sons.length ? Math.min(...sons.map(s => s.w)) : null,
        minH: sons.length ? Math.min(...sons.map(s => s.h)) : null,
        fonts: [...new Set(sons.map(s => s.font))], textHeights: [...new Set(sons.map(s => s.textH))],
        below36: sons.filter(s => s.w < 36 || s.h < 36).length };
    });
    await page.screenshot({ path: `${OUT}/ref06-${tag}.png` });
  } catch (e) { out.error = String(e).slice(0, 300); }
  results['ref06-' + tag] = out;
  await ctx.close();
}

// ---------- E. default entry ----------
{
  const { ctx, page, errors } = await open(1440, 1000, { url: '/rodosloviye/', scroll: false, waitSpatial: false });
  const out = { pageErrors: errors };
  try {
    out.default = await page.evaluate(() => {
      const nodes = [...document.querySelectorAll('.react-flow__node')].filter(el => el.getBoundingClientRect().width > 0);
      const canvas = document.querySelector('.genealogy-canvas');
      const cr = canvas?.getBoundingClientRect();
      const area = nodes.reduce((s, el) => { const r = el.getBoundingClientRect(); return s + r.width * r.height; }, 0);
      return { spatial: !!document.querySelector('[data-g09-spatial]'), classicNodes: nodes.length,
        cardsAreaShare: cr ? +((area / (cr.width * cr.height)) * 100).toFixed(2) : null,
        url: location.pathname + location.search };
    });
  } catch (e) { out.error = String(e).slice(0, 200); }
  results.entry = out;
  await ctx.close();
}

// ---------- F. payload + interaction cost ----------
{
  const { ctx, page, errors, loadMs, readyMs } = await open(1440, 1000);
  const out = { pageErrors: errors, loadMs, readyMs };
  try {
    out.payload = await page.evaluate(() => {
      const res = performance.getEntriesByType('resource');
      const js = res.filter(r => r.name.endsWith('.js'));
      const css = res.filter(r => r.name.endsWith('.css'));
      const sum = arr => arr.reduce((s, r) => s + (r.encodedBodySize || r.transferSize || 0), 0);
      const top = js.map(r => ({ f: r.name.split('/').pop().slice(0, 48), kb: Math.round((r.encodedBodySize || r.transferSize || 0) / 1024) }))
        .sort((a, b) => b.kb - a.kb).slice(0, 6);
      return { jsFiles: js.length, jsKb: Math.round(sum(js) / 1024), cssKb: Math.round(sum(css) / 1024), topJs: top,
        paint: (() => { const p = performance.getEntriesByType('paint'); const f = p.find(x => x.name === 'first-contentful-paint'); return f ? Math.round(f.startTime) : null; })() };
    });
    // cluster open latency (in-page timing)
    out.clusterOpen = await page.evaluate(async () => {
      const t0 = performance.now();
      const btn = document.querySelector('[data-g09-cluster-node="tribes-12"]') || document.querySelector('[data-g09-quick-cluster="tribes-12"]');
      if (!btn) return null;
      btn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      const deadline = t0 + 8000;
      while (performance.now() < deadline) {
        if (document.querySelector('[data-g09-scene="l1-tribes-12"]')) break;
        await new Promise(r => requestAnimationFrame(r));
      }
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      return Math.round(performance.now() - t0);
    });
    // search latency
    out.search = await page.evaluate(async () => {
      const input = document.querySelector('#g09-spatial-search') || document.querySelector('[data-genealogy-search]') || document.querySelector('input[type="search"]');
      if (!input) return null;
      const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      const t0 = performance.now();
      setter.call(input, 'Авраам');
      input.dispatchEvent(new Event('input', { bubbles: true }));
      const deadline = t0 + 6000;
      while (performance.now() < deadline) {
        if (document.querySelectorAll('[role="option"]').length > 0) break;
        await new Promise(r => requestAnimationFrame(r));
      }
      return { ms: Math.round(performance.now() - t0), options: document.querySelectorAll('[role="option"]').length };
    });
    // pan frame cost
    out.pan = await page.evaluate(async () => {
      const stage = document.querySelector('[data-g09-spatial]');
      const r = stage.getBoundingClientRect();
      const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
      const frames = [];
      let last = performance.now();
      const stop = { v: false };
      const loop = () => { const now = performance.now(); frames.push(now - last); last = now; if (!stop.v) requestAnimationFrame(loop); };
      stage.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: cx, clientY: cy, pointerId: 1, isPrimary: true, button: 0 }));
      requestAnimationFrame(loop);
      for (let i = 1; i <= 20; i++) {
        stage.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: cx - i * 8, clientY: cy, pointerId: 1, isPrimary: true }));
        await new Promise(r2 => requestAnimationFrame(r2));
      }
      stage.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: cx - 160, clientY: cy, pointerId: 1, isPrimary: true }));
      stop.v = true;
      const f = frames.slice(2);
      return f.length ? { frames: f.length, avgMs: +(f.reduce((a, b) => a + b, 0) / f.length).toFixed(1), maxMs: +Math.max(...f).toFixed(1) } : null;
    });
  } catch (e) { out.error = String(e).slice(0, 300); }
  results.perf = out;
  await ctx.close();
}

// ---------- G. print ----------
{
  const { ctx, page } = await open(1440, 1000);
  try {
    await page.emulateMedia({ media: 'print' });
    await page.waitForTimeout(300);
    results.print = await page.evaluate(() => {
      const vis = [...document.querySelectorAll('button, [role="button"]')].filter(el => {
        const cs = getComputedStyle(el); const r = el.getBoundingClientRect();
        return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0; });
      const groups = {};
      for (const el of vis) { const k = el.closest('#gbFloatingControls') ? '#gbFloatingControls'
        : el.closest('.mobile-chrome') ? '.mobile-chrome' : el.closest('.g09-topbar') ? '.g09-topbar'
        : el.closest('[data-g09-spatial]') ? '[data-g09-spatial]' : 'other'; groups[k] = (groups[k] || 0) + 1; }
      const fc = document.querySelector('#gbFloatingControls');
      return { visibleButtons: vis.length, byGroup: groups, fcDisplay: fc ? getComputedStyle(fc).display : null };
    });
    await page.pdf({ path: `${OUT}/print-v14.pdf`, format: 'A4', printBackground: true });
  } catch (e) { results.print = { error: String(e).slice(0, 200) }; }
  await ctx.close();
}

await browser.close();
fs.writeFileSync(`${OUT}/pass14.json`, JSON.stringify(results, null, 2));
console.log(JSON.stringify(results, null, 2).slice(0, 8000));
