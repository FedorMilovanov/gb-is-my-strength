// Run from the repository root with AUDIT_BASE or AVRAAM_OFFLINE.
// Check the actual W13 drawing routines, then drive the unmodified reader.
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'

const source=readFileSync(new URL('../karty/avraam/atlas-edition.js',import.meta.url),'utf8')
const begin=source.indexOf('function passageBlend(')
const end=source.indexOf('function drawMapCompany(')
assert(begin>0&&end>begin)
const calls=[]
const finite=(...args)=>{for(const n of args)if(typeof n==='number')assert(Number.isFinite(n))}
class Outline {constructor(d){assert(!/NaN|Infinity/.test(d))}}
const context=new Proxy({}, {get(){return finite}})
const record=(values,f)=>{calls.push({values,f});return f}
const models=runInNewContext(source.slice(begin,end)+`
  const solve=footfall
  footfall=(...params)=>record(params,solve(...params))
  ;({passage,drawCompany,travelBeat,passageBlend})`,{record,Path2D:Outline})
const {passage,drawCompany,travelBeat,passageBlend}=models
let maxDrift=0,minHooves=4,checks=0,worstChange=0
let prev=[]
const fps=120
for(let n=0;n<=264*fps;n++){
  const beat=travelBeat(n/(12*fps))
  calls.length=0
  drawCompany(context,beat,1,(offset,y)=>[offset,y],-1)
  let grounded=0
  const support=new Map()
  const contacts=calls.map(({values,f},k)=>{
    const [,cycles,,size,duty]=values
    const down=f.phase<duty
    const world=beat*passage+f.x*size
    if(duty===.645&&down)grounded++
    if(duty===.61)support.set(size,(support.get(size)||0)+Number(down))
    if([0,2,4,4.45,5,8,10,11,12,13,14,15,16,17,18,19,19.72,20,20.28,21,22].includes(beat))assert(Math.abs(f.y)<1e-8,'airborne at rest')
    if(n){
      worstChange=Math.max(worstChange,Math.abs(world-prev[k].world))
      if(down&&prev[k].down){
        checks++
        maxDrift=Math.max(maxDrift,Math.abs(world-prev[k].world))
      }
    }
    return {down,world,cycles}
  })
  assert.equal(support.size,4)
  for(const v of support.values())assert(v>=1,'unsupported walker')
  minHooves=Math.min(minHooves,grounded)
  prev=contacts
}
assert(minHooves>=2)
assert(checks>100000&&maxDrift<1e-8&&worstChange<4,'contact drift or discontinuity')
for(let i=1;i<22;i++){
  const left=passageBlend(i-1e-7,i-1,true),right=passageBlend(i,i,true)
  assert.equal(left.from,right.from)
  assert.equal(left.to,right.to)
  assert.equal(right.alpha,.5)
  assert(Math.abs(left.alpha-right.alpha)<.00001)
  assert.equal(passageBlend(i,i,false).alpha,0)
}
console.log(JSON.stringify({fps,frames:264*fps+1,checks,maxDrift,minHooves,worstChange}))
// Position and bearing come from one illustrative course. Check both sides
// of every join, the atlas anchors and the intentional rest intervals.
const projectStart=source.indexOf('function project(')
const projection=source.slice(projectStart,source.indexOf('async function loadPlate',projectStart))
const {journeyPath,storyBeat,formation,cast,stageBeat,transferStep}=runInNewContext(projection+source.slice(begin,end)+';({journeyPath,storyBeat,formation,cast,stageBeat,transferStep})')
const {published}=await import('./avraam-edition-source.mjs')
const narrative=journeyPath(published.places)
const journey=narrative.tracks[0]
assert.equal(narrative.tracks.length,5)
for(const [i,id] of [[13,'dan'],[14,'hebron'],[17,'zoar'],[18,'gerar'],[19,'beersheba'],[20,'salem'],[21,'beersheba'],[22,'hebron']]){
  const pin=published.places.find(p=>p.id===id)
  const {x,y}=narrative.track(i-.00000001).at(i)
  if(i===14)assert.equal(narrative.track(i).at(i).x,pin.x)
  else assert(Math.hypot(pin.x-x,pin.y-y)<.00001)
}
for(const t of [14,15,17,21]){
  const a=narrative.track(t-.001),b=narrative.track(t)
  assert.notEqual(a,b)
  assert(a.end===t&&b.start>=t)
}
// Bound camera travel independently of machine load. Start from every
// reachable scrub position inside the cut and feed only stalled 2x frames.
let transfers=0
for(const cut of [14,15,17,21]){
  for(let n=1;n<=24;n++){
    const origin=cut-n/120
    let time=origin,count=0
    while(time<cut){
      const step=transferStep(time,origin,2*160/12000)
      assert(step>0&&step<=n/120/32+1e-12)
      time+=step
      assert(++count<=33)
    }
    assert(count>=32)
    transfers++
  }
}
assert.equal(transferStep(1,0,.012),.012)
console.log('PASS',transfers,'manual starts inside transfers at 2x with stalled callbacks')
const coast=narrative.track(16)
assert(coast.at(16).x>published.places.find(p=>p.id==='sodom').x+6)
assert.equal(coast.at(15.6).d,0)
for(const t of [14,21])assert.equal(narrative.track(t).points.length,0)
for(const [t,expected] of [[11.9,'family'],[12,'guard'],[13.8,'guard'],[14,'tent'],[15,'gate'],[16,'lot'],[17,'family'],[19,'ascent'],[19.8,'pair'],[20.3,'ascent'],[22,'field']]){
  assert.equal(cast(t),expected)
  const beat=stageBeat(t)
  calls.length=0
  drawCompany(context,beat,1,(offset,y)=>[offset,y],-1,false,cast(t),t)
  const hoof=calls.filter(x=>x.values[4]===.645).length
  assert.equal(hoof,['family','ascent'].includes(expected)?4:0)
  const legs=calls.filter(x=>x.values[4]===.61).length
  assert.equal(legs,2*({family:4,guard:5,tent:4,gate:3,lot:4,ascent:4,pair:2,field:1})[expected])
}
for(const [time,id] of [[0,'ur'],[2,'harran'],[4,'shechem'],[12,'hebron']]){
  const pin=published.places.find(p=>p.id===id)
  const {x,y}=journey.at(time)
  assert(Math.hypot(pin.x-x,pin.y-y)<.00001)
}
for(const track of narrative.tracks){
  let previous=0
  for(let n=track.start*1200;n<=track.end*1200;n++){
    const point=track.at(storyBeat(n/1200))
    assert(point.d>=previous&&point.d-previous<1.1,'jump in travel position '+n)
    assert([point.x,point.y,point.width].every(Number.isFinite))
    previous=point.d
  }
  assert.equal(previous,track.length)
}
for(const t of [2,4,4.45,5,8,10,11,12,13,14,15,16,17,18,19,19.72,20,20.28,21])assert.equal(storyBeat(t+.06),t)
for(const [a,b] of [[4.45,11],[5,10],[6,9]]){
  const u=journey.at(a),v=journey.at(b)
  assert(Math.hypot(u.x-v.x,u.y-v.y)<.00001)
}
for(const [mini,pixels,scale] of [[true,.22,.155],[true,2,.22],[false,8,.29]]){
  let prev=null,peak=0
  for(let n=0;n<=26400;n++){
    const clock=n/1200,scene=storyBeat(clock)
    const route=narrative.track(scene)
    const group=formation(route,scene,clock,pixels,scale,mini)
    if([12,14,15,16,17,21].includes(clock))prev=null
    assert(group.size>=(mini?3:5))
    let last=0,u=0,v=0
    for(const [offset,[x,y,heading]] of group){
      assert(Math.abs(Math.hypot(x-u,y-v)-(last-offset)*scale)<1e-6)
      if(clock<8||clock>=11.084&&clock<12||clock>=14&&clock<17||clock>20.084)assert.equal(heading,-1)
      if(clock>8.084&&clock<11||clock>=12&&clock<14||clock>=17&&clock<20)assert.equal(heading,1)
      if(prev?.has(offset)){
        const [px,py]=prev.get(offset)
        peak=Math.max(peak,Math.hypot(x-px,y-py))
      }
      last=offset;u=x;v=y
    }
    prev=group
  }
  console.log('Formation',pixels,'peak displacement per 1/100 s',peak.toFixed(3))
  assert(peak<6,'discontinuous turn')
}
assert.doesNotMatch(source,/const town=W|stepped silhouette|caravanPassage/)
if(process.argv.includes('--contacts-only'))process.exit(0)

