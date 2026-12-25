import fs from 'node:fs';
const base = process.argv[2]; const tag = process.argv[3];
const pw = await import('/tmp/pw/node_modules/playwright/index.mjs');
const C = (await import('/tmp/pw/node_modules/@sparticuz/chromium/build/index.js')).default;
const browser = await pw.chromium.launch({ headless:true, executablePath: await C.executablePath(), args:['--no-sandbox','--disable-dev-shm-usage'] });
const rows=[];
for (const w of [1119,1120,1121,1360,1440]) {
  const ctx = await browser.newContext({ viewport:{width:w,height:900}, deviceScaleFactor:1, locale:'ru-RU', reducedMotion:'reduce' });
  const p = await ctx.newPage();
  await p.route('**/*', r => new URL(r.request().url()).hostname==='127.0.0.1' ? r.continue() : r.abort());
  await p.goto(base + '/articles/dzhon-gill-chast-2-uchenyi/', { waitUntil:'load' }); await p.waitForTimeout(1200);
  const m = await p.evaluate(`(() => {
    const vis = el => { if(!el) return null; const b=el.getBoundingClientRect(); const s=getComputedStyle(el); return (b.width>0&&b.height>0&&s.display!=='none'&&s.visibility!=='hidden') ? {w:+b.width.toFixed(2), x:+b.left.toFixed(2)} : null; };
    const body = document.querySelector('.article-body');
    const rail = [...document.querySelectorAll('[class*=rail]')].map(e=>({c:e.className.toString().slice(0,40), r:vis(e)})).filter(x=>x.r);
    return { vw: innerWidth, article: body?+body.getBoundingClientRect().width.toFixed(2):null,
      rails: rail.slice(0,3), outlineVisible: !!vis(document.querySelector('#npUOutline')),
      overflow: Math.max(0, document.documentElement.scrollWidth - innerWidth) };
  })()`);
  rows.push({ w, ...m }); await ctx.close();
}
await browser.close();
fs.writeFileSync(`/tmp/audition/desk-${tag}.json`, JSON.stringify(rows,null,1));
for (const r of rows) console.log(`${String(r.w).padStart(4)} | article ${r.article} | rail ${r.rails[0]?r.rails[0].r.w:'-'} @${r.rails[0]?r.rails[0].r.x:'-'} | outline ${r.outlineVisible} | ovf ${r.overflow}`);
