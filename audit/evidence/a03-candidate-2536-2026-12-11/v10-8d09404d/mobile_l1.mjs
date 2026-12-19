import { chromium as pw } from '/tmp/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
const URL = 'http://127.0.0.1:8108/rodosloviye/?atlas=svg';
const out = { ts: new Date().toISOString() };
const b = await pw.launch({ executablePath: '/tmp/chromium', args: ['--no-sandbox','--disable-dev-shm-usage'], env: { ...process.env, LD_LIBRARY_PATH: '/tmp/al2023/lib' } });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: 2 });
const p = await ctx.newPage();
await p.goto(URL, { waitUntil: 'networkidle', timeout: 90000 });
await p.waitForTimeout(900);
const enter = async name => {
  await p.evaluate(n => {
    const el = [...document.querySelectorAll('[data-g09-cluster-node]')].find(e => (e.getAttribute('aria-label') || '').includes(n));
    el?.scrollIntoView({ block: 'center', behavior: 'instant' });
  }, name);
  await p.waitForTimeout(700);
  const c = await p.evaluate(n => {
    const el = [...document.querySelectorAll('[data-g09-cluster-node]')].find(e => (e.getAttribute('aria-label') || '').includes(n));
    if (!el) return null; const r = el.getBoundingClientRect();
    return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
  }, name);
  if (!c) return false;
  await p.mouse.click(c.x, c.y);
  await p.waitForTimeout(1300);
  return (await p.evaluate(() => document.querySelector('[data-g09-scene]')?.getAttribute('data-g09-scene'))) !== 'l0';
};
out.entered = await enter('Семья Авраама');
await p.evaluate(() => document.querySelector('[data-g09-scene]')?.scrollIntoView({ block: 'start' }));
await p.waitForTimeout(700);
out.l1 = await p.evaluate(() => {
  const sc = document.querySelector('[data-g09-scene]');
  const cards = [...sc.querySelectorAll('[data-spatial-hit="true"]')].map(el => {
    const r = el.getBoundingClientRect();
    const texts = [...el.querySelectorAll('text')].map(t => ({ t: (t.textContent || '').trim(), fs: parseFloat(getComputedStyle(t).fontSize) }));
    return { label: (el.getAttribute('aria-label') || '').slice(0, 40), w: Math.round(r.width), h: Math.round(r.height), inViewport: r.top >= 0 && r.bottom <= innerHeight, texts };
  });
  const nameSizes = cards.flatMap(c => c.texts.filter(x => /[А-ЯЁ][а-яё]{2,}/.test(x.t)).map(x => x.fs)).filter(n => n > 0).sort((a, b) => a - b);
  const sceneText = (sc.textContent || '');
  return {
    scene: sc.getAttribute('data-g09-scene'),
    cards: cards.length,
    inViewport: cards.filter(c => c.inViewport).length,
    heights: { min: Math.min(...cards.map(c => c.h)), median: cards.map(c => c.h).sort((a, b) => a - b)[Math.floor(cards.length / 2)] },
    below36: cards.filter(c => c.h < 36).length,
    nameFont: { n: nameSizes.length, min: nameSizes[0], median: nameSizes[Math.floor(nameSizes.length / 2)], max: nameSizes[nameSizes.length - 1] },
    caveats: { mother: /мать|матер/i.test(sceneText), notRecorded: /не записан|не указан|нет данн/i.test(sceneText), outside: /вне .*срез|вне 154/i.test(sceneText) },
    sampleCards: cards.slice(0, 4),
  };
});
await p.screenshot({ path: '/tmp/shots10/mobile-l1-abraham.png' });
await b.close();
fs.writeFileSync('/tmp/shots10/mobile_l1.json', JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 1).slice(0, 3000));
