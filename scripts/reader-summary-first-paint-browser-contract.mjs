// Site-wide summary first-paint contract: discover semantic consumers independently
// of their required marker. A missing class must fail rather than hide the card.
import {chromium,firefox,webkit} from 'playwright';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const DIST=path.join(ROOT,'dist');
const PASTOR=[
 '20-antisovetov-pastoru','anatomiya-padeniya-pyat-stadiy',
 'cerkovnaya-disciplina-vlast-granicy-zashchita','kogda-uhodit-kogda-ostavatsya',
 'nesovershennyy-chelovek-v-nesovershennoy-cerkvi','priznaki-zdorovoy-cerkvi',
 'sem-tipov-razlichenie-uchiteley','teksty-pisaniya-kotorymi-manipuliruyut',
 'vernye-i-neizvestnye-zdorovoe-pastyrstvo'
].map(slug=>'/articles/'+slug+'/');
const ROUTES=[
 '/articles/hermenevticheskaya-otsenka-hristotsentrichnoy-germenevtiki/',
 '/nagornaya/chast-1/',...PASTOR
];
const server=http.createServer((req,res)=>{
 const pathname=decodeURIComponent((req.url||'/').split('?')[0]);
 const file=path.resolve(DIST,'.'+(pathname.endsWith('/')?pathname+'index.html':pathname));
 const rel=path.relative(DIST,file);
 if(rel.startsWith('..')||path.isAbsolute(rel)||!fs.existsSync(file)||!fs.statSync(file).isFile()){
   res.writeHead(404);res.end();return;
 }
 const ext=path.extname(file),mime={'.html':'text/html;charset=utf-8','.js':'application/javascript;charset=utf-8',
 '.css':'text/css;charset=utf-8','.woff2':'font/woff2','.svg':'image/svg+xml','.json':'application/json'};
 res.writeHead(200,{'content-type':mime[ext]||'application/octet-stream','cache-control':'no-store'});
 fs.createReadStream(file).pipe(res);
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
const checks=[];
const snapshot=()=>{
 const matches=Array.from(document.querySelectorAll('.summary-card')).map(card=>{
   const heading=card.querySelector(':scope > :is(h1,h2,h3,h4,h5,h6,[role="heading"])');
   const label=heading?.querySelector('.gb-summary-toggle__label')||heading;
   const title=label?.textContent?.trim().toLocaleLowerCase('ru');
   const list=card.querySelector(':scope > .summary-card__body, :scope > .gb-summary-motion > .summary-card__body');
   return {card,heading,title,list};
 }).filter(x=>x.list&&['\u043a\u043e\u0440\u043e\u0442\u043a\u043e','\u043a\u0440\u0430\u0442\u043a\u043e\u0435 \u0441\u043e\u0434\u0435\u0440\u0436\u0430\u043d\u0438\u0435'].includes(x.title));
 if(!matches.length)return null;
 const {card,heading,list}=matches[0];
 const panel=card.querySelector(':scope > .gb-summary-motion');
 const toggle=heading.querySelector('.gb-summary-toggle');
 const items=Array.from(list.querySelectorAll(':scope > li'));
 return {exists:true,semanticCount:matches.length,marker:heading.classList.contains('summary-card__head'),
   headingId:heading.id,labelledBy:card.getAttribute('aria-labelledby'),
   owner:card.dataset.gbSummaryOwner||null,pending:card.dataset.gbSummaryPending||null,
   display:getComputedStyle(list).display,height:(panel||list).getBoundingClientRect().height,
   open:card.dataset.gbSummaryOpen||null,collapsedInert:panel?panel.inert:null,
   ariaExpanded:toggle?.getAttribute('aria-expanded')||null,
   controlsValid:!!toggle&&toggle.getAttribute('aria-controls')===list.id&&!!list.id,
   toggleCount:heading.querySelectorAll('.gb-summary-toggle').length,
   structure:panel?'hydrated':'original',
   theses:items.map(li=>li.textContent.replace(/\s+/g,' ').trim()),
   paintedItems:items.filter(li=>li.getBoundingClientRect().height>0&&getComputedStyle(li).visibility==='visible').length,
   interactive:list.querySelectorAll('a,button,input,select,textarea,[tabindex]').length};
};
const check=(engine,route,mode,pass,details)=>checks.push({engine,route,mode,pass:Boolean(pass),details});
const admitted=s=>!!s&&s.exists&&s.marker;
const same=(s,b)=>!!s&&!!b&&s.headingId===b.headingId&&s.labelledBy===b.labelledBy&&
 JSON.stringify(s.theses)===JSON.stringify(b.theses)&&s.interactive===0;
const closed=s=>admitted(s)&&s.owner==='1'&&s.pending===null&&s.open==='false'&&s.height<=2&&
 s.collapsedInert===true&&s.ariaExpanded==='false'&&s.structure==='hydrated';
const opened=s=>admitted(s)&&s.owner==='1'&&s.open==='true'&&s.height>30&&
 s.collapsedInert===false&&s.ariaExpanded==='true'&&s.controlsValid&&s.toggleCount===1;
const ready=page=>page.waitForFunction(()=>window.GBSummaryDisclosure?.version===1&&
 document.querySelector('.summary-card[data-gb-summary-owner="1"] .gb-summary-motion')!==null,null,{timeout:5000});
const settled=async page=>{await page.waitForFunction(()=>Array.from(document.querySelectorAll('.summary-card[data-gb-summary-owner="1"]')).some(card=>{
 const panel=card.querySelector(':scope > .gb-summary-motion');
 if(!panel)return false;
 return card.dataset.gbSummaryOpen==='true'?panel.getBoundingClientRect().height>30:panel.getBoundingClientRect().height<=2;
}),null,{timeout:5000});return page.evaluate(snapshot);};
const desktop={viewport:{width:1440,height:900},serviceWorkers:'block'};
try{
 for(const [engine,driver] of Object.entries({chromium,firefox,webkit})){
  const browser=await driver.launch({headless:true});
  try{
   for(const route of ROUTES){
    const pastor=PASTOR.includes(route);
    let baseline=null;
    const disabled=await browser.newPage({...desktop,javaScriptEnabled:false});
    try{
     await disabled.goto(origin+route,{waitUntil:'domcontentloaded'});
     baseline=await disabled.evaluate(snapshot);
     check(engine,route,'no JavaScript shows full summary',admitted(baseline)&&baseline.pending===null&&baseline.height>30,baseline);
     if(pastor)check(engine,route,'semantic consumer marker and original plain five theses',
       admitted(baseline)&&baseline.semanticCount===1&&baseline.headingId==='kortko'&&baseline.labelledBy==='kortko'&&baseline.theses.length===5&&baseline.theses.every(Boolean)&&baseline.interactive===0,baseline);
    }catch(e){check(engine,route,'no-JS exception',false,String(e));}
    finally{await disabled.close();}
    const page=await browser.newPage(desktop);
    await page.route('**/js/reader-preferences.js*',async r=>{
     await new Promise(resolve=>setTimeout(resolve,1800));await r.continue();
    });
    try{
     await page.goto(origin+route,{waitUntil:'commit'});
     // Observe real parser-emitted semantic markup, even if its required class is absent.
     await page.waitForFunction(snapshot,null,{timeout:1200});
     const before=await page.evaluate(snapshot);
     check(engine,route,'delayed runtime: original list never flashes',admitted(before)&&before.owner===null&&before.pending==='1'&&before.display==='none'&&before.height===0,before);
     await ready(page);
     const after=await settled(page);
     check(engine,route,'runtime assumes owner, closes, removes temporary guard',closed(after),after);
     if(pastor){
      check(engine,route,'hydration preserves original thesis text and heading identity',closed(after)&&same(after,baseline)&&after.controlsValid&&after.toggleCount===1,after);
      const toggle=page.locator('.summary-card > h2#kortko > .gb-summary-toggle');
      await toggle.focus();await page.keyboard.press('Enter');
      const expanded=await settled(page);
      check(engine,route,'native keyboard Enter opens',opened(expanded)&&same(expanded,baseline),expanded);
      await page.keyboard.press('Space');
      const collapsed=await settled(page);
      check(engine,route,'native keyboard Space closes, retains focus',
       closed(collapsed)&&same(collapsed,baseline)&&await toggle.evaluate(el=>document.activeElement===el),collapsed);
      await page.emulateMedia({media:'print'});
      const printed=await page.evaluate(snapshot);
      check(engine,route,'print media exposes all five unchanged theses from closed card',
       same(printed,baseline)&&printed.display!=='none'&&printed.height>30&&printed.paintedItems===5,printed);
      await page.emulateMedia({media:'screen'});
      const restored=await settled(page);
      check(engine,route,'screen disclosure restored after print media',closed(restored)&&same(restored,baseline),restored);
     }
    }catch(e){check(engine,route,'delayed runtime / keyboard / print exception',false,String(e));}
    finally{await page.close();}
    const broken=await browser.newPage(desktop);
    try{
     await broken.route('**/js/reader-preferences.js*',r=>r.abort('failed'));
     await broken.goto(origin+route,{waitUntil:'domcontentloaded'});
     await broken.waitForTimeout(100);
     const state=await broken.evaluate(snapshot);
     check(engine,route,'deferred runtime failed: content remains visible',
       admitted(state)&&state.pending===null&&state.height>30&&(!pastor||same(state,baseline)),state);
    }catch(e){check(engine,route,'failed runtime exception',false,String(e));}
    finally{await broken.close();}
    if(pastor){
     const mobile=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,serviceWorkers:'block',reducedMotion:'reduce'});
     try{
      await mobile.goto(origin+route,{waitUntil:'domcontentloaded'});await ready(mobile);
      const toggle=mobile.locator('.summary-card > h2#kortko > .gb-summary-toggle');
      const initial=await settled(mobile);
      await toggle.tap();const a=await settled(mobile);
      await toggle.tap();const b=await settled(mobile);
      check(engine,route,'real touch opens and recloses same five theses',closed(initial)&&opened(a)&&closed(b)&&[initial,a,b].every(s=>same(s,baseline)),{initial,a,b});
      await mobile.goto(origin+route+'?summary-contract=deep-link#kortko',{waitUntil:'domcontentloaded'});
      await ready(mobile);
      await mobile.waitForFunction(()=>document.querySelector('#kortko .gb-summary-toggle')?.getAttribute('aria-expanded')==='true',null,{timeout:5000});
      const linked=await settled(mobile);
      check(engine,route,'fresh native fragment opens matching summary',opened(linked)&&same(linked,baseline)&&await mobile.evaluate(()=>location.hash==='#kortko'),linked);
     }catch(e){check(engine,route,'touch / fragment exception',false,String(e));}
     finally{await mobile.close();}
    }
   }
   // W57 desktop deliberately repairs unmarked headings. Exercise the native
   // disclosure owner with the pilot off, before and after JS, on identical bytes.
   const route=PASTOR[0];
   const nativeUrl=origin+route+'?reader-pilot=0';
   const html=fs.readFileSync(path.join(DIST,route,'index.html'),'utf8');
   const before=/<h2\b(?=[^>]*\bid="kortko")(?=[^>]*\bclass="[^"]*\bsummary-card__head\b[^"]*")[^>]*>/g;
   const body=html.replace(before,tag=>tag.replace(/\bclass="([^"]*)"/,(_,classes)=>
    'class="'+classes.split(/\s+/).filter(c=>c!=='summary-card__head').join(' ')+'"'));
   const positive=await browser.newPage(desktop);
   let reference=null;
   try{
    await positive.goto(nativeUrl,{waitUntil:'domcontentloaded'});
    await ready(positive);
    reference=await settled(positive);
    check(engine,route,'native control: marked summary is owned',closed(reference)&&reference.theses.length===5,reference);
   }catch(e){check(engine,route,'native positive exception',false,String(e));}
   finally{await positive.close();}
   for(const javaScriptEnabled of [false,true]){
    const negative=await browser.newPage({...desktop,javaScriptEnabled});
    let hits=0;
    try{
     await negative.route(nativeUrl,r=>{
      hits++;
      return r.fulfill({status:200,contentType:'text/html; charset=utf-8',body});
     });
     const response=await negative.goto(nativeUrl,{waitUntil:'domcontentloaded'});
     const exact=response?.status()===200&&(await response.body()).equals(Buffer.from(body));
     if(javaScriptEnabled)await negative.waitForFunction(()=>window.GBSummaryDisclosure?.version===1,null,{timeout:5000});
     const bad=await negative.evaluate(snapshot);
     check(engine,route,'negative control: semantic card remains but missing marker is rejected'+(javaScriptEnabled?'':' (parser)'),
      (html.match(before)||[]).length===1&&body!==html&&hits===1&&exact&&same(bad,reference)&&
      bad.semanticCount===1&&!admitted(bad)&&bad.owner===null&&bad.theses.length===5&&bad.interactive===0&&
      bad.toggleCount===0&&bad.structure==='original'&&bad.pending===null&&bad.paintedItems===5,
      {...bad,hits,exact,javaScriptEnabled});
    }catch(e){check(engine,route,'missing marker negative control exception',false,String(e));}
    finally{await negative.close();}
   }
  }finally{await browser.close();}
 }
}finally{await new Promise(resolve=>server.close(resolve));}
const out=path.join(ROOT,'reports','reader-summary-first-paint');
fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'checks.json'),JSON.stringify(checks,null,2));
console.log('SITEWIDE SUMMARY FIRST PAINT',checks.filter(x=>x.pass).length+'/'+checks.length,
 JSON.stringify(checks.filter(x=>!x.pass)));
if(checks.some(x=>!x.pass))process.exitCode=1;
