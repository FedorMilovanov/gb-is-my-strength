/** Exercise the browser's touch recognizer, including cancelled streams and native scrolling. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { mkdirSync } = require('node:fs');
const { resolve, join } = require('node:path');
const { pathToFileURL } = require('node:url');
const [, , input, out, scope] = process.argv;
assert(input && out, 'node verify-touch.cjs <html> <directory> [light|dark]');
mkdirSync(out, { recursive: true });
const url = pathToFileURL(resolve(input)).href;
async function check(browser, colorScheme) {
  const p = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    colorScheme,
    reducedMotion: colorScheme === 'dark' ? 'reduce' : 'no-preference',
  });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.setDefaultTimeout(45000);
  const cdp = await p.context().newCDPSession(p);
  const tick = () =>
    p.evaluate(() =>
      document.fonts.ready.then(
        () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
      ),
    );
  const tap = async (sel) => {
    await p.locator(sel).tap();
    await tick();
  };
  const shoot = async (name) => {
    await tick();
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await p.screenshot({ path: join(out, colorScheme + '-' + name + '.png') });
    console.log(colorScheme, name);
  };
  const send = (type, x, y) =>
    cdp.send('Input.dispatchTouchEvent', { type: 'touch' + type, touchPoints: x == null ? [] : [{ x, y }] });
  async function swipe(sel, dx, dy, cancel = false, fx = 0.5, fy = 0.5) {
    const b = await p.locator(sel).boundingBox();
    const x = b.x + b.width * fx,
      y = b.y + b.height * fy;
    await send('Start', x, y);
    for (let i = 1; i <= 5; i++) await send('Move', x + (dx * i) / 5, y + (dy * i) / 5);
    await send(cancel ? 'Cancel' : 'End');
    await tick();
  }
  const position = () =>
    p.evaluate(() =>
      reader.hidden ? 'chart' : document.querySelector('.readerExpanded') ? 'read' : 'split',
    );
  await p.goto(url + '?mode=2d&person=jacob');
  await shoot('01-jacob');
  await swipe('.kinHeader', 0, -110, true);
  assert.equal(await position(), 'split');
  assert.equal(await p.locator('.movingSheet').count(), 0);
  await swipe('.kinHeader', 0, -120);
  assert.equal(await position(), 'read');
  await shoot('02-reading');
  await swipe('#reader', 0, -124, false, 0.58, 0.69);
  await p.waitForFunction(() => reader.scrollTop > 40);
  assert.equal(await position(), 'read');
  await swipe('.kinHeader', 0, 107);
  assert.equal(await position(), 'split');
  await swipe('.kinHeader', 0, 96);
  assert.equal(await position(), 'chart');
  await shoot('03-family');
  await tap('header [data-mode="3d"]');
  assert.equal(await position(), 'chart');
  await shoot('04-orbit');
  await tap('.joint[data-person=benjamin]');
  assert.equal(await position(), 'chart');
  assert.match(await p.locator('#mast .back').innerText(), /Иаков/);
  await shoot('05-benjamin');
  await tap('.familyView');
  await shoot('06-brothers');
  assert.equal(await p.locator('.brothers button').count(), 12);
  assert.equal(await p.locator('.brothers [aria-current]').getAttribute('data-person'), 'benjamin');
  await tap('.brothers [data-person=joseph]');
  await shoot('07-joseph');
  await p.goBack();
  await tick();
  assert.equal(await position(), 'split');
  assert.equal(await p.evaluate(() => document.activeElement.dataset.person), 'joseph');
  await p.goBack();
  await tick();
  assert.equal(await position(), 'chart');
  assert.equal(await p.evaluate(() => view.id), 'jacob');
  await p.goForward();
  await tick();
  assert.equal(await position(), 'split');
  // A tap during a native fling first arrests the scroller. Wait for its actual landing.
  const left = await p.locator('.brothers').evaluate((e) => {
    e.addEventListener(
      'scrollend',
      () => {
        e.dataset.settled = 'true';
      },
      { once: true },
    );
    return e.scrollLeft;
  });
  await swipe('.brothers', 162, 0, false, 0.24);
  await p.locator('.brothers[data-settled]').waitFor();
  assert((await p.locator('.brothers').evaluate((e) => e.scrollLeft, left)) < left - 50);
  assert.equal(await p.evaluate(() => view.id), 'benjamin');
  await tap('#mast .back');
  await p.waitForFunction(() => view.id === 'jacob' && fullFamily === 'jacob');
  await tap('.familyView');
  await tap('header [data-mode="2d"]');
  await tap('.familyLinks summary');
  await tap('[data-act=plus]');
  const at = await p.evaluate(() => [reader.scrollTop, view.cam.z]);
  assert(at[0] > 0 && at[1] > 1);
  await tap('header [data-mode="3d"]');
  assert.equal(await p.locator('.familyLinks details[open]').count(), 1);
  assert.equal(await p.evaluate(() => reader.scrollTop), at[0]);
  await tap('header [data-mode="2d"]');
  assert.deepEqual(await p.evaluate(() => [reader.scrollTop, view.cam.z]), at);
  await tap('.familyLinks [data-person=benjamin]');
  await p.setViewportSize({ width: 844, height: 390 });
  await tick();
  await tap('#mast .back');
  await p.locator('.returnKin').waitFor();
  assert.equal(await p.evaluate(() => view.cam.z), 1);
  await shoot('08-return');
  await p.setViewportSize({ width: 390, height: 844 });
  await tick();
  assert.equal(await p.evaluate(() => view.cam.z), at[1]);
  await p.setViewportSize({ width: 320, height: 568 });
  await tick();
  await p.goto(url + '?mode=2d&person=joseph_nt');
  await shoot('09-compact');
  await p.goto(url + '?mode=2d&person=jacob');
  await tap('.expandBtn');
  await tap('.familyLinks [data-person=isaac]');
  await tap('#mast .back');
  await p.waitForFunction(() => view.id === 'jacob');
  assert.equal(await position(), 'read');
  await p.keyboard.press('Escape');
  assert.equal(await position(), 'split');
  await p.setViewportSize({ width: 844, height: 390 });
  await tick();
  await tap('.familyLinks [data-person=isaac]');
  await shoot('10-isaac');
  await p.setViewportSize({ width: 390, height: 844 });
  await p.goto(url + '?mode=2d&person=benjamin');
  await tick();
  const last = await p
    .locator('.brothers [aria-current]')
    .evaluate(
      (b) =>
        b.getBoundingClientRect().right <= b.parentElement.getBoundingClientRect().right + 1 &&
        !b.parentElement.classList.contains('moreRight'),
    );
  assert(last);
  await shoot('11-order');
  assert.deepEqual(errors, []);
  await p.close();
}
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
  });
  try {
    for (const theme of scope ? [scope] : ['light', 'dark']) await check(browser, theme);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
