// Browser regressions from AUDIT-PLATES-2027-01-01.md. Run for each cut.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
async function run(file) {
  const b = await chromium.launch({executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--disable-webgl','--disable-gpu']});
  try {
    const p = await b.newPage({viewport:{width:1280,height:792},hasTouch:true,reducedMotion:'reduce'});
    const errors = [];
    p.on('pageerror', err => errors.push(err.message));
    p.setDefaultTimeout(7500);
    const q = s => p.locator(s).first();
    const param = name => new URL(p.url()).searchParams.get(name);
    const tick = () => p.evaluate(async () => {
      await document.fonts.ready;
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    const go = async query => { await p.goto(pathToFileURL(file).href + '?' + query); await tick(); };
    const screen = async (width,height) => { await p.setViewportSize({width,height}); await tick(); };
    await go('mode=kings&king=joash-judah');
    const onScreen = el => {
      const r = el.getBoundingClientRect(), a = el.parentElement.getBoundingClientRect();
      return r.top >= a.top - 1 && r.bottom <= a.bottom + 1;
    };
    assert(await q('.reign[aria-current=true]').evaluate(onScreen));
    await q('#reignSearch').fill('Амос');
    await q('.showKing').click();
    assert.equal(await q('.reign:focus').getAttribute('data-king'),'joash-judah');
    const events = await p.evaluate(() => timeline.events.map(e => [e.id,-e.year + ' · ' + e.label]));
    assert.equal(events.length,23);
    for (const keyboard of [false,true]) {
      await screen(keyboard ? 960 : 1280, 792);
      const choose = async el => {
        if (keyboard) await el.press('Enter');
        else {
          await el.scrollIntoViewIfNeeded();
          const r = await el.boundingBox();
          await p.mouse.click(r.x + r.width / 2, r.y + r.height / 2);
        }
        await tick();
      };
      for (const [id,label] of events) {
        const pins = p.locator('.kEvent');
        const i = await pins.evaluateAll((els,name) =>
          els.findIndex(el => el.title.split('\n').includes(name)), label);
        assert(i >= 0, label);
        const pin = pins.nth(i);
        await choose(pin);
        assert.equal(await pin.getAttribute('aria-pressed'),'true');
        assert.equal(await q('.yearMark').textContent(),label.split(' · ')[0]);
        assert.equal(param('kfilter'),id,label);
        assert.equal(await q('#reignFilter').inputValue(),id);
      }
    }
    await go('mode=kings&kfilter=gilboa-battle');
    for (const [w,h] of [[1280,792],[390,844],[568,320],[320,568]]) {
      await screen(w,h);
      const chart = await p.evaluate(() => {
        const axis = document.querySelector('.yearMark').getBoundingClientRect();
        const mid = axis.x + axis.width / 2;
        return [...document.querySelectorAll('.reign')].map(row => {
          const bar = row.querySelector('.timeRule i').getBoundingClientRect();
          return [row.dataset.king,row.querySelector('.phase').textContent,
            Math.abs((row.dataset.king === 'saul' ? bar.right : bar.left) - mid) < 1,
            bar.width / row.querySelector('.timeRule').clientWidth > .3];
        });
      });
      assert.deepEqual(chart,[['saul','Конец правления',true,true],['david','Начало правления',true,true]]);
    }
    await screen(390,844);
    await q('.kEvent[aria-pressed=true]').press('ArrowRight');
    await q('.kEvent:focus').press('Enter');
    await tick();
    assert.equal(await q('.yearMark').textContent(),'1003');
    await q('.reignIntro button').tap();
    assert.equal(await q('#reignFilter').inputValue(),'all');
    await go('mode=2d');
    await q('header [data-act=search]').tap();
    const input = q('#searchComboInput');
    let expected;
    for (const word of ['Лк 3:26','Лк. 3:26','Луки 3:26']) {
      await input.fill(word);
      const list = await p.locator('#results .entry').allInnerTexts();
      assert.equal(list.length,5);
      assert(list.every(entry => entry.includes('Лк 3:26')));
      assert.deepEqual(list,expected || list);
      expected = list;
    }
    await input.fill('Дина');
    assert.equal(await q('#results .entry').getAttribute('data-rp-key'),'dinah');
    await input.press('Enter');
    await q('.readingPanel').waitFor();
    assert.equal(param('spot'),'dinah');
    await q('[data-rp-close]').tap();
    await q('.readingPanel').waitFor({state:'detached'});
    await input.fill('Иосиф Лк. 3:26');
    await input.press('Enter');
    assert.equal(param('person'),'josech_lk');
    await go('person=jacob');
    await q('#reader .expandBtn').tap();
    await q('#reader [data-sheet]').tap();
    await q('.sheetListToggle').tap();
    const laban = q('.sheetMobileList button[data-person=laban]');
    await laban.tap();
    assert.equal(param('person'),'laban');
    await q('#mast .back').tap();
    await laban.waitFor();
    assert(await laban.evaluate(el => document.activeElement === el));
    await screen(320,568);
    await go('guide=sons&plane=2d&birth=5');
    await q('#bookGuide [data-rp=births]').tap();
    await q('[data-spot=dan]').tap();
    assert(await q('.rpText blockquote').evaluate(el =>
      el.getBoundingClientRect().bottom <= el.closest('dialog').getBoundingClientRect().bottom));
    await q('[data-rp-return]').tap();
    assert(await q('[data-spot=dan]').evaluate(el => el === document.activeElement));
    for (const [w,h,id,n] of [[320,568,'japheth',7],[740,360,'jacob',12]]) {
      await screen(w,h);
      await go('person=' + id);
      const hits = await p.evaluate(() => [...document.querySelectorAll('#stage g[data-person] .hit')]
        .map(el => {
          const r = el.getBoundingClientRect();
          return [el.parentNode.dataset.person,r.height,[.2,.5,.8].every(y =>
            el.parentNode.contains(document.elementFromPoint(r.x+r.width/2,r.y+y*r.height)))];
        }));
      assert(hits.length >= n);
      for (const [name,height,ok] of hits.slice(-n)) assert(height >= 23.99 && ok, name + ' ' + height);
    }
    const notes = await p.evaluate(() => [reading('japheth'),reading('reuben'),readingRef('phinehas'),
      ...['issachar','zebulun','dan','gad','asher'].map(id => reading(id))]);
    assert.match(notes[0],/восемь.*семь.*Елиса/);
    assert.match(notes[1],/сыновьям Иосифа.*Иуды.*вождь/);
    assert.match(notes[2],/Пс 105:30–31/);
    assert(!notes.slice(3).some(text => text.includes('«')));
    assert.deepEqual(errors,[]);
    console.log('PASS',file,'23 events × mouse and keyboard, mobile, text');
  } finally { await b.close(); }
}
run(process.argv[2]).catch(e => { console.error(e); process.exitCode = 1; });
