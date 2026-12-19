import { chromium } from '/tmp/infra/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';

const BASE = process.env.BASE || 'http://127.0.0.1:8112';
const OUT = '/tmp/pw13';
const args = ['--no-sandbox', '--disable-dev-shm-usage', '--disable-setuid-sandbox', '--disable-gpu', '--font-render-hinting=none'];
const results = { base: BASE };
const browser = await chromium.launch({ executablePath: '/tmp/chromium', args });

const parseRGB = s => { const m = String(s).match(/rgba?\(([^)]+)\)/); if (!m) return null;
  const p = m[1].split(/[,/ ]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p[3] ?? 1 }; };
const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
const contrast = (a, b) => { const l1 = lum(a), l2 = lum(b);
  return +(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05))).toFixed(2); };

async function ctxPage(w, h, mobile = false) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: mobile, hasTouch: mobile, colorScheme: 'light' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e).slice(0, 160)));
  return { ctx, page, errors };
}

// ---------- A. default entry: what does the CTA actually open ----------
for (const [tag, w, h, mobile] of [['desktop', 1440, 1000, false], ['mobile', 390, 844, true]]) {
  const { ctx, page, errors } = await ctxPage(w, h, mobile);
  const out = { pageErrors: errors };
  try {
    await page.goto(`${BASE}/rodosloviye/`, { waitUntil: 'networkidle', timeout: 90000 });
    await page.waitForTimeout(1200);
    const state = () => page.evaluate(() => {
      const st = document.querySelector('[data-g09-spatial]');
      const rf = document.querySelector('.react-flow__node');
      const nodes = [...document.querySelectorAll('.react-flow__node')].filter(el => el.getBoundingClientRect().width > 0);
      const canvas = document.querySelector('.genealogy-canvas');
      const cr = canvas?.getBoundingClientRect();
      const area = nodes.reduce((sum, el) => { const r = el.getBoundingClientRect(); return sum + r.width * r.height; }, 0);
      return {
        spatialPresent: !!st, spatialVisible: st ? st.getBoundingClientRect().width > 0 : false,
        classicNodes: nodes.length,
        classicCanvas: cr ? { w: Math.round(cr.width), h: Math.round(cr.height) } : null,
        cardsAreaShare: cr ? +((area / (cr.width * cr.height)) * 100).toFixed(1) : null,
        atlasToggle: !!document.querySelector('[data-genealogy-atlas-toggle]'),
        url: location.pathname + location.search,
        scrollY: Math.round(window.scrollY),
        docHeight: document.documentElement.scrollHeight,
      };
    });
    out.before = await state();
    await page.locator('a:has-text("Исследовать атлас")').first().click();
    await page.waitForTimeout(1500);
    out.afterCta = await state();
    await page.screenshot({ path: `${OUT}/default-${tag}-after-cta.png` });
    const toggle = page.locator('[data-genealogy-atlas-toggle]');
    out.toggleFound = await toggle.count();
    if (out.toggleFound) {
      await toggle.first().click();
      await page.waitForTimeout(1500);
      out.afterToggle = await state();
      out.toggleAria = await toggle.first().getAttribute('aria-pressed').catch(() => null);
      await page.screenshot({ path: `${OUT}/default-${tag}-after-toggle.png` });
    }
  } catch (e) { out.error = String(e).slice(0, 300); }
  results['default-' + tag] = out;
  await ctx.close();
}

// ---------- B. dark theme correctness ----------
{
  const { ctx, page, errors } = await ctxPage(1440, 1000);
  const out = { pageErrors: errors };
  try {
    await page.goto(`${BASE}/rodosloviye/?atlas=svg`, { waitUntil: 'networkidle', timeout: 90000 });
    await page.locator('[data-g09-spatial]').waitFor({ state: 'visible', timeout: 60000 });
    await page.locator('[data-g09-spatial]').evaluate(el => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
    await page.waitForTimeout(600);
    const probe = () => page.evaluate(() => {
      const anchor = document.querySelector('[data-g09-anchor]');
      const nameEl = anchor ? [...anchor.querySelectorAll('*')].find(n => !n.children.length && (n.textContent || '').trim()) : null;
      const bgOf = el => { let e = el; while (e && e !== document.documentElement) { const bg = getComputedStyle(e).backgroundColor;
        const m = bg.match(/rgba?\(([^)]+)\)/); if (m) { const p = m[1].split(/[,/ ]+/).filter(Boolean).map(Number); if ((p[3] ?? 1) > 0.5) return bg; } e = e.parentElement; }
        return getComputedStyle(document.body).backgroundColor; };
      const spatial = document.querySelector('[data-g09-spatial]');
      return { dark: document.documentElement.classList.contains('dark'), dataTheme: document.documentElement.getAttribute('data-theme'),
        htmlBg: getComputedStyle(document.documentElement).backgroundColor, bodyBg: getComputedStyle(document.body).backgroundColor,
        cardBg: anchor ? bgOf(anchor) : null, nameColor: nameEl ? getComputedStyle(nameEl).color : null,
        sceneBg: spatial ? bgOf(spatial) : null };
    });
    out.light = await probe();
    const clicked = await page.evaluate(() => {
      const b = document.querySelector('#themeToggle, .gb-fc-theme, [data-fc-theme]');
      if (!b) return null;
      b.click(); return b.id || b.className;
    });
    await page.waitForTimeout(1200);
    out.toggleClicked = clicked;
    out.dark = await probe();
    await page.screenshot({ path: `${OUT}/dark-desktop.png` });
  } catch (e) { out.error = String(e).slice(0, 300); }
  for (const m of ['light', 'dark']) {
    const s = out[m];
    if (s) { const fg = parseRGB(s.nameColor), bg = parseRGB(s.cardBg); out[m + 'Contrast'] = fg && bg ? contrast(fg, bg) : null; }
  }
  results.dark = out;
  await ctx.close();
}

