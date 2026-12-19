import { chromium } from '/tmp/infra/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';

const BASE = process.env.BASE || 'http://127.0.0.1:8114';
const OUT = '/tmp/pw15';
const args = ['--no-sandbox', '--disable-dev-shm-usage', '--disable-setuid-sandbox', '--disable-gpu', '--font-render-hinting=none'];
const R = { base: BASE };
const browser = await chromium.launch({ executablePath: '/tmp/chromium', args });

async function open(w, h, { mobile = false, url = '/rodosloviye/?atlas=svg' } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: mobile, hasTouch: mobile, colorScheme: 'light' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e).slice(0, 160)));
  await page.goto(`${BASE}${url}`, { waitUntil: 'networkidle', timeout: 90000 });
  await page.locator('[data-g09-spatial]').waitFor({ state: 'visible', timeout: 60000 });
  await page.locator('[data-g09-spatial]').evaluate(el => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
  await page.waitForTimeout(700);
  return { ctx, page, errors };
}

const scaleAndName = () => {
  const anchor = document.querySelector('[data-g09-anchor]');
  const txt = anchor ? [...anchor.querySelectorAll('*')].find(n => !n.children.length && (n.textContent || '').trim()) : null;
  const rr = txt ? (() => { const g = document.createRange(); g.selectNodeContents(txt); return g.getBoundingClientRect(); })() : null;
  const scale = (() => { let el = anchor; while (el && el !== document.body) { const t = getComputedStyle(el).transform;
    if (t && t.startsWith('matrix')) return +t.match(/matrix\(([^)]+)\)/)[1].split(',')[0]; el = el.parentElement; } return null; })();
  return { scale: scale ? +scale.toFixed(4) : null, nameFont: txt ? getComputedStyle(txt).fontSize : null,
    nameRenderedH: rr ? +rr.height.toFixed(1) : null,
    anchor: anchor ? (() => { const b = anchor.getBoundingClientRect(); return { w: +b.width.toFixed(1), h: +b.height.toFixed(1) }; })() : null };
};

const textOverlaps = () => {
  const scene = document.querySelector('[data-g09-scene]');
  if (!scene) return null;
  const nodes = [...scene.querySelectorAll('text, foreignObject *')].filter(el => {
    if (!(el.textContent || '').trim()) return false;
    if (el.children.length) return false;
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1;
  }).map(el => { const r = el.getBoundingClientRect();
    return { t: (el.textContent || '').trim().slice(0, 18), x: r.x, y: r.y, w: r.width, h: r.height }; });
  const ov = (a, b) => {
    const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
    const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    if (w <= 0 || h <= 0) return 0;
    const inter = w * h;
    return inter / Math.min(a.w * a.h, b.w * b.h) > 0.35 ? inter : 0;
  };
  const pairs = [];
  for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
    if (ov(nodes[i], nodes[j]) > 0) pairs.push(`${nodes[i].t} × ${nodes[j].t}`);
  }
  return { textNodes: nodes.length, overlaps: pairs.length, sample: pairs.slice(0, 6) };
};

// ---------- A. 1440 fit + overlaps (verify TACTILE claims) ----------
{
  const { ctx, page, errors } = await open(1440, 1000);
  const out = { pageErrors: errors };
  try {
    out.fit = await page.evaluate(() => {
      const r = sel => { const el = document.querySelector(sel); if (!el) return null; const b = el.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), h: Math.round(b.height) }; };
      return { viewportH: window.innerHeight,
        jesus: r('[data-g09-anchor="jesus"]'),
        legend: r('.g09-stage-footer, .g09-legend'),
        footer: r('.g09-stage-footer'),
        svgWrap: r('.g09-svg-wrap'),
        scrollY: Math.round(window.scrollY),
        footnote: !!document.querySelector('[data-g09-unpopulated-footnote="stage"]') };
    });
    out.l0Text = await page.evaluate(textOverlaps);
    out.l0 = await page.evaluate(scaleAndName);
    await page.screenshot({ path: `${OUT}/l0-1440-fit.png` });
  } catch (e) { out.error = String(e).slice(0, 300); }
  R.fit1440 = out; await ctx.close();
}

