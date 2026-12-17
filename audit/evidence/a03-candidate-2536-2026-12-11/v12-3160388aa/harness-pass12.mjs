import { chromium } from '/tmp/infra/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';

const BASE = process.env.BASE || 'http://127.0.0.1:8110';
const URL = `${BASE}/rodosloviye/?atlas=svg`;
const OUT = '/tmp/pw12';
const args = ['--no-sandbox', '--disable-dev-shm-usage', '--disable-setuid-sandbox', '--disable-gpu', '--font-render-hinting=none'];
const r1 = v => +v.toFixed(1);
const bx = r => ({ x: r1(r.x), y: r1(r.y), w: r1(r.width), h: r1(r.height) });
const area = (a, b) => {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? Math.round(w * h) : 0;
};

const results = { url: URL };
const browser = await chromium.launch({ executablePath: '/tmp/chromium', args });

async function open(w, h, { mobile = false, reduced = false } = {}) {
  const ctx = await browser.newContext({
    viewport: { width: w, height: h }, deviceScaleFactor: 1,
    isMobile: mobile, hasTouch: mobile, colorScheme: 'light',
    reducedMotion: reduced ? 'reduce' : 'no-preference',
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e).slice(0, 160)));
  await page.goto(URL, { waitUntil: 'networkidle', timeout: 90000 });
  const spatial = page.locator('[data-g09-spatial]');
  await spatial.waitFor({ state: 'visible', timeout: 60000 });
  await spatial.evaluate(el => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
  await page.waitForTimeout(600);
  return { ctx, page, errors };
}

async function fan(page) {
  const l = await page.locator('[data-g09-fan-leaf-rect]').evaluateAll(els => els.map(el => {
    const r = el.getBoundingClientRect(); return { w: r.width, h: r.height };
  }));
  const m = await page.locator('[data-g09-fan-more-rect]').evaluateAll(els => els.map(el => {
    const r = el.getBoundingClientRect(); return { w: r.width, h: r.height };
  }));
  const all = [...l, ...m];
  return {
    leaves: l.length, chips: m.length,
    minW: all.length ? r1(Math.min(...all.map(x => x.w))) : null,
    minH: all.length ? r1(Math.min(...all.map(x => x.h))) : null,
    below36: all.filter(x => x.w < 36 || x.h < 36).length,
  };
}

async function legal(page, label) {
  const spine = page.locator('[data-g09-legal-spine="solomon-jesus"]').first();
  if (!await spine.count()) return { found: false };
  await spine.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await page.waitForTimeout(400);
  const b = await spine.boundingBox();
  const hit = await page.evaluate(({ x, y }) => {
    const el = document.elementFromPoint(x, y);
    const owner = el?.closest('[data-g09-legal-spine]');
    return { tag: el?.tagName ?? null, owner: owner?.getAttribute('data-g09-legal-spine') ?? null };
  }, { x: b.x + b.width / 2, y: b.y + b.height / 2 });
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  await page.waitForTimeout(450);
  const insp = page.locator('[data-genealogy-relation-details]').first();
  const opened = await insp.isVisible().catch(() => false);
  const kind = opened ? ((await page.locator('.genealogy-relation-kind').first().textContent().catch(() => '')) || '').trim() : '';
  await page.keyboard.press('Escape');
  await page.waitForTimeout(350);
  const closed = !(await insp.isVisible().catch(() => false));
  const focus = await page.evaluate(() => document.activeElement?.getAttribute('data-g09-legal-spine') || document.activeElement?.tagName || null);
  return { found: true, label, box: bx(b), hitTest: hit, opened, kind: kind.slice(0, 50), closed, focusAfterEscape: focus };
}

async function stageInfo(page) {
  const st = await page.locator('[data-g09-spatial]').boundingBox();
  const rails = await page.evaluate(() => {
    const pick = sel => { const el = document.querySelector(sel); if (!el) return null; const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
      return { w: Math.round(r.width), h: Math.round(r.height), disp: cs.display, op: cs.opacity, pos: cs.position }; };
    return { left: pick('.g09-rail--left, .g09-rail-left'), right: pick('.g09-rail--right, .g09-rail-right'), topbar: pick('.g09-topbar') };
  }).catch(() => ({}));
  return { stage: st ? bx(st) : null, rails };
}

// ---- 1440x1000 ----
{
  const { ctx, page, errors } = await open(1440, 1000);
  const out = { pageErrors: errors };
  try {
    out.stage = await stageInfo(page);
    out.fan = await fan(page);
    if (out.fan.leaves === 0) {
      await page.locator('[data-g09-anchor="abram"]').first().click().catch(() => {});
      await page.waitForTimeout(800);
      out.fan = await fan(page);
    }
    out.legal = await legal(page, '1440x1000');
    await page.screenshot({ path: `${OUT}/desktop-1440.png` });
  } catch (e) { out.error = String(e).slice(0, 300); }
  results.d1440 = out; await ctx.close();
}

