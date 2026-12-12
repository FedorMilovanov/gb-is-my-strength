import { chromium as pw } from '/tmp/pw/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
const browser = await pw.launch({ executablePath: '/tmp/chromium/chrome', args: ['--no-sandbox','--disable-dev-shm-usage'], env: { ...process.env, LD_LIBRARY_PATH: '/tmp/al2023/lib/lib' } });
const URL = 'http://127.0.0.1:8103/rodosloviye/?atlas=svg';
const out = { ts: new Date().toISOString() };

const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await ctx.newPage();
await page.goto(URL, { waitUntil: 'networkidle', timeout: 90000 });
await page.evaluate(() => document.querySelector('[data-g09-scene="l0"]').scrollIntoView({ block: 'center' }));
await page.waitForTimeout(700);

// 1. How much of each spine segment is covered by later-painted (non-spine) geometry?
out.spineCoverage = await page.evaluate(() => {
  const owner = el => {
    let n = el;
    while (n && n !== document.body) {
      const a = n.getAttribute && n.getAttribute('data-g09-spine-segment');
      if (a) return 'spine:' + a;
      if (n.getAttribute && n.getAttribute('data-g09-cluster-node')) return 'cluster:' + n.getAttribute('data-g09-cluster-node');
      if (n.getAttribute && n.getAttribute('data-g09-legal-spine')) return 'legal:' + n.getAttribute('data-g09-legal-spine');
      n = n.parentElement;
    }
    return 'other:' + (el.tagName || '?');
  };
  const segs = [...document.querySelectorAll('[data-g09-spine-segment]')];
  const rows = [];
  for (const g of segs) {
    const line = g.querySelector('line');
    const b = line.getBoundingClientRect();
    const x = Math.round(b.x + b.width / 2);
    let covered = 0, total = 0; const byOwner = {};
    for (let i = 0; i <= 20; i++) {
      const y = Math.round(b.top + (b.height * i) / 20);
      if (y < 0 || y > innerHeight) continue;
      total++;
      const top = document.elementFromPoint(x, y);
      const o = top ? owner(top) : 'none';
      byOwner[o] = (byOwner[o] || 0) + 1;
      if (!o.startsWith('spine:') && !o.startsWith('legal:')) covered++;
    }
    rows.push({ seg: g.getAttribute('data-g09-spine-segment'), kind: g.getAttribute('data-g09-spine-kind'), len: Math.round(b.height), total, covered, byOwner });
  }
  return rows;
});

// 2. Keyboard path: Tab to a cluster pill, Enter, then where is focus?
{
  const p2 = page;
  const pills = await p2.evaluate(() => [...document.querySelectorAll('[data-g09-cluster-node]')].map(el => el.getAttribute('data-g09-cluster-node')));
  let entered = null;
  for (let i = 0; i < 30 && !entered; i++) {
    await p2.keyboard.press('Tab');
    const info = await p2.evaluate(() => {
      const a = document.activeElement;
      const c = a?.closest?.('[data-g09-cluster-node]');
      return { isCluster: !!c, id: c?.getAttribute('data-g09-cluster-node') || null };
    });
    if (info.isCluster) {
      await p2.keyboard.press('Enter');
      await p2.waitForTimeout(1000);
      entered = await p2.evaluate(() => ({
        scene: document.querySelector('[data-g09-scene]')?.getAttribute('data-g09-scene'),
        focusTag: document.activeElement?.tagName,
        focusLabel: (document.activeElement?.getAttribute?.('aria-label') || '').slice(0, 50),
        backVisible: !!document.querySelector('.g09-back, [aria-label*="Назад"]'),
      }));
      out.keyboardEnter = { pillCount: pills.length, id: info.id, after: entered };
    }
    if (i > 28) out.keyboardEnter = { pillCount: pills.length, reached: false };
  }
  // 3. Escape from L1 back to L0: does focus return to the pill?
  if (out.keyboardEnter?.after) {
    await p2.keyboard.press('Escape');
    await p2.waitForTimeout(900);
    out.keyboardEscape = await p2.evaluate(() => ({
      scene: document.querySelector('[data-g09-scene]')?.getAttribute('data-g09-scene'),
      focusTag: document.activeElement?.tagName,
      focusCluster: document.activeElement?.closest?.('[data-g09-cluster-node]')?.getAttribute('data-g09-cluster-node') || null,
    }));
  }
}

await ctx.close();
await browser.close();
fs.writeFileSync('/tmp/shots6/v5d.json', JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 1).slice(0, 5000));
