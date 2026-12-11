import { chromium as pw } from '/tmp/pw/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
const browser = await pw.launch({ executablePath: '/tmp/chromium/chrome', args: ['--no-sandbox','--disable-dev-shm-usage'], env: { ...process.env, LD_LIBRARY_PATH: '/tmp/al2023/lib/lib' } });
const URL = 'http://127.0.0.1:8103/rodosloviye/?atlas=svg';
const out = { ts: new Date().toISOString() };
const INSP = () => {
  const el = document.querySelector('[data-genealogy-relation-details]');
  return {
    open: !!el,
    kind: el ? (el.querySelector('.genealogy-relation-kind')?.textContent || '').trim() : null,
    head: el ? (el.querySelector('h3')?.textContent || '').trim() : null,
    nonBio: el ? /небиологическ/i.test(el.textContent || '') : false,
    focus: { tag: document.activeElement?.tagName, label: (document.activeElement?.getAttribute?.('aria-label') || '').slice(0, 60), cls: (document.activeElement?.getAttribute?.('class') || '').slice(0, 40) },
  };
};

const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await ctx.newPage();
const errs = []; page.on('pageerror', e => errs.push(String(e).slice(0, 140)));
page.on('console', m => { if (m.type() === 'error') errs.push('console:' + m.text().slice(0, 120)); });
await page.goto(URL, { waitUntil: 'networkidle', timeout: 90000 });
await page.evaluate(() => document.querySelector('[data-g09-scene="l0"]').scrollIntoView({ block: 'center' }));
await page.waitForTimeout(800);

out.attrs = await page.evaluate(() => {
  const g = document.querySelector('[data-g09-legal-spine]');
  const line = g.querySelector('line');
  return { id: g.getAttribute('data-g09-legal-spine'), hit: g.getAttribute('data-spatial-hit'), role: g.getAttribute('role'), tabindex: g.getAttribute('tabindex'), label: g.getAttribute('aria-label'), cls: g.getAttribute('class'), strokeW: line.getAttribute('stroke-width'), dash: line.getAttribute('stroke-dasharray') };
});

out.coverage = await page.evaluate(() => {
  const owner = el => {
    let n = el;
    while (n && n !== document.body) {
      if (n.getAttribute) {
        if (n.getAttribute('data-g09-legal-spine')) return 'legal';
        if (n.getAttribute('data-g09-spine-segment')) return 'spine';
        if (n.getAttribute('data-g09-cluster-node')) return 'cluster';
        if (n.getAttribute('role') === 'button') return 'button';
      }
      n = n.parentElement;
    }
    return 'other:' + (el.tagName || '?');
  };
  const g = document.querySelector('[data-g09-legal-spine]');
  const line = g.querySelector('line');
  const b = line.getBoundingClientRect();
  const x = Math.round(b.x + b.width / 2);
  let reach = 0, total = 0; const byOwner = {};
  for (let i = 0; i <= 20; i++) {
    const y = Math.round(b.top + (b.height * i) / 20);
    if (y < 0 || y > innerHeight) continue;
    total++;
    const top = document.elementFromPoint(x, y);
    const o = top ? owner(top) : 'none';
    byOwner[o] = (byOwner[o] || 0) + 1;
    if (o === 'legal') reach++;
  }
  return { x, lineTop: Math.round(b.top), lineH: Math.round(b.height), total, reach, byOwner };
});

// pointer activation attempts
out.pointer = [];
for (const [dx, dy] of [[0, 0], [0, -4], [0, 4], [0, -10], [0, 10]]) {
  const p = await page.evaluate(({ dx, dy }) => {
    const line = document.querySelector('[data-g09-legal-spine] line').getBoundingClientRect();
    return { x: Math.round(line.x + line.width / 2) + dx, y: Math.round(line.y + line.height / 2) + dy };
  }, { dx, dy });
  await page.mouse.click(p.x, p.y);
  await page.waitForTimeout(400);
  const probe = await page.evaluate(INSP);
  out.pointer.push({ dx, dy, open: probe.open, kind: probe.kind, scene: await page.evaluate(() => document.querySelector('[data-g09-scene]')?.getAttribute('data-g09-scene')) });
  if (probe.open) { await page.keyboard.press('Escape'); await page.waitForTimeout(400); }
}

// keyboard activation
out.keyboardActivate = [];
for (const key of ['Enter', ' ']) {
  await page.evaluate(() => document.querySelector('[data-g09-legal-spine]').focus());
  await page.keyboard.press(key === ' ' ? 'Space' : key);
  await page.waitForTimeout(600);
  const probe = await page.evaluate(INSP);
  out.keyboardActivate.push({ key, open: probe.open, kind: probe.kind, head: probe.head, focus: probe.focus });
  if (probe.open) {
    await page.screenshot({ path: '/tmp/shots6/legal-inspector-open.png' });
    await page.keyboard.press('Escape');
    await page.waitForTimeout(600);
    out.afterEscape = await page.evaluate(INSP);
    out.escFocusOnSegment = await page.evaluate(() => document.activeElement?.hasAttribute('data-g09-legal-spine') || !!document.activeElement?.closest?.('[data-g09-legal-spine]'));
    break;
  }
}

// click through the legal group's own rect/text (not the line): does any descendant receive the click?
out.descendantHit = await page.evaluate(() => {
  const g = document.querySelector('[data-g09-legal-spine]');
  const kids = [...g.children].map(k => { const b = k.getBoundingClientRect(); return { tag: k.tagName, w: +b.width.toFixed(1), h: +b.height.toFixed(1) }; });
  return { children: kids };
});
out.errors = errs.slice(0, 4);
await ctx.close();
await browser.close();
fs.writeFileSync('/tmp/shots6/v6f.json', JSON.stringify(out, null, 2));
for (const [k, v] of Object.entries(out)) console.log(k, JSON.stringify(v).slice(0, 800));
