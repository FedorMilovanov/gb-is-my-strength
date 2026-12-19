import { chromium as pw } from '/tmp/pw/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
const browser = await pw.launch({ executablePath: '/tmp/chromium/chrome', args: ['--no-sandbox','--disable-dev-shm-usage'], env: { ...process.env, LD_LIBRARY_PATH: '/tmp/al2023/lib/lib' } });
const PORT = process.env.PORT || 8103;
const URL = `http://127.0.0.1:${PORT}/rodosloviye/?atlas=svg`;
const out = { url: URL, ts: new Date().toISOString() };

const PROBE = () => {
  const el = document.querySelector('[data-genealogy-relation-details]');
  return el ? {
    open: true,
    kind: (el.querySelector('.genealogy-relation-kind')?.textContent || '').trim(),
    head: (el.querySelector('h3')?.textContent || '').trim(),
    nonBio: /небиологическ/i.test(el.textContent || ''),
  } : { open: false };
};

async function sceneAt(w, h, name, touch) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: !!touch });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 120)));
  await page.goto(URL, { waitUntil: 'networkidle', timeout: 90000 });
  await page.waitForTimeout(900);
  await page.evaluate(() => document.querySelector('[data-g09-scene="l0"]').scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(400);
  const m = await page.evaluate(() => {
    const sc = document.querySelector('[data-g09-scene="l0"]');
    const cards = [...sc.querySelectorAll('[role="button"]')].map(el => {
      const r = el.getBoundingClientRect();
      const rect = el.querySelector('rect');
      const texts = [...el.querySelectorAll('text')].map(t => { const b = t.getBoundingClientRect(); return { t: (t.textContent || '').trim().slice(0, 40), top: +b.top.toFixed(1), bottom: +b.bottom.toFixed(1), left: +b.left.toFixed(1), right: +b.right.toFixed(1), fs: t.getAttribute('font-size') }; });
      return { w: +r.width.toFixed(1), h: +r.height.toFixed(1), top: +r.top.toFixed(1), bottom: +r.bottom.toFixed(1), left: +r.left.toFixed(1), right: +r.right.toFixed(1), label: (el.getAttribute('aria-label') || '').slice(0, 40), texts, hasRect: !!rect };
    });
    // circles stay round => uniform scale
    const circles = [...sc.querySelectorAll('circle')].map(c => { const b = c.getBoundingClientRect(); return { w: +b.width.toFixed(2), h: +b.height.toFixed(2) }; });
    const nonRound = circles.filter(c => c.w > 3 && Math.abs(c.w - c.h) > 0.6).length;
    // text escaping its card rect
    let textOutside = 0; const outsideSamples = [];
    for (const c of cards) {
      for (const t of c.texts) {
        if (t.right > c.right + 1.5 || t.left < c.left - 1.5 || t.bottom > c.bottom + 1.5 || t.top < c.top - 1.5) {
          textOutside++; if (outsideSamples.length < 5) outsideSamples.push({ label: c.label, text: t.t, over: { r: +(t.right - c.right).toFixed(1), b: +(t.bottom - c.bottom).toFixed(1) } });
        }
      }
    }
    const legal = sc.querySelector('[data-g09-legal-spine]');
    const svg = sc.closest('svg'); const sb = svg.getBoundingClientRect();
    return {
      cards: cards.length,
      minCard: cards.length ? { w: Math.min(...cards.map(c => c.w)), h: Math.min(...cards.map(c => c.h)) } : null,
      below36: cards.filter(c => c.h < 36).length,
      below44: cards.filter(c => c.h < 44).length,
      circles: circles.length, nonRound, circleSample: circles.slice(0, 3),
      textOutside, outsideSamples,
      cardTexts: cards.slice(0, 3),
      legalHasHit: !!legal?.getAttribute('data-spatial-hit'),
      legalTabIndex: legal ? legal.getAttribute('tabindex') : null,
      legalRole: legal ? legal.getAttribute('role') : null,
      svgCss: { w: +sb.width.toFixed(1), h: +sb.height.toFixed(1) },
      svgViewBox: svg.getAttribute('viewBox'), svgPR: svg.getAttribute('preserveAspectRatio'),
      focusables: sc.querySelectorAll('[tabindex="0"]').length,
    };
  });
  await page.screenshot({ path: `/tmp/shots5/${name}.png` });
  out[name] = { ...m, errors: errs.slice(0, 2) };
  return { ctx, page };
}

