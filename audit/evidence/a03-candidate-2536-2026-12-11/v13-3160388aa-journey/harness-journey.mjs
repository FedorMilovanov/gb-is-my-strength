import { chromium } from '/tmp/infra/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';

const BASE = process.env.BASE || 'http://127.0.0.1:8112';
const OUT = '/tmp/pw13';
const args = ['--no-sandbox', '--disable-dev-shm-usage', '--disable-setuid-sandbox', '--disable-gpu', '--font-render-hinting=none'];
const r1 = v => +v.toFixed(1);
const results = { base: BASE };

const browser = await chromium.launch({ executablePath: '/tmp/chromium', args });

const parseRGB = s => {
  const m = String(s).match(/rgba?\(([^)]+)\)/);
  if (!m) return null;
  const p = m[1].split(/[,/ ]+/).filter(Boolean).map(Number);
  return { r: p[0], g: p[1], b: p[2], a: p[3] ?? 1 };
};
const lum = c => {
  const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
};
const contrast = (a, b) => {
  const l1 = lum(a), l2 = lum(b);
  return +(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05))).toFixed(2);
};

// ---------- 1. entry page: hero → CTA → atlas ----------
for (const [tag, w, h, mobile] of [['desktop', 1440, 1000, false], ['mobile', 390, 844, true]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: mobile, hasTouch: mobile, colorScheme: 'light' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e).slice(0, 160)));
  const out = { pageErrors: errors };
  try {
    await page.goto(`${BASE}/rodosloviye/`, { waitUntil: 'networkidle', timeout: 90000 });
    await page.waitForTimeout(800);
    out.docHeight = await page.evaluate(() => document.documentElement.scrollHeight);
    out.hero = await page.evaluate(() => {
      const hero = document.querySelector('.genealogy-hero');
      const r = hero?.getBoundingClientRect();
      return hero ? { h: Math.round(r.height), top: Math.round(r.top + window.scrollY) } : null;
    });
    out.atlasTopFromPageTop = await page.evaluate(() => {
      const el = document.querySelector('#genealogy-tree');
      return el ? Math.round(el.getBoundingClientRect().top + window.scrollY) : null;
    });
    out.stageTopFromPageTop = await page.evaluate(() => {
      const el = document.querySelector('[data-g09-spatial]');
      return el ? Math.round(el.getBoundingClientRect().top + window.scrollY) : null;
    });
    out.cta = await page.evaluate(() => {
      const a = [...document.querySelectorAll('a')].find(x => /Исследовать атлас/.test(x.textContent || ''));
      if (!a) return null;
      const r = a.getBoundingClientRect();
      return { text: (a.textContent || '').trim(), href: a.getAttribute('href'),
        box: { y: Math.round(r.y + window.scrollY), w: Math.round(r.width), h: Math.round(r.height) } };
    });
    await page.screenshot({ path: `${OUT}/entry-${tag}.png` });
    // click CTA
    const cta = page.locator('a:has-text("Исследовать атлас")').first();
    if (await cta.count()) {
      await cta.click();
      await page.waitForTimeout(1200);
      out.afterCta = await page.evaluate(() => {
        const st = document.querySelector('[data-g09-spatial]');
        const r = st?.getBoundingClientRect();
        return { scrollY: Math.round(window.scrollY), stageTopInViewport: r ? Math.round(r.top) : null,
          stageH: r ? Math.round(r.height) : null, level: st?.getAttribute('data-g09-level') ?? null };
      });
      await page.screenshot({ path: `${OUT}/entry-${tag}-after-cta.png` });
    }
    // route probe
    out.atlasRoute = await page.evaluate(async () => {
      try { const r = await fetch('/rodosloviye/atlas/', { redirect: 'follow' }); return r.status; } catch (e) { return 'err'; }
    });
  } catch (e) { out.error = String(e).slice(0, 300); }
  results['entry-' + tag] = out;
  await ctx.close();
}

