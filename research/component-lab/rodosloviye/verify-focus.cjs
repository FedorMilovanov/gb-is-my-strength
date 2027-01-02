/** The same public gestures and diagram in 2D and 3D. No application hooks or network. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { mkdirSync } = require('node:fs');
const { resolve, join } = require('node:path');
const { pathToFileURL } = require('node:url');
const [, , file, dest, scope = 'all'] = process.argv;
const sizes = {
  phone: [390, 844, 'dark'],
  mobile: [390, 844, 'light'],
  night: [1440, 950, 'dark'],
  day: [1440, 950, 'light'],
  compact: [320, 568, 'light'],
  landscape: [844, 390, 'dark'],
};
assert(
  file && dest && (scope === 'all' || Object.hasOwn(sizes, scope)),
  'node verify-focus.cjs <html> <folder> [all|day|night|mobile|phone|compact|landscape]',
);
const url = pathToFileURL(resolve(file)).href;
const part = process.env.FOCUS_PART || 'all';
assert(['all', 'family', 'tree', 'overview', 'filters'].includes(part));
mkdirSync(dest, { recursive: true });
async function check(browser, device) {
  const [width, height, colorScheme] = sizes[device];
  const touch = width < 960;
  const p = await browser.newPage({
    viewport: { width, height },
    colorScheme,
    hasTouch: touch,
    isMobile: touch,
    reducedMotion: 'reduce',
  });
  const errors = [];
  p.setDefaultTimeout(75000);
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 180));
  });
  p.on('request', (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url());
  });
  const tick = () =>
    p.evaluate(() =>
      document.fonts.ready.then(
        () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
      ),
    );
  const visit = async (q) => {
    await p.goto(url + '?' + q);
    await tick();
    assert.deepEqual(errors, []);
  };
  const shoot = async (key) => {
    await tick();
    assert.deepEqual(errors, []);
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    const clipped = await p.locator('#legend .familyStats:visible').evaluateAll((buttons) =>
      buttons.some((button) => button.scrollWidth > button.clientWidth + 1),
    );
    assert(!clipped, device + ' · clipped comparison button');
    if (await p.evaluate(() => Boolean(scene))) {
      const result = await p.evaluate(() => {
        const gl = stage.querySelector('canvas').getContext('webgl2');
        return gl ? gl.getError() : null;
      });
      assert.equal(result, process.env.FOCUS_CANVAS ? null : 0);
    }
    await p.screenshot({ path: join(dest, device + '-' + key + '.png') });
    console.log(device, key);
  };
  const cdp = touch ? await p.context().newCDPSession(p) : null;
  const send = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  const family = async (mode, id) => {
    await visit('mode=' + mode + '&person=' + id);
    if (id === 'jacob' && mode === '3d') {
      if (device === 'phone' || device === 'mobile')
        assert.match(await p.locator('.familyLinks .kinKey').innerText(), /на дереве/);
      await shoot('90-card');
    }
    const button = p.locator('.familyView');
    if (touch) await button.tap();
    else await button.click();
    await tick();
    assert.equal(await p.evaluate(() => fullFamily), id);
  };
  const inspect = async (id, roles, key) => {
    const target = p.locator('#stage [data-person="' + id + '"]:visible').first();
    const previous = p.url();
    const rect = await target.boundingBox();
    assert(rect, id + ' must be in view');
    if (touch) await send('touchStart', { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 });
    else if (key === '83-law') await target.hover();
    else await target.focus();
    const el = p.locator('#kinPreview');
    await el.waitFor({ timeout: 15000 });
    assert.equal(await el.getAttribute('data-peer'), id);
    if (await el.evaluate((panel) => panel.classList.contains('narrow'))) {
      const covered = await el.evaluate((panel) => panel.classList.contains('below') ? '#lens' : '#mast');
      assert(await p.locator(covered).isHidden(), 'covered controls must be inaccessible');
    }
    assert.deepEqual(await el.locator('span').allTextContents(), roles);
    const assessment = await p.evaluate((id) => {
      const e = index.get(view.id).find((s) => s.id === id && !conflict(s.e)).e;
      return [e.evidence.refs[0], status(e)].filter(Boolean).join(' · ');
    }, id);
    assert.equal(await el.locator('small').innerText(), assessment);
    const r = await el.boundingBox();
    assert(r.x >= 0 && r.y >= 0 && r.y + r.height <= height && r.x + r.width <= width);
    assert(r.y >= rect.y + rect.height || r.y + r.height <= rect.y, 'overlay covers ' + id);
    if (key === '80-chart') {
      const trace = p.locator('#stage .kinStroke.kinPeer');
      assert.equal(await trace.getAttribute('data-kin-trace'), id);
      assert(await trace.isVisible());
    }
    await shoot(key);
    if (touch) await send('touchEnd');
    else await p.keyboard.press('Escape');
    await tick();
    assert.equal(await el.count(), 0);
    assert.equal(p.url(), previous);
    return target;
  };
  if (part === 'family' || part === 'all') {
    await family('2d', 'jacob');
    await inspect('benjamin', ['Отец', 'Сын'], '80-chart');
    await family('3d', 'jacob');
    const traces = await p.evaluate(() => {
      const mesh = getTessellatedCached(view.id, view.cam);
      return ['benjamin', 'levi', 'judah', 'rachel'].map((name) => {
        const ranges = mesh.traces.get(name);
        return ranges && ranges.every((n, i) => !i || n >= ranges[i - 1]) ? ranges.length : 0;
      });
    });
    assert.deepEqual(traces, [4, 6, 6, 2]);
    if (device !== 'landscape') await inspect('judah', ['Отец', 'Сын'], '89-graft');
    const son = await inspect('benjamin', ['Отец', 'Сын'], '81-family');
    if (touch) await son.tap();
    else await son.click();
    await tick();
    assert.equal(await p.evaluate(() => view.id), 'benjamin');
    await inspect('rachel', ['Мать', 'Сын'], '82-mother');
    await family('3d', 'jesus');
    await inspect('joseph_nt', ['Законный отец', 'Сын по закону'], '83-law');
  }
  const regular = device !== 'compact' && device !== 'landscape';
  if (regular && ['all', 'tree', 'overview'].includes(part)) {
    await visit('mode=3d');
    await shoot('84-front');
    await p.evaluate(() => {
      Object.assign(view.cam, { yaw: 1.43, tilt: 0.17, z: 1, x: 0, y: 0 });
      scene.renderNow();
    });
    await shoot('85-side');
    const before = await p.evaluate(() => scene.point('david'));
    if (touch) {
      const spread = (d) => [
        { x: before.x - d, y: before.y },
        { x: before.x + d, y: before.y },
      ];
      await send('touchStart', ...spread(26));
      await send('touchMove', ...spread(43));
      await send('touchEnd');
    } else
      await p.evaluate(({ x, y }) => {
        stage.dispatchEvent(
          new WheelEvent('wheel', {
            clientX: x,
            clientY: y,
            deltaY: -142,
            bubbles: true,
            cancelable: true,
          }),
        );
      }, before);
    await tick();
    const [after, scale] = await p.evaluate(() => [scene.point('david'), view.cam.z]);
    assert(
      scale > 1.12 && Math.hypot(before.x - after.x, before.y - after.y) < 1.5,
      JSON.stringify({ before, after, scale }),
    );
    await shoot('86-anchor');
  }
  if (regular && ['all', 'tree', 'filters'].includes(part)) {
    for (const layer of ['highlight=women', 'am=2125']) {
      await visit('mode=3d&' + layer);
      const hits = await p.evaluate(() => {
        const r = stage.getBoundingClientRect();
        const allowed = view.cam.women
          ? people.filter((p) => p.gender === 'f').map((p) => p.id)
          : explore.lives(view.cam.am);
        const points = people.map((p) => scene.point(p.id)).filter(Boolean);
        const picks = points.map((p) => scene.pick(p.x - r.left, p.y - r.top)).filter(Boolean);
        return { count: picks.length, bad: picks.filter((id) => !allowed.includes(id)) };
      });
      assert(hits.count);
      assert.deepEqual(hits.bad, []);
      await shoot(layer.startsWith('am') ? '88-years' : '87-women');
    }
  }
  assert.deepEqual(errors, []);
  await p.close();
}
(async () => {
  const browser = await chromium.launch({
    ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
    args: process.env.FOCUS_CANVAS
      ? ['--disable-webgl', '--disable-gpu']
      : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
  });
  try {
    for (const device of scope === 'all' ? Object.keys(sizes) : [scope]) await check(browser, device);
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
