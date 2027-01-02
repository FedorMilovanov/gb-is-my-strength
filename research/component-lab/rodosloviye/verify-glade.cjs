/** Complement verify-tree with the family, route and context restoration journeys. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { mkdirSync } = require('node:fs');
const { resolve, join } = require('node:path');
const { pathToFileURL } = require('node:url');
const [, , file, destination, scope = 'all'] = process.argv;
const sizes = {
  day: [1440, 950, 'light'],
  night: [1440, 950, 'dark'],
  phone: [390, 844, 'dark'],
  mobile: [390, 844, 'light'],
};
assert(
  file && destination && (scope === 'all' || Object.hasOwn(sizes, scope)),
  'node verify-glade.cjs <html> <folder> [all|day|night|mobile|phone]',
);
const url = pathToFileURL(resolve(file)).href;
mkdirSync(destination, { recursive: true });
async function check(browser, device) {
  const [width, height, colorScheme] = sizes[device],
    touch = width < 600;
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
    if (m.type() === 'error') errors.push(m.text().slice(0, 200));
  });
  p.on('request', (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url());
  });
  // Observe real offscreen draws, without wrapping or replacing any app function.
  await p.addInitScript(() => {
    const api = WebGL2RenderingContext.prototype;
    const counts = new WeakMap();
    window.depthDraws = (gl) => counts.get(gl) || 0;
    for (const name of ['drawElements', 'drawElementsInstanced']) {
      const original = api[name];
      api[name] = function (...args) {
        if (this.getParameter(this.DRAW_FRAMEBUFFER_BINDING)) counts.set(this, window.depthDraws(this) + 1);
        return original.apply(this, args);
      };
    }
  });
  const ready = () =>
    p.evaluate(() =>
      document.fonts.ready.then(
        () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
      ),
    );
  const visit = async (q) => {
    await p.goto(url + '?' + q);
    await ready();
    assert.deepEqual(errors, []);
  };
  const act = async (sel) => {
    if (touch) await p.locator(sel).first().tap();
    else await p.locator(sel).first().click();
    await ready();
  };
  const shoot = async (name) => {
    await p.mouse.move(0, 0);
    await ready();
    assert.deepEqual(errors, []);
    const stats = await p.evaluate(() => {
      const gl = stage.querySelector('canvas[data-base]')?.getContext('webgl2');
      return { overflow: document.documentElement.scrollWidth > innerWidth + 1, error: gl?.getError() ?? 0 };
    });
    assert.deepEqual(stats, { overflow: false, error: 0 }, name);
    await p.screenshot({ path: join(destination, device + '-' + name + '.png') });
    console.log(device, name);
  };
  const labels = async (count) => {
    const problems = await p.evaluate((count) => {
      const failures = [],
        visible = [...stage.querySelectorAll('.joint:not([hidden])')];
      const rects = visible.map((n) => n.getBoundingClientRect());
      if (visible.length !== count) failures.push(visible.map((n) => n.dataset.person));
      for (const [j, a] of rects.entries())
        for (const [k, b] of rects.entries()) {
          if (j < k && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top)
            failures.push([visible[j].dataset.person, visible[k].dataset.person]);
        }
      return failures;
    }, count);
    assert.deepEqual(problems, []);
  };
  async function checkFamily(id) {
    await p.locator('#reader[data-name="' + id + '"]').waitFor();
    assert.equal(await p.locator('.joint.chosen').getAttribute('data-person'), id);
    const wrong = await p.evaluate((id) => {
      const errors = [];
      for (const n of stage.querySelectorAll('.joint:not(.chosen)')) {
        const name = n.dataset.person;
        const edge = index.get(id).find((t) => t.id === name && !conflict(t.e))?.e;
        const text = n.getAttribute('aria-label');
        if (
          !edge ||
          !text.includes(label(edge, name)) ||
          !text.includes(status(edge)) ||
          n.classList.contains('unreviewed') !== (!verified(edge) || interpretation(edge))
        )
          errors.push(name);
      }
      return errors;
    }, id);
    assert.deepEqual(wrong, []);
  }
  await visit('mode=3d&person=jacob');
  await checkFamily('jacob');
  await shoot('51-jacob');
  await act('.familyView');
  await labels(17);
  await shoot('58-entire');
  if (touch) {
    await p.setViewportSize({ width: 320, height: 568 });
    await ready();
    await labels(17);
    await shoot('62-compact');
    await p.setViewportSize({ width, height });
    await ready();
  }
  await act('.joint[data-person=benjamin]');
  if (await p.locator('#reader').isHidden()) await act('.familyView');
  await checkFamily('benjamin');
  assert.match(await p.locator('.joint[data-person=jacob]').getAttribute('aria-label'), /Отец/);
  assert.match(await p.locator('.joint[data-person=rachel]').getAttribute('aria-label'), /Мать/);
  assert.equal(
    await p.evaluate(() => groveCached('benjamin', 0, '').model.limbs.some((t) => t.mat === 1)),
    false,
  );
  await labels(3);
  await shoot('52-benjamin');
  await visit('mode=3d&atlasPath=benjamin,joseph&along=rachel&pathView=tree');
  const angle = await p.evaluate(() => [view.cam.yaw, view.cam.tilt]);
  for (const [n, frame] of [
    ['a', '53-pair'],
    ['b', '60-rachel'],
  ]) {
    if (n === 'b') await act('[data-track=b]');
    await labels(4);
    assert.deepEqual(await p.evaluate(() => [view.cam.yaw, view.cam.tilt]), angle);
    const intersections = await p.evaluate(() => {
      // Test the sampled curves that were actually painted, including the gold cord.
      const segments = [];
      for (const path of stage.querySelectorAll(
        '.routeTrace g path:first-child,.readingCord path:first-child',
      )) {
        const pts = path
          .getAttribute('d')
          .match(/-?\d+(?:\.\d+)?/g)
          .map(Number);
        for (let i = 2; i < pts.length; i += 2) segments.push([pts.slice(i - 2, i), pts.slice(i, i + 2)]);
      }
      const area = ([x, y], [u, v], [p, q]) => (u - x) * (q - y) - (v - y) * (p - x);
      const crosses = segments.some(([a, b], j) =>
        segments
          .slice(0, j)
          .some(([c, d]) => area(a, b, c) * area(a, b, d) < 0 && area(c, d, a) * area(c, d, b) < 0),
      );
      return [segments.length, crosses];
    });
    assert.equal(intersections[0], 24);
    assert.equal(intersections[1], false);
    await shoot(frame);
  }
  await visit('');
  await shoot('54-scheme');
  await visit('mode=2d');
  await shoot('59-overview');
  await visit('person=jacob');
  await shoot('55-family');
  await visit('mode=3d&person=ham');
  await checkFamily('ham');
  await shoot('56-ham');
  await visit('mode=3d');
  const before = await p.evaluate(() => {
    const canvas = stage.querySelector('canvas'),
      gl = canvas.getContext('webgl2');
    const before = depthDraws(gl);
    Object.assign(view.cam, { yaw: -0.42, tilt: 0.29, z: 1.75, x: 0, y: 0 });
    scene.renderNow();
    return [before, depthDraws(gl), gl.getError()];
  });
  assert.deepEqual(before, [2, 2, 0]);
  await shoot('57-names');
  const after = await p.evaluate(async () => {
    const canvas = stage.querySelector('canvas'),
      gl = canvas.getContext('webgl2');
    const ext = gl.getExtension('WEBGL_lose_context');
    if (!ext) throw Error('WEBGL_lose_context unavailable');
    await new Promise((resolve, reject) => {
      const guard = setTimeout(() => reject(Error('WebGL restore timeout')), 30000);
      canvas.addEventListener('webglcontextlost', () => setTimeout(() => ext.restoreContext(), 50), {
        once: true,
      });
      canvas.addEventListener(
        'webglcontextrestored',
        () => {
          clearTimeout(guard);
          resolve();
        },
        { once: true },
      );
      ext.loseContext();
    });
    scene.renderNow();
    return [depthDraws(gl), gl.getError(), gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING) === null];
  });
  assert.deepEqual(after, [4, 0, true]);
  await shoot('61-restored');
  await p.close();
}
(async () => {
  const browser = await chromium.launch({
    ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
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