// ---------- B. 1024 zoom honesty ----------
{
  const { ctx, page, errors } = await open(1024, 768);
  const out = { pageErrors: errors };
  try {
    out.before = await page.evaluate(scaleAndName);
    const zoomIn = page.getByRole('button', { name: 'Приблизить' }).first();
    out.zoomButton = await zoomIn.count();
    if (out.zoomButton) {
      for (let i = 0; i < 5; i++) { await zoomIn.click(); await page.waitForTimeout(180); }
      out.after5 = await page.evaluate(scaleAndName);
      // is there any zoom readout?
      out.zoomReadout = await page.evaluate(() => {
        const t = [...document.querySelectorAll('[data-g09-spatial] *')].filter(n => !n.children.length && /^\s*\d{2,3}\s*%\s*$/.test(n.textContent || '')).map(n => n.textContent.trim());
        return t.slice(0, 3);
      });
      // does the zoomed scene stay pannable / can the user reset?
      out.resetControl = await page.evaluate(() => [...document.querySelectorAll('button')].map(b => (b.getAttribute('aria-label') || b.textContent || '').trim()).filter(t => /обзор|сброс|fit|вписать|В начало/i.test(t)).slice(0, 5));
      await page.screenshot({ path: `${OUT}/l0-1024-zoomed.png` });
      // pan after zoom
      const box = await page.locator('[data-g09-spatial]').boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width / 2 - 120, box.y + box.height / 2 - 40, { steps: 8 });
      await page.mouse.up();
      await page.waitForTimeout(300);
      out.afterPan = await page.evaluate(scaleAndName);
    }
  } catch (e) { out.error = String(e).slice(0, 300); }
  R.zoom1024 = out; await ctx.close();
}

// ---------- C. REF06 + REF09 overlap check (their probe claims) ----------
for (const [tag, w, h, mob, cluster] of [['ref06-1440', 1440, 1000, false, 'tribes-12'], ['ref09-1440', 1440, 1000, false, 'abraham-descendants']]) {
  const { ctx, page, errors } = await open(w, h, { mobile: mob });
  const out = { pageErrors: errors };
  try {
    if (!await page.locator(`[data-g09-quick-cluster="${cluster}"]`).count()) {
      await page.locator('[data-g09-nav-toggle]').click(); await page.waitForTimeout(400);
    }
    await page.locator(`[data-g09-quick-cluster="${cluster}"]`).click();
    await page.waitForTimeout(1000);
    out.text = await page.evaluate(textOverlaps);
    out.cards = await page.evaluate(() => {
      const sel = document.querySelector('[data-g09-tribe-son]') ? '[data-g09-tribe-son]' : '[data-g09-family-person]';
      const els = [...document.querySelectorAll(sel)].map(el => { const b = el.getBoundingClientRect();
        const t = [...el.querySelectorAll('*')].find(n => !n.children.length && (n.textContent || '').trim());
        const rr = t ? (() => { const g = document.createRange(); g.selectNodeContents(t); return g.getBoundingClientRect(); })() : null;
        return { w: +b.width.toFixed(1), h: +b.height.toFixed(1), font: t ? getComputedStyle(t).fontSize : null, textH: rr ? +rr.height.toFixed(1) : null }; });
      return { sel, count: els.length, minW: Math.min(...els.map(e => e.w)), minH: Math.min(...els.map(e => e.h)),
        fonts: [...new Set(els.map(e => e.font))], textH: [...new Set(els.map(e => e.textH))] };
    });
    await page.screenshot({ path: `${OUT}/${tag}.png` });
  } catch (e) { out.error = String(e).slice(0, 300); }
  R[tag] = out; await ctx.close();
}

// ---------- D. print A4: scaling + chrome ----------
{
  const { ctx, page } = await open(1440, 1000);
  try {
    await page.emulateMedia({ media: 'print' });
    await page.waitForTimeout(400);
    R.print = await page.evaluate(() => {
      const wrap = document.querySelector('.g09-svg-wrap');
      const anchor = document.querySelector('[data-g09-anchor]');
      const txt = anchor ? [...anchor.querySelectorAll('*')].find(n => !n.children.length && (n.textContent || '').trim()) : null;
      const rr = txt ? (() => { const g = document.createRange(); g.selectNodeContents(txt); return g.getBoundingClientRect(); })() : null;
      const scale = (() => { let el = anchor; while (el && el !== document.body) { const t = getComputedStyle(el).transform;
        if (t && t.startsWith('matrix')) return +t.match(/matrix\(([^)]+)\)/)[1].split(',')[0]; el = el.parentElement; } return null; })();
      const vis = [...document.querySelectorAll('button, [role="button"]')].filter(el => {
        const cs = getComputedStyle(el); const b = el.getBoundingClientRect();
        return cs.display !== 'none' && cs.visibility !== 'hidden' && b.width > 0 && b.height > 0; }).length;
      const footer = document.querySelector('.g09-stage-footer');
      return { svgWrapW: wrap ? Math.round(wrap.getBoundingClientRect().width) : null,
        sceneScale: scale ? +scale.toFixed(3) : null,
        nameRenderedH: rr ? +rr.height.toFixed(1) : null,
        visibleButtons: vis,
        footerDisplay: footer ? getComputedStyle(footer).display : null,
        topbarDisplay: (() => { const t = document.querySelector('.g09-topbar'); return t ? getComputedStyle(t).display : null; })() };
    });
    await page.pdf({ path: `${OUT}/print-v15.pdf`, format: 'A4', printBackground: true });
  } catch (e) { R.print = { error: String(e).slice(0, 200) }; }
  await ctx.close();
}

await browser.close();
fs.writeFileSync(`${OUT}/pass15.json`, JSON.stringify(R, null, 2));
console.log(JSON.stringify(R, null, 2).slice(0, 7000));