const d = await sceneAt(1440, 1000, 'desktop', false);
// --- legal differential on desktop page ---
out.legalProbe = await d.page.evaluate(PROBE);
// control: biological/spouse connector with relation
out.control = await d.page.evaluate(() => {
  const sc = document.querySelector('[data-g09-scene="l0"]');
  const g = [...sc.querySelectorAll('g[data-spatial-hit="true"]')].find(el => el.querySelector('line'));
  if (!g) return { found: false };
  const b = g.getBoundingClientRect();
  return { found: true, x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2) };
});
if (out.control.found) {
  await d.page.mouse.click(out.control.x, out.control.y);
  await d.page.waitForTimeout(700);
  out.controlProbe = await d.page.evaluate(PROBE);
  await d.page.keyboard.press('Escape');
  await d.page.waitForTimeout(500);
  out.controlAfterEscape = await d.page.evaluate(PROBE);
}
// legal segment click
out.legalGeom = await d.page.evaluate(() => {
  const g = document.querySelector('[data-g09-legal-spine]');
  const l = g.querySelector('line');
  const b = l.getBoundingClientRect();
  return { x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2), w: +b.width.toFixed(1), h: +b.height.toFixed(1) };
});
await d.page.mouse.click(out.legalGeom.x, out.legalGeom.y);
await d.page.waitForTimeout(800);
out.legalProbeAfterClick = await d.page.evaluate(PROBE);
// keyboard reachability of the legal segment
out.legalKeyboard = await d.page.evaluate(() => {
  const g = document.querySelector('[data-g09-legal-spine]');
  g.setAttribute('tabindex', '0'); // diagnostic only: does focusing surface it?
  g.focus();
  return { active: document.activeElement === g, tag: document.activeElement?.tagName, hasTabIndexNatively: g.getAttribute('tabindex') !== null };
});
await d.ctx.close();

// Tab traversal in scene at desktop
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await ctx.newPage();
  await page.goto(URL, { waitUntil: 'networkidle', timeout: 90000 });
  await page.evaluate(() => document.querySelector('[data-g09-scene="l0"]').scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(400);
  const stops = [];
  for (let i = 0; i < 45; i++) {
    await page.keyboard.press('Tab');
    const s = await page.evaluate(() => { const a = document.activeElement; if (!a) return null; const sc = document.querySelector('[data-g09-scene="l0"]'); return { tag: a.tagName, inScene: !!(sc && sc.contains(a)), label: (a.getAttribute?.('aria-label') || a.textContent || '').trim().slice(0, 42) }; });
    if (s) stops.push(s);
  }
  out.tab = { total: stops.length, inScene: stops.filter(s => s.inScene).length, labels: stops.filter(s => s.inScene).map(s => s.label).slice(0, 8) };
  await ctx.close();
}

// --- landscape touch tap on smallest card ---
{
  const { ctx, page } = await sceneAt(844, 390, 'landscape', true);
  const tap = await page.evaluate(() => {
    const sc = document.querySelector('[data-g09-scene="l0"]');
    const cards = [...sc.querySelectorAll('[role="button"]')].sort((a, b) => a.getBoundingClientRect().height - b.getBoundingClientRect().height);
    const el = cards[0]; const b = el.getBoundingClientRect();
    return { label: (el.getAttribute('aria-label') || ''), x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2), w: +b.width.toFixed(1), h: +b.height.toFixed(1) };
  });
  out.tapTarget = tap;
  await page.touchscreen.tap(tap.x, tap.y);
  await page.waitForTimeout(900);
  out.tapAfter = await page.evaluate(() => ({
    relation: document.querySelector('[data-genealogy-relation-details]') ? 'relation-open' : 'none',
    sceneLevel: document.querySelectorAll('[data-g09-scene]').length,
    heading: (document.querySelector('[data-g09-scene] h1, header h1, .g09-topbar__breadcrumbs')?.textContent || '').trim().slice(0, 60),
    bodyChanged: /Исав|Едом|Лука|Давид/.test(document.body.innerText.slice(0, 0) || ''),
  }));
  await page.screenshot({ path: '/tmp/shots5/landscape-after-tap.png' });
  await ctx.close();
}

await browser.close();
fs.writeFileSync('/tmp/shots5/v5.json', JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 1).slice(0, 6000));