// ---------- C. REF06 tribes + L2 context ----------
{
  const { ctx, page, errors } = await ctxPage(1440, 1000);
  const out = { pageErrors: errors };
  try {
    await page.goto(`${BASE}/rodosloviye/?atlas=svg`, { waitUntil: 'networkidle', timeout: 90000 });
    await page.locator('[data-g09-spatial]').waitFor({ state: 'visible', timeout: 60000 });
    await page.locator('[data-g09-spatial]').evaluate(el => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
    await page.waitForTimeout(700);
    const cam = () => page.evaluate(() => { const g = document.querySelector('[data-g09-scene] g[transform*="matrix"]');
      return g ? g.getAttribute('transform') : null; });
    out.cameraL0 = await cam();
    const node = page.locator('[data-g09-cluster-node="tribes-12"]');
    out.clusterNode = await node.count();
    if (out.clusterNode) {
      await node.first().click();
      await page.waitForTimeout(1200);
      out.level = await page.evaluate(() => document.querySelector('[data-g09-spatial]')?.getAttribute('data-g09-level'));
      const sons = await page.locator('[data-g09-tribe-son]').evaluateAll(els => els.map(el => {
        const r = el.getBoundingClientRect();
        const t = [...el.querySelectorAll('*')].find(n => !n.children.length && (n.textContent || '').trim());
        const rr = t ? (() => { const range = document.createRange(); range.selectNodeContents(t); return range.getBoundingClientRect(); })() : null;
        return { w: +r.width.toFixed(1), h: +r.height.toFixed(1), font: t ? getComputedStyle(t).fontSize : null, textH: rr ? +rr.height.toFixed(1) : null };
      }));
      out.tribes = { sons: sons.length, minW: sons.length ? Math.min(...sons.map(s => s.w)) : null,
        minH: sons.length ? Math.min(...sons.map(s => s.h)) : null,
        fonts: [...new Set(sons.map(s => s.font))], renderedTextHeights: [...new Set(sons.map(s => s.textH))],
        below36: sons.filter(s => s.w < 36 || s.h < 36).length };
      out.cameraL1 = await cam();
      await page.screenshot({ path: `${OUT}/tribes-1440.png` });
      const son = page.locator('[data-g09-tribe-son]').first();
      if (await son.count()) {
        await son.click();
        await page.waitForTimeout(900);
        out.l2 = await page.evaluate(() => ({ level: document.querySelector('[data-g09-spatial]')?.getAttribute('data-g09-level'),
          sceneLevel: document.querySelector('[data-g09-spatial]')?.getAttribute('data-g09-scene-level'),
          scenes: [...document.querySelectorAll('[data-g09-scene]')].map(el => el.getAttribute('data-g09-scene')),
          detailsOpen: !!document.querySelector('[data-genealogy-details]') }));
        await page.keyboard.press('Escape');
        await page.waitForTimeout(900);
        out.afterEscape = await page.evaluate(() => ({ level: document.querySelector('[data-g09-spatial]')?.getAttribute('data-g09-level'),
          camera: (() => { const g = document.querySelector('[data-g09-scene] g[transform*="matrix"]'); return g ? g.getAttribute('transform') : null; })(),
          focus: document.activeElement?.getAttribute('data-g09-tribe-son') || document.activeElement?.tagName }));
        out.cameraRestored = out.afterEscape.camera === out.cameraL1;
      }
    }
  } catch (e) { out.error = String(e).slice(0, 400); }
  results.tribes = out;
  await ctx.close();
}

await browser.close();
fs.writeFileSync(`${OUT}/pass13b.json`, JSON.stringify(results, null, 2));
console.log(JSON.stringify(results, null, 2).slice(0, 7000));
