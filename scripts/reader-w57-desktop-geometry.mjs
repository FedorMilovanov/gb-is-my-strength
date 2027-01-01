// Run after a local build. Exercise the real Product controls on both article layouts.
import { strict as assert } from 'node:assert';
import { existsSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { chromium, webkit } from 'playwright';

const dist = resolve(process.argv[2] || 'dist');
const engine = process.argv.includes('--webkit') ? webkit : chromium;
const site = 'https://gospod-bog.ru';
const browser = await engine.launch({ headless:true });
const pages = ['krajne-li-isporcheno-serdce', 'hermenevticheskaya-otsenka-hristotsentrichnoy-germenevtiki'];
try {
  for (const slug of pages) {
    const page = await browser.newPage({
      viewport:{width:1440,height:840}, reducedMotion:'reduce', serviceWorkers:'block'
    });
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    // Keep tests offline, including analytics and audio.
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      const file = resolve(dist, '.' + decodeURIComponent(url.pathname) + (url.pathname.endsWith('/') ? 'index.html' : ''));
      if (url.origin !== site || !file.startsWith(dist + sep) || !existsSync(file)) return route.abort();
      return route.fulfill({ path:file });
    });
    await page.goto(site + '/articles/' + slug + '/', { waitUntil:'domcontentloaded' });
    await page.waitForSelector('body.np-w57-ready');
    const deny = page.getByRole('button', {name:'Отклонить',exact:true}).first();
    if (await deny.isVisible()) await deny.click();
    const play = page.locator('.gb-ember:visible');
    const menu = page.locator('.gb-ember-expand.is-open:visible');
    const rate = page.locator('.gbs-rail-spdbadge:visible,.gb-ember-speed-echo:visible');
    for (const inline of [false,true]) {
      if (inline) await page.locator('#npUEdgeToggle:visible').click();
      await page.waitForSelector(inline ? 'body.np-u-inline-header-actions' : 'body.np-u-hide-right');
      for (const [width,height] of [[1121,640],[1199,600],[1200,650],[1366,768],[1440,840],[1440,300]]) {
        const label = [engine.name(),slug,inline?'header':'rail',width,height].join(' ');
        await page.setViewportSize({width,height});
        await page.mouse.move(8,10);
        await play.hover();
        await menu.waitFor();
        const facts = await menu.evaluate(panel => {
          const buttons = [...panel.querySelectorAll('[data-speed]')];
          const rects = buttons.map(b => b.getBoundingClientRect());
          const hits = rects.map((r,i) => buttons[i].contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)));
          return {
            rates:buttons.map(b=>Number(b.dataset.speed)), hits,
            inside:rects.every(r => r.y >= 0 && r.bottom <= innerHeight && r.x >= 0 && r.right <= innerWidth),
            stacked:rects.every((r,i) => !i || rects[i-1].bottom <= r.top + .5)
          };
        });
        assert.deepEqual(facts.rates,[.75,1,1.25,1.5,1.75,2],label);
        assert.ok(facts.inside && facts.stacked && facts.hits.every(Boolean),label+' '+JSON.stringify(facts));
        const value = (await rate.textContent()).includes('1.25') ? '1' : '1.25';
        await menu.locator('[data-speed="'+value+'"]').click();
        await menu.waitFor({state:'hidden'});
        assert.equal((await rate.textContent()).trim(),value+'×',label);
        const box = await play.boundingBox(), badge = await rate.boundingBox();
        assert.ok(Math.abs((badge.x+badge.width/2)-(box.x+box.width/2)-6)<1.1,label+' detached badge');
        assert.ok(badge.y < box.y+box.height && badge.y > box.y+box.height/2,label+' vertical alignment');
        if (inline) {
          const title = await page.locator('.np-u-argon-right-heading:visible').boundingBox();
          assert.ok(title.x >= badge.x+badge.width || title.y >= badge.y+badge.height,label+' title');
        }
        console.log('PASS',label,value);
      }
      await page.mouse.move(8,10);
      await play.focus();
      await menu.waitFor();
      // Re-enter immediately after selection, before either close timer fires.
      // The next keyboard action must still belong to the same radiogroup.
      const active = await menu.locator('[aria-checked="true"][data-speed]').getAttribute('data-speed');
      await menu.locator('[data-speed="'+active+'"]').evaluate(button => {
        const opener = button.closest('.gb-ember-wrap').querySelector('.gb-ember');
        button.focus();
        button.click();
        opener.focus();
      });
      await page.waitForTimeout(330);
      assert.equal(await play.getAttribute('aria-expanded'),'true',slug+' stale close on focus re-entry');
      await page.keyboard.press('Tab');
      assert.ok(await menu.evaluate(panel => panel.contains(document.activeElement)),slug+' Tab');
      await page.keyboard.press('Escape');
      await menu.waitFor({state:'hidden'});
      assert.equal(await play.getAttribute('aria-expanded'),'false');
    }
    assert.deepEqual(errors,[]);
    await page.close();
  }
} finally {
  await browser.close();
}
