import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {fileURLToPath} from 'node:url';
import {chromium,webkit} from 'playwright';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const dist=path.join(root,'dist');
const shots=process.env.READER_STRUCTURED_SHOTS||path.join(root,'.cache','reader-w82-structured-shots');
fs.mkdirSync(shots,{recursive:true});
const mime={'.html':'text/html;charset=utf-8','.css':'text/css','.js':'application/javascript','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.woff2':'font/woff2'};
const server=http.createServer((req,res)=>{try{const u=decodeURIComponent(new URL(req.url,'http://local').pathname);const f=path.resolve(dist,'.'+(u.endsWith('/')?u+'index.html':u));const rel=path.relative(dist,f);if(rel.startsWith('..')||path.isAbsolute(rel)||!fs.existsSync(f)){res.writeHead(404).end();return;}res.writeHead(200,{'content-type':mime[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res)}catch(e){res.writeHead(500).end(String(e))}});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const url='http://127.0.0.1:'+server.address().port+'/articles/dzhon-gill-istoricheskiy-kontekst/';
let passed=0;
try{
 for(const [name,drv] of Object.entries({chromium,webkit})){
  const b=await drv.launch();
  for(const width of [320,390,430,768,1440])for(const theme of ['light','dark']){
   const ctx=await b.newContext({viewport:{width,height:844},isMobile:width<500,hasTouch:width<500,serviceWorkers:'block',reducedMotion:'reduce'});
   const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
   const response=await p.goto(url,{waitUntil:'domcontentloaded',timeout:25000});
   assert.equal(response?.status(),200);
   if(theme==='dark')await p.evaluate(()=>document.documentElement.classList.add('dark'));
   await p.waitForTimeout(80);
   const x=await p.evaluate(()=>{
    const ts=[...document.querySelectorAll('article.article-body table[data-responsive-layout="stacked-prose"]')];
    return {overflow:document.documentElement.scrollWidth-innerWidth,tables:ts.map(t=>{
      const rect=t.getBoundingClientRect(),pr=t.parentElement.getBoundingClientRect();
      const headings=[...t.querySelectorAll('thead th')].map(x=>x.textContent.trim());
      const rows=[...t.querySelectorAll('tbody tr')],cells=rows.flatMap(tr=>[...tr.querySelectorAll('td')]);
      const labels=rows.every(tr=>[...tr.querySelectorAll('td')].every((td,i)=>td.dataset.label===headings[i]));
      const before=getComputedStyle(cells[1],'::before');
      return {rows:rows.length,cells:cells.length,labels,width:rect.width,parentWidth:pr.width,
        scroll:t.parentElement.scrollWidth-t.parentElement.clientWidth,
        tbody:getComputedStyle(t.tBodies[0]).display,row:getComputedStyle(rows[0]).display,cell:getComputedStyle(cells[0]).display,
        pseudoDisplay:before.display,pseudoPosition:before.position,
        allVisible:cells.every(c=>{const z=c.getBoundingClientRect();return z.width>0&&z.height>0&&z.left>=-1&&z.right<=innerWidth+1})};
    })};
   });
   const tag=name+' '+width+' '+theme;
   assert.equal(x.tables.length,7,tag+' 7 tables');
   assert.equal(x.tables.reduce((n,t)=>n+t.rows,0),34,tag+' 34 authored rows');
   assert.equal(x.tables.reduce((n,t)=>n+t.cells,0),97,tag+' 97 authored cells');
   assert.ok(x.tables.every(t=>t.labels),tag+' exact labels');
   assert.equal(x.overflow,0,tag+' document overflow');
   if(width<=700){
    assert.ok(x.tables.every(t=>t.tbody==='grid'&&t.row==='grid'&&t.cell==='block'),tag+' CSS card reflow');
    assert.ok(x.tables.every(t=>t.width<=t.parentWidth+1&&t.scroll<=1&&t.allVisible),tag+' no hidden table content');
    assert.ok(x.tables.every(t=>t.pseudoDisplay==='block'&&t.pseudoPosition==='static'),tag+' labels static and visible');
   }else assert.ok(x.tables.every(t=>t.tbody!=='grid'),tag+' desktop table kept');
   const aria=await p.locator('table[data-responsive-layout]').nth(1).ariaSnapshot();
   assert.ok(aria.includes('table:')&&aria.includes('rowgroup:')&&aria.includes('cell "'),tag+' AX roles');
   if(theme==='light'&&[320,390,1440].includes(width)){
     await p.locator('table[data-responsive-layout]').nth(1).scrollIntoViewIfNeeded();
     await p.screenshot({path:path.join(shots,name+'-'+width+'-context.jpg'),type:'jpeg',quality:75});
   }
   assert.deepEqual(errors,[],tag+' JS errors');
   passed++;
   await ctx.close();
  }
  const ctx=await b.newContext({viewport:{width:390,height:844},javaScriptEnabled:false});
  const p=await ctx.newPage();await p.goto(url,{waitUntil:'domcontentloaded'});
  const nojs=await p.evaluate(()=>{let t=document.querySelector('table[data-responsive-layout]');return {body:getComputedStyle(t.tBodies[0]).display,labels:[...t.querySelectorAll('tbody td')].every(x=>!!x.dataset.label)}});
  assert.equal(nojs.body,'grid',name+' no JS cards');assert.ok(nojs.labels);
  await p.emulateMedia({media:'print'});
  const pr=await p.evaluate(()=>{let t=document.querySelector('table[data-responsive-layout]');return {table:getComputedStyle(t).display,head:getComputedStyle(t.tHead).display}});
  assert.equal(pr.table,'table',name+' print table');assert.equal(pr.head,'table-header-group',name+' print heading');
  passed+=2;await ctx.close();await b.close();
 }
}finally{await new Promise(ok=>server.close(ok))}
console.log(JSON.stringify({passed,shots}));
