/** Regression cases from AUDIT-2027-01-01. Run once per assembled slice.
 * node verify-evidence.cjs file.html
 * Canvas is intentional. verify.cjs covers the WebGL path separately. */
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

async function run(file) {
  const base = pathToFileURL(file).href;
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--disable-webgl', '--disable-gpu'],
  });
  const errors = [];
  try {
    const p = await browser.newPage({
      viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
      reducedMotion: 'reduce', colorScheme: 'dark',
    });
    p.on('pageerror', (err) => errors.push(err.message));
    const tick = () => p.evaluate(async () => {
      await document.fonts.ready;
      await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
    });
    const go = async (q) => { await p.goto(base + '?' + q); await tick(); };
    const size = async (width, height) => { await p.setViewportSize({ width, height }); await tick(); };
    const tap = async (selector) => { await p.locator(selector).first().tap(); await tick(); };
    await go('mode=2d');
    await tap('header [data-act=search]');
    const checks = await p.evaluate(() => {
      const field = document.querySelector('#searchComboInput');
      const failures = [];
      const rows = sequences.flatMap((line) => line.occurrences);
      for (const o of rows) {
        for (const word of [o.sourceForm, o.name]) {
          field.value = word;
          field.dispatchEvent(new Event('input', { bubbles: true }));
          const choices = [...document.querySelectorAll('#results [data-person]')].map((b) => b.dataset.person);
          if (!choices.includes(o.sourcePersonId) ||
              (!field.dataset.ambiguous && choices[0] !== o.sourcePersonId)) failures.push([word, o.ref]);
        }
      }
      let crossings = 0, pairs = 0, ranges = 0;
      for (const e of edges) {
        if (e.evidence.refs.length) continue;
        const t = e.textualAssertions.find((r) => r.fromRef !== r.toRef);
        if (!t) continue;
        ranges++;
        if (![t.fromRef, t.toRef].every((ref) => edgeRef(e).includes(ref.split(':')[1]))) failures.push(e.id);
      }
      for (let i = 0; i < people.length; i++) {
        const a = people[i].id;
        for (const { id: b } of people.slice(i + 1)) {
          pairs++;
          const paths = kinshipOptions(a, b);
          if (!paths.length) continue;
          for (const { steps } of paths) {
            if (!steps.some(({ e }) => e.to === 'shelah' && e.from === 'arphaxad') ||
                !steps.some(({ e }) => e.to === 'cainan_2' && e.from === 'arphaxad')) continue;
            crossings++;
            if (!describeKinship(a, b, steps).includes('Быт 10:24')) failures.push([a, b]);
          }
        }
      }
      return { positions: rows.length, ranges, crossings, pairs, failures };
    });
    assert.deepEqual(checks.failures, []);
    assert(checks.positions > 100 && checks.ranges > 0 && checks.crossings > 100);
    const input = p.locator('#searchComboInput');
    for (const term of ['', 'Иосиев', 'Иисус', 'Нахор']) {
      await input.fill(term);
      await input.press('Enter');
      assert(await input.evaluate((el) => document.activeElement === el));
    }
    await p.locator('dialog .searchScope select').selectOption('register');
    await input.fill('Нахор');
    await input.press('Enter');
    assert(await input.isVisible());
    await input.press('Escape');
    await go('mode=2d');
    for (const [word, id] of [['Иуду', 'judah'], ['Давидов', 'david'], ['Бенони', 'benjamin']]) {
      await tap('header [data-act=search]');
      await input.fill(word);
      await input.press('Enter');
      await tick();
      assert.equal(await p.evaluate(() => view.id), id);
    }
    for (const pair of ['cainan_2,shelah', 'shelah,cainan_2', 'jesus,matthat_lk2', 'joseph,benjamin']) {
      await go('d=time&person=' + pair.replace(',', '&pair='));
      const text = await p.locator('.pairRoles').innerText();
      if (pair.includes('shelah')) {
        assert.match(text, /Быт 10:24.*Лк 3:35–36/);
        assert.doesNotMatch(text, /брат/);
      } else if (pair.startsWith('jesus')) assert.match(text, /толкование.*На сверке · 1/);
      else {
        assert.match(text, /Иаков.*Рахиль/);
        await tap('[data-x=path2]');
        assert.equal(new URL(p.url()).searchParams.get('via'), 'rachel');
      }
    }
    await go('cluster=atlas&atlasPath=joseph,benjamin');
    assert.equal(await p.evaluate(() => pathReading().steps[0].id), 'jacob');
    await go('mode=3d&chapter=1&step=2');
    await tap('[data-space="0"]');
    assert(!new URL(p.url()).searchParams.has('chapter'));
    await go('guide=sons&plane=2d&birth=5');
    await p.locator('[data-trace=dan]').first().focus();
    await p.keyboard.press('ArrowDown');
    await tick();
    await size(390, 775);
    assert.equal(await p.evaluate(() => document.activeElement.dataset.trace), 'naphtali');
    await p.keyboard.press('ArrowDown');
    await tick();
    assert.equal(await p.evaluate(() => document.activeElement.dataset.trace), 'gad');
    await go('person=jacob');
    for (const [w, h] of [[390, 701], [390, 700], [320, 568]]) {
      await size(w, h);
      assert(await p.locator('#mast [data-branch=rachel]').isVisible());
      const rect = await p.locator('#stage g[data-person=benjamin] rect').boundingBox();
      assert(rect.height >= 32, JSON.stringify(rect));
      const fontSize = await p.locator('#stage g[data-person=benjamin]').evaluate((node) =>
        parseFloat(getComputedStyle(node.previousElementSibling.querySelector('text')).fontSize));
      assert(fontSize >= 13);
    }
    await tap('#reader .expandBtn');
    assert(await p.locator('#reader .familyLinks').isVisible());
    await tap('#reader .expandBtn');
    await tap('.familyView');
    await tap('.familyView');
    assert(await p.locator('#reader .familyLinks').isVisible());
    {
      await go('cluster=atlas');
      await p.locator('svg.atlas g[data-person=abram]').first().focus();
      await p.keyboard.press('ArrowUp');
      await tick();
      const id = await p.evaluate(() => document.activeElement.dataset.person);
      assert(id);
      await size(320, 620);
      assert.equal(await p.evaluate(() => document.activeElement.dataset.person), id);
    }
    await size(1366, 768);
    await go('mode=2d');
    for (const [w, h] of [[1366, 768], [1536, 864], [1440, 900]]) {
      await size(w, h);
      const gaps = await p.locator('.caption .epoch').evaluateAll((els) =>
        els.map((el) => el.getBoundingClientRect().top - el.previousElementSibling.getBoundingClientRect().bottom));
      assert(gaps.length === 6 && gaps.every((n) => n > 3), JSON.stringify(gaps));
    }
    for (const query of ['cluster=atlas', 'mode=3d']) {
      await go(query + '&atlasPath=dan,naphtali');
      const pdf = await p.pdf({ preferCSSPageSize: true });
      assert.equal(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)?.length, 1);
    }
    await size(320, 620);
    await go('person=joshua_lk');
    await tap('.witnessRow');
    assert.equal(await p.locator('.wordStudy mark').innerText(), 'Иосиев');
    await tap('.wordCompare');
    assert.equal(await p.locator('.wordStudy mark').innerText(), 'Иосифов');
    await tap('.wordStudy summary');
    assert.equal(await p.locator('.wordTable button').count(), 19);
    assert.deepEqual(await p.evaluate(() => {
      const bad = [];
      sequences.forEach((s, i) => s.occurrences.forEach((o, n) => {
        openWord(i + ':' + n);
        const box = document.querySelector('.wordStudy');
        const text = Object.values(sources.passages).find(([ref]) => ref === o.ref)[1];
        if (box.querySelector('blockquote').textContent !== text ||
            box.querySelectorAll('mark').length !== 1 || box.querySelector('mark').textContent !== o.sourceForm ||
            box.querySelector('dd button').dataset.person !== o.sourcePersonId ||
            box.scrollWidth > box.clientWidth + 1) bad.push(o.occurrenceId);
      }));
      return bad;
    }), []);

    await size(390, 844);
    await go('mode=3d');
    await tap('.familyJump');
    await tap('[data-family=jacob]');
    await tap('.branchOutline .branchStart');
    assert.equal(new URL(p.url()).searchParams.get('child'), 'reuben');
    await tap('[data-advance="-1"]');
    await tap('#lens [data-act=right]');
    assert.equal(await p.locator('.branchThread polyline').count(), 2);
    assert.deepEqual(await p.locator('.joint[data-person]:visible').evaluateAll(
      (els) => els.map((el) => el.dataset.person).sort()), ['benjamin', 'jacob']);
    const yaw = await p.evaluate(() => view.cam.yaw);
    await tap('#modes [data-mode="2d"]');
    assert.equal(await p.locator('#stage .kinStroke.kinPeer').getAttribute('data-kin-trace'), 'benjamin');
    await tap('[data-act=branch-proof]');
    const verse = await p.locator('dialog').innerText();
    assert.match(verse, /Быт 35:24/);
    assert.match(verse, /Отец · Иаков · Ожидает сверки/);
    assert.match(verse, /Мать · Рахиль · Сверено · Быт 35:16–19/);
    assert.doesNotMatch(verse, /не указан стих/);
    await tap('dialog [data-act=close]');
    const sheet = await p.pdf({ preferCSSPageSize: true });
    assert.equal(sheet.toString('latin1').match(/\/Type\s*\/Page\b/g)?.length, 1);
    await tap('#modes [data-mode="3d"]');
    assert.equal(await p.evaluate(() => view.cam.yaw), yaw);
    await tap('.branchWalk [data-person]');
    assert.equal(await p.evaluate(() => [view.id, reader.hidden].join()), 'benjamin,false');
    await p.goBack();
    await tick();
    assert.equal(await p.evaluate(() => view.child), 'benjamin');
    await p.keyboard.press('Escape');
    await tick();
    assert.equal(await p.evaluate(() => view.child), null);
    await go('person=jacob&layer=rachel&child=dan');
    assert.equal(await p.locator('.branchWalk').count(), 0);
    await go('person=jacob&layer=unknown&child=dan');
    await tap('[data-act=branch-proof]');
    assert.match(await p.locator('dialog').innerText(), /Валла/);
    await tap('dialog [data-act=close]');
    await go('person=jacob&child=benjamin');
    for (const [w, h] of [[320, 568], [740, 360], [1366, 768]]) {
      await size(w, h);
      const failures = await p.evaluate(() => {
        const bad = [];
        for (const { id } of people) {
          const steps = branchSteps(id);
          if (steps.length < 2) continue;
          move({ id, child: steps[0].id }, false);
          for (const step of steps) {
            const frame = stage.getBoundingClientRect();
            const tip = stage.querySelector('g[data-person="' + step.id + '"]')?.getBoundingClientRect();
            const trace = stage.querySelector('.kinStroke.kinPeer');
            if (trace?.dataset.kinTrace !== step.id || view.child !== step.id || !tip ||
                tip.bottom > frame.bottom + 3 || tip.top < frame.top - 2 ||
                tip.left < -2 || tip.right > innerWidth + 2 ||
                document.querySelector('.branchWalk').getBoundingClientRect().bottom > frame.top + 1)
              bad.push([id, step.id, innerWidth]);
            stepBranch(1);
          }
        }
        return bad;
      });
      assert.deepEqual(failures, []);
    }
    // Test the reading the user returns to, not just the URL of the card.
    await size(390, 844);
    await go('person=josech_lk');
    await tap('#reader .witnessRow');
    await tap('.wordCompare');
    await tap('dialog dd button');
    await p.goBack();
    await tick();
    assert.equal(await p.locator('dialog[open] .wordStudy mark').innerText(), 'Иосиев');
    assert(await p.locator('dialog dd button').evaluate((el) => el === document.activeElement));
    await go('person=jacob');
    for (const exit of ['back', 'button']) {
      const depth = await p.evaluate(() => view.depth);
      await tap('#legend [data-act=layers]');
      await tap('dialog .branchStart');
      await tap('[data-advance="-1"]');
      if (exit === 'back') await p.goBack();
      else await tap('[data-act=branch-end]');
      await p.waitForFunction(() => view.id === 'jacob' && !view.child);
      assert.equal(await p.evaluate(() => view.depth), depth);
      assert.equal(new URL(p.url()).search, '?person=jacob');
    }
    await go('person=jacob&child=judah');
    const proofLabel = await p.locator('[data-act=branch-proof]').innerText();
    assert.match(proofLabel, /Мф 1:2 · Сверено/);
    assert.doesNotMatch(proofLabel, /Быт 35:23/);
    assert.deepEqual(await p.evaluate(() => sceneNotes()), [
      'Отец · Иаков · Сверено · Мф 1:2', 'Мать · Лия · Сверено · Быт 29:35',
    ]);
    await tap('[data-act=branch-proof]');
    assert.match(await p.locator('dialog').innerText(), /Быт 35:23/);
    await tap('dialog [data-act=close]');
    for (const [w,h] of [[568,320],[667,320],[740,360],[844,390],[390,844]]) {
      await size(w,h);
      const chart = await p.evaluate(() => {
        const cells = [...stage.querySelectorAll('g[data-person]:has(.cellOutline)')];
        const bounds = cells.map((el) => el.previousElementSibling.querySelector('text').getBoundingClientRect());
        const overlap = bounds.some((a,i) => bounds.slice(i+1).some((b) =>
          a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom));
        const wrong = cells.some((el,i) => {
          const r = bounds[i];
          return document.elementFromPoint(r.left+r.width/2, r.top+r.height/2)?.closest('[data-person]') !== el;
        });
        return [cells.length, overlap, wrong];
      });
      assert.deepEqual(chart,[12,false,false], 'sons at ' + w + ' × ' + h);
    }
    // Read the downloaded bytes outside the app. In the previous regression
    // all names remained in the XML but were behind opaque focus paths.
    for (const [person, name, images] of [['jacob','Иаков',5],['jesus','Иисус Христос',1]]) {
      await go('person=' + person);
      const [file] = await Promise.all([p.waitForEvent('download'),
        p.locator('#reader [data-act="export-svg"]').first().click()]);
      const data = await require('node:fs/promises').readFile(await file.path(), 'utf8');
      await p.goto('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(data));
      await tick();
      assert.equal(await p.locator('parsererror,.kinStroke,.hit,.cellOutline,[role=button]').count(),0);
      assert.equal(await p.locator('image[href^="data:image/"]').count(),images);
      const labels = await p.locator('svg text').allTextContents();
      assert(labels.includes(name));
      if (person === 'jacob') {
        for (const son of ['Рувим','Симеон','Левий','Иуда','Дан','Неффалим','Гад','Асир',
          'Иссахар','Завулон','Иосиф','Вениамин']) assert(labels.includes(son),son);
      }
    }
    assert.deepEqual(errors, []);
    console.log(file, checks);
  } finally {
    await browser.close();
  }
}
run(process.argv[2]).catch((e) => { console.error(e); process.exitCode = 1; });
