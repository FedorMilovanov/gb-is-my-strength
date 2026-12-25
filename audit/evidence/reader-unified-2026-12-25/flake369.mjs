import fs from 'node:fs'; import crypto from 'node:crypto';
const pw = await import('/tmp/arena-webkit-clean3/node/node_modules/playwright/index.mjs');
const env = { NODE_PATH:'/tmp/arena-webkit-clean3/node/node_modules', PLAYWRIGHT_BROWSERS_PATH:'/tmp/arena-webkit-clean3/browsers',
  ARENA_WEBKIT_LIBS_ROOT:'/tmp/arena-webkit-clean3/libs', ARENA_WEBKIT_BROWSER_DIR:'/tmp/arena-webkit-clean3/browsers/webkit-2388',
  ARENA_WEBKIT_STATE_DIR:'/tmp/arena-webkit-clean3/.cache' };
const b = await pw.webkit.launch({ headless:true, executablePath:'/tmp/arena-webkit-clean3/launcher.sh', env:{...process.env, ...env} });
const out=[];
for (let i=0;i<6;i++){
  const ctx = await b.newContext({ viewport:{width:369,height:844}, deviceScaleFactor:1, locale:'ru-RU', reducedMotion:'reduce', hasTouch:true, isMobile:true });
  const p = await ctx.newPage();
  await p.route('**/*', r => new URL(r.request().url()).hostname==='127.0.0.1' ? r.continue() : r.abort());
  await p.goto('http://127.0.0.1:8899/articles/dzhon-gill-chast-2-uchenyi/', {waitUntil:'load'});
  await p.waitForTimeout(1500);
  const box = await p.evaluate(`(() => { const t=document.querySelector('.mobile-top-bar .reader-mobile-menu-trigger'); const s=t&&t.querySelector('span'); const r=e=>{const b=e.getBoundingClientRect(); return [ +b.left.toFixed(3), +b.right.toFixed(3), +b.width.toFixed(3) ];}; return { span: s?r(s):null, trigger: t?r(t):null, font: s?getComputedStyle(s).fontSize:null }; })()`);
  const f = `/tmp/audition/flake-${i}.png`; await p.screenshot({ path:f });
  out.push({ i, sha: crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex').slice(0,12), ...box });
  await ctx.close();
}
await b.close();
console.log(JSON.stringify(out,null,1));
