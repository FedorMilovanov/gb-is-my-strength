import { chromium as pw } from '/tmp/pw/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
const browser = await pw.launch({ executablePath: '/tmp/chromium/chrome', args: ['--no-sandbox','--disable-dev-shm-usage'], env: { ...process.env, LD_LIBRARY_PATH: '/tmp/al2023/lib/lib' } });
const URL = 'http://127.0.0.1:8103/rodosloviye/?atlas=svg';
const out = { ts: new Date().toISOString() };
const PROBE = () => {
  const el = document.querySelector('[data-genealogy-relation-details]');
  return {
    relation: el ? { kind: (el.querySelector('.genealogy-relation-kind')?.textContent || '').trim(), head: (el.querySelector('h3')?.textContent || '').trim(), nonBio: /небиологическ/i.test(el.textContent || '') } : null,
    level: (document.querySelector('.g09-topbar__breadcrumbs')?.textContent || '').trim().slice(0, 90),
    scene: document.querySelector('[data-g09-scene]')?.getAttribute('data-g09-scene'),
    focus: { tag: document.activeElement?.tagName, label: (document.activeElement?.getAttribute?.('aria-label') || '').slice(0, 46) },
    hitCount: document.querySelectorAll('[data-spatial-hit="true"]').length,
  };
};

// ---- 1. what covers the legal segment centre in L0 ----
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await ctx.newPage();
  await page.goto(URL, { waitUntil: 'networkidle', timeout: 90000 });
  await page.evaluate(() => document.querySelector('[data-g09-scene="l0"]').scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(600);
  out.legalOccluder = await page.evaluate(() => {
    const g = document.querySelector('[data-g09-legal-spine]');
    const b = g.getBoundingClientRect();
    const cx = Math.round(b.x + b.width / 2), cy = Math.round(b.y + b.height / 2);
    const stack = document.elementsFromPoint(cx, cy).slice(0, 6).map(el => ({
      tag: el.tagName,
      cls: (el.getAttribute('class') || '').slice(0, 40),
      label: (el.getAttribute('aria-label') || '').slice(0, 34),
      pe: getComputedStyle(el).pointerEvents,
      inLegal: g.contains(el),
    }));
    const lineEl = g.querySelector('line');
    return { cx, cy, gTag: g.tagName, gCls: (g.getAttribute('class') || ''), gPE: getComputedStyle(g).pointerEvents, linePE: getComputedStyle(lineEl).pointerEvents, lineStroke: lineEl.getAttribute('stroke-width'), lineStrokeW: getComputedStyle(lineEl).strokeWidth, stack };
  });
  await ctx.close();
}

// ---- 2. control: enter a cluster, click a biological parent edge, inspect, Escape ----
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await ctx.newPage();
  await page.goto(URL, { waitUntil: 'networkidle', timeout: 90000 });
  await page.evaluate(() => document.querySelector('[data-g09-scene="l0"]').scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(600);
  const pill = await page.evaluate(() => {
    const el = [...document.querySelectorAll('[data-g09-cluster-node]')].find(e => /Дом Давида/.test(e.getAttribute('aria-label') || '')) || document.querySelector('[data-g09-cluster-node]');
    const b = el.getBoundingClientRect();
    return { label: el.getAttribute('aria-label'), x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2), w: +b.width.toFixed(1), h: +b.height.toFixed(1) };
  });
  out.enterPill = pill;
  await page.mouse.click(pill.x, pill.y);
  await page.waitForTimeout(1200);
  out.afterEnter = await page.evaluate(PROBE);
  const edge = await page.evaluate(() => {
    const sc = document.querySelector('[data-g09-scene="l0"]');
    const ps = [...document.querySelectorAll('path[data-spatial-hit="true"]')];
    if (!ps.length) return { found: false };
    const p = ps[0]; const b = p.getBoundingClientRect();
    return { found: true, n: ps.length, x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2) };
  });
  out.bioEdge = edge;
  if (edge.found) {
    await page.mouse.click(edge.x, edge.y);
    await page.waitForTimeout(800);
    out.afterBioClick = await page.evaluate(PROBE);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(700);
    out.afterEscape = await page.evaluate(PROBE);
    await page.screenshot({ path: '/tmp/shots5/l1-bio-edge.png' });
  }
  await ctx.close();
}

// ---- 3. landscape touch: pill fully inside viewport ----
{
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true });
  const page = await ctx.newPage();
  await page.goto(URL, { waitUntil: 'networkidle', timeout: 90000 });
  await page.waitForTimeout(600);
  await page.evaluate(() => document.querySelector('[data-g09-scene="l0"]').scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(600);
  const pills = await page.evaluate(() => [...document.querySelectorAll('[data-g09-cluster-node]')].map(el => {
    const b = el.getBoundingClientRect();
    return { id: el.getAttribute('data-g09-cluster-node'), x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2), w: +b.width.toFixed(1), h: +b.height.toFixed(1), inView: b.top >= 0 && b.bottom <= innerHeight && b.left >= 0 && b.right <= innerWidth };
  }));
  out.landscapePills = { total: pills.length, inView: pills.filter(p => p.inView).length, sample: pills.slice(0, 6) };
  const target = pills.find(p => p.inView);
  if (target) {
    out.landscapeTapTarget = target;
    await page.touchscreen.tap(target.x, target.y);
    await page.waitForTimeout(1200);
    out.landscapeAfterTap = await page.evaluate(PROBE);
    await page.screenshot({ path: '/tmp/shots5/landscape-tap-inview.png' });
  } else {
    out.landscapeAfterTap = 'no pill fully inside 844x390 viewport';
  }
  await ctx.close();
}

await browser.close();
fs.writeFileSync('/tmp/shots5/v5c.json', JSON.stringify(out, null, 2));
for (const [k, v] of Object.entries(out)) console.log(k, JSON.stringify(v).slice(0, 700));
