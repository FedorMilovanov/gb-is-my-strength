import { chromium as pw } from '/tmp/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
const PORT = process.env.PORT || 8106;
const URL = `http://127.0.0.1:${PORT}/rodosloviye/?atlas=svg`;
const out = { ts: new Date().toISOString(), url: URL };
const browser = await pw.launch({ executablePath: '/tmp/chromium', args: ['--no-sandbox', '--disable-dev-shm-usage'], env: { ...process.env, LD_LIBRARY_PATH: '/tmp/al2023/lib' } });

// corrected ownership: resolve to the nearest *actionable* ancestor, compare actions (label + person id)
const auditActions = () => {
  const actionOf = el => {
    let n = el;
    while (n && n !== document.body) {
      if (n.getAttribute) {
        const role = n.getAttribute('role');
        if (n.tagName === 'BUTTON' || role === 'button' || n.getAttribute('data-spatial-hit') === 'true') {
          const label = (n.getAttribute('aria-label') || (n.textContent || '').trim()).slice(0, 60);
          const person = n.getAttribute('data-g09-fan-person') || n.getAttribute('data-g09-cluster-node') || n.getAttribute('data-g09-legal-spine') || null;
          return { label, person, tag: n.tagName, marker: n.hasAttribute('data-g09-fan-leaf-rect') ? 'leafrect' : null };
        }
      }
      n = n.parentElement;
    }
    return null;
  };
  const nodes = [];
  const seen = new Set();
  for (const el of document.querySelectorAll('[data-spatial-hit="true"]')) {
    const a = actionOf(el);
    if (!a) continue;
    const key = a.label + '|' + (a.person || '');
    const b = el.getBoundingClientRect();
    if (b.width < 2 || b.height < 2) continue;
    if (seen.has(key)) continue; seen.add(key);
    // painted union
    let u = null;
    for (const k of el.querySelectorAll('rect,circle,line,path,text,ellipse')) {
      if (getComputedStyle(k).pointerEvents === 'none') continue;
      const kb = k.getBoundingClientRect();
      if (!kb.width && !kb.height) continue;
      u = u ? { l: Math.min(u.l, kb.left), t: Math.min(u.t, kb.top), r: Math.max(u.r, kb.right), b: Math.max(u.b, kb.bottom) } : { l: kb.left, t: kb.top, r: kb.right, b: kb.bottom };
    }
    const R = u || { l: b.left, t: b.top, r: b.right, b: b.bottom };
    let same = 0, total = 0; const others = {};
    for (const fy of [0.15, 0.5, 0.85]) for (const fx of [0.15, 0.5, 0.85]) {
      const x = Math.round(R.l + (R.r - R.l) * fx), y = Math.round(R.t + (R.b - R.t) * fy);
      if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
      total++;
      const top = document.elementFromPoint(x, y);
      const ta = top ? actionOf(top) : null;
      if (ta && (ta.label === a.label || (ta.person && ta.person === a.person))) same++;
      else if (ta) others[ta.label] = (others[ta.label] || 0) + 1;
      else others['none'] = (others['none'] || 0) + 1;
    }
    nodes.push({ label: a.label, person: a.person, total, same, actionUsable: total ? +(same / total).toFixed(2) : null, differentAction: others, rect: { w: Math.round(R.r - R.l), h: Math.round(R.b - R.t) } });
  }
  return nodes;
};

