/** A son in both readings, from the graph to the verse and back.
 * node verify-order.cjs file.html frames [all|phone|mobile|day|night|compact|landscape]
 * ORDER_CANVAS=1 exercises the non-WebGL renderer. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { mkdirSync } = require('node:fs');
const { resolve, join } = require('node:path');
const { pathToFileURL } = require('node:url');
const [, , file, dir, scope = 'all'] = process.argv;
const sizes = {
  phone: [390, 844, 'dark'],
  mobile: [390, 844, 'light'],
  day: [1440, 950, 'light'],
  night: [1440, 950, 'dark'],
  compact: [320, 568, 'light'],
  landscape: [844, 390, 'dark'],
};
assert(file && dir && (scope === 'all' || Object.hasOwn(sizes, scope)));
const url = pathToFileURL(resolve(file)).href;
mkdirSync(dir, { recursive: true });
const chapters = ['leah', 'rachel', 'bilhah', 'zilpah'];
const golden = [
  ['reuben', 1, 0],
  ['simeon', 2, 0],
  ['levi', 3, 0],
  ['judah', 4, 0],
  ['dan', 9, 2],
  ['naphtali', 10, 2],
  ['gad', 11, 3],
  ['asher', 12, 3],
  ['issachar', 5, 0],
  ['zebulun', 6, 0],
  ['joseph', 7, 1],
  ['benjamin', 8, 1],
];
async function run(browser, device) {
  const [width, height, colorScheme] = sizes[device],
    touch = width < 960;
  const p = await browser.newPage({
    viewport: { width, height },
    colorScheme,
    hasTouch: touch,
    isMobile: touch,
    reducedMotion: 'reduce',
  });
  const errors = [];
  p.setDefaultTimeout(45000);
  p.on('pageerror', (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  p.on('request', (req) => {
    if (/^https?:/.test(req.url())) errors.push(req.url());
  });
  const l = (q) => p.locator(q).first();
  const settle = () =>
    p.evaluate(async () => {
      await document.fonts.ready;
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
  const click = async (q) => {
    const el = l(q);
    if (touch) await el.tap();
    else await el.click();
    await settle();
    assert.deepEqual(errors, []);
  };
  const nav = async (q) => {
    await p.goto(url + '?' + q);
    await settle();
    assert.deepEqual(errors, []);
  };
  const query = (key) => new URL(p.url()).searchParams.get(key);
  async function picture(name) {
    if (!touch) await p.mouse.move(1, 1);
    else await p.waitForTimeout(180);
    await settle();
    const [excess, gl] = await p.evaluate(() => {
      const svg = document.querySelector('#bookGuide');
      const surface = document.querySelector('.orbit canvas');
      const gl = surface?.getContext('webgl2');
      return [
        Math.max(document.documentElement.scrollWidth - innerWidth, svg.scrollWidth - svg.clientWidth),
        !surface ? 'absent' : gl ? gl.getError() : null,
      ];
    });
    assert(excess <= 1, name + ' overflow');
    if (gl !== 'absent') assert.equal(gl, process.env.ORDER_CANVAS ? null : 0, name + ' rendering');
    assert.deepEqual(errors, []);
    await p.screenshot({ path: join(dir, device + '-' + name + '.png') });
    console.log(device, name, p.url().split('?')[1]);
  }
  async function check(i, flat) {
    const [id, pos, g] = golden[i];
    assert.equal(query('birth'), String(i + 1));
    assert.equal(query('mother'), chapters[g]);
    assert.equal(query('plane'), flat ? '2d' : null);
    const facts = await p.evaluate(
      ({ id, flat }) => {
        const content = document.querySelector('.parallelText');
        const key = sources.anchors[id];
        const second = families.find((f) => f.ids.includes(id)).keyVerse;
        const selection = document.querySelector(
          flat ? '.weave [aria-pressed=true][data-trace]' : '.birthFocus',
        );
        return {
          name: flat ? selection?.dataset.trace : selection?.dataset.enter,
          titles: [...content.querySelectorAll('figcaption b')].map((e) => Number(e.textContent)),
          marks: [...content.querySelectorAll('mark')].map((e) => e.textContent),
          match: [...content.querySelectorAll('blockquote')].every(
            (q, j) => q.textContent === sources.passages[[key, second][j]][1],
          ),
          textOnly: document
            .querySelector('.studyRead article .studyNote')
            .textContent.includes('Связи с ней в дереве пока нет'),
          right: flat
            ? Number(document.querySelector('svg.weave .picked:not([data-trace]) .rank').textContent)
            : null,
          label: flat ? null : document.querySelector('.stemName')?.dataset.enter,
        };
      },
      { id, flat },
    );
    assert.equal(facts.name, id);
    assert.deepEqual(facts.titles, [i + 1, pos]);
    assert.equal(facts.marks.length, 2);
    assert.equal(facts.marks[0], facts.marks[1] + (i === 11 ? 'ом' : ''));
    assert(facts.match);
    assert.equal(facts.textOnly, g > 1);
    if (flat) assert.equal(facts.right, pos);
    else assert.equal(facts.label, id);
  }
  async function branch(layer, mode) {
    await nav('mode=' + mode + '&person=jacob&layer=' + layer);
    await click('.familyView');
    await click('#legend [data-act=layers]');
  }
  try {
    await branch('rachel', '2d');
    await picture('10-branches');
    await click('dialog [data-guide=sons]');
    assert.equal(query('mother'), 'rachel');
    assert.equal(query('plane'), '2d');
    assert.equal(query('birth'), null);
    await picture('11-rachel');
    if (device === 'phone' || device === 'day') {
      for (const [i, [id]] of golden.entries()) {
        await click('[data-trace=' + id + ']');
        await check(i, true);
      }
    }
    await click('[data-strand=joseph] rect');
    await check(10, true);
    await picture('12-joseph');
    await click('.orderCaption [data-verses]');
    assert(await l('.pairTitle h2').evaluate((el) => el === document.activeElement));
    await picture('13-verses');
    if (await l('[data-up]').isVisible()) await click('[data-up]');
    await click('[data-sort]');
    await check(10, true);
    await picture('14-by-mother');
    await l('[data-trace=joseph]').press('ArrowDown');
    await check(11, true);
    await l('[data-trace=benjamin]').press('ArrowDown');
    await check(4, true);
    await click('[data-sort]');
    await check(4, true);
    await picture('15-dan');
    await click('.orderCaption [data-enter=dan]');
    assert.equal(query('person'), 'dan');
    assert.equal(query('mode'), null);
    assert.equal(await l('header [data-mode="2d"]').getAttribute('aria-pressed'), 'true');
    await picture('16-family');
    await click('#mast [data-act=back]');
    await l('[data-trace=dan]').waitFor();
    await check(4, true);
    assert(await l('.orderCaption [data-enter=dan]').evaluate((el) => document.activeElement === el));
    await click('[data-trace=benjamin]');
    await click('[data-plane="3d"]');
    await check(11, false);
    assert(await l('[data-plane="2d"]').evaluate((el) => document.activeElement === el));
    await picture('17-benjamin');
    if (device === 'landscape') {
      for (const [w, h] of [
        [667, 320],
        [740, 360],
        [width, height],
      ]) {
        await p.setViewportSize({ width: w, height: h });
        await settle();
        await check(11, false);
        const visible = await p.evaluate(() => {
          const orbit = document.querySelector('.orbit').getBoundingClientRect();
          const slots = [...document.querySelectorAll('.orderScale button')];
          return (
            orbit.top >= 0 &&
            orbit.bottom <= innerHeight &&
            slots.length === 12 &&
            slots.every((el) => {
              const r = el.getBoundingClientRect();
              return (
                r.top >= orbit.top &&
                r.bottom <= orbit.bottom &&
                r.height >= 24 &&
                document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === el
              );
            })
          );
        });
        assert(visible, 'Full scale at ' + w + ' × ' + h);
        if (w !== width) await picture('17-scale-' + w);
      }
    }
    const hit = await p.evaluate(() => {
      const r = document.querySelector('.stemName').getBoundingClientRect();
      const b = document.querySelector('.readingRay circle').getBoundingClientRect();
      const slots = document.querySelector('.orderScale button').getBoundingClientRect();
      return {
        clear: r.left >= b.right || r.right <= b.left || r.top >= b.bottom || r.bottom <= b.top,
        height: slots.height,
        inside: r.left >= 0 && r.right <= innerWidth,
      };
    });
    assert(hit.clear && hit.inside, 'label covers flower or leaves stage');
    if (touch) assert(hit.height >= 24, 'birth targets ' + hit.height);
    await l('.orderScale [data-birth="11"]').press('ArrowDown');
    await check(10, false);
    assert(await l('.orderScale [data-birth="10"]').evaluate((el) => el === document.activeElement));
    await p.keyboard.press('Enter');
    await settle();
    await check(10, false);
    await picture('18-joseph3d');
    await click('header [data-mode="2d"]');
    await check(10, true);
    await p.reload();
    await settle();
    await check(10, true);
    await click('header [data-mode="3d"]');
    await check(10, false);
    await click('[data-lift]');
    await picture('19-crown');
    assert.equal(query('birth'), null);
    await click('.tips [data-tip=benjamin]');
    await check(11, false);
    await click('.stemName');
    assert.equal(query('person'), 'benjamin');
    assert.equal(query('mode'), '3d');
    await picture('20-benjamin-family');
    await p.goBack();
    await settle();
    await check(11, false);
    assert(await l('.stemName').evaluate((el) => document.activeElement === el));
    await click('.pairTitle [data-group]');
    await click('article [data-house]');
    assert.equal(query('person'), 'jacob');
    assert.equal(query('layer'), 'rachel');
    assert.equal(query('mode'), '3d');
    await picture('21-jacob');
    if (device === 'compact') {
      // Changing only the family filter used to leave the cached article stale.
      await branch('rachel', '2d');
      const links = p.locator('#reader .sourceStudy [data-guide=sons]');
      const sources = () => links.evaluateAll((items) => items.map((b) => b.dataset.from));
      assert.deepEqual(await sources(), ['jacob']);
      await click('dialog [data-layer=unknown]');
      assert.deepEqual(await sources(), ['bilhah', 'zilpah']);
      await click('#legend [data-act=layers]');
      await click('dialog [data-layer=rachel]');
      assert.deepEqual(await sources(), ['jacob']);
      await click('.familyView');
      await click('#reader .sourceStudy summary');
      await click('#reader .sourceStudy [data-guide=sons]');
      assert.equal(query('mother'), 'rachel');
      assert.equal(query('plane'), '2d');
      await click('[data-trace=benjamin]');
      await p.setViewportSize({ width: 844, height: 390 });
      await settle();
      await check(11, true);
      await p.setViewportSize({ width: 320, height: 568 });
      await settle();
      await check(11, true);
      await p.goBack();
      await settle();
      assert.equal(query('layer'), 'rachel');
      assert(await l('#reader .sourceStudy details').evaluate((node) => node.open));
    }
    if (device === 'phone' || device === 'day') {
      await click('#legend [data-act=layers]');
      await click('dialog [data-guide=sons]');
      assert.equal(query('mother'), 'rachel');
      assert.equal(query('plane'), null);
      await l('[data-tip=joseph]').press('ArrowUp');
      await settle();
      assert.equal(query('mother'), 'bilhah');
      assert(await l('.orbitNode[data-group="2"]').evaluate((el) => document.activeElement === el));
      await p.goBack();
      await settle();
      assert.equal(query('layer'), 'rachel');
      await branch('unknown', '2d');
      assert.equal(await p.locator('dialog [data-guide=sons]').count(), 2);
      await picture('22-witness');
      await click('dialog [data-from=zilpah]');
      assert.equal(query('mother'), 'zilpah');
      await click('[data-trace=gad]');
      await check(6, true);
      await picture('23-gad');
      await click('.pairTitle [data-group]');
      await click('article [data-house]');
      assert.equal(query('layer'), null);
      await nav('guide=sons&plane=2d&order=family&birth=5&mother=leah');
      await check(4, true);
      await nav('guide=sons&birth=13&plane=2d&mother=rachel');
      assert.equal(query('birth'), null);
      assert.equal(query('mother'), 'rachel');
    }
    assert.deepEqual(errors, []);
  } finally {
    await p.close();
  }
}
(async () => {
  const browser = await chromium.launch({
    ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
    args: process.env.ORDER_CANVAS
      ? ['--disable-webgl', '--disable-gpu']
      : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
  });
  try {
    for (const name of scope === 'all' ? Object.keys(sizes) : [scope]) await run(browser, name);
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
