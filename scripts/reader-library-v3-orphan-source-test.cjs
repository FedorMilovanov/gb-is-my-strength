#!/usr/bin/env node
'use strict';
// Regression: historical quotes/notes without a source URL are not the homepage.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium,firefox,webkit}=require('playwright');
const root=path.resolve(__dirname,'..');
const route='/articles/reader-library-orphan-test/';
const html=[
'<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">',
'<title>Library URL regression</title><style>body{margin:0;font:18px Georgia,serif}',
'article{max-width:680px;margin:50px auto;min-height:850px}',
'.hmbar{position:fixed;bottom:0;right:0;display:flex;height:56px}',
'.hmbar button{min-width:46px}</style></head>',
'<body><main><article data-pagefind-body><h1>Test article</h1><h2 id="section">Section</h2><p>Text of a test article.</p></article></main>',
'<div class="hmbar"><button id="hmShareBtn" type="button">Share</button></div>',
'<script src="/src/runtime/favorite-store.js"></script><script src="/js/highlights.js"></script>',
'</body></html>'].join('');
const fixture={
 quotes:[
  {id:'orphan-q',text:'Historic quotation without a source link.',articleTitle:'Legacy source without URL',savedAt:1780000000000},
  {id:'valid-q',text:'Quotation with canonical source.',articleTitle:'Valid source',url:'/articles/valid-source/',savedAt:1780000000001}
 ],
 notes:[
  {id:'orphan-n',text:'Historic note without URL.',articleTitle:'Legacy source without URL',url:'   ',savedAt:1780000000002}
 ]
};
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://localhost'), full=path.resolve(root,u.pathname.replace(/^\/+/, ''));
 if ((u.pathname.startsWith('/js/')||u.pathname.startsWith('/src/')||u.pathname.startsWith('/css/'))&&full.startsWith(root+path.sep)&&fs.existsSync(full)){
   res.writeHead(200,{'Content-Type':full.endsWith('.css')?'text/css;charset=utf-8':'text/javascript;charset=utf-8','Cache-Control':'no-store'});
   fs.createReadStream(full).pipe(res);return;
 }
 res.writeHead(200,{'Content-Type':'text/html;charset=utf-8'});res.end(html);
});
async function check(name,engine,base) {
 const browser=await engine.launch();
 const context=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block'});
 await context.addInitScript(d=>{
   localStorage.setItem('gb-highlights-v1',JSON.stringify(d.quotes));
   localStorage.setItem('gb-reader-notes-v1',JSON.stringify(d.notes));
 },fixture);
 const page=await context.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.goto(base+route);
  await page.locator('#gb-hl-fab').click();
  await page.locator('.gb-hl-item').first().waitFor({timeout:15000});
  const items=await page.evaluate(()=>window.GBReaderLibrary.getLibrary());
  assert.equal(items.filter(x=>x.id==='orphan-q'||x.id==='orphan-n').length,2);
  assert(items.filter(x=>x.id==='orphan-q'||x.id==='orphan-n').every(x=>x.url===''),'empty or whitespace-only legacy source URLs must remain empty');
  await page.locator('[data-library-tab="source"]').click();
  assert.equal(await page.locator('.gb-hl-source-group').count(),2);
  const orphan=page.locator('.gb-hl-source-group').filter({has:page.locator('.gb-hl-source-title', {hasText:'Legacy source without URL'})});
  assert.equal(await orphan.count(),1,'orphan records remain visible and grouped');
  assert.equal(await orphan.locator('a[href]').count(),0,'no fabricated home link');
  assert.equal(await orphan.locator('[data-research-action="start-reading"],[data-research-action="finish-reading"]').count(),0,'no reading-state controls without canonical URL');
  const valid=page.locator('.gb-hl-source-group').filter({has:page.locator('.gb-hl-source-title', {hasText:'Valid source'})});
  assert.equal(await valid.count(),1);
  assert.equal(await valid.locator('a[href="/articles/valid-source"]').count(),1,'canonical article link unchanged');
  await valid.locator('[data-research-action="start-reading"]').click();
  const reading=await page.evaluate(()=>JSON.parse(localStorage.getItem('gb-library-reading-v1')||'{}'));
  assert.deepEqual(Object.keys(reading),['/articles/valid-source'],'only genuine article gets reading status');
  assert.deepEqual(errors,[]);
  console.log('PASS '+name+' orphan source preserved, no fake link/status, valid route works');
 } finally {await browser.close();}
}
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const base='http://127.0.0.1:'+server.address().port;
 try {
  for(const [name,engine] of [['chromium',chromium],['firefox',firefox],['webkit',webkit]]) await check(name,engine,base);
  console.log('READER LIBRARY ORPHAN SOURCE: 3/3 PASS');
 } finally {server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;server.close()});