// ---- 1024x768 (new rails threshold) ----
{
  const { ctx, page, errors } = await open(1024, 768);
  const out = { pageErrors: errors };
  try {
    out.stage = await stageInfo(page);
    const anchors = await page.locator('[data-g09-anchor]').evaluateAll(els => els.map(el => {
      const r = el.getBoundingClientRect();
      return { w: r.width, h: r.height, in: r.x < 1024 && r.x + r.width > 0 && r.y < 768 && r.y + r.height > 0 };
    }));
    out.l0 = { anchors: anchors.length, inView: anchors.filter(a => a.in).length,
      minW: anchors.length ? r1(Math.min(...anchors.map(a => a.w))) : null,
      minH: anchors.length ? r1(Math.min(...anchors.map(a => a.h))) : null };
    out.fan = await fan(page);
    out.legal = await legal(page, '1024x768');
    await page.screenshot({ path: `${OUT}/desktop-1024.png` });
  } catch (e) { out.error = String(e).slice(0, 300); }
  results.d1024 = out; await ctx.close();
}

// ---- 768x1024 ----
{
  const { ctx, page, errors } = await open(768, 1024);
  const out = { pageErrors: errors };
  try { out.stage = await stageInfo(page); out.fan = await fan(page); out.legal = await legal(page, '768x1024'); }
  catch (e) { out.error = String(e).slice(0, 300); }
  results.t768 = out; await ctx.close();
}

// ---- 390x844 portrait REF09 + shared chrome ----
{
  const { ctx, page, errors } = await open(390, 844, { mobile: true });
  const out = { pageErrors: errors };
  try {
    const st = await page.locator('[data-g09-spatial]').boundingBox();
    out.stage = st ? bx(st) : null;
    out.stageShare = st ? r1((st.width * st.height) / (390 * 844) * 100) : null;
    await page.locator('[data-g09-nav-toggle]').click();
    await page.locator('[data-g09-quick-cluster="abraham-descendants"]').click();
    await page.locator('[data-g09-scene="l1-abraham-family"]').waitFor({ state: 'visible', timeout: 20000 });
    await page.waitForTimeout(700);
    const cards = await page.locator('[data-g09-family-person]').evaluateAll(els => els.map(el => {
      const r = el.getBoundingClientRect();
      const texts = [...el.querySelectorAll('*')].filter(n => !n.children.length && (n.textContent || '').trim());
      const sizes = texts.map(n => parseFloat(getComputedStyle(n).fontSize)).filter(v => v > 0);
      return { w: r.width, h: r.height, font: sizes.length ? Math.max(...sizes) : null,
        inScreen: r.y < 844 && r.y + r.height > 0 && r.x < 390 && r.x + r.width > 0 };
    }));
    out.ref09 = { cards: cards.length, inScreen: cards.filter(c => c.inScreen).length,
      minW: cards.length ? r1(Math.min(...cards.map(c => c.w))) : null,
      minH: cards.length ? r1(Math.min(...cards.map(c => c.h))) : null,
      fonts: [...new Set(cards.map(c => c.font).filter(Boolean))].sort((a, b) => a - b),
      below36: cards.filter(c => c.w < 36 || c.h < 36).length };
    const chrome = await page.evaluate(() => {
      const b = el => { const r = el.getBoundingClientRect();
        return { x: r.x, y: r.y, w: r.width, h: r.height, cls: String(el.className || '').slice(0, 60) }; };
      const fc = document.querySelector('#gbFloatingControls');
      const mcp = [...document.querySelectorAll('.mcp-top, .mcp-search, .mcp-bottom')].filter(el => el.offsetWidth > 0);
      return { fc: fc ? b(fc) : null, mcp: mcp.map(b) };
    });
    out.floating = { box: chrome.fc ? { x: r1(chrome.fc.x), y: r1(chrome.fc.y), w: r1(chrome.fc.w), h: r1(chrome.fc.h) } : null, collisions: [] };
    if (chrome.fc) for (const m of chrome.mcp) { const a = area(chrome.fc, m); if (a > 0) out.floating.collisions.push({ area: a, cls: m.cls }); }
    await page.screenshot({ path: `${OUT}/portrait-ref09.png` });
  } catch (e) { out.error = String(e).slice(0, 400); }
  results.m390 = out; await ctx.close();
}

