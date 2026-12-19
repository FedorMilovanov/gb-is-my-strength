import { chromium } from '/tmp/infra/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';

const BASE = process.env.BASE || 'http://127.0.0.1:8109';
const URL = `${BASE}/rodosloviye/?atlas=svg`;
const OUT = '/tmp/pw11';
const args = ['--no-sandbox', '--disable-dev-shm-usage', '--disable-setuid-sandbox', '--disable-gpu', '--font-render-hinting=none'];
const results = { source: process.env.SOURCE_SHA || '', url: URL };

const r1 = v => +v.toFixed(1);
const box = r => ({ x: r1(r.x), y: r1(r.y), w: r1(r.width), h: r1(r.height) });
const area = (a, b) => {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? Math.round(w * h) : 0;
};

const browser = await chromium.launch({ executablePath: '/tmp/chromium', args });

async function openPage(w, h, mobile = false) {
  const ctx = await browser.newContext({
    viewport: { width: w, height: h }, deviceScaleFactor: 1,
    isMobile: mobile, hasTouch: mobile, colorScheme: 'light',
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e).slice(0, 160)));
  await page.goto(URL, { waitUntil: 'networkidle', timeout: 90000 });
  const stage = page.locator('[data-g09-spatial]');
  await stage.waitFor({ state: 'visible', timeout: 60000 });
  await stage.scrollIntoViewIfNeeded();
  await page.waitForTimeout(700);
  return { ctx, page, errors };
}

async function leaves(page) {
  const l = await page.locator('[data-g09-fan-leaf-rect]').evaluateAll(els => els.map(el => {
    const r = el.getBoundingClientRect();
    return { id: el.getAttribute('data-g09-fan-leaf-rect'), w: r.width, h: r.height };
  }));
  const m = await page.locator('[data-g09-fan-more-rect]').evaluateAll(els => els.map(el => {
    const r = el.getBoundingClientRect();
    return { w: r.width, h: r.height };
  }));
  const all = [...l, ...m];
  return {
    leaves: l.length, moreChips: m.length,
    minW: all.length ? r1(Math.min(...all.map(x => x.w))) : null,
    minH: all.length ? r1(Math.min(...all.map(x => x.h))) : null,
    below36: all.filter(x => x.w < 36 || x.h < 36).length,
  };
}

// ---------- fan leaves + legal (desktop, tablet) ----------
for (const [label, w, h] of [['desktop-1440x1000', 1440, 1000], ['tablet-768x1024', 768, 1024]]) {
  const { ctx, page, errors } = await openPage(w, h);
  const out = { pageErrors: errors };
  try {
    let f = await leaves(page);
    if (f.leaves === 0) {
      const anchor = page.locator('[data-g09-anchor="abram"]').first();
      if (await anchor.count()) { await anchor.click(); await page.waitForTimeout(900); }
      f = await leaves(page);
      out.openedByAnchor = true;
    }
    out.fan = f;
    const spine = page.locator('[data-g09-legal-spine="solomon-jesus"]').first();
    if (await spine.count()) {
      await spine.scrollIntoViewIfNeeded();
      await page.waitForTimeout(400);
      const b = await spine.boundingBox();
      if (b) {
        await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
        await page.waitForTimeout(500);
        const insp = page.locator('[data-genealogy-relation-details]').first();
        const opened = await insp.isVisible().catch(() => false);
        const kind = opened ? ((await page.locator('.genealogy-relation-kind').first().textContent().catch(() => '')) || '').trim() : '';
        await page.keyboard.press('Escape');
        await page.waitForTimeout(400);
        const closed = !(await insp.isVisible().catch(() => false));
        const focus = await page.evaluate(() => document.activeElement?.getAttribute('data-g09-legal-spine') || document.activeElement?.tagName || null);
        out.legal = { found: true, clickedAt: box(b), opened, kind: kind.slice(0, 60), closed, focusAfterEscape: focus };
      } else out.legal = { found: true, box: null };
    } else out.legal = { found: false };
  } catch (e) { out.error = String(e).slice(0, 300); }
  finally { results[label] = out; await ctx.close(); }
}

