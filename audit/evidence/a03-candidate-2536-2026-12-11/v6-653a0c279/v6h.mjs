import { chromium as pw } from '/tmp/pw/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
const browser = await pw.launch({ executablePath: '/tmp/chromium/chrome', args: ['--no-sandbox','--disable-dev-shm-usage'], env: { ...process.env, LD_LIBRARY_PATH: '/tmp/al2023/lib/lib' } });
const URL = 'http://127.0.0.1:8103/rodosloviye/?atlas=svg';
const out = { ts: new Date().toISOString() };
for (const [w, h, name] of [[844, 390, 'landscape'], [1024, 400, 'landscape-wide'], [390, 844, 'portrait'], [1440, 1000, 'desktop']]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 900 });
  const page = await ctx.newPage();
  await page.goto(URL, { waitUntil: 'networkidle', timeout: 90000 });
  await page.evaluate(() => document.querySelector('[data-g09-scene="l0"]').scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(700);
  out[name] = await page.evaluate(() => {
    const sc = document.querySelector('[data-g09-scene="l0"]');
    const svg = sc.closest('svg');
    const sb = svg.getBoundingClientRect();
    const nodes = [...sc.querySelectorAll('[role="button"]')].map(el => {
      const b = el.getBoundingClientRect();
      const label = (el.getAttribute('aria-label') || '').slice(0, 40);
      const inside = b.top >= 0 && b.left >= 0 && b.bottom <= innerHeight && b.right <= innerWidth;
      return { label, x: +b.left.toFixed(0), y: +b.top.toFixed(0), w: +b.width.toFixed(1), h: +b.height.toFixed(1), inside };
    });
    const legal = sc.querySelector('[data-g09-legal-spine]');
    const lb = legal.getBoundingClientRect();
    // scene content extent vs viewport
    let maxRight = 0, minLeft = 1e9;
    for (const el of sc.querySelectorAll('rect,text,circle,path,line')) {
      const b = el.getBoundingClientRect();
      if (!b.width && !b.height) continue;
      maxRight = Math.max(maxRight, b.right); minLeft = Math.min(minLeft, b.left);
    }
    return {
      svg: { w: +sb.width.toFixed(0), h: +sb.height.toFixed(0) },
      viewBox: svg.getAttribute('viewBox'),
      viewport: { w: innerWidth, h: innerHeight },
      nodes: nodes.length,
      inside: nodes.filter(n => n.inside).length,
      offscreen: nodes.filter(n => !n.inside),
      legal: { x: +lb.left.toFixed(0), y: +lb.top.toFixed(0), w: +lb.width.toFixed(1), h: +lb.height.toFixed(1), inside: lb.left >= 0 && lb.right <= innerWidth && lb.top >= 0 && lb.bottom <= innerHeight },
      contentExtent: { left: +minLeft.toFixed(0), right: +maxRight.toFixed(0) },
    };
  });
  await page.screenshot({ path: `/tmp/shots6/z-${name}.png` });
  await ctx.close();
}
await browser.close();
fs.writeFileSync('/tmp/shots6/v6h.json', JSON.stringify(out, null, 2));
for (const k of ['landscape', 'landscape-wide', 'portrait', 'desktop']) {
  const v = out[k];
  console.log(k, 'nodes', v.nodes, 'inside', v.inside, 'legal', JSON.stringify(v.legal), 'extent', JSON.stringify(v.contentExtent), 'offscreen', JSON.stringify(v.offscreen.slice(0, 3)));
}
