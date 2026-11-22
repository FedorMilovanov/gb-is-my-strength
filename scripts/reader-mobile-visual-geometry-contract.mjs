#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
const repo=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const {chromium,webkit}=createRequire(import.meta.url)('playwright');
const out=process.env.READER_VISUAL_SHOTS||'C:/Users/Fedor/AppData/Local/Temp/reader-W81-qa';
fs.mkdirSync(out,{recursive:true});
const cases=[['part','/articles/dzhon-gill-chast-2-uchenyi/'],['context','/articles/dzhon-gill-istoricheskiy-kontekst/'],['reference','/articles/dzhon-gill-spravochnik/']];
const results=[];
for(const [engine,driver] of Object.entries({chromium,webkit})){
 const browser=await driver.launch();
 for(const [kind,route] of cases){
  for(const width of kind==='part'?[320,390,546,768]:[390]){
   const ctx=await browser.newContext({viewport:{width,height:844},isMobile:width<500,hasTouch:width<500,serviceWorkers:'block',reducedMotion:'reduce'});
   const page=await ctx.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   const response=await page.goto('http://127.0.0.1:19061'+route,{waitUntil:'domcontentloaded',timeout:20000});
   assert.equal(response.status(),200);
   const m=await page.evaluate(()=>{
    const q=(s)=>document.querySelector('.mobile-top-bar '+s);
    const r=(x)=>x?.getBoundingClientRect();
    const play=q('.reader-mobile-play'),badge=q('.reader-mobile-speed-badge'),chip=q('.reader-mobile-speed-chip'),settings=q('#mobSettingsBtn'),save=q('.mobile-top-save'),glyph=q('.gb-ember__glyph');
    const hit=(el,x,y)=>{const v=document.elementFromPoint(x,y);return v===el||el.contains(v)};
    const centerX=(el,sub)=>{if(!el||!sub)return 999;const a=r(el),b=r(sub);return b.x+b.width/2-a.x-a.width/2};
    const p=r(play),b=r(badge),c=r(chip);
    return {over:document.documentElement.scrollWidth-innerWidth,group:r(q('.reader-mobile-play-group'))?.width,
      rateHit:hit(badge,b.x+b.width/2,b.y+b.height/2),chipHit:hit(badge,c.x+c.width/2,c.y+c.height/2),
      playHit:hit(play,p.x+29,p.y+20),settingOffset:centerX(settings,settings.querySelector('svg')),
      saveOffset:centerX(save,save.querySelector('svg')),glyphOffset:centerX(play,glyph),
      state:play.dataset.state,ring:r(q('.gb-ember__ring-svg'))?.width,
      glyphVisible:getComputedStyle(glyph).display!=='none'&&getComputedStyle(glyph).visibility!=='hidden'&&Number(getComputedStyle(glyph).opacity)>.9};
   });
   assert.equal(m.over,0,engine+' '+kind+' '+width+' overflow');
   assert.ok(Math.abs(m.group-68)<1,engine+' '+width+' 68px group');
   assert.ok(m.rateHit&&m.chipHit&&m.playHit,engine+' '+width+' hitboxes');
   assert.ok(Math.abs(m.settingOffset)<2&&Math.abs(m.saveOffset)<2,engine+' '+width+' svg alignment');
   assert.ok(Math.abs(m.glyphOffset)<3&&m.state==='idle'&&m.ring>=36&&m.glyphVisible,engine+' '+width+' visible Play inside ring');
   await page.screenshot({path:path.join(out,engine+'-'+kind+'-'+width+'-header.jpg'),type:'jpeg',quality:73,clip:{x:0,y:0,width,height:180}});
   if(kind!=='part'){
     await page.evaluate(()=>document.querySelector('#mobPartTocBtn')?.click());
     await page.waitForTimeout(170);
     const toc=await page.evaluate(()=>{
       const item=document.querySelector('#partTocOverlay .gbat-part.cur');
       const dots=[...(item?.querySelectorAll('.gbat-sub .gbat-dot')||[])];
       const rail=item?.querySelector('.gbat-rail');
       return {label:item?.classList.contains('gbat-part--label'),count:dots.length,visible:dots.filter(x=>getComputedStyle(x).display!=='none').length,rail:getComputedStyle(rail).display};
     });
     assert.ok(toc.label&&toc.count>0&&toc.visible===0&&toc.rail==='none',engine+' '+kind+' plain TOC');
     m.toc=toc;
     await page.screenshot({path:path.join(out,engine+'-'+kind+'-'+width+'-toc.jpg'),type:'jpeg',quality:73});
   }
   assert.deepEqual(errors,[],engine+' '+kind+' JS errors');
   results.push({engine,kind,width,...m});
   await ctx.close();
  }
 }
 await browser.close();
}
fs.writeFileSync(path.join(out,'result.json'),JSON.stringify(results,null,2));
console.log(JSON.stringify({passed:results.length,output:out,results:results.map(x=>({engine:x.engine,kind:x.kind,width:x.width,settingsOffset:x.settingOffset,saveOffset:x.saveOffset,visibleDots:x.toc?.visible}))},null,2));
