#!/usr/bin/env node
// Browser QA of exact W57 opt-in pilot. No live site writes.
import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {mkdir,writeFile,readdir,readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
import {chromium,firefox,webkit} from 'playwright';

const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const require=createRequire(import.meta.url);
const OUT=resolve(ROOT,process.env.GB_READER_W57_VISUAL_OUT||'reports/reader-w57-visual-qa');
const BASE='http://127.0.0.1:19061';
const TESTED_SHA=execFileSync('git',['rev-parse','HEAD'],{cwd:ROOT,encoding:'utf8'}).trim();
const EXPECTED_CAPTURE_NAMES=[
 'desktop-1280.jpg',
 'desktop-1280-settings.jpg',
 'desktop-1366.jpg',
 'desktop-1366-settings.jpg',
 'desktop-1440.jpg',
 'desktop-1440-settings.jpg',
 'desktop-1920.jpg',
 'desktop-1920-settings.jpg',
 'desktop-annotations.jpg',
 'desktop-dark.jpg',
 'desktop-folded.jpg',
 'desktop-glossary-visible.jpg',
 'desktop-lime-highlight.jpg',
 'desktop-sage-highlight.jpg',
 'desktop-saved-note.jpg',
 'desktop-selection.jpg',
 'desktop-firefox-1121.jpg',
 'desktop-firefox-1440.jpg',
 'desktop-webkit-1121.jpg',
 'desktop-webkit-1440.jpg',
 'gill-mobile-chromium-320.jpg',
 'gill-mobile-chromium-390.jpg',
 'gill-mobile-firefox-320.jpg',
 'gill-mobile-firefox-390.jpg',
 'gill-mobile-webkit-320.jpg',
 'gill-mobile-webkit-390.jpg',
 'native-1120.jpg',
 'other-article.jpg',
 'pilot-1121.jpg',
 'tablet-768.jpg'
].sort();
const REPORT={sha:TESTED_SHA,environmentSha:process.env.GB_READER_EXPECTED_SHA||null,
 githubEventSha:process.env.GITHUB_SHA||null,scenes:[],findings:[],failures:[],screenshots:[]};
let server,chrome,fox,safari;
await mkdir(OUT,{recursive:true});
async function snap(page,name){
 const file=name+'.jpg';
 assert.ok(EXPECTED_CAPTURE_NAMES.includes(file),'unexpected screenshot '+file);
 assert.ok(!REPORT.screenshots.some(s=>s.file===file),'duplicate screenshot '+file);
 const buf=await page.screenshot({path:resolve(OUT,file),type:'jpeg',quality:48,animations:'disabled'});
 REPORT.screenshots.push({file,bytes:buf.length,sha256:createHash('sha256').update(buf).digest('hex')});
 console.log('W57_IMAGE_BEGIN::'+name+'::'+buf.toString('base64')+'::W57_IMAGE_END');
}
// A passing run must carry the complete, freshly captured evidence corpus.
async function verifyCaptureCorpus(){
 if(process.env.GB_READER_EXPECTED_SHA)assert.equal(TESTED_SHA,process.env.GB_READER_EXPECTED_SHA,'wrong checkout');
 const actual=(await readdir(OUT)).filter(n=>n.endsWith('.jpg')).sort();
 assert.deepEqual(actual,EXPECTED_CAPTURE_NAMES,'missing or unexpected screenshot file');
 assert.deepEqual(REPORT.screenshots.map(s=>s.file).sort(),EXPECTED_CAPTURE_NAMES,'capture list incomplete or duplicated');
 for(const item of REPORT.screenshots){
  const buf=await readFile(resolve(OUT,item.file));
  assert.ok(buf.length>4&&buf[0]===0xff&&buf[1]===0xd8&&buf.at(-2)===0xff&&buf.at(-1)===0xd9,'invalid JPEG '+item.file);
  assert.equal(buf.length,item.bytes,'screenshot length changed '+item.file);
  assert.equal(createHash('sha256').update(buf).digest('hex'),item.sha256,'screenshot hash changed '+item.file);
 }
}
// Authored identity; a generated search ordinal is not a stable fixture.
const SALTERS_PARAGRAPH='article.article-body > h3#sec-trinity + p.reveal';
async function saltersParagraph(page){
 const block=page.locator(SALTERS_PARAGRAPH);
 await block.waitFor({state:'visible',timeout:15000});
 assert.equal(await block.count(),1,'unique authored Salters paragraph');
 const text=await block.innerText();
 assert.match(text,/Солтерс-Холле/);
 assert.match(text,/обсуждали/);
 return block;
}
// The failing document may already have navigated back to Classic. Retain
// its real delivery failure, not just the final document's empty globals.
function observeDesktopDelivery(page){
 const started=Date.now(),trace={fallbackReasons:[],events:[]};
 const record=(event,data)=>{
  if(trace.events.length===120)trace.events.shift();
  trace.events.push({ms:Date.now()-started,event,...data});
 };
 const desktopAsset=url=>url.startsWith(BASE+'/reader-desktop/');
 page.on('console',message=>{
  if(message.type()==='error'&&message.text().startsWith('Reader desktop:')){
   trace.fallbackReasons.push(message.text().slice(0,700));
   record('fallback',{message:message.text().slice(0,700)});
  }
 });
 page.on('request',request=>{if(desktopAsset(request.url()))record('request',{url:request.url()});});
 page.on('response',response=>{
  if(desktopAsset(response.url())||(response.url().startsWith(BASE+'/')&&response.status()>=400))
   record('response',{url:response.url(),status:response.status()});
 });
 page.on('requestfinished',request=>{if(desktopAsset(request.url()))record('finished',{url:request.url()});});
 page.on('requestfailed',request=>{
  if(request.url().startsWith(BASE+'/'))record('failed',{url:request.url(),error:request.failure()?.errorText});
 });
 page.on('framenavigated',frame=>{if(frame===page.mainFrame())record('navigation',{url:frame.url()});});
 return trace;
}
async function scene(browser,name,path,width,height){
 const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,
  hasTouch:width<600,isMobile:width<600,locale:'ru-RU',reducedMotion:'reduce'});
 // Use the same external counter isolation as the desktop fallback scenarios.
 await context.route(/^https:\/\/mc\.yandex\.(?:ru|com)\//i,route=>route.fulfill({status:200,body:''}));
 const page=await context.newPage(),errors=[],delivery=observeDesktopDelivery(page);
 page.on('pageerror',e=>errors.push(String(e).slice(0,350)));
 let response;
 try{response=await page.goto(BASE+path,{waitUntil:'domcontentloaded',timeout:45000});}
 catch(error){await context.close().catch(()=>{});error.readerDelivery=delivery;throw error;}
 const pilotExpected=width>=1121;
 let readinessError=null;
 try{
  await page.waitForFunction(({desktop})=>{
   const visible=selector=>!!document.querySelector(selector)?.getClientRects().length;
   // A fallback navigation can expose its new URL before the new DOM exists.
   // It remains a failed desktop admission; wait for its actual document.
   if(desktop)return !!document.body&&document.readyState!=='loading'&&
    ((document.body.classList.contains('np-w57-ready')&&
    window.__NP_UNIVERSAL_PREVIEW__?.ready===true&&window.__NP_W57_ANNOTATIONS__?.ready===true)||
    new URL(location.href).searchParams.get('reader-pilot')==='0');
   return document.readyState==='complete'&&visible('#mobPartTocBtn')&&visible('#mobSettingsBtn')&&
    visible('.reader-mobile-play')&&visible('#mobSpdBadge');
  },{desktop:pilotExpected},{timeout:15000});
 }catch(error){readinessError=String(error).slice(0,500);}
 let state;
 try{state=await page.evaluate(()=>({
  ready:!!document.body?.classList.contains('np-w57-ready'),
  annotated:!!window.__NP_W57_ANNOTATIONS__?.ready,
  modelReady:window.__NP_UNIVERSAL_PREVIEW__?.ready===true,
  width:document.documentElement.scrollWidth,viewport:innerWidth,
  folded:!!document.body?.classList.contains('np-u-hide-right'),
  noteCards:document.querySelectorAll('#npW57NotesDetails').length,
  researchCards:document.querySelectorAll('#npUResearch details').length,
  title:document.querySelector('main h1')?.textContent?.trim().slice(0,100)||'',
  w57RuntimeScripts:[...document.scripts].filter(s=>/\/reader-desktop\/(?:reader_w57|reader_universal_preview)\.js/.test(s.src)).length,
  nativeToc:!!document.querySelector('#mobPartTocBtn')?.getClientRects().length,
  nativeSettings:!!document.querySelector('#mobSettingsBtn')?.getClientRects().length,
  nativePlay:!!document.querySelector('.reader-mobile-play')?.getClientRects().length,
  nativeSpeed:!!document.querySelector('#mobSpdBadge')?.getClientRects().length
 }));}catch(error){await context.close().catch(()=>{});error.readerDelivery=delivery;throw error;}
 const item={name,path,width,height,response:response?.status(),actualUrl:page.url(),readinessError,state,errors};REPORT.scenes.push(item);
 if(readinessError||response?.status()!==200||
    (pilotExpected&&(!state.ready||!state.annotated||!state.modelReady||state.noteCards!==1||state.w57RuntimeScripts<2))||
    (!pilotExpected&&(state.ready||state.annotated||state.noteCards!==0||
       state.w57RuntimeScripts!==0||!state.nativeToc||!state.nativeSettings||
       !state.nativePlay||!state.nativeSpeed))){
   item.delivery=delivery;
   REPORT.failures.push({name,reason:pilotExpected?'desktop W57 missing or incomplete':'native Reader boundary violated',item});
 }
 return{context,page,item};
}
// Summary ownership is independent of the runtime's slot resolver: fixed
// real article fixtures and their no-JS authored DOM are the oracle.
async function summaryOwnershipChecks(browser,engine){
 const fixtures=[
  ['novoe-serdce',7,'HEADER'],['kak-menyaetsya-serdce',5,'HEADER'],
  ['dzhon-gill-chast-2-uchenyi',0,null],['20-antisovetov-pastoru',5,'ARTICLE']
 ];
 const readAuthored=()=>[...document.querySelectorAll('main .summary-card')].map(e=>({
  parent:e.parentElement.tagName,id:e.id,
  items:[...e.querySelectorAll('li')].map(x=>x.textContent.trim()),
  links:[...e.querySelectorAll('a')].map(a=>[a.textContent.trim(),a.getAttribute('href')])
 }));
 REPORT.summaryOwnership??=[];
 for(const [slug,count,parent] of fixtures){
  await safe(engine+'-summary-'+slug,async()=>{
   const path='/articles/'+slug+'/?reader-pilot=1&paper=space';
   const native=await browser.newContext({javaScriptEnabled:false,viewport:{width:1440,height:900},serviceWorkers:'block'});
   let expected;
   try{const p=await native.newPage();assert.equal((await p.goto(BASE+path)).status(),200);
    expected=await p.evaluate(readAuthored);
    assert.equal(expected.length,count?1:0,'authored fixture drift');
    if(count){assert.equal(expected[0].parent,parent);assert.equal(expected[0].items.length,count);}
   }finally{await native.close();}
   const context=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
   try{const p=await context.newPage(),errors=[];p.on('pageerror',e=>errors.push(String(e)));
    assert.equal((await p.goto(BASE+path,{waitUntil:'domcontentloaded'})).status(),200);
    await p.waitForFunction(()=>window.__NP_UNIVERSAL_PREVIEW__?.ready===true,null,{timeout:15000});
    const actual=await p.evaluate(readAuthored);
    assert.deepEqual(actual,expected,'authored summary parent, ID, theses and links must survive');
    const state=await p.evaluate(()=>{
     const cards=[...document.querySelectorAll('main .summary-card')],generated=[...document.querySelectorAll('details.np-u-central-overview')],toc=[...document.querySelectorAll('nav.np-u-central-contents')],r=e=>e?.getBoundingClientRect();
     return {generated:generated.length,fragments:generated[0]?.querySelectorAll('li').length||0,tocs:toc.length,
      tocParent:toc[0]?.parentElement.tagName,targets:toc[0]?[...toc[0].querySelectorAll('a[href^="#"]')].map(a=>({href:a.getAttribute('href'),exists:!!document.getElementById(a.getAttribute('href').slice(1))})):[],
      markers:cards.map(c=>c.dataset.npUCentralOverview),visible:cards.every(c=>r(c).width>0&&r(c).height>0),
      dx:cards.length&&toc.length?Math.abs(r(cards[0]).x-r(toc[0]).x):null,
      dw:cards.length&&toc.length?Math.abs(r(cards[0]).width-r(toc[0]).width):null,overflow:document.documentElement.scrollWidth>innerWidth+1};
    });
    REPORT.summaryOwnership.push({engine,slug,expected:count,...state,errors});
    assert.equal(state.generated,count?0:1,'fallback only in absence of authored canonical summary');
    assert.equal(state.fragments,count?0:6);
    assert.equal(state.tocs,1);assert.notEqual(state.tocParent,'HEADER');
    assert.ok(state.targets.length>0&&state.targets.every(t=>t.exists),'TOC links must resolve');
    if(count){assert.deepEqual(state.markers,['authored']);assert.equal(state.visible,true);assert.ok(state.dx<1&&state.dw<1,'summary/TOC alignment');}
    assert.equal(state.overflow,false);assert.deepEqual(errors,[]);
   }finally{await context.close();}
  });
 }
}

