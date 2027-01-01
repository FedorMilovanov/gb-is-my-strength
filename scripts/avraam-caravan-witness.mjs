// Run with AUDIT_BASE pointing at a production-like build. Never use live tiles.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const local=process.env.AVRAAM_OFFLINE
const source=local?pathToFileURL(resolve(local)).href:(process.env.AUDIT_BASE||'http://127.0.0.1:8090')+'/karty/avraam/'
const out=resolve(process.argv[2]||'reports/atlas/avraam-caravan')
await mkdir(out,{recursive:true})
const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined})
const views=[[1440,900],[390,844],[320,568],[568,320],[844,390],[768,1024],[1024,768],[1280,720]]
const keys=['ur','view-middle','harran','view-bekaa','samaria','negev','view-sinai','nile','nile','view-sinai','negev','judea','hermon','damascus','judea','dead-sea','dead-sea','negev','negev','judea','negev','judea']
const errors=[],requests=[]
try{
  const p=await browser.newPage({viewport:{width:1440,height:900},hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'})
  p.setDefaultTimeout(15000)
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  p.on('request',req=>{
    if(/^https?:/.test(req.url()))requests.push(req.url())
  })
  if(local)await p.context().setOffline(true)
  await p.goto(source,{timeout:65000})
  const opened=()=>p.waitForSelector('body.book-open')
  await p.waitForSelector('#stage[data-map-state=ready]')
  const relief='**/panoramas-*.json'
  if(!local){
    assert(!requests.some(r=>r.includes('/panoramas-')))
    await p.route(relief,r=>r.fulfill({status:503,body:'unavailable'}))
    await p.click('#sequence')
    await p.click('#fromSteps')
    await p.waitForSelector('#bookProblem:not(:empty)')
    assert(await p.locator('#stage[data-map-state=ready]').count()===1)
    await p.unroute(relief)
    await p.keyboard.press('Escape')
    await p.click('#enterBook')
  }
  await opened()
  const at=n=>p.evaluate(n=>{
    const time=document.getElementById('bookTime')
    time.value=n
    time.dispatchEvent(new Event('input'))
  },n)
  const metrics=()=>p.evaluate(()=>{
    const canvas=document.getElementById('terrainActors')
    const {width:w,height:h}=canvas
    const a=canvas.getContext('2d').getImageData(0,0,w,h).data
    let x0=w,x1=0,y0=h,y1=0,count=0
    for(let i=3;i<a.length;i+=4){
      if(a[i]<64)continue
      const x=(i>>2)%w,y=Math.floor((i>>2)/w)
      x0=Math.min(x,x0);x1=Math.max(x,x1);y0=Math.min(y,y0);y1=Math.max(y,y1);count++
    }
    const ids=['leaveBook','landBook','wholeBook','quietBook','storyBook','rateBook','prevBook','nextBook','playBook','aboutBook','centerBook','dayBook','readBook']
    const bad=ids.filter(id=>{
      const el=document.getElementById(id)
      if(!el.getClientRects().length)return false
      const r=el.getBoundingClientRect()
      return r.width<43.95||r.height<43.95||r.left<-.1||r.right>innerWidth+.1||r.bottom>innerHeight+1||
        !el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
    })
    const v=document.querySelector('#stage .me-canvas svg').viewBox.baseVal
    const ink=document.getElementById('routeInk')
    const strip=document.getElementById('windowView').offsetHeight
    return {key:document.getElementById('area').value,strip,ink:ink.width,world:[v.x+v.width*(x0+x1)/(2*w),v.y+v.height*(y0+y1)/(2*h)],w,h,x0,x1,y0,y1,count,bad,
      excess:Math.max(document.body.scrollWidth-innerWidth,document.body.scrollHeight-innerHeight),
      engines:document.querySelectorAll('.me-map').length,
      points:document.querySelectorAll('#me-waypoints path,#me-waypoints polyline').length}
  })
  const bad=[]
  for(const [width,height] of views){
    await p.setViewportSize({width,height})
    await p.waitForTimeout(100)
    for(let k=0;k<keys.length;k++){
      await at(k*120+6)
      const a=await metrics()
      await at(k*120+114)
      const b=await metrics()
      for(const m of [a,b]){
        if(m.key!==keys[k]||m.bad.length||m.excess>1||m.ink!==m.w||m.strip>height*.135||m.h<height*.54||m.engines!==1||m.points||m.count<55||
          m.x0<=0||m.y0<=0||m.x1>=m.w-1||m.y1>=m.h-1)bad.push([width,k,m])
      }
      const distance=Math.hypot(a.world[0]-b.world[0],a.world[1]-b.world[1])
      if([14,15,21].includes(k)){
        if(distance>5)bad.push([width,k,'walked during a stationary scene'])
      }else if(distance<10)bad.push([width,k,'stalled'])
      if([0,4,10,12,13,14,15,16,17,18,19,20,21].includes(k)&&[1440,390,320,568].includes(width)){
        await at(k*120+60)
        await p.waitForTimeout(600)
        await p.screenshot({path:resolve(out,width+'-'+k+'.jpg'),quality:92})
      }
    }
    console.log(width,height,'22 views, start/end checked. Issues so far',bad.length)
  }
  if(bad.length)console.error(JSON.stringify(bad))
  // Previous overview lost the whole northern road whenever the current
  // account used a stationary anchor. Verify real ink, not just controls.
  for(const [width,height] of views){
    await p.setViewportSize({width,height})
    await p.waitForTimeout(140)
    await p.click('#wholeBook')
    for(const cue of [14.5,15.5,16.5,18.5,21.5]){
      await at(cue*120)
      const m=await p.evaluate(()=>{
        const road=document.getElementById('routeInk')
        const {width:w,height:h}=road
        const data=road.getContext('2d').getImageData(0,0,w,h).data
        let gold=0
        for(let i=0;i<data.length;i+=4){
          if(data[i]===239&&data[i+1]===179&&data[i+2]===99&&data[i+3]===255)gold++
        }
        const controls=[...document.querySelectorAll('#journeyPlaces button')].filter(el=>getComputedStyle(el).visibility==='visible')
        const bad=controls.filter(el=>{
          const r=el.getBoundingClientRect()
          return r.width<44||r.height<44||!el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
        })
        return {gold,names:controls.map(el=>el.textContent),bad:bad.map(el=>el.textContent)}
      })
      assert(m.gold>40&&!m.bad.length&&m.names.includes('Харран')&&m.names.includes('Ур'),JSON.stringify([width,cue,m]))
    }
    await p.screenshot({path:resolve(out,width+'-overview.jpg'),quality:92})
    await p.tap('#journeyPlaces [data-cue="2"]')
    assert.equal(await p.inputValue('#bookTime'),'240')
    assert.equal(await p.getAttribute('#centerBook','aria-pressed'),'true')
    assert(await p.evaluate(()=>document.activeElement===document.getElementById('playBook')))
  }
  await p.click('#wholeBook')
  await p.locator('#journeyPlaces [data-cue="7"]').press('Enter')
  assert.equal(await p.inputValue('#bookTime'),'840')
  console.log('PASS 40 overviews, 8 Harran taps and keyboard to Egypt')
  // The regional layer used to fade out here at 1x, even in follow mode.
  await p.setViewportSize({width:360,height:800})
  for(const n of [111,120,136]){
    await at(n)
    await p.waitForFunction(()=>{
      const stack=document.querySelector('[data-terrain-plate=regional]')
      return +stack.getAttribute('opacity')>.95&&stack.querySelectorAll('image[visibility=visible]').length>0
    })
  }
  await p.setViewportSize({width:568,height:320})
  await at(1260)
  for(const id of ['salt','galilee']){
    const label=p.locator('.seaName[data-sea="'+id+'"]')
    assert.equal(await label.count(),1)
    assert.equal(await label.evaluate(node=>getComputedStyle(node).visibility),'hidden')
  }
  console.log('Middle Euphrates detail and single journey labels OK')
  await p.setViewportSize({width:1280,height:720})
  const itinerary=['ur','harran','shechem','bethel','negev','egypt','negev','bethel','hebron','dan','hovah','hebron','sodom','zoar','gerar','beersheba','salem','beersheba','hebron']
  const starts=[0,240,480,534,600,840,1200,1320,1374,1440,1560,1680,1800,1920,2040,2160,2280,2400,2520]
  assert.equal(await p.locator('#viewsBook button').count(),24)
  for(const [i,key] of itinerary.entries()){
    const n=i===6?971:starts[i]+6,id=i+1,restored=starts[i]
    await at(n)
    assert.equal(await p.innerText('#readBook'),'Событие '+id+' →')
    await p.click('#readBook')
    await p.waitForSelector('#stage[data-travel='+key+']')
    await p.click('#sequence')
    await p.click('#fromSteps')
    await opened()
    assert.equal(+(await p.inputValue('#bookTime')),restored)
  }
  console.log('19 event round trips OK')
  await at(505)
  await p.click('#dayBook')
  await p.waitForSelector('body[data-art=F]')
  await p.click('#landBook')
  await p.waitForSelector('body.land-book')
  await p.waitForTimeout(500)
  await p.screenshot({path:resolve(out,'land.jpg'),quality:92})
  const before=await metrics()
  await p.click('#stage [data-zoom=in]')
  await p.waitForTimeout(650)
  const after=await metrics()
  assert(after.count>before.count,'Actors did not follow map zoom')
  await p.click('#centerBook')
  await p.waitForTimeout(200)
  assert.equal((await metrics()).x0,before.x0)
  await p.keyboard.press('Escape')
  await p.click('#wholeBook')
  await p.waitForSelector('#wholeBook[aria-pressed=true]')
  const overview=await metrics()
  assert(overview.count<before.count&&overview.count>50)
  await p.click('#centerBook')
  await p.click('#quietBook')
  await p.waitForSelector('body.quiet-book')
  assert.equal(await p.inputValue('#bookTime'),'505')
  await p.click('#restoreBook')
  await at(540)
  assert.match(await p.innerText('#readBook'),/4/)
  await p.click('#readBook')
  await p.waitForSelector('#stage[data-travel=bethel]')
  await p.click('#sequence')
  await p.click('#fromSteps')
  await opened()
  assert.equal(await p.inputValue('#bookTime'),'534')
  await at(505)
  await p.click('#storyBook')
  await p.waitForSelector('#pageNote:visible')
  await p.keyboard.press('Escape')
  await p.click('#aboutBook')
  await p.waitForSelector('#bookDialog[open]')
  await p.keyboard.press('Escape')
  await p.waitForSelector('#bookDialog',{state:'hidden'})
  await p.click('#playBook')
  await p.waitForTimeout(250)
  assert.equal(await p.inputValue('#bookTime'),'525')
  await p.click('#readBook')
  await p.waitForSelector('#stage[data-travel=shechem]')
  await p.click('#jump')
  await p.waitForSelector('.me-panel--open')
  await p.keyboard.press('Escape')
  await p.waitForSelector('.me-panel--open',{state:'detached'})
  await p.setViewportSize({width:390,height:844})
  await p.tap('#sequence')
  await p.tap('#fromSteps')
  await opened()
  assert.equal(await p.inputValue('#bookTime'),'480')
  await p.click('#nextBook')
  await p.click('#leaveBook')
  await p.waitForSelector('#stage[data-travel=shechem]')
  await p.click('#end')
  assert.equal(await p.locator('.me-map').count(),1)
  assert.deepEqual(errors,[])
  if(local)assert.deepEqual(requests,[])
  assert.deepEqual(bad,[])
  console.log('PASS 176 scenes, 352 placements, zoom, restore, theme, reduced motion, dossier and step return',local?'offline':'with recovery')
}finally{await browser.close()}
