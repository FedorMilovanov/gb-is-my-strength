import { chromium as pw } from '/tmp/pw/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
const browser = await pw.launch({ executablePath: '/tmp/chromium/chrome', args: ['--no-sandbox','--disable-dev-shm-usage'], env: { ...process.env, LD_LIBRARY_PATH: '/tmp/al2023/lib/lib' } });
const URL = 'http://127.0.0.1:8103/rodosloviye/?atlas=svg';
const out = { ts: new Date().toISOString() };
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await ctx.newPage();
await page.goto(URL, { waitUntil: 'networkidle', timeout: 90000 });
await page.evaluate(() => document.querySelector('[data-g09-scene="l0"]').scrollIntoView({ block: 'center' }));
await page.waitForTimeout(600);
await page.emulateMedia({ media: 'print' });
await page.waitForTimeout(700);

out.printDom = await page.evaluate(() => {
  const sc = document.querySelector('[data-g09-scene="l0"]');
  const svg = sc.closest('svg');
  const sb = svg.getBoundingClientRect();
  const els = [...svg.querySelectorAll('rect,text,circle,path,line')];
  let clipped = 0; const samples = [];
  for (const el of els) {
    const b = el.getBoundingClientRect();
    if (b.width === 0 && b.height === 0) continue;
    const outRight = b.right - sb.right, outLeft = sb.left - b.left, outBottom = b.bottom - sb.bottom, outTop = sb.top - b.top;
    const over = Math.max(outRight, outLeft, outBottom, outTop);
    if (over > 1) { clipped++; if (samples.length < 4) samples.push({ tag: el.tagName, over: +over.toFixed(1) }); }
  }
  const btns = [...document.querySelectorAll('button')].filter(b => { const r = b.getBoundingClientRect(); const cs = getComputedStyle(b); return r.width > 10 && r.height > 10 && cs.display !== 'none' && cs.visibility !== 'hidden' && cs.opacity !== '0'; });
  const inter = [...svg.querySelectorAll('[role="button"]')].length;
  return {
    svg: { w: Math.round(sb.width), h: Math.round(sb.height) },
    pageW: innerWidth, pageH: innerHeight,
    clippedElements: clipped, clipSamples: samples,
    textCount: svg.querySelectorAll('text').length,
    pathCount: svg.querySelectorAll('path').length,
    imageCount: svg.querySelectorAll('image, foreignObject').length,
    interactiveNodesInPrint: inter,
    printedButtons: btns.length, buttonLabels: btns.map(b => (b.getAttribute('aria-label') || b.textContent || '').trim().slice(0, 22)).slice(0, 6),
  };
});
await page.screenshot({ path: '/tmp/shots6/print-a4.png', fullPage: false });
const pdf = await page.pdf({ format: 'A4', printBackground: true });
fs.writeFileSync('/tmp/shots6/print-v6.pdf', pdf);
const s = pdf.toString('latin1');
out.pdf = {
  bytes: pdf.length,
  pages: (s.match(/\/Type\s*\/Page[^s]/g) || []).length,
  fonts: (s.match(/\/BaseFont\s*\/[A-Za-z0-9+\-]+/g) || []).slice(0, 20),
  fontCount: new Set((s.match(/\/BaseFont\s*\/[A-Za-z0-9+\-]+/g) || [])).size,
  fontFiles: (s.match(/\/FontFile\d?/g) || []).length,
  images: (s.match(/\/Subtype\s*\/Image/g) || []).length,
  mediaBox: (s.match(/\/MediaBox\s*\[[^\]]*\]/g) || []).slice(0, 3),
};
await ctx.close();
await browser.close();
fs.writeFileSync('/tmp/shots6/v6p.json', JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 1));