// The same owner-approved W57 rail must remain visible from 1121px onward.
// A centered text box is insufficient: compare the ink in the rendered pill.
async function seriesChrome(page){
 await page.evaluate(()=>document.fonts.ready);
 const rail=page.locator('.gbs2-world > .gbs-rail[data-reader-integrated-rail="series"]');
 await rail.waitFor({state:'visible',timeout:4000});
 assert.equal(await page.locator('#npUOutline').isVisible(),false,'duplicate series outline');
 for(const selector of ['.gbs2-rprogress','#gbs2Toc','#railSettingsBtn','[data-reader-rail-toggle]']){
  assert.equal(await rail.locator(selector).isVisible(),true,'missing native series control '+selector);
 }
 const [box,paper,play]=await Promise.all([rail.boundingBox(),page.locator('main.np-u-reader-main').boundingBox(),
  page.locator('.gbs-theme-corner .gb-ember-wrap:visible').boundingBox()]);
 assert.ok(box.width>=290&&box.x+box.width<=paper.x+1,'rail must not cover the paper');
 assert.ok(Math.abs(paper.x+paper.width/2-page.viewportSize().width/2)<=2,'paper remains centered');
 const badge=page.locator('.gbs-theme-corner .gbs-rail-spdbadge:visible');
 const rect=await badge.boundingBox();
 const dx=rect.x+rect.width/2-(play.x+play.width/2);
 const dy=rect.y+rect.height/2-(play.y+play.height/2);
 assert.ok(Math.abs(dx-6)<=1&&Math.abs(dy-13.5)<=1&&rect.x+rect.width<=page.viewportSize().width,
  'rate must stay on the lower right of the play ring '+JSON.stringify({dx,dy}));
 assert.equal(await badge.evaluate(el=>getComputedStyle(el).pointerEvents),'none');
 assert.match(await badge.evaluate(el=>getComputedStyle(el).fontVariantNumeric),/tabular-nums/);
 const {width,height,data}=require('pngjs').PNG.sync.read(await badge.screenshot({animations:'disabled'}));
 let first=height,last=-1;
 // Ignore the light page visible in the rounded corners, especially when
 // a fractional CSS origin expands the captured bitmap by one pixel.
 const radius=height/2;
 for(let y=1;y<height-1;y++)for(let x=1;x<width-1;x++){
  const cx=Math.max(0,Math.abs(x+.5-width/2)-(width/2-radius));
  if(Math.hypot(cx,y+.5-radius)>radius-1.25)continue;
  const pixel=4*(y*width+x);
  if(data[pixel]>150&&data[pixel+1]>150&&data[pixel+2]>150){first=Math.min(first,y);last=Math.max(last,y);}
 }
 const bottom=height-1-last;
 assert.ok(last>first&&first>=2&&bottom>=2&&Math.abs(first-bottom)<=2,
  'rate ink must be vertically centered '+JSON.stringify({first,bottom,width,height}));
 return {railWidth:box.width,paperLeft:paper.x,rateInsets:[first,bottom]};
}


