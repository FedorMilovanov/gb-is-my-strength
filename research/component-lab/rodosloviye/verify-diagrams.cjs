/** End-to-end reading paths, including restoration after leaving a diagram. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { mkdirSync } = require('node:fs');
const { resolve, join } = require('node:path');
const { pathToFileURL } = require('node:url');
const [, , input, out, scope] = process.argv;
assert(input && out, 'node verify-diagrams.cjs <html> <out> [day|night|mobile|phone]');
mkdirSync(out, { recursive: true });
const url = pathToFileURL(resolve(input)).href;
const sizes = {
  mobile: [390, 844, 'light'],
  phone: [390, 844, 'dark'],
  day: [1440, 950, 'light'],
  night: [1440, 950, 'dark'],
};
async function run(browser, label) {
  const [width, height, colorScheme] = sizes[label],
    touch = width < 600;
  const p = await browser.newPage({
    viewport: { width, height },
    colorScheme,
    hasTouch: touch,
    isMobile: touch,
    reducedMotion: 'reduce',
  });
  p.setDefaultTimeout(25000);
  const errors = [];
  p.on('pageerror', (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  const q = (sel) => p.locator(sel).first();
  const tick = () =>
    p.evaluate(() =>
      document.fonts.ready.then(
        () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
      ),
    );
  const visit = async (query) => {
    await p.goto(url + '?' + query);
    await tick();
  };
  const act = async (sel) => {
    if (touch) await q(sel).tap();
    else await q(sel).click();
    await tick();
  };
  const param = (k) => new URL(p.url()).searchParams.get(k);
  const photo = async (key) => {
    await p.mouse.move(0, 0);
    await tick();
    assert.deepEqual(errors, []);
    const borders = await p.locator('.portrait:visible').evaluateAll((all) =>
      all
        .filter((el) => {
          const css = getComputedStyle(el);
          return (
            css.borderWidth !== '0px' ||
            css.boxShadow !== 'none' ||
            getComputedStyle(el, '::after').content !== 'none'
          );
        })
        .map((el) => el.className),
    );
    assert.deepEqual(borders, [], key);
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), key);
    await p.screenshot({ path: join(out, label + '-' + key + '.png') });
    console.log(label, key, new URL(p.url()).search);
  };
  const back = async (sel) => {
    await p.goBack();
    await q(sel).waitFor();
    await tick();
  };
  const select = async (k, v) => {
    await act('.xDuet [data-x=pick][data-val=' + k + ']');
    await q('#searchComboInput').fill(await p.evaluate((id) => book[id].name.ru, v));
    await act('#results [data-person=' + v + ']');
    await tick();
  };
  await visit('');
  const styles = await p.locator('.bookIndex .coverArt .portrait').evaluateAll((all) =>
    all.map((el) => {
      const { width, height } = el.getBoundingClientRect();
      const css = getComputedStyle(el);
      return [width, height, css.borderWidth, css.boxShadow, getComputedStyle(el, '::after').content];
    }),
  );
  assert.equal(styles.length, 3);
  for (const [w, h, b, s, c] of styles)
    assert.deepEqual([w, h, b, s, c], [styles[0][0], w, '0px', 'none', 'none']);
  await photo('01-cover');
  await act('.bookIndex [data-compare]');
  assert.match(await q('.lifeFact').innerText(), /15 лет/);
  assert.match(await q('.pairRoles').innerText(), /дед.*внук/);
  await photo('02-pair');
  await select('pair', 'isaac');
  assert.match(await q('.lifeFact').innerText(), /75 лет/);
  const probe = '.lifeScale input';
  await q(probe).press('ArrowRight');
  assert.equal(param('year'), '2109');
  assert.equal(await q('.xRange input').inputValue(), '2109');
  assert.match(await q('[data-age=isaac]').innerText(), /^1 год$/);
  await photo('03-isaac');
  await q('.xRange input').press('Home');
  assert.equal(param('year'), '0');
  assert.match(await q('.lifeYear').innerText(), /Вне шкалы/);
  await act('.lifeYear button');
  assert.equal(param('year'), '2108');
  await select('person', 'adam');
  assert.match(await q('.lifeFact').innerText(), /Разрыв/);
  await photo('04-gap');
  await select('person', 'jacob');
  assert.match(await q('.pairRoles').innerText(), /отец/);
  await act('.familyBalance summary');
  const entry = '.balanceDetails button';
  await q(entry).scrollIntoViewIfNeeded();
  await photo('05-balance');
  await act(entry);
  await back('.familyBalance details[open] .balanceDetails button');
  assert.equal(param('person'), 'jacob');
  await act('[data-x=path2]');
  await q('#lineage').waitFor();
  await photo('06-path');
  await back(probe);
  await act('[data-x=path]');
  await q('#stage canvas').waitFor();
  await photo('07-path3d');
  await back(probe);
  await act('[data-x=tab][data-val=mothers]');
  assert.equal(await p.locator('.xMatrons em').count(), 23);
  await photo('08-mothers');
  await act('.xMatrons [data-val=jochebed]');
  await photo('09-mother');
  await act('.xChildren [data-val=moses]');
  assert.equal(param('pair'), 'moses');
  assert.equal(await p.locator(probe).count(), 0);
  await photo('10-moses');
  await back('.xMatrons');
  assert.equal(param('person'), 'jochebed');
  await act('[data-x=tab][data-val=nations]');
  const totals = () => p.locator('.nationPlot b').evaluateAll((a) => a.map((b) => Number(b.innerText)));
  assert.deepEqual(await totals(), [15, 32, 27]);
  await photo('11-nations');
  await act('.xFilter [data-val=only]');
  assert.deepEqual(await totals(), [0, 3, 13]);
  await photo('12-filter');
  await act('.nationPlot button:last-child');
  assert(await q('[data-root]:last-child').evaluate((el) => el.getBoundingClientRect().top >= 0));
  await visit('mode=2d&person=jacob');
  await photo('13-jacob');
  await act('.pairLink');
  assert.equal(param('person'), 'jacob');
  if (touch) {
    await p.setViewportSize({ width: 320, height: 568 });
    await photo('14-compact');
    await p.setViewportSize({ width: 844, height: 390 });
    await photo('15-landscape');
    await p.setViewportSize({ width, height });
  }
  await visit('mode=3d&compare=gospels');
  await photo('16-tree');
  await act('.compareRead button');
  const slider = '.witnessGraphic input';
  await photo('17-gospels');
  for (const k of ['ArrowRight', 'ArrowRight', 'ArrowRight']) await q(slider).press(k);
  await act('[data-act=source]');
  await photo('18-source');
  await act('[data-act=parallel]');
  assert.equal(await q(slider).inputValue(), '4');
  await act('.witnessFigure button');
  await back(slider);
  assert.equal(await q(slider).inputValue(), '4');
  await q(slider).press('End');
  await photo('19-end');
  await act('[data-act=witness-tree]');
  assert.equal(param('step'), '42');
  assert.equal(await q('.stepper input').inputValue(), '42');
  await back(slider);
  assert.equal(await q(slider).inputValue(), '42');
  if (touch) {
    await p.setViewportSize({ width: 320, height: 568 });
    await photo('20-gospel-small');
  }
  assert.deepEqual(errors, []);
  await p.close();
}
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
  });
  try {
    for (const label of scope ? [scope] : Object.keys(sizes)) await run(browser, label);
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
