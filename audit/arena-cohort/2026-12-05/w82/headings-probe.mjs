import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import { chromium } from 'playwright';
const DIST=process.argv[2];
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2'};
const server=http.createServer((req,res)=>{const u=decodeURIComponent((req.url||'/').split('?')[0]);let f=path.join(DIST,u);if(u.endsWith('/'))f=path.join(f,'index.html');if(!fs.existsSync(f)||fs.statSync(f).isDirectory())f=path.join(f,'index.html');if(!fs.existsSync(f)){res.writeHead(404).end('nf');return;}res.writeHead(200,{'content-type':MIME[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res);});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin=`http://127.0.0.1:${server.address().port}`;
const browser=await chromium.launch({headless:true});
const page=await browser.newPage({viewport:{width:390,height:860}});
for(const route of ['/updates/','/']){
  await page.goto(origin+route,{waitUntil:'domcontentloaded'});await page.waitForTimeout(300);
  const r=await page.evaluate(()=>{
    const h=[...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].filter(el=>!el.closest('[aria-hidden="true"]')).map(el=>Number(el.tagName.slice(1)));
    const skips=[];for(let i=1;i<h.length;i++)if(h[i]>h[i-1]+1)skips.push(h[i-1]+'->'+h[i]);
    const sec=document.querySelector('[data-update-archive]');
    const slides=[...document.querySelectorAll('[data-ed-entry]')].map(el=>({role:el.getAttribute('role'),tag:el.tagName.toLowerCase()}));
    return {outline:h.slice(0,8),skips,archiveSection:sec?{labelledby:sec.getAttribute('aria-labelledby'),ariaLabel:sec.getAttribute('aria-label')}:null,slidesWithGroupRole:slides.filter(s=>s.role==='group').length,slides:slides.length};
  });
  console.log(route,JSON.stringify(r));
}
await browser.close();await new Promise(r=>server.close(r));
