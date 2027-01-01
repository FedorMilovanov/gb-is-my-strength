// Run on both generated files. Optional last argument isolates a route.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
async function run(file, part) {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--disable-webgl', '--disable-gpu'] });
  const errors = [];
  try {
    const p = await b.newPage({ viewport: { width: 390, height: 844 }, isMobile: true,
      hasTouch: true, colorScheme: 'dark', reducedMotion: 'reduce' });
    p.setDefaultTimeout(7500);
    p.on('pageerror', (e) => errors.push(e.message));
    const base = pathToFileURL(file).href;
    async function go(q) {
      await p.goto(base + '?' + q);
      await p.evaluate(() => document.fonts.ready);
    }
    const tap = (s) => p.locator(s).first().tap();
    const spot = (key) => tap('[data-spot="' + key + '"]');
    const param = (name) => new URL(p.url()).searchParams.get(name);
    async function close() {
      await tap('[data-rp-close]');
      await p.waitForSelector('.readingPanel', { state: 'detached' });
      assert.equal(param('plate'), null);
    }
    async function follow(id, key) {
      await tap('.rpCard');
      await p.waitForFunction((id) => !page && view.id === id && !!view.fromPanel, id);
      assert.equal(param('plate'), null);
      await tap('#mast [data-act=back]');
      await p.waitForSelector('[data-spot="' + key + '"][aria-pressed=true]');
      assert.equal(param('spot'), key);
    }
    if (!part || part === 'data') {
      await go('person=jacob&plate=josephs&spot=__proto__');
      assert.equal(param('spot'), 'luke-3-23-2');
      const counts = await p.evaluate(() => {
        const panel = document.querySelector('.readingPanel');
        const result = {};
        for (const option of [...panel.querySelectorAll('option')]) {
          const menu = panel.querySelector('select');
          menu.value = option.value;
          menu.dispatchEvent(new Event('change', { bubbles: true }));
          const rows = [...panel.querySelectorAll('[data-spot]')];
          for (const row of rows) {
            row.click();
            const key = row.dataset.spot;
            const source = panel.querySelector('blockquote');
            const verse = source.querySelector('cite').textContent;
            const target = panel.querySelector('.rpCard')?.dataset.rpCard;
            if (panel.querySelectorAll('[aria-pressed=true]').length !== 1 ||
              !Object.values(sources.passages).some(([r, t]) => verse === r && r + t === source.textContent))
              throw Error(key + ' passage');
            const o = sequences.flatMap((s) => s.occurrences).find((r) => r.occurrenceId === key);
            const n = research.nations.find((r) => r.id === key);
            if (o && (o.sourcePersonId !== target || o.ref !== verse || o.sourceForm !== source.querySelector('mark').textContent))
              throw Error(key + ' occurrence');
            if (option.value === 'twins' && (target || sources.passages[n.ref][0] !== verse)) throw Error(key + ' nation');
            if (option.value === 'births' && (key === 'dinah' ? target || verse !== 'Быт 30:21' :
              key !== target || !sons.includes(target) || sources.passages[sources.anchors[key]][0] !== verse))
              throw Error(key + ' household');
            if (option.value === 'blessing' && (target !== 'joseph' || verse !== 'Быт 48:14')) throw Error(key + ' hand');
          }
          result[option.value] = rows.length;
        }
        return result;
      });
      assert.deepEqual(counts, { josephs: 4, cainan: 2, exile: 4, births: 13, blessing: 2, twins: 4 });
      await close();
      await go('person=jacob&plate=constructor');
      assert.equal(await p.locator('.readingPanel').count(), 0);
    }
    if (!part || part === 'gospel') {
      await go('cluster=luke-3');
      await tap('#dialog [data-rp=josephs]');
      await spot('luke-3-26-4');
      await follow('josech_lk', 'luke-3-26-4');
      await close();
      assert(await p.locator('#dialog.gospel[open] [data-rp]').evaluate((el) => el === document.activeElement));
      await p.goForward();
      await p.waitForSelector('.readingPanel[open]');
      await p.keyboard.press('Escape');
      await p.waitForSelector('.readingPanel', { state: 'detached' });
      assert.equal(await p.locator('#dialog.gospel[open]').count(), 1);
    }
    if (!part || part === 'family') {
      await go('mode=3d&person=jacob&child=benjamin');
      await tap('[data-act=branch-proof]');
      await tap('#dialog [data-rp=births]');
      assert.equal(param('spot'), 'benjamin');
      await spot('dinah');
      const print = await p.evaluate(() => {
        dispatchEvent(new Event('beforeprint'));
        const paper = document.querySelector('#paper');
        const result = [paper.className, paper.querySelector('[aria-pressed=true] b')?.textContent,
          paper.querySelector('cite')?.textContent];
        dispatchEvent(new Event('afterprint'));
        return result;
      });
      assert.deepEqual(print, ['rpPrint', 'Дина', 'Быт 30:21']);
      assert.equal(await p.locator('.rpCard').count(), 0);
      await spot('joseph');
      await follow('joseph', 'joseph');
      await close();
      assert.equal(param('mode'), '3d');
      assert.equal(param('child'), 'benjamin');
      assert.equal(await p.locator('#dialog.info[open]').count(), 1);
    }
    if (!part || part === 'guide') {
      await go('guide=sons&plane=2d&birth=5');
      await tap('#bookGuide [data-rp=births]');
      assert.equal(param('spot'), 'dan');
      await spot('benjamin');
      await follow('benjamin', 'benjamin');
      await close();
      assert.equal(param('birth'), '5');
      assert.equal(param('mother'), 'bilhah');
      await go('d=nations&node=sheba-j');
      await tap('#bookGuide [data-rp=twins]');
      assert.equal(param('spot'), 'sheba-j');
      await spot('sheba-c');
      await p.goBack();
      assert.equal(param('node'), 'sheba-j');
      assert.equal(await p.locator('.readingPanel').count(), 0);
    }
    if (!part || part === 'size') {
      await go('');
      await tap('.coverNotes [data-rp]');
      for (const [width, height] of [[320,568], [844,390], [1366,820]]) {
        await p.setViewportSize({ width, height });
        for (const key of ['births','blessing','twins','josephs','cainan','exile']) {
          await p.locator('.rpBar select').selectOption(key);
          const issues = await p.evaluate(() => [...document.querySelectorAll('.readingPanel,.readingPanel button,.rpDrawing')]
            .filter((e) => !e.matches('.rpJump') || e.getClientRects().length)
            .filter((e) => e.scrollWidth > e.clientWidth + 1 || e.matches('button') && e.offsetHeight < 44)
            .map((e) => e.className));
          assert.deepEqual(issues, [], key + ' at ' + width + ': ' + issues);
          assert.equal(await p.locator('.rpJump:visible').count(), width === 320 ? 2 : 0);
        }
      }
      await p.reload();
      assert.equal(param('plate'), 'exile');
      await close();
    }
    assert.deepEqual(errors, []);
    console.log('PASS', file, part || 'panels');
  } finally { await b.close(); }
}
run(...process.argv.slice(2)).catch((err) => { console.error(err); process.exitCode = 1; });