// ---------- portrait REF09 + shared chrome ----------
{
  const { ctx, page, errors } = await openPage(390, 844, true);
  const out = { pageErrors: errors };
  try {
    const st = await page.locator('[data-g09-spatial]').boundingBox();
    out.stage = st ? box(st) : null;
    out.stageSharePct = st ? r1((st.width * st.height) / (390 * 844) * 100) : null;
    await page.locator('[data-g09-nav-toggle]').click();
    await page.locator('[data-g09-quick-cluster="abraham-descendants"]').click();
    await page.locator('[data-g09-scene="l1-abraham-family"]').waitFor({ state: 'visible', timeout: 20000 });
    await page.waitForTimeout(700);
    const cards = await page.locator('[data-g09-family-person]').evaluateAll(els => els.map(el => {
      const r = el.getBoundingClientRect();
      const leavesTxt = [...el.querySelectorAll('*')].filter(n => !n.children.length && (n.textContent || '').trim());
      const sizes = leavesTxt.map(n => parseFloat(getComputedStyle(n).fontSize)).filter(v => v > 0);
      return {
        id: el.getAttribute('data-g09-family-person'), w: r.width, h: r.height,
        nameFont: sizes.length ? Math.max(...sizes) : null,
        inScreen: r.y < 844 && r.y + r.height > 0 && r.x < 390 && r.x + r.width > 0,
      };
    }));
    out.ref09 = {
      cards: cards.length,
      inScreen: cards.filter(c => c.inScreen).length,
      minW: cards.length ? r1(Math.min(...cards.map(c => c.w))) : null,
      minH: cards.length ? r1(Math.min(...cards.map(c => c.h))) : null,
      nameFonts: [...new Set(cards.map(c => c.nameFont).filter(Boolean))].sort((a, b) => a - b),
      cardsBelow12px: cards.filter(c => c.nameFont && c.nameFont < 12).length,
      below36: cards.filter(c => c.w < 36 || c.h < 36).length,
    };
    const rel = await page.locator('[data-g09-scene="l1-abraham-family"] [data-g09-relation-hit]').evaluateAll(els => els.map(el => {
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height };
    }));
    let cross = 0;
    for (let i = 0; i < rel.length; i++) for (let j = i + 1; j < rel.length; j++) if (area(rel[i], rel[j]) > 0) cross++;
    out.ref09.relationHits = rel.length;
    out.ref09.relationHitCrossings = cross;
    const chrome = await page.evaluate(() => {
      const b = el => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, cls: String(el.className || '').slice(0, 70) }; };
      const fc = document.querySelector('#gbFloatingControls');
      const mcp = [...document.querySelectorAll('.mcp-top, .mcp-bottom, [class*="mcp-"]')].filter(el => el.offsetWidth > 0 && el.offsetHeight > 0);
      return { fc: fc ? b(fc) : null, mcp: mcp.map(b).slice(0, 10) };
    });
    out.sharedChrome = { floatingControls: chrome.fc ? { x: r1(chrome.fc.x), y: r1(chrome.fc.y), w: r1(chrome.fc.w), h: r1(chrome.fc.h) } : null, collisions: [] };
    if (chrome.fc) for (const m of chrome.mcp) {
      const a = area(chrome.fc, m);
      if (a > 0) out.sharedChrome.collisions.push({ area: a, cls: m.cls, rect: { x: r1(m.x), y: r1(m.y), w: r1(m.w), h: r1(m.h) } });
    }
    await page.screenshot({ path: `${OUT}/portrait-ref09.png` });
  } catch (e) { out.error = String(e).slice(0, 400); }
  finally { results.portrait = out; await ctx.close(); }
}