for (const [w, h, name] of [[1440, 1000, 'desktop'], [390, 844, 'mobile'], [844, 390, 'landscape']]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 900 });
  const page = await ctx.newPage();
  await page.goto(URL, { waitUntil: 'networkidle', timeout: 90000 });
  await page.evaluate(() => document.querySelector('[data-g09-scene="l0"]')?.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(800);
  const nodes = await page.evaluate(auditActions);
  const blocked = nodes.filter(n => n.actionUsable !== null && n.actionUsable < 1);
  out[name] = {
    nodes: nodes.length,
    fullAction: nodes.filter(n => n.actionUsable === 1).length,
    partiallyIntercepted: blocked.length,
    interceptedByDifferentAction: blocked.filter(n => Object.keys(n.differentAction).some(k => k !== 'none')).length,
    list: blocked.slice(0, 8),
  };
  // floating controls inventory (screen), with selectors
  out[name].floating = await page.evaluate(() => {
    const box = el => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return { w: Math.round(r.width), h: Math.round(r.height), l: Math.round(r.left), t: Math.round(r.top), display: cs.display, position: cs.position, visible: r.width > 4 && r.height > 4 && cs.display !== 'none' && cs.visibility !== 'hidden' }; };
    const root = document.querySelector('#gbFloatingControls');
    const g09Search = [...document.querySelectorAll('button')].filter(b => /Открыть поиск/.test(b.getAttribute('aria-label') || '')).map(b => ({ label: b.getAttribute('aria-label'), ...box(b) }));
    const siteSearch = [...document.querySelectorAll('button, [role="search"] input, input[type="search"]')].filter(el => /Поиск по сайту|Ctrl K/i.test((el.getAttribute('aria-label') || el.getAttribute('placeholder') || ''))).map(el => ({ label: (el.getAttribute('aria-label') || el.getAttribute('placeholder') || '').slice(0, 30), ...box(el) }));
    return {
      floatingRoot: root ? { id: root.id, cls: root.className, ...box(root), children: [...root.children].map(c => ({ tag: c.tagName, cls: c.className, label: (c.getAttribute('aria-label') || '').slice(0, 24), ...box(c) })) } : 'absent',
      g09Search, siteSearch,
      themeVisible: [...document.querySelectorAll('.gb-fc-theme, #themeToggle')].map(el => ({ id: el.id, cls: el.className, ...box(el) })),
    };
  });
  await ctx.close();
}

// print media audit: what still paints as a control, and via which ancestor
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await ctx.newPage();
  await page.goto(URL, { waitUntil: 'networkidle', timeout: 90000 });
  await page.evaluate(() => document.querySelector('[data-g09-scene="l0"]')?.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(600);
  await page.emulateMedia({ media: 'print' });
  await page.waitForTimeout(500);
  out.printChrome = await page.evaluate(() => {
    const sel = el => {
      const parts = [];
      let n = el;
      for (let i = 0; i < 4 && n && n !== document.body; i++) {
        parts.unshift(n.tagName.toLowerCase() + (n.id ? '#' + n.id : '') + (typeof n.className === 'string' && n.className ? '.' + n.className.trim().split(/\s+/).slice(0, 2).join('.') : ''));
        n = n.parentElement;
      }
      return parts.join(' > ');
    };
    const visible = [];
    for (const el of document.querySelectorAll('button, a[href], input, [role="button"]')) {
      const b = el.getBoundingClientRect(); const cs = getComputedStyle(el);
      if (b.width > 10 && b.height > 10 && cs.display !== 'none' && cs.visibility !== 'hidden' && cs.opacity !== '0') {
        visible.push({ label: (el.getAttribute('aria-label') || (el.textContent || '').trim()).slice(0, 34), w: Math.round(b.width), h: Math.round(b.height), chain: sel(el) });
      }
    }
    const fc = document.querySelector('#gbFloatingControls');
    return {
      visibleCount: visible.length,
      visible: visible.slice(0, 12),
      floatingPrint: fc ? (() => { const cs = getComputedStyle(fc); const b = fc.getBoundingClientRect(); return { display: cs.display, visibility: cs.visibility, w: Math.round(b.width), h: Math.round(b.height), chain: sel(fc) }; })() : 'absent',
      themeToggleInPrint: (() => { const t = document.querySelector('#themeToggle'); if (!t) return 'absent'; const cs = getComputedStyle(t); return { display: cs.display, w: Math.round(t.getBoundingClientRect().width) }; })(),
    };
  });
  await ctx.close();
}
await browser.close();
fs.mkdirSync('/tmp/shots9', { recursive: true });
fs.writeFileSync('/tmp/shots9/erratum.json', JSON.stringify(out, null, 2));
for (const k of ['desktop', 'mobile', 'landscape']) {
  const v = out[k];
  console.log(k, JSON.stringify({ nodes: v.nodes, fullAction: v.fullAction, partial: v.partiallyIntercepted, differentAction: v.interceptedByDifferentAction, list: v.list.slice(0, 2) }).slice(0, 700));
  console.log('  floating', JSON.stringify(v.floating).slice(0, 700));
}
console.log('print', JSON.stringify(out.printChrome).slice(0, 900));
