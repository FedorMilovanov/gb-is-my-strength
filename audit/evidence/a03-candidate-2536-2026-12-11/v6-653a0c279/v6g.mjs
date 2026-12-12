import { chromium as pw } from '/tmp/pw/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
const browser = await pw.launch({ executablePath: '/tmp/chromium/chrome', args: ['--no-sandbox','--disable-dev-shm-usage'], env: { ...process.env, LD_LIBRARY_PATH: '/tmp/al2023/lib/lib' } });
const URL = 'http://127.0.0.1:8103/rodosloviye/?atlas=svg';
const out = { ts: new Date().toISOString() };

const measure = () => {
  const sc = document.querySelector('[data-g09-scene="l0"]');
  const svg = sc.closest('svg'); const sb = svg.getBoundingClientRect();
  const groups = {};
  const cards = [...sc.querySelectorAll('[role="button"]')].map(el => {
    const r = el.getBoundingClientRect();
    const label = (el.getAttribute('aria-label') || '').trim();
    const kind = el.hasAttribute('data-g09-legal-spine') ? 'legal'
      : el.hasAttribute('data-g09-cluster-node') ? 'cluster'
      : /открыть сведения|открыть L2|открыть карточку|раскрыть/.test(label) ? 'person'
      : 'other';
    return { kind, label: label.slice(0, 44), w: +r.width.toFixed(1), h: +r.height.toFixed(1), top: +r.top.toFixed(0), bottom: +r.bottom.toFixed(0), inView: r.top >= 0 && r.bottom <= innerHeight };
  });
  for (const c of cards) {
    groups[c.kind] = groups[c.kind] || { n: 0, minH: 1e9, minW: 1e9, below36: 0, inView: 0, sample: [] };
    const g = groups[c.kind];
    g.n++; g.minH = Math.min(g.minH, c.h); g.minW = Math.min(g.minW, c.w);
    if (c.h < 36) g.below36++;
    if (c.inView) g.inView++;
    if (g.sample.length < 3) g.sample.push(c.label + ' ' + c.w + 'x' + c.h);
  }
  const remaining = [...document.querySelectorAll('text')].map(t => (t.textContent || '').trim()).filter(t => /^ещё \d+|^\+\d+/.test(t));
  return { svg: { w: +sb.width.toFixed(1), h: +sb.height.toFixed(1) }, viewBox: svg.getAttribute('viewBox'), cards: cards.length, groups, remainingLabels: remaining.slice(0, 6), remainingCount: remaining.length };
};

for (const [w, h, name] of [[1440, 1000, 'desktop'], [390, 844, 'portrait'], [844, 390, 'landscape'], [1024, 400, 'landscape-wide'], [768, 1024, 'tablet']]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 900 });
  const page = await ctx.newPage();
  await page.goto(URL, { waitUntil: 'networkidle', timeout: 90000 });
  await page.waitForTimeout(700);
  await page.evaluate(() => document.querySelector('[data-g09-scene="l0"]').scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(700);
  const m = await page.evaluate(measure);
  await page.screenshot({ path: `/tmp/shots6/x-${name}.png` });
  out[name] = m;
  await ctx.close();
}

// fan membership sample: cluster "Исав / Едом" (1 admitted) — how many person nodes does it fan?
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await ctx.newPage();
  await page.goto(URL, { waitUntil: 'networkidle', timeout: 90000 });
  await page.evaluate(() => document.querySelector('[data-g09-scene="l0"]').scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(700);
  out.fanSample = await page.evaluate(() => {
    const res = {};
    for (const el of document.querySelectorAll('[data-g09-cluster-node]')) {
      const id = el.getAttribute('data-g09-cluster-node');
      const labels = [...el.querySelectorAll('text')].map(t => (t.textContent || '').trim()).filter(Boolean);
      res[id] = labels.slice(0, 6);
    }
    return res;
  });
  await ctx.close();
}

await browser.close();
fs.writeFileSync('/tmp/shots6/v6g.json', JSON.stringify(out, null, 2));
for (const k of ['desktop', 'portrait', 'landscape', 'landscape-wide', 'tablet']) console.log(k, JSON.stringify(out[k]));
console.log('fanSample', JSON.stringify(out.fanSample).slice(0, 700));
