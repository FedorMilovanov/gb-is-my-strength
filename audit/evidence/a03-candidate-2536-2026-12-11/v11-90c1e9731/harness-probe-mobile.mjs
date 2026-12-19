import { chromium } from '/tmp/infra/node_modules/playwright-core/index.mjs';
const BASE = process.env.BASE || 'http://127.0.0.1:8109';
const browser = await chromium.launch({ executablePath: '/tmp/chromium', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, colorScheme: 'light' });
const page = await ctx.newPage();
await page.goto(`${BASE}/rodosloviye/?atlas=svg`, { waitUntil: 'networkidle', timeout: 90000 });
await page.locator('[data-g09-spatial]').waitFor({ state: 'visible', timeout: 60000 });
await page.locator('[data-g09-spatial]').scrollIntoViewIfNeeded();
await page.waitForTimeout(800);
const probe = await page.evaluate(() => {
  const counts = {};
  for (const sel of ['[data-g09-quick-cluster]', '[data-g09-anchor]', '[data-g09-cluster-node]', '[data-g09-person-card]', '[data-g09-fan-leaf-rect]', '[data-g09-fan-person]', '[data-g09-scene]', '[data-g09-level]', '[data-g09-landscape-nav]', '[data-g09-family-person]']) {
    counts[sel] = document.querySelectorAll(sel).length;
  }
  const clusters = [...document.querySelectorAll('[data-g09-quick-cluster]')].map(el => ({
    id: el.getAttribute('data-g09-quick-cluster'),
    text: (el.textContent || '').trim().slice(0, 30),
    rect: (() => { const r = el.getBoundingClientRect(); return { x: +r.x.toFixed(0), y: +r.y.toFixed(0), w: +r.width.toFixed(0), h: +r.height.toFixed(0) }; })(),
    visible: el.getBoundingClientRect().width > 0,
  }));
  const anchors = [...document.querySelectorAll('[data-g09-anchor]')].map(el => el.getAttribute('data-g09-anchor'));
  const spatial = document.querySelector('[data-g09-spatial]');
  return {
    counts, clusters, anchors,
    level: spatial?.getAttribute('data-g09-level'),
    scene: spatial?.getAttribute('data-g09-scene-level'),
    scenes: [...document.querySelectorAll('[data-g09-scene]')].map(el => ({ s: el.getAttribute('data-g09-scene'), vis: el.getBoundingClientRect().width > 0 })),
    scrollY: window.scrollY,
  };
});
console.log(JSON.stringify(probe, null, 2).slice(0, 4000));
await browser.close();