// ---- 844x390 landscape: L0 + REF09 ----
{
  const { ctx, page, errors } = await open(844, 390);
  const out = { pageErrors: errors };
  try {
    const st = await page.locator('[data-g09-spatial]').boundingBox();
    out.stage = st ? bx(st) : null;
    const anchors = await page.locator('[data-g09-anchor]').evaluateAll(els => els.map(el => {
      const r = el.getBoundingClientRect();
      return { w: r.width, h: r.height, in: r.x < 844 && r.x + r.width > 0 && r.y < 390 && r.y + r.height > 0 };
    }));
    out.l0 = { anchors: anchors.length, inView: anchors.filter(a => a.in).length,
      minW: anchors.length ? r1(Math.min(...anchors.map(a => a.w))) : null,
      minH: anchors.length ? r1(Math.min(...anchors.map(a => a.h))) : null };
    await page.locator('[data-g09-nav-toggle]').click();
    await page.waitForTimeout(300);
    const quick = page.locator('[data-g09-quick-cluster="abraham-descendants"]');
    if (await quick.count()) {
      await quick.click();
      await page.waitForTimeout(900);
      const cards = await page.locator('[data-g09-family-person]').evaluateAll(els => els.map(el => {
        const r = el.getBoundingClientRect();
        const texts = [...el.querySelectorAll('*')].filter(n => !n.children.length && (n.textContent || '').trim());
        const sizes = texts.map(n => parseFloat(getComputedStyle(n).fontSize)).filter(v => v > 0);
        return { w: r.width, h: r.height, font: sizes.length ? Math.max(...sizes) : null,
          in: r.x < 844 && r.x + r.width > 0 && r.y < 390 && r.y + r.height > 0 };
      }));
      out.ref09 = { cards: cards.length, inView: cards.filter(c => c.in).length,
        minW: cards.length ? r1(Math.min(...cards.map(c => c.w))) : null,
        minH: cards.length ? r1(Math.min(...cards.map(c => c.h))) : null,
        fonts: [...new Set(cards.map(c => c.font).filter(Boolean))].sort((a, b) => a - b),
        below36: cards.filter(c => c.w < 36 || c.h < 36).length };
      await page.screenshot({ path: `${OUT}/landscape-ref09.png` });
    } else out.quickClusterMissing = true;
    // scrollability of the scene in landscape
    out.sceneScroll = await page.evaluate(() => {
      const el = document.querySelector('[data-g09-scene]');
      return el ? { h: el.clientHeight, sh: el.scrollHeight, ow: getComputedStyle(el).overflowY } : null;
    });
  } catch (e) { out.error = String(e).slice(0, 400); }
  results.l844 = out; await ctx.close();
}

// ---- reduced motion: running animations ----
{
  const { ctx, page, errors } = await open(1440, 1000, { reduced: true });
  const out = { pageErrors: errors };
  try {
    out.running = await page.evaluate(() =>
      document.querySelector('[data-genealogy-app]')?.getAnimations({ subtree: true }).filter(a => a.playState === 'running').length ?? null);
    out.matchMedia = await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
    out.scrollBehavior = await page.evaluate(() => {
      const el = document.querySelector('.g09-spatial') || document.querySelector('[data-g09-spatial]');
      return el ? getComputedStyle(el).scrollBehavior : null;
    });
  } catch (e) { out.error = String(e).slice(0, 300); }
  results.reduced = out; await ctx.close();
}

// ---- print ----
{
  const { ctx, page } = await open(1440, 1000);
  try {
    await page.emulateMedia({ media: 'print' });
    await page.waitForTimeout(300);
    results.print = await page.evaluate(() => {
      const info = sel => { const el = document.querySelector(sel); if (!el) return null; const cs = getComputedStyle(el); const r = el.getBoundingClientRect();
        return { display: cs.display, w: Math.round(r.width), h: Math.round(r.height) }; };
      const vis = [...document.querySelectorAll('button, [role="button"]')].filter(el => {
        const cs = getComputedStyle(el); const r = el.getBoundingClientRect();
        return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0; });
      const groups = {};
      for (const el of vis) {
        const k = el.closest('#gbFloatingControls') ? '#gbFloatingControls'
          : el.closest('.mobile-chrome') ? '.mobile-chrome'
          : el.closest('.g09-topbar') ? '.g09-topbar'
          : el.closest('.g09-spatial, [data-g09-spatial]') ? '[data-g09-spatial]' : 'other';
        groups[k] = (groups[k] || 0) + 1;
      }
      return { floatingControls: info('#gbFloatingControls'), themeToggle: info('#themeToggle'), visibleButtons: vis.length, byGroup: groups };
    });
    await page.pdf({ path: `${OUT}/print-v12.pdf`, format: 'A4', printBackground: true });
  } catch (e) { results.print = { error: String(e).slice(0, 300) }; }
  await ctx.close();
}

await browser.close();
fs.writeFileSync(`${OUT}/pass12.json`, JSON.stringify(results, null, 2));
console.log(JSON.stringify(results, null, 2).slice(0, 9000));
