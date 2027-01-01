// Run from the repository root after strangler:build. No live requests.
import { createServer } from 'node:http'
import { readFile, mkdir } from 'node:fs/promises'
import { resolve, extname, sep } from 'node:path'
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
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
async function open(width,height,broken=false) {
  const page=await browser.newPage({viewport:{width,height},hasTouch:width<600,locale:'ru-RU',reducedMotion:'reduce',serviceWorkers:'block'})
  page.on('pageerror',err=>errors.push(err.message))
  page.requested=[]
  page.on('request',req=>{
    if(req.url().includes('/samaria'))page.requested.push(req.url().split('/').pop())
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
const select=async(page,index)=>{
  await page.selectOption('#artwork',{index})
  await theme(page,index)
  await status(page,'samaria')
  const src=await page.locator('#samariaDem').getAttribute('href')
  assert(src.includes('/samaria'+index+'-'),src)
}
async function witness(page,width,index) {
  await select(page,index)
  const stage=page.locator('#stage'),layer=page.locator('#samariaDem')
  assert(await layer.isVisible())
  const box=await view(page)
  const label=width+'-'+'ABCDEFGH'[index]
  const shot=part=>stage.screenshot({path:out+'/'+label+'-'+part+'.png',animations:'disabled'})
  const after=await shot('detail')
  // Only for the reference shot. Keep the two W13 rasters, water, projection and camera unchanged.
  await layer.evaluate(el=>el.style.display='none')
  const before=await shot('base')
  await layer.evaluate(el=>el.style.removeProperty('display'))
  assert.equal(await view(page),box)
  const diff=await page.evaluate(async images=>{
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true})
    const frames=[]
    for(const encoded of images){
      const img=new Image()
      img.src='data:image/png;base64,'+encoded
      await img.decode()
      canvas.width=img.width;canvas.height=img.height
      ctx.drawImage(img,0,0)
      frames.push(ctx.getImageData(0,0,img.width,img.height).data)
    }
    const [a,b]=frames
    let changed=0,all=0
    // The central 60% of the viewport, away from the editor's edges.
    for(let y=Math.ceil(.2*canvas.height);y<.8*canvas.height;y++){
      for(let x=Math.ceil(.2*canvas.width);x<.8*canvas.width;x++){
        const i=(y*canvas.width+x)*4
        if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>12)changed++
        all++
      }
    }
    return changed/all
  },[before,after].map(buf=>buf.toString('base64')))
  assert(diff>.1,'Inset did not visibly change the terrain: '+label)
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
    await p.addStyleTag({content:'#stage .me-canvas svg> :not(#me-base-geo,defs,desc),#me-base-geo> :not(#relief,#detailDem,#samariaDem,#modern-hydrography),#stage>:not(.me-canvas),#stage:before,#stage:after{display:none!important}'})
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
    await p.selectOption('#area',{index:0})
    await status(p,'base')
    assert.equal(await p.locator('#samariaDem').getAttribute('href'),null)
  } finally {await p.close()}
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
  assert(['all','phone','wide','faults'].includes(mode))
  if(mode==='all'||mode==='phone')await screen(390,844)
  if(mode==='all'||mode==='wide')await screen(1440,900)
  if(mode==='all'||mode==='faults')await recovery()
  assert.deepEqual(errors,[])
} finally {
  await browser.close()
  server.close()
}
