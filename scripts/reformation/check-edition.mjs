// Run against the temporary Astro output served on 127.0.0.1 only.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const url = new URL('/reformation/', process.argv[2]);
assert.equal(url.hostname, '127.0.0.1');
assert.equal(url.protocol, 'http:');
const browser = await chromium.launch({
  executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || undefined,
  args:['--disable-gpu','--disable-software-rasterizer','--disable-gpu-compositing'],
});
const errors = [];
const ready = () => document.body.classList.contains('np-w57-ready') &&
  window.__NP_UNIVERSAL_PREVIEW__?.ready && window.__NP_W57_ANNOTATIONS__?.ready;
async function check(path, width, cover) {
  const page = await browser.newPage({viewport:{width,height:840},reducedMotion:'reduce',
    colorScheme:width < 1121 || width===1359 ? 'dark' : 'light'});
  try {
    page.on('pageerror', e => errors.push(path+' '+e.message));
    page.on('response', r => { if (r.status()>=400) errors.push(r.url()); });
    const leaf = path !== url.pathname;
    const desktop = leaf && width >= 1121;
    await page.goto(new URL(path,url).href);
    if (desktop) await page.waitForFunction(ready,null,{timeout:15000});
    await page.evaluate(() => document.fonts.ready);
    const image = page.locator('[data-reader-cover-fit] img');
    assert.equal(await image.count(),1);
    assert(await image.evaluate(i => i.complete && i.naturalWidth===+i.getAttribute('width') &&
      i.naturalHeight===+i.getAttribute('height') && i.offsetWidth>0));
    const src = await image.getAttribute('src');
    if (cover) assert.equal(src,cover);
    assert.equal(await page.locator('meta[property="og:image"]').getAttribute('content'),src);
    if (leaf) {
      assert.equal(await page.locator('[data-gb-reader-desktop-bootstrap]').count(),1);
      assert((await page.locator('.gbs2-current').getAttribute('style')).includes(src));
      assert.equal(await page.locator('[data-fc-action="play"]:visible').count(),1);
      await page.evaluate(() => window.scrollTo(0,document.documentElement.scrollHeight/2));
      await page.waitForTimeout(300);
      assert.equal(Boolean(await page.evaluate(ready)),desktop,path+' at '+width);
    }
    assert(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1),path+' overflow at '+width);
    console.log(path,width,desktop?'W57':leaf?'mobile':'title',src);
    if (!leaf) return [src,await page.locator('.rf-contents a').evaluateAll(links =>
      links.map(a=>[a.pathname,a.querySelector('img')?.getAttribute('src')]))];
  } finally { await page.close(); }
}

try {
  const [title, parts] = await check(url.pathname,1440);
  assert.equal(parts.length,14);
  assert.equal(new Set([title,...parts.map(p=>p[1])]).size,15);
  await check(url.pathname,320,title);
  for (const [path,src] of parts) {
    assert(src && path.startsWith(url.pathname));
    if (process.argv[3] && !path.includes(process.argv[3])) continue;
    const widths = path.endsWith('/zurich/') ? [320,390,1120,1121,1359,1360,1440] : [390,1440];
    for (const w of widths) await check(path,w,src);
  }
  assert.deepEqual(errors,[]);
} finally { await browser.close(); }
