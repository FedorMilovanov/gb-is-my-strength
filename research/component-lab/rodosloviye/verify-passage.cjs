/** Check route identity and the reading controls in a standalone book. */
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const [, , file] = process.argv;
assert(file, 'node verify-passage.cjs <html>');
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ['--disable-webgl'],
  });
  try {
    const p = await browser.newPage({
      viewport: { width: 320, height: 568 },
      hasTouch: true,
      isMobile: true,
      reducedMotion: 'reduce',
    });
    const errors = [];
    p.on('pageerror', (err) => errors.push(err.message));
    p.setDefaultTimeout(16000);
    const url = pathToFileURL(file).href;
    await p.goto(url + '?cluster=atlas&atlasPath=abram,jesus');
    const report = await p.evaluate(() => {
      let connected = 0,
        unreachable = 0;
      const ids = people.map((v) => v.id);
      for (const [i, a] of ids.entries())
        for (const b of ids.slice(i + 1)) {
          const forward = readingRoute(a, b),
            reverse = readingRoute(b, a);
          if (!forward && !reverse) {
            unreachable++;
            continue;
          }
          if (!forward || !reverse || forward.length !== reverse.length) throw Error(a + ' → ' + b);
          let previous = a;
          for (const [k, { id, e }] of forward.entries()) {
            const inverse = reverse[forward.length - k - 1];
            if (
              inverse.e !== e ||
              inverse.id !== previous ||
              conflict(e) ||
              !((e.from === previous && e.to === id) || (e.from === id && e.to === previous))
            )
              throw Error('Wrong edge ' + a + ' → ' + b + ' at ' + k);
            previous = id;
          }
          if (previous !== b) throw Error('Missing destination ' + b);
          connected++;
        }
      return { people: ids.length, connected, unreachable };
    });
    assert.equal(report.connected + report.unreachable, (report.people * (report.people - 1)) / 2);
    console.log(JSON.stringify(report));
    const tap = (sel) => p.locator(sel).first().tap();
    const ids = () =>
      p.locator('.passPair [data-person]').evaluateAll((xs) => xs.map((el) => el.dataset.person));
    await p.locator('.passKey input').press('End');
    assert.deepEqual(await ids(), ['joseph_nt', 'jesus']);
    assert.match(await p.locator('.passPair').innerText(), /Законный отец/);
    await tap('[data-walk=proof]');
    assert.match(await p.locator('dialog .edgeReading[open] summary').innerText(), /Мф 1:16/);
    await tap('dialog [data-act="close"]');
    const last = new URL(p.url()).searchParams.get('pathStep');
    await p.reload();
    assert.deepEqual(await ids(), ['joseph_nt', 'jesus']);
    await tap('[data-walk=reverse]');
    assert.deepEqual(await ids(), ['jesus', 'joseph_nt']);
    await tap('header [data-mode="3d"]');
    await tap('[data-walk=reverse]');
    assert.equal(new URL(p.url()).searchParams.get('pathStep'), last);
    await tap('.passPair [data-person=jesus]');
    await p.locator('#reader[data-name=jesus]').waitFor();
    assert(!new URL(p.url()).searchParams.has('atlasPath'));
    await p.goBack();
    await p.locator('.passage').waitFor();
    assert.deepEqual(await ids(), ['joseph_nt', 'jesus']);
    for (const [pair, check] of [
      ['jacob,rachel', /Супружеский/],
      ['jacob,asher', /Ожидает сверки/],
      ['heli_lk,mary', /Толкование/],
    ]) {
      await p.goto(url + '?cluster=atlas&atlasPath=' + pair);
      await tap('[data-walk=proof]');
      assert.match(await p.locator('dialog').innerText(), check);
      const quotes = p.locator('dialog .edgeReading[open] blockquote');
      if (pair === 'jacob,rachel') {
        assert.equal(await quotes.locator('p').count(), 3);
        assert.deepEqual(await quotes.locator('sup').allTextContents(), ['28', '29', '30']);
      }
      if (pair === 'jacob,asher') assert.equal(await p.locator('dialog .edgeReading').count(), 0);
      if (pair === 'heli_lk,mary') assert.match(await quotes.innerText(), /Илиев/);
    }
    for (const bad of ['jacob,jacob', 'jacob,missing,asher', 'bad,isaac']) {
      await p.goto(url + '?cluster=atlas&atlasPath=' + bad);
      assert.equal(await p.locator('.passage').count(), 0);
    }
    assert.deepEqual(errors, []);
    console.log('Reading controls passed');
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
