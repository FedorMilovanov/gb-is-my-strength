'use strict';
/** Check both the Play hit area and the painted ring. The W101 mobile series
 * uses a 32px ring inside a 44px button. Standalone mobile uses the 40px
 * ReaderMobilePlayGroup beside its 44px speed control in an 88px group.
 * Use READER_LOCAL_URL to run against a standalone owner preview.
 */
const {chromium,firefox,webkit}=require('playwright');
const ORIGIN=(process.env.READER_LOCAL_URL||'http://127.0.0.1:8790').replace(/\/$/,'');
const routes={
 hermeneutics:'/articles/hermenevticheskaya-otsenka-hristotsentrichnoy-germenevtiki/',
 apostasy:'/hard-texts/otstuplenie-ot-very-iuda-evreyam-6/',
 gill:'/articles/dzhon-gill-chast-1-chelovek/',
 baptists:'/baptisty-rossii/dva-sezda-1884/',
};
(async()=>{
 const issues=[],results=[];
 for(const engine of [chromium,firefox,webkit]){
  const browser=await engine.launch({headless:true});
  for(const width of [320,375,390,414,430,480,1440]){
   const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'});
   await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/,r=>r.abort());
   for(const [family,route] of Object.entries(routes)){
    const page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const response=await page.goto(ORIGIN+route,{waitUntil:'domcontentloaded',timeout:16000});
    await page.waitForTimeout(120);
    const play=page.locator('button.gb-ember').filter({visible:true}).first();
    if(!await play.count()){
     issues.push({engine:engine.name(),width,family,reason:'missing play'});
     await page.close();continue;
    }
    await page.evaluate(()=>window.GBReaderPreferences.setTheme('dark',{source:'play-geometry-qa'}));
    await page.waitForFunction(()=>document.documentElement.classList.contains('dark'),null,{timeout:3000});
    const before=await play.evaluate(el=>{
      const r=el.getBoundingClientRect();
      const s=el.querySelector('.gb-ember__ring-svg')?.getBoundingClientRect();
      const root=getComputedStyle(document.documentElement);
      const bar=el.closest('[data-reader-mobile-speed]');
      const badge=bar?.querySelector('.reader-mobile-speed-badge');
      const b=badge?.getBoundingClientRect();
      return {width:r.width,height:r.height,ringWidth:s?.width,ringHeight:s?.height,
       series:bar?.hasAttribute('data-gill-mobile-bar'),badgeWidth:b?.width,badgeHeight:b?.height,
       rateHit:b&&badge.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)),
       ringOffset:s?Math.hypot(s.x+s.width/2-r.x-r.width/2,s.y+s.height/2-r.y-r.height/2):Infinity,
       shadow:getComputedStyle(el).boxShadow,filter:getComputedStyle(el).filter,
       overflow:Math.max(0,document.documentElement.scrollWidth-innerWidth),
       expected:parseFloat(root.getPropertyValue(innerWidth<1024?'--reader-play-size-mobile':'--reader-play-size-desktop'))};
    });
    let clickError='';
    try{await play.click({timeout:5000});await page.waitForTimeout(220)}catch(e){clickError=String(e).slice(0,180)}
    const after=await play.evaluate(el=>{
      const r=el.getBoundingClientRect(),s=el.querySelector('.gb-ember__ring-svg')?.getBoundingClientRect();
      return {width:r.width,height:r.height,ringWidth:s?.width,ringHeight:s?.height,
       shadow:getComputedStyle(el).boxShadow,filter:getComputedStyle(el).filter,animation:getComputedStyle(el).animationName};
    });
    const row={engine:engine.name(),width,family,status:response.status(),before,after,clickError,errors};
    results.push(row);
    const mobile=width<1024,series=family==='gill'||family==='baptists';
    const target=mobile?(series?44:40):32;
    const ring=mobile&&!series?40:32;
    const rateWidth=series&&width>=375&&width<456 ? Math.max(24,width/2-184) : 44;
    const near=(value,expected)=>Number.isFinite(value)&&Math.abs(value-expected)<=.2;
    if(response.status()!==200||before.overflow>2||before.expected!==(mobile?44:32)||clickError||
        (mobile&&(before.series!==series||!near(before.badgeWidth,rateWidth)||!near(before.badgeHeight,44)||!before.rateHit))||
        after.animation!=='none'||before.ringOffset>1||[before,after].some(m=>!near(m.width,target)||!near(m.height,target)||
         !near(m.ringWidth,ring)||!near(m.ringHeight,ring)||m.shadow!=='none'||m.filter!=='none')){
      issues.push(row);
    }
    await page.close();
   }
   await ctx.close();
  }
  await browser.close();
  console.log('ENGINE',engine.name(),'verified',results.length,'failures',issues.length);
 }
 console.log('PLAY_GEOMETRY_CONTRACT',JSON.stringify({checks:results.length,failures:issues.length,issues:issues.slice(0,12)}));
 if(issues.length)process.exitCode=1;
})().catch(e=>{console.error(e.stack);process.exitCode=2});