// ---------- landscape ----------
{
  const { ctx, page, errors } = await openPage(844, 390);
  const out = { pageErrors: errors };
  try {
    const st = await page.locator('[data-g09-spatial]').boundingBox();
    out.stage = st ? box(st) : null;
    const anchors = await page.locator('[data-g09-anchor]').evaluateAll(els => els.map(el => {
      const r = el.getBoundingClientRect();
      return { w: r.width, h: r.height, in: r.x < 844 && r.x + r.width > 0 && r.y < 390 && r.y + r.height > 0 };
    }));
    out.portraitTimeline = {
      anchors: anchors.length,
      inView: anchors.filter(a => a.in).length,
      minW: anchors.length ? r1(Math.min(...anchors.map(a => a.w))) : null,
      minH: anchors.length ? r1(Math.min(...anchors.map(a => a.h))) : null,
    };
    const btns = await page.locator('.g09-topbar__actions button').evaluateAll(els => els.map(el => {
      const r = el.getBoundingClientRect();
      return { t: (el.textContent || '').trim().slice(0, 16), l: r1(r.left), rt: r1(r.right), w: r1(r.width) };
    }));
    out.topbar = { buttons: btns.length, clipped: btns.filter(b => b.l < 0 || b.rt > 844).length, list: btns };
    out.landscapeNav = await page.locator('[data-g09-landscape-nav]').isVisible().catch(() => false);
    // portrait-vs-landscape composition probe: L1 family in landscape
    const navToggle = page.locator('[data-g09-nav-toggle]');
    if (await navToggle.count()) {
      await navToggle.click();
      await page.waitForTimeout(300);
      const quick = page.locator('[data-g09-quick-cluster="abraham-descendants"]');
      if (await quick.count()) {
        await quick.click();
        await page.waitForTimeout(800);
        const cards = await page.locator('[data-g09-family-person]').evaluateAll(els => els.map(el => {
          const r = el.getBoundingClientRect();
          return { w: r.width, h: r.height };
        }));
        out.ref09Landscape = {
          cards: cards.length,
          minW: cards.length ? r1(Math.min(...cards.map(c => c.w))) : null,
          minH: cards.length ? r1(Math.min(...cards.map(c => c.h))) : null,
          below36: cards.filter(c => c.w < 36 || c.h < 36).length,
        };
      }
    }
    await page.screenshot({ path: `${OUT}/landscape.png` });
  } catch (e) { out.error = String(e).slice(0, 400); }
  finally { results.landscape = out; await ctx.close(); }
}

// ---------- print ----------
{
  const { ctx, page } = await openPage(1440, 1000);
  try {
    await page.emulateMedia({ media: 'print' });
    await page.waitForTimeout(300);
    results.print = await page.evaluate(() => {
      const info = sel => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        return { display: cs.display, w: Math.round(r.width), h: Math.round(r.height) };
      };
      const visible = [...document.querySelectorAll('button, [role="button"]')].filter(el => {
        const cs = getComputedStyle(el); const r = el.getBoundingClientRect();
        return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0;
      });
      const groups = {};
      for (const el of visible) {
        const key = el.closest('#gbFloatingControls') ? '#gbFloatingControls'
          : el.closest('.mobile-chrome') ? '.mobile-chrome'
          : el.closest('.g09-topbar') ? '.g09-topbar'
          : el.closest('[data-g09-spatial]') ? '[data-g09-spatial]'
          : el.closest('.theme-toggle, .gb-fc-theme') ? 'theme'
          : 'other';
        groups[key] = (groups[key] || 0) + 1;
      }
      return {
        floatingControls: info('#gbFloatingControls'),
        themeToggle: info('#themeToggle'),
        visibleButtons: visible.length,
        byGroup: groups,
      };
    });
    await page.pdf({ path: `${OUT}/print-v11.pdf`, format: 'A4', printBackground: true });
  } catch (e) { results.print = { error: String(e).slice(0, 300) }; }
  finally { await ctx.close(); }
}

await browser.close();
fs.writeFileSync(`${OUT}/pass11b.json`, JSON.stringify(results, null, 2));
console.log(JSON.stringify(results, null, 2).slice(0, 8000));