// ---------- 2. dark theme contrast (desktop L0, mobile REF09) ----------
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, colorScheme: 'light' });
  const page = await ctx.newPage();
  const out = {};
  try {
    await page.goto(`${BASE}/rodosloviye/?atlas=svg`, { waitUntil: 'networkidle', timeout: 90000 });
    await page.locator('[data-g09-spatial]').waitFor({ state: 'visible', timeout: 60000 });
    await page.locator('[data-g09-spatial]').evaluate(el => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
    await page.waitForTimeout(500);
    const sample = async () => page.evaluate(() => {
      const anchor = document.querySelector('[data-g09-anchor]');
      const nameEl = anchor ? [...anchor.querySelectorAll('*')].find(n => !n.children.length && (n.textContent || '').trim()) : null;
      const cardEl = anchor;
      const cardBg = cardEl ? getComputedStyle(cardEl).backgroundColor || getComputedStyle(cardEl.parentElement).backgroundColor : null;
      const sceneBg = (() => { const s = document.querySelector('[data-g09-scene]'); return s ? getComputedStyle(s).backgroundColor : null; })();
      return {
        name: nameEl ? getComputedStyle(nameEl).color : null,
        cardBg, sceneBg,
        fontSize: nameEl ? getComputedStyle(nameEl).fontSize : null,
        docDark: document.documentElement.classList.contains('dark'),
        theme: document.documentElement.getAttribute('data-theme'),
      };
    });
    out.light = await sample();
    // toggle theme via floating controls
    const toggled = await page.evaluate(() => {
      const btn = document.querySelector('#themeToggle, .gb-fc-theme, [data-fc-theme]');
      if (!btn) return false;
      btn.click();
      return true;
    });
    await page.waitForTimeout(900);
    out.toggled = toggled;
    out.dark = await sample();
    out.darkScreenshot = true;
    await page.screenshot({ path: `${OUT}/desktop-dark.png` });
  } catch (e) { out.error = String(e).slice(0, 300); }
  results.darkDesktop = out;
  await ctx.close();
}

// ---------- 3. REF06 tribes + context preservation ----------
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, colorScheme: 'light' });
  const page = await ctx.newPage();
  const out = {};
  try {
    await page.goto(`${BASE}/rodosloviye/?atlas=svg`, { waitUntil: 'networkidle', timeout: 90000 });
    await page.locator('[data-g09-spatial]').waitFor({ state: 'visible', timeout: 60000 });
    await page.locator('[data-g09-spatial]').evaluate(el => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
    await page.waitForTimeout(600);
    out.cameraBefore = await page.evaluate(() => {
      const g = document.querySelector('[data-g09-scene] g[transform*="matrix"]');
      return g ? g.getAttribute('transform') : null;
    });
    await page.locator('[data-g09-nav-toggle]').click();
    await page.waitForTimeout(300);
    await page.locator('[data-g09-quick-cluster="tribes-12"]').click();
    await page.waitForTimeout(1000);
    const sons = await page.locator('[data-g09-tribe-son]').evaluateAll(els => els.map(el => {
      const r = el.getBoundingClientRect();
      const texts = [...el.querySelectorAll('*')].filter(n => !n.children.length && (n.textContent || '').trim());
      const rng = texts.length ? (() => { const rr = document.createRange(); rr.selectNodeContents(texts[0]); return rr.getBoundingClientRect(); })() : null;
      return { w: +r.width.toFixed(1), h: +r.height.toFixed(1),
        textFont: texts.length ? getComputedStyle(texts[0]).fontSize : null,
        textRenderedH: rng ? +rng.height.toFixed(1) : null };
    }));
    out.tribes = { sons: sons.length,
      minW: sons.length ? Math.min(...sons.map(s => s.w)) : null,
      minH: sons.length ? Math.min(...sons.map(s => s.h)) : null,
      textSizes: [...new Set(sons.map(s => s.textFont))],
      renderedTextHeights: [...new Set(sons.map(s => s.textRenderedH))],
      below36: sons.filter(s => s.w < 36 || s.h < 36).length };
    out.cameraInL1 = await page.evaluate(() => {
      const g = document.querySelector('[data-g09-scene] g[transform*="matrix"]');
      return g ? g.getAttribute('transform') : null;
    });
    await page.screenshot({ path: `${OUT}/tribes-1440.png` });
    // open a tribe son (L2) then back, verify context
    const first = page.locator('[data-g09-tribe-son]').first();
    if (await first.count()) {
      await first.click();
      await page.waitForTimeout(700);
      out.l2 = await page.evaluate(() => ({
        level: document.querySelector('[data-g09-spatial]')?.getAttribute('data-g09-level'),
        scene: document.querySelector('[data-g09-spatial]')?.getAttribute('data-g09-scene-level'),
        scenes: [...document.querySelectorAll('[data-g09-scene]')].map(el => el.getAttribute('data-g09-scene')),
        details: !!document.querySelector('[data-genealogy-details]'),
      }));
      await page.keyboard.press('Escape');
      await page.waitForTimeout(700);
      out.afterEscape = await page.evaluate(() => ({
        level: document.querySelector('[data-g09-spatial]')?.getAttribute('data-g09-level'),
        camera: (() => { const g = document.querySelector('[data-g09-scene] g[transform*="matrix"]'); return g ? g.getAttribute('transform') : null; })(),
        focus: document.activeElement?.getAttribute('data-g09-tribe-son') || document.activeElement?.tagName,
      }));
    }
  } catch (e) { out.error = String(e).slice(0, 400); }
  results.tribesContext = out;
  await ctx.close();
}