// Canonical ReaderState drives the W57 visual section in both real engines.
// Probe the leading edge of actual interior article sections, then reverse
// direction; at the old 30% viewport threshold these assertions were red.
async function sectionFollowChecks(browser,name){
 // Gill II has TWO authored primary chapters; test both, including real
 // subordinate H3 targets. Hermeneutics has six authored major groups;
 // use that existing article for the original interior-group regression.
 const fixtures=[
  {suffix:'gill',route:'/articles/dzhon-gill-chast-2-uchenyi/',width:1280,
   groups:['part-theology','part-controversy'],first:'sec-hebrew',last:'sec-systematics',
   firstGroup:'part-theology',lastGroup:'part-controversy'},
  {suffix:'herm',route:'/articles/hermenevticheskaya-otsenka-hristotsentrichnoy-germenevtiki/',width:1440,
   groups:['sec-definitions','sec-explanation','sec-assessment','sec-consequences','sec-sufficiency','sec-conclusion'],
   first:'sec-explanation',last:'sec-sufficiency',firstGroup:'sec-explanation',lastGroup:'sec-sufficiency'}
 ];
 for(const fixture of fixtures){
 await safe(name+'-'+fixture.suffix,async()=>{
 const s=await scene(browser,name+'-'+fixture.suffix,fixture.route+'?reader-pilot=1&paper=space&panel=open',fixture.width,900);
 const {page,item}=s;
 try{
  await page.waitForFunction(()=>window.ReaderState?.getSnapshot()&&window.__NP_UNIVERSAL_PREVIEW__?.ready);
  await page.evaluate(()=>window.__NP_UNIVERSAL_PREVIEW__.openResearchForAnnotation());
  await page.waitForFunction(()=>!document.body.classList.contains('np-u-hide-right'));
  const spacing=await page.evaluate(()=>{
   const root=document.querySelector('#npUResearch .np-u-right-scroll');
   const cards=[...root.querySelectorAll('#npW57NotesDetails,.np-u-reading-context,.np-u-research-module')].filter(el=>el.getClientRects().length);
   return {context:cards.filter(el=>el.matches('.np-u-reading-context')).length,supplemental:cards.some(el=>el.dataset.npUModule==='sources'),
    gaps:cards.slice(1).map((el,i)=>el.getBoundingClientRect().top-cards[i].getBoundingClientRect().bottom)};
  });
  assert.equal(spacing.context,1,'one visible research heading between notes and modules');
  assert.ok(spacing.supplemental,'fixture must include supplemental sources');
  assert.ok(spacing.gaps.length>1&&spacing.gaps.every(g=>Math.abs(g-9)<1),
   'research stack gaps, including notes and sources: '+JSON.stringify(spacing));
  item.researchStackSpacing=spacing;
  const actual=await page.evaluate(()=>window.__NP_UNIVERSAL_PREVIEW__.groups.map(g=>g.id));
  assert.deepEqual(actual,fixture.groups,'major groups must match authored source exactly');
  if(fixture.suffix==='herm')assert.ok(actual.slice(1,-1).length>=2,'expected multiple interior visual groups');
  if(fixture.suffix==='gill'){
   // Crossing 1121 reloads the document. Check the real native owner,
   // then reacquire the desktop rail after remount before testing identity.
   for(const width of [1120,1121]){
    await Promise.all([
     page.waitForEvent('domcontentloaded',{timeout:15000}),
     page.setViewportSize({width,height:900})
    ]);
    if(width===1120){
     await page.locator('.mobile-top-bar [data-gill-marginalia-open]').waitFor({state:'visible'});
     assert.equal(await page.locator('.gbs-rail[data-reader-integrated-rail="series"]').isVisible(),false);
     assert.equal(await page.locator('#npUFollowToggle,#npUHistoryButton,#npUOutline,.np-u-narrow-series-actions').count(),0);
     assert.equal(await page.evaluate(()=>document.body.classList.contains('np-w57-ready')),false);
    }else{
     await page.waitForFunction(()=>document.body.classList.contains('np-w57-ready')&&
      window.ReaderState?.getSnapshot()&&window.__NP_UNIVERSAL_PREVIEW__?.ready&&window.__NP_W57_ANNOTATIONS__?.ready);
     await page.evaluate(()=>window.__NP_UNIVERSAL_PREVIEW__.openResearchForAnnotation());
     await page.locator('#npUFollowToggle').waitFor({state:'visible'});
    }
   }
   const rail=await page.locator('.gbs-rail[data-reader-integrated-rail="series"]').elementHandle();
   item.followHistoryChecks=[];
   for(const width of [1121,1199,1200,1280,1359,1360,1366,fixture.width]){
    await page.setViewportSize({width,height:900});
    await page.waitForFunction(({width})=>{
     const el=document.querySelector('.gbs-rail[data-reader-integrated-rail="series"]');
     if(!el)return false;
     const rect=el.getBoundingClientRect(),style=getComputedStyle(el);
     const visible=style.display!=='none'&&style.visibility!=='hidden'&&rect.width>=290;
     return visible;
    },{width},{timeout:3000});
    assert.equal(await page.locator('.np-u-narrow-series-actions').count(),0,'W57 must never create a second midrange action slot at '+width+'px');
    assert.ok(await rail.evaluate(el=>el.isConnected&&el.contains(document.querySelector('#railSettingsBtn'))&&
     el.contains(document.querySelector('.gbs2-rprogress'))),'desktop rail must retain native controls');
    const [follow,history]=await Promise.all([
     page.locator('#npUFollowToggle').boundingBox(),page.locator('#npUHistoryButton').boundingBox()
    ]);
    assert.ok(follow&&history,'follow status and History action must remain visible at '+width+'px');
    const overlap=Math.max(0,Math.min(follow.x+follow.width,history.x+history.width)-Math.max(follow.x,history.x))*
     Math.max(0,Math.min(follow.y+follow.height,history.y+history.height)-Math.max(follow.y,history.y));
    item.followHistoryChecks.push({width,overlapPx2:overlap,follow,history});
    assert.ok(overlap<=0.5,'follow status overlaps History action at '+width+'px: '+JSON.stringify({follow,history,overlap}));
   }
   // The owner-approved W57 integrated series rail starts at 1121px.
   await page.setViewportSize({width:1121,height:900});
   await page.waitForFunction(()=>{
    const el=document.querySelector('.gbs2-world > .gbs-rail[data-reader-integrated-rail="series"]');
    const rect=el?.getBoundingClientRect(),style=el&&getComputedStyle(el);
    return !!rect&&rect.width>=290&&style.display!=='none'&&style.visibility!=='hidden';
   },null,{timeout:5000});
   const toggle=page.locator('.gbs-rail [data-reader-rail-toggle]');
   await toggle.click();
   await page.waitForSelector('.gbs-rail.reader-integrated-rail--compact .np-u-roman-shortcut:visible',{timeout:3000});
   await toggle.click();
   await page.waitForSelector('.gbs-rail:not(.reader-integrated-rail--compact) #gbs2Toc:visible',{timeout:3000});
  }
  const {first,last,firstGroup,lastGroup}=fixture;
  const scrollToSection=async id=>{
   const y=await page.evaluate(id=>{
    const el=document.getElementById(id);
    const article=document.querySelector('article.article-body');
    if(!el||!article?.contains(el)||!/^H[23]$/.test(el.tagName))throw Error('missing authored section '+id);
    const y=el.getBoundingClientRect().top+scrollY-window.ReaderState.getReadingLine()+15;
    window.scrollTo({top:y,behavior:'instant'});
    return y;
   },id);
   await page.waitForFunction(({id,y})=>{
    const state=window.ReaderState.getSnapshot();
    return state?.sectionId===id&&Math.abs(scrollY-y)<3;
   },{id,y},{timeout:10000});
  };
  // The visible research heading owns the pinned group. Independently
  // verify that the single active TOC link follows the actual reading line.
  const active=()=>page.locator('#npUSectionHost .np-u-reading-context');
  const verifyGroup=async id=>{
   const expected=fixture.groups.indexOf(id);
   assert.ok(expected>=0);
   await page.waitForFunction(({id,index,native})=>{
    const groups=window.__NP_UNIVERSAL_PREVIEW__.groups,group=groups[index];
    const heading=document.querySelector('#npUSectionHost .np-u-reading-context');
    const legacy=document.querySelector('#npUFollowChapter');
    const summary=document.querySelector('#npUSectionHost [data-np-u-module="section"] > details > summary');
    const state=window.ReaderState.getSnapshot();
    const toc=document.querySelector(native?'.gbs-rail #gbs2Toc':'#npUOutline');
    const current=toc?.querySelectorAll('a[aria-current="location"]');
    const followsText=current?.length===1&&current[0].getClientRects().length&&
     (state.phase==='before-content'||current[0].hash==='#'+state.sectionId);
    // A curated series TOC can skip primary headings. It must not be
    // assigned artificial section numbers from an unrelated outline.
    const number=native?'':group.roman;
    return followsText&&group.displayNumber===number&&
     heading?.getClientRects().length&&heading.dataset.npUGoto===id&&
     heading.textContent.trim()===(number?number+'. ':'')+group.title&&
     legacy?.hidden&&legacy.textContent===(number?'Раздел '+number:'Текущий раздел')&&
     summary?.getClientRects().length>0&&
     summary.querySelector('.np-u-window-meta')?.textContent===(number?number+' / '+groups.length:'');
   },{id,index:expected,native:fixture.suffix==='gill'},{timeout:5000});
   assert.equal(await active().count(),1);
   assert.equal(await active().getAttribute('data-np-u-goto'),id);
  };
  const follows=async(id,group)=>{await scrollToSection(id);await verifyGroup(group);};
  await follows(first,firstGroup);await follows(last,lastGroup);await follows(first,firstGroup);
  await page.locator('#npUFollowToggle').click();
  await scrollToSection(last);
  await verifyGroup(firstGroup);
  assert.equal(await active().getAttribute('data-np-u-goto'),firstGroup,'manual research pin must survive canonical scroll');
  await page.locator('#npUFollowToggle').click();
  await verifyGroup(lastGroup);
  await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
  await page.waitForFunction(()=>window.ReaderState.getSnapshot()?.phase==='before-content');
  await verifyGroup(fixture.groups[0]);
  assert.deepEqual(item.errors,[]);
  item.sectionFollow={forward:true,reverse:true,pin:true,resume:true,returnToIntro:true,authoredGroups:actual};
 }finally{await s.context.close()}
 });
 }
}
async function safe(name,fn){try{return await fn()}catch(e){REPORT.failures.push({name,error:String(e).slice(0,1000),...(e.readerDelivery?{delivery:e.readerDelivery}:{})})}}
// Mobile and the 1120px boundary use the actual native Reader, never W57 DOM.
async function nativeChecks(sample) {
 const {page,item}=sample;
 const state=await page.evaluate(()=>{
  const bar=document.querySelector('.mobile-top-bar');
  const play=document.querySelector('.reader-mobile-play');
  const research=bar?.querySelector('[data-gill-marginalia-open]');
  const icon=research?.querySelector('svg')?.getBoundingClientRect();
  const label=research?.querySelector('span')?.getBoundingClientRect();
  const r=bar?.getBoundingClientRect(),p=play?.getBoundingClientRect(),a=research?.getBoundingClientRect();
  return {barHeight:r?.height,playWidth:p?.width,playHeight:p?.height,
   analytics:{labelRightOfSvg:!!icon&&!!label&&icon.width>0&&icon.height>0&&label.width>0&&label.height>0&&
     label.left>=icon.right&&Math.abs((label.top+label.bottom-icon.top-icon.bottom)/2)<=1.5,
    count:bar?.querySelectorAll('[data-gill-marginalia-open]').length||0,
    visible:!!research&&!!research.getClientRects().length,
    ariaLabel:research?.getAttribute('aria-label')||'',
    textVisible:!!research?.querySelector('span')&&getComputedStyle(research.querySelector('span')).display!=='none',width:a?.width||0,height:a?.height||0,
    withinTopBar:!!r&&!!a&&a.left>=r.left-1&&a.right<=r.right+1&&a.top>=r.top-1&&a.bottom<=r.bottom+1},
   overflow:document.documentElement.scrollWidth-innerWidth,
   pilot:document.body.classList.contains('np-w57-ready'),
   w57Scripts:[...document.scripts].some(s=>/\/reader-desktop\/reader_w57\.js/.test(s.src))};
 });
 assert.equal(state.pilot,false,'W57 mounted on native mobile/tablet');
 assert.equal(state.w57Scripts,false,'W57 JavaScript leaked below 1121px');
 if(item.width<=768) assert.ok(state.barHeight>=58&&state.barHeight<=60,'native mobile reading bar geometry drift');
 else assert.ok(state.barHeight>=44&&state.barHeight<=46,'native tablet header geometry drift');
 assert.ok(state.playWidth>=38&&state.playHeight>=38,'native Play touch geometry shrank');
 assert.equal(state.analytics.count,1,'Gill Analytics must have exactly one top-bar owner');
 assert.equal(state.analytics.visible,true,'Gill Analytics must remain visible in the top bar at every mobile width');
  assert.equal(state.analytics.labelRightOfSvg,true,'Gill Analytics label must be on the right of the inline SVG on the same row');
  assert.equal(state.analytics.textVisible,true,'Gill Analytics label must remain visible at every mobile width');
  assert.ok(state.analytics.width>=43.5&&state.analytics.height>=43.5,'Gill Analytics target must remain 44×44');
 assert.match(state.analytics.ariaLabel,/Аналитика/i,'Gill Analytics accessible name missing');
 assert.equal(state.analytics.withinTopBar,true,'Gill Analytics escaped the top mobile bar');
 assert.ok(state.overflow<=1,'native mobile horizontal overflow');
 item.native=state;
 // Inspect the painted native dual-progress indicator, not just its DOM presence.
 const progress=await page.locator('#gbs2DualProgress').evaluate(el=>{
  const circles=[...el.querySelectorAll('svg circle')].map(c=>{
   const style=getComputedStyle(c);
   return {fill:style.fill,stroke:style.stroke,strokeWidth:parseFloat(style.strokeWidth)};
  });
  const label=el.querySelector('#gbs2MobPct'),r=label.getBoundingClientRect();
  return {circles,label:label.textContent,labelSize:[r.width,r.height]};
 });
 assert.equal(progress.circles.length,4,'native progress must retain both track/fill pairs');
 assert.ok(progress.circles.every(c=>c.fill==='none'&&c.stroke!=='none'&&c.strokeWidth>0),'native progress paint missing: '+JSON.stringify(progress));
 assert.notEqual(progress.circles[1].stroke,progress.circles[3].stroke,'article and series progress colors must differ');
 assert.match(progress.label,/^\d+%$/,'native progress percentage missing');
 assert.ok(progress.labelSize[0]>1&&progress.labelSize[1]>1,'native percentage visually hidden');
 item.native.progressPaint=progress;
 await page.locator('#mobPartTocBtn').click();
 await page.locator('#partTocOverlay[aria-hidden="false"]').waitFor({state:'visible',timeout:5000});
 assert.ok(await page.locator('#gbrTocTab').isVisible(),'native TOC tab hidden');
 await page.keyboard.press('Escape');
 await page.locator('#partTocOverlay[aria-hidden="true"]').waitFor({state:'hidden',timeout:5000});
 // Preserve the old research interaction coverage on the actual native owner.
 const researchTrigger=page.locator('.mobile-top-bar [data-gill-marginalia-open]');
 assert.equal(await researchTrigger.count(),1,'native research opener ownership drift');
 await researchTrigger.click();
 await page.locator('#partTocOverlay[aria-hidden="false"]').waitFor({state:'visible',timeout:5000});
 const researchTab=page.locator('#gbrMarginaliaTab[aria-selected="true"]');
 await researchTab.waitFor({state:'visible',timeout:5000});
 assert.ok(await page.locator('#gbrMarginalia').isVisible(),'native research content hidden');
 assert.equal(await page.locator('#gbs2PartToc').evaluate(el=>el.hidden&&el.inert),true,'inactive TOC remains interactive');
 assert.ok(await page.locator('#gbrMarginaliaContent .gbr-marginalia-group').count()>0,'native research data missing');
 await researchTab.focus();
 await page.keyboard.press('ArrowLeft');
 await page.locator('#gbrTocTab[aria-selected="true"]').waitFor({state:'visible',timeout:5000});
 assert.equal(await page.locator('#gbrMarginalia').evaluate(el=>el.hidden&&el.inert),true,'inactive research remains interactive');
 assert.equal(await page.locator('#gbrTocTab').evaluate(el=>document.activeElement===el),true,'native keyboard tab focus lost');
 await page.keyboard.press('Escape');
 await page.locator('#partTocOverlay[aria-hidden="true"]').waitFor({state:'hidden',timeout:5000});
 item.native.researchRoundTrip=true;
 await page.locator('#mobSettingsBtn').click();
 await page.locator('#gillSettingsOverlay[aria-hidden="false"]').waitFor({state:'visible',timeout:5000});
 assert.ok(await page.locator('#gillSettingsOverlay .type-choice').count()>=2,'native font controls missing');
 const value=page.locator('#gillFontScaleValue');
 assert.equal(await value.innerText(),Math.round(await page.evaluate(()=>GBReaderPreferences.get().fontScale)*100)+'%');
 const reset=page.locator('#gillSettingsReset');
 assert.equal(await reset.evaluate(el=>getComputedStyle(el).textDecorationLine),'none');
 assert.ok((await reset.boundingBox()).height>=44,'native reset tap target shrank');

 await page.keyboard.press('Escape');
 // Test an actual exposed portion of the clickable rate badge, not its
 // aria-hidden child span whose centre can sit beneath the painted Play disc.
 const badgePoint=await page.locator('#mobSpdBadge').evaluate(el=>{
  const r=el.getBoundingClientRect();
  for(let iy=1;iy<=4;iy++)for(let ix=1;ix<=4;ix++){
   const x=r.left+r.width*ix/5,y=r.top+r.height*iy/5;
   if(el.contains(document.elementFromPoint(x,y)))return{x,y};
  }
  return null;
 });
 assert.ok(badgePoint,'speed badge has no independently hittable visible point');
 item.native.badgePoint=badgePoint;
 await page.mouse.click(badgePoint.x,badgePoint.y);
 await page.locator('#mobSpdBadge[aria-expanded="true"]').waitFor({state:'visible',timeout:4000});
 await page.keyboard.press('Escape');
 // Escape must identify the visible rate, not outline the empty hit area beside Play.
 const speedFocus=await page.locator('#mobSpdBadge').evaluate(button=>{
  const chip=button.querySelector('.reader-mobile-speed-chip');
  const ring=el=>getComputedStyle(el).outlineStyle!=='none' && parseFloat(getComputedStyle(el).outlineWidth)>=2;
  return {focused:document.activeElement===button,emptyRing:ring(button),
   visibleRate:!!chip?.textContent.trim() && chip.getBoundingClientRect().width>0 && ring(chip)};
 });
 assert.deepEqual(speedFocus,{focused:true,emptyRing:false,visibleRate:true},'speed focus must follow the painted rate');
 item.native.speedFocus=speedFocus;
 const playHit=await page.locator('.reader-mobile-play').evaluate(el=>{
  const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
  return el.contains(document.elementFromPoint(x,y));
 });
 assert.equal(playHit,true,'visible Play triangle no longer owns its centre');
 assert.ok(await page.locator('.reader-mobile-play').isVisible(),'Play disappeared after native checks');
}
async function selectText(page){
 // A real reader scrolls in the article, not in the adjacent research rail.
 // Select only visible prose, never an offscreen paragraph or hidden card.
 const eligible=async()=>await page.evaluate(()=>{
  const article=document.querySelector('main.np-u-reader-main article.article-body');
  if(!article)return false;
  return [...article.querySelectorAll('p')].some(p=>{
   const r=p.getBoundingClientRect();
   return (p.textContent||'').trim().length>70&&r.width>100&&
    r.top>75&&r.bottom<innerHeight-70&&
    !p.closest('.np-u-central-overview,.np-u-central-contents,.gill-card,figcaption,.np-u-series-disclosure,[hidden],[inert]');
  });
 });
 let found=await eligible();
 for(let n=0;!found&&n<10;n++){
  await page.mouse.move(675,500);
  await page.mouse.wheel(0,360);
  await page.waitForTimeout(180);
  found=await eligible();
 }
 if(!found){
  const state=await page.evaluate(()=>({scrollY,screen:innerHeight,
   bodyOverflow:getComputedStyle(document.body).overflow,
   rootOverflow:getComputedStyle(document.documentElement).overflow}));
  throw new Error('No visible eligible Reader source paragraph after user scroll: '+JSON.stringify(state));
 }
 return await page.evaluate(()=>{
  const article=document.querySelector('main.np-u-reader-main article.article-body');
  const p=[...article.querySelectorAll('p')].find(x=>{
   const r=x.getBoundingClientRect();
   return x.textContent.trim().length>70&&r.width>100&&
    r.top>75&&r.bottom<innerHeight-70&&
    !x.closest('.np-u-central-overview,.np-u-central-contents,.gill-card,figcaption,.np-u-series-disclosure,[hidden],[inert]');
  });
  if(!p)return null;
  const w=document.createTreeWalker(p,NodeFilter.SHOW_TEXT);let n;
  while((n=w.nextNode())&&n.nodeValue.trim().length<26){}
  if(!n)return null;
  const r=document.createRange();r.setStart(n,2);r.setEnd(n,Math.min(42,n.length));
  const s=window.getSelection();s.removeAllRanges();s.addRange(r);
  document.dispatchEvent(new Event('selectionchange',{bubbles:true}));
  document.dispatchEvent(new MouseEvent('mouseup',{bubbles:true}));
  const rect=r.getBoundingClientRect();
  return r.toString();
 });
}
try{
 const python = process.env.GB_READER_PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
 server=spawn(python,['-u','research/reader-w57-pilot/preview.py'],{
  cwd:ROOT,env:{...process.env,READER_W57_PORT:'19061',READER_W57_DIST:resolve(ROOT,'dist')},
  stdio:['ignore','pipe','pipe']});
 server.stderr.on('data',x=>console.error('PY_W57 '+String(x).slice(0,500)));
 let started=false;
 for(let i=0;i<80;i++){try{let r=await fetch(BASE+'/articles/');if(r.ok){started=true;break}}catch{}await delay(250)}
 assert.ok(started,'W57 preview.py failed to listen');
 // The route registry owns reading eligibility. Test actual HTTP responses,
 // not a string for a script which is only inserted by the bootstrap.
 const desktopContract=require('./lib/reader-desktop-contract').buildDesktopReaderContract();
 const eligible=desktopContract.routes.map(route=>({route}));
 const hardPaths=desktopContract.routes.filter(route=>route.startsWith('/hard-texts/'));
 assert.equal(hardPaths.length,7,'hard-texts reading coverage drift');
 const manifest={files:[...desktopContract.styles,...desktopContract.scripts]};
 const prefix='/reader-desktop/';
 let bootstrapUrl;
 for(const {route} of eligible){
  const response=await fetch(BASE+route);
  assert.equal(response.status,200,route);
  const html=await response.text();
  for(const file of manifest.files.filter(f=>f.name.endsWith('.css'))){
   assert.ok(html.includes(prefix+file.name+'?v='+file.sha256),route+' missing revised '+file.name);
  }
  const found=html.match(/\/reader-desktop\/bootstrap\.js\?v=[a-f0-9]{64}/)?.[0];
  assert.ok(found,route+' missing revisioned bootstrap');
  if(bootstrapUrl)assert.equal(found,bootstrapUrl);else bootstrapUrl=found;
  const native=await fetch(BASE+route+'?reader-pilot=0');
  assert.equal(native.status,200,route+' native comparison');
  assert.equal(await native.text(),html,route+' comparison must serve identical static bytes');
 }
 for(const path of ['/hard-texts/','/hard-texts/genesis-6/','/articles/','/baptisty-rossii/','/nagornaya/seriya/','/nagornaya/istochniki/','/nagornaya/nakhodki/','/updates/','/journal/dossiers/g3/']){
  const response=await fetch(BASE+path+'?reader-pilot=1');
  assert.equal(response.status,200,path);
  assert.ok(!(await response.text()).includes(prefix),'Excluded route must not load pilot: '+path);
 }
 const bootstrapResponse=await fetch(BASE+bootstrapUrl);
 assert.equal(bootstrapResponse.status,200);
 const bootstrap=await bootstrapResponse.text();
 assert.equal(createHash('sha256').update(bootstrap).digest('hex'),new URL(BASE+bootstrapUrl).searchParams.get('v'));
 for(const file of manifest.files){
  const url=prefix+file.name+'?v='+file.sha256;
  if(file.name.endsWith('.js'))assert.ok(bootstrap.includes(url),'Missing revised '+file.name);
  const response=await fetch(BASE+url);
  assert.equal(response.status,200,url);
  assert.equal(createHash('sha256').update(Buffer.from(await response.arrayBuffer())).digest('hex'),file.sha256,url);
 }
 REPORT.routeEligibility={eligible:eligible.length,hard:hardPaths.length,manifestAssets:manifest.files.length};
 chrome=await chromium.launch({headless:true});
 for(const engine of [chrome,await webkit.launch({headless:true})]){
  try{
   // The native Grok rail can be docked by ARGON on this registered route.
   // Prove both owners have an operative settings control; do not substitute
   // native comparison results for the default ARGON acceptance.
   for(const width of [1200,1440])for(const native of [false,true]){
    const ctx=await engine.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
    try{
     await ctx.route(/^https:\/\/mc\.yandex\.(?:ru|com)\//i,route=>route.fulfill({status:200,body:''}));
     const page=await ctx.newPage(),errors=[];
     page.on('pageerror',error=>errors.push(String(error)));
     await page.goto(BASE+'/articles/hermenevticheskaya-otsenka-hristotsentrichnoy-germenevtiki/'+(native?'?reader-pilot=0':''),{waitUntil:'domcontentloaded'});
     await page.waitForFunction(()=>!!window.ReaderState&&
       (document.body.classList.contains('np-w57-ready')||new URL(location.href).searchParams.get('reader-pilot')==='0'),null,{timeout:15000});
     const state=await page.evaluate(()=>({argon:document.body.classList.contains('np-w57-ready'),
      demo:document.querySelectorAll('#npUniversalDemo').length,
      nativeTrigger:!!document.getElementById('hrailSettingsBtn')?.getClientRects().length,
      overflow:Math.max(0,document.documentElement.scrollWidth-document.documentElement.clientWidth)}));
     assert.deepEqual(state,{argon:!native,demo:native?0:1,nativeTrigger:native,overflow:0});
     await page.locator(native?'#hrailSettingsBtn:visible':'[aria-controls="npUFontPanel"]:visible').first().click();
     const settings=page.locator(native?'#hmSettings':'#npUFontPanel');
     await settings.waitFor({state:'visible'});await page.keyboard.press('Escape');await settings.waitFor({state:'hidden'});
     assert.deepEqual(errors,[]);
     REPORT.scenes.push({name:'hermenevtika-owner-'+(native?'native':'argon'),engine:engine.browserType().name(),width,state,settingsOpenClose:true});
    }finally{await ctx.close()}
   }
   // Real network failure must never leave a partially reparented ARGON page.
   for(const fault of ['css','js','timeout']){
    const ctx=await engine.newContext({viewport:{width:1440,height:900},serviceWorkers:'block'});
    try{
     // Match the W121 isolation of third-party analytics; keep all Reader errors fatal.
     await ctx.route(/^https:\/\/mc\.yandex\.(?:ru|com)\//i,route=>route.fulfill({status:200,body:''}));
     const path='/articles/dzhon-gill-chast-1-chelovek/';
     const file=fault==='css'?'reader_w57.css':'reader_w57.js';
     let requests=0, navigations=0;
     await ctx.route(url=>url.pathname==='/reader-desktop/'+file,async route=>{
      requests++;
      if(fault==='timeout'){await delay(14000);await route.abort().catch(()=>{});}
      else await route.fulfill({status:503,body:''});
     });
     const page=await ctx.newPage(),errors=[];
     page.on('pageerror',error=>errors.push(String(error)));
     page.on('framenavigated',frame=>{if(frame===page.mainFrame())navigations++;});
     const target=BASE+path+'?reader-pilot=1&paper=space&panel=open#top';
     await page.goto(target,{waitUntil:'domcontentloaded'});
     await page.waitForURL(url=>url.searchParams.get('reader-pilot')==='0',{timeout:22000,waitUntil:'domcontentloaded'});
     const state=await page.evaluate(()=>({ready:document.body.classList.contains('np-w57-ready'),
      partial:document.body.classList.contains('np-u-preview')||!!document.querySelector('#npUResearch'),
      active:[...document.querySelectorAll('link[data-gb-reader-desktop-css]')].some(l=>matchMedia(l.media).matches),
      runtime:[...document.scripts].some(s=>s.src.includes('/reader-desktop/reader_')),
      native:!!window.ReaderState?.getSnapshot,overflow:document.documentElement.scrollWidth-innerWidth}));
     const url=new URL(page.url());
     assert.equal(url.pathname,path);assert.equal(url.hash,'#top');assert.equal(url.searchParams.get('paper'),'space');assert.equal(url.searchParams.get('panel'),'open');
     assert.deepEqual(state,{ready:false,partial:false,active:false,runtime:false,native:true,overflow:0});
     await page.waitForTimeout(500);
     assert.equal(navigations,2,'exactly one Classic replacement, no loop');
     assert.deepEqual(errors,[],'no Reader page errors');
     assert.ok(requests>=1,'fault must actually intercept a required resource');
     REPORT.scenes.push({name:'desktop-fallback-'+fault,engine:engine.browserType().name(),state,requests,navigations});
    }finally{await ctx.close()}
   }
   for(const [width,search,javaScriptEnabled] of [[1440,'?reader-pilot=0',true],[1440,'',false],[1120,'',true]]){
    const ctx=await engine.newContext({viewport:{width,height:900},javaScriptEnabled});
    try{
     const page=await ctx.newPage();await page.goto(BASE+eligible[0].route+search,{waitUntil:'load'});
     const state=await page.evaluate(()=>({ready:document.body.classList.contains('np-w57-ready'),active:[...document.querySelectorAll('link[data-gb-reader-desktop-css]')].some(l=>matchMedia(l.media).matches),runtime:[...document.scripts].some(s=>s.src.includes('/reader-desktop/reader_'))}));
     assert.deepEqual(state,{ready:false,active:false,runtime:false},'Classic/mobile/no-JS must stay native');
    }finally{await ctx.close()}
   }
  }finally{if(engine!==chrome)await engine.close()}
 }
 const d=await scene(chrome,'gill-desktop','/articles/dzhon-gill-chast-2-uchenyi/?reader-pilot=1&paper=space',1440,900);
 await snap(d.page,'desktop-folded');
 const readingGeometry=selector=>({
  viewport:innerWidth,
  leftRail:[...document.querySelectorAll('.gbs2-world > .gbs-rail,#npUOutline')].filter(el=>{const r=el.getBoundingClientRect(),style=getComputedStyle(el);return r.width>0&&r.right>0&&style.display!=='none'&&style.visibility!=='hidden';}).map(el=>el.getBoundingClientRect().toJSON()),
  rightRail:document.querySelector('#npUResearch')?.getBoundingClientRect().toJSON(),
  boxes:Object.fromEntries([
   ['main',document.querySelector('main.np-u-reader-main')],
   ['article',document.querySelector('article.article-body')],
   ['hero',[...document.querySelectorAll('article.article-body img')].find(x=>x.getBoundingClientRect().width>300)],
   ['prose',document.querySelector(selector)],
  ].map(([key,el])=>{
   const r=el?.getBoundingClientRect();
   return[key,r?{left:+r.left.toFixed(1),right:+r.right.toFixed(1),
    width:+r.width.toFixed(1),center:+(r.left+r.width/2).toFixed(1)}:null];
  }))
 });
 await safe('desktop-research',async()=>{
  await saltersParagraph(d.page);
  d.item.geometryFolded=await d.page.evaluate(readingGeometry,SALTERS_PARAGRAPH);
  await d.page.locator('#npUEdgeToggle').click();
  await d.page.locator('#npW57NotesDetails summary').click();
  d.item.panel=await d.page.evaluate(()=>({
   open:!document.body.classList.contains('np-u-hide-right'),
   noteOpen:document.querySelector('#npW57NotesDetails').open,
   bounds:document.querySelector('#npUResearch').getBoundingClientRect().toJSON()
  }));
  assert.ok(d.item.panel.open&&d.item.panel.noteOpen);
  // Wait for the existing right-panel transform to finish, not a fixed delay.
  await d.page.waitForFunction(()=>{
   const r=document.querySelector('#npUResearch')?.getBoundingClientRect();
   return r&&r.width>0&&Math.abs(r.right-document.documentElement.clientWidth)<=2;
  },null,{timeout:5000});
  d.item.geometryOpen=await d.page.evaluate(readingGeometry,SALTERS_PARAGRAPH);
  const folded=d.item.geometryFolded.boxes.hero,opened=d.item.geometryOpen.boxes.hero;
  d.item.heroCenterShift=folded&&opened?+(opened.center-folded.center).toFixed(1):null;
  if(d.item.heroCenterShift!==null&&Math.abs(d.item.heroCenterShift)>24)
   REPORT.findings.push({severity:'visual-review',problem:'hero moves between folded and open research',
    deltaPx:d.item.heroCenterShift,folded:d.item.geometryFolded,opened:d.item.geometryOpen});
  await snap(d.page,'desktop-annotations');
  // Stable centered reading is a mandatory contract, not merely a review note.
  for(const geometry of [d.item.geometryFolded,d.item.geometryOpen]){
   for(const key of ['main','article','hero']){
    const box=geometry.boxes[key];
    assert.ok(box&&box.width>0,'missing real '+key+' geometry');
    assert.ok(Math.abs(box.center-geometry.viewport/2)<=2,key+' must be viewport-centered');
   }
   for(const rail of geometry.leftRail)
    assert.ok(rail.right<=geometry.boxes.main.left+1,'left rail overlaps reading surface');
  }
  for(const key of ['main','article','hero']){
   const a=d.item.geometryFolded.boxes[key],b=d.item.geometryOpen.boxes[key];
   assert.ok(Math.abs(a.center-b.center)<=2&&Math.abs(a.width-b.width)<=2,
    key+' shifts or resizes when research opens');
  }
  assert.ok(d.item.geometryOpen.rightRail&&
   d.item.geometryOpen.boxes.main.right<=d.item.geometryOpen.rightRail.left+1,
   'open research overlaps reading surface');
 });
 // W44: a click dispatch does not await a Web Locks mutation.
  const waitW57Store=async(page,key,expected)=>{
   await page.waitForFunction(({key,expected})=>{
    const rows=JSON.parse(localStorage.getItem(key)||'[]');
    const selected=expected.positional?rows.filter(x=>x.annotation?.version===1):rows;
    return selected.length===expected.count&&(!expected.text||selected.some(x=>x.text===expected.text))&&
     (!expected.color||selected.some(x=>x.annotation?.color===expected.color));
   },{key,expected},{timeout:8000});
  };
  await safe('desktop-select-marker-note-edit',async()=>{
  await d.page.locator('#npW57Palette [data-color="sage"]').click();
  assert.equal(await d.page.locator('#npW57Palette [data-color="sage"]').getAttribute('aria-pressed'),'true');
  const selected=await selectText(d.page);await d.page.waitForTimeout(500);
  d.item.selected=selected;assert.ok(selected?.length>=6,'selection failed');
  await d.page.waitForTimeout(250);
  if(!(await d.page.locator('#npW57SelectionToolbar').isVisible())){
   // An artificial selectionchange is not equivalent to a real mouse
   // gesture. Try the actual pointer path before blaming the UI.
   const coords=await d.page.evaluate(()=>{
    const s=window.getSelection(),r=s?.rangeCount?s.getRangeAt(0):null;
    if(!r||r.collapsed)return null;
    const a=r.cloneRange(),z=r.cloneRange();
    a.setEnd(r.startContainer,r.startOffset+1);
    z.setStart(r.endContainer,r.endOffset-1);
    const p=a.getBoundingClientRect(),q=z.getBoundingClientRect();
    return{start:{x:p.left+1,y:p.top+p.height/2},end:{x:q.right-1,y:q.top+q.height/2}};
   });
   if(coords){
    await d.page.mouse.move(coords.start.x,coords.start.y);
    await d.page.mouse.down();
    await d.page.mouse.move(coords.end.x,coords.end.y,{steps:15});
    await d.page.mouse.up();
    await d.page.waitForTimeout(350);
   }
  }
  d.item.selectionDiag=await d.page.evaluate(()=>{
   const s=window.getSelection(),r=s?.rangeCount?s.getRangeAt(0):null;
   const el=r?.startContainer?.parentElement;
   const article=document.querySelector('main.np-u-reader-main article.article-body');
   const popup=document.querySelector('#selection-share-popup');
   return{selected:s?.toString().slice(0,110),collapsed:s?.isCollapsed,
    sourceBlock:el?.closest('p,li,blockquote')?.tagName||null,
    sourceInsideArticle:!!(article&&el&&article.contains(el)),
    hiddenAncestor:!!el?.closest('[hidden],[inert],[aria-hidden="true"]'),
    bounds:r?.getBoundingClientRect().toJSON()||null,
    toolbarHidden:document.querySelector('#npW57SelectionToolbar')?.hidden,
    nativePopupVisible:!!popup&&popup.getClientRects().length>0&&getComputedStyle(popup).visibility!=='hidden'};
  });
  console.log('W57_SELECTION_DIAG '+JSON.stringify(d.item.selectionDiag));
  assert.ok(await d.page.locator('#npW57SelectionToolbar').isVisible(),'W57 toolbar hidden after native drag');
  d.item.duplicate=await d.page.evaluate(()=>{
   const s=document.querySelector('#selection-share-popup');
   return s?{exists:true,visible:s.getClientRects().length>0&&getComputedStyle(s).visibility!=='hidden'}:{exists:false};
  });
  await snap(d.page,'desktop-selection');
  await d.page.locator('#npW57SelectionToolbar [data-w57-action="marker"]').click();
  await waitW57Store(d.page,'gb-highlights-v1',{count:1,positional:true,color:'sage'});
  await d.page.waitForFunction(()=>document.querySelectorAll('#npW57NotesList li[data-id]').length===1,null,{timeout:8000});
  const first=await d.page.evaluate(()=>JSON.parse(localStorage.getItem('gb-highlights-v1')||'[]').filter(x=>x.annotation?.version===1));
  assert.equal(first.length,1,'highlight save missing');
  d.item.marker={kind:first[0].annotation.kind,color:first[0].annotation.color,anchor:first[0].annotation.anchor};
  assert.equal(d.item.marker.color,'sage','highlight palette selection was not preserved');
  d.item.highlightCss=await d.page.evaluate(()=>({
   supported:typeof CSS!=='undefined'&&!!CSS.highlights&&typeof Highlight!=='undefined',
   rendered:typeof CSS!=='undefined'&&!!CSS.highlights?.has('np-w57-marker-sage'),
   rangeCount:CSS?.highlights?.get('np-w57-marker-sage')?.size||0
  }));
  if(d.item.highlightCss.supported)assert.equal(d.item.highlightCss.rendered,true,'marker not attached to CSS Custom Highlight registry');
  await snap(d.page,'desktop-sage-highlight');
  const again=await selectText(d.page);assert.ok(again);
  await d.page.waitForTimeout(350);
  await d.page.locator('#npW57SelectionToolbar [data-w57-action="note"]').click();
  await d.page.locator('#npW57NoteText').fill('Первоначальная заметка W57');
  await d.page.locator('#npW57SaveNote').click();
  await waitW57Store(d.page,'gb-reader-notes-v1',{count:1,text:'Первоначальная заметка W57'});
  await d.page.locator('#npW57NoteEditor').waitFor({state:'hidden'});
  const prev=await d.page.evaluate(()=>JSON.parse(localStorage.getItem('gb-reader-notes-v1')||'[]'));
  assert.equal(prev.length,1);
  // The fragment list is read-only apart from navigation and deletion.
  // Edit through the real selection toolbar; the shared Product note stays intact.
  const selectSaved=async()=>{
   await d.page.evaluate(async()=>{
    await GBHighlights.ensureRanges();
    const q=JSON.parse(localStorage.getItem('gb-highlights-v1'))[0];
    const r=GBReaderAnchors.resolve(GBReaderContract.articleRoot(document),q.annotation.anchor);
    if(!r)throw Error('Saved anchor unresolved');
    r.startContainer.parentElement.scrollIntoView({block:'center',behavior:'instant'});
   });
   await d.page.waitForTimeout(300);
   await d.page.evaluate(()=>{
    const q=JSON.parse(localStorage.getItem('gb-highlights-v1'))[0];
    const r=GBReaderAnchors.resolve(GBReaderContract.articleRoot(document),q.annotation.anchor);
    const selection=getSelection();selection.removeAllRanges();selection.addRange(r);
    document.dispatchEvent(new Event('selectionchange'));
   });
   await d.page.locator('#npW57SelectionToolbar').waitFor({state:'visible'});
  };
  await selectSaved();
  await d.page.locator('#npW57SelectionToolbar [data-w57-action="note"]').click();
  // The click starts an asynchronous library transaction. A hidden editor
  // still contains the cleared value from the previous save.
  await d.page.locator('#npW57NoteEditor').waitFor({state:'visible',timeout:8000});
  assert.equal(prev[0].quoteId,first[0].id,'note must belong to the selected marker');
  assert.equal(await d.page.locator('#npW57NoteText').inputValue(),prev[0].text);
  await d.page.locator('#npW57NoteText').fill('Исправленная заметка W57');
  await d.page.locator('#npW57SaveNote').click();
  await waitW57Store(d.page,'gb-reader-notes-v1',{count:1,text:'Исправленная заметка W57'});
  await d.page.locator('#npW57NoteEditor').waitFor({state:'hidden'});
  const next=await d.page.evaluate(()=>JSON.parse(localStorage.getItem('gb-reader-notes-v1')||'[]'));
  assert.equal(next.length,1);assert.equal(next[0].id,prev[0].id);
  d.item.note={count:next.length,idPreserved:true};
  const card=d.page.locator('#npW57NotesList li[data-id]').first();
  assert.deepEqual(await card.locator('[data-action]').evaluateAll(nodes=>nodes.map(n=>n.dataset.action).sort()),['delete','goto','note']);
  assert.equal(await card.locator('.np-w57-note-preview-text').count(),0);
  await card.locator('[data-action="note"]').click();
  await d.page.locator('#npW57NoteEditor').waitFor({state:'visible'});
  assert.equal(await d.page.locator('#npW57NoteText').inputValue(),next[0].text);
  await d.page.locator('#npW57CancelNote').click();
  await d.page.locator('#npW57NoteEditor').waitFor({state:'hidden'});
  await snap(d.page,'desktop-saved-note');
  // Choosing a palette color alone must not rewrite any saved fragment.
  const before=await d.page.evaluate(()=>localStorage.getItem('gb-highlights-v1'));
  await d.page.locator('#npW57Palette [data-color="lime"]').click();
  assert.equal(await d.page.evaluate(()=>localStorage.getItem('gb-highlights-v1')),before);
  await selectSaved();
  await d.page.locator('#npW57SelectionToolbar [data-w57-action="marker"]').click();
  await waitW57Store(d.page,'gb-highlights-v1',{count:1,positional:true,color:'lime'});
  const recolored=await d.page.evaluate(()=>JSON.parse(localStorage.getItem('gb-highlights-v1'))[0].annotation.color);
  assert.equal(recolored,'lime');
  d.item.recolor=recolored;
  await card.locator('[data-action="goto"]').click();
  assert.equal(await d.page.locator('#npW57NotesDetails').evaluate(x=>x.open),true);
  await snap(d.page,'desktop-lime-highlight');
  await d.page.locator('#npW57NotesList li[data-id] [data-action="delete"]').first().click();
  await waitW57Store(d.page,'gb-highlights-v1',{count:0,positional:true});
  await d.page.locator('#npW57Undo button').click();
  await d.page.locator('#npW57Undo').waitFor({state:'hidden'});
  await waitW57Store(d.page,'gb-highlights-v1',{count:1,positional:true,color:'lime'});
  assert.equal(await d.page.evaluate(()=>JSON.parse(localStorage.getItem('gb-highlights-v1')||'[]').filter(x=>x.annotation?.version===1).length),1);
 });
 const library='#gb-hl-panel';
 // Exercise the real visible Analytics opener, not a hidden FAB fallback.
 await safe('desktop-library-visible-opener',async()=>{
  const p=d.page,button=p.locator('#npULibraryButton'),dialog=p.locator(library);
  await button.waitFor({state:'visible'});
  await p.waitForFunction(()=>!document.getElementById('npULibraryButton')?.disabled&&
   typeof window.GBHighlights?.open==='function',null,{timeout:10000});
  assert.equal(await button.getAttribute('aria-haspopup'),'dialog');
  for(const dismissal of ['escape','button']){
   await button.click();
   await dialog.waitFor({state:'visible'});
   await p.waitForFunction(()=>document.getElementById('npULibraryButton')?.getAttribute('aria-expanded')==='true'&&
    document.getElementById('npULibraryButton')?.getAttribute('aria-busy')!=='true',null,{timeout:10000});
   assert.equal(await button.getAttribute('aria-controls'),'gb-hl-panel');
   assert.equal(await p.locator('#gb-hl-close').evaluate(el=>document.activeElement===el),true,'first real dialog focus');
   if(dismissal==='escape')await p.keyboard.press('Escape');
   else await p.locator('#gb-hl-close').click();
   await dialog.waitFor({state:'hidden'});
   assert.equal(await button.getAttribute('aria-expanded'),'false');
   assert.equal(await button.evaluate(el=>document.activeElement===el),true,'return focus to the actual Analytics opener');
   assert.equal(await button.isVisible(),true,'parent Analytics remains open');
  }
  d.item.visibleLibraryOpener={escape:true,closeButton:true,realFocus:true};
 });
 const openLibrary=async p=>{
  await p.bringToFront();
  if(!await p.locator(library).isVisible()){
   const inline=p.locator('#npULibraryButton');
   await (await inline.isVisible()?inline:p.locator('#gb-hl-fab')).click({timeout:5000});
  }
  await p.locator(`${library} [data-library-tab=note]`).click();
 };
 const editNote=async(p,id,text)=>{
  await p.locator(`${library} .gb-hl-item[data-id="${id}"] [data-library-action=edit-note]`).click();
  await p.locator('#gb-hl-note-text').fill(text);
 };
 const submitNote=p=>p.locator('#gb-hl-editor [type=submit]').click();
 const notes=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('gb-reader-notes-v1')||'[]'));
 await safe('desktop-library-same-and-cross-tab',async()=>{
  const p=d.page,other=await d.context.newPage();
  try{
   await other.goto(p.url(),{waitUntil:'domcontentloaded'});
   await other.waitForFunction(()=>window.__NP_W57_ANNOTATIONS__?.ready);
   await openLibrary(p);
   await waitW57Store(p,'gb-reader-notes-v1',{count:1,text:'Исправленная заметка W57'});
   const [record]=await notes(p),text='Исправлено через общую библиотеку';
   assert.ok(record?.id!=null,'dependent W57 save did not establish the library fixture');
   await editNote(p,record.id,text);
   await submitNote(p);
   for(const page of [p,other]){
    await waitW57Store(page,'gb-reader-notes-v1',{count:1,text});
    assert.equal(await page.locator('#npW57NotesList .np-w57-note-preview-text').count(),0);
   }
   await openLibrary(other);
   await editNote(other,record.id,text);
   assert.equal(await other.locator('#gb-hl-note-text').inputValue(),text);
   await other.locator('#gb-hl-close').click();
   await p.bringToFront();
   await p.locator(`${library} [data-library-tab=quote]`).click();
   await p.locator(`${library} .gb-hl-item[data-type=quote] [data-library-action=delete]`).click();
   const expectCount=async count=>{
    for(const page of [p,other])await page.waitForFunction(n=>{
     const cards=document.querySelectorAll('#npW57NotesList li[data-id]').length;
     const counter=document.querySelector('#npW57NotesCount').textContent;
     const ranges=[...CSS.highlights].filter(([k])=>k.startsWith('np-w57-')).reduce((sum,[,h])=>sum+h.size,0);
     return cards===n&&counter===String(n)&&ranges===n;
    },count,{timeout:4000});
   };
   await expectCount(0);
   await p.locator('#gb-hl-status [data-library-action=undo]').click();
   await expectCount(1);
  }finally{
   await other.close();
   if(await p.locator(library).isVisible())await p.locator('#gb-hl-close').click();
  }
 });
 for(const mode of ['edit','delete','different-note','ordinary'])await safe('library-conflict-'+mode,async()=>{
  const context=await chrome.newContext({viewport:{width:1440,height:900}});
  try{
   const p=await context.newPage(),other=await context.newPage();
   await p.goto(d.page.url());
   await p.evaluate(()=>localStorage.setItem('gb-reader-notes-v1',JSON.stringify(['alpha','beta'].map(id=>
    ({id,text:`Original ${id}`,url:location.origin+location.pathname,savedAt:Date.now()})))));
   await Promise.all([p.reload(),other.goto(d.page.url())]);
   await openLibrary(p);
   await editNote(p,'alpha','Draft A');
   if(mode!=='ordinary'){
    await openLibrary(other);
     if(mode==='delete'){
      await other.locator(`${library} .gb-hl-item[data-id=alpha] [data-library-action=delete]`).click();
      await other.waitForFunction(()=>JSON.parse(localStorage.getItem('gb-reader-notes-v1')||'[]').every(n=>n.id!=='alpha'),null,{timeout:8000});
      await other.locator('#gb-hl-status [data-library-action=undo]').waitFor({state:'visible'});
     }else{
      const target=mode==='edit'?'alpha':'beta';
      await editNote(other,target,'Commit B');await submitNote(other);
      await other.waitForFunction(id=>JSON.parse(localStorage.getItem('gb-reader-notes-v1')||'[]').some(n=>n.id===id&&n.text==='Commit B'),target,{timeout:8000});
      await other.locator('#gb-hl-editor').waitFor({state:'hidden'});
     }
   }
   const conflict=mode==='edit'||mode==='delete';
    const before=await p.evaluate(()=>localStorage.getItem('gb-reader-notes-v1'));
    await p.bringToFront();
    await submitNote(p);
    if(conflict){
     await p.waitForFunction(()=>/Черновик не сохранён/.test(document.querySelector('#gb-hl-status')?.textContent||'')&&document.querySelector('#gb-hl-note-text')?.readOnly===false,null,{timeout:8000});
     assert.equal(await p.evaluate(()=>localStorage.getItem('gb-reader-notes-v1')),before,'refused commit must preserve exact note bytes');
    }else{
     await p.waitForFunction(()=>JSON.parse(localStorage.getItem('gb-reader-notes-v1')||'[]').some(n=>n.id==='alpha'&&n.text==='Draft A'),null,{timeout:8000});
     await p.locator('#gb-hl-editor').waitFor({state:'hidden'});
    }
    const read=async page=>Object.fromEntries((await notes(page)).map(n=>[n.id,n.text]));
    const saved=await read(p);
   assert.equal(await p.locator('#gb-hl-editor').isVisible(),conflict);
   if(conflict){
    assert.equal(await p.locator('#gb-hl-note-text').inputValue(),'Draft A');
    assert.match(await p.locator('#gb-hl-status').textContent(),/Черновик не сохранён/);
   }
   assert.equal(saved.alpha,mode==='edit'?'Commit B':mode==='delete'?undefined:'Draft A');
   assert.equal(saved.beta,mode==='different-note'?'Commit B':'Original beta');
   await other.reload();
   assert.deepEqual(await read(other),saved);
  }finally{await context.close();}
 });
 await safe('desktop-glossary-source-integrity',async()=>{
  // The tested source contains a visible gterm and a large hidden gtip.
  // Range.toString() includes the hidden tooltip, so the saved quote MUST
  // instead use the author-visible textual projection.
  const paragraph=await saltersParagraph(d.page);
  await paragraph.locator('.gterm[data-term="диссентер"] .gtip').waitFor({state:'attached',timeout:15000});
  // Measure settled source lines before testing the selection toolbar.
  await paragraph.scrollIntoViewIfNeeded();
  await d.page.evaluate(async selector=>{
   document.querySelector(selector).scrollIntoView({block:'center',behavior:'instant'});
   await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  },SALTERS_PARAGRAPH);
  await d.page.waitForFunction(selector=>{
   const r=document.querySelector(selector)?.getBoundingClientRect();
   return r&&r.top<innerHeight&&r.bottom>0;
  },SALTERS_PARAGRAPH);
  const fixture=await d.page.evaluate(selector=>{
   const block=document.querySelector(selector);
   if(!block)return{error:'Authored Salters source paragraph missing'};
   const term=block.querySelector('.gterm[data-term="диссентер"]');
   if(!term)return{error:'Gill glossary gterm/gtip absent'};
   const walker=document.createTreeWalker(block,NodeFilter.SHOW_TEXT),nodes=[];let n;
   while((n=walker.nextNode()))nodes.push(n);
   const start=nodes.find(x=>term.contains(x)&&!x.parentElement.closest('.gtip,.tooltip'));
   const i=nodes.indexOf(start);
   const end=nodes.slice(i+1).find(x=>x.nodeValue.trim().length>12&&
    !x.parentElement.closest('.gtip,.btip,.tooltip')&&!term.contains(x));
   if(!start||!end)return{error:'Visible text nodes around glossary missing'};
   const range=document.createRange();
   range.setStart(start,0);
   range.setEnd(end,Math.min(50,end.nodeValue.length));
   let expected='';
   for(const leaf of nodes){
    if(leaf.parentElement.closest('.gtip,.btip,.tooltip,[hidden],[inert],[aria-hidden="true"]'))continue;
    if(!range.intersectsNode(leaf))continue;
    const from=leaf===start?0:0;
    const to=leaf===end?Math.min(50,leaf.nodeValue.length):leaf.nodeValue.length;
    expected+=leaf.nodeValue.slice(from,to);
   }
   const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);
   document.dispatchEvent(new Event('selectionchange',{bubbles:true}));
   document.dispatchEvent(new MouseEvent('mouseup',{bubbles:true}));
   return{expected,raw:range.toString(),bounds:range.getBoundingClientRect().toJSON(),
    glossary:term.querySelector('.gtip')?.textContent?.slice(0,65)||''};
  },SALTERS_PARAGRAPH);
  d.item.glossaryFixture={...fixture,raw:fixture.raw?.slice(0,250)};
  assert.ok(!fixture.error,fixture.error);
  assert.ok(fixture.raw.length>fixture.expected.length+20,
   'fixture must demonstrably include hidden glossary in native Range.toString');
  assert.ok(fixture.expected.length>=6,'visible authored passage too short');
  await d.page.locator('#npW57SelectionToolbar').waitFor({state:'visible',timeout:5000});
  assert.equal(await d.page.locator('#npW57SelectionToolbar').isVisible(),true,
   'contextual actions should appear on genuine visible glossary-adjacent selection');
  const before=await d.page.evaluate(()=>JSON.parse(localStorage.getItem('gb-highlights-v1')||'[]'));
  await d.page.locator('#npW57SelectionToolbar [data-w57-action="marker"]').click();
  await d.page.waitForFunction(ids=>JSON.parse(localStorage.getItem('gb-highlights-v1')||'[]')
   .some(x=>!ids.includes(x.id)&&x.annotation?.version===1),before.map(x=>x.id),{timeout:10000});
  const after=await d.page.evaluate(()=>JSON.parse(localStorage.getItem('gb-highlights-v1')||'[]'));
  const record=after.find(x=>!before.some(y=>y.id===x.id)&&x.annotation?.version===1);
  assert.ok(record,'glossary-adjacent selection must save an independent annotation');
  assert.equal(record.text,fixture.expected,
   'saved quote must contain only visible authored text, never glossary tooltip contents');
  assert.equal(record.annotation.anchor.exact,fixture.expected,'anchor exact must match visible quote');
  assert.equal(record.annotation.anchor.projection,'reader-visible-v1',
   'quote must declare visible coordinate mapping');
  assert.ok(!record.text.includes(fixture.glossary.slice(0,20)),
   'hidden glossary text leaked into saved quote');
  d.item.glossary={visibleLength:fixture.expected.length,nativeRangeLength:fixture.raw.length,
   storedLength:record.text.length,restorableId:record.id};
  await snap(d.page,'desktop-glossary-visible');
  await d.page.reload({waitUntil:'domcontentloaded'});
  await d.page.waitForFunction(()=>window.__NP_W57_ANNOTATIONS__?.ready===true);
  // Shell readiness is deliberately earlier than lazy range restoration.
  // Require the actual saved record's rendered row AND its exact highlight;
  // a genuinely orphaned record must still fail rather than be retried away.
  await d.page.waitForFunction(id=>{
   const row=[...document.querySelectorAll('#npW57NotesList li[data-id]')].find(el=>el.dataset.id===id);
   const record=JSON.parse(localStorage.getItem('gb-highlights-v1')||'[]').find(x=>x.id===id);
   const group=CSS.highlights?.get('np-w57-'+record?.annotation?.kind+'-'+record?.annotation?.color);
   return !!row&&!!window.GBReaderAnchors&&!!group&&[...group].some(r=>{
    const article=window.GBReaderContract?.articleRoot?.(document);
    const expected=article&&window.GBReaderAnchors.resolve(article,record.annotation.anchor);
    return !!expected&&window.GBReaderAnchors.sameRange(r,expected);
   });
  },record.id,{timeout:10000});
  const restored=await d.page.evaluate(id=>({
   saved:JSON.parse(localStorage.getItem('gb-highlights-v1')||'[]').some(x=>x.id===id),
   unresolved:window.__NP_W57_ANNOTATIONS__?.orphanCount?.(),
   painted:CSS.highlights&&[...CSS.highlights.values()].some(h=>h.size>0)
  }),record.id);
  assert.equal(restored.saved,true,'reloading must not discard valid visible quotation');
  assert.equal(restored.unresolved,0,'visible source range must restore after reload');
  assert.equal(restored.painted,true,'glossary quote highlight must repaint after reload');
  d.item.glossary.restored=restored;
 });
 await safe('desktop-glossary-first-pointer-click',async()=>{
  const p=d.page;
  const paragraph=await saltersParagraph(p);
  await paragraph.scrollIntoViewIfNeeded();
  await p.mouse.move(5,5);
  const points=await paragraph.evaluate(el=>{
   const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
   const nodes=[];
   while(walker.nextNode())if(!walker.currentNode.parentElement.closest('.gtip,.btip'))nodes.push(walker.currentNode);
   return [['Солтерс-Холле',false],['обсуждали',true]].map(([text,end])=>{
    const n=nodes.find(leaf=>leaf.nodeValue.includes(text));
    const i=n.nodeValue.indexOf(text)+(end?text.length-1:0);
    const r=document.createRange();r.setStart(n,i);r.setEnd(n,i+1);
    const box=r.getBoundingClientRect();
    return [end?box.right-.1:box.left+.1,box.y+box.height/2];
   });
  });
  await p.mouse.move(...points[0]);await p.mouse.down();
  await p.mouse.move(...points[1],{steps:26});await p.mouse.up();
  const marker=p.locator('#npW57SelectionToolbar [data-w57-action=marker]');
  await marker.waitFor();
  const point=await marker.evaluate((el,selector)=>{
   const r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
   const selection=getSelection(),block=document.querySelector(selector);
   if(!selection?.rangeCount||!block)throw Error('Missing real pointer selection');
   const range=selection.getRangeAt(0);
   if(!block.contains(range.startContainer)||!block.contains(range.endContainer))
    throw Error('Pointer selection escaped authored paragraph');
   const walker=document.createTreeWalker(block,NodeFilter.SHOW_TEXT);
   let text='',leaf;
   while((leaf=walker.nextNode())){
    if(leaf.parentElement.closest('.gtip,.btip,.tooltip,[hidden],[inert],[aria-hidden="true"]')||
      !range.intersectsNode(leaf))continue;
    const from=leaf===range.startContainer?range.startOffset:0;
    const to=leaf===range.endContainer?range.endOffset:leaf.nodeValue.length;
    text+=leaf.nodeValue.slice(from,to);
   }
   return {x,y,hit:el.contains(document.elementFromPoint(x,y)),text,raw:selection.toString()};
  },SALTERS_PARAGRAPH);
  assert.match(point.text,/Солтерс-Холле/);
  assert.match(point.text,/Диссентеры/);
  assert.match(point.text,/обсуждали/);
  assert.equal(point.hit,true,'tooltip must not cover the marker action after real drag');
  const before=await p.evaluate(()=>JSON.parse(localStorage.getItem('gb-highlights-v1')||'[]').map(q=>q.id));
  await p.mouse.click(point.x,point.y);
  await p.waitForFunction(({ids,text})=>JSON.parse(localStorage.getItem('gb-highlights-v1')||'[]')
   .some(q=>!ids.includes(q.id)&&q.text===text&&q.annotation?.kind==='marker'&&
    q.annotation.anchor?.exact===text&&q.annotation.anchor?.projection==='reader-visible-v1'),
   {ids:before,text:point.text},{timeout:10000});
  const saved=await p.evaluate(({ids,text})=>JSON.parse(localStorage.getItem('gb-highlights-v1')||'[]')
   .filter(q=>!ids.includes(q.id)&&q.text===text&&q.annotation?.kind==='marker'),
   {ids:before,text:point.text});
  assert.equal(saved.length,1,'first direct click must save the actual visible selection exactly once');
  d.item.firstPointer={raw:point.raw,visible:point.text,id:saved[0].id};
 });
 await safe('desktop-dark',async()=>{
  await d.page.evaluate(()=>window.GBReaderPreferences?.setTheme?.('dark',{source:'w57-qa'}));
  await d.page.waitForTimeout(250);
  await snap(d.page,'desktop-dark');
  // Exercise the real hover and the CSS playback states without starting
  // synthesis in a visual test. Leave keyboard focus and SVG progress intact.
  await d.page.emulateMedia({reducedMotion:'no-preference'});
  const play=d.page.locator('.gbs-rail-playwrap .gb-ember:visible');
  const paint=()=>play.evaluate(button=>{
   const style=getComputedStyle(button);
   const badge=button.closest('.gbs-rail-playwrap').querySelector('.gbs-rail-spdbadge');
   return [style.boxShadow,style.filter,getComputedStyle(badge).boxShadow];
  });
  assert.equal(await d.page.evaluate(()=>document.documentElement.classList.contains('dark')),true);
  assert.deepEqual(await paint(),['none','none','none'],'dark Play at rest');
  await play.hover({timeout:4000});
  assert.deepEqual(await paint(),['none','none','none'],'dark Play hover');
  const initial=await play.getAttribute('data-state');
  try{
   for(const state of ['playing','paused']){
    await play.evaluate((button,state)=>button.setAttribute('data-state',state),state);
    assert.equal(await play.evaluate(el=>getComputedStyle(el).animationName),'none','no pulsing Play halo');
    assert.deepEqual(await paint(),['none','none','none'],'dark Play '+state);
    assert.ok(await play.locator('.gb-ember__ring-svg').isVisible(),'progress ring remains visible');
   }
  }finally{
   await play.evaluate((button,value)=>value===null?button.removeAttribute('data-state'):button.setAttribute('data-state',value),initial);
  }
 });
   await safe('W38 speed popup surface',async()=>{
   const w38Play=d.page.locator('.gbs-rail-playwrap .gb-ember:visible');
   const w38Edge=d.page.locator('#npUEdgeToggle');
   assert.equal(await w38Play.count(),1,'W38 native Play missing');
   assert.equal(await w38Edge.count(),1,'W38 Research edge toggle missing');
   const readW38Popup=async()=>{
    await w38Play.hover({timeout:4000});
    const popup=w38Play.locator('xpath=..').locator('.gb-ember-expand.is-open');
    await popup.waitFor({state:'visible',timeout:4000});
    return popup.evaluate(node=>{
     const style=getComputedStyle(node),rates=[...node.querySelectorAll('[data-speed]')];
     const active=rates.find(x=>x.getAttribute('aria-checked')==='true');
     return{
      background:style.backgroundColor,
      border:style.borderTopColor,
      rates:rates.map(x=>({speed:x.dataset.speed,color:getComputedStyle(x).color})),
      active:active?{speed:active.dataset.speed,background:getComputedStyle(active).backgroundColor,color:getComputedStyle(active).color}:null
     };
    });
   };
   const waitW38Panel=async(open)=>{
    await d.page.waitForFunction(open=>document.body.classList.contains('np-u-inline-header-actions')===open,open,{timeout:5000});
   };
   await waitW38Panel(true);
   const darkOpen=await readW38Popup();
   assert.equal(darkOpen.background,'rgb(39, 36, 33)','W38 dark open popup must use warm pane surface');
   assert.equal(darkOpen.border,'rgb(71, 64, 58)','W38 dark open popup must use warm pane rule');
   assert.equal(darkOpen.rates.length,6,'W38 dark popup must retain six native rates');
   assert.ok(darkOpen.rates.filter(x=>x.speed!==darkOpen.active?.speed).every(x=>x.color==='rgb(239, 229, 213)'),'W38 dark rate numerals must remain warm gold');
   assert.deepEqual(darkOpen.active&&{background:darkOpen.active.background,color:darkOpen.active.color},
    {background:'rgb(121, 52, 62)',color:'rgb(255, 248, 239)'},'W38 native red active chip must remain unchanged');
   await d.page.mouse.move(0,0);
   await d.page.waitForFunction(()=>!document.querySelector('.gb-ember-expand.is-open'),null,{timeout:5000});
   await w38Edge.click();
   await waitW38Panel(false);
   const darkClosed=await readW38Popup();
   assert.equal(darkClosed.background,darkOpen.background,'dark speed surface changes when Research closes');
   assert.equal(darkClosed.border,darkOpen.border,'dark speed border changes when Research closes');
   assert.equal(darkClosed.rates.length,6,'dark closed popup lost native rate choices');
   assert.ok(darkClosed.rates.filter(x=>x.speed!==darkClosed.active?.speed).every(x=>x.color==='rgb(239, 229, 213)'),'dark closed rate numerals must remain warm gold');
   assert.deepEqual(darkClosed.active&&{background:darkClosed.active.background,color:darkClosed.active.color},
    {background:'rgb(121, 52, 62)',color:'rgb(255, 248, 239)'},'dark closed native red active chip must remain unchanged');
   await d.page.mouse.move(0,0);
   await d.page.waitForFunction(()=>!document.querySelector('.gb-ember-expand.is-open'),null,{timeout:5000});
   await w38Edge.click();
   await waitW38Panel(true);
   await d.page.evaluate(()=>window.GBReaderPreferences?.setTheme?.('light',{source:'w38-speed-popup-visual-contract'}));
   await d.page.waitForFunction(()=>window.GBReaderPreferences?.get?.().theme==='light',null,{timeout:5000});
   const lightOpen=await readW38Popup();
   assert.notEqual(lightOpen.background,'rgb(27, 29, 33)','W38 light popup inherited rejected dark navy');
   await d.page.mouse.move(0,0);
   await d.page.waitForFunction(()=>!document.querySelector('.gb-ember-expand.is-open'),null,{timeout:5000});
   await w38Edge.click();
   await waitW38Panel(false);
   const lightClosed=await readW38Popup();
   assert.equal(lightClosed.background,lightOpen.background,'light speed surface changes when Research closes');
   assert.equal(lightClosed.border,lightOpen.border,'light speed border changes when Research closes');
   d.item.w38SpeedPopup={darkOpen,darkClosed,lightOpen,lightClosed};
   await d.page.evaluate(()=>window.GBReaderPreferences?.setTheme?.('dark',{source:'w38-speed-popup-visual-contract-restore'}));
   await d.page.waitForFunction(()=>window.GBReaderPreferences?.get?.().theme==='dark',null,{timeout:5000});
   await w38Edge.click();
   await waitW38Panel(true);
  });
