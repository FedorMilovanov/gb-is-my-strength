// Serve REFORMATION_PREVIEW on loopback, then run
// node scripts/reformation/check-notes.mjs http://127.0.0.1:8080
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const url = new URL('/reformation/schleitheim/', process.argv[2]);
assert.equal(url.hostname, '127.0.0.1');
assert.equal(url.protocol, 'http:');
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined,
});
try {
  for (const width of [320, 390, 1366]) {
    const mobile = width < 768;
    const page = await browser.newPage({
      viewport: { width, height: width === 320 ? 568 : 820 },
      hasTouch: mobile, reducedMotion: 'reduce',
    });
    try {
      await page.goto(url.href);
      await page.evaluate(() => document.fonts.ready);
      const paragraph = page.locator('.rf-prose p:has(.rf-marker + .rf-marker)');
      const pair = paragraph.locator('.rf-marker.fn-marker');
      await pair.first().waitFor({ state: 'visible' });
      assert.equal(await pair.count(), 2);
      const panel = page.locator('.rf-document.gb-floating-tip');
      for (const marker of await pair.all()) {
        await marker.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
        const scroll = await page.evaluate(() => scrollY);
        const id = await marker.getAttribute('data-note-id');
        const href = await page.locator('#' + id + ' .rf-original').getAttribute('href');
        if (mobile) await marker.tap();
        else await marker.press('Enter');
        await panel.waitFor({ state: 'visible' });
        assert.equal(await panel.locator('a').getAttribute('href'), href);
        const box = await panel.boundingBox();
        assert(box && box.x >= 0 && box.x + box.width <= width + 1);
        const close = panel.getByRole('button', { name: 'Закрыть' });
        assert(await close.evaluate(el => {
          const rect = el.getBoundingClientRect();
          return el.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
        }));
        if (mobile) await close.tap();
        else await page.keyboard.press('Escape');
        await panel.waitFor({ state: 'detached' });
        assert.equal(page.url(), url.href);
        await page.waitForFunction(y => Math.abs(scrollY - y) <= 1, scroll, { timeout: 2500 });
        assert.equal(await marker.getAttribute('aria-expanded'), 'false');
      }
    } finally {
      await page.close();
    }
  }

  // With scripts disabled, the same citation must remain a working link.
  const plain = await browser.newPage({ javaScriptEnabled: false });
  await plain.goto(url.href);
  const marker = plain.locator('.rf-prose a.rf-marker').first();
  const hash = await marker.getAttribute('href');
  const paragraphId = await marker.locator('..').getAttribute('id');
  await marker.click();
  await plain.waitForURL(url.href + hash);
  await plain.locator(hash + ' .rf-return').click();
  await plain.waitForURL(url.href + '#' + paragraphId);
  console.log('PASS: touch, keyboard, paired sources, reading position, no-JS links');
} finally {
  await browser.close();
}
