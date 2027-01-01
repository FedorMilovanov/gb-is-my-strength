#!/usr/bin/env node
// Offline interaction tests for the review build. No HTTP server or public assets needed.
import assert from 'node:assert/strict';
import {mkdtempSync, writeFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import {generate} from './atlas-shvatim-study.mjs';
const require = createRequire(import.meta.url);
const {chromium} = require('playwright');
const {regions} = require('../karty/shvatim/route.json');
const folder = mkdtempSync(join(tmpdir(),'atlas-shvatim-'));
const file = join(folder,'shvatim.html');
const url = pathToFileURL(file).href;
const report = {profiles:[]};
let browser;
try {
  writeFileSync(file,generate());
  browser = await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
    args:['--disable-gpu','--disable-dev-shm-usage','--num-raster-threads=1']});
  report.browser = browser.version();
  for (const [width,height] of [[390,844],[1440,900],[320,568],[1024,768]]) {
    const mobile = width < 500;
    const p = await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile,offline:true});
    const errors = [];
    p.on('pageerror',e=>errors.push(e.message));
    p.setDefaultTimeout(7500);
    const tap = async selector => mobile ? p.locator(selector).tap() : p.locator(selector).click();
    const card = async id => {
      const current = await p.evaluate(()=>[
        document.querySelector('article:not([hidden])')?.id,
        document.querySelector('.item[aria-current]')?.dataset.id,
        document.querySelector('.callout[aria-current]')?.dataset.id,
        document.querySelectorAll('article:not([hidden])').length,
        document.documentElement.scrollWidth <= innerWidth
      ]);
      assert.deepEqual(current,[id,id,id,1,true],width+' selected '+id+' got '+JSON.stringify(current));
    };
    await p.goto(url);
    await card('manasseh_w');
    assert.equal(await p.locator('.paired[data-zone=manasseh_e]').count(),1);
    await tap('#theme');
    assert.equal(await p.locator('body.dark').count(),1);
    await tap('#guide');
    assert.equal(await p.locator('dialog[open]').count(),1);
    await p.keyboard.press('Escape');
    assert.equal(await p.locator('dialog[open]').count(),0);
    await tap('#theme');
    await p.locator('.map').scrollIntoViewIfNeeded();
    for(const {id,labelPos} of regions){
      const xy = await p.evaluate(([x,y])=>{
        const pt = new DOMPoint(x,y).matrixTransform(document.querySelector('.map').getScreenCTM());
        return [pt.x,pt.y,document.elementFromPoint(pt.x,pt.y)?.dataset.zone];
      },labelPos);
      assert.equal(xy[2],id,'region target '+id);
      if (mobile) await p.touchscreen.tap(xy[0],xy[1]);
      else await p.mouse.click(xy[0],xy[1]);
      await card(id);
    }
    const counts = {};
    for (const [mode,expected] of [['land',13],['refuge',6],['event',5]]) {
      await tap('[data-tab='+mode+']');
      const labels = p.locator('.callout:visible');
      const ids = await labels.evaluateAll(links=>links.map(a=>a.dataset.id));
      assert.equal(ids.length,expected);
      assert.equal(await p.locator('.item:visible').count(),expected);
      assert.equal(await p.locator('.pin:visible').count(),mode==='refuge'?0:mode==='event'?4:expected);
      if(mode==='event'){
        assert.equal(await p.locator('[data-id=hazor_conquest] .context').getAttribute('d'),
          regions.find(r=>r.id==='naphtali').d);
        assert.equal(await p.locator('[data-id=hazor_conquest] .pin').count(),0);
      }
      const bad = await labels.evaluateAll(links=>links.filter(a=>{
        const box = a.querySelector('.rail').getBoundingClientRect();
        const t = a.querySelector('.name').getBoundingClientRect();
        return t.right > box.right || t.left < box.left || box.left < 0 || box.right > innerWidth;
      }).map(a=>a.dataset.id));
      assert.deepEqual(bad,[]);
      for (const id of ids){
        await tap('.callout[data-id="'+id+'"] .rail');
        await card(id);
      }
      counts[mode]=ids.length;
      await tap('#next');
      await card(ids[0]);
      await tap('#prev');
      await card(ids.at(-1));
    }
    await tap('[data-tab=land]');
    const link = p.locator('.item[data-id=manasseh_w]');
    await link.focus();
    await p.keyboard.press('Enter');
    await card('manasseh_w');
    await tap('#manasseh_w .related');
    await card('manasseh_e');
    await p.goBack();
    await p.waitForSelector('#manasseh_w:visible');
    await card('manasseh_w');
    await link.focus();
    await p.keyboard.press('Home');
    await p.keyboard.press('ArrowDown');
    await p.keyboard.press('Enter');
    await card('naphtali');
    await p.goto(url+'#refuge-judah');
    await p.waitForSelector('#refuge-judah:visible');
    await card('refuge-judah');
    await p.emulateMedia({media:'print'});
    assert.equal(await p.locator('article:visible').count(),24);
    assert.equal(await p.locator('.callout:visible').count(),13);
    assert.deepEqual(errors,[]);
    report.profiles.push({width,height,mobile,counts,areaHits:regions.length,keyboard:true,back:true,print:24,errors});
    await p.close();
  }
  const fallback = await browser.newPage({javaScriptEnabled:false,offline:true,viewport:{width:360,height:800}});
  await fallback.goto(url);
  assert.equal(await fallback.locator('article:visible').count(),24);
  assert.equal(await fallback.locator('nav a:visible').count(),24);
  assert.equal(await fallback.locator('blockquote').count(),18);
  report.noJS = {articles:24,links:24,quotes:18};
  console.log(JSON.stringify(report,null,2));
} finally {
  await browser?.close();
  rmSync(folder,{recursive:true,force:true});
}
