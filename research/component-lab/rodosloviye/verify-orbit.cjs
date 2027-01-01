/** GPU ownership and real tree navigation. Run against either assembled dataset. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { resolve, join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { mkdirSync } = require('node:fs');
const [, , file, dest, mode = 'all'] = process.argv;
assert(
  file && dest && ['all', 'visit', 'path', 'fallback'].includes(mode),
  'node verify-orbit.cjs <html> <folder> [all|visit|path|fallback]',
);
mkdirSync(dest, { recursive: true });
const url = pathToFileURL(resolve(file)).href;
async function check(browser, scope) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
    colorScheme: 'dark',
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 200));
  });
  page.setDefaultTimeout(75000);
  await page.addInitScript((fallback) => {
    const get = HTMLCanvasElement.prototype.getContext;
    const contexts = new WeakSet();
    const bound = new WeakMap();
    const records = new WeakMap();
    const glApi = WebGL2RenderingContext.prototype;
    const counts = (window.stats = { devices: 0, programs: 0, bytes: 0, corrupt: 0, cords: 0 });
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      if (type !== 'webgl2') return get.call(this, type, ...args);
      if (fallback) return null;
      const gl = get.call(this, type, ...args);
      if (gl && !contexts.has(gl)) {
        counts.devices++;
        contexts.add(gl);
      }
      return gl;
    };
    for (const [name, hook] of Object.entries({
      createProgram() {
        counts.programs++;
      },
      bindVertexArray(vao) {
        bound.set(this, vao);
      },
      bindBuffer(target, buffer) {
        const vao = bound.get(this);
        if (target !== this.ELEMENT_ARRAY_BUFFER || !vao || !buffer) return;
        if (records.has(vao) && records.get(vao) !== buffer) counts.corrupt++;
        records.set(vao, buffer);
      },
      bufferData(target, data, usage) {
        counts.bytes += data?.byteLength || 0;
        if (target === this.ELEMENT_ARRAY_BUFFER && usage === this.DYNAMIC_DRAW && data?.byteLength)
          counts.cords++;
      },
      bufferSubData(target, offset, data) {
        counts.bytes += data?.byteLength || 0;
      },
    })) {
      const original = glApi[name];
      glApi[name] = function (...args) {
        hook.apply(this, args);
        return original.apply(this, args);
      };
    }
  }, scope === 'fallback');
  const tick = () =>
    page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
  const tap = async (sel) => {
    await page.locator(sel).first().tap();
    await tick();
  };
  const capture = async (tag) => {
    await page.screenshot({ path: join(dest, tag + '.png') });
    console.log(tag);
  };
  const measure = async () => {
    assert.deepEqual(errors, []);
    const stats = await page.evaluate(() => {
      const canvas = stage.querySelector('canvas');
      const gl = canvas.getContext('webgl2');
      return {
        ...window.stats,
        err: gl?.getError() ?? 0,
        count: stage.querySelectorAll('canvas').length,
        same: canvas === window.firstCanvas,
        base: canvas.dataset.base,
        mesh: Boolean(residentMesh),
        retainedKiB: Math.round(
          Object.values(residentMesh || {}).reduce((s, a) => s + (a?.byteLength || 0), 0) / 1024,
        ),
      };
    });
    assert.equal(stats.err, 0);
    assert.equal(stats.count, 1);
    assert.equal(stats.corrupt, 0);
    if (scope !== 'fallback') {
      assert.equal(stats.devices, 1);
      assert(stats.same && stats.mesh);
    } else {
      assert(!stats.devices && !stats.mesh);
    }
    return stats;
  };
  try {
    await page.goto(
      url + '?mode=3d' + (scope === 'path' ? '&atlasPath=benjamin,joseph&along=rachel&pathView=tree' : ''),
    );
    await tick();
    await page.evaluate(() => {
      window.firstCanvas = stage.querySelector('canvas');
    });
    const start = await measure();
    assert.equal(start.base, 'turntable');
    if (scope === 'path') {
      assert(start.cords > 0, 'must exercise the actual WebGL connection');
      await tap('[data-track=b]');
      await page.evaluate(() => {
        view.cam.yaw += 0.15;
        scene.renderNow();
      });
      await tick();
      await measure();
      await capture('phone-96-path');
    } else {
      await tap('#legend [data-act=leaves]');
      const bare = await measure();
      assert.equal(bare.bytes, start.bytes);
      if (scope === 'visit') await capture('phone-91-bare');
      await tap('#legend [data-act=leaves]');
      await tap('header [data-act=theme]');
      const color = await measure();
      assert.equal(color.bytes, start.bytes);
      assert.equal(color.programs, start.programs);
      if (scope === 'visit') {
        await page.setViewportSize({ width: 980, height: 720 });
        await page.waitForSelector('#stage canvas[data-base=valley]');
        await tick();
        await measure();
        await page.setViewportSize({ width: 390, height: 844 });
        await page.waitForSelector('#stage canvas[data-base=turntable]');
        await tick();
      }
      await tap('#stage .joint[data-person=jacob]');
      await tap('.familyView');
      await measure();
      if (scope === 'visit') await capture('mobile-92-house');
      await tap('#mast [data-branch=unknown]');
      assert.equal(await page.evaluate(() => view.cam.layer), 'unknown');
      await measure();
      if (scope === 'visit') await capture('mobile-93-group');
      await tap('#mast [data-branch=unknown]');
      await tap('#stage .joint[data-person=benjamin]');
      assert.equal(await page.evaluate(() => view.id), 'benjamin');
      await page.goBack();
      await tick();
      assert.equal(await page.evaluate(() => view.id), 'jacob');
      const end = await measure();
      assert.equal(end.programs, start.programs);
      console.log(scope, JSON.stringify(end));
      if (scope === 'visit') {
        const result = await page.evaluate(async () => {
          const c = window.firstCanvas,
            gl = c.getContext('webgl2');
          const extension = gl.getExtension('WEBGL_lose_context');
          await new Promise((ok, fail) => {
            const guard = setTimeout(() => fail(Error('WebGL restore timeout')), 45000);
            c.addEventListener(
              'webglcontextlost',
              () => {
                view.cam.layer = 'rachel';
                draw();
                setTimeout(() => extension.restoreContext(), 50);
              },
              { once: true },
            );
            c.addEventListener(
              'webglcontextrestored',
              () => {
                clearTimeout(guard);
                ok();
              },
              { once: true },
            );
            extension.loseContext();
          });
          scene.renderNow();
          return [
            view.cam.layer,
            gl.getError(),
            residentMesh.model.points.some((p) => p.name === 'benjamin'),
            residentMesh.model.points.some((p) => p.name === 'judah'),
          ];
        });
        assert.deepEqual(result, ['rachel', 0, true, false]);
        await measure();
        await capture('mobile-94-restored');
      }
      if (scope === 'fallback') await tap('.branchKey [data-branch=rachel]');
      await tap('[data-mode="2d"]');
      assert.deepEqual(
        await page.evaluate(() => [!!stage.querySelector('canvas'), !!residentMesh, firstCanvas.width]),
        [false, false, 0],
      );
      const group = async (key) => {
        const result = await page.evaluate(() => {
          const visible = [...stage.querySelectorAll('[data-person]')].map((e) => e.dataset.person);
          return [
            view.cam.layer || '',
            document.querySelector('.branchKey [aria-pressed=true]')?.dataset.branch,
            sons.filter((s) => visible.includes(s)),
            document.documentElement.scrollWidth > innerWidth + 1,
          ];
        });
        const ids = await page.evaluate(
          (k) => (k ? sons.filter((s) => layersFor('jacob').get(k).includes(s)) : sons),
          key,
        );
        assert.deepEqual(result, [key, key, ids, false]);
        assert.equal(new URL(page.url()).searchParams.get('layer') || '', key);
      };
      await group('rachel');
      if (scope === 'visit') await capture('mobile-95-plate');
      await tap('#legend [data-act=layers]');
      assert.equal(await page.locator('dialog .layerChoice').count(), 3);
      assert.deepEqual(await page.locator('dialog .layerChoice b').allTextContents(), [
        '6 из 12',
        '4 из 12',
        '2 из 12',
      ]);
      if (scope === 'visit') await capture('mobile-97-compare');
      await tap('dialog [data-layer=leah]');
      await group('leah');
      if (scope === 'visit') await capture('mobile-98-leah');
      await tap('header [data-act=theme]');
      await tap('.branchKey [data-branch=""]');
      await group('');
      if (scope === 'visit') await capture('phone-99-sons');
      if (scope === 'fallback') {
        // Reproduce the delayed compatibility click independently of CPU load.
        const target = page.locator('#stage [data-person=benjamin]:visible').first();
        const rect = await target.boundingBox();
        const cdp = await page.context().newCDPSession(page);
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchStart',
          touchPoints: [{ x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }],
        });
        await page.locator('#kinPreview[data-peer=benjamin]').waitFor();
        await page.evaluate(() => {
          window.addEventListener(
            'click',
            (e) => {
              if (e.isTrusted) e.stopImmediatePropagation();
            },
            { capture: true, once: true },
          );
        });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await tick();
        await target.dispatchEvent('click', { detail: 1, bubbles: true });
        await tick();
        assert.equal(await page.evaluate(() => view.id), 'jacob');
        assert.equal(await page.locator('#kinPreview').count(), 0);
        await target.tap();
        await tick();
        assert.equal(await page.evaluate(() => view.id), 'benjamin');
        await page.goBack();
        await tick();
        await group('');
      }
      await tap('#legend [data-act=layers]');
      if (scope === 'visit') await capture('phone-100-compare');
      await tap('dialog [data-layer=unknown]');
      await group('unknown');
      await tap('[data-mode="3d"]');
      await group('unknown');
      await tap('[data-mode="2d"]');
      await page.reload();
      await tick();
      await group('unknown');
      await page.setViewportSize({ width: 320, height: 568 });
      await tick();
      assert(await page.locator('#legend [data-act=layers]').isVisible());
      await tap('#legend [data-act=layers]');
      await tap('dialog [data-layer=""]');
      await group('');
      if (scope === 'visit') await capture('compact-101-sons');
      await tap('#legend [data-act=layers]');
      assert.equal(await page.locator('dialog .witness').count(), 2);
      await tap('dialog [data-guide=sons]');
      assert.equal(await page.evaluate(() => page?.name), 'sons');
      assert.equal(await page.locator('#stage canvas').count(), 0);
      await page.goBack();
      await tick();
      assert.equal(await page.evaluate(() => view.id), 'jacob');
    }
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}
(async () => {
  const browser = await chromium.launch({
    ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
  });
  try {
    for (const scope of mode === 'all' ? ['visit', 'path', 'fallback'] : [mode]) await check(browser, scope);
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
