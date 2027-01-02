// Optional smoke test and real frames for the assembled, self-contained book.
// Usage: node browser.cjs path/to/GB-Manuscript.html [frames-directory]
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const fs = require('node:fs');
const { join, resolve } = require('node:path');
const assert = require('node:assert/strict');
const [input, out] = process.argv.slice(2);
const url = pathToFileURL(resolve(input));
const medium = process.env.MEDIUM || 'canvas';
const errors = [];
// The same compact family needs to fit before and after orientation changes.
// Exercise the layout directly, separately from the pointer paths below.
async function familyMatrix(p, uri) {
  const sizes = [
    '568x320',
    '634x334',
    '667x375',
    '740x360',
    '740x480',
    '320x540',
    '320x568',
    '320x670',
    '360x705',
    '375x680',
    '375x812',
    '390x844',
    '412x915',
    '540x720',
    '768x1024',
    '810x580',
    '844x390',
    '1024x768',
    '1280x720',
    '1440x900',
    '1920x1080',
  ];
  await p.goto(uri);
  await p.locator('#ink-view').locator('#gpu[data-graphics]').waitFor();
  for (const size of sizes) {
    const [width, height] = size.split('x').map(Number);
    await p.setViewportSize({ width, height });
    const result = await p.evaluate(async () => {
      const root = document.querySelector('#ink-view').shadowRoot;
      const { book, edges } = JSON.parse(document.querySelector('#book').textContent);
      const issues = [];
      const draw = () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
      await document.fonts.ready;
      await draw();
      const families = Object.keys(book).filter(
        (id) => edges.filter((e) => e.kind === 'parent' && e.from === id).length >= 3,
      );
      const intersects = (a, b) =>
        a.right > b.left && a.left < b.right && a.top < b.bottom && a.bottom > b.top;
      for (const id of families) {
        root.querySelector('.node[data-id="' + id + '"]').click();
        await draw();
        const nodes = [...root.querySelectorAll('.node:not([hidden])')];
        const expected = edges
          .filter((e) => e.from === id || e.to === id)
          .map((e) => (e.to === id ? e.from : e.to));
        const shown = nodes.map((n) => n.dataset.id);
        const kin = [...root.querySelectorAll('#story .r[data-id]')].map((n) => n.dataset.id);
        if (!shown.includes(id) || expected.some((k) => !kin.includes(k)))
          issues.push([id, 'missing relative', kin]);
        const card = root.querySelector('#leaf').getBoundingClientRect();
        for (const [i, node] of nodes.entries()) {
          const a = node.getBoundingClientRect();
          const name = node.dataset.id;
          const state = name === id ? 'chosen' : expected.includes(name) ? 'relative' : 'distant';
          if (!node.classList.contains(state)) issues.push([id, name, 'wrong emphasis', state]);
          if (a.x < 0 || a.y < 0 || a.right > innerWidth || a.bottom > innerHeight || intersects(a, card))
            issues.push([id, name, 'obstructed']);
          for (const other of nodes.slice(0, i))
            if (intersects(a, other.getBoundingClientRect())) issues.push([id, name, other.dataset.id]);
          for (const part of node.children) {
            if (!part.offsetWidth) continue;
            const b = part.getBoundingClientRect();
            if (b.x < a.x - 1 || b.right > a.right + 1 || b.y < a.y - 1 || b.bottom > a.bottom + 1)
              issues.push([id, name, 'text']);
          }
        }
      }
      root.querySelector('[data-do="fit"]').click();
      await draw();
      return { count: families.length, issues };
    });
    assert.equal(result.count, 11);
    assert.deepEqual(result.issues, [], size + ': ' + JSON.stringify(result.issues));
    console.log(size, result.count, 'families OK');
  }
}

