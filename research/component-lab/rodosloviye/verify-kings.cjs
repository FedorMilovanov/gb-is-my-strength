/** Real file:// journeys for the chronicle, the two identity sets and the atlas. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { mkdirSync } = require('node:fs');
const { join, resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const [, , file, destination] = process.argv;
assert(file && destination, 'node verify-kings.cjs <offline-page.html> <output-directory>');
const url = pathToFileURL(resolve(file)).href;
mkdirSync(destination, { recursive: true });

async function examine(browser, width, height, colorScheme) {
  const page = await browser.newPage({
    viewport: { width, height },
    hasTouch: width < 800,
    isMobile: width < 800,
    colorScheme,
    reducedMotion: 'reduce',
  });
  page.setDefaultTimeout(45000);
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.stack || err.message));
  page.on('request', (req) => {
    if (/^https?:/.test(req.url())) errors.push(req.url());
  });
  const click = async (q) => {
    const b = page.locator(q).first();
    if (width < 800) await b.tap();
    else await b.click();
  };
  const load = async (q) => {
    await page.goto(url + '?' + q);
    await page.evaluate(() => document.fonts.ready);
    assert.deepEqual(errors, []);
  };
  const tag = width + '-' + colorScheme;
  const shot = async (caption) => {
    const name = tag + '-' + caption;
    await page.screenshot({ path: join(destination, name + '.png') });
    const outside = await page.evaluate(() => {
      const bad = [];
      for (const el of document.querySelectorAll('header button, #reignSearch, #reignFilter, .compareJump, #reader, #chapters')) {
        const r = el.getBoundingClientRect();
        if (r.width && (r.left < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1))
          bad.push([el.tagName, el.id, el.dataset.act, r.left, r.right, r.bottom]);
      }
      if (document.documentElement.scrollWidth > innerWidth + 1) bad.push('page');
      return bad;
    });
    assert.deepEqual(outside, [], name + ' overflow ' + JSON.stringify(outside));
  };
  await load('mode=kings&king=invalid&kfilter=toString');
  await shot('chronicle');
  assert.equal(await page.locator('.reign').count(), 77);
  const stats = await page.evaluate(() => ({
    sets: ['kings', 'prophets', 'empires', 'matthew'].map((k) => royalSelection(k, '').length),
    links: royalRows.filter((r) => r.tree && !book[r.tree]).length,
    mismatches: royalRows.filter((r) => r.tree && !occurrence(sequences[0], r.tree)).map((r) => r.tree),
    judgments: royalSelection('gap', '').map((r) => r.id),
    events: timeline.events.length,
    raw: register.length,
    cut: people.length,
    over: document.querySelector('.chronicleList').scrollWidth - document.querySelector('.chronicleList').clientWidth,
    height: document.querySelector('.chronicleList').clientHeight,
  }));
  console.log(tag, JSON.stringify(stats));
  assert.deepEqual(stats.sets, [43, 21, 13, 16]);
  assert.deepEqual(stats.judgments, ['ahaziah-judah', 'joash-judah', 'amaziah']);
  assert.deepEqual(stats.mismatches, []);
  assert.equal(stats.links, 0);
  assert.equal(stats.events, 23);
  assert.equal(stats.raw, 3056);
  assert.ok(stats.height >= 58 && stats.over <= 1);
  await click('.compareJump');
  assert.equal(await page.locator('.reign').count(), 3);
  await click('.reign[data-king="joash-judah"]');
  await shot('comparison');
  assert.ok(await page.evaluate(() => {
    window.dispatchEvent(new Event('beforeprint'));
    const ok = document.querySelector('#paper').innerText.includes('Иоас Иудейский');
    window.dispatchEvent(new Event('afterprint'));
    return ok;
  }));
  assert.equal(await page.locator('#reader h2:focus').count(), 1);
  assert.match(await page.locator('#reader').innerText(), /1 Пар 3:11–12/i);
  await click('.parallelKings [data-king="uzziah"]');
  await click('#reader [data-person="uzziah"]');
  assert.match(await page.locator('#reader h2').innerText(), /Озия/);
  assert.ok(await page.evaluate(() => !view.kings && !view.atlas && view.id === 'uzziah'));
  await page.goBack();
  assert.ok(await page.evaluate(() => view.selectedKing === 'uzziah'));
  await page.goBack();
  assert.ok(await page.evaluate(() => view.selectedKing === 'joash-judah'));
  await page.goBack();
  assert.equal(await page.locator('.reign:focus').getAttribute('data-king'), 'joash-judah');
  await page.locator('#reignFilter').selectOption('all');
  await page.locator('#reignSearch').fill('Охозия');
  assert.equal(await page.locator('.reign').count(), 2);
  await page.locator('#reignSearch').fill('Азария');
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('#reader h2').innerText(), 'Озия');
  await page.goBack();
  assert.equal(await page.locator('#reignSearch').inputValue(), 'Азария');
  await page.locator('#reignFilter').selectOption('jerusalem-fall');
  assert.ok(await page.evaluate(() => royalSelection(view.kingsFilter, '').every((r) => inYear(r, -586))));
  await click('.reign[data-king="jeremiah"]');
  assert.match(await page.locator('#reader .royalDates').innerText(),/Служение · около 627–580/);
  assert.equal(await page.locator('#reader .royalEvent[aria-current=true]').getAttribute('data-kfilter'), 'jerusalem-fall');
  await click('#reader .royalEvent[aria-current=true]');
  assert.equal(await page.locator('.yearMark').textContent(), '586');
  await load('king=joram-israel');
  assert.equal(await page.locator('#reader .parallelKings, #reader [data-person="joram"]').count(), 0);
  await load('person=joram&mode=kings');
  assert.equal(await page.locator('#reader [data-king="jehoram-judah"]').count(), 1);
  await click('#reader [data-king="jehoram-judah"]');
  await shot('judah');
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => view.id), 'joram');
  await load('cluster=atlas');
  await shot('atlas');
  assert.equal(await page.evaluate(() => lastAtlasOut.minimapNodes.length), stats.cut);
  const drawing = await page.evaluate(() => {
    const links = atlasLayout(people.map((p) => p.id), edges).hyperEdges.flatMap((e) => e.sources || e);
    const clean = edges.filter((e) => !conflict(e));
    return {
      missing: clean.filter((e) => !links.includes(e)).length,
      extra: links.some((e) => !clean.includes(e)),
      legal: document.querySelectorAll('svg.atlas path.legal').length,
      heavy: [...document.querySelectorAll('svg.atlas path.wire')].some((e) =>
        parseFloat(getComputedStyle(e).strokeWidth) > 4),
    };
  });
  assert.deepEqual(drawing, { missing: 0, extra: false, legal: 1, heavy: false });
  const scale = () => page.evaluate(() => document.querySelector('svg.atlas').getScreenCTM().a);
  assert.ok(await scale() >= 1);
  await click('#legend [data-act="atlas-fit"]');
  assert.ok(await scale() < 1);
  await click('#legend .eraJump');
  assert.ok(await scale() >= 1);
  await click('#legend [data-act="atlas-orient"]');
  assert.equal(await page.evaluate(() => view.atlasScroll), true);
  await click('#legend [data-act="atlas-thread"]');
  assert.equal(await page.locator('#atlasTour').count(), 1);
  assert.ok(await scale() >= 1);
  await click('#atlasTour [data-act=tour-next]');
  assert.equal(await page.evaluate(() => view.atlasTourIdx), 1);
  await page.keyboard.press('/');
  await page.locator('#searchComboInput').fill('Нахор');
  // Both names are in the register. Only the larger cut connects both to the tree.
  assert.equal(await page.locator('#results .entry').count(), 2);
  assert.equal(await page.locator('#results [data-person]').count(), stats.cut === 155 ? 2 : 1);
  assert.equal(await page.locator('#results [data-reference]').count(), stats.cut === 155 ? 0 : 1);
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.locator('#searchComboInput').getAttribute('aria-activedescendant'), 'sr-opt-0');
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => view.atlas), false);
  await page.keyboard.press('/');
  await page.locator('.searchScope select').selectOption('register');
  await page.locator('#searchComboInput').fill('Авдий');
  assert.ok(await page.locator('#results .entry').count());
  await page.keyboard.press('Escape');
  await load('mode=2d');
  const pages = () => page.evaluate(() => {
    window.dispatchEvent(new Event('beforeprint'));
    const count = document.querySelectorAll('#paper .spreadPage').length;
    window.dispatchEvent(new Event('afterprint'));
    return count;
  });
  assert.equal(await pages(), 13, 'The overview now prints the same complete book as the sheet browser');
  await click('#legend [data-act=sheets]');
  assert.equal(await pages(), 13);
  if (width === 1440) {
    const pdf = await page.pdf({ printBackground: true, preferCSSPageSize: true });
    assert.equal((pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length, 13);
  }
  assert.deepEqual(errors, []);
  await page.close();
  console.log('PASS', tag);
}
(async () => {
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  try {
    for (const args of [[1440, 950, 'light'], [390, 844, 'dark'], [320, 568, 'light'], [568, 320, 'dark']])
      await examine(browser, ...args);
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
