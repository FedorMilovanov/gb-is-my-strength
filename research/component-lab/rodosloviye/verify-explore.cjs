/** Exercise actual controls against either supported book. No service is required. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { join, resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const [, , file, output, subset = 'all'] = process.argv;
assert(file && output, 'node verify-explore.cjs <html> <directory> [all|day|night|phone|mobile|smoke]');
fs.mkdirSync(output, { recursive: true });
const url = pathToFileURL(resolve(file)).href;
async function run(b, label, w, h, scheme) {
  const p = await b.newPage({
    viewport: { width: w, height: h },
    isMobile: w < 600,
    hasTouch: w < 600,
    reducedMotion: 'reduce',
    colorScheme: scheme,
    acceptDownloads: true,
  });
  const errors = [];
  p.on('pageerror', (err) => {
    errors.push(err.message);
    console.error(err.message.slice(0, 200));
  });
  p.on('request', (req) => {
    if (/^https?:/.test(req.url())) errors.push(req.url());
  });
  p.setDefaultTimeout(48000);
  const l = (x) => p.locator(x).first();
  const key = (k, v) => '[data-x="' + k + '"]' + (v == null ? '' : '[data-val="' + v + '"]');
  const tap = async (sel) => (w < 600 ? l(sel).tap() : l(sel).click());
  const click = (k, v) => tap(key(k, v));
  const ready = async () =>
    p.evaluate(() =>
      document.fonts.ready.then(
        () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))),
      ),
    );
  const goto = async (q) => {
    await p.goto(url + '?' + q);
    await ready();
  };
  const shot = async (n) => {
    await ready();
    await p.mouse.move(0, 0);
    const a = await p.evaluate(() => {
      const g = document.querySelector('#bookGuide');
      return [
        g.scrollWidth - g.clientWidth,
        document.documentElement.scrollWidth - innerWidth,
        document.querySelector('header').getBoundingClientRect().right - innerWidth,
      ];
    });
    assert(Math.max(...a) <= 1, 'overflow ' + label + ' ' + n + ' ' + a.join('/'));
    if (subset !== 'smoke') await p.screenshot({ path: join(output, label + '-' + n + '.png') });
    console.log(label, n, new URL(p.url()).search);
  };
  const pdf = async (name) => {
    if (label === 'day' && subset !== 'smoke') {
      await ready();
      await p.pdf({ path: join(output, name + '.pdf'), printBackground: true, preferCSSPageSize: true });
    }
  };
  await goto('d=geo');
  await shot('20-atlas');
  const model = await p.evaluate(() => [
    people.length,
    edges.length,
    research.boundary.length,
    research.boundary.reduce((n, x) => n + x.via.length, 0),
    research.maps.length,
  ]);
  assert.deepEqual(model, model[0] === 155 ? [155, 182, 63, 64, 11] : [154, 181, 64, 65, 11]);
  await click('stage', '3');
  assert.match(await l('.xNotes').innerText(), /без точки/i);
  assert.equal(await l('.xPlate').locator('g[data-place] title').count(), 18);
  await shot('21-egypt');
  await click('stage', '1');
  await click('family');
  await shot('22-ur');
  assert.match(p.url(), /place=ur&family=1/);
  await pdf('04-ur');
  if (label === 'day' && subset !== 'smoke') {
    for (const kind of ['svg', 'png']) {
      const dl = p.waitForEvent('download');
      await click('export', kind);
      const item = await dl;
      assert.equal(await item.failure(), null);
      const dest = join(output, 'Ur.' + kind);
      await item.saveAs(dest);
      assert(fs.statSync(dest).size > 500000);
    }
  }
  await goto('d=geo&person=abram&stage=2&place=ur');
  assert.match(p.url(), /stage=1&place=ur/);
  const rec = await p.evaluate(() => research.maps.map((m) => [m.id, m.stages.length]));
  if (label === 'day' || subset === 'smoke') {
    for (const [map, count] of rec) {
      await l(key('map')).selectOption(map);
      for (let i = 1; i <= count; i++) {
        await click('stage', i);
        const valid = await p.evaluate(() => {
          const container = document.querySelector('.xPlate'),
            svg = container.querySelector('svg'),
            r = svg.getBoundingClientRect();
          return (
            Boolean(svg.querySelector('[data-place]')) &&
            Array.from(svg.querySelectorAll('g[data-place] text')).every((x) => {
              const b = x.getBoundingClientRect();
              return (
                b.left >= r.left - 1 &&
                b.right <= r.right + 1 &&
                b.top >= r.top - 1 &&
                b.bottom <= r.bottom + 1
              );
            })
          );
        });
        assert(valid, 'Stage ' + map + ' ' + i);
      }
    }
  }
  await goto('d=geo&person=moses');
  assert.equal(await p.locator('.xPlate image').count(), 0);
  await click('stage', 0);
  await shot('23-exodus');
  await l(key('map')).selectOption('yeshua');
  await shot('24-gospel');
  await click('tab', 'time');
  await shot('25-years');
  assert.match(await l('.xNotes').innerText(), /2168–2183/);
  await pdf('05-years');
  await l('input[type=range]').focus();
  await p.keyboard.press('ArrowRight');
  assert.match(p.url(), /year=2169/);
  await click('inYear', 'avraam');
  await shot('26-year-map');
  assert.match(p.url(), /year=2169/);
  await click('tab', 'mothers');
  await shot('27-mothers');
  await click('person', 'jochebed');
  await click('compare', 'moses');
  assert.match(await l('.xNotes').innerText(), /даты не указаны/i);
  await click('tab', 'threshold');
  await shot('28-threshold');
  assert.equal(await p.locator('.xThreshold button').count(), 2);
  await click('tab', 'nations');
  await shot('29-nations');
  await click('filter', 'outside');
  await click('node', 'sidon');
  await click('threshold', 'sidon');
  await tap('.xThreshold [data-enter="canaan"]');
  await l('#reader[data-name=canaan]').waitFor();
  await tap('#reader [data-act=back]');
  await l('.xThreshold').waitFor();
  assert.match(p.url(), /node=sidon/);
  await goto('d=geo&map=__proto__&place=bad&stage=garbage&person=constructor');
  assert.match(p.url(), /map=avraam/);
  assert.deepEqual(
    await p.evaluate(() => {
      const ids = groveCached(null, 0, '').model.points.map((x) => x.name);
      return [ids.length, new Set(ids).size, people.filter((x) => !ids.includes(x.id)).length];
    }),
    [model[0], model[0], 0],
  );
  if (subset !== 'smoke') {
    await goto('d=mothers');
    await click('women');
    await l('.toMothers').waitFor();
    await shot('37-women');
    await tap('.toMothers');
    assert.match(p.url(), /d=mothers/);
    await goto('d=time');
    await click('path', 'abram,jacob');
    await l('#stage canvas').waitFor();
    await shot('30-route');
    assert(!new URL(p.url()).searchParams.has('d'));
    await p.goBack();
    await l('.xDuet').waitFor();
    await click('coeval');
    await l('.amDial input').waitFor();
    await shot('32-am');
    assert(
      await p.evaluate(() => {
        const a = document.querySelector('#field'),
          b = document.querySelector('#stage'),
          c = b.querySelector('canvas');
        const ratio = c.width / b.clientWidth;
        return b.clientWidth <= a.clientWidth + 1 && Math.abs(c.height / ratio - b.clientHeight) < 2;
      }),
      '3D buffer should follow the stage after leaving a kinship path',
    );
    assert.equal(await p.locator('.amList button').count(), 4);
    await l('.amDial input').focus();
    await p.keyboard.press('ArrowRight');
    assert.match(p.url(), /am=2169/);
    await p.goBack();
    await l('.xDuet').waitFor();
    await click('path2', 'abram,jacob');
    await l('#lineage').waitFor();
    assert.equal(await p.locator('.linePerson').count(), 3);
    await tap('[data-walk=next]');
    assert.equal(new URL(p.url()).searchParams.get('pathStep'), '2');
    assert.deepEqual(
      await p.locator('.linePerson[aria-current]').evaluateAll((xs) => xs.map((el) => el.dataset.person)),
      ['isaac', 'jacob'],
    );
    await shot('38-line');
    if (w <= 920) await tap('[data-walk=map]');
    await l('#stage .atlas').waitFor();
    await shot('31-route2');
    await tap('header [data-mode="3d"]');
    await l('#stage canvas').waitFor();
    assert.equal(new URL(p.url()).searchParams.get('pathStep'), '2');
    await tap('[data-walk=reverse]');
    assert.deepEqual(
      await p.locator('.passPair [data-person]').evaluateAll((xs) => xs.map((el) => el.dataset.person)),
      ['jacob', 'isaac'],
    );
    await tap('[data-walk=proof]');
    await l('dialog .relBasis').waitFor();
    await tap('dialog [data-act="close"]');
    await tap('[data-act=clear-atlas-path]');
    assert(!new URL(p.url()).searchParams.has('atlasPath'));
    assert(!new URL(p.url()).searchParams.has('pathStep'));
  }
  if (label === 'day' && subset !== 'smoke') {
    await goto('');
    await pdf('00-book');
    await goto('mode=2d');
    await pdf('00-overview');
    await goto('person=jacob');
    await pdf('06-family');
  }
  assert.deepEqual(errors, []);
  await p.close();
}
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
  });
  try {
    for (const x of [
      ['day', 1440, 950, 'light'],
      ['phone', 390, 844, 'dark'],
      ['night', 1280, 800, 'dark'],
      ['mobile', 390, 844, 'light'],
      ['mini', 320, 568, 'light'],
      ['wide', 844, 390, 'dark'],
    ]) {
      if (subset === 'all' || subset === x[0] || (subset === 'smoke' && x[0] === 'mini')) await run(b, ...x);
    }
  } finally {
    await b.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