const file=process.env.AVRAAM_OFFLINE
const url=file?pathToFileURL(resolve(file)).href:(process.env.AUDIT_BASE||'http://127.0.0.1:8090')+'/karty/avraam/'
const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH||undefined})
try{
  const page=await browser.newPage({viewport:{width:1024,height:768},reducedMotion:'no-preference',serviceWorkers:'block'})
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  if(file){
    await page.context().setOffline(true)
    page.on('request',req=>{if(/^https?:/.test(req.url()))errors.push('External request')})
  }
  await page.goto(url,{timeout:65000})
  if(!file){
    await page.click('#sequence')
    await page.click('#fromSteps')
  }
  await page.waitForSelector('body.book-open')
  await page.evaluate(()=>document.fonts.ready)
  const snap=()=>page.evaluate(()=>{
    const paper=document.getElementById('caravanFrame')
    const clock=document.getElementById('bookTime')
    const box=document.querySelector('#stage .me-canvas svg').viewBox.baseVal
    const label=document.querySelector('#ruler output').getBoundingClientRect()
    const zoom=document.querySelector('#stage .me-zoom').getBoundingClientRect()
    return {count:paper.prints.frames.size,center:[box.x+box.width/2,box.y+box.height/2],
      overlap:label.right>zoom.left&&label.bottom>zoom.top&&label.top<zoom.bottom,
      h:paper.height,time:+clock.value,view:[...document.querySelectorAll('#viewsBook button')].findIndex(x=>x.getAttribute('aria-current')==='true')}
  })
  const cues=[0,1,2,3,4,4.45,5,6,7,8,9,10,11,11.45,12,13,14,15,16,17,18,19,20,21]
  const chapter=t=>cues.findLastIndex(k=>k*120<=t)
  for(const [width,height] of [[1024,768],[390,844],[568,320]]){
    await page.setViewportSize({width,height})
    await page.waitForTimeout(300)
    const heights=new Set()
    for(let i=0;i<22;i++){
      await page.evaluate(i=>{
        const el=document.getElementById('bookTime')
        el.value=i*120+55; el.dispatchEvent(new Event('input'))
      },i)
      await page.waitForTimeout(80)
      const m=await snap()
      heights.add(m.h)
      assert(!m.overlap&&m.center.every(Number.isFinite)&&m.view===chapter(m.time)&&m.count===1,JSON.stringify([width,i,m]))
    }
    assert.equal(heights.size,1,'Caption changed the drawing area: '+width)
    console.log(width,'stable captions, ruler and 22 direct seeks')
  }
  await page.setViewportSize({width:1024,height:768})
  await page.waitForTimeout(300)
  for(let i=1;i<22;i++){
    // Follow every camera move, including the independent accounts.
    await page.evaluate(i=>{
      const clock=document.getElementById('bookTime'),button=document.getElementById('playBook')
      clock.value=i*120-12;clock.dispatchEvent(new Event('input'))
      window.witness={peak:0,cache:0,previous:null,detached:false}
      const watch=()=>{
        const v=document.querySelector('#stage .me-canvas svg').viewBox.baseVal
        const center=[v.x+v.width/2,v.y+v.height/2]
        if(document.getElementById('terrainActors').style.opacity==='0')witness.detached=true
        if(witness.previous)witness.peak=Math.max(witness.peak,Math.hypot(center[0]-witness.previous[0],center[1]-witness.previous[1])/v.width)
        witness.previous=center
        witness.cache=Math.max(witness.cache,document.getElementById('caravanFrame').prints.frames.size)
        if(+clock.value>=i*120+11){button.click();witness.done=true}
        else requestAnimationFrame(watch)
      }
      button.click();requestAnimationFrame(watch)
    },i)
    await page.waitForFunction(()=>window.witness.done)
    const {peak,cache,detached}=await page.evaluate(()=>window.witness)
    if([14,15,17,21].includes(i))assert(detached,'Visible figures in camera-only transfer '+i)
    const m=await snap()
    assert(peak<.13&&cache===2&&m.view===chapter(m.time),JSON.stringify([i,peak,cache,m]))
    console.log('Playing',i,'→',i+1,'peak',peak.toFixed(2),'cached',cache)
  }
  assert.equal((await snap()).view,23)
  for(let i=22;i>=0;i--){
    await page.click('#prevBook')
    const m=await snap()
    assert(m.view===i&&m.time===120*cues[i]&&m.count===(i&&i!==5&&i!==13?2:1))
  }
  await page.evaluate(()=>{
    const jump=document.getElementById('nextBook')
    jump.click();jump.click();document.getElementById('prevBook').click()
    const time=document.getElementById('bookTime')
    time.value=739;time.dispatchEvent(new Event('input'))
  })
  await page.waitForTimeout(650)
  const m=await snap()
  assert(m.time===739&&m.count===1)
  // Pausing in a camera-only transfer used to rewind the map and restore
  // a party that had already left the frame. Check each cut and its resume.
  for(const cut of [14,15,17,21]){
    const result=await page.evaluate(async cut=>{
      const clock=document.getElementById('bookTime'),play=document.getElementById('playBook')
      const map=document.querySelector('#stage .me-canvas svg')
      const actors=document.getElementById('terrainActors')
      const next=()=>new Promise(resolve=>requestAnimationFrame(resolve))
      const read=()=>[clock.value,map.getAttribute('viewBox'),actors.style.opacity,
        document.getElementById('routeInk').style.opacity,document.getElementById('caravanFrame').toDataURL()]
      clock.value=cut*120-20;clock.dispatchEvent(new Event('input'))
      play.click()
      while(+clock.value<cut*120-12)await next()
      const before=read()
      play.click()
      await next()
      const frozen=read()
      play.click()
      await next()
      const resumed=read()
      play.click()
      clock.value=cut*120;clock.dispatchEvent(new Event('input'))
      play.click()
      await next()
      const start=actors.style.opacity
      play.click()
      return [before[2],before.every((x,i)=>frozen[i]===x),before.every((x,i)=>resumed[i]===x),start]
    },cut)
    assert.deepEqual(result,['0',true,true,'1'],'Freeze or resume snapped at '+cut+' '+result)
  }
  console.log('PASS 4 paused transfers, identical viewBox, ink, actors and panorama, 4 direct starts')
  // Simulate one stalled requestAnimationFrame without blocking the CPU.
  await page.clock.install()
  await page.evaluate(()=>document.getElementById('playBook').click())
  await page.clock.runFor(96)
  const before=await snap()
  await page.clock.fastForward(5000)
  const after=await snap()
  assert(after.time>=before.time&&after.time-before.time<=4,'stalled frame skipped ahead')
  console.log('After a five-second stall, timeline change in tenths',after.time-before.time)
  await page.evaluate(()=>document.getElementById('leaveBook').click())
  assert(await page.evaluate(()=>!document.getElementById('caravanFrame').prints))
  assert.deepEqual(errors,[])
  console.log('PASS 21 automatic transitions, 23 backwards, interrupted skip, seek and release')
}finally{await browser.close()}
