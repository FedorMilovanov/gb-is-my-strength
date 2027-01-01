// Separate browser input and layout, GPU completion and file encoding.
// This measures the test browser. A phone-sized viewport does not model a phone GPU.
const { chromium } = require('playwright');
const { performance } = require('node:perf_hooks');
const assert = require('node:assert/strict');
const { mkdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');

async function run(file, output, motion) {
  assert(file && output, 'node verify-latency.cjs file.html output [motion]');
  mkdirSync(output, { recursive: true });
  const errors = [], report = [];
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'],
  });
  try {
    for (const [width, height] of [[390, 844], [1440, 950]]) {
      const touch = width < 600;
      const p = await browser.newPage({
        viewport: { width, height }, hasTouch: touch, isMobile: touch,
        colorScheme: touch ? 'dark' : 'light', deviceScaleFactor: 1,
        reducedMotion: motion ? 'no-preference' : 'reduce',
      });
      p.on('pageerror', (err) => errors.push(err.message));
      p.setDefaultTimeout(90000);
      const act = (selector) => touch ? p.locator(selector).first().tap() : p.locator(selector).first().click();
      const frames = () => p.evaluate(() => new Promise((ok) =>
        requestAnimationFrame(() => requestAnimationFrame(() => ok()))));
      await p.goto(pathToFileURL(file).href + '?mode=3d');
      await frames();
      await act('#legend [data-act=leaves]');
      await act('#legend [data-act=leaves]');
      for (const name of ['right', 'plus', 'reset']) {
        await act('#lens [data-act=' + name + ']');
        if (motion) await p.waitForTimeout(380);
        await frames();
      }
      const start = performance.now();
      await act('#stage .joint[data-person=jacob]');
      await p.locator('#reader h2:visible').waitFor();
      assert.equal(await p.locator('#reader h2').textContent(), 'Иаков');
      const card = performance.now();
      await frames();
      const pair = performance.now();
      await p.waitForSelector('#stage[data-arriving]', { state: 'detached' });
      await p.evaluate(async () => {
        const gl = document.querySelector('#stage canvas').getContext('webgl2');
        const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const deadline = performance.now() + 60000;
        try {
          while (true) {
            const state = gl.clientWaitSync(fence, 0, 0);
            if (state === gl.ALREADY_SIGNALED || state === gl.CONDITION_SATISFIED) return;
            if (state === gl.WAIT_FAILED || performance.now() > deadline) throw Error('GPU wait failed');
            await new Promise(requestAnimationFrame);
          }
        } finally {
          gl.deleteSync(fence);
        }
      });
      const gpu = performance.now();
      await p.screenshot({ path: join(output, 'jacob-' + width + '.png') });
      const row = { width, height, motion, actionToCardMs: Math.round(card - start),
        actionToTwoFramesMs: Math.round(pair - start), actionToFenceMs: Math.round(gpu - start),
        captureMs: Math.round(performance.now() - gpu) };
      console.log(row);
      report.push(row);
      await p.close();
    }
    assert.deepEqual(errors, []);
    writeFileSync(join(output, 'latency.json'), JSON.stringify(report, null, 2));
  } finally {
    await browser.close();
  }
}
run(process.argv[2], process.argv[3], process.argv[4] === 'motion')
  .catch((err) => { console.error(err); process.exitCode = 1; });