async function check(p) {
  p.setDefaultTimeout(30000);
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('request', (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url());
  });
  if (process.env.FAMILY_MATRIX === '1') {
    const uri = new URL(url);
    if (medium !== 'auto') uri.searchParams.set('renderer', medium);
    await familyMatrix(p, uri.href);
    assert.deepEqual(errors, []);
    return;
  }
  const sr = p.locator('#ink-view');
  const el = (q) => sr.locator(q).first();
  const click = (key) => el('[data-do="' + key + '"]:visible').click();
  const wait = async () =>
    p.evaluate(async () => {
      await document.fonts.ready;
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    });
  const goto = async (q = '') => {
    const uri = new URL(url);
    uri.search = q;
    if (medium !== 'auto') uri.searchParams.set('renderer', medium);
    await p.goto(uri.href);
    await el('#gpu[data-graphics]').waitFor();
    await wait();
  };
  const shot = async (label) => {
    await wait();
    const v = p.viewportSize();
    if (out) await p.screenshot({ path: join(out, label + '-' + v.width + 'x' + v.height + '.png') });
  };
  const visible = async () =>
    el('#labels').evaluate((c) => [...c.querySelectorAll('button:not([hidden])')].map((n) => n.dataset.id));
  const title = async () => el('#story h2').textContent();
  const xy = async (id) => {
    const rect = await el('.node[data-id="' + id + '"]').boundingBox();
    assert(rect, id + ' is not visible');
    return [rect.x + rect.width / 2, rect.y + rect.height / 2];
  };
  const c = await p.context().newCDPSession(p);
  const sizes = [
    [390, 844],
    [844, 390],
    [320, 568],
    [360, 780],
    [1440, 900],
  ];
  for (const [width, height] of sizes) {
    await p.setViewportSize({ width, height });
    await goto();
    if (await sr.evaluate((e) => e.classList.contains('night'))) await click('theme');
    await shot('opening');
    const engine = await el('#gpu').getAttribute('data-graphics');
    if (medium === 'gl') assert.equal(engine, 'WebGL2');
    if (medium === 'canvas') assert.equal(engine, 'canvas');
    for (const id of ['adam', 'noah', 'abram', 'isaac', 'jacob', 'david', 'jesus']) {
      const [x, y] = await xy(id);
      assert(x > 0 && x < width && y > 0 && y < height, id);
    }
    const fork = await visible();
    for (const id of ['solomon', 'nathan_prince']) {
      assert(fork.includes(id), 'Missing the fork through ' + id + ' at ' + width);
      const role = await el('.node[data-id="' + id + '"] small').textContent();
      assert.match(role, id === 'solomon' ? /^(Матфей|Мф 1)$/ : /^(Лука|Лк 3)$/);
    }
    await click('find');
    const names = await sr.locator('[data-pick]').evaluateAll((list) => list.map((x) => x.dataset.pick));
    const payload = await p.locator('#book').evaluate((el) => JSON.parse(el.textContent));
    assert.deepEqual(names.sort(), Object.keys(payload.book).sort());
    await click('dismiss');
    if (width === 390) {
      const [x, y] = await xy('jacob');
      const touch = (type, d) =>
        c.send('Input.dispatchTouchEvent', {
          type: 'touch' + type,
          touchPoints: d ? [-d, d].map((s, id) => ({ x: x + s, y, id })) : [],
        });
      await touch('Start', 18);
      for (const delta of [23, 31, 37, 44, 55, 61, 74, 78]) {
        await touch('Move', delta);
        await wait();
      }
      await touch('End', 0);
      await wait();
      const [u, v] = await xy('jacob');
      assert(Math.hypot(u - x, v - y) < 1);
      assert(parseInt(await el('#pct').textContent()) > 375);
      assert(await el('#leaf').isHidden());
      await shot('pinch');
      // Selecting the same name at macro scale must preserve scale, the canvas
      // and the spacing along the main line. No secondary family diagram.
      const offset = async () => {
        const a = await xy('jacob'),
          b = await xy('judah');
        return [b[0] - a[0], b[1] - a[1]];
      };
      const before = await offset();
      assert.match(await el('.node[data-id=judah] small').textContent(), /Быт/);
      const surface = await el('#gpu canvas').elementHandle();
      const scale = await el('#pct').textContent();
      await el('.node[data-id=jacob]').tap();
      await wait();
      assert.equal(await el('#pct').textContent(), scale);
      assert(await surface.evaluate((c) => c.isConnected));
      const tapped = await xy('jacob');
      assert(Math.hypot(tapped[0] - u, tapped[1] - v) < 1);
      const after = await offset();
      assert(Math.hypot(after[0] - before[0], after[1] - before[1]) < 2, JSON.stringify([before, after]));
      assert.equal(await el('.node[data-id=judah] small').textContent(), 'Сын Лии');
      assert(await el('.node.relative[data-guide]:visible').isVisible());
      await shot('pinch-selected');
      await click('back');
      await wait();
      const outside = el('.node[data-guide]:visible');
      assert(await outside.isVisible());
      const relative = await outside.getAttribute('data-id');
      const oldScale = await el('#pct').textContent();
      await outside.tap();
      assert.equal(new URL(p.url()).searchParams.get('person'), relative);
      assert(await el('#leaf').isVisible());
      await click('back');
      await wait();
      assert.equal(await el('#pct').textContent(), oldScale);
      assert(await outside.isVisible());
      await click('fit');
    }
    await wait();
    const first = el('[data-gap="0"]');
    if (width >= 360 && width !== 844) assert(await first.isVisible());
    if (await first.isVisible()) {
      await first.click();
      await shot('opened');
      const luke = payload.sequences.find((s) => s.id === 'luke').occurrences;
      const list = luke
        .slice()
        .reverse()
        .slice(0, 10)
        .map((row) => row.sourcePersonId);
      const shown = await visible();
      for (const id of list) assert(shown.includes(id), 'Missing ' + id + ' after opening');
      await click('passage');
      assert.deepEqual(
        await sr.locator('#inside [data-id]').evaluateAll((a) => a.map((e) => e.dataset.id)),
        list,
      );
      await click('dismiss');
      await click('fit');
    }
    await el('.node[data-id=jacob]').tap();
    await shot('jacob');
    const outline = await el('#leaf').evaluate((card) => {
      const css = (q) => getComputedStyle(q);
      return [
        css(card).borderTopWidth,
        css(card).outlineWidth,
        css(card.querySelector('.top')).borderTopWidth,
        css(card.querySelector('#story')).borderBottomWidth,
      ];
    });
    assert.deepEqual(outline, ['1px', '0px', '0px', '0px']);
    const relatives = async () =>
      sr.locator('#story .r[data-id]').evaluateAll((nodes) => nodes.map((n) => n.dataset.id).sort());
    const direct = (id) =>
      payload.edges
        .filter((e) => e.from === id || e.to === id)
        .map((e) => (e.from === id ? e.to : e.from))
        .sort();
    assert.deepEqual(await relatives(), direct('jacob'));
    assert((await visible()).includes('jacob'));
    if (width === 390 || width === 1440) {
      const bright = await el('#labels').evaluate((c) =>
        [...c.querySelectorAll('.relative:not([hidden])')].map((e) => e.dataset.id).sort(),
      );
      assert.deepEqual(bright, direct('jacob'));
      assert(await el('.node.distant:visible').isVisible());
    }
    const rects = await el('#labels').evaluate((c) =>
      [...c.querySelectorAll('button:not([hidden])')].map((n) => {
        const r = n.getBoundingClientRect();
        return { id: n.dataset.id, x: r.left, y: r.top, right: r.right, bottom: r.bottom };
      }),
    );
    for (const [i, r] of rects.entries()) {
      assert(r.x >= 0 && r.y >= 0 && r.right <= width && r.bottom <= height, r.id);
      for (const q of rects.slice(i + 1))
        assert(
          r.right <= q.x || q.right <= r.x || r.bottom <= q.y || q.bottom <= r.y,
          r.id + ' overlaps ' + q.id,
        );
    }
    await click('sons');
    assert.equal(await sr.locator('#inside .mother').count(), 4);
    assert.equal(await sr.locator('#inside .mother [data-id]').count(), 12);
    if (width === 390) {
      await el('#inside .mother summary').click();
      assert.equal(
        await el('#inside .mother details p').textContent(),
        payload.sources.passages['GEN.35.23'][1],
      );
      await shot('mothers');
      await el('#inside .mother [data-id=benjamin]').tap();
      assert.equal(await title(), 'Вениамин');
      await click('back');
      await wait();
      assert.deepEqual(await relatives(), direct('jacob'));
      await click('in');
      await shot('family-zoom');
      assert((await visible()).includes('jacob'));
      await click('in');
      await click('in');
      await shot('family-macro');
      assert((await visible()).includes('jacob'));
    } else await click('dismiss');
    await click('fit');
    await el('.node[data-id=noah]').tap();
    await shot('noah');
    assert.equal(await title(), 'Ной');
    assert.deepEqual(await relatives(), direct('noah'));
    assert((await visible()).includes('noah'));
    if (width <= 740 && height > width)
      assert(
        await el('#story').evaluate(
          (s) => s.querySelector('h3').getBoundingClientRect().top >= s.getBoundingClientRect().bottom - 1,
        ),
        'Heading clipped under the summary at ' + width,
      );
    await click('family');
    assert(
      await el('#story').evaluate((s) => {
        const h = s.querySelector('h3').getBoundingClientRect();
        const view = s.getBoundingClientRect();
        return h.top >= view.top && h.bottom <= view.bottom;
      }),
    );
    await el('#story .r[data-id=ham]').click();
    assert.equal(await title(), 'Хам');
    await click('back');
    assert.equal(await title(), 'Ной');
    await click('fit');
    if (width === 320 || width === 360) {
      await click('find');
      await el('[data-pick=shem]').tap();
      await wait();
      assert.deepEqual(await relatives(), direct('shem'));
      await click('fit');
    }
    await click('theme');
    await shot('evening');
    await click('branches');
    await el('#inside [data-id=david]').click();
    await shot('fork');
    assert.equal(await title(), 'Давид');
    assert((await visible()).includes('solomon'));
    assert((await visible()).includes('nathan_prince'));
    console.log(width, height, engine, 'OK');
  }
  await click('two');
  assert(await sr.isHidden());
  await p.locator('#modes [data-mode="3d"]').click();
  assert.equal(await title(), 'Давид');
  await p.goBack();
  assert(await sr.isHidden());
  await p.goBack();
  assert.equal(await title(), 'Давид');
  await click('lines');
  await el('#inside [data-span="5"]').click();
  await click('next');
  await shot('nathan');
  assert.equal(new URL(p.url()).searchParams.get('person'), 'nathan_prince');
  await click('allPath');
  await click('resume');
  assert.equal(new URL(p.url()).searchParams.get('person'), 'nathan_prince');
  await click('route');
  await el('[data-pick="joseph"]').click();
  await el('[data-pick="benjamin"]').click();
  await click('next');
  assert.equal(await title(), 'Рахиль');
  await click('allPath');
  await shot('kin');
  await click('resume');
  assert.equal(await title(), 'Рахиль');
  await click('fit');
  await p.keyboard.press('/');
  await el('#find').fill('вен');
  await p.keyboard.press('Enter');
  assert.equal(await title(), 'Вениамин');
  await goto('?mode=manuscript&person=jesus');
  assert.match(await el('#story').textContent(), /Законный отец/);
  await goto('?mode=manuscript&person=mary');
  assert.match(await el('#story').textContent(), /Толкование/);
  await goto('?mode=manuscript&span=2');
  await click('passage');
  assert.equal(await sr.locator('#inside [data-id]').count(), 12);
  await goto('?mode=manuscript&person=jacob');
  await wait();
  assert((await visible()).includes('jacob'));
  await click('two');
  await p.locator('#folio .brand').first().click();
  await wait();
  assert(await sr.isVisible());
  assert.equal(await el('#pct').textContent(), '100%');
  await goto('?preview=1#embedded');
  assert(await sr.isVisible());
  await goto('?mode=manuscript&person=jacob');
  await wait();
  // A lost graphics device must restore the drawing, not only the labels.
  if (medium === 'gl') {
    const loss = await el('#gpu canvas').evaluate((c) => {
      const ext = c.getContext('webgl2')?.getExtension('WEBGL_lose_context');
      ext?.loseContext();
      return !!ext;
    });
    if (loss) {
      await el('#gpu[data-graphics=canvas]').waitFor();
      await wait();
      assert((await visible()).includes('jacob'));
      await shot('recovered');
    }
  }
  assert.deepEqual(errors, []);
}
(async () => {
  const args = JSON.parse(process.env.CHROMIUM_FLAGS || '[]');
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args });
  if (out) fs.mkdirSync(out, { recursive: true });
  try {
    await check(await b.newPage({ hasTouch: true, colorScheme: 'light', reducedMotion: 'reduce' }));
  } finally {
    await b.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
