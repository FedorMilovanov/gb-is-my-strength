import { chromium as pw } from '/tmp/pw/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
const browser = await pw.launch({ executablePath: '/tmp/chromium/chrome', args: ['--no-sandbox','--disable-dev-shm-usage'], env: { ...process.env, LD_LIBRARY_PATH: '/tmp/al2023/lib/lib' } });
const URL = 'http://127.0.0.1:8103/rodosloviye/?atlas=svg';
const out = { ts: new Date().toISOString() };
const PROBE = () => {
  const el = document.querySelector('[data-genealogy-relation-details]');
  const dlg = [...document.querySelectorAll('[role="dialog"]')].map(d => d.className || d.tagName);
  return {
    relation: el ? { kind: (el.querySelector('.genealogy-relation-kind')?.textContent || '').trim(), head: (el.querySelector('h3')?.textContent || '').trim(), nonBio: /небиологическ/i.test(el.textContent || '') } : null,
    dialogs: dlg,
    url: location.href,
    level: (document.querySelector('.g09-topbar__breadcrumbs')?.textContent || '').trim().slice(0, 80),
  };
};

const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await ctx.newPage();
await page.goto(URL, { waitUntil: 'networkidle', timeout: 90000 });
await page.waitForTimeout(800);
await page.evaluate(() => document.querySelector('[data-g09-scene="l0"]').scrollIntoView({ block: 'center' }));
await page.waitForTimeout(400);

// A. control: click a biological parent edge (path carries relation)
out.controlPick = await page.evaluate(() => {
  const sc = document.querySelector('[data-g09-scene="l0"]');
  const paths = [...sc.querySelectorAll('path[data-spatial-hit="true"]')];
  const p = paths[0];
  if (!p) return { found: false, count: 0 };
  const b = p.getBoundingClientRect();
  return { found: true, count: paths.length, x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2), w: +b.width.toFixed(1), h: +b.height.toFixed(1) };
});
if (out.controlPick.found) {
  await page.mouse.click(out.controlPick.x, out.controlPick.y);
  await page.waitForTimeout(700);
  out.controlAfter = await page.evaluate(PROBE);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(600);
  out.controlAfterEscape = await page.evaluate(PROBE);
  out.controlFocusAfterEscape = await page.evaluate(() => ({ tag: document.activeElement?.tagName, label: (document.activeElement?.getAttribute?.('aria-label') || '').slice(0, 40) }));
}

// B. legal segment hit-test matrix: is the 1.2px line hittable at all, independent of the predicate?
out.legalHitMatrix = await page.evaluate(() => {
  const g = document.querySelector('[data-g09-legal-spine]');
  const line = g.querySelector('line');
  const b = line.getBoundingClientRect();
  const cx = b.x + b.width / 2, cy = b.y + b.height / 2;
  const rows = [];
  for (const dx of [-6, -3, -1, 0, 1, 3, 6]) {
    const el = document.elementFromPoint(Math.round(cx) + dx, Math.round(cy));
    rows.push({ dx, hit: el ? (el.tagName + (el.getAttribute('class') ? '.' + el.getAttribute('class') : '') + (g.contains(el) ? ' [in legal g]' : '')) : 'none' });
  }
  return { cx: +cx.toFixed(2), cy: +cy.toFixed(2), strokeWidth: line.getAttribute('stroke-width'), pointerEvents: getComputedStyle(line).pointerEvents, rows };
});
await page.mouse.click(Math.round(out.legalHitMatrix.cx), Math.round(out.legalHitMatrix.cy));
await page.waitForTimeout(700);
out.legalClickExact = await page.evaluate(PROBE);

// C. same click repeated 5 times around the line center to check pixel sensitivity
out.legalRepeat = [];
for (const [dx, dy] of [[0, 0], [0, -3], [0, 3], [-1, 0], [1, 0]]) {
  await page.mouse.click(Math.round(out.legalHitMatrix.cx) + dx, Math.round(out.legalHitMatrix.cy) + dy);
  await page.waitForTimeout(350);
  const p = await page.evaluate(PROBE);
  out.legalRepeat.push({ dx, dy, open: !!p.relation });
}
await page.screenshot({ path: '/tmp/shots5/desktop-legal-click.png' });
await ctx.close();

// D. landscape: card size over time (load vs after fit), and tap on a cluster pill
{
  const c = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true });
  const p = await c.newPage();
  await p.goto(URL, { waitUntil: 'networkidle', timeout: 90000 });
  await p.waitForTimeout(300);
  const sizeNow = () => p.evaluate(() => {
    const sc = document.querySelector('[data-g09-scene="l0"]');
    const cards = [...sc.querySelectorAll('[role="button"]')].map(el => el.getBoundingClientRect());
    const svg = sc.closest('svg').getBoundingClientRect();
    return { minH: +Math.min(...cards.map(r => r.height)).toFixed(1), maxH: +Math.max(...cards.map(r => r.height)).toFixed(1), n: cards.length, svgH: +svg.height.toFixed(1), svgW: +svg.width.toFixed(1) };
  });
  out.landscapeT0 = await sizeNow();
  await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await p.waitForTimeout(700);
  out.landscapeAfterScrollDown = await sizeNow();
  await p.evaluate(() => document.querySelector('[data-g09-scene="l0"]').scrollIntoView({ block: 'center' }));
  await p.waitForTimeout(700);
  out.landscapeAfterCenter = await sizeNow();
  // tap a cluster pill
  const pill = await p.evaluate(() => {
    const sc = document.querySelector('[data-g09-scene="l0"]');
    const el = [...sc.querySelectorAll('[data-g09-cluster-node]')].sort((a, b) => b.getBoundingClientRect().width - a.getBoundingClientRect().width)[0];
    const b = el.getBoundingClientRect();
    return { id: el.getAttribute('data-g09-cluster-node'), label: el.getAttribute('aria-label'), x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2), w: +b.width.toFixed(1), h: +b.height.toFixed(1) };
  });
  out.pill = pill;
  out.pillElementFromPoint = await p.evaluate(({ x, y }) => { const el = document.elementFromPoint(x, y); return el ? el.tagName + '|' + (el.getAttribute('data-g09-cluster-node') || el.closest('[data-g09-cluster-node]')?.getAttribute('data-g09-cluster-node') || el.getAttribute('aria-label') || '') : 'none'; }, pill);
  await p.touchscreen.tap(pill.x, pill.y);
  await p.waitForTimeout(1000);
  out.afterTapPill = await p.evaluate(PROBE);
  await p.screenshot({ path: '/tmp/shots5/landscape-tap-pill.png' });
  // same gesture with mouse, for control
  await p.mouse.click(pill.x, pill.y);
  await p.waitForTimeout(1000);
  out.afterMouseClickPill = await p.evaluate(PROBE);
  await c.close();
}

await browser.close();
fs.writeFileSync('/tmp/shots5/v5b.json', JSON.stringify(out, null, 2));
for (const [k, v] of Object.entries(out)) console.log(k, JSON.stringify(v).slice(0, 500));
