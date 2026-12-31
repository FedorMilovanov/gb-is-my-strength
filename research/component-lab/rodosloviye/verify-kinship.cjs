/** Real controls, both data cuts. Use the existing route() as an independent reference. */
const { chromium } = require('playwright');
const { mkdirSync } = require('node:fs');
const { resolve, join } = require('node:path');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const [, , input, out, scope = 'all'] = process.argv;
assert(input && out, 'node verify-kinship.cjs <html> <folder> [all|mobile|phone|day|night|model]');
const url = pathToFileURL(resolve(input)).href;
mkdirSync(out, { recursive: true });
async function model(browser) {
  const p = await browser.newPage();
  await p.goto(url + '?mode=2d');
  const stats = await p.evaluate(() => {
    let pairs = 0,
      alternatives = 0,
      largest = 0;
    const ids = people.map((o) => o.id).sort();
    const fail = (a, b) => {
      throw Error(a + ' / ' + b);
    };
    for (let i = 0; i < ids.length; i++) {
      const a = ids[i],
        dist = new Map([[a, 0]]),
        totals = new Map([[a, 1]]);
      for (const [x, d] of dist) {
        for (const { id: y, e } of index.get(x)) {
          if (conflict(e)) continue;
          if (!dist.has(y)) dist.set(y, d + 1);
          if (dist.get(y) === d + 1) totals.set(y, (totals.get(y) || 0) + totals.get(x));
        }
      }
      for (const b of ids.slice(i + 1)) {
        const choices = kinshipOptions(a, b),
          reverse = kinshipOptions(b, a),
          old = route(a, b);
        if (choices.length !== (totals.get(b) || 0) || choices.length !== reverse.length) fail(a, b);
        if (!choices.length) continue;
        if (choices[0].steps.some((s, j) => s.e !== old[j].e)) fail(a, b);
        if (choices.length > 1) alternatives++;
        largest = Math.max(largest, choices.length);
        pairs++;
        if (new Set(choices.map((c) => c.key)).size !== choices.length) fail(a, b);
        for (const path of choices) {
          const back = reverse.find((v) => v.key === path.key);
          if (!back || path.steps.length !== old.length || back.steps.length !== old.length) fail(a, b);
          let x = a;
          for (const [k, { id, e }] of path.steps.entries()) {
            const other = back.steps[old.length - k - 1];
            if (
              other.e !== e ||
              other.id !== x ||
              conflict(e) ||
              !index.get(x).some((s) => s.id === id && s.e === e)
            )
              fail(a, b);
            x = id;
          }
          if (x !== b) fail(a, b);
        }
      }
    }
    for (const id of [
      'joseph_lk',
      'joseph_lk2',
      'levi_lk',
      'levi_lk2',
      'melki_lk',
      'melchi_lk2',
      'matthat',
      'matthat_lk2',
      'mattathias_lk',
      'mattathias2_lk',
    ]) {
      const l = sequences[1].occurrences;
      const i = l.findIndex((r) => r.sourcePersonId === id);
      if (i < 0 || !homonymHint(id).includes(l[i].ref) || !homonymHint(id).includes(l[i + 1].name))
        fail(id, homonymHint(id));
    }
    return { people: ids.length, pairs, alternatives, largest };
  });
  console.log(stats);
  if (stats.people === 155)
    assert.deepEqual(stats, { people: 155, pairs: 11935, alternatives: 6596, largest: 8 });
  await p.close();
}
const devices = {
  phone: [390, 844, 'dark'],
  mobile: [390, 844, 'light'],
  day: [1440, 950, 'light'],
  night: [1440, 950, 'dark'],
};
async function run(browser, label) {
  const [width, height, colorScheme] = devices[label];
  const touch = width < 600;
  const p = await browser.newPage({
    viewport: { width, height },
    colorScheme,
    hasTouch: touch,
    isMobile: touch,
    reducedMotion: 'reduce',
  });
  p.setDefaultTimeout(45000);
  const errors = [];
  p.on('pageerror', (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  const q = (s) => p.locator(s).first();
  const tick = () =>
    p.evaluate(() =>
      document.fonts.ready.then(
        () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
      ),
    );
  const act = async (s) => {
    if (touch) await q(s).tap();
    else await q(s).click();
    await tick();
  };
  const shoot = async (name) => {
    await tick();
    await p.mouse.move(0, 0);
    assert.deepEqual(errors, []);
    assert(
      await p.evaluate(() =>
        [document.documentElement, ...document.querySelectorAll('dialog[open],.nameFinder,.forkPlot')].every(
          (el) => el.scrollWidth <= el.clientWidth + 1,
        ),
      ),
      name,
    );
    await p.screenshot({ path: join(out, label + '-' + name + '.png') });
    console.log(label, name, new URL(p.url()).search);
  };
  const input = q('#searchComboInput');
  const ids = () =>
    p.locator('.passPair [data-person]').evaluateAll((xs) => xs.map((el) => el.dataset.person));
  await p.goto(url + '?mode=2d');
  await p.keyboard.press('/');
  await input.fill('Иосиф');
  await input.press('Enter');
  assert(await input.isVisible());
  assert.equal(await p.locator('#results .nameEntry:has(b:text-is("Иосиф"))').count(), 4);
  await input.fill('Иосиф');
  await shoot('01-joseph');
  await input.fill('Иосиф муж Марии');
  assert.equal(await q('#results .entry').getAttribute('data-person'), 'joseph_nt');
  await input.fill('Левий');
  await input.press('ArrowDown');
  await shoot('02-levi');
  await input.fill('Лк 3:24');
  await q('#results [data-person=joseph_lk2]').waitFor();
  await input.fill('Иосиф');
  await act('dialog [data-act=close]');
  await act('#chapters [data-act=path]');
  await act('[data-change]');
  await input.fill('Вениамин');
  await act('#results [data-person=benjamin]');
  await input.fill('Иосиф');
  await shoot('03-choose');
  await act('#results [data-to=joseph]');
  assert.equal(await p.locator('.forkChoice').count(), 2);
  await shoot('04-jacob');
  await act('.forkChoice[data-via=rachel]');
  assert.match(await q('.forkCaption').innerText(), /Общая мать/);
  await shoot('05-rachel');
  await act('.forkGo [data-atlas-path]');
  assert.deepEqual(await ids(), ['benjamin', 'rachel']);
  assert.equal(new URL(p.url()).searchParams.get('via'), 'rachel');
  await p.reload();
  await tick();
  assert.deepEqual(await ids(), ['benjamin', 'rachel']);
  await shoot('06-line');
  await act('[data-walk=reverse]');
  assert.deepEqual(await ids(), ['rachel', 'benjamin']);
  await act('header [data-mode="3d"]');
  assert.deepEqual(await ids(), ['rachel', 'benjamin']);
  await shoot('07-tree');
  await act('.passHead h1 button');
  assert.equal(await q('.forkChoice[aria-pressed=true]').getAttribute('data-via'), 'rachel');
  await act('.forkGo [data-atlas-path]');
  await p.goBack();
  await q('.forkChoice[data-via=rachel][aria-pressed=true]').waitFor();
  await act('dialog [data-act=close]');
  await p.goto(url + '?d=time&person=benjamin&pair=joseph');
  await act('[data-x=routes]');
  await act('[data-via=rachel]');
  await act('.forkGo [data-atlas-path]');
  await p.goBack();
  await q('dialog[open] [data-via=rachel][aria-pressed=true]').waitFor();
  await act('dialog [data-act=close]');
  await act('[data-x=pick][data-val=pair]');
  await act('[data-filter=dated]');
  await shoot('08-dated');
  await act('[data-filter=all]');
  await input.fill('Иосиф');
  await act('#results [data-person=joseph_lk2]');
  assert.match(p.url(), /pair=joseph_lk2/);
  await shoot('09-comparison');
  await p.goto(url + '?cluster=atlas&atlasPath=abel,amram&via=unknown');
  assert.equal(new URL(p.url()).searchParams.has('via'), false);
  await act('.passHead h1 button');
  await act('.forkChoice:last-child');
  await shoot('10-many');
  await act('.forkGo [data-atlas-path]');
  assert.equal(new URL(p.url()).searchParams.get('via').split(',').length, 3);
  await p.goto(url + '?d=time&person=benjamin&pair=joseph');
  if (touch) {
    await p.setViewportSize({ width: 320, height: 568 });
    await act('[data-x=routes]');
    await shoot('11-small');
    await p.setViewportSize({ width: 844, height: 390 });
    await shoot('12-wide');
    const box = await q('.forkGo').boundingBox();
    assert(box.y + box.height <= 390);
  }
  assert.deepEqual(errors, []);
  await p.close();
}
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
  });
  try {
    if (['all', 'model'].includes(scope)) await model(b);
    if (scope !== 'model')
      for (const label of scope === 'all' ? Object.keys(devices) : [scope]) await run(b, label);
  } finally {
    await b.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
