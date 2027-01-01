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
for(let n=0;n<=96*fps;n++){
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
    if([0,2,4,4.45,5,8].includes(beat))assert(Math.abs(f.y)<1e-8,'airborne at rest')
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
for(let i=1;i<8;i++){
  const left=passageBlend(i-1e-7,i-1,true),right=passageBlend(i,i,true)
  assert.equal(left.from,right.from)
  assert.equal(left.to,right.to)
  assert.equal(right.alpha,.5)
  assert(Math.abs(left.alpha-right.alpha)<.00001)
  assert.equal(passageBlend(i,i,false).alpha,0)
}
console.log(JSON.stringify({fps,frames:96*fps+1,checks,maxDrift,minHooves,worstChange}))
// Position and bearing come from one illustrative course. Check both sides
// of every join, the three atlas anchors and the intentional rest intervals.
const projectStart=source.indexOf('function project(')
const projection=source.slice(projectStart,source.indexOf('async function loadPlate',projectStart))
const {journeyPath,storyBeat}=runInNewContext(projection+source.slice(begin,end)+';({journeyPath,storyBeat})')
const {published}=await import('./avraam-edition-source.mjs')
const journey=journeyPath(published.places)
for(const [time,id] of [[0,'ur'],[2,'harran'],[4,'shechem']]){
  const pin=published.places.find(p=>p.id===id)
  const {x,y}=journey.at(time)
  assert(Math.hypot(pin.x-x,pin.y-y)<.00001)
}
let previous=0
for(let n=0;n<=9600;n++){
  const point=journey.at(storyBeat(n/1200))
  assert(point.d>=previous&&point.d-previous<1.1,'jump in travel position '+n)
  assert([point.x,point.y,point.width].every(Number.isFinite))
  previous=point.d
}
assert.equal(previous,journey.length)
for(const t of [2,4,4.45,5])assert.equal(storyBeat(t+.06),t)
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
  for(const [width,height] of [[1024,768],[390,844],[568,320]]){
    await page.setViewportSize({width,height})
    await page.waitForTimeout(300)
    const heights=new Set()
    for(let i=0;i<8;i++){
      await page.evaluate(i=>{
        const el=document.getElementById('bookTime')
        el.value=i*120+55; el.dispatchEvent(new Event('input'))
      },i)
      await page.waitForTimeout(80)
      const m=await snap()
      heights.add(m.h)
      assert(!m.overlap&&m.center.every(Number.isFinite)&&m.view===i&&m.count===1,JSON.stringify([width,i,m]))
    }
    assert.equal(heights.size,1,'Caption changed the drawing area: '+width)
    console.log(width,'stable captions, ruler and 8 direct seeks')
  }
  await page.setViewportSize({width:1024,height:768})
  await page.waitForTimeout(300)
  for(let i=1;i<8;i++){
    // No cut or veil on the map when the strip blends.
    await page.evaluate(i=>{
      const clock=document.getElementById('bookTime'),button=document.getElementById('playBook')
      clock.value=i*120-12;clock.dispatchEvent(new Event('input'))
      window.witness={peak:0,cache:0,previous:null}
      const watch=()=>{
        const v=document.querySelector('#stage .me-canvas svg').viewBox.baseVal
        const center=[v.x+v.width/2,v.y+v.height/2]
        if(witness.previous)witness.peak=Math.max(witness.peak,Math.hypot(center[0]-witness.previous[0],center[1]-witness.previous[1])/v.width)
        witness.previous=center
        witness.cache=Math.max(witness.cache,document.getElementById('caravanFrame').prints.frames.size)
        if(+clock.value>=i*120+11){button.click();witness.done=true}
        else requestAnimationFrame(watch)
      }
      button.click();requestAnimationFrame(watch)
    },i)
    await page.waitForFunction(()=>window.witness.done)
    const {peak,cache}=await page.evaluate(()=>window.witness)
    const m=await snap()
    assert(peak<.13&&cache===2&&m.view===i,JSON.stringify([i,peak,cache,m]))
    console.log('Playing',i,'→',i+1,'peak',peak.toFixed(2),'cached',cache)
  }
  for(let i=6;i>=0;i--){
    await page.click('#prevBook')
    const m=await snap()
    assert(m.view===i&&m.time===120*i&&m.count===(i?2:1))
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
  console.log('PASS 7 automatic transitions, 7 backwards, interrupted skip, seek and release')
}finally{await browser.close()}
