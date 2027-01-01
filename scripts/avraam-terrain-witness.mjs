// Run from the repository root after strangler:build. No live requests.
import { createServer } from 'node:http'
import { readFile, mkdir } from 'node:fs/promises'
import { resolve, extname, sep } from 'node:path'
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
const { PNG } = createRequire(import.meta.url)('pngjs')
const { chromium } = createRequire(import.meta.url)('playwright')
const dist = resolve('dist')
const out = resolve(process.argv[2] || 'reports/avraam-terrain')
await mkdir(out, {recursive:true})
const types = {'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript',
  '.json':'application/json','.webp':'image/webp','.svg':'image/svg+xml','.woff2':'font/woff2'}
const server = createServer(async (req,res)=>{
  try {
    let path = decodeURIComponent(new URL(req.url,'http://localhost').pathname)
    if(path.endsWith('/'))path+='index.html'
    const file = resolve(dist,'.'+path)
    if(!file.startsWith(dist+sep))throw Error('outside dist')
    const bytes=await readFile(file)
    res.writeHead(200,{'content-type':types[extname(file)] || 'application/octet-stream',
      'cache-control':'max-age=300','content-length':bytes.length})
    res.end(bytes)
  } catch { res.writeHead(404).end() }
})
await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
const origin='http://127.0.0.1:'+server.address().port
const browser=await chromium.launch({
  executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
  args:process.env.ATLAS_LOW_MEMORY ? ['--enable-low-end-device-mode','--disable-gpu','--disable-accelerated-2d-canvas','--renderer-process-limit=1','--no-zygote'] : []
})
let failures=[]
const errors=[]
async function open(width,height,broken=false,deviceScaleFactor=1) {
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor,hasTouch:width<600,locale:'ru-RU',reducedMotion:'reduce',serviceWorkers:'block'})
  page.on('pageerror',err=>errors.push(err.message))
  page.requested=[]
  page.on('request',req=>{
    if(/\/(samaria|galilee|judea|negev|harran|nile|ur|kadesh|hermon)\d-/.test(req.url()))page.requested.push(req.url().split('/').pop())
  })
  if(broken)await page.route('**/*',route=>{
    const url=route.request().url()
    if(failures.some(part=>url.includes(part)))return route.fulfill({contentType:'image/webp',body:'bad webp'})
    return route.continue()
  })
  await page.goto(origin+'/karty/avraam/',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>['ready','error'].includes(document.querySelector('#stage').dataset.mapState))
  return page
}
const status=(page,state)=>page.waitForFunction(s=>document.querySelector('#stage').dataset.terrainDetail===s,state)
const theme=(page,index)=>page.waitForFunction(i=>document.body.dataset.art==='ABCDEFGH'[i],index)
const view=page=>page.locator('.me-canvas svg').first().getAttribute('viewBox')
const select=async(page,index,plate='samaria')=>{
  await page.selectOption('#artwork',{index})
  await theme(page,index)
  await status(page,plate)
  const src=await page.locator('#'+plate+'Dem').getAttribute('href')
  assert(src.includes('/'+plate+index+'-'),src)
}
async function witness(page,width,index,plate='samaria',region=plate) {
  await select(page,index,plate)
  const stage=page.locator('#stage'),layer=page.locator('#'+plate+'Dem')
  assert(await layer.isVisible())
  const box=await view(page)
  if(['harran','ur','nile','kadesh','hermon'].includes(plate)){
    const [cols,rows]={harran:[3670,3299],ur:[3495,2882],nile:[3670,3126],kadesh:[3554,3230],hermon:[4020,3126]}[plate]
    const rect=await layer.boundingBox(),crop=await stage.boundingBox()
    const dx=rect.width*240/cols,dy=rect.height*240/rows
    assert(rect.x+dx<=crop.x+1&&rect.y+dy<=crop.y+1&&
      rect.x+rect.width-dx>=crop.x+crop.width-1&&rect.y+rect.height-dy>=crop.y+crop.height-1,
      'Frame exposes a blurred edge of '+region+' at '+width)
  }
  if(plate==='ur'||plate==='nile'){
    assert.match(await page.locator('footer span:last-child').last().textContent(),/ESA WorldCover 2021/)
    assert(await layer.evaluate(el=>{
      const g=el.parentNode, old=document.querySelector('#modern-hydrography')
      return g.dataset.terrainPlate==='surface'&&g.parentNode===old.parentNode&&
        Boolean(old.compareDocumentPosition(g)&Node.DOCUMENT_POSITION_FOLLOWING)&&
        old.querySelectorAll('path').length===521&&Number(g.getAttribute('opacity'))===1
    }),'Both land and water must cover the old GMT lines at full zoom')
  }
  await page.waitForFunction(()=>['base','ready'].includes(document.querySelector('#stage').dataset.terrainRegion))
  const label=(region==='samaria'?'':region+'-')+width+'-'+'ABCDEFGH'[index]
  const shot=part=>stage.screenshot({path:out+'/'+label+'-'+part+'.png',animations:'disabled'})
  const after=await shot('detail')
  // Only for the reference shot. Keep the overview, projection and camera unchanged. The two floodplains include water.
  await layer.evaluate(el=>el.style.display='none')
  const before=await shot('base')
  await layer.evaluate(el=>el.style.removeProperty('display'))
  assert.equal(await view(page),box)
  // Decode the two lossless screenshots outside the renderer. Decoding them
  // as extra data URLs competes with the actual map for phone GPU memory.
  const a=PNG.sync.read(before),b=PNG.sync.read(after)
  assert.equal(a.width,b.width)
  assert.equal(a.height,b.height)
  let changed=0,all=0
  for(let y=Math.ceil(.2*a.height);y<.8*a.height;y++){
    for(let x=Math.ceil(.2*a.width);x<.8*a.width;x++){
      const i=(y*a.width+x)*4
      if(Math.abs(a.data[i]-b.data[i])+Math.abs(a.data[i+1]-b.data[i+1])+Math.abs(a.data[i+2]-b.data[i+2])>12)changed++
      all++
    }
  }
  const diff=changed/all
  // The Negev and Harran may differ only subtly from the backing
  // relief, depending on the frame and font metrics. Check all three
  // low-contrast areas against the independently projected WebP.
  const projected={
    ur:[45.5,31.38,1.2,.83],
    negev:[34.36,31.4,1.38,.9],
    harran:[38.32,37.46,1.26,.95]
  }
  if(projected[plate]){
    const expected=await layer.evaluate(async (el,{box,w,h,bounds})=>{
      const img=new Image()
      await new Promise((ok,fail)=>{img.onload=ok;img.onerror=fail;img.src=el.getAttribute('href')})
      const [x,y,width,height]=box.split(/\s+/).map(Number)
      const u=1900/23,v=u/Math.cos(33*Math.PI/180)
      const canvas=document.createElement('canvas')
      canvas.width=w
      canvas.height=h
      const ctx=canvas.getContext('2d')
      const [west,north,dx,dy]=bounds
      ctx.drawImage(img,((west-27)*u-x)*w/width,((41.2-north)*v-y)*h/height,
        dx*u*w/width,dy*v*h/height)
      const rgba=ctx.getImageData(0,0,w,h).data
      const samples=[]
      for(let j=Math.ceil(h*.15);j<h*.85;j+=4){
        for(let i=Math.ceil(w*.15);i<w*.85;i+=4){
          const k=(j*w+i)*4
          if(rgba[k+3]===255)samples.push([k,rgba[k],rgba[k+1],rgba[k+2]])
        }
      }
      return samples
    },{box,w:a.width,h:a.height,bounds:projected[plate]})
    let good=0,bad=0
    for(const [k,r,g,blue] of expected){
      const error=im=>Math.abs(im.data[k]-r)+Math.abs(im.data[k+1]-g)+Math.abs(im.data[k+2]-blue)
      const old=error(a),current=error(b)
      if(old>=4&&current<=old/2)good++
      if(current>=4&&old<=current/2)bad++
    }
    console.log(label,'matches to projected source, detail/base/total',good,bad,expected.length)
    assert(expected.length>1000&&good>expected.length*.05&&good>bad*3,'Check the terrain against its source: '+label)
  }else assert(diff>.1,'Inset did not visibly change the terrain: '+label)
  console.log(label,box,'changed pixels in central crop',diff.toFixed(3))
}
async function screen(width,height) {
  const p=await open(width,height)
  try {
    assert.equal(await p.locator('#stage').getAttribute('data-map-state'),'ready')
    assert.deepEqual(p.requested,[])
    for(const id of ['begin','next','next'])await p.locator('#'+id).click()
    await p.waitForFunction(()=>document.querySelector('.me-canvas svg').viewBox.baseVal.width>=260)
    const region=await view(p)
    assert.equal(await p.locator('#stage').getAttribute('data-travel'),'shechem')
    await p.selectOption('#area','samaria')
    await status(p,'samaria')
    await p.waitForFunction(()=>document.querySelector('.me-canvas svg').viewBox.baseVal.width<=72.01)
    assert.equal(await p.locator('#stage').getAttribute('data-travel'),'shechem')
    assert.equal(await p.locator('#area').inputValue(),'samaria')
    const visible=await p.evaluate(()=>{
      const stage=document.querySelector('#stage').getBoundingClientRect()
      const m=document.querySelector('[data-stop] .me-marker-dot').getBoundingClientRect()
      const x=m.x+m.width/2,y=m.y+m.height/2
      return m.width>0&&x>stage.left&&x<stage.right&&y>stage.top&&y<stage.bottom&&
        document.documentElement.scrollWidth<=innerWidth+1
    })
    assert(visible,'Check the Shechem marker and horizontal overflow')
    await p.screenshot({path:out+'/'+width+'-journey.png'})
    const markerFrame=await view(p)
    await p.locator('#museum').click()
    await p.getByText('Только география',{exact:true}).click()
    await p.locator('#stage.bare').waitFor()
    assert.equal(await p.locator('#stage').getAttribute('data-travel'),'shechem')
    assert(await p.locator('#journey').isVisible())
    assert.equal(await p.locator('#me-base-geo .geo:visible').count(),0)
    assert.equal(await view(p),markerFrame)
    await p.locator('#museum').click()
    assert.equal(await view(p),markerFrame)
    assert.equal(await p.locator('#stage').getAttribute('data-travel'),'shechem')
    assert(await p.locator('[data-stop] .me-marker-dot').isVisible())
    await p.locator('#jump').click()
    await p.locator('#stage .me-panel--open').waitFor()
    await p.keyboard.press('Escape')
    await p.locator('#stage .me-panel--open').waitFor({state:'hidden'})
    assert.equal(await view(p),markerFrame,'The dossier moved the reading frame')
    assert.equal(await p.locator('#stage').getAttribute('data-travel'),'shechem')
    await p.selectOption('#area',{index:2})
    await p.waitForFunction(box=>document.querySelector('.me-canvas svg').getAttribute('viewBox')===box,region)
    assert.equal(await p.locator('#stage').getAttribute('data-travel'),'shechem')
    assert((await p.locator('#stepRef').textContent()).startsWith('3 / 19'))
    await p.locator('#next').click()
    assert.equal(await p.locator('#stage').getAttribute('data-travel'),'bethel')
    await p.selectOption('#area','samaria')
    await status(p,'samaria')
    await p.locator('#museum').click()
    await p.getByText('Только география',{exact:true}).click()
    await p.addStyleTag({content:'#stage .me-canvas svg> :not(#me-base-geo,defs,desc),#me-base-geo> :not(#relief,#detailDem,[data-terrain-plate],#modern-hydrography),#stage>:not(.me-canvas),#stage:before,#stage:after{display:none!important}'})
    await witness(p,width,7)
    await witness(p,width,5)
    if(width>600){
      for(const i of [0,1,2,3,4,6,7])await select(p,i)
      await p.evaluate(()=>{
        const el=document.querySelector('#artwork')
        for(const i of [2,6,1]){el.selectedIndex=i;el.dispatchEvent(new Event('change'))}
      })
      await theme(p,1)
      await status(p,'samaria')
      await p.evaluate(()=>window.dispatchEvent(new Event('beforeprint')))
      await theme(p,5)
      await p.evaluate(()=>window.dispatchEvent(new Event('afterprint')))
      await theme(p,1)
      await status(p,'samaria')
      assert((await p.locator('#samariaDem').getAttribute('href')).includes('samaria1-'))
    }
    for(const region of ['galilee','judea','dead-sea','negev','harran','nile','ur','kadesh','hermon','damascus']){
      const plate=region==='dead-sea'?'judea':region==='damascus'?'hermon':region
      await p.selectOption('#area',region)
      await status(p,plate)
      await witness(p,width,7,plate,region)
      await witness(p,width,5,plate,region)
      if(width>600&&region===plate)for(const i of [0,1,2,3,4,6])await select(p,i,plate)
    }
    await p.selectOption('#area',{index:0})
    await status(p,'base')
    assert.equal(await p.locator('[data-terrain-plate] image[href]').count(),0)
  } finally {await p.close()}
}
async function highDensity() {
  const page=await open(390,844,false,2)
  try {
    for(const id of ['begin','next','next'])await page.locator('#'+id).click()
    await page.waitForFunction(()=>document.querySelector('.me-canvas svg').viewBox.baseVal.width===270)
    await status(page,'base')
    assert.deepEqual(page.requested,[],'Do not fetch detail for a regional frame on a 2x phone')
    await page.selectOption('#area','samaria')
    await status(page,'samaria')
    assert(page.requested.some(name=>name.startsWith('samaria7-')))
    assert(!page.requested.some(name=>name.startsWith('negev')))
    await page.selectOption('#area',{index:2})
    await status(page,'base')
    assert.equal(await page.locator('[data-terrain-plate] image[href]').count(),0)
    console.log('2x phone: no regional detail requests, local sheets released')
  } finally {await page.close()}
}
async function stops() {
  const page=await open(320,568)
  try {
    const visits=new Map([[1,'ur'],[2,'harran'],[3,'samaria'],[6,'nile'],[9,'judea'],[10,'hermon'],[11,'damascus'],[12,'judea'],[16,'negev'],[18,'negev'],[19,'judea']])
    for(let i=1;i<=19;i++){
      await page.locator(i===1?'#begin':'#next').click()
      if(!visits.has(i))continue
      const plate=visits.get(i)
      const ref=await page.locator('#stepRef').textContent()
      const region=await view(page)
      assert(ref.startsWith(i+' / 19'))
      await page.selectOption('#area',plate)
      await status(page,plate==='damascus'?'hermon':plate)
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
      assert.equal(await page.locator('#stepRef').textContent(),ref)
      if(plate==='nile'||plate==='damascus'){
        const regionId=plate==='nile'?'egypt':'hovah'
        assert.equal(await page.locator('#stage').getAttribute('data-travel'),regionId)
        assert.equal(await page.locator('[data-place-id="'+regionId+'"],[data-stop]').count(),0)
      }else{
        const pin=await page.locator('[data-stop] .me-marker-dot').boundingBox()
        const frame=await page.locator('#stage').boundingBox()
        const x=pin.x+pin.width/2,y=pin.y+pin.height/2
        assert(x>frame.x&&x<frame.x+frame.width&&y>frame.y&&y<frame.y+frame.height,'Marker at step '+i)
      }
      const fragments=await page.evaluate(()=>{
        const frame=document.querySelector('#stage').getBoundingClientRect()
        const bad=[]
        for(const label of document.querySelectorAll('#me-markers .me-place-label')){
          if(!label.checkVisibility({opacityProperty:true,visibilityProperty:true}))continue
          const box=label.getBoundingClientRect()
          if(box.right<=frame.left||box.left>=frame.right||box.bottom<=frame.top||box.top>=frame.bottom)continue
          if(box.left<frame.left-1||box.right>frame.right+1||box.top<frame.top-1||box.bottom>frame.bottom+1)
            bad.push(label.textContent)
        }
        return bad
      })
      assert.deepEqual(fragments,[],'Cropped labels, step '+i+' '+fragments.join(', '))
      await page.screenshot({path:out+'/320-step-'+i+'.png'})
      await page.selectOption('#area',{index:i<=2?1:i===6?3:2})
      await page.waitForFunction(box=>document.querySelector('.me-canvas svg').getAttribute('viewBox')===box,region)
      assert.equal(await page.locator('#stepRef').textContent(),ref)
      console.log('Return to step',i,plate)
    }
  } finally {await page.close()}
}
async function landscapes() {
  const wait=(p,value)=>p.waitForFunction(expected=>document.querySelector('#stage').dataset.terrainRegion===expected,value)
  const shots=['sinai','bekaa','orontes','bend','mari','middle','babylon']
  for(const [w,h] of [[1440,900],[390,844]]){
    const p=await open(w,h)
    try{
      const names=await p.locator('#area optgroup option').evaluateAll(options=>options.map(o=>o.value))
      assert.deepEqual(names,shots.map(k=>'view-'+k))
      for(const key of shots){
        await p.selectOption('#area','view-'+key)
        await wait(p,'ready')
        const before=await view(p)
        const result=await p.evaluate(()=>{
          const s=document.querySelector('#stage')
          const group=s.querySelector('[data-terrain-plate=regional]')
          const bounds=s.getBoundingClientRect()
          const active=[...group.querySelectorAll('image[href]')]
          const centre=active.some(node=>{
            const b=node.getBoundingClientRect()
            const x=bounds.left+bounds.width/2, y=bounds.top+bounds.height/2
            return node.checkVisibility({visibilityProperty:true}) && x>b.left && x<b.right && y>b.top && y<b.bottom
          })
          return [centre,Number(group.getAttribute('opacity')),active.length,
            document.documentElement.scrollWidth<=window.innerWidth,
            !!(group.compareDocumentPosition(s.querySelector('[data-terrain-plate=land]'))&Node.DOCUMENT_POSITION_FOLLOWING),
            s.querySelectorAll('#modern-hydrography path').length]
        })
        assert(result[2]>=1&&result[2]<=5,key+' unexpected request count')
        assert.deepEqual(result,[true,1,result[2],true,true,521],key+' regional geometry')
        await p.screenshot({path:out+'/regional-'+key+'-'+w+'.png'})
        assert.equal(await view(p),before)
      }
      await p.selectOption('#area','view-bekaa')
      for(const i of [5,7]){
        await p.selectOption('#artwork',{index:i})
        await theme(p,i)
        await wait(p,'ready')
        assert((await p.locator('#lebanonDem').getAttribute('href')).includes('region-lebanon'+i+'-'))
      }
      await p.selectOption('#area','harran')
      await status(p,'harran')
      await wait(p,'base')
      assert.equal(await p.locator('[data-terrain-plate=regional] image[href]').count(),0,'No underlying regional sheet in a full local frame')
      await p.selectOption('#area',{index:0})
      await status(p,'base')
      await wait(p,'base')
      assert.equal(await p.locator('[data-terrain-plate=regional] image[href]').count(),0)
      console.log(w,'regional views, layer order, theme changes and release OK')
    }finally{await p.close()}
  }
  failures=['/region-lebanon7-']
  const broken=await open(390,844,true)
  try{
    await broken.selectOption('#area','view-bekaa')
    await wait(broken,'unavailable')
    assert(await broken.locator('#relief').isVisible())
    assert.equal(await broken.locator('#lebanonDem').getAttribute('href'),null)
    failures=[]
    await broken.selectOption('#area','view-bekaa')
    await wait(broken,'ready')
    assert(await broken.locator('#lebanonDem').isVisible())
    console.log('Regional failure and retry OK')
  }finally{failures=[];await broken.close()}
}
async function handoff() {
  const page=await open(1440,900)
  let resume
  const gate=new Promise(done=>{resume=done})
  try {
    await page.route('**/hermon7-*.webp',async route=>{
      await gate
      await route.continue()
    })
    await page.selectOption('#area','view-bekaa')
    await page.waitForFunction(()=>document.querySelector('#stage').dataset.terrainRegion==='ready')
    const backing=page.locator('#lebanonDem')
    const src=await backing.getAttribute('href')
    assert(src?.includes('region-lebanon7-'))
    await page.selectOption('#area','damascus')
    await status(page,'loading')
    assert.equal(await backing.getAttribute('href'),src,'Keep the decoded sheet under the pending close-up')
    assert.equal(await backing.getAttribute('visibility'),'visible')
    assert.equal(await backing.evaluate(el=>Number(el.parentElement.getAttribute('opacity'))),1)
    const box=await view(page)
    await page.screenshot({path:out+'/backing.png'})
    resume()
    await status(page,'hermon')
    assert.equal(await backing.getAttribute('href'),null)
    assert.equal(await view(page),box)
    // In normal motion, even a running opacity animation from a cancelled
    // request must not release or reveal the next palette in its place.
    await page.emulateMedia({reducedMotion:'no-preference'})
    await page.selectOption('#artwork',{index:5})
    await page.waitForFunction(()=>document.querySelector('#hermonDem').getAnimations().length>0)
    await page.selectOption('#artwork',{index:1})
    await theme(page,1)
    await status(page,'hermon')
    assert((await page.locator('#hermonDem').getAttribute('href')).includes('hermon1-'))
    assert.equal(await page.locator('[data-terrain-plate=regional] image[href]').count(),0)
    assert.equal(await view(page),box)
    console.log('Delayed Hermon tile, backing release, cancelled blend and palette change OK')
  }finally{resume();await page.close()}
}
async function recovery() {
  failures=['/samaria7-']
  const p=await open(390,844,true)
  await p.selectOption('#area','samaria')
  await status(p,'unavailable')
  assert(await p.locator('#detailDem').isVisible())
  assert(await p.locator('#terrainNotice').isVisible())
  assert.equal(await p.locator('#samariaDem').getAttribute('href'),null)
  failures=[]
  await p.selectOption('#area',{index:0})
  await status(p,'base')
  await p.selectOption('#area','samaria')
  await status(p,'samaria')
  const study=await p.evaluate(()=>fetch(performance.getEntriesByType('resource').find(v=>v.name.includes('/study-')).name).then(r=>r.json()))
  failures=[study.detail[1]]
  await p.selectOption('#artwork',{index:1})
  await p.waitForFunction(()=>document.querySelector('#artwork').selectedIndex===7)
  assert.equal(await p.locator('body').getAttribute('data-art'),'H')
  await p.close()
  failures=[study.detail[7]]
  const broken=await open(390,844,true)
  assert.equal(await broken.locator('#stage').getAttribute('data-map-state'),'error')
  await broken.close()
  console.log('Corrupt focus, retry, theme rejection and initial failure checked')
}
try {
  const mode=process.argv[3]||'all'
  assert(['all','phone','wide','faults','stops','regional'].includes(mode))
  if(mode==='all'||mode==='phone'){
    await highDensity()
    await screen(390,844)
  }
  if(mode==='all'||mode==='wide')await screen(1440,900)
  if(mode==='all'||mode==='faults'){await recovery();await handoff()}
  if(mode==='all'||mode==='stops')await stops()
  if(mode==='all'||mode==='regional')await landscapes()
  assert.deepEqual(errors,[])
} finally {
  await browser.close()
  server.close()
}
