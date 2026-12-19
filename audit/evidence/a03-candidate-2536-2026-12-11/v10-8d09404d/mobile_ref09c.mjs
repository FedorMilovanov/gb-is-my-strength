import { chromium as pw } from '/tmp/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
const URL = 'http://127.0.0.1:8108/rodosloviye/?atlas=svg';
const out = { ts: new Date().toISOString(), steps: [] };
const b = await pw.launch({ executablePath: '/tmp/chromium', args: ['--no-sandbox','--disable-dev-shm-usage'], env: { ...process.env, LD_LIBRARY_PATH: '/tmp/al2023/lib' } });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: 2 });
const p = await ctx.newPage();
await p.goto(URL, { waitUntil: 'networkidle', timeout: 90000 });
await p.waitForTimeout(1000);
const center = async name => {
  await p.evaluate(n => {
    const el = [...document.querySelectorAll('[data-g09-cluster-node]')].find(e => (e.getAttribute('aria-label') || '').includes(n));
    el?.scrollIntoView({ block: 'center', behavior: 'instant' });
  }, name);
  await p.waitForTimeout(700);
  return await p.evaluate(n => {
    const el = [...document.querySelectorAll('[data-g09-cluster-node]')].find(e => (e.getAttribute('aria-label') || '').includes(n));
    if (!el) return null; const r = el.getBoundingClientRect();
    const cx = Math.round(r.left + r.width / 2), cy = Math.round(r.top + r.height / 2);
    const top = document.elementFromPoint(cx, cy);
    return { x: cx, y: cy, w: Math.round(r.width), h: Math.round(r.height), topTag: top?.tagName, topOwner: top ? (top.closest('[data-g09-cluster-node]')?.getAttribute('data-g09-cluster-node') || top.tagName) : null };
  }, name);
};
for (const name of ['Семья Авраама', 'Дом Давида', '12 колен Израиля']) {
  let c = await center(name);
  if (!c) { out.steps.push({ name, error: 'pill not found' }); continue; }
  await p.mouse.click(c.x, c.y);
  await p.waitForTimeout(1400);
  let scene = await p.evaluate(() => document.querySelector('[data-g09-scene]')?.getAttribute('data-g09-scene'));
  out.steps.push({ name, click: c, sceneAfter: scene });
  if (scene === 'l0') continue;
  // measure the L1 composition
  const d = await p.evaluate(() => {
    const sc = document.querySelector('[data-g09-scene]');
    const nodes = [...sc.querySelectorAll('[data-spatial-hit="true"]')].map(el => el.getBoundingClientRect()).filter(r => r.width > 0 && r.height > 0);
    const minX = Math.min(...nodes.map(r => r.left)), maxX = Math.max(...nodes.map(r => r.right));
    const minY = Math.min(...nodes.map(r => r.top)), maxY = Math.max(...nodes.map(r => r.bottom));
    const fonts = [...sc.querySelectorAll('text')].map(t => parseFloat(getComputedStyle(t).fontSize)).filter(n => n > 0).sort((a, b) => a - b);
    const cw = maxX - minX, ch = maxY - minY;
    const svg = sc.closest('svg').getBoundingClientRect();
    return { scene: sc.getAttribute('data-g09-scene'), nodes: nodes.length, graph: { w: Math.round(cw), h: Math.round(ch), x: Math.round(minX), y: Math.round(minY) }, svg: { w: Math.round(svg.width), h: Math.round(svg.height), top: Math.round(svg.top) }, viewport: { w: innerWidth, h: innerHeight }, areaShare: +((cw * ch) / (innerWidth * innerHeight)).toFixed(3), gapAbove: Math.round(Math.max(0, minY)), gapBelow: Math.round(Math.max(0, innerHeight - maxY)), fontMin: fonts[0], fontMedian: fonts[Math.floor(fonts.length / 2)], visibleNodes: nodes.filter(r => r.top >= 0 && r.bottom <= innerHeight).length, nodesBelow36: nodes.filter(r => r.height < 36).length };
  });
  out[name] = d;
  await p.screenshot({ path: `/tmp/shots10/mobile-l1-${name.replace(/\W+/g, '-')}.png` });
  const back = await p.$('[data-g09-back]'); if (back) { await back.click(); await p.waitForTimeout(1000); }
}
await b.close();
fs.writeFileSync('/tmp/shots10/mobile_ref09c.json', JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 1).slice(0, 3000));
