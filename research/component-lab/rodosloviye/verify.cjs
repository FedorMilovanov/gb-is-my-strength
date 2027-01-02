/** Browser journeys for an assembled file. All output goes to a caller-selected directory. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { readFileSync, mkdirSync, writeFileSync } = require('node:fs');
const { resolve, join } = require('node:path');
const { createHash } = require('node:crypto');
const { pathToFileURL } = require('node:url');
const [, , file, destination, kind] = process.argv;
assert(file && destination, 'node verify.cjs <offline-page.html> <output-directory> [smoke]');
const html = resolve(file),
  url = pathToFileURL(html).href;
const output = resolve(destination);
mkdirSync(output, { recursive: true });
const errors = [],
  inventory = [];
const smoke = kind === 'smoke';
const launch = process.env.CHROMIUM_PATH
  ? {
      executablePath: process.env.CHROMIUM_PATH,
      args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
    }
  : {};
const stamp = async (page) =>
  page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  });
async function check(browser, mobile, colorScheme) {
  const viewport = mobile ? { width: 390, height: 844 } : { width: 1440, height: 950 };
  const label = (mobile ? 'phone' : 'desktop') + '-' + colorScheme;
  const page = await browser.newPage({
    viewport,
    hasTouch: mobile,
    isMobile: mobile,
    colorScheme,
    reducedMotion: 'reduce',
  });
  page.setDefaultTimeout(7500);
  page.on('pageerror', (err) => errors.push(String(err.stack || err)));
  page.on('request', (req) => {
    if (/^https?:/.test(req.url())) errors.push('Remote request to ' + req.url());
  });
  const el = (q) => page.locator(q);
  const press = async (q) => {
    const target = el(q).first();
    if (mobile) await target.tap();
    else await target.click();
    await stamp(page);
  };
  const snap = async (name) => {
    await page.mouse.move(0, 0);
    await stamp(page);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, name);
    const filename = label + '-' + name + '.png';
    const captureStart = Date.now();
    await page.screenshot({ path: join(output, filename), timeout: 60000 });
    const captureMs = Date.now() - captureStart;
    inventory.push({
      filename, captureMs,
      viewport: { ...viewport },
      colorScheme,
      state: await page.evaluate(() => ({
        person: view.id,
        mode: view.mode,
        chapter: view.cam.chapter,
        position: view.cam.position,
        layer: view.cam.layer,
        ring: view.ring,
        bare: !!view.cam.bare,
        dialog: dialog.open ? modal : null,
        story: dialog.open && modal === 'storybook' ? dialog.dataset.story : null,
      })),
    });
  };
  const back = async (id) => {
    await press(mobile ? '#mast [data-act="back"]' : '#reader [data-act="back"]');
    await page.waitForFunction((value) => view.id === value, id);
    await stamp(page);
  };
  const close = () => press('dialog[open] [data-act=close]');
  await page.goto(url+'?mode=2d');
  await stamp(page);
  assert.equal(await el('html').getAttribute('data-theme'), colorScheme);
  const coverage = await page.evaluate(() => {
    const missing = people
      .filter(
        (p) => !sheets.some((s) => s.cells.has(p.id)) || !reading(p.id) || !findPeople(p.name.ru).includes(p),
      )
      .map((p) => p.id);
    const uncovered = edges
      .filter((e) => !conflict(e) && !sheets.some((s) => s.cells.has(e.from) && s.cells.has(e.to)))
      .map((e) => e.id);
    const bad = people
      .filter((p) =>
        [family(390, 304, p.id), family(990, 610, p.id), essay(p.id)].some((v) =>
          /NaN|undefined|Infinity/.test(v),
        ),
      )
      .map((p) => p.id);
    // Test the generated paths themselves. A partial column must not suggest extra children.
    const looseEnds = [];
    for (const [width, height] of [
      [320, 198],
      [390, 320],
      [990, 610],
    ]) {
      for (const p of people) {
        const plate = document.createElement('div');
        plate.innerHTML = family(width, height, p.id);
        const dots = [...plate.querySelectorAll('circle.dot')];
        for (const stem of plate.querySelectorAll('path.twig')) {
          const end = stem.getPointAtLength(stem.getTotalLength());
          if (!dots.some((d) => Math.hypot(end.x - d.cx.baseVal.value, end.y - d.cy.baseVal.value) < 0.1))
            looseEnds.push([p.id, width]);
        }
      }
    }
    const modelErrors = people
      .filter((p) => {
        const cloud = grove(p.id, 0);
        const names = cloud.points.map((v) => v.name);
        return !names.includes(p.id) || index.get(p.id).some((t) => !conflict(t.e) && !names.includes(t.id));
      })
      .map((p) => p.id);
    return {
      missing,
      uncovered,
      bad,
      looseEnds,
      modelErrors,
      people: people.length,
      relations: edges.length,
      reviewed: edges.filter(verified).length,
      conflicts: edges.filter(conflict).length,
      groupSizes: [...layersFor('jacob').values()].map((g) => g.length).sort(),
      panels: sheets.length,
    };
  });
  console.log(label, JSON.stringify(coverage));
  for (const k of ['missing', 'uncovered', 'bad', 'looseEnds', 'modelErrors'])
    assert.deepEqual(coverage[k], [], k);
  assert.deepEqual(coverage.groupSizes, [2, 4, 6]);
  assert.equal(coverage.panels, 13);
  assert.deepEqual(
    [coverage.people, coverage.relations, coverage.reviewed, coverage.conflicts],
    coverage.people === 155 ? [155, 182, 81, 0] : [154, 181, 75, 1],
  );
  await snap('2d-overview');
  await press('header [data-act=stories]');
  await snap('story-abram');
  await press('dialog [data-story=ruth]');
  if (mobile && colorScheme === 'dark') await snap('story-ruth');
  await press('dialog [data-story=jacob]');
  if (!mobile && colorScheme === 'light') await snap('story-jacob');
  await press('dialog details summary');
  await press('dialog .familyLink');
  assert.equal(await page.evaluate(() => view.id), 'jacob');
  await back(null);
  assert.equal(await el('dialog[open] details[open]').count(), 1);
  await close();
  await press('#stage .seat[data-person=jacob]');
  assert.equal(await el('#reader h2').textContent(), 'Иаков');
  assert.equal(await el('#reader .kin').count(), 16);
  await snap('2d-person');
  await press('#reader .kin summary');
  assert.ok(await el('#reader .kin details[open] .proof').isVisible());
  await back(null);
  assert.equal(await el('dialog[open]').count(), 0);
  await press('#chapters [data-act=ring]');
  assert.equal(await el('#stage g[data-person]').count(), 12);
  if (colorScheme === 'light') await snap('2d-ring');
  await press('#stage g[data-person=judah]');
  await back(null);
  assert.equal(await page.evaluate(() => view.ring), true);
  await press('#chapters [data-act=home]');
  await press('#stage [data-run="3"]');
  assert.equal(await el('dialog .entry').count(), 12);
  if (colorScheme === 'dark') await snap('2d-lineage');
  await press('dialog .sideKin[data-person=ruth]');
  assert.equal(await page.evaluate(() => view.id), 'ruth');
  await back(null);
  assert.equal(await el('dialog[open] .entry').count(), 12);
  await close();
  await press('#legend [data-act=sheets]');
  if (!mobile && colorScheme === 'light')
    await page.pdf({
      path: join(output, 'GB-Rodosloviye.pdf'),
      printBackground: true,
      preferCSSPageSize: true,
    });
  await el('dialog select').selectOption('4');
  await stamp(page);
  if (mobile) {
    await el('dialog .readerPan input').press('End');
    await stamp(page);
    assert.ok(await el('dialog .sheetScroll').evaluate((e) => e.scrollLeft > 100));
    await el('dialog .readerPan input').press('Home');
  }
  if (colorScheme === 'light') await snap('sheet');
  await el('dialog [data-person=judah]').press('Enter');
  await page.waitForFunction(() => view.id === 'judah');
  await back(null);
  assert.equal(await el('dialog[open] select').inputValue(), '4');
  await close();
  await press('#chapters [data-act=gospel]');
  const columns = () =>
    el('.twins section').evaluateAll((nodes) => nodes.map((x) => x.querySelectorAll('button').length));
  assert.deepEqual(await columns(), [29, 43]);
  await press('dialog [data-act=source]');
  assert.deepEqual(await columns(), [42, 76]);
  if (mobile && colorScheme === 'light') await snap('source');
  await close();
  await press('#chapters [data-act=path]');
  await el('dialog input').fill('Исаак');
  await press('dialog [data-to=isaac]');
  assert.equal(await el('dialog .step').count(), 1);
  await close();
  await page.keyboard.press('/');
  await el('dialog input').fill('Нахор');
  assert.equal(await el('dialog [data-person^=nahor_]').count(), coverage.people === 155 ? 2 : 1);
  await el('dialog input').fill('<<>');
  assert.equal(await el('dialog .entry').count(), 0);
  await page.keyboard.press('Escape');
  if (await el('dialog').isVisible()) await close();
  await press('header [data-act=theme]');
  assert.notEqual(await el('html').getAttribute('data-theme'), colorScheme);
  await press('header [data-act=theme]');
  await press('[data-mode="3d"]');
  const renderer = await page.evaluate(() =>
    document.querySelector('canvas').getContext('webgl2')?.getParameter(WebGL2RenderingContext.VERSION),
  );
  assert.match(renderer, /WebGL 2/);
  await snap('3d-overview');
  await press('#legend [data-act=leaves]');
  assert.ok(await page.evaluate(() => view.cam.bare));
  if (colorScheme === 'dark') await snap('3d-lines');
  await press('#legend [data-act=leaves]');
  if (!mobile) {
    await page.mouse.move(640, 610);
    await page.mouse.down();
    await page.mouse.move(760, 640, { steps: 7 });
    await page.mouse.up();
    await stamp(page);
    assert.ok(await page.evaluate(() => view.cam.yaw > 0.75 && view.cam.tilt > 0.2));
    if (colorScheme === 'dark') await snap('3d-orbit');
    await press('#lens [data-act=reset]');
  }
  await el('#stage').focus();
  await page.keyboard.press('ArrowRight');
  await stamp(page);
  assert.ok(await page.evaluate(() => view.cam.yaw > 0));
  await press('#lens [data-act=plus]');
  assert.ok(await page.evaluate(() => view.cam.z > 1));
  await press('#lens [data-act=reset]');
  await press('#stage .joint[data-person=jacob]');
  assert.equal(await el('#reader h2').textContent(), 'Иаков');
  await snap('3d-person');
  await press('#mast [data-branch=unknown]');
  assert.equal(await page.evaluate(() => view.cam.layer), 'unknown');
  assert.equal(await el('.joint[data-person=judah]').count(), 0);
  assert.equal(await el('.joint[data-person=dan]').count(), 1);
  if (colorScheme === 'light') await snap('3d-unknown');
  await press('#mast [data-branch=unknown]');
  assert.equal(await page.evaluate(() => view.cam.layer), '');
  if (!mobile && colorScheme === 'dark') {
    await press('#legend [data-act=above]');
    await snap('3d-above');
    await press('#legend [data-act=above]');
  }
  await press('#legend [data-act=layers]');
  await press('dialog [data-layer=leah]');
  assert.equal(await el('.joint[data-person=dan]').count(), 0);
  assert.equal(await el('.joint[data-person=judah]').count(), 1);
  if (colorScheme === 'dark') await snap('3d-leah');
  await press('#legend [data-act=above]');
  assert.ok(await page.evaluate(() => view.cam.tilt > 1));
  await back(null);
  await press('#legend [data-space="1"]');
  await snap('3d-comparison');
  const range = el('.stepper input');
  await range.focus();
  await page.keyboard.press('End');
  assert.equal(await el('.comparison button[data-person=jesus]').count(), 2);
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowRight');
  await press('.comparison button[data-person=solomon]');
  assert.equal(await page.evaluate(() => view.id), 'solomon');
  await back(null);
  assert.deepEqual(await page.evaluate(() => [view.cam.chapter, view.cam.position]), [1, 1]);
  await page.goto(url + '?focus=israel--gen-25-26');
  assert.equal(await page.evaluate(() => view.id), 'jacob');
  await page.goto(url + '?cluster=luke-3');
  assert.deepEqual(await columns(), [42, 76]);
  await close();
  await page.goto(url + '?person=jesus');
  assert.ok(await el('#reader .kin').getByText('Законный отец', { exact: true }).isVisible());
  if (mobile) {
    assert.ok(await el('#reader .familyLinks').getByText('Законный отец', { exact: true }).isVisible());
  }
  if (mobile && colorScheme === 'light') await snap('legal');
  await page.goto(url + '?person=mary');
  assert.equal(await el('#reader .interpret').count(), 1);
  if (!mobile && colorScheme === 'dark') {
    await press('#reader .kin:has(.interpret) summary');
    await snap('interpretation');
  }
  if (mobile && colorScheme === 'light') {
    await page.goto(url+'?mode=2d');
    for (const [width, height] of [
      [320, 568],
      [667, 375],
      [844, 390],
      [768, 1024],
    ]) {
      await page.setViewportSize({ width, height });
      viewport.width = width;
      viewport.height = height;
      await snap('size-' + width);
    }
  }
  await page.close();
  assert.deepEqual(errors, []);
}
/** Companion frames for height-constrained layouts, matched historical views and input states. */
async function appendix(browser) {
  const dir = join(output, 'matches');
  mkdirSync(dir, { recursive: true });
  const extra = [];
  for (const [name, width, height, dark, entry = ''] of [
    ['opening', 1440, 1000, false],
    ['jacob-2d', 1440, 1000, false, 'person=jacob'],
    ['jacob-3d', 1440, 1000, false, 'person=jacob&mode=3d'],
    ['tree', 1440, 1000, false, 'mode=3d'],
    ['jacob-3d-320', 320, 568, false, 'mode=3d&person=jacob'],
    ['tree-320', 320, 568, true, 'mode=3d'],
    ['tree-667', 667, 375, false, 'mode=3d'],
    ['family-844', 844, 390, true, 'person=jacob&mode=3d'],
    ['tree-768', 768, 1024, true, 'mode=3d'],
    ['mt-667', 667, 375, true, 'compare=gospels&mode=3d'],
    ['focus', 1366, 768, true],
    ['search', 390, 844, true],
    ['path', 390, 844, false],
    ['ruth', 1440, 950, true, 'story=ruth'],
    ['shem-2d', 390, 844, false, 'person=shem'],
    ['leah-2d', 390, 844, false, 'person=leah'],
    ['japheth-2d', 390, 844, false, 'person=japheth'],
    ['mary-2d', 390, 844, false, 'person=mary'],
    ['jacob-2d-320', 320, 568, false, 'person=jacob'],
  ]) {
    const viewport = { width, height },
      colorScheme = dark ? 'dark' : 'light';
    const page = await browser.newPage({
      viewport,
      colorScheme,
      hasTouch: width <= 844,
      isMobile: width <= 844,
      reducedMotion: 'reduce',
    });
    page.on('pageerror', (err) => errors.push(String(err)));
    await page.goto(url + (entry ? '?' + entry : '?mode=2d'));
    await stamp(page);
    if (name === 'focus') {
      for (let j = 0; j < 3; j++) await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(() => document.activeElement.dataset.mode), '2d');
    }
    if (name === 'search') {
      await page.keyboard.press('/');
      await page.locator('dialog input').fill('Нахор');
      assert.equal(await page.locator('dialog [data-person^=nahor_]').count(), 2);
    }
    if (name === 'path') {
      await page.locator('#chapters [data-act=path]').tap();
      await page.locator('dialog input').fill('Давид');
      await page.locator('dialog [data-to=david]').tap();
      assert.ok((await page.locator('dialog .step').count()) > 1);
    }
    if (name === 'tree-667' || name === 'tree-320') {
      const names = await page
        .locator('#stage .joint:visible')
        .evaluateAll((nodes) => nodes.map((el) => el.dataset.person));
      assert.deepEqual(names.sort(), ['abram', 'adam', 'david', 'jacob', 'jesus', 'noah']);
    }
    if (name === 'jacob-3d-320' || name === 'family-844') {
      const above = await page.locator('#legend .viewAbove').boundingBox();
      const lens = await page.locator('#lens').boundingBox();
      assert.ok(above.x + above.width <= lens.x);
    }
    await stamp(page);
    const filename = name + '.png';
    const captureStart = Date.now();
    await page.screenshot({ path: join(dir, filename), timeout: 60000 });
    extra.push({ filename, captureMs: Date.now() - captureStart, viewport, colorScheme, entry, state: name });
    await page.close();
  }
  writeFileSync(join(dir, 'extra.json'), JSON.stringify(extra, null, 2));
  console.log('Matched and supplemental frames', extra.length);
}
async function run() {
  const browser = await chromium.launch(launch);
  try {
    for (const mobile of smoke ? [false] : [false, true])
      for (const color of smoke ? ['light'] : ['light', 'dark']) await check(browser, mobile, color);
    if (!smoke) {
      await appendix(browser);
      const page = await browser.newPage({
        viewport: { width: 360, height: 640 },
        hasTouch: true,
        colorScheme: 'light',
      });
      page.on('pageerror', (err) => errors.push(String(err)));
      await page.addInitScript(() => {
        const get = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (type, ...args) {
          return type === 'webgl2' ? null : get.call(this, type, ...args);
        };
      });
      await page.goto(url + '?mode=3d');
      await stamp(page);
      assert.ok(await page.evaluate(() => !!document.querySelector('canvas').getContext('2d')));
      await page.locator('.joint[data-person=jacob]').tap();
      await page.waitForFunction(() => view.id === 'jacob');
      await page.close();
    }
    assert.deepEqual(errors, []);
    const report = {
      browser: browser.version(),
      sha256: createHash('sha256').update(readFileSync(file)).digest('hex'),
      inventory,
    };
    writeFileSync(join(output, 'inventory.json'), JSON.stringify(report, null, 2));
    console.log('Finished', browser.version(), inventory.length, 'frames');
  } finally {
    await browser.close();
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
