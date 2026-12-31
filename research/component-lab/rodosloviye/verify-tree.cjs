/** Regression and review frames for the freestanding tree, served from the portable build. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { mkdirSync } = require('node:fs');
const { resolve, join } = require('node:path');
const { pathToFileURL } = require('node:url');
const [, , input, out, scope = 'all'] = process.argv;
assert(input && out, 'node verify-tree.cjs <html> <directory> [all|day|night|mobile|phone|fallback]');
mkdirSync(out, { recursive: true });
const source = pathToFileURL(resolve(input)).href;
const cases = [
  ['phone', 390, 844, 'dark'],
  ['night', 1440, 950, 'dark'],
  ['day', 1440, 950, 'light'],
  ['mobile', 390, 844, 'light'],
  ['fallback', 390, 844, 'light'],
];
async function check(browser, [label, width, height, colorScheme]) {
  const phone = width < 780,
    errors = [];
  const page = await browser.newPage({
    viewport: { width, height },
    colorScheme,
    hasTouch: phone,
    isMobile: phone,
    reducedMotion: 'reduce',
  });
  page.setDefaultTimeout(60000);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 200));
  });
  const tick = () =>
    page.evaluate(() =>
      document.fonts.ready.then(
        () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
      ),
    );
  const shoot = async (name) => {
    await tick();
    await page.screenshot({ path: join(out, label + '-' + name + '.png') });
    console.log(label, name);
  };
  const view = async (yaw = 0, tilt = 0.1, z = 1, center = 0) => {
    await page.evaluate(
      ([yaw, tilt, z, center]) => {
        const h = stage.clientHeight,
          w = stage.clientWidth;
        const panel = stage.querySelector('.exhibit');
        const reserved = panel?.offsetWidth ? panel.offsetWidth + w * 0.04 : 0;
        const scale = Math.min((w - reserved) / 11.15, h / 8.31) * z;
        Object.assign(view.cam, {
          yaw,
          tilt,
          z,
          x: 0,
          y: center * scale * computeTinyStretch(w < 620, h, null, 0),
        });
        scene.renderNow();
      },
      [yaw, tilt, z, center],
    );
    await tick();
  };
  const joint = (id) => page.locator('.joint[data-person="' + id + '"]');
  const base = async (type) => {
    await page.locator('#stage canvas[data-base="' + type + '"]').waitFor();
    await tick();
  };
  await page.goto(source + '?mode=3d');
  await base(phone ? 'turntable' : 'valley');
  const checkMesh = async () => {
    const state = await page.evaluate(() => {
      const m = getTessellatedCached(null, view.cam);
      const summit = m.model.points.find((v) => v.name === 'jesus');
      const samePoint = (v, i) => v === summit.p[i];
      const gl = stage.querySelector('canvas').getContext('webgl2');
      const s = {
        total: m.model.points.length,
        trace: m.traces.size,
        diadem: m.crownCount,
        lists: m.traces.get('jesus')?.length,
        crownAtJoint: m.crownInst.slice(0, 3).every((v, i) => Math.abs(v - summit.p[i]) < 1e-5),
        bulbs: m.sphereCount,
        leaves: m.leafCount,
        stones: m.model.stones.length,
        petals: m.model.blossoms.filter((b) => b.p.every(samePoint)).length,
        finite: m.verts.every(Number.isFinite) && m.indices.every((i) => i < m.verts.length / 9),
        error: gl ? gl.getError() : null,
      };
      return s;
    });
    assert([154, 155].includes(state.total));
    assert.equal(state.trace, state.total);
    assert.equal(state.diadem, 1);
    assert.equal(state.bulbs, state.total - 1);
    assert.equal(state.petals, 0);
    assert.equal(state.lists, 4);
    assert(state.crownAtJoint && state.finite);
    assert.equal(state.stones > 0, !phone);
    assert.equal(state.error, scope === 'fallback' ? null : 0);
    return state;
  };
  assert((await checkMesh()).leaves > 0);
  assert(await joint('jesus').isVisible());
  await shoot('15-tree');
  if (phone) {
    const session = await page.context().newCDPSession(page);
    for (const [id, file] of [
      ['jacob', '40-light'],
      ['jesus', '41-lists'],
      ['noah', '70-pending'],
    ]) {
      const { x, y, width, height } = await joint(id).boundingBox();
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: x + width / 2, y: y + height / 2 }],
      });
      await page.locator('.tracing[data-person="' + id + '"]').waitFor();
      const preview = page.locator('#mast .parentPeek');
      await preview.waitFor();
      const names = await preview.innerText();
      if (id === 'jesus') assert.match(names, /Законный отец\s*Иосиф/i);
      if (id === 'jacob') assert.match(names, /Исаак[\s\S]*Ревекка/);
      if (id === 'noah') assert.match(names, /На сверке/i);
      await shoot(file);
      await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await tick();
      assert.equal(await page.locator('.tracing').count(), 0);
      assert(await preview.isHidden());
      assert.equal(new URL(page.url()).search, '?mode=3d');
    }
  } else {
    await joint('japheth').hover();
    await page.locator('.tracing[data-person="japheth"]').waitFor();
    await shoot('40-light');
    await page.mouse.move(0, 0);
    await joint('jesus').focus();
    await page.locator('.tracing[data-person="jesus"]').waitFor();
    assert.match(await page.locator('#mast .parentPeek').innerText(), /Иосиф[\s\S]*Мария/);
    await shoot('41-lists');
    await joint('jesus').blur();
  }
  await view(0.28, 0.11, phone ? 1.86 : 2.28, phone ? 2.12 : 2.34);
  await shoot('42-crown');
  await view(0.26, 0.19, phone ? 1.83 : 2.18, phone ? -2.39 : -2.57);
  await shoot('43-base');
  await view(1.43, 0.17);
  await shoot('44-side');
  await view();
  await page.locator('.leaves').click();
  await page.mouse.move(0, 0);
  await tick();
  assert.equal((await checkMesh()).leaves, 0);
  await shoot('45-bare');
  await page.locator('.leaves').click();
  await tick();
  await page.locator('#legend [data-space="1"]').click();
  await tick();
  await shoot('46-gospels');
  await page.goto(source + '?mode=3d');
  await base(phone ? 'turntable' : 'valley');
  if (phone) {
    await page.setViewportSize({ width: 844, height: 390 });
    await tick();
    await base('turntable');
    await shoot('47-horizontal');
    await page.setViewportSize({ width: 320, height: 640 });
    await tick();
    await shoot('48-small');
    assert(await joint('jesus').isVisible(), 'Keep the name by the crown at 320px');
    assert(await joint('jacob').isVisible());
    for (const style of ['valley', 'turntable']) {
      await page.locator('header [data-act="info"]').tap();
      await page.locator('dialog [data-act="base-toggle"]').tap();
      await base(style);
    }
    await joint('jacob').tap();
    await page.locator('#reader[data-name=jacob]').waitFor();
    await page.setViewportSize({ width: 320, height: 568 });
    const family = page.locator('#reader .familyLinks');
    const goKin = async (id) => {
      await family.locator('[data-person="' + id + '"]').tap();
      await page.locator('#reader[data-name="' + id + '"]').waitFor();
      assert.equal(await page.locator('#reader').evaluate((el) => el.scrollTop), 0);
    };
    await goKin('isaac');
    await goKin('jacob');
    await family.locator('summary').tap();
    await tick();
    const children = family.locator('details button');
    assert.equal(await children.count(), 12);
    assert.equal(await children.first().getAttribute('data-person'), 'reuben');
    const top = await children.first().boundingBox(),
      area = await page.locator('#reader').boundingBox();
    assert(top.y >= area.y && top.y + top.height <= area.y + area.height);
    await shoot('49-sons');
    await goKin('benjamin');
    await page.setViewportSize({ width: 844, height: 390 });
    await page.locator('.kinHeader [data-act="back"]').tap();
    await page.locator('#reader[data-name=jacob] .returnKin').waitFor();
    await tick();
    assert.equal(await page.evaluate(() => document.activeElement.dataset.person), 'benjamin');
    const last = await children.last().boundingBox(),
      head = await page.locator('.kinHeader').boundingBox();
    assert(
      last.y >= head.y + head.height - 1 &&
        last.y + last.height <= (await page.locator('#reader').boundingBox()).height + head.y + 1,
    );
    await shoot('50-return');
    await page.setViewportSize({ width: 320, height: 568 });
    await tick();
    await family.locator('summary').evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await family.locator('summary').tap();
    await tick();
    await page.locator('.expandBtn').tap();
    await goKin('rachel');
    await page.locator('.kinHome').tap();
    await page.locator('#reader').waitFor({ state: 'hidden' });
  } else {
    await page.setViewportSize({ width: 390, height: 844 });
    await base('turntable');
    await page.setViewportSize({ width, height });
    await base('valley');
    await joint('jacob').click();
    await page.locator('#reader[data-name=jacob]').waitFor();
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
  try {
    const active = cases.filter(([n]) => n === scope || (scope === 'all' && n !== 'fallback'));
    assert(active.length);
    for (const test of active) await check(browser, test);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
