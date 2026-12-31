/** Check every pair of real paths, then follow both branches with browser controls. */
const { chromium } = require('playwright');
const { mkdirSync } = require('node:fs');
const { resolve, join } = require('node:path');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const [, , input, out, scope = 'all'] = process.argv;
assert(input && out, 'node verify-weave.cjs <html> <folder> [all|mobile|phone|day|night|model]');
const url = pathToFileURL(resolve(input)).href;
mkdirSync(out, { recursive: true });
async function model(browser) {
  const p = await browser.newPage();
  await p.goto(url + '?mode=2d');
  const stats = await p.evaluate(() => {
    let pairs = 0,
      comparisons = 0,
      longest = 0;
    for (const { id: a } of people)
      for (const { id: b } of people)
        if (a < b) {
          const paths = kinshipOptions(a, b);
          if (paths.length < 2) continue;
          pairs++;
          for (const [j, first] of paths.entries()) {
            if (weaveOther(paths, first, 0) === first) throw Error('same path');
            if (!readCompanion([a, b], first.key, paths[(j + 1) % paths.length].key || 'first'))
              throw Error('rejected key');
            for (const second of paths.slice(j + 1)) {
              comparisons++;
              let next = 0;
              for (const { left, right, shared } of weaveSpans(first.steps, second.steps)) {
                if (
                  left !== next ||
                  right <= left ||
                  first.steps[right - 1].id !== second.steps[right - 1].id
                )
                  throw Error('broken span');
                if (!shared) longest = Math.max(longest, right - left);
                for (let k = left; k < right; k++) {
                  const x = first.steps[k],
                    y = second.steps[k];
                  if (
                    shared !== (x.e === y.e) ||
                    (!shared && k < right - 1 && x.id === y.id) ||
                    conflict(x.e) ||
                    conflict(y.e)
                  )
                    throw Error(a + '/' + b);
                }
                next = right;
              }
              if (next !== first.steps.length) throw Error('short path');
            }
          }
        }
    return { people: people.length, pairs, comparisons, longest };
  });
  console.log(stats);
  assert.equal(stats.pairs, stats.people === 155 ? 6596 : 6570);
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
  p.setDefaultTimeout(90000);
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
        [
          document.documentElement,
          ...document.querySelectorAll(
            'dialog[open],.weave,.weaveRoute,.weaveEvidence,.passage,.weaveTabs,.passKey,.twinFlow,.twinLinks',
          ),
        ].every((el) => el.scrollWidth <= el.clientWidth + 1),
      ),
      name,
    );
    await p.screenshot({ path: join(out, label + '-' + name + '.png') });
    console.log(label, name, new URL(p.url()).search);
  };
  const ids = () =>
    p.locator('.passPair [data-person]').evaluateAll((xs) => xs.map((el) => el.dataset.person));
  const jump = q('.weaveNav select'),
    base = q('.weave'),
    along = q('[data-track=b]');
  const names = () =>
    p.locator('.weaveEvidence [data-person]').evaluateAll((list) => list.map((x) => x.dataset.person));
  const open = async (pair, n = 1) => {
    await p.goto(url + '?cluster=atlas&atlasPath=' + pair + '&pathStep=' + n);
    await act('.passHead h1 button');
  };
  const nav = async (i) => {
    await jump.selectOption(String(i));
    await tick();
  };
  const param = (k) => new URL(p.url()).searchParams.get(k);
  await p.goto(url + '?cluster=atlas&atlasPath=benjamin,joseph&along=first&track=b');
  assert.equal(param('along'), null);
  assert.equal(param('track'), null);
  await open('abram,jesus');
  assert.equal(await p.locator('.comparePaths').count(), 0);
  await open('benjamin,joseph');
  await shoot('04-jacob');
  await act('.comparePaths');
  assert.deepEqual(await names(), ['benjamin', 'jacob', 'benjamin', 'rachel']);
  assert.equal(await base.locator('.edgeReading').count(), 1);
  assert.match(await base.innerText(), /Быт 35:16/);
  assert.equal(await q('.weaveEvidence > span').evaluate((el) => getComputedStyle(el).display), 'block');
  await shoot('05-parents');
  await act('.weave [data-shift="1"]');
  assert.deepEqual(await names(), ['jacob', 'joseph', 'rachel', 'joseph']);
  await act('.weave .edgeReading summary');
  assert.match(await base.innerText(), /Быт 30:22/);
  await shoot('06-verse');
  await act('.weaveEvidence [data-person=rachel]');
  await q('#reader[data-name=rachel]').waitFor();
  await p.goBack();
  await base.waitFor();
  assert.equal(await jump.inputValue(), '1');
  assert.equal(await base.locator('.edgeReading[open]').count(), 1);
  await act('.weave .edgeReading summary');
  await act('[data-flip]');
  assert.equal(await jump.inputValue(), '0');
  assert.deepEqual(await names(), ['joseph', 'jacob', 'joseph', 'rachel']);
  await act('.weaveBack');
  await act('.forkEnds button');
  await act('.comparePaths');
  await nav(0);
  await act('.weave [data-atlas-path]');
  assert.deepEqual(await ids(), ['benjamin', 'jacob']);
  await act('.twinLinks [data-lane=b][data-segment="0"]');
  assert.equal(await q('.twinLinks [aria-current=step]').getAttribute('data-lane'), 'b');
  assert.deepEqual(await ids(), ['benjamin', 'rachel']);
  assert.equal(param('along'), 'first');
  assert.equal(param('track'), 'b');
  await shoot('07-line');
  await act('[data-walk=reverse]');
  assert.deepEqual(await ids(), ['rachel', 'benjamin']);
  await act('[data-walk=reverse]');
  await p.goBack();
  await base.waitFor();
  await act('.weave [data-tree-path]');
  assert.equal(param('pathView'), 'tree');
  assert.equal(await p.locator('[data-alt-link]').count(), 2);
  assert.equal(await p.locator('.joint[data-person=rachel]:visible').count(), 1);
  await shoot('08-tree');
  const angle = await p.evaluate(() => view.cam.yaw);
  await act('[data-track=b]');
  assert.equal(await p.evaluate(() => view.cam.yaw), angle);
  assert.deepEqual(await ids(), ['benjamin', 'rachel']);
  assert(
    await p
      .locator('.joint.pathName:visible,.joint.routeEnd:visible')
      .evaluateAll(
        (nodes) => nodes.length >= 2 && nodes.every((n) => getComputedStyle(n).transitionDuration === '0s'),
      ),
  );
  await shoot('09-rachel');
  await act('.framePath');
  assert.equal(await p.locator('[data-alt-link]').count(), 0);
  await act('.passHead h1 button');
  await act('.weaveBack');
  assert.equal(await q('.forkChoice[aria-pressed=true]').getAttribute('data-via'), 'rachel');
  await act('dialog [data-act=close]');
  await open('abram,laban');
  await shoot('03-laban');
  await act('.comparePaths');
  await shoot('10-spouses');
  await open('jesus,joseph_lk');
  await act('.comparePaths');
  assert.match(await base.innerText(), /Законный отец/);
  await shoot('11-gospel');
  await nav(1);
  assert.match(await base.innerText(), /Толкование/i);
  await shoot('12-reading');
  await act('.weave [data-atlas-path]');
  assert.equal(await p.locator('.twinLinks').count(), 35);
  assert.equal(await p.locator('.twinNames button').count(), 70);
  await shoot('15-lists');
  await open('abel,amram');
  await shoot('01-eight');
  await act('.comparePaths');
  assert.equal(await p.locator('.weaveFork').count(), 3);
  assert.equal(await p.locator('.weaveCommon').count(), 2);
  await shoot('13-split');
  await act('.weaveCommon');
  assert.equal(await jump.inputValue(), '2');
  assert.equal((await names()).length, 2);
  await act('.weaveFork[data-span="19"]');
  assert.equal(await jump.inputValue(), '19');
  assert.deepEqual(await names(), ['terah', 'abram', 'terah', 'sarah']);
  await shoot('14-branch');
  await q('.weaveRoute:nth-child(2) select').selectOption('adam,sarah,kohath');
  assert.equal(await p.locator('.weaveFork').count(), 2);
  assert.equal(await jump.inputValue(), '19');
  await q('.weaveRoute:nth-child(2) select').selectOption('eve,sarah,kohath');
  if (touch) {
    await p.setViewportSize({ width: 320, height: 568 });
    await act('.weaveFork[data-span="19"]');
    await shoot('16-mini');
    await p.setViewportSize({ width: 844, height: 390 });
    await p.evaluate(() => (dialog.scrollTop = 0));
    await shoot('17-rotated');
    await p.setViewportSize({ width, height });
  }
  await act('.weave [data-tree-path]');
  await q('.routeTrace').waitFor({ state: 'attached' });
  assert.equal(param('pathStep'), '20');
  assert.equal(await p.locator('[data-alt-link]').count(), 6);
  assert.deepEqual(await ids(), ['terah', 'abram']);
  await shoot('18-both');
  const point = await p.evaluate(() => {
    const rect = stage.getBoundingClientRect();
    for (const node of stage.querySelectorAll('[data-alt-link]')) {
      const path = node.firstElementChild,
        k = +node.dataset.altLink;
      for (const f of [0.5, 0.3, 0.7, 0.15, 0.85]) {
        const v = path.getPointAtLength(f * path.getTotalLength());
        const x = rect.left + v.x,
          y = rect.top + v.y;
        if (document.elementFromPoint(x, y) !== stage) continue;
        if (
          [Math.floor, Math.round, Math.ceil].every((round) => {
            const hit = scene.pickRoute(round(x) - rect.left, round(y) - rect.top);
            return hit?.other && hit.index === k;
          })
        )
          return { x, y, k };
      }
    }
  });
  assert(point, 'no exposed comparison curve');
  if (touch) await p.touchscreen.tap(point.x, point.y);
  else await p.mouse.click(point.x, point.y);
  await tick();
  assert.equal(param('track'), 'b');
  assert.equal(await q('.stepMenu select').inputValue(), String(point.k));
  await q('.stepMenu select').selectOption('19');
  assert.deepEqual(await ids(), ['terah', 'sarah']);
  await act('[data-act=right]');
  await shoot('19-swap');
  const download = p.waitForEvent('download');
  await act('[data-act=export-png]');
  const file = await download;
  await file.saveAs(join(out, label + '-20-export.png'));
  await p.reload();
  await tick();
  assert.deepEqual(await ids(), ['terah', 'sarah']);
  assert.equal(await along.getAttribute('aria-pressed'), 'true');
  assert.equal(await p.locator('[data-alt-link]').count(), 6);
  await shoot('21-reload');
  await act('header [data-mode="2d"]');
  await shoot('12-twenty');
  assert.equal(await p.locator('.twinLinks button').count(), 31);
  assert.equal(await p.locator('.twinNames button').count(), 29);
  await act('.passHead h1 button');
  await act('.weave [data-atlas-path]');
  assert.equal(param('track'), 'b');
  assert.deepEqual(await ids(), ['terah', 'sarah']);
  await act('[data-track=a]');
  assert.deepEqual(await ids(), ['terah', 'abram']);
  await act('.passHead h1 button');
  assert.equal(await jump.inputValue(), '19');
  await act('.weaveBack');
  await act('.forkGo [data-atlas-path]');
  assert.equal(param('along'), null);
  assert.equal(param('track'), null);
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