// ---------- 4. mobile dark REF09 + keyboard path ----------
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, colorScheme: 'light' });
  const page = await ctx.newPage();
  const out = {};
  try {
    await page.goto(`${BASE}/rodosloviye/?atlas=svg`, { waitUntil: 'networkidle', timeout: 90000 });
    await page.locator('[data-g09-spatial]').waitFor({ state: 'visible', timeout: 60000 });
    await page.locator('[data-g09-spatial]').evaluate(el => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
    await page.waitForTimeout(500);
    await page.evaluate(() => {
      const btn = document.querySelector('#themeToggle, .gb-fc-theme, [data-fc-theme]');
      btn?.click();
    });
    await page.waitForTimeout(900);
    out.dark = await page.evaluate(() => ({
      dark: document.documentElement.classList.contains('dark'),
      theme: document.documentElement.getAttribute('data-theme'),
    }));
    await page.locator('[data-g09-nav-toggle]').click();
    await page.locator('[data-g09-quick-cluster="abraham-descendants"]').click();
    await page.waitForTimeout(900);
    const cards = await page.locator('[data-g09-family-person]').evaluateAll(els => els.map(el => {
      const bg = getComputedStyle(el).backgroundColor;
      const t = [...el.querySelectorAll('*')].find(n => !n.children.length && (n.textContent || '').trim());
      return { bg, color: t ? getComputedStyle(t).color : null, font: t ? getComputedStyle(t).fontSize : null };
    }));
    out.ref09 = { cards: cards.length, bgs: [...new Set(cards.map(c => c.bg))].slice(0, 4), colors: [...new Set(cards.map(c => c.color))].slice(0, 4) };
    await page.screenshot({ path: `${OUT}/mobile-dark-ref09.png` });
  } catch (e) { out.error = String(e).slice(0, 300); }
  results.mobileDark = out;
  await ctx.close();
}

await browser.close();

// contrast math outside browser
if (results.darkDesktop?.light && results.darkDesktop?.dark) {
  for (const mode of ['light', 'dark']) {
    const s = results.darkDesktop[mode];
    const fg = parseRGB(s.name), bg = parseRGB(s.cardBg) || parseRGB(s.sceneBg);
    results.darkDesktop[mode + 'Contrast'] = fg && bg ? contrast(fg, bg) : null;
  }
}

fs.writeFileSync(`${OUT}/pass13.json`, JSON.stringify(results, null, 2));
console.log(JSON.stringify(results, null, 2).slice(0, 7000));