await d.context.close();
 const m=await scene(chrome,'gill-mobile','/articles/dzhon-gill-chast-2-uchenyi/?reader-pilot=1&paper=space',390,844);
 await nativeChecks(m);
 await snap(m.page,'gill-mobile-chromium-390');
 await m.context.close();
 // Review layout at the actual user-facing breakpoints, not one 1440px image.
 for(const [width,height,name] of [[320,844,'mobile-320'],[768,900,'tablet-768'],
  [1120,900,'native-1120'],[1121,900,'pilot-1121'],[1280,900,'desktop-1280'],[1366,900,'desktop-1366'],[1440,900,'desktop-1440'],[1920,900,'desktop-1920']]){
  const extra=await scene(chrome,name,
   '/articles/dzhon-gill-chast-2-uchenyi/?reader-pilot=1&paper=space',width,height);
  extra.item.geometry=await extra.page.evaluate(()=>{
   const main=document.querySelector('main.np-u-reader-main'),rect=main?.getBoundingClientRect();
   const visible=el=>!!el&&!!el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden';
   return {overflow:document.documentElement.scrollWidth>innerWidth+1,
    center:rect?Math.round(rect.left+rect.width/2):null,viewportCenter:innerWidth/2,
    mainWidth:rect?.width||0,visibleResearch:!!document.querySelector('#npUResearch')?.getClientRects().length,
    integratedSeriesRail:visible(document.querySelector('.gbs2-world > .gbs-rail[data-reader-integrated-rail="series"]')),
    outline:visible(document.querySelector('#npUOutline'))};
  });
  if(extra.item.geometry.overflow)REPORT.failures.push({name,reason:'horizontal overflow',geometry:extra.item.geometry});
  if(width>=1121){
   const integrated=width>=1121;
   assert.equal(extra.item.geometry.integratedSeriesRail,integrated,name+' integrated series rail breakpoint');
   assert.equal(extra.item.geometry.outline,!integrated,name+' outline/native rail ownership');
   extra.item.seriesChrome=integrated?await seriesChrome(extra.page):null;
  }
  await snap(extra.page,width===320?'gill-mobile-chromium-320':name);
  if(width>=1280){
   await safe(name+'-settings',async()=>{
    const p=extra.page;
    const native=p.locator('#railSettingsBtn');
    const trigger=await native.isVisible()?native:p.locator('#npUOutline .np-u-type-open');
    await trigger.click();
    const panel=p.locator('#npUFontPanel');
    assert.equal(await panel.isVisible(),true);
    assert.equal(await p.locator('#gillSettingsOverlay').getAttribute('aria-hidden'),'true');
    assert.equal(await trigger.getAttribute('aria-controls'),'npUFontPanel');
    assert.equal(await trigger.getAttribute('aria-expanded'),'true');
    const [r,h]=await Promise.all([panel.boundingBox(),p.locator('main h1').first().boundingBox()]);
    assert.ok(r.x+r.width<=h.x||r.y+r.height<=h.y||h.y+h.height<=r.y,'settings overlap H1');
    const range=panel.locator('[data-np-u-scale-range]');
    const scaleValue=panel.locator('[data-np-u-scale-value]');
    await range.focus();
    await range.press('Home');
    for(let percent=85;percent<=125;percent+=5){
     assert.equal(await scaleValue.innerText(),percent+'%');
     assert.equal(Math.round(await p.evaluate(()=>GBReaderPreferences.get().fontScale)*100),percent);
     if(percent<125)await range.press('ArrowRight');
    }
    assert.equal(await panel.locator('[data-np-u-scale-step="1"]').getAttribute('aria-disabled'),'true');
    await panel.locator('[data-np-u-scale-step="-1"]').click();
    assert.equal(await scaleValue.innerText(),'120%');
    await panel.locator('.np-w57-sample summary').click();
    assert.equal(await panel.locator('.np-w57-sample').evaluate(el=>el.open),true);
    await panel.locator('.np-w57-sample summary').click();
    const reset=panel.locator('[data-np-u-type-reset]');
    assert.equal(await reset.evaluate(el=>getComputedStyle(el).textDecorationLine),'none');
    await reset.click();
    assert.equal(await scaleValue.innerText(),'100%');
    await panel.locator('[data-np-u-type-theme=sepia]').click();
    assert.equal(await p.evaluate(()=>window.GBReaderPreferences.get().theme),'sepia');
    await panel.locator('[data-np-u-type-font=cormorant]').click();
    assert.match(await (await saltersParagraph(p)).evaluate(e=>getComputedStyle(e).fontFamily),/Cormorant/);
    await snap(p,name+'-settings');
    await p.keyboard.press('Escape');
    assert.equal(await panel.isHidden(),true);
    assert.equal(await trigger.evaluate(e=>e===document.activeElement),true);
   });
  }
  if(width<1121) await nativeChecks(extra);
  await extra.context.close();
 }
 // Pin the owner-approved W57/native ownership transition on both sides of 1121px.
 for(const [width,expected] of [[1120,false],[1121,true]]){
  const boundary=await scene(chrome,'series-breakpoint-'+width,
   '/articles/dzhon-gill-chast-2-uchenyi/?reader-pilot=1&paper=space',width,800);
  try{
   const ownership=await boundary.page.evaluate(()=>({
    rail:!!document.querySelector('.gbs2-world > .gbs-rail[data-reader-integrated-rail="series"]')?.getClientRects().length,
    outline:!!document.querySelector('#npUOutline')?.getClientRects().length,
    w57:document.body.classList.contains('np-w57-ready'),
    nativeBar:!!document.querySelector('.mobile-top-bar[data-gill-mobile-bar]')?.getClientRects().length,
    overflow:document.documentElement.scrollWidth>innerWidth+1
   }));
   assert.equal(ownership.rail,expected,'1121px integrated series rail boundary at '+width);
   assert.equal(ownership.outline,false,'Gill must never show the alternate outline at '+width);
   assert.equal(ownership.w57,expected,'W57 activation at '+width);
   assert.equal(ownership.nativeBar,!expected,'native Gill toolbar boundary at '+width);
   if(!expected) await nativeChecks(boundary);
   assert.equal(ownership.overflow,false,'1121px breakpoint overflow at '+width);
   REPORT.scenes.push({name:'series-breakpoint-'+width,width,height:800,response:boundary.item.response,
    actualUrl:boundary.item.actualUrl,state:ownership,errors:boundary.item.errors});
  }finally{await boundary.context.close()}
 }
 const alt=await scene(chrome,'independent-article','/articles/kod-da-vinchi/?reader-pilot=1&paper=space',1440,900);
 await snap(alt.page,'other-article');await alt.context.close();
 fox=await firefox.launch({headless:true});
 safari=await webkit.launch({headless:true});
 for(const [engine,browser] of [['firefox',fox],['webkit',safari]]){
  for(const width of [1121,1440]){
   const d=await scene(browser,'desktop-'+engine+'-'+width,'/articles/dzhon-gill-chast-2-uchenyi/?reader-pilot=1&paper=space',width,900);
   try{d.item.seriesChrome=await seriesChrome(d.page);await snap(d.page,'desktop-'+engine+'-'+width);}
   finally{await d.context.close();}
  }
 }
 for(const [engine,browser] of [['chromium',chrome],['firefox',fox],['webkit',safari]]){
  for(const path of hardPaths){
   await safe(engine+'-hard-texts-'+path,async()=>{
    const s=await scene(browser,engine+'-hard-texts-'+path,path,1440,900);
    try{
     assert.equal(s.item.state.ready,true);
     assert.equal(await s.page.locator('#npUResearch').count(),1);
     assert.ok(s.item.state.width<=s.item.state.viewport+1,'horizontal overflow');
     const folded=await s.page.evaluate(()=>document.body.classList.contains('np-u-hide-right'));
     await s.page.locator('#npUEdgeToggle').click();
     await s.page.waitForFunction(f=>document.body.classList.contains('np-u-hide-right')!==f,folded);
     await s.page.locator('#npUEdgeToggle').click();
     await s.page.waitForFunction(f=>document.body.classList.contains('np-u-hide-right')===f,folded);
     assert.deepEqual(s.item.errors,[]);
    }finally{await s.context.close()}
   });
  }
 }
 await safe('chromium-summary-ownership',()=>summaryOwnershipChecks(chrome,'chromium'));
 await safe('firefox-summary-ownership',()=>summaryOwnershipChecks(fox,'firefox'));
 await safe('webkit-summary-ownership',()=>summaryOwnershipChecks(safari,'webkit'));
 await safe('chromium-section-follow',()=>sectionFollowChecks(chrome,'chromium-section-follow'));
 await safe('firefox-section-follow',()=>sectionFollowChecks(fox,'firefox-section-follow'));
 await safe('webkit-section-follow',()=>sectionFollowChecks(safari,'webkit-section-follow'));
 // Compare the same Gill route at the same mobile widths in BOTH engines.
 // Earlier evidence paired Chromium 320px with WebKit 390px, making responsive
 // differences look like engine/source-version differences.
 for(const [width,height] of [[320,844],[390,844]]){
  const w=await scene(safari,'gill-mobile-webkit-'+width,
   '/articles/dzhon-gill-chast-2-uchenyi/?reader-pilot=1&paper=space',width,height);
  await nativeChecks(w);
  await snap(w.page,'gill-mobile-webkit-'+width);
  await w.context.close();
 }
 for(const [width,height] of [[320,844],[390,844]]){
  const f=await scene(fox,'gill-mobile-firefox-'+width,
   '/articles/dzhon-gill-chast-2-uchenyi/?reader-pilot=1&paper=space',width,height);
  await nativeChecks(f);
  await snap(f.page,'gill-mobile-firefox-'+width);
  await f.context.close();
 }
}catch(e){REPORT.failures.push({name:'bootstrap',error:String(e).slice(0,1400)})}
finally{
 try{await verifyCaptureCorpus()}catch(error){REPORT.failures.push({name:'capture-corpus',error:String(error).slice(0,2000)})}
 await writeFile(resolve(OUT,'report.json'),JSON.stringify(REPORT,null,2));
 console.log('W57_AUDIT_REPORT '+JSON.stringify(REPORT));
 await Promise.allSettled([chrome?.close(),fox?.close(),safari?.close()]);
 server?.kill('SIGTERM');
}
if(REPORT.failures.length){console.error('W57_BROWSING_FAILED '+REPORT.failures.length);process.exitCode=1}
else console.log('W57_BROWSING_ALL_PASS');
