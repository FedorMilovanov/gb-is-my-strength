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
    await p.goto(url + '?mode=3d');
    await tap('.familyJump');
    await tap('[data-family="jesus"]');
    assert.match(
      await p.locator('.branchPairs [data-tree-path="joseph_nt,jesus"]').innerText(),
      /Законный отец/,
    );
    await tap('[data-family="jacob"]');
    await tap('.branchOutline summary');
    const sons = p.locator('.branchOutline details [data-tree-path]');
    assert.equal(await sons.count(), 12);
    await sons.last().tap();
    assert.deepEqual(await ids(), ['jacob', 'benjamin']);
    await p.setViewportSize({ width: 667, height: 375 });
    await p.goBack();
    await p.locator('dialog.families[open] details[open]').waitFor();
    assert.equal(await p.evaluate(() => document.activeElement.dataset.treePath), 'jacob,benjamin');
    const restored = await p.evaluate(() => {
      const focus = document.activeElement.getBoundingClientRect();
      return (
        focus.top >= dialog.querySelector('.capline').getBoundingClientRect().bottom &&
        focus.bottom <= dialog.getBoundingClientRect().bottom
      );
    });
    assert(restored);
    await p.keyboard.press('Escape');
    await p.locator('dialog').waitFor({ state: 'hidden' });
    await p.setViewportSize({ width: 320, height: 568 });
    await tap('.familyJump');
    await tap('.branchOpen');
    await p.locator('#reader').waitFor({ state: 'hidden' });
    assert.equal(await p.evaluate(() => fullFamily), 'jacob');
    // Count actual readable names in the first view, including the two
    // columns of sons where long names used to hide a neighbouring child.
    for (const [width, height] of [
      [320, 568],
      [360, 740],
      [390, 844],
      [412, 915],
      [844, 390],
      [320, 568],
    ]) {
      await p.setViewportSize({ width, height });
      await p.waitForFunction(([w, h]) => innerWidth === w && innerHeight === h, [width, height]);
      await p.evaluate(() =>
        document.fonts.ready.then(
          () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
        ),
      );
      const issues = await p.evaluate(() => {
        const area = stage.getBoundingClientRect();
        const occupied = [];
        return sons.filter((name) => {
          const btn = stage.querySelector('.joint[data-person="' + name + '"]');
          if (!btn || btn.hidden) return true;
          const r = btn.getBoundingClientRect();
          const overlap = occupied.some(
            (b) => b.left < r.right && r.left < b.right && b.top < r.bottom && r.top < b.bottom,
          );
          occupied.push(r);
          return (
            overlap ||
            r.left < area.left ||
            r.right > area.right ||
            r.top < area.top ||
            r.bottom > area.bottom
          );
        });
      });
      assert.deepEqual(issues, [], width + '×' + height + ' ' + issues);
    }
    await p.goBack();
    await p.locator('dialog.families[open]').waitFor();
    await tap('[data-family="noah"]');
    await tap('[data-tree-path="noah,shem"]');
    assert.deepEqual(await ids(), ['noah', 'shem']);
    await tap('header [data-mode="2d"]');
    assert.deepEqual(await ids(), ['noah', 'shem']);
    // Two entries on a Gospel bough can project just a few pixels apart.
    // Keep distinct labels, and never let a hidden neighbour steal their taps.
    await p.goto(url + '?mode=3d&atlasPath=neri,shealtiel_lk');
    await p.evaluate(() => document.fonts.ready);
    const pairs = await p.evaluate(() => {
      const broken = [];
      for (const { from, to } of edges) {
        const ids = [from, to];
        scene.followPair(ids);
        scene.renderNow();
        const labels = [...stage.querySelectorAll('.pathName:not([hidden])')];
        const pins = [...stage.querySelectorAll('.pairPin')];
        const wrong = labels.length !== 2 || labels.some((el) => !ids.includes(el.dataset.person));
        const count = ids.includes('jesus') ? 1 : 2;
        const cord = stage.querySelector('.readingCord');
        if (Boolean(cord) !== (count === 2)) broken.push(ids);
        if (wrong || pins.length !== count || pins.some((el) => el.dataset.pin === 'jesus')) {
          broken.push(ids);
          continue;
        }
        const [a, b] = labels.map((el) => el.getBoundingClientRect());
        if (
          Math.min(a.right, b.right) > Math.max(a.left, b.left) &&
          Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top)
        )
          broken.push(ids);
        if (pins.length === 2) {
          const [a, b] = pins.map((el) => el.lastElementChild);
          const span = Math.hypot(
            a.cx.baseVal.value - b.cx.baseVal.value,
            a.cy.baseVal.value - b.cy.baseVal.value,
          );
          if (a.r.baseVal.value + b.r.baseVal.value > span + 0.01) broken.push(ids);
        }
        // All other joints are scenery in this view.
        for (let x = 10; x < stage.clientWidth; x += 28)
          for (let y = 10; y < stage.clientHeight; y += 28) {
            const hit = scene.pick(x, y);
            if (hit && !ids.includes(hit)) broken.push(ids);
          }
      }
      return broken;
    });
    assert.deepEqual(pairs, []);
    // A wide legend left by the 3D layer chooser must not move 2D portraits.
    await p.setViewportSize({ width: 390, height: 844 });
    await p.goto(url + '?mode=3d&person=jacob');
    await tap('.familyView');
    await tap('header [data-mode="2d"]');
    const alignment = await p.evaluate(() => {
      const svg = stage.querySelector('.chart').viewBox.baseVal;
      const center = stage.querySelector('.seat[data-person=jacob]').getBoundingClientRect();
      const bounds = stage.getBoundingClientRect();
      return [
        svg.width === stage.clientWidth,
        svg.height === stage.clientHeight,
        Math.abs(center.left + center.width / 2 - bounds.left - bounds.width / 2) < 1,
      ];
    });
    assert.deepEqual(alignment, [true, true, true]);
    await p.goto(url + '?mode=2d');
    for (const [width, height] of [
      [320, 568],
      [375, 667],
      [390, 844],
      [412, 915],
    ]) {
      await p.setViewportSize({ width, height });
      await p.waitForFunction(
        () => stage.querySelector('.chart')?.viewBox.baseVal.width === stage.clientWidth,
      );
      const chart = await p.evaluate(() => {
        const svg = stage.querySelector('.chart'),
          box = svg.viewBox.baseVal;
        const bounds = stage.getBoundingClientRect();
        const aligned = [...stage.querySelectorAll('.seat')].every((button, i) => {
          const b = button.getBoundingClientRect();
          return Math.abs(b.top + b.height / 2 - bounds.top - ((i + 0.5) * bounds.height) / 6) < 1;
        });
        return [box.height === stage.clientHeight, aligned, svg.querySelectorAll('[data-run]').length];
      });
      assert.deepEqual(chart, [true, true, 4]);
    }
    await tap('[data-run="2"]');
    assert.match(await p.locator('dialog').innerText(), /Исаак/);
    // The clipping parent is shorter than the page on a landscape phone.
    // Check the actual two names after rotation as well as range input.
    const readableStep = async () => {
      await p.evaluate(() =>
        document.fonts.ready.then(
          () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
        ),
      );
      const pair = await ids();
      await p.waitForFunction((pair) => {
        const panel = document.getElementById('lineage');
        const rect = panel.getBoundingClientRect();
        const active = [...panel.querySelectorAll('.linePerson[aria-current]')];
        return (
          active.length === 2 &&
          active.every((el, i) => {
            const b = el.querySelector('b').getBoundingClientRect();
            return (
              el.dataset.person === pair[i] &&
              b.height > 0 &&
              b.top >= rect.top - 0.5 &&
              b.bottom <= rect.bottom + 0.5 &&
              b.left >= rect.left - 0.5 &&
              b.right <= rect.right + 0.5
            );
          })
        );
      }, pair);
    };
    for (const trail of ['benjamin,joseph&via=rachel', 'abram,jesus']) {
      await p.goto(url + '?cluster=atlas&atlasPath=' + trail);
      for (const [width, height] of [
        [667, 320],
        [568, 320],
        [320, 568],
        [667, 375],
        [568, 320],
      ]) {
        await p.setViewportSize({ width, height });
        await readableStep();
        for (const key of ['Home', 'End']) {
          await p.locator('.passKey input').press(key);
          await readableStep();
        }
      }
    }
    await p.setViewportSize({ width: 390, height: 844 });
    const search = p.locator('#searchComboInput');
    const openSearch = async () => {
      await p.goto(url + '?mode=2d');
      await tap('header [data-act="search"]');
      await search.waitFor();
    };
    await openSearch();
    for (const text of ['Иосиф,', 'Иосиф…', 'Иос']) {
      await search.fill(text);
      await search.press('Enter');
      assert(await search.isVisible(), text);
      assert.equal(await p.locator('#results .nameEntry:has(b:text-is("Иосиф"))').count(), 4);
    }
    await search.press('ArrowDown');
    await search.press('ArrowDown');
    const current = await p.locator('#results [aria-selected=true]').getAttribute('data-person');
    await search.press('Enter');
    await p.locator('#reader[data-name="' + current + '"]').waitFor();
    for (const [text, person] of [
      ['Иосиф сын Иакова', 'joseph'],
      ['Иосиф, муж Марии.', 'joseph_nt'],
      ['Вениамин', 'benjamin'],
    ]) {
      await openSearch();
      await search.fill(text);
      await search.press('Enter');
      await p.locator('#reader[data-name="' + person + '"]').waitFor();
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
