/** Run against a standalone file using physical mouse/touch and keyboard actions. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { mkdirSync, writeFileSync, readFileSync } = require('node:fs');
const { resolve, join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { createHash } = require('node:crypto');
const [, , input, directory, scope = 'all'] = process.argv;
assert(
  input && directory,
  'node verify-guide.cjs <html> <output> [all|smoke|day|night|phone|mobile|fallback]',
);
mkdirSync(directory, { recursive: true });
const url = pathToFileURL(resolve(input)).href;
const sha = (data) => createHash('sha256').update(data).digest('hex');
const scenarios = [
  ['phone', 390, 844, 'dark'],
  ['day', 1440, 950, 'light'],
  ['mobile', 390, 844, 'light'],
  ['night', 1440, 950, 'dark'],
];
async function check(browser, [label, width, height, colorScheme]) {
  const phone = width < 780,
    inventory = [],
    errors = [];
  const page = await browser.newPage({
    viewport: { width, height },
    colorScheme,
    hasTouch: phone,
    isMobile: phone,
    reducedMotion: 'reduce',
  });
  page.setDefaultTimeout(60000);
  page.on('pageerror', (e) => {
    errors.push(e.message);
    console.error(String(e.message).slice(0, 200));
  });
  page.on('request', (req) => {
    if (/^https?:/.test(req.url())) errors.push(req.url());
  });
  const wait = () =>
    page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    });
  const l = (q) => page.locator(q).first();
  async function click(q) {
    const el = l(q);
    if (phone) await el.tap();
    else await el.click();
    await wait();
  }
  async function see(q) {
    await l(q).waitFor({ state: 'visible' });
  }
  async function capture(name) {
    assert.deepEqual(errors, []);
    await page.mouse.move(1, 1);
    await wait();
    const file = label + '-' + name + '.png';
    const info = await page.evaluate(() => {
      const cover = document.querySelector('#bookGuide');
      const card = document.querySelector('#reader');
      return {
        title: document.title,
        chapter: !cover.hidden ? cover.dataset.chapter : null,
        person: !card.hidden ? card.dataset.name : null,
        overflow: !cover.hidden ? cover.scrollWidth - cover.clientWidth : 0,
        params: location.search,
      };
    });
    assert(info.overflow <= 1, 'horizontal overflow ' + info.overflow + ' ' + name);
    const bytes = await page.screenshot({ path: join(directory, file), animations: 'disabled' });
    inventory.push({ file, width, height, colorScheme, ...info, sha256: sha(bytes) });
    console.log(file, info.person || info.chapter || '', info.params);
    writeFileSync(join(directory, label + '.json'), JSON.stringify(inventory, null, 2));
  }
  const print = (name) =>
    page.pdf({ path: join(directory, name + '.pdf'), printBackground: true, preferCSSPageSize: true });
  await page.goto(url);
  await see('[data-go=tree]');
  const record = await page.evaluate(() => {
    const { book, edges, timeline, sources: src } = JSON.parse(document.querySelector('#book').textContent);

    return [
      Object.keys(book).length,
      edges.length,
      timeline.events.length,
      src.supplement.length,
      Object.values(book).every((p) => !!src.passages[src.anchors[p.id]]),
    ];
  });
  assert.deepEqual(record, [record[0], record[0] + 27, 23, 47, true]);
  assert([154, 155].includes(record[0]));
  await capture('01-book');
  const webgl = await l('.orbit canvas').evaluate((el) => !!el.getContext('webgl2'));
  assert.equal(webgl, scope !== 'fallback', 'rendering path');
  if (scope === 'fallback') {
    await click('button[data-guide=sons]');
    await capture('02-fallback');
    await click('[data-lift]');
    await click('.orderScale [data-birth="4"]');
    await see('[data-enter=dan]');
    await capture('03-axis');
    await page.close();
    return;
  }
  await click('[data-guide=sons]');
  await see('.tips button');
  await capture('02-mothers');
  await click('.geneTabs [data-group="2"]');
  assert.equal(await page.locator('.tips button').count(), 2);
  await click('[data-lift]');
  await see('.orderScale button');
  assert.equal(await l('.orderScale [aria-pressed=true]').innerText(), '5');
  const fits = await page.evaluate(() => {
    const box = document.querySelector('.orbit').getBoundingClientRect();
    return [...document.querySelectorAll('.orderScale button')].every((b) => {
      const r = b.getBoundingClientRect();
      return r.top >= box.top && r.bottom <= box.bottom;
    });
  });
  assert(fits, 'every birth fits inside the view');
  await capture('03-dan');
  await click('.orderScale [data-birth="10"]');
  await see('.birthFocus[data-enter=joseph]');
  await capture('04-joseph');
  await click('button[aria-label="Следующий сын"]');
  await see('.birthFocus[data-enter=benjamin]');
  await click('.orderScale [data-birth="4"]');
  await click('header [data-mode="2d"]');
  await see('svg.weave');
  assert.equal(await page.locator('.weave .son').count(), 12);
  await capture('05-weave');
  if (label === 'day') await print('01-sons');
  await click('[data-sort]');
  await capture('06-sorted');
  await see('.weave [data-trace=dan][aria-pressed=true]');
  await click('.orderCaption [data-enter=dan]');
  await see('#reader[data-name=dan] .sourceStudy');
  await click('.sourceStudy summary');
  await capture('07-source');
  await click('#mast [data-act=back]');
  await see('.weave');
  assert.equal(await l('[data-sort]').getAttribute('aria-pressed'), 'true');
  await click('[data-back]');
  await see('[data-go=line]');
  if (scope === 'smoke') {
    await page.close();
    return;
  }
  await click('[data-guide=ruth]');
  await capture('08-ruth');
  await click('.trail [data-step="1"]');
  await click('.studyRead summary');
  await capture('09-obed');
  if (label === 'day') await print('02-ruth');
  await click('.trail [data-step="3"]');
  await see('article [data-enter=david]');
  await click('article [data-enter=david]');
  await see('#reader[data-name=david]');
  await capture('10-david');
  await click('#mast [data-act=back]');
  await see('.trail [data-step="3"][aria-pressed=true]');
  await click('.continueReading');
  await see('.regalWire');
  await capture('11-gap');
  await click('.regalWire [data-reveal]');
  await capture('12-kings');
  if (label === 'day') await print('03-kings');
  await click('[data-reigns]');
  await capture('12b-throne');
  await see('[data-regal=athaliah]');
  await click('.selfCheck summary');
  await click('[data-answer="1"]');
  await see('.response .verse');
  await click('[data-answer="0"]');
  await capture('12c-recall');
  assert.match(await l('.response').innerText(), /Верно/);
  await click('[data-reigns]');
  await l('.missingKings').scrollIntoViewIfNeeded();
  assert(
    await page.locator('.missingKings .regal').evaluateAll(
      (nodes) =>
        nodes.length === 3 &&
        nodes.every((el) => {
          const { x, y, width, height } = el.getBoundingClientRect();
          return [0.25, 0.5, 0.75].every((f) =>
            el.contains(document.elementFromPoint(x + width / 2, y + f * height)),
          );
        }),
    ),
    'ornamental wires must not block any king',
  );
  await click('[data-regal=joash-judah]');
  await see('#reader[data-name="king:joash-judah"]');
  await capture('13-joash');
  await click('#reader [data-act=back]');
  await see('[data-regal=amaziah]');
  await click('.brand');
  await click('[data-go=line]');
  await see('#stage svg');
  await capture('14-line');
  if (label === 'day') {
    await click('[data-act=sheets]');
    await see('dialog[open] .sheetScroll');
    await print('all-sheets');
    await page.keyboard.press('Escape');
  }
  await click('header [data-mode="3d"]');
  await see('#stage canvas');
  await capture('15-tree');
  await click('header [data-act=search]');
  await l('#searchComboInput').fill('Иаков');
  await click('#results [data-person=jacob]');
  await see('#reader[data-name=jacob]');
  await capture('16-jacob');
  for (const mode of ['3d', '2d']) {
    if (mode === '2d') await click('header [data-mode="2d"]');
    await click('.familyView');
    assert(await l('#reader').isHidden());
    await capture(mode === '3d' ? '18-spatial' : '19-family');
    if (mode === '3d') {
      const boxes = await page.locator('.joint:visible').evaluateAll((nodes) =>
        nodes.map((el) => {
          const { x, y, right, bottom } = el.getBoundingClientRect();
          return [x, y, right, bottom, el.dataset.person];
        }),
      );
      assert.equal(boxes.length, 17, JSON.stringify(boxes.map((r) => r[4])));
      for (const [i, a] of boxes.entries())
        for (const b of boxes.slice(i + 1))
          assert(a[2] <= b[0] || a[0] >= b[2] || a[3] <= b[1] || a[1] >= b[3], a[4] + ' / ' + b[4]);
    } else {
      assert.deepEqual(
        await page.locator('#stage .lineage').allTextContents(),
        phone ? ['Лия', 'Валла и Зелфа', 'Рахиль'] : ['Лия · 6', 'Валла и Зелфа', 'Рахиль'],
      );
    }
    await click('.familyView');
    await see('#reader[data-name=jacob]');
  }
  await click('header [data-mode="3d"]');
  await click('.sourceStudy button');
  await see('.geneTabs');
  await click('[data-back]');
  await see('#reader[data-name=jacob]');
  await click('.brand');
  await see('.overture');
  await click('header [data-act=theme]');
  assert.notEqual(await page.locator('html').getAttribute('data-theme'), colorScheme);
  await click('header [data-act=theme]');
  await page.keyboard.press('/');
  await l('#searchComboInput').fill('Ματταθά');
  await click('#results [data-person=mattatha]');
  await see('.original small');
  assert.match(await l('.original small').innerText(), /ожидает сверки/);
  await click('.sourceStudy summary');
  await capture('17-greek');
  await page.goto(url + '?guide=sons&birth=5');
  await see('.birthFocus[data-enter=dan]');
  await page.goto(url + '?guide=sons&plane=2d&order=family&mother=bilhah');
  await see('.geneTabs [data-group="2"][aria-pressed=true]');
  await l('svg.weave [data-trace=dan]').press('Enter');
  await see('.pairTitle h2');
  await l('.orderCaption [data-enter=dan]').press('Enter');
  await see('#reader[data-name=dan]');
  await page.goBack();
  await see('.weave');
  if (label === 'phone') {
    await page.setViewportSize({ width: 320, height: 640 });
    await capture('18-compact');
    await page.setViewportSize({ width: 844, height: 390 });
    await click('.brand');
    await capture('19-landscape');
  }
  assert.deepEqual(errors, []);
  await page.close();
}
(async () => {
  const options = {
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
  };
  if (process.env.CHROMIUM_PATH) options.executablePath = process.env.CHROMIUM_PATH;
  if (scope === 'fallback') options.args.push('--disable-webgl');
  const browser = await chromium.launch(options);
  console.log('Chromium', browser.version(), sha(readFileSync(input)));
  try {
    for (const s of scenarios)
      if (scope === 'all' || scope === s[0] || (['smoke', 'fallback'].includes(scope) && s === scenarios[0]))
        await check(browser, s);
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(
    String(err.stack || err)
      .split('\n')
      .map((s) => s.slice(0, 220))
      .slice(0, 16)
      .join('\n'),
  );
  process.exitCode = 1;
});
