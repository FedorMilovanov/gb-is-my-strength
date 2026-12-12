import { chromium as pw } from '/tmp/pw/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
const browser = await pw.launch({ executablePath: '/tmp/chromium/chrome', args: ['--no-sandbox','--disable-dev-shm-usage'], env: { ...process.env, LD_LIBRARY_PATH: '/tmp/al2023/lib/lib' } });
const URL = 'http://127.0.0.1:8103/rodosloviye/?atlas=svg';
const out = { ts: new Date().toISOString() };
const CAM = () => {
  const sc = document.querySelector('[data-g09-scene]');
  const g = sc?.parentElement;
  return { cam: g ? g.getAttribute('transform') : null, scene: sc?.getAttribute('data-g09-scene') };
};
const INSP = () => {
  const el = document.querySelector('[data-genealogy-relation-details]');
  return {
    open: !!el,
    kind: el ? (el.querySelector('.genealogy-relation-kind')?.textContent || '').trim() : null,
    head: el ? (el.querySelector('h3')?.textContent || '').trim() : null,
    nonBio: el ? /небиологическ/i.test(el.textContent || '') : false,
    focus: { tag: document.activeElement?.tagName, label: (document.activeElement?.getAttribute?.('aria-label') || '').slice(0, 46), cls: (document.activeElement?.getAttribute?.('class') || '').slice(0, 40) },
  };
};

const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await ctx.newPage();
const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 120)));
await page.goto(URL, { waitUntil: 'networkidle', timeout: 90000 });
await page.evaluate(() => document.querySelector('[data-g09-scene="l0"]').scrollIntoView({ block: 'center' }));
await page.waitForTimeout(800);

// 1. camera round-trip: L0 -> cluster -> back
out.camL0 = await page.evaluate(CAM);
const pill = await page.evaluate(() => {
  const el = [...document.querySelectorAll('[data-g09-cluster-node]')].find(e => /Дом Давида/.test(e.getAttribute('aria-label') || ''));
  const b = el.getBoundingClientRect();
  return { x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2) };
});
await page.mouse.click(pill.x, pill.y);
await page.waitForTimeout(1100);
out.camL1 = await page.evaluate(CAM);
// pan the camera a little while in L1 (wheel drag), then go back
await page.mouse.move(700, 500);
await page.keyboard.down('Space');
await page.mouse.down(); await page.mouse.move(760, 545, { steps: 8 }); await page.mouse.up();
await page.keyboard.up('Space');
await page.waitForTimeout(500);
out.camL1Dragged = await page.evaluate(CAM);
await page.click('[data-g09-back]');
await page.waitForTimeout(900);
out.camBack = await page.evaluate(CAM);
out.afterBack = await page.evaluate(() => ({ focusTag: document.activeElement?.tagName, focusCluster: document.activeElement?.closest?.('[data-g09-cluster-node]')?.getAttribute('data-g09-cluster-node') || null }));

// 2. relation inspector control: find an element with a "Основание связи" title in a cluster scene
const enter = async (name) => {
  const p = await page.evaluate(n => {
    const el = [...document.querySelectorAll('[data-g09-cluster-node]')].find(e => (e.getAttribute('aria-label') || '').includes(n));
    if (!el) return null; const b = el.getBoundingClientRect();
    return { x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2) };
  }, name);
  if (!p) return false;
  await page.mouse.click(p.x, p.y);
  await page.waitForTimeout(1000);
  return true;
};
out.relationControl = [];
for (const cluster of ['12 колен Израиля', 'Левиты', 'Священники']) {
  const ok = await enter(cluster);
  if (!ok) continue;
  const hit = await page.evaluate(() => {
    const cand = [...document.querySelectorAll('circle[data-spatial-hit="true"], g[data-spatial-hit="true"], line[data-spatial-hit="true"], path[data-spatial-hit="true"]')].filter(el => /Основание связи/.test(el.textContent || ''));
    if (!cand.length) return { found: false, scene: document.querySelector('[data-g09-scene]')?.getAttribute('data-g09-scene') };
    const el = cand[0]; const b = el.getBoundingClientRect();
    return { found: true, tag: el.tagName, x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2), w: +b.width.toFixed(1), h: +b.height.toFixed(1), scene: document.querySelector('[data-g09-scene]')?.getAttribute('data-g09-scene') };
  });
  out.relationControl.push({ cluster, hit });
  if (hit.found) {
    const camBefore = await page.evaluate(CAM);
    await page.mouse.click(hit.x, hit.y);
    await page.waitForTimeout(700);
    out.inspectorOpen = await page.evaluate(INSP);
    await page.screenshot({ path: '/tmp/shots5/l1-relation-inspector.png' });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(700);
    out.inspectorAfterEscape = await page.evaluate(INSP);
    out.camAfterEscape = await page.evaluate(CAM);
    out.camBeforeInspector = camBefore;
    break;
  }
  await page.click('[data-g09-back]').catch(() => {});
  await page.waitForTimeout(700);
}
out.errors = errs.slice(0, 3);
await ctx.close();
await browser.close();
fs.writeFileSync('/tmp/shots5/v5e.json', JSON.stringify(out, null, 2));
for (const [k, v] of Object.entries(out)) console.log(k, JSON.stringify(v).slice(0, 420));
