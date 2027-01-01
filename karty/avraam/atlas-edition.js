/**
 * ASTRO W13 web edition, migrated from AuditRepo #759 (32005e31).
 * The edition owns the manuscript, journey, museum and terrain views.
 * Routing, camera, inputs, marker placement and dossiers belong to MapEngine.
 * The standalone publication and its production data are described in
 * docs/atlas/avraam-release.md. This source is not an output of web.py.
 */
'use strict';

(() => {
function project(lon,lat) {
  const scale=1900/23
  return [(lon-27)*scale,(41.2-lat)*scale/Math.cos(33*Math.PI/180)]
}

async function loadPlate(url,width,height) {
  const image=new Image()
  // Let the browser sample at the displayed size. Forcing a full resolution decode
  // here can fail on memory-constrained devices even for a valid WebP.
  await new Promise((resolve,reject)=>{
    image.onload=resolve
    image.onerror=reject
    image.src=url
  })
  if(image.naturalWidth!==width||image.naturalHeight!==height)
    throw Error('Неверные размеры слоя рельефа')
  return image
}

async function verifyPair(study,index) {
  return Promise.all([
    loadPlate(study.images[index],2094,1576),
    loadPlate(study.detail[index],1456,2214)
  ])
}

function mountTerrain(main,study,plates) {
  const camera=main.querySelector('.me-canvas svg')
  const base=camera.querySelector('#me-base-geo')
  const overview=base.querySelector('#relief'),canaan=base.querySelector('#detailDem')
  if(!overview||!canaan||!base.querySelector('#modern-hydrography path'))
    throw Error('Неполная географическая основа Авраама')
  // Pixels per map unit on the underlying 1456 × 2214 Canaan sheet.
  const sourceDensity=1456/canaan.width.baseVal.value
  const svg=name=>document.createElementNS('http://www.w3.org/2000/svg',name)
  // Composite first, then fade the result once, so overlaps don't brighten on zoom.
  function stack(anchor,kind){
    const stack=svg('g')
    stack.setAttribute('data-terrain-plate',kind)
    stack.setAttribute('pointer-events','none')
    stack.setAttribute('aria-hidden','true')
    anchor.after(stack)
    return stack
  }
  // An opaque WorldCover sheet supplies both banks and channels. The GMT
  // overview remains underneath and automatically returns on a failed load.
  const land=stack(canaan,'land')
  // Keep the intermediate relief below local detail and the river network.
  const region=stack(canaan,'regional')
  const surface=stack(base.querySelector('#modern-hydrography'),'surface')
  const credit=document.querySelector('.map-document > footer span:last-child')
  const baseCredit=credit.textContent
  const sheets=[...plates,...study.regional].map((plate,i)=>{
    const intermediate=i>=plates.length
    const [west,north,east,south]=plate.bounds
    const [left,top]=project(west,north),[right,bottom]=project(east,south)
    const image=svg('image')
    for(const [key,value] of Object.entries({
      id:plate.id+'Dem',x:left,y:top,width:right-left,height:bottom-top,
      preserveAspectRatio:'none',visibility:'hidden'
    }))image.setAttribute(key,value)
    const stack=intermediate?region:plate.water?surface:land
    stack.append(image)
    return {plate,image,left,top,right,bottom,intermediate,state:'idle',ticket:0}
  })
  const status=document.createElement('div')
  status.id='terrainNotice'
  status.className='me-toast'
  status.setAttribute('role','status')
  main.append(status)
  let timeout
  function notify(message) {
    clearTimeout(timeout)
    status.textContent=message
    status.classList.add('me-toast--visible')
    timeout=setTimeout(()=>status.classList.remove('me-toast--visible'),4400)
  }

  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  let selected=-1, visible=[]
  function clear(sheet) {
    clearTimeout(sheet.timer)
    sheet.ticket++
    sheet.reveal?.cancel()
    sheet.reveal=null
    sheet.state='idle'
    const {image}=sheet
    image.onload=image.onerror=null
    image.setAttribute('visibility','hidden')
    image.removeAttribute('href')
  }
  function report() {
    const progress=(list,complete)=>list.some(s=>s.state==='failed')?'unavailable':
      list.some(s=>s.state!=='ready')?'loading':complete
    const local=visible.filter(s=>!s.intermediate)
    const middle=visible.filter(s=>s.intermediate)
    const state=progress(local,local[0]?.plate.id||'base')
    const regional=progress(middle,middle.length?'ready':'base')
    if(main.dataset.terrainRegion!==regional)main.dataset.terrainRegion=regional
    if(main.dataset.terrainDetail!==state)main.dataset.terrainDetail=state
    const water=visible.find(s=>s.state==='ready'&&s.plate.water)?.plate.water
    const year=String(water?.year||'')
    if((main.dataset.waterYear||'')!==year){
      if(year)main.dataset.waterYear=year
      else delete main.dataset.waterYear
    }
    const source=water?'Рельеф · Mapzen / USGS / NOAA · Вода и каналы · '+water.source+' '+water.year:baseCredit
    if(credit.textContent!==source)credit.textContent=source
  }
  function request(sheet) {
    const {plate,image}=sheet
    const ticket=++sheet.ticket
    sheet.state='pending'
    const current=()=>ticket===sheet.ticket&&image.isConnected
    function unavailable() {
      if(!current())return
      clear(sheet)
      sheet.state='failed'
      update()
      notify('Часть подробного рельефа недоступна. Сохранена обзорная карта.')
    }
    loadPlate(plate.images[selected],...plate.size).then(loaded=>{
      if(!current())return
      image.onload=()=>{
        if(!current())return
        image.onload=image.onerror=null
        image.setAttribute('visibility','visible')
        // Release the backing relief only after the new pixels have painted.
        // On interruption the ticket belongs to a different theme or frame.
        function complete() {
          if(!current())return
          sheet.reveal=null
          sheet.state='ready'
          update()
        }
        if(reduced.matches||document.hidden||!image.animate)return complete()
        sheet.state='revealing'
        const reveal=image.animate([{opacity:0},{opacity:1}],{duration:210,easing:'ease-out'})
        sheet.reveal=reveal
        reveal.onfinish=complete
        reveal.oncancel=complete
      }
      image.onerror=unavailable
      image.setAttribute('href',loaded.src)
    }).catch(unavailable)
  }
  function update() {
    const view=camera.viewBox.baseVal
    if(!view.width||!view.height||selected<0)return
    const density=Math.min(camera.clientWidth/view.width,camera.clientHeight/view.height)
    const zoom=density*Math.min(2,window.devicePixelRatio||1)
    // Fade once per resolution level. At overview scale even a high-DPI
    // phone should not fetch an entire atlas of regional sheets.
    function fade(level) {
      const t=Math.min(1,Math.max(0,level))
      return t*t*(3-2*t)
    }
    const blend=fade((zoom/sourceDensity-.8)/.3)
    // A close view entirely inside one local sheet needs no intermediate
    // image. Leave the 240 px feather clear. On failure allow the regional
    // relief through, without snapping the camera back to the overview.
    const covers=s=>{
      if(blend<1||s.intermediate||s.state==='failed')return false
      const [cols,rows]=s.plate.size
      const dx=240*(s.right-s.left)/cols,dy=240*(s.bottom-s.top)/rows
      return view.x>=s.left+dx&&view.x+view.width<=s.right-dx&&
        view.y>=s.top+dy&&view.y+view.height<=s.bottom-dy
    }
    const covered=sheets.some(covers)
    const painted=covered&&sheets.some(s=>s.state==='ready'&&covers(s))
    // In follow mode a narrow screen sees a single river corridor even
    // when the pixel density is below the default atlas threshold.
    const corridor=document.body.classList.contains('book-open')?fade((730-view.width)/340):0
    const detail=Math.min(zoom,1.35*density)
    const middle=painted?0:fade((detail-2+1.08*corridor)/(1.45-.87*corridor))
    region.setAttribute('opacity',middle)
    land.setAttribute('opacity',blend)
    surface.setAttribute('opacity',blend)
    const cx=view.x+view.width/2,cy=view.y+view.height/2
    visible=[]
    for(const s of sheets) {
      const w=Math.min(s.right,view.x+view.width)-Math.max(s.left,view.x)
      const h=Math.min(s.bottom,view.y+view.height)-Math.max(s.top,view.y)
      // A warm pan keeps its backing sheet during decode and the crossfade.
      // A cold close-up still makes no extra regional request.
      const skipCold=s.intermediate&&covered&&
        (s.state==='idle'||s.state==='queued'||s.state==='failed')
      if(!skipCold&&(s.intermediate?middle:blend)>0&&w>0&&h>0) {
        s.distance=Math.hypot(cx-(s.left+s.right)/2,cy-(s.top+s.bottom)/2)
        visible.push(s)
      } else if(s.state!=='idle')clear(s)
    }
    visible.sort((a,b)=>a.distance-b.distance)
    // Each sheet has its own dwell time. Continuous dragging must not keep
    // postponing a visible sheet. clear() cancels short fly-throughs.
    for(const sheet of visible)if(sheet.state==='idle'){
      // A seek can cross several high resolution sheets in one gesture.
      // Avoid starting decodes for transient positions in the journey.
      if(sheet.intermediate||document.body.classList.contains('book-open')){
        sheet.state='queued'
        sheet.timer=setTimeout(()=>request(sheet),sheet.intermediate?85:110)
      }else request(sheet)
    }
    report()
  }
  function select(index) {
    if(selected!==index) {
      sheets.forEach(clear)
      selected=index
      overview.setAttribute('href',study.images[index])
      canaan.setAttribute('href',study.detail[index])
    }
    update()
  }
  function retry() {
    for(const sheet of visible)if(sheet.state==='failed')clear(sheet)
    update()
  }
  new MutationObserver(update).observe(camera,{attributes:true,attributeFilter:['viewBox']})
  new ResizeObserver(update).observe(camera)
  return {select,retry,notify}
}

window.abrahamAtlasEdition = {
  coordinateSpace: {
    status: 'active', mapId: 'avraam', family: 'ane-core-study', maps: ['avraam'],
    viewBox: '0 0 1900 1430', W0: 1900, H0: 1430, pad: {x: 0, y: 0},
    zoom: {minW: 72, maxW: Math.max(2600, 1430 * document.getElementById('stage').clientWidth /
      Math.max(1, document.getElementById('stage').clientHeight))},
    kmPerUnit: null, scaleStatus: 'uncalibrated'
  },
  mapOptions(data, {study}) {
    // Genesis 13 returns to Bethel. Keep its earlier chronological stage
    // and the signed W13 geography intact outside the Lot reading.
    const lot = data.stories.find(story => story.id === 'lot');
    if(lot)lot.narrative_stages = {bethel:3};
    const main = document.getElementById('stage');
    if(main.clientWidth/main.clientHeight>1.92){
     data.meta.viewport_init={cx:950,cy:735,w:Math.max(1900,1050*main.clientWidth/main.clientHeight)}
     data.stories[0].viewport=[950,735,data.meta.viewport_init.w]
    }
    // A tall viewport can fit the detailed relief only at a narrower world width.
    for(const field of ['story_min_widths','mobile_story_min_widths']){
      data.meta[field]={...data.meta[field],main:24}
    }
    if(innerWidth<=560 && main.clientHeight<475)data.meta.mobile_viewport_init.cy=843
    return {
      archaeologyProjection: study.corpus.projection,
      baseGeoUrl: study.base, requiredBaseSelector: '#relief',
      fitWorldOnResize: true, showIntro: false, photoLoading: 'on-demand',
      searchMode: 'external', labelCallouts: true, contextDossiers: true, notifyTab: true
    };
  },
  async afterCreate({instance, route, resources}) {
    try {
      await verifyPair(resources.study,7)
    } catch {
      throw Error('Не удалось прочитать обзор или рельеф Ханаана')
    }
    attachEdition(instance, route, resources.study);
    document.getElementById('recovery')?.remove();
  },
  onError() { document.getElementById('recovery')?.remove(); }
};

function attachEdition(map, data, study) {
  const {images, corpus} = study;
  map.applyMapTheme('light',false,false)
  const main=document.querySelector('#stage'),sites=document.querySelector('#sites'),area=document.querySelector('#area')
  const artwork=document.querySelector('#artwork')
  const terrain=mountTerrain(main,study,study.terrain)
  let chosen=7,themeRequest=0,screenArt=null
  function art(i) {
    chosen=i
    document.body.dataset.art='ABCDEFGH'[i]
    artwork.selectedIndex=i
    terrain.select(i)
    document.querySelector('#finder image')?.setAttribute('href',images[i])
  }
  artwork.onchange=async()=>{
    const i=artwork.selectedIndex,ticket=++themeRequest
    try {
      await verifyPair(study,i)
      if(ticket!==themeRequest)return
      if(screenArt!==null)screenArt=i
      else art(i)
      map.refreshLabels()
    } catch {
      if(ticket!==themeRequest)return
      artwork.selectedIndex=chosen
      terrain.notify('Оформление не загрузилось. Сохранена прежняя карта.')
    }
  }
  art(chosen)
  const dlg=document.querySelector('dialog')
  document.querySelector('#sequence').onclick=()=>dlg.showModal()
  for(const [i,s] of data.stages.entries()){
   const block=document.createElement('section')
   for(const [tag,txt] of [['h3',s.n+' · '+s.t],['b',s.r],['p',s.d]]){
   const el=document.createElement(tag);el.textContent=txt;block.append(el)}
   for(const p of data.places.filter(p=>p.stage===i)){
   const btn=document.createElement('button');btn.textContent=p.name;btn.onclick=()=>{dlg.close();endJourney();leaveComparison();collection.revealLayers(p.id);area.selectedIndex=5;map.open(p.id)};block.append(btn)}
   document.querySelector('#steps').append(block)}
  const sourceNote=document.createElement('details')
  sourceNote.innerHTML='<summary>Как читать карту</summary><p>Рельеф карты рассчитан по современной модели высот. Показаны места рассказа, а не траектория древней дороги. Синие и зелёные точки дают исторический контекст. Остановка у каждого из них не предполагается. Виды местности в меню показывают рельеф между областями рассказа. Порядок этих видов не задаёт путь каравана. Подпись области не указывает точного места.</p><p><a target="_blank" rel="noopener" href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">Mapzen Terrain Tiles · источники высот</a> · USGS, NASA, NOAA. Берега GSHHG, реки GMT. Проекция с основной параллелью 33° с. ш.</p><p>На крупных планах Нила и нижнего Евфрата синим показана постоянная вода по спутниковым данным 2021 года. Здесь видны и современные каналы. По ним нельзя судить о руслах времени Авраама. Для масштаба карты мелкие детали обобщены.</p><p>Вода · <a target="_blank" rel="noopener" href="https://doi.org/10.5281/zenodo.7254221">Zanaga et al. · ESA WorldCover 2021 v200</a> · Sentinel-1 и Sentinel-2 · <a target="_blank" rel="noopener" href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. Адаптация для атласа включает отбор, проекцию и окраску водных поверхностей.</p>';dlg.append(sourceNote)
  const info=document.createElement("details");info.innerHTML="<summary>Города у Евфрата · источники</summary><p>Бытие 11:31 называет Ур и Харран. Три дополнительных памятника показывают географию региона. Остановки семьи Фарры в этих городах не установлены.</p>";for(const q of data.verified_waypoints){const a=document.createElement("a");a.textContent=q.source+" ↗";a.href=q.url;a.target="_blank";a.rel="noopener noreferrer";const p=document.createElement("p");p.append(a);info.append(p)}document.querySelector("#steps section").append(info)
  let context=document.createElement('h2');context.textContent='Исторический контекст';dlg.append(context)
  for(const q of data.backgroundReading){const d=document.createElement('details'),head=document.createElement('summary'),p=document.createElement('p');head.textContent=q.n+' · '+q.per;p.textContent=q.d;d.append(head,p);dlg.append(d)}
  for(const p of data.places)sites.add(new Option(p.name,p.id))
  sites.onchange=()=>{if(sites.value==="versions")compare("ur",sites);else if(sites.value)map.open(sites.value);sites.selectedIndex=0}
  function closeDossier(){if(main.querySelector('.me-panel--open'))map.close()}
  const areas=[
    {key:'damascus',sheet:'hermon',title:'Дамаск',center:[36.18,33.50],stops:['hovah']},
    {key:'hermon',title:'Дан · Ермон',center:[35.87,33.42],stops:['dan']},
    {key:'galilee',title:'Хиннереф',center:[35.565,32.805]},
    {key:'samaria',title:'Сихем · Иордан',center:[35.435,32.21],stops:['shechem']},
    {key:'judea',title:'Хеврон',center:[35.225,31.54],stops:['hebron']},
    {key:'dead-sea',title:'Мёртвое море',center:[35.46,31.65]},
    {key:'negev',title:'Беэр-Шева',center:[34.89,31.215],stops:['beersheba','negev']},
    {key:'kadesh',title:'Кадеш',center:[34.325,30.62]},
    {key:'harran',title:'Харран',center:[38.975,36.963],stops:['harran']},
    {key:'ur',title:'Ур · юг',center:[46.11,30.97],stops:['ur']},
    {key:'nile',title:'Долина Нила',center:[31.235,30.028],stops:['egypt']}
  ]
  for(const {title,key} of areas)area.add(new Option(title,key))
  const landscapes=[
    {key:'view-sinai',title:'Северный Синай',center:[33.15,30.52],landscape:true},
    {key:'view-bekaa',title:'Долина Бекаа',center:[36.09,34.21],landscape:true},
    {key:'view-orontes',title:'Оронт',center:[36.36,35.6],landscape:true},
    {key:'view-bend',title:'Излучина Евфрата',center:[38.08,36.03],landscape:true},
    {key:'view-mari',title:'Мари',center:[40.89,34.55],landscape:true},
    {key:'view-middle',title:'Средний Евфрат',center:[42.65,33.78],landscape:true},
    {key:'view-babylon',title:'Вавилон',center:[44.42,32.54],landscape:true}
  ]
  const landscapeMenu=document.createElement('optgroup')
  landscapeMenu.label='Местность вдоль пути'
  for(const {title,key} of landscapes)landscapeMenu.append(new Option(title,key))
  area.append(landscapeMenu)
  areas.push(...landscapes)
  function parentRegion(id) {
    if(id==='ur'||id==='harran')return 1
    return id==='egypt'?3:2
  }
  function detailFrame({center,key,sheet=key,stops,landscape},aspect) {
    const [x,y]=project(...center)
    if(landscape)return [x,y,Math.min(118,136*aspect)]
    let width=72
    // Keep portrait frames inside the opaque core of isolated sheets. The
    // four adjoining Canaan sheets already meet above a regional relief.
    if(['harran','nile','ur','kadesh','hermon'].includes(sheet)){
      const {bounds:[west,north,east,south],size:[cols,rows]}=study.terrain.find(p=>p.id===sheet)
      const [left,top]=project(west,north),[right,bottom]=project(east,south)
      const dx=Math.min(x-left,right-x)-240*(right-left)/cols
      const dy=Math.min(y-top,bottom-y)-240*(bottom-top)/rows
      width=Math.max(24,Math.min(width,2*dx,2*dy*aspect))
      // At phone widths the landmark may be outside a mountain-centred
      // frame. Keep the actual place inside its central 60% where possible.
      const pin=data.places.find(p=>stops?.includes(p.id)&&Number.isFinite(p.x)&&Number.isFinite(p.y))
      if(pin&&aspect>0){
        const fit=(focus,anchor,span,start,end,fade)=>{
          const lo=start+fade+span/2,hi=end-fade-span/2
          if(lo>hi)return focus
          const next=Math.max(anchor-.30*span,Math.min(anchor+.30*span,focus))
          return Math.max(lo,Math.min(hi,next))
        }
        return [fit(x,pin.x,width,left,right,240*(right-left)/cols),
          fit(y,pin.y,width/aspect,top,bottom,240*(bottom-top)/rows),width]
      }
    }
    return [x,y,width]
  }
  function focusRegion(view) {
    terrain.retry()
    map.flyTo(...detailFrame(view,main.clientWidth/main.clientHeight),matchMedia('(prefers-reduced-motion: reduce)').matches?0:450,{avoidControls:true})
  }
  area.onchange=()=>{
   const local=areas.find(view=>view.key===area.value)
   // Change the scale of a stop without losing its visit number on a return journey.
   const stop=main.dataset.travel
   if(stop&&(local?.stops?.includes(stop)||area.selectedIndex===parentRegion(stop)&&areas.some(v=>v.stops?.includes(stop)))){
    closeDossier()
    if(local)focusRegion(local)
    else frameStop(stop)
    return
   }
   endJourney();leaveComparison()
   if(main.dataset.activeStory!=='main')map.setStory('main')
   else closeDossier()
   if(local)return focusRegion(local)
   const [x,y,w,h]=[[950,715,1900,1430],[1280,694,1050,900],[680,937,396,334],[349,1110,630,435],[525,1130,440,390]][area.selectedIndex]
   map.flyTo(x,y,Math.max(w,h*main.clientWidth/main.clientHeight),450)
  }
  if(innerWidth<=560)area.selectedIndex=2
  if(main.clientWidth/main.clientHeight>1.92 && !location.search)map.flyTo(950,715,Math.max(1900,1430*main.clientWidth/main.clientHeight),100)

  const reader=document.createElement('div'),heading=document.createElement('div')
  heading.id='overviewTitle';heading.textContent='Путь Авраама'
  reader.id='reader';reader.innerHTML='<button aria-label="Предыдущий этап">‹</button><button aria-live="polite" aria-haspopup="dialog"></button><button aria-label="Следующий этап">›</button>'
  for(const node of [reader,heading,document.querySelector('#ruler')])node.setAttribute('data-map-reserve','')
  // The variable scale uses at most 122 px for the line plus text and padding.
  document.querySelector('#ruler').dataset.mapReserveWidth='182'
  main.append(reader,heading)
  let index=0
  function go(delta){
   index=(index+delta+data.stages.length)%data.stages.length
   const stage=data.stages[index]
   reader.children[1].textContent=stage.n+' · '+stage.t+' · '+stage.r
  }
  go(0)
  reader.children[0].onclick=()=>go(-1)
  reader.children[2].onclick=()=>go(1)
  reader.children[1].onclick=()=>{dlg.showModal();document.querySelectorAll('#steps section')[index].scrollIntoView({block:'start'})}
  const camera=main.querySelector('.me-canvas svg')
  function room(){
   const v=camera.viewBox.baseVal
   const padTop=-v.y*main.clientHeight/v.height,padBottom=(v.y+v.height-1430)*main.clientHeight/v.height
   // Leave the geography of the tablet edition intact. The original
   // mobile room flag also suppresses map annotations.
   const hasMargins=padTop>156&&padBottom>156
   const state=innerWidth<=560&&hasMargins?'yes':'no'
   if(main.dataset.room!==state)main.dataset.room=state
   main.toggleAttribute('data-folio-margin',innerWidth<=960&&hasMargins)
  }
  new MutationObserver(room).observe(camera,{attributes:true,attributeFilter:['viewBox']})
  room()
  // journey
  // id, display text, source, stage. Regions only move the camera.
  const sequence=[
   ['ur','Ур Халдейский · южная версия','11:31',0],
   ['harran','Харран','11:31–32',0],
   ['shechem','Сихем · дубрава Море','12:6–7',1],
   ['bethel','Между Бет-Элем и Гаем','12:8',1],
   ['negev','Негев · область','12:9',1],
   ['egypt','Египет · область','12:10',2],
   ['negev','Возвращение в Негев','13:1',2],
   ['bethel','К прежнему жертвеннику','13:3–4',2],
   ['hebron','Мамре у Хеврона','13:18',3],
   ['dan','Погоня до Дана','14:14',4],
   ['hovah','Хова · спорная область','14:15',4],
   ['hebron','Дубрава Мамре','18:1',5],
   ['sodom','Лот · Содом, предполагаемая область','19:1',5],
   ['zoar','Лот в Цоаре · кандидат','19:22–23',5],
   ['gerar','Герар','20:1',6],
   ['beersheba','Беэр-Шева · кандидат','21:31–33',6],
   ['salem','Мория · традиционная версия','22:2–4',7],
   ['beersheba','Возвращение в Беэр-Шеву','22:19',7],
   ['hebron','Хеврон · Махпела в окрестностях','23:2, 17–20',7]
  ]
  const regions={negev:[635,1033,340],egypt:[350,1095,630],hovah:[828,693,430]}
  const journey=document.getElementById('journey')
  const stepTitle=document.querySelector('#jump')
  const begin=document.querySelector('#begin')
  const beginLabel=begin.textContent
  let current=-1
  function clearStop(){
   main.querySelectorAll('[data-stop]').forEach(n=>n.removeAttribute('data-stop'))
  }
  function endJourney(){
   journey.hidden=true;current=-1;delete main.dataset.travel
   if(begin.textContent!==beginLabel)begin.textContent=beginLabel
   clearStop()
  }
  function frameStop(id){
   const place=data.places.find(p=>p.id===id)
   const [x,y,w]=regions[id]||[place.x,place.y,innerWidth<560?270:510]
   const ratio=main.clientWidth/main.clientHeight
   map.flyTo(x,y-(innerWidth<=560?32:0),Math.max(w,260*ratio),420,{avoidControls:true})
  }
  function travel(i){
   const activeControl=document.activeElement
   leaveComparison();document.querySelector("#brief").textContent=notes[i];journey.style.setProperty("--done",100*(i+1)/sequence.length+"%")
   const [id,label,ref,chapter]=sequence[i]
   illustrate(i)
   closeDossier();if(current<0){if(main.dataset.activeStory!=='main')map.setStory('main')}
   clearStop()
   if(current<0)begin.textContent='К карте'
   current=i;journey.hidden=false;area.selectedIndex=parentRegion(id);main.dataset.travel=id
   collection.revealLayers(id)
   const place=data.places.find(p=>p.id===id)
   if(!regions[id])main.querySelector('[data-place-id="'+id+'"]')?.setAttribute('data-stop','1')
   document.querySelector('#previous').disabled=i===0
   document.querySelector('#next').disabled=i===sequence.length-1
   stepTitle.textContent=label
   if((activeControl?.disabled&&journey.contains(activeControl)) ||
      (activeControl===begin&&!begin.getClientRects().length))stepTitle.focus({preventScroll:true})
   document.querySelector('#stepRef').textContent=(i+1)+' / '+sequence.length+'   ·   Быт '+ref
   // Measure after the new heading and reference have wrapped on narrow screens.
   frameStop(id)
   document.querySelector('#jump').onclick=()=>{if(place)map.open(place.id,{preserveView:true});else{dlg.showModal();document.querySelectorAll('#steps section')[chapter].scrollIntoView()}}
  }
  document.querySelector('#previous').onclick=()=>travel(current-1)
  document.querySelector('#next').onclick=()=>travel(current+1)
  document.querySelector('#end').onclick=()=>{endJourney();area.selectedIndex=0;area.onchange();document.querySelector('#begin').focus({preventScroll:true})}
  document.querySelectorAll('#steps section').forEach((el,k)=>{
   const btn=document.createElement('button');btn.className='start';btn.textContent='Показать на карте →'
   btn.onclick=()=>{dlg.close();travel(sequence.findIndex(s=>s[3]===k))}
   el.querySelector('p').after(btn)
  })
  sites.addEventListener('change',endJourney)
  main.addEventListener('click',e=>{if(e.target.closest('.me-story-chip,[data-zoom=reset]'))endJourney()})
  const notes=[
   'Фарра выводит семью из Ура. Цель пути уже названа — земля Ханаанская.',
   'Семья останавливается в Харране. Отсюда Аврам отправится в Ханаан.',
   'У дубравы Море Аврам получает обещание о земле и строит жертвенник.',
   'Точка обозначает возможное место Вефиля. Шатёр стоял восточнее, между Вефилем и Гаем. Точное место неизвестно.',
   'Аврам снимает шатёр и продолжает путь на юг.',
   'Голод приводит Аврама в Египет. Место его пребывания не названо.',
   'Из Египта Аврам вместе с Сарой и Лотом возвращается в Негев.',
   'Аврам возвращается туда, где прежде стоял его шатёр.',
   'После расставания с Лотом Аврам селится у дубравы Мамре.',
   'Узнав о пленении Лота, Аврам собирает своих людей и идёт в погоню.',
   'В рассказе Хова находится к северу от Дамаска. Её положение спорно.',
   'В знойный час Авраам сидит у входа в шатёр. Здесь начинается встреча с тремя путниками.',
   'Вечером у ворот Содома Лот встречает двух ангелов. Здесь показана южная версия. Точное место неизвестно.',
   'К восходу солнца Лот достигает Цоара.',
   'В рассказе появляется Авимелех, царь Герара.',
   'У колодца Авраам и Авимелех скрепляют клятвой свой договор.',
   'Земля Мория названа в тексте. Связь с Иерусалимом опирается на традицию.',
   'Авраам возвращается к слугам. Вместе они отправляются в Беэр-Шеву.',
   'После смерти Сарры Авраам приобретает поле и пещеру Махпела близ Мамре.'
  ]
  // frieze
  // Narrative marginalia. No path, map coordinate or estimate of group size.
  const frieze=document.createElementNS('http://www.w3.org/2000/svg','svg')
  frieze.id='frieze';frieze.setAttribute('viewBox','0 0 250 78');frieze.setAttribute('aria-hidden','true')
  journey.querySelector('div').before(frieze)
  const scenes=['family','camp','camp','camp','family','family','flock','camp','camp','men','men','camp','gate','dawn','camp','well','mount','men','cave']
  function illustrate(i){
   const scene=scenes[i],ink='#142835',light='#ffda91'
   const person=(x,z=1,cloth='#b95836')=>`<g transform="translate(${x} 66) scale(${z})">
   <path stroke="${ink}" stroke-width="2.5" d="M-2-9L-5 0h4M2-8L6 0h3"/>
   <g class="stride"><path fill="${ink}" d="M-6-2l2-19 4-5 5 5 2 17Z"/>
   <path fill="${cloth}" d="M-5-6l1-15 4-3 3 2-4 16Z"/>
   <path fill="${ink}" d="M-2-24l-1-5 2-4 5 1 1 5-2 5Z"/>
   <path d="M-5-21l1-10 3-3 5 1 2 3-6-1-2 8Z" fill="${light}"/>
   <path fill="none" stroke="${ink}" stroke-width="2" d="M2-21l4 4 5-1M10 0l2-25"/>
   <path stroke="#fbbf69" fill="none" d="M1-21l5 3 4-1"/></g></g>`
   const beast=`<g transform="translate(88 65)" fill="${ink}"><path d="M0-17q-7 9-4 12l3-7 5 2L1 0h4l4-9 10 1 5 8h4l-3-12 6-10 7 3 3-4-7-5-1-6-2 6-4-5 2 7-8 9Z"/><path d="M5-18l1-8 7-2 8 2 3 8-2 6H5Z" fill="#99512b" stroke="${ink}"/><path d="M5-17h18M10-26v13m8-13v13" stroke="${light}"/></g>`
   const tent=`<path fill="${ink}" d="M39 65l15-27 31-9 25 13 14 23Z"/><path fill="#943f2b" d="M57 42l27-11 20 12-36 6Z"/><path fill="#e09248" d="M60 45l8 5-4 15H45Zm25 4 13-2 5 18Z"/><path stroke="${ink}" d="M32 65l22-27m31-12v8m23 8 27 23"/>`
   const gate=`<path fill="${ink}" fill-rule="evenodd" d="M45 66V21h22v12h44V21h22v45Zm31 0V52a13 13 0 0 1 26 0v14Z"/><path stroke="#bb6f45" d="M48 26h16m50 0h16M48 31h16m50 0h16M50 36v26m67-26v26M71 37h36"/>`
   const sheep=[48,66,85].map(x=>`<path fill="${ink}" d="M${x} 63q-4-10 9-8l6-3 1 4-4 2-1 8h-2v-4h-6v4h-2Z"/>`).join('')
   const subjects={family:beast+person(67,.86)+person(146,1.14)+person(175),camp:tent+person(144)+person(172,.84),men:person(90,.87)+person(120)+person(149,1.12),gate:gate+person(157),dawn:person(104)+person(135,.85),flock:sheep+person(116)+person(152,1.16),mount:person(102,1.1)+person(141,.85),well:'<ellipse cx="106" cy="61" rx="24" ry="6" fill="#a9552f" stroke="#142835" stroke-width="5"/>'+person(60)+person(150),cave:'<path fill="#192b34" d="M30 66L61 29l54 5 35 32Z"/><path fill="#0c161e" d="M65 66q17-51 45 0Z"/>'+person(178)}
   frieze.dataset.scene=scene
   frieze.innerHTML=`<defs><linearGradient id="sunset" x2="0" y2="1"><stop stop-color="#b35c43"/><stop offset="1" stop-color="#ffdb8d"/></linearGradient></defs>
   <clipPath id="archway"><path d="M0 68Q30-4 126 4Q220 4 250 68Z"/></clipPath>
   <g clip-path="url(#archway)"><path fill="url(#sunset)" d="M0 0h250v70H0Z"/><circle cx="170" cy="${scene==='dawn'?49:30}" r="18" fill="#ffeaaf"/>
   <path fill="#a55139" d="M0 52L68 24l42 19 24-8 28 17 51-25 43 23v20H0Z"/>
   <path fill="#703b33" d="M0 57l34-16 80 20 32-11 24 6 80-15v29H0Z"/>
   <path fill="#ecac5e" d="M0 48q74 18 153 11t103-4v14H0Z"/>${subjects[scene]}<path fill="${ink}" d="M0 63q120 4 250 0v6H0Z"/></g><path stroke="#ebbf7a" d="M0 69h250"/>`
  }
  // atlas
  const names=['Из Ура в Харран','Призвание и Ханаан','Египет и возвращение','Дубрава Мамре','Война царей','Содом и Цоар','Колодцы юга','Гора Мория']
  const chapters=document.querySelector('#chapters')
  data.stages.forEach((s,i)=>{
   const b=document.createElement('button')
   const num=document.createElement('span'),txt=document.createElement('span'),note=document.createElement('small')
   num.textContent=s.n;txt.textContent=names[i];note.textContent=s.r;txt.append(note);b.append(num,txt)
   b.onclick=()=>travel(sequence.findIndex(q=>q[3]===i))
   chapters.append(b)
  })
  begin.onclick=()=>{
   if(current<0)travel(0)
   else document.querySelector('#end').click()
  }
  function reflect(){
   for(const [i,b] of [...chapters.children].entries())b.setAttribute('aria-current',String(sequence[current]?.[3]===i))
  }
  new MutationObserver(reflect).observe(stepTitle,{childList:true})
  new MutationObserver(reflect).observe(journey,{attributes:true,attributeFilter:['hidden']})
  // East-west length per degree on WGS84 along the central parallel, not a path length.
  function ruler(){
   const m=camera.getScreenCTM(),v=camera.viewBox.baseVal
   if(!m||m.a<=0)return
   camera.style.setProperty("--min-type",Math.min(16,11/m.a)+"px");camera.style.setProperty("--max-type",17/m.a+"px");camera.style.setProperty("--halo",2/m.a+"px")
   // Preserve the complete name and its halo inside the mapped water body.
   for(const el of camera.querySelectorAll('.seaName')){
    const px=m.a*Number(el.getAttribute('font-size'))
    const mode=px<9?'none':'inline'
    const original=el.dataset.origin||(el.dataset.origin=el.getAttribute('transform'))
    const tr=original+' scale('+Math.min(1,21/px)+')'
    if(el.getAttribute('transform')!==tr)el.setAttribute('transform',tr)
    if(el.style.display!==mode)el.style.display=mode
   }
   const latitude=41.2-(v.y+v.height/2)*23*Math.cos(33*Math.PI/180)/1900
   const phi=latitude*Math.PI/180
   const kmPerDegree=6378.137*Math.PI/180*Math.cos(phi)/Math.sqrt(1-0.0066943799901413165*Math.sin(phi)**2)
   const pxPerKm=m.a*1900/23/kmPerDegree
   const year=main.dataset.waterYear
   const showDate=year&&!document.querySelector('.map-document > footer').getClientRects().length
   // Reserve enough room for both zoom buttons and the date on short screens.
   const compact=document.body.classList.contains('book-open')&&main.clientWidth<285
   const limit=compact?Math.max(14,Math.min(showDate?46:100,main.clientWidth-(showDate?198:149))):(showDate?57:122)
   const km=[500,250,200,100,50,25,20,10,5,2,1].find(k=>pxPerKm*k<=limit)||1
   const bar=document.querySelector('#ruler')
   const parent=getComputedStyle(document.querySelector("#rail")).display==="none"?main:document.querySelector(".railEnd")
   if(bar.parentElement!==parent)parent.append(bar)
   bar.title="Масштаб по широте центра карты"
   bar.querySelector('i').style.width=km*pxPerKm+'px'
   bar.querySelector('output').textContent=km+' км'+(showDate?' · Вода '+year:'')
   bar.dataset.latitude=latitude.toFixed(5)
  }
  new MutationObserver(ruler).observe(camera,{attributes:true,attributeFilter:['viewBox']})
  new MutationObserver(ruler).observe(main,{attributes:true,attributeFilter:['data-water-year','data-travel']})
  new ResizeObserver(()=>{room();ruler()}).observe(main)
  ruler()
  // Locator uses the same projection, art and live camera as the main SVG.
  const finder=document.querySelector('#finder')
  function locate(){
   const v=camera.viewBox.baseVal
   const l=Math.max(0,v.x),t=Math.max(0,v.y),r=Math.min(1900,v.x+v.width),b=Math.min(1430,v.y+v.height)
   const box=finder.querySelector('rect')
   for(const [k,val] of Object.entries({x:l,y:t,width:r-l,height:b-t}))box.setAttribute(k,val)
   finder.querySelector('path').setAttribute('d','M0 0H1900V1430H0Z M'+l+' '+t+'H'+r+'V'+b+'H'+l+'Z')
   finder.hidden=r-l>1830&&b-t>1340
  }
  finder.onclick=()=>{leaveComparison();endJourney();area.selectedIndex=0;area.onchange()}
  new MutationObserver(locate).observe(camera,{attributes:true,attributeFilter:['viewBox']})
  locate()
  // versions
  // Comparison is an independent selection. It never writes to the place registry.
  const tray=document.querySelector('#compare'),target=document.querySelector('#target'),reading=document.querySelector('#reading')
  const alternatives=data.places.filter(p=>p.readings?.length>1)
  for(const p of alternatives)target.add(new Option(p.name,p.id))
  const words={primary:'Основная версия',minor:'Редкая версия',candidate:'Кандидат',alternative:'Альтернатива'}
  // Russian display forms only. The original catalogue labels remain in the dossiers.
  const namesRu={
   'Tell el Muqayyar':'Телль-эль-Мукайяр',Urfa:'Урфа',Bayburt:'Байбурт',Urartu:'Урарту',
   Beitin:'Бейтин','Al Bira':'Эль-Бира','Burj Beitin':'Бурдж-Бейтин',
   'Ramat el Khalil':'Рамат-эль-Халиль','Ain Sebta':'Айн-Себта','Khirbet Nimreh':'Хирбет-Нимре',
   'south of the Lisan':'Южнее Лисана','Bab edh Dhra':'Баб-эд-Дра','north of the Dead Sea':'Севернее Мёртвого моря','Tall el Hammam':'Телль-эль-Хаммам',
   'Al Safi':'Эс-Сафи','Tell al Sheikh Isa':'Телль-эш-Шейх-Иса','mouth of Wadi Mujib':'Устье Вади-Муджиб','Tawahin el Sukkar':'Тавахин-эс-Суккар','Tall Iktanu':'Телль-Иктану','Esh Shaghur':'Эш-Шагур',
   'Tel Haror':'Тель-Харор','Tell esh Sharia':'Телль-эш-Шариа','Tell Tuweiyil':'Телль-Тувейиль',
   'Tel Beer Sheva':'Тель-Беэр-Шева','Bir es Seba':'Бир-эс-Себа','Ain el Qudeirat':'Айн-эль-Кудейрат',
   'Ain Muweileh':'Айн-Мувейле',Haluza:'Халуца','Jebel Umm el Bared':'Джебель-Умм-эль-Баред','Wadi Umm Rajil':'Вади-Умм-Раджиль'
  }
  const displayReading=q=>namesRu[q.label]||q.label
  const unknownAccuracy=q=>q.precisionType==='region'?'Ориентир в пределах области, точность неизвестна':'Погрешность не указана'
  const ns='http://www.w3.org/2000/svg'
  const overlay=document.createElementNS(ns,'g')
  overlay.id='locators'
  overlay.setAttribute('pointer-events','none')
  camera.append(overlay)
  const citation=document.querySelector('#citation')
  const evidence=document.createElement('dialog')
  evidence.id='evidence'
  evidence.setAttribute('aria-labelledby','source-title')
  evidence.innerHTML='<button data-close type="button" style="float:right">Закрыть</button><h2 id="source-title"></h2><p></p><p></p><p>Кольцо отмечает ориентир из реестра GB. Если источник указывает только область, точность расположения неизвестна. По положению кольца нельзя определить границы поселения.</p><p>Рельеф и береговые линии современные. Версии расположения древних мест требуют отдельной исторической проверки.</p>'
  document.body.append(evidence)
  citation.onclick=()=>{
   const p=alternatives.find(p=>p.id===target.value)
   const q=p.readings[reading.selectedIndex]
   evidence.querySelector('h2').textContent=p.name+' · '+displayReading(q)
   const [info,source]=evidence.querySelectorAll('p')
   info.textContent=q.label+' · '+words[q.status]+' · '+(q.accuracyMeters?'Погрешность до '+q.accuracyMeters/1000+' км':unknownAccuracy(q))
   source.textContent=q.sources.map(s=>s.ref+' · уровень '+s.level).join(' / ')
   evidence.showModal()
  }
  function drawReading(){
   const p=alternatives.find(p=>p.id===target.value)
   const q=p.readings[reading.selectedIndex]
   const x=(q.lng-27)*1900/23,y=(41.2-q.lat)*1900/23/Math.cos(33*Math.PI/180)
   const km=q.accuracyMeters/1000
   const span=p.id==='ur'?510:p.id==='sodom'||p.id==='zoar'?190:105
   area.selectedIndex=5
   const precision=km>=10?1:km>=1?2:km?3:1
   const caption=displayReading(q)+' · '+words[q.status]+(km?' · погрешность до '+km+' км':q.precisionType==='region'?' · ориентир в области':'')+' · '+q.lat.toFixed(precision)+'° с. ш.  '+q.lng.toFixed(precision)+'° в. д.'
   citation.textContent=caption
   map.flyTo(x,y,Math.max(span,span*.65*main.clientWidth/main.clientHeight),480)
   overlay.replaceChildren()
   function ellipse(rx,ry,stroke,width,fill='none'){
    const shape=document.createElementNS(ns,'ellipse')
    for(const [k,v] of Object.entries({cx:x,cy:y,rx,ry,stroke,fill,'stroke-width':width,'vector-effect':'non-scaling-stroke'}))shape.setAttribute(k,v)
    overlay.append(shape)
   }
   if(km)ellipse(km*1900/23/111.32/Math.cos(q.lat*Math.PI/180),km*98.499576/110.87,'#802c17',1.8,'#d694332d')
   ellipse(1,1,'#fff6d8',1.8,'#842509')
   ellipse(1,1,'#fff6d8',5)
   ellipse(1,1,'#922b12',2.4)
   resizeLocator()
  }
  function resizeLocator(){
   const m=camera.getScreenCTM()
   if(!m?.a||tray.hidden)return
   const dot=[...overlay.children].at(-3)
   if(dot){dot.setAttribute("rx",3/m.a);dot.setAttribute("ry",3/m.a)}
   for(const el of [...overlay.children].slice(-2)){
    el.setAttribute('rx',16/m.a);el.setAttribute('ry',16/m.a)
   }
  }
  new MutationObserver(resizeLocator).observe(camera,{attributes:true,attributeFilter:['viewBox']})
  new ResizeObserver(resizeLocator).observe(main)
  const versions=document.querySelector('#versions')
  let comparisonOpener=sites
  function compare(id,opener){
   if(opener)comparisonOpener=opener
   endJourney();closeDossier()
   if(main.dataset.activeStory!=='main')map.setStory('main')
   tray.hidden=false
   target.value=id
   const p=alternatives.find(p=>p.id===id)
   reading.replaceChildren()
   p.readings.forEach((q,i)=>reading.add(new Option((i+1)+' · '+displayReading(q),String(i))))
   drawReading()
   if(opener)target.focus({preventScroll:true})
  }
  function leaveComparison(){if(!tray.hidden&&area.selectedIndex===5)area.selectedIndex=0;tray.hidden=true;overlay.replaceChildren()}
  versions.onclick=()=>compare('ur',versions)
  target.onchange=()=>compare(target.value)
  reading.onchange=drawReading
  document.querySelector('#leave').onclick=()=>{
   leaveComparison();area.selectedIndex=0;area.onchange()
   const opener=comparisonOpener.getClientRects().length?comparisonOpener:sites
   opener.focus({preventScroll:true})
  }
  area.addEventListener('change',leaveComparison)
  sites.addEventListener('input',leaveComparison)
  main.addEventListener('click',e=>{if(e.target.closest('.me-story-chip,[data-zoom=reset],[data-place-id]'))leaveComparison()},true)
  const profiles=study.profiles
  // profile
  const cross=document.querySelector('#cross')
  const from=cross.querySelector('#from'),to=cross.querySelector('#to')
  const trace=cross.querySelector('svg'),slider=cross.querySelector('input')
  for(const p of data.places.filter(p=>p.renderSinglePoint!==false)){
   for(const el of [from,to])el.add(new Option(p.name,p.id))
  }
  from.value='ur';to.value='harran'
  const fmt=n=>n.toLocaleString('ru-RU',{maximumFractionDigits:1})
  function draw(){
   if(to.value===from.value)return
   const pair=profiles[from.value+'|'+to.value]
   const [km,list]=pair||profiles[to.value+'|'+from.value]
   const h=pair?list:list.slice().reverse()
   const valid=h.filter(Number.isFinite)
   const lo=Math.floor(Math.min(0,...valid)/100)*100
   const hi=Math.max(100,Math.ceil(Math.max(0,...valid)/100)*100)
   const w=trace.clientWidth,height=trace.clientHeight
   if(w<=53||height<84)return
   const top=24,bottom=height-(height<150?25:41),plotHeight=bottom-top
   trace.setAttribute('viewBox','0 0 '+w+' '+height)
   const x=i=>43+i*(w-53)/256,y=n=>bottom-(n-lo)/(hi-lo)*plotHeight
   let lines='',fill='',water=''
   for(let i=0;i<257;i++){
     if(h[i]==="missing")continue
     if(h[i]===null){water+='<rect x="'+x(i)+'" y="24" width="'+((w-53)/256+.25)+'" height="'+plotHeight+'" fill="#cae3e7"/>';continue}
     const start=!Number.isFinite(h[i-1])
     const p=x(i).toFixed(2)+','+y(h[i]).toFixed(2)
     lines+=(start?'M':'L')+p
     fill+=(start?'M'+x(i)+','+bottom:'')+'L'+p+(!Number.isFinite(h[i+1])?'L'+x(i)+','+bottom+'Z':'')
   }
   const marks=[0,1,2].map(j=>{const z=lo+j*(hi-lo)/2
   return '<path stroke="#babab0" stroke-dasharray="3 4" d="M43 '+y(z)+'H'+w+'"/><text x="35" y="'+(y(z)+4)+'" text-anchor="end">'+z+'</text>'
   }).join('')
   trace.innerHTML='<g font-family="Arial" font-size="12" fill="#344c49">'+water+marks+'<text x="6" y="12">м</text><text x="43" y="'+(bottom+(height<150?19:23))+'">0</text><text x="'+(w-5)+'" text-anchor="end" y="'+(bottom+(height<150?19:23))+'">'+fmt(km)+' км</text><path d="'+fill+'" fill="#d2a257" fill-opacity=".52"/><path d="'+lines+'" fill="none" stroke="#996129" stroke-width="1.7"/><path id="cursor" stroke="#114c51" stroke-width="1.6"/></g>'
   cross.querySelector('h3').textContent=fmt(km)+' км по геодезической линии'
   slider.oninput=()=>{
    const i=+slider.value
    trace.querySelector('#cursor').setAttribute('d','M'+x(i)+' 19V'+(bottom+3))
    const txt=fmt(km*i/256)+' км от начала · '+(h[i]==='missing'?'нет данных':h[i]===null?'водоём':'высота ≈ '+h[i]+' м')
    cross.querySelector('output').textContent=txt;slider.setAttribute('aria-valuetext',txt)
   }
   slider.oninput()
  }
  for(const el of [from,to])el.onchange=()=>{
   const other=el===from?to:from
   if(other.value===el.value)other.selectedIndex=(el.selectedIndex+1)%el.options.length
   draw()
  }
  cross.querySelector('#swap').onclick=()=>{const v=from.value;from.value=to.value;to.value=v;slider.value=256-slider.value;draw()}
  document.querySelector('#profile').onclick=()=>{cross.showModal();draw()}
  new ResizeObserver(()=>{if(cross.open)draw()}).observe(trace)
  // duet
  {
   const sections=study.sections
   const launch=document.createElement('button')
   launch.id='twoSites';launch.textContent='Две версии'
   citation.before(launch)
   const sheet=document.createElement('dialog')
   sheet.id='duet';sheet.setAttribute('aria-labelledby','duetTitle')
   sheet.innerHTML=`<header><div><small>СОВРЕМЕННЫЙ РЕЛЬЕФ　 /　 СЕВЕР ↑</small><h2 id="duetTitle"></h2></div><button data-close type="button" aria-label="Закрыть сравнение версий">×</button></header>
   <div class="duetBody"><div class="terrain"><svg role="img" aria-label="Два ориентира и геодезическое сечение"><image width="1900" height="1430" preserveAspectRatio="none"/><image id="fine" preserveAspectRatio="none"/><g id="linework"></g></svg></div>
   <div class="samples"><div class="choices"><label><b>А</b><select aria-label="Первая версия"></select><span class="fullChoice" aria-hidden="true"></span><small></small></label><label><b>Б</b><select aria-label="Вторая версия"></select><span class="fullChoice" aria-hidden="true"></span><small></small></label></div>
   <div class="distance"></div><small>Между ориентирами по геодезической линии</small>
   <svg id="altitude" role="img" aria-label="Профиль высот между версиями"></svg>
   <input aria-label="Положение на сечении" type="range" min="0" max="256" value="128"><output></output>
   <p id="precision"></p><p>Линия измеряет расстояние между ориентирами. Древняя дорога неизвестна. Север вверху. Высоты современные, вертикальный масштаб увеличен.</p>
   <details><summary>Источники и точность профиля</summary><div></div></details></div></div>`
   document.body.append(sheet)
   const el=s=>sheet.querySelector(s)
   const [a,b]=sheet.querySelectorAll('select'),terrain=el('.terrain>svg'),chart=el('#altitude'),range=el('input')
   const signs=['А','Б'],paints=['#8c361e','#07566a']
   let place
   function plot(){
    if(!sheet.open||!place)return
    const i=a.selectedIndex,j=b.selectedIndex,ids=[i,j]
    const [km,h0,line0]=sections[place.id+':'+Math.min(i,j)+':'+Math.max(i,j)]
    const h=i<j?h0:[...h0].reverse(),line=i<j?line0:[...line0].reverse()
    const w=terrain.clientWidth,H=terrain.clientHeight
    if(!w||!H)return
    const x=line.map(p=>p[0]),y=line.map(p=>p[1])
    const ends=ids.map((k,n)=>{
     const q=place.readings[k],r=(q.accuracyMeters||0)/1000,[X,Y]=line[n*256]
     const rx=r*1900/23/111.32/Math.cos(q.lat*Math.PI/180),ry=r*98.499576/110.87
     x.push(X-rx,X+rx);y.push(Y-ry,Y+ry)
     const status=words[q.status]+(r?' · ±'+fmt(r)+' км':' · '+unknownAccuracy(q))
     const control=[a,b][n]
     control.nextElementSibling.textContent=displayReading(q)
     control.parentElement.querySelector('small').textContent=status
     return {X,Y,rx,ry,q}
    })
    const radii=ends.map(({q})=>q.accuracyMeters/1000)
    const inside=radii.findIndex(r=>r>=km)
    const warning=el('#precision')
    warning.dataset.inside=String(inside>=0)
    warning.textContent=inside>=0?
     'Ориентир '+signs[1-inside]+' лежит в пределах погрешности '+signs[inside]+'. Это не доказывает тождество мест.':
     radii.every(Number.isFinite)?'Указанные области погрешности '+(radii[0]+radii[1]>=km?'пересекаются.':'не пересекаются.'):'Данных о погрешности недостаточно, чтобы определить пересечение областей.'
    const span=v=>Math.max(...v)-Math.min(...v),mid=v=>(Math.max(...v)+Math.min(...v))/2
    const scale=Math.min((w-82)/span(x),(H-82)/span(y),58)
    const W=w/scale,V=H/scale,edge=(u,d,max)=>d>max?(max-d)/2:Math.min(max-d,Math.max(0,mid(u)-d/2))
    terrain.setAttribute('viewBox',[edge(x,W,1900),edge(y,V,1430),W,V].join(' '))
    const points=line.map(q=>q.join(',')).join(' ')
    let art=ends.map(({X,Y,rx,ry},n)=>rx?`<ellipse cx="${X}" cy="${Y}" rx="${rx}" ry="${ry}" fill="${paints[n]}" fill-opacity=".12" stroke="#fff3cd" stroke-width="${1.5/scale}" stroke-dasharray="${5/scale} ${3/scale}"/>`:'').join('')
    art+=`<polyline points="${points}" fill="none" stroke="#112f3e" stroke-width="${4/scale}"/><polyline points="${points}" fill="none" stroke="#ffe0a2" stroke-width="${2/scale}"/>`
    const dx=x[256]-x[0],dy=y[256]-y[0]
    const close=Math.hypot(dx,dy)*scale<48
    const horizontal=Math.abs(dx)>=Math.abs(dy)
    ends.forEach(({X,Y},n)=>{
     const delta=close?(n?20:-20):0
     const lx=horizontal?delta*(Math.sign(dx)||1):0,ly=horizontal?0:delta*Math.sign(dy)
     art+=`<g transform="translate(${X} ${Y}) scale(${1/scale})"><path d="M0 0L${lx} ${ly}" stroke="#fff8d8" stroke-width="2"/><circle r="3" fill="#fff"/><circle class="endpoint" cx="${lx}" cy="${ly}" r="16" stroke="#fff3cc" stroke-width="2" fill="${paints[n]}"/><text x="${lx}" y="${ly+6}" fill="white" text-anchor="middle" font-family="alegreya" font-size="18" font-weight="700">${signs[n]}</text></g>`
    })
    el('#linework').innerHTML=art+`<circle id="probe" r="${5/scale}" fill="#f3b74e" stroke="#132d36" stroke-width="${2/scale}"/>`
    el('.distance').textContent=fmt(km)+' км'
    const width=chart.clientWidth,valid=h.filter(Number.isFinite),min=Math.floor(Math.min(0,...valid)/100)*100,max=Math.max(100,Math.ceil(Math.max(0,...valid)/100)*100)
    const X=k=>10+(width-20)*k/256,Y=z=>103-(z-min)/(max-min)*80
    chart.setAttribute('preserveAspectRatio','none');chart.setAttribute('viewBox','0 0 '+width+' 115')
    let land='',water=''
    h.forEach((v,k)=>{
     if(v===null)water+=`<rect x="${X(k)}" y="23" width="${(width-20)/256+.4}" height="80" fill="#88c6cc"/>`
     if(!Number.isFinite(v))return
     land+=(!Number.isFinite(h[k-1])?'M'+X(k)+' 103':'')+'L'+X(k)+' '+Y(v)+(!Number.isFinite(h[k+1])?'L'+X(k)+' 103Z':'')
    })
    chart.innerHTML=`<defs><linearGradient id="earth" x2="0" y2="1"><stop stop-color="#b87338"/><stop offset="1" stop-color="#edce8f"/></linearGradient></defs>${water}<path d="${land}" fill="url(#earth)" stroke="#94532b"/><path d="M10 ${Y(0)}H${width-10}" stroke="#154858" stroke-dasharray="3 4"/><text x="10" y="14">А</text><text x="${width-10}" text-anchor="end" y="14">Б</text><text x="${width/2}" text-anchor="middle" y="14">${min} … ${max} м</text><path id="bar" stroke="#132d36" stroke-width="2"/>`
    range.oninput=()=>{
     const k=+range.value,[cx,cy]=line[k]
     el('#probe').setAttribute('cx',cx);el('#probe').setAttribute('cy',cy)
     el('#bar').setAttribute('d','M'+X(k)+' 18V112')
     const text=fmt(km*k/256)+' км от А　·　'+(h[k]===null?'водоём':h[k]==='missing'?'нет данных':'≈ '+h[k]+' м')
     el('output').textContent=text;range.setAttribute('aria-valuetext',text)
    }
    range.oninput()
    const method=document.createElement('p')
    method.textContent='Шаг профиля ≈ '+fmt(km*1000/256)+' м. Для 257 отсчётов используется интерполяция. Ячейка сетки около 1 км на общей карте и 255 м в районе Ханаана. Шаг не определяет точность измерений. По мелким перепадам выбирать локализацию нельзя.'
    el('details div').replaceChildren(method,...ends.map(({q},n)=>{
     const p=document.createElement('p');p.textContent=signs[n]+' · '+displayReading(q)+' ('+q.label+') · '+words[q.status]+(q.accuracyMeters?' ±'+fmt(q.accuracyMeters/1000)+' км':' · '+unknownAccuracy(q))+' — '+q.sources.map(s=>s.ref+' · уровень '+s.level).join(', ');return p
    }))
   }
   chart.onclick=e=>{
    const box=chart.getBoundingClientRect()
    range.value=Math.round(256*(e.clientX-box.left-10)/(box.width-20))
    range.oninput()
   }
   for(const s of [a,b])s.onchange=()=>{
    const other=s===a?b:a
    if(s.value===other.value)other.selectedIndex=(s.selectedIndex+1)%s.length
    range.value=128;plot()
   }
   launch.onclick=()=>{
    place=alternatives.find(p=>p.id===target.value)
    el('h2').textContent=place.name
    for(const s of [a,b])s.replaceChildren(...place.readings.map((q,k)=>new Option(displayReading(q),k)))
    a.selectedIndex=reading.selectedIndex;b.selectedIndex=a.selectedIndex===0?1:0
    el('image').setAttribute('href',images[chosen])
    const detailImage=el('#fine')
    for(const k of ['x','y','width','height','href'])detailImage.setAttribute(k,document.querySelector('#detailDem').getAttribute(k))
    range.value=128;el('details').open=false
    sheet.showModal();sheet.scrollTop=0;plot()
   }
   new ResizeObserver(plot).observe(terrain)
  }
  document.querySelectorAll('dialog [data-close]').forEach(button=>{
   button.addEventListener('click',()=>button.closest('dialog').close())
  })
  // margins
  // Coordinates in each uncropped facsimile at a reference width of 1600.
  // left, baseline centre, width. Transcriptions omit cantillation and vowels.
  const concordance={
   '006b':[
   ['babylon','Вавилон','11:9','בבל',1209,644,60,'Название города в рассказе о смешении языков.'],
   ['ur','Ур','11:31','מאור',424,1121,80,'«Из Ура». На карте показана южная версия локализации.'],
   ['harran','Харран','11:31','חרן',265,1161,47,'Семья Фарры останавливается в Харране.']],
   '007a':[
   ['harran','Харран','12:4','מחרן',1058,688,62,'«Из Харрана». Предлог соединён с названием города.'],
   ['shechem','Сихем','12:6','שכם',1226,996,73,'Аврам проходит по земле Ханаана до Сихема.'],
   ['bethel','Бет-Эль','12:8','בית אל',1113,1267,90,'Шатёр стоит между Бет-Элем на западе и Гаем на востоке.'],
   ['egypt','Египет','12:10','מצרימה',746,447,132,'«В Египет». В стихе указана страна, конкретный город не назван.']],
   '007b':[
   ['sodom','Содом','13:12','סדם',1213,804,67,'Лот ставит шатры до Содома. Местоположение города спорно.'],
   ['hebron','Хеврон','13:18','בחברון',705,720,122,'«В Хевроне». Здесь в рассказе упомянута дубрава Мамре.']],
   '008a':[
   ['dan','Дан','14:14','דן',1286,697,34,'Аврам преследует захватчиков до Дана.'],
   ['damascus','Дамаск','14:15','לדמשק',1261,810,104,'Дамаск служит ориентиром для Ховы. Вход Аврама в город здесь не описан.']],
   '009b':[
   ['hebron','Мамре','18:6','אברהם',1017,779,102,'Имя Авраама в сцене угощения. Место действия названо в Быт. 18:1 на предыдущем листе.']]
  }
  function mountMargins(root,places,terrain,locate,go){
   const box=root.querySelector('#passages')
   const picture=root.querySelector('#glass img')
   const mark=root.querySelector('#wordMark')
   const glass=root.querySelector('#glass')
   let active=null
   function position(){
    if(!active||!picture.naturalWidth)return
    const [, , , ,x,y,w]=active,scale=picture.width/1600
    mark.style.cssText='left:'+x*scale+'px;top:'+(y-20)*scale+'px;width:'+w*scale+'px;height:'+40*scale+'px'
   }
   function center(){
    if(!active)return
    position()
    glass.scrollTo(mark.offsetLeft+mark.offsetWidth/2-glass.clientWidth/2,mark.offsetTop+mark.offsetHeight/2-glass.clientHeight/2)
   }
   new ResizeObserver(position).observe(picture)
   function mapButton(id,label){
    const p=places.get(id)
    const button=document.createElement('button')
    button.className='folioMap'
    button.onclick=()=>go(id,active)
    const point=Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.renderSinglePoint!==false
    const g=document.createElementNS('http://www.w3.org/2000/svg','svg')
    g.setAttribute('viewBox','0 0 1900 1430')
    g.setAttribute('aria-hidden','true')
    g.innerHTML='<image width="1900" height="1430" preserveAspectRatio="none"/>'+
     (point?'<circle cx="'+p.x+'" cy="'+p.y+'" r="60" fill="#fdbe5538" stroke="#ffe0a2" stroke-width="9"/><circle cx="'+p.x+'" cy="'+p.y+'" r="24" fill="#ffe5a7" stroke="#462512" stroke-width="8"/>':'<text x="192" y="1155" font-size="152" fill="#fff2ca">Египет</text>')
    g.firstChild.setAttribute('href',terrain)
    const title=document.createElement('span')
    title.textContent=label||p.name
    const hint=document.createElement('small')
    hint.textContent=(id==='sodom'||id==='ur'?'Версия · ':point?'':'Область · ')+'К досье →'
    title.append(hint);button.append(g,title)
    return button
   }
   function clear(){active=null;mark.hidden=true}
   function render(row,initial){
    clear();box.replaceChildren()
    const key=row.file.split('/').pop().split('.')[0],passages=concordance[key]
    if(!passages){box.append(mapButton(row.places[0]));return}
    const head=document.createElement('label')
    head.textContent='Найти в рукописи'
    const controls=document.createElement('span');controls.className='words'
    const details=document.createElement('aside')
    box.append(head,controls,details)
    for(const entry of passages){
     const [id,name,ref,word,x,y,w,description]=entry
     const button=document.createElement('button')
     button.textContent=name;button.setAttribute('aria-pressed','false')
     controls.append(button)
     button.onclick=()=>{
      active=entry
      for(const node of controls.children)node.setAttribute('aria-pressed',String(node===button))
      mark.hidden=false
      details.innerHTML='<b dir="rtl" lang="he">'+word+'</b>　Быт. '+ref+'<br>'+description
      details.append(mapButton(id,name))
      locate(center)
      if(root.clientWidth<900){const panel=box.closest('article');panel.scrollTop+=box.getBoundingClientRect().top-panel.getBoundingClientRect().top-10}
     }
    }
    if(initial)controls.children[passages.indexOf(initial)]?.click()
   }
   return {render,clear,center}
  }
  // folio
  // Standalone, stacked above either a place dossier or the museum.
  function createAlbum(places,terrain,openDossier){
   const rows=study.rows
   const root=document.createElement('dialog')
   root.id='folio'
   root.setAttribute('aria-labelledby','folioName')
   root.innerHTML=`<header><span>GB ATLAS　 /　 <b>Собрание</b></span><output></output><button id="enlarge" aria-label="Скрыть подпись" aria-pressed="false">⤢</button><button aria-label="Закрыть просмотр">×</button></header>
   <section><div id="lightTable"><div id="glass" tabindex="0" aria-label="Изображение. Двойной щелчок для увеличения"><span id="sheet"><img draggable="false"><i id="wordMark" hidden></i></span></div>
   <div id="lens"><button aria-label="Уменьшить">−</button><button aria-label="Вписать целиком">Целиком</button><button aria-label="Увеличить">+</button></div></div>
   <article tabindex="0" aria-live="polite"><small></small><h2 id="folioName"></h2><strong></strong><section id="passages"></section><p></p><div></div><footer></footer>
   <a target="_blank" rel="noopener noreferrer">Каталог ↗</a>　<a target="_blank" rel="noopener noreferrer">Оригинал ↗</a></article></section>
   <div id="film"><button aria-label="Назад">‹</button><div></div><button aria-label="Вперёд">›</button></div>`
   document.body.append(root)
   const q=s=>root.querySelector(s),glass=q('#glass'),img=q('img'),rail=q('#film div'),levels=[1,1.6,2.5,4,6]
   let current=0,z=0,drag
   const [less,reset,more]=root.querySelectorAll('#lens button')
   function zoom(to,x=glass.clientWidth/2,y=glass.clientHeight/2){
    const u=(glass.scrollLeft+x)/glass.scrollWidth,v=(glass.scrollTop+y)/glass.scrollHeight
    z=Math.max(0,Math.min(levels.length-1,to))
    const k=levels[z],w=glass.clientWidth,h=glass.clientHeight
    const factor=Math.min(w/img.naturalWidth,h/img.naturalHeight)*k
    img.style.width=(img.naturalWidth*factor||w)+'px';img.style.height=(img.naturalHeight*factor||h)+'px'
    glass.scrollTo(u*glass.scrollWidth-x,v*glass.scrollHeight-y)
    glass.classList.toggle('magnified',!!z);less.disabled=!z;more.disabled=z===levels.length-1
    reset.textContent=z?k+'×':'Целиком'
   }
   less.onclick=()=>zoom(z-1);more.onclick=()=>zoom(z+1);reset.onclick=()=>{zoom(0);margins.render(rows[current])}
   glass.ondblclick=e=>{const r=glass.getBoundingClientRect();zoom(z?0:2,e.clientX-r.left,e.clientY-r.top)}
   glass.onpointerdown=e=>{
    if(!z||e.pointerType==='touch'||e.button)return
    glass.setPointerCapture(e.pointerId);drag=[glass.scrollLeft+e.clientX,glass.scrollTop+e.clientY]
   }
   glass.onpointermove=e=>{if(drag)glass.scrollTo(drag[0]-e.clientX,drag[1]-e.clientY)}
   glass.onlostpointercapture=()=>drag=null
   new ResizeObserver(()=>{if(root.open){zoom(z);margins.center()}}).observe(glass)
   const margins=mountMargins(root,places,terrain,center=>{
    const k=levels.findIndex(level=>level*Math.min(glass.clientWidth,glass.clientHeight*img.naturalWidth/img.naturalHeight)>=1800)
    zoom(k<0?levels.length-1:k)
    center()
   },(id,entry)=>{
    const page=current
    root.close()
    openDossier(id,()=>display(page,entry))
   })
   function display(i,entry=null){
    current=(i+rows.length)%rows.length
    const item=rows[current]
    if(!root.open)root.showModal()
    q('output').textContent=String(current+1).padStart(2,'0')+'  /  '+rows.length
    img.alt=item.title;img.onload=()=>{
     if(!entry&&!q("#wordMark").hidden)return
     zoom(0)
     if(entry&&root.open&&rows[current]===item)margins.render(item,entry)
    };
    img.onerror=()=>{img.alt='Снимок не загрузился. Воспользуйтесь ссылкой «Оригинал» под описанием.'}
    img.src=item.src;zoom(0)
    margins.render(item)
    q('small').textContent=item.place+'　/　'+item.kind
    root.setAttribute('aria-label',item.title);q('h2').textContent=item.title;q('strong').textContent=item.date;q('p').textContent=item.note
    q('article div').textContent=item.kind.includes('кодекс')?'Место связано с текстом. Рукопись создана значительно позже описанных событий.':item.kind.includes('Искусство')?'Художественное прочтение библейского сюжета.':'Исторический контекст. Связь предмета с Авраамом не установлена.'
    q('footer').textContent=item.credit;q('a').href=item.url;q('a:last-child').href=item.raw
    q('article').scrollTop=0
    Array.from(rail.children).forEach((b,n)=>b.setAttribute('aria-pressed',String(n===current)))
    const b=rail.children[current]
    rail.scrollLeft=b.offsetLeft+(b.clientWidth-rail.clientWidth)/2
   }
   const enlarge=q('#enlarge')
   function expand(active){
    root.classList.toggle('viewOnly',active)
    enlarge.setAttribute('aria-pressed',String(active))
    enlarge.setAttribute('aria-label',active?'Вернуть подпись':'Скрыть подпись')
    enlarge.textContent=active?'⤡':'⤢'
   }
   enlarge.onclick=()=>expand(!root.classList.contains('viewOnly'))
   root.onclose=()=>expand(false)
   q('header button:last-child').onclick=()=>root.close()
   q('#film button').onclick=()=>display(current-1);q('#film button:last-child').onclick=()=>display(current+1)
   root.onkeydown=e=>{
    e.stopPropagation()
    if(e.target!==glass||!z){
     if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();display(current+(e.key==='ArrowRight'?1:-1))}
    }
    if(e.key==='f'||e.key==='а')enlarge.click()
    if(e.key==='+'||e.key==='=')zoom(z+1)
    if(e.key==='-')zoom(z-1)
   }
   function tile(i,label){
    const b=document.createElement('button');b.type='button';b.title=rows[i].title
    b.setAttribute('aria-label',label||b.title)
    const picture=new Image();picture.alt='';picture.src=label?.startsWith("Собрание")?rows[i].src:rows[i].thumb;b.append(picture)
    b.onclick=()=>display(i)
    return b
   }
   rows.forEach((_,i)=>rail.append(tile(i)))
   return function insert(target,id){
    const strip=document.createElement('div');strip.className='photographs'
    if(!id){
     const b=tile(0,'Собрание · '+rows.length+' изображений')
     b.insertAdjacentHTML('beforeend','<span>Собрание<small>Папирусы, рукописи и находки　·　'+rows.length+'　→</small></span>')
     b.id='originals';strip.append(b)
    }else{
     rows.forEach((r,i)=>{if(r.places.includes(id))strip.append(tile(i,'Рассмотреть · '+r.title))})
     if(!strip.children.length)return
     strip.insertAdjacentHTML('afterbegin','<span>Рассмотреть</span>')
    }
    target.prepend(strip)
   }
  }
  // library

  function readingRoom(pane,id,openPlace){
   const topics={ur:'Ур',harran:'Харран',carchemish:'Каркемиш',mari:'Мари',shechem:'Сихем',bethel:'Вефиль',hebron:'Хеврон и Мамре',sodom:'Содом',hammam:'Талл эль-Хаммам',beersheba:'Беэр-Шева',gerar:'Герар',shur:'Сур',dan:'Дан',salem:'Мория'}
   const ranks={'primary-excavation':'Раскопки','peer-reviewed':'Научная публикация','yec-analysis':'Богословская интерпретация','institutional-synthesis':'Обзор учреждения','scholarly-reference':'Научная справка','official-collection':'Музейная коллекция','institutional-directory':'Каталог','visual-archive':'Фотоархив','institutional-notice':'Сообщение учреждения','retraction-record':'Уведомление об отзыве статьи'}
   const states={'project-interpretation':'Хронологическая модель GB','accepted-context':'Исторический контекст',candidate:'Гипотеза','primary-identification':'Основная локализация','methodological-guardrail':'Границы доказательств',rejected:'Исключено из доказательств'}
   const aliases={hebron:['hebron','mamre'],salem:['moriah']}
   pane.innerHTML='<h2 id="galleryTitle" tabindex="-1">Архив исследований</h2><div id="archive"><select aria-label="Место исследования"></select> <button id="openSite">Досье места</button><section aria-live="polite"></section></div>'
   const select=pane.querySelector('select'),box=pane.querySelector('section'),go=pane.querySelector('#openSite')
   select.add(new Option('Все места','all'))
   for(const [key,name] of Object.entries(topics))if([...corpus.claims,...corpus.rows].some(s=>s.places.some(p=>(aliases[key]||[key]).includes(p))))select.add(new Option(name,key))
   select.value=topics[id]?id:'all'
   function add(parent,type,text){
    const n=document.createElement(type);n.textContent=text;parent.append(n);return n
   }
   function render(){
    const key=select.value,all=key==='all'
    const matches=r=>all||r.places.some(p=>(aliases[key]||[key]).includes(p))
    const claims=corpus.claims.filter(matches)
    const refs=new Set(claims.flatMap(c=>[...c.evidenceSources,...c.interpretationSources]))
    const rows=corpus.rows.filter(s=>matches(s)||refs.has(s.id))
    go.hidden=!data.places.some(p=>p.id===key)
    go.onclick=()=>openPlace(key)
    box.replaceChildren()
    add(box,'p','Материалы GB · '+'источников — '+rows.length+' · тезисов — '+claims.length+'. Ссылки открываются в браузере.')
    if(!all){
     const note=add(box,'div','')
     note.className='scopeNote'
     if(!claims.length)add(note,'p','Для этого места в архиве пока нет отдельного проверенного тезиса. Ссылки ниже отражают разные точки зрения.')
     if(key==='sodom'||key==='hammam'){
      add(note,'p','Местонахождение Содома обсуждается. Отзыв статьи о воздушном взрыве касается механизма разрушения. Он не определяет, где находился город.')
      const related=add(note,'button',key==='sodom'?'Талл эль-Хаммам и отзыв статьи →':'Вернуться к Содому')
      related.onclick=()=>{select.value=key==='sodom'?'hammam':'sodom';render();select.focus()}
     }
     if(key==='bethel')add(note,'p','Тезис об отождествлении Вефиля с Бейтином требует дополнительной проверки. Географические версии доступны для сравнения.')
     const general=add(note,'details','')
     add(general,'summary','Общая хронология атласа')
     for(const c of corpus.claims.filter(c=>!c.places.length)){
      add(general,'p',c.statement);add(general,'p',c.limitations)
      for(const id of c.interpretationSources)source(general,corpus.rows.find(s=>s.id===id))
     }
    }
    function source(parent,s){
     const el=add(parent,'div','')
     el.className='source';el.dataset.source=s.id
     const status=s.evidenceUse==='negative'?'Уведомление об отзыве статьи':s.evidenceUse==='interpretation'?'Интерпретация':ranks[s.tier]
     add(el,'small',[status,s.organization,s.year].filter(Boolean).join(' · '))
     const link=add(el,'a',s.title+' ↗')
     link.href=s.url;link.target='_blank';link.rel='noopener noreferrer'
    }
    for(const c of claims){
     const block=add(box,'article','');block.dataset.claim=c.claimId
     add(block,'small',states[c.status]);add(block,'p',c.statement);add(block,'p',c.limitations).className='limits'
     const refs=add(block,'details','')
     add(refs,'summary','Основания и интерпретации')
     for(const id of new Set([...c.evidenceSources,...c.interpretationSources]))source(refs,corpus.rows.find(s=>s.id===id))
    }
    const list=add(box,'details','');list.open=!claims.length
    add(list,'summary','Библиография · '+rows.length)
    rows.forEach(s=>source(list,s))
   }
   select.onchange=render;render()
  }
  // museum
  function mountCollection({main,camera,items,places,openPlace,fly,menu,map,tray,area,sites,artwork}){
   const get=id=>document.getElementById(id)
   const index=new Map(places.map(p=>[p.id,p]))
   const dialog=document.createElement('dialog')
   dialog.id='collection';dialog.setAttribute('aria-labelledby','galleryTitle')
   dialog.innerHTML='<header><button id="shelf">‹ Все сюжеты</button><button id="dismiss" aria-label="Закрыть музей">×</button></header><div id="readingPane"></div>'
   document.body.append(dialog)
   const pane=get('readingPane')
   let bookmark=null
   const photos=createAlbum(index,images[7],(id,back)=>{
    bookmark={id,back}
    if(dialog.open)dialog.close()
    restore.hidden=true
    setClean(false)
    revealLayers(id)
    openPlace(id)
   })
   const keys=[...new Set(items.map(x=>x.group))]
   const enabled=new Set(keys)
   const layer=document.createElement('div')
   layer.id='illuminations';main.append(layer)
   const stroke=document.createElementNS('http://www.w3.org/2000/svg','svg')
   stroke.setAttribute('aria-hidden','true');layer.append(stroke)
   let illustrations=true,clean=false,selected=null,frame,settle
   const restore=document.createElement('button')
   restore.id='restoreFrame';restore.textContent='‹ Прежний вид';restore.hidden=true
   restore.setAttribute('data-map-reserve','')
   main.append(restore)
   function remember(i){
    const {x,y,width,height}=camera.viewBox.baseVal
    const step=current,alt=tray.hidden?null:[target.value,reading.selectedIndex]
    const layers=map.layers,groups=[...enabled],wasIllustrated=illustrations
    const story=main.dataset.activeStory,region=area.selectedIndex,previous=selected
    const full=region===0&&story==="main"&&step<0&&!alt&&Math.abs(width-Math.max(1900,1430*main.clientWidth/main.clientHeight))<1
    restore.hidden=false
    restore.onclick=()=>{
     restore.hidden=true
     closeDossier()
     if(story&&story!==main.dataset.activeStory)map.setStory(story)
     enabled.clear();groups.forEach(k=>enabled.add(k));setIllustrations(wasIllustrated)
     if(step>=0)travel(step)
     else if(alt){compare(alt[0]);reading.selectedIndex=alt[1];drawReading()}
     for(const [key,value] of Object.entries(layers))if(map.layers[key]!==value)map.setLayerEnabled(key,value,false)
     selected=previous;area.selectedIndex=region
     if(full)map.flyTo(950,715,Math.max(1900,1430*main.clientWidth/main.clientHeight),0)
     else map.flyTo(x+width/2,y+height/2,width,0)
     inspect(i);get('reveal').focus();schedule()
    }
   }
   for(const el of [area,sites,get('begin'),get('steps'),get('chapters'),get('versions'),get('finder')]){
    el.addEventListener(el.tagName==='SELECT'?'change':'click',()=>{restore.hidden=true})
   }
   // Clip the whole segment against both slabs of a padded rectangular obstacle.
   function intersects([[x,y],[u,v]],box){
    let lo=0,hi=1
    for(const [a,d,min,max] of [[x,u-x,box.l-1,box.r+1],[y,v-y,box.t-1,box.b+1]]){
     if(Math.abs(d)<1e-8){if(a<min||a>max)return false;continue}
     const l=(min-a)/d,r=(max-a)/d
     lo=Math.max(lo,Math.min(l,r));hi=Math.min(hi,Math.max(l,r))
     if(lo>hi)return false
    }
    return true
   }
   const note=document.createElement('button')
   note.id='fieldNote';note.hidden=true;layer.append(note)
   function caption(i,r,w,h,obstacles,leaders,avoid){
    const it=items[i]
    if(note.dataset.place!==it.id){
     note.dataset.place=it.id
     note.innerHTML=it.title+'<span>'+it.era+'</span><small>Описание и источник ›</small>'
     note.onclick=()=>inspect(i)
    }
    note.style.width=Math.min(240,w-20)+'px'
    note.hidden=false
    const W=note.offsetWidth,H=note.offsetHeight,x=(r.l+r.r-W)/2,y=(r.t+r.b-H)/2
    for(const [left,t] of [[x,r.b+6],[x,r.t-H-6],[r.r+7,y],[r.l-W-7,y]]){
     const l=Math.max(6,Math.min(w-W-6,left))
     const a={l,t,r:l+W,b:t+H}
     if(t<6||t+H>h-6||obstacles.some(b=>avoid(a,b))||leaders.some(s=>intersects(s,a)))continue
     note.style.left=l+'px';note.style.top=t+'px';obstacles.push(a)
     return
    }
    note.hidden=true
   }
   const glyphs=items.map((it,i)=>{
    const button=document.createElement('button')
    button.hidden=true;button.className='etch';button.dataset.site=it.id
    button.title=it.town+' · '+it.title
    button.setAttribute('aria-label',button.title)
    button.innerHTML=it.svg
    button.onclick=()=>inspect(i)
    layer.append(button)
    return button
   })
   function show(){
    if(!dialog.open)dialog.showModal()
    dialog.scrollTop=0;get('galleryTitle').focus({preventScroll:true})
   }
   function setIllustrations(value){
    illustrations=value
    main.classList.toggle("no-etchings",!value)
   }
   function setClean(value){
    if(value){leaveComparison();closeDossier();restore.hidden=true;selected=null}
    clean=value;main.classList.toggle('bare',clean);document.body.classList.toggle('bare-mode',clean)
    menu.textContent=clean?'Музей +':'Музей'
    menu.setAttribute('aria-label',clean?'Музей + · Вернуть подписи и иллюстрации':'Музей')
    layout()
   }
   function research(id){
    get('shelf').hidden=false
    readingRoom(pane,id,key=>{dialog.close();restore.hidden=true;setClean(false);openPlace(key)})
    show()
   }
   function shelf(){
    get('shelf').hidden=true
    pane.innerHTML='<h2 id="galleryTitle" tabindex="-1">Музей на карте</h2><p>Десять сюжетов разных эпох. Рисунки условны и показаны вне масштаба. В досье города рисунок открывает музейный очерк. Выключите миниатюры, чтобы оставить города и подписи.</p><div id="filters"></div><button id="archiveLink">Архив исследований　·　40 источников →</button><div id="cabinet"></div>'
    photos(pane)
    get('archiveLink').onclick=()=>research()
    const filters=get('filters')
    function choice(name,on,change){
     const b=document.createElement('button');b.textContent=name;b.setAttribute('aria-pressed',String(on))
     b.onclick=()=>{change();if(!dialog.open)return;shelf();[...get('filters').children].find(x=>x.textContent===name)?.focus()}
     filters.append(b)
    }
    choice('Только география',clean,()=>{setClean(!clean);dialog.close()})
    for(const key of keys)choice(key,!clean&&enabled.has(key),()=>{
     if(clean){enabled.clear();enabled.add(key)}
     else if(enabled.has(key))enabled.delete(key);else enabled.add(key)
     setClean(false)
    })
    choice('Миниатюры на карте',illustrations,()=>{
     setIllustrations(!illustrations)
     layout()
    })
    items.forEach((it,i)=>{
     const b=document.createElement('button')
     b.innerHTML=it.svg+'<span><small>'+it.town+'</small>'+it.title+'</span>'
     b.onclick=()=>inspect(i);get('cabinet').append(b)
    })
    show()
   }
   function inspect(i){
    const it=items[i]
    get('shelf').hidden=false
    pane.innerHTML='<div class="exhibit"><div class="plate">'+it.svg+'<small>Авторская иллюстрация · '+(i+1)+' / '+items.length+'</small></div><div><div class="rubric">'+it.group+'　/　'+it.town+'</div><h2 tabindex="-1" id="galleryTitle">'+it.title+'</h2><strong>'+it.era+'</strong><p>'+it.text+'</p><p class="limits">'+it.limit+'</p><p class="refs">'+it.ref+'<br><a target="_blank" rel="noopener noreferrer" href="'+it.url+'">'+it.author+' ↗</a></p></div></div><div class="museumActions"><button id="backward" aria-label="Предыдущий сюжет">‹</button><button id="reveal">На карте</button><button id="dossier">Досье</button><button id="forward" aria-label="Следующий сюжет">›</button></div>'
    if(corpus.rows.some(s=>s.places.includes(it.id))){
     const link=document.createElement('button');link.textContent='Исследования'
     link.onclick=()=>research(it.id);get('forward').before(link)
    }
    photos(pane.querySelector('.plate'),it.id)
    get('backward').onclick=()=>inspect((i+items.length-1)%items.length)
    get('forward').onclick=()=>inspect((i+1)%items.length)
    const marker=main.querySelector('#me-markers [data-place-id="'+it.id+'"]')
    if(marker?.dataset.meLayerHidden==='1')get('reveal').textContent='Включить слой и показать'
    get('reveal').onclick=()=>{remember(i);dialog.close();selected=it.id;setIllustrations(true);enabled.add(it.group);setClean(false);fly(index.get(it.id));revealLayers(it.id);schedule()}
    get('dossier').onclick=()=>{dialog.close();setClean(false);openPlace(it.id)}
    show()
   }
   menu.onclick=()=>clean?setClean(false):shelf()
   get('shelf').onclick=shelf;get('dismiss').onclick=()=>dialog.close()
   function revealLayers(id){
    const node=main.querySelector('#me-markers [data-place-id="'+id+'"]')
    if(!node||node.dataset.meLayerHidden!=='1')return
    const required=(node.dataset.layerAll||'').split(' ')
    const extra=(node.dataset.layerAny||'').split(' ').filter(Boolean)
    const off=k=>main.querySelector('.me-layers__row[data-layer-id="'+k+'"] [aria-pressed=false]')
    for(const k of required)if(off(k))map.setLayerEnabled(k,true,false)
    if(extra.length&&extra.every(off))map.setLayerEnabled(extra[0],true,false)
   }
   // The dossier owns the selected illustration while the canvas is inert.
   main.addEventListener('atlas:tab',({detail:{tab,id,content}})=>{
    if(tab!=='story'||clean)return
    photos(content,id)
    if(bookmark?.id===id){
     const link=document.createElement('button')
     link.className='toFolio';link.textContent='‹ Вернуться к изображению'
     link.onclick=bookmark.back
     content.prepend(link)
    }
    if(!illustrations)return
    const i=items.findIndex(it=>it.id===id&&enabled.has(it.group))
    if(i<0)return
    const it=items[i],button=document.createElement('button')
    button.type='button';button.className='cameo'
    button.innerHTML=it.svg+'<span><small>МУЗЕЙ　/　'+it.town+'</small>'+it.title+'</span><b aria-hidden="true">›</b>'
    button.onclick=()=>inspect(i)
    content.prepend(button)
   })
   const preferred={ur:[-1,1],babylon:[1,-1],mari:[-1,1],harran:[1,-1],shechem:[-1,0],dan:[-1,-1],beersheba:[-1,1],hebron:[1,1],kadesh:[-1,-1],gerar:[-1,-1]}
   let anchor=null,stopTimer
   const sizeAt=(zoom,small)=>Math.min(small?86:135,Math.max(34,(small?61:76)*Math.sqrt(zoom)))
   // Reproject the last solved frame during camera motion. Repack once at rest.
   function track(){
    if(!anchor||clean)return
    const m=camera.getScreenCTM(),box=main.getBoundingClientRect()
    if(!m?.a)return
    layer.dataset.moving='1'
    const k=m.a/anchor.a
    const tx=m.e-box.left-k*anchor.e,ty=m.f-box.top-k*anchor.f
    const ratio=sizeAt(m.a,box.width<600)/sizeAt(anchor.a,box.width<600)
    for(const part of anchor.parts){
     const {node,x,y,distance}=part
     const scale=part.zoom=Math.min(ratio,(box.width<600?96:132)/distance)
     node.style.transformOrigin='0 0'
     node.style.transform='translate('+(tx+x*(k-scale)+(scale-1)*parseFloat(node.style.left))+'px,'+(ty+y*(k-scale)+(scale-1)*parseFloat(node.style.top))+'px) scale('+scale+')'
    }
    for(let i=0;i<anchor.parts.length;i++){
     const {x,y,zoom:scale}=anchor.parts[i]
     const transform='matrix('+[scale,0,0,scale,tx+x*(k-scale),ty+y*(k-scale)].join(' ')+')'
     for(const j of [2*i,2*i+1])stroke.children[j]?.setAttribute('transform',transform)
    }
    if(document.activeElement!==note)note.style.visibility='hidden'
    clearTimeout(stopTimer);stopTimer=setTimeout(()=>{delete layer.dataset.moving;layout()},110)
   }
   function layout(){
    if(layer.dataset.moving)return
    stroke.style.visibility='';note.style.visibility=''

    const m=camera.getScreenCTM(),box=main.getBoundingClientRect()
    if(!m?.a)return
    const w=box.width,h=box.height,small=w<600,overview=m.a<.81
    anchor={a:m.a,e:m.e-box.left,f:m.f-box.top,parts:[]}
    const occupied=[],avoid=(a,b)=>a.l<b.r+3&&b.l<a.r+3&&a.t<b.b+3&&b.t<a.b+3
    const crosses=(u,v)=>{const a=u[0],b=u[1],c=v[0],d=v[1];const side=(p,q,r)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);return side(a,b,c)*side(a,b,d)<0&&side(c,d,a)*side(c,d,b)<0}
    const entries=[],leaders=[]
    if(illustrations&&!clean&&!main.querySelector('.me-panel--open')&&tray.hidden){
     for(const el of main.querySelectorAll('.me-place-label,.me-marker-dot,#me-waypoints circle,#me-waypoints text,.geo,.script,.seaName,#rose,.me-header,.me-zoom,.me-layers,#restoreFrame,#reader,#ruler')){
      if(!el.checkVisibility({opacityProperty:true,visibilityProperty:true})||el.closest('[data-me-layer-hidden="1"]')||(!el.matches('.me-marker-dot,#me-waypoints circle')&&el.closest('[data-label-declutter=hidden]')))continue
      const a=el.getBoundingClientRect()
      if(a.width&&a.height)occupied.push({pin:el.matches('.me-marker-dot')?el.closest('[data-place-id]')?.dataset.placeId:null,l:a.left-box.left,t:a.top-box.top,r:a.right-box.left,b:a.bottom-box.top})
     }
     for(const [i,it] of items.entries()){
      if(!enabled.has(it.group))continue
      const p=index.get(it.id),node=main.querySelector('#me-markers [data-place-id="'+it.id+'"]')
      if(!node||node.dataset.storyActive==='0'||!node.checkVisibility({opacityProperty:true,visibilityProperty:true})||node.closest('[data-me-layer-hidden="1"]'))continue
      const x=m.a*p.x+m.e-box.left,y=m.d*p.y+m.f-box.top
      if(x<4||x>w-4||y<5||y>h-4)continue
      const focus=it.id===main.dataset.travel||it.id===selected
      entries.push({i,it,x,y,focus})
     }
    }
    entries.sort((a,b)=>Number(b.focus)-Number(a.focus)||Number(b.it.id===selected)-Number(a.it.id===selected)||a.i-b.i)
    let captionPlaced=false
    const visible=new Set()
    for(const {it,x,y,i,focus} of entries){
     if(visible.size>=(small?4:overview?7:8))break
     const [u,v]=preferred[it.id]||[1,-1]
     const dirs=[[u,v],[u,-v],[-u,v],[-u,-v],[0,-1],[0,1],[1,0],[-1,0],[-1,1],[1,-1]]
     for(const radius of [1.32,1.66,2.1]){
      for(const [a,b] of [[u,v],[u,-v],[-u,v],[-u,-v],[0,-1],[0,1],[1,0],[-1,0],[-1,1],[1,-1],[-1,-1],[1,1]]){
       dirs.push([a*radius,b*radius])
      }
     }
     if(focus)for(let k=0;k<24;k++)dirs.push([Math.cos(k*Math.PI/12)*1.75,Math.sin(k*Math.PI/12)*1.75])
     const retained=glyphs[i].slotOffset
     if(retained)dirs.unshift(retained)
     let found=false
     for(const candidateWidth of [Math.round(sizeAt(m.a,small)*(focus?1.12:1)),Math.round(Math.min(small?54:64,sizeAt(m.a,small)*.85))]){
      const width=Math.max(44,candidateWidth),height=Math.max(44,width*.70)
      for(const [dx,dy] of dirs){
       const cx=x+dx*(width*.52+11),cy=y+dy*(height*.49+10)
       const a={l:cx-width/2,r:cx+width/2,t:cy-height/2,b:cy+height/2}
       if(a.l<4||a.r>w-4||a.t<4||a.b>h-4||occupied.some(b=>avoid(a,b)))continue
       const line=[[x,y],[cx,cy]]
       if(leaders.some(s=>crosses(line,s)))continue
       const dist=Math.hypot(cx-x,cy-y)
       if(dist>(small?96:132))continue
       const start=[x+(cx-x)*9/dist,y+(cy-y)*9/dist]
       const leader=[start,[cx,cy]]
       if(leaders.some(s=>intersects(s,a))||occupied.some(b=>b.pin!==it.id&&intersects(leader,b)))continue
       const b=glyphs[i]
       b.style.cssText='width:'+width+'px;height:'+height+'px;left:'+a.l+'px;top:'+a.t+'px'
       b.slotOffset=[dx,dy];anchor.parts.push({node:b,x,y,distance:dist})
       b.classList.toggle('featured',focus);b.hidden=false
       visible.add(i);occupied.push(a);leaders.push(line)
       if(it.id===selected&&!restore.hidden){caption(i,a,w,h,occupied,leaders,avoid);captionPlaced=!note.hidden}
       found=true;break
      }
      if(found)break
     }
    }
    if(!captionPlaced)note.hidden=true
    glyphs.forEach((b,i)=>{if(!visible.has(i))b.hidden=true})
    stroke.innerHTML=leaders.map(([[x,y],[cx,cy]])=>{
     const d=Math.hypot(cx-x,cy-y),seg='M'+(x+(cx-x)*9/d)+' '+(y+(cy-y)*9/d)+' L'+(x+(cx-x)*.67)+' '+(y+(cy-y)*.67)
     return '<path d="'+seg+'" stroke="#fff4d8" stroke-width="2.8"/><path d="'+seg+'" stroke="#713e28" stroke-width="1.15"/>'
    }).join('')
   }
   function schedule(){
    cancelAnimationFrame(frame);frame=requestAnimationFrame(layout)
    clearTimeout(settle);settle=setTimeout(layout,240)
   }
   const obs=new MutationObserver(schedule)
   new MutationObserver(track).observe(camera,{attributes:true,attributeFilter:['viewBox']})
   obs.observe(main.querySelector('.me-panel'),{attributes:true,attributeFilter:['class']})
   obs.observe(main.querySelector('.me-layers'),{subtree:true,attributes:true,attributeFilter:['aria-pressed','class']})
   obs.observe(tray,{attributes:true,attributeFilter:['hidden']})
   new ResizeObserver(schedule).observe(main)
   document.fonts.ready.then(schedule)
   main.addEventListener('click',e=>{if(!layer.contains(e.target)&&e.target!==restore){selected=null;schedule()}})
   main.addEventListener('click',e=>{if(e.target.closest('.me-story-chip,[data-zoom=reset],[data-place-id]'))restore.hidden=true})
   for(const el of [artwork,area,sites])el.addEventListener('change',schedule)
   for(const el of [get('begin'),get('chapters'),get('versions'),get('jump'),get('previous'),get('next'),get('end')]){
    el.addEventListener('click',()=>{selected=null;if(clean)setClean(false);schedule()},true)
   }
   sites.addEventListener('input',()=>{selected=null;if(clean)setClean(false)})
   window.addEventListener('beforeprint',layout)
   schedule()
   return {setClean,schedule,inspect,revealLayers}
  }
  const collection=mountCollection({main,camera,map,tray,area,sites,artwork,items:study.items,places:data.places,menu:document.querySelector('#museum'),
   openPlace:id=>{endJourney();leaveComparison();map.open(id)},
   fly:p=>{closeDossier();leaveComparison();endJourney();if(main.dataset.activeStory!=='main')map.setStory('main');area.selectedIndex=5;map.flyTo(p.x,p.y,Math.max(main.clientWidth<600?105:158,117*main.clientWidth/main.clientHeight),460)}
  })
  // lookup
  // Lookup returns destinations. Typing never mutates the layer, story or museum.
  {
   const input=main.querySelector('.me-search'),results=document.createElement('section')
   results.id='destinations';results.hidden=true;results.setAttribute('aria-label','Результаты поиска')
   main.append(results);input.setAttribute('aria-controls',results.id)
   const norm=value=>value.toLowerCase().replace(/ё/g,'е').replace(/[-—·]/g,' ').replace(/\s+/g,' ').trim()
   const index=data.places.map(place=>{
    const plain=document.createElement('template')
    plain.innerHTML=[place.name,place.id1,place.id2,place.story,place.bible,place.arch,place.kick,place.id==='bethel'?'Бет Эль Гай':''].join(' ')
    return {place,name:norm(place.name),text:norm(plain.content.textContent)}
   })
   function clear(){input.value='';results.hidden=true;results.replaceChildren()}
   function lookup(){
    const q=norm(input.value)
    if(!q){results.hidden=true;results.replaceChildren();return}
    const items=index.filter(s=>s.text.includes(q)).sort((a,b)=>Number(b.name.includes(q))-Number(a.name.includes(q)))
    const status=document.createElement('div')
    status.setAttribute('role','status')
    status.textContent=items.length?'По всей карте · '+items.length:'Ничего не найдено'
    results.replaceChildren(status)
    for(const {place} of items){
     const b=document.createElement('button')
     b.textContent=place.name
     b.onclick=()=>{
      clear();endJourney();leaveComparison();collection.setClean(false)
      document.querySelector('#restoreFrame').hidden=true
      if(main.dataset.activeStory!=='main')map.setStory('main')
      collection.revealLayers(place.id)
      area.selectedIndex=5
      map.open(place.id)
     }
     results.append(b)
    }
    results.hidden=false
    positionResults()
   }
   function positionResults(){
    const r=input.getBoundingClientRect(),box=main.getBoundingClientRect()
    results.style.top=r.bottom-box.top+4+'px'
    const offset=results.getBoundingClientRect().top-r.bottom-4
    if(Math.abs(offset)>.25)results.style.top=r.bottom-box.top+4-offset+"px"
    results.style.maxHeight=Math.max(60,box.bottom-r.bottom-12)+'px'
   }
   input.addEventListener('input',lookup)
   for(const node of [input,results])node.addEventListener('keydown',e=>{
    if(e.key==='Escape'){e.stopPropagation();clear();input.focus()}
    if(e.target===input&&e.key==='Enter'){e.preventDefault();results.querySelector('button')?.click()}
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
     e.preventDefault();e.stopPropagation()
     const choices=[input,...results.querySelectorAll('button')]
     choices[(choices.indexOf(e.target)+(e.key==='ArrowDown'?1:-1)+choices.length)%choices.length].focus()
    }
   })
   document.addEventListener('click',e=>{if(e.target!==input&&!results.contains(e.target))clear()},true)
   document.addEventListener('focusin',e=>{if(e.target!==input&&!results.contains(e.target))clear()})
   main.querySelector('[data-zoom=reset]').addEventListener('click',()=>{
    endJourney();leaveComparison();area.selectedIndex=innerWidth<=560?2:0
    document.querySelector('#restoreFrame').hidden=true
   })
   // Preserve a fitted overview only when the reader hasn't zoomed into a detail.
   let lastWidth=main.clientWidth,lastHeight=main.clientHeight
   new ResizeObserver(()=>{
    const w=main.clientWidth
    if(document.body.classList.contains('book-open'))return
    if(w===lastWidth&&lastHeight===main.clientHeight)return
    if(!results.hidden)positionResults()
    const previousFit=Math.max(1900,1430*lastWidth/lastHeight)
    const local=areas.find(view=>view.key===area.value)
    const previous=local&&detailFrame(local,lastWidth/lastHeight)
    lastHeight=main.clientHeight
    lastWidth=w
    if(area.selectedIndex===0&&current<0&&tray.hidden&&Math.abs(camera.viewBox.baseVal.width-previousFit)<1&&main.dataset.activeStory==='main'){
     map.flyTo(950,715,Math.max(1900,1430*w/main.clientHeight),0)
    }else if(previous&&tray.hidden&&main.dataset.activeStory==='main'){
     // Refocus only an unchanged preset. Preserve the reader's own pan or zoom.
     const box=camera.viewBox.baseVal
     const [x,y,width]=previous
     const next=detailFrame(local,w/main.clientHeight)
     if(Math.abs(width-next[2])>.01&&Math.abs(box.width-width)<.01&&
        Math.abs(box.x+box.width/2-x)<.01&&Math.abs(box.y+box.height/2-y)<.01)
       map.flyTo(...next,0,{avoidControls:true})
    }
   }).observe(main)
  }
  installCaravan({map,camera,places:data.places,main,dlg,travel,currentStep:()=>current,notify:terrain.notify,
    reset:()=>{
      closeDossier();endJourney();leaveComparison()
      if(main.dataset.activeStory!=='main')map.setStory('main')
    }
  })
  window.addEventListener('beforeprint',()=>{
   if(screenArt===null)screenArt=chosen
   art(5);ruler();main.append(document.querySelector('#ruler'))
  })
  window.addEventListener('afterprint',()=>{
   if(screenArt!==null)art(screenArt)
   screenArt=null;ruler();map.refreshLabels()
  })
}

// Panorama distances are illustration units.
// Elevation bands come from the same z10 tiles as the W13 regional relief.
function* makeLandscape(layout,sheet,scene,owned) {
  const index=journeySheets[scene]
  let theme=[
    [['#132338','#5d535d','#ce6652','#ffad60','#fcd382'],['b56950','984942','653a38','37333c'],.73,101],
    [['#1a3b50','#46737c','#c68d64','#f7c381','#fcd89b'],['b46b47','a95f40','603d35','392f34'],.32,88],
    [['#112333','#495165','#b3665d','#fb9562','#ffcf80'],['bc6551','9e4b46','653443','393241'],.66,88],
    [['#192239','#48587a','#96778e','#e59172','#ffd391'],['ab7467','795165','44415a','233448'],.64,72],
    [['#163044','#596879','#ca8568','#ffb764','#ffdf99'],['c47654','994849','6a3d46','393640'],.674,82],
    [['#332a3f','#845362','#c76c55','#f8994d','#ffcb76'],['cc7451','ad5445','723939','45313a'],.37,90],
    [['#0c182b','#203659','#5b6282','#bd7472','#ffd37d'],['a46265','75465a','443553','18293e'],.7,51],
    [['#162d42','#546175','#b77a73','#ff9860','#fccf84'],['ba715c','9c5046','55363e','323340'],.52,110]
  ][index]
  // Keep the eight relief profiles, light them for the current narrative.
  if(scene===13||scene===15)
    theme=[['#07162b','#162a4a','#364468','#865565','#f59f58'],['745365','52465a','2d3250','1c2236'],.65,56]
  if(scene===14||scene===18)
    theme=[['#315675','#789da9','#dcc390','#f5cd80','#ffd584'],['c88854','ac6849','794437','413037'],.72,36]
  if(scene===16||scene===19)
    theme=[['#254361','#6a7e9f','#db8f72','#ffbb63','#f8dd9a'],['b96553','99454b','613b49','383041'],.69,116]
  if(scene===21)
    theme=[['#0d2136','#344358','#885662','#d88555','#f0b660'],['a76654','7e4143','4c3038','30252a'],.31,110]
  const {W,H,scale,shift}=layout
  const {sin,cos,PI,max,min,abs,pow}=Math, tau=2*PI
  const clip=x=>min(1,max(0,x)), smooth=x=>clip(x)**2*(3-2*clip(x))
  const ink='#10212a', dark='#222a2e', blue='#334c53', rust='#a44930', wheat='#edbd70', pale='#ffe8aa'
  let c=null
  const group=(x,y,k,fn,angle=0)=>{
    c.save();c.translate(x,y);c.scale(k,k);if(angle)c.rotate(angle);fn();c.restore()
  }
  function dot(x,y,rx,ry,col,angle=0){
    c.fillStyle=col;c.beginPath();c.ellipse(x,y,rx,ry,angle,0,tau);c.fill()
  }
  function path(d,col,stroke,width=1) {
    const p=new Path2D(d)
    if(col){c.fillStyle=col;c.fill(p)}
    if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke(p)}
  }
  function line(col,w,...points) {
    c.strokeStyle=col;c.lineWidth=w;c.beginPath();c.moveTo(points[0],points[1])
    for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1])
    c.stroke()
  }
  function grad(y,h,stops){
    const g=c.createLinearGradient(0,y,0,y+h)
    stops.forEach(([a,b])=>g.addColorStop(a,b));return g
  }
  function box(x,y,w,h,col){c.fillStyle=col;c.fillRect(x,y,w,h)}
  function set(ctx) {ctx.setTransform(scale,0,0,scale,0,0);ctx.lineJoin='round';ctx.lineCap='round'}
  // Cached, seeded plates keep all small marks fixed to the landscape.
  let seed=83522+81*(scene>=12?scene:index)
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  function layer(limit,draw){
    const paper=document.createElement('canvas')
    owned.push(paper)
    paper.width=Math.ceil((W+limit+2)*scale);paper.height=Math.ceil(H*scale)+1
    const old=c;c=paper.getContext('2d');set(c);draw(W+limit+1);c=old
    return paper
  }
  const sky=layer(0,w=>{
    box(0,0,w,H+1,grad(0,148,theme[0].map((v,i)=>[i*.25,v])))
    const x=w*theme[2],y=theme[3]
    const halos=c.createRadialGradient(x,y,15,x,y,185)
    halos.addColorStop(0,'#ffe980cc');halos.addColorStop(.47,'#ffa34056');halos.addColorStop(1,'#ff853600')
    box(x-185,0,370,172,halos)
    for(let i=0;i<(nightScene(scene)?220:70);i++){
      const a=rnd()*w,b=rnd()*51
      dot(a,b,rnd()*.85,.6,'#ffe3bd96')
    }
    for(let i=0;i<21;i++){
      let a=rnd()*(w+150)-165,b=15+rnd()*78,l=40+rnd()*175
      for(let j=0;j<20;j++){
        const dx=rnd()*l
        line(j<11?'#72374912':'#f6ce902e',.5+rnd()*.85,a+dx,b+rnd()*5,a+dx+rnd()*l*.58,b+1+rnd()*3)
      }
    }
  })
  function ridges(w,y,amp,col,phase) {
    const relief=x=>y+amp*(sin(x*.013+phase)*.61+cos(x*.0234+phase)*.22+sin(x*.047-phase)*.18+cos(x*.137+phase)*.064+sin(x*.57)*.045)
    let d='M0 216'
    for(let x=0;x<=w+3;x+=2)d+='L'+x+' '+(relief(x)+rnd()*2)
    path(d+'V217Z',col)
    for(let x=0;x<w;x+=2+rnd()*5){
      const b=relief(x)+1,h=3+rnd()*12
      if(relief(x+4)<b)line('#ffe09535',.6,x,b,x-5,b+h*.4,x-9,b+h)
    }
  }
  function grove(x,y,k,color){
    group(x,y,k,()=>{
      let clusters=[]
      function branch(x,y,len,a,girth,depth) {
        const xf=x+cos(a)*len,yf=y+sin(a)*len, bend=(rnd()-.5)*len*.6
        const a1=x*.55+xf*.45+bend,b1=y*.5+yf*.5
        line(color,girth,x,y,a1,b1,xf,yf)
        if(girth>4)line('#d5924e86',.8,x-girth*.39,y,a1-girth*.39,b1,xf-girth*.33,yf)
        if(depth>0){
          branch(xf,yf,len*(.64+rnd()*.29),a-.12-rnd()*.57,girth*.66,depth-1)
          branch(xf,yf,len*(.58+rnd()*.36),a+.14+rnd()*.68,girth*.63,depth-1)
        }else clusters.push([xf,yf])
      }
      path('M-28 1 Q-11 -3 -12 -38 L-10 -66 -2 -39 7 -71 5 -34 Q8 -3 25 0Z',color)
      for(let i=0;i<8;i++)branch(-5,-28-rnd()*19,31+29*rnd(),-2.95+i*.38,5+rnd()*6,4)
      for(const [x,y] of clusters) {
        const r=9+rnd()*12
        for(let j=0;j<18;j++){
          const b=r*rnd(),q=rnd()*tau
          dot(x+b*cos(q),y+b*.64*sin(q),2+rnd()*7,2+rnd()*4,color,q*.28)
        }
      }
      for(const [x,y] of clusters)for(let j=0;j<11;j++){
        const dx=x+(rnd()-.5)*33,dy=y-rnd()*15
        dot(dx,dy,1+rnd()*3,.8+rnd(),rnd()>.5?'#fcba6345':'#82928c42',rnd()*1.7-1)
      }
      for(let j=0;j<12;j++)line('#f9ad6138',.5,-13+rnd()*18,-1,-10+rnd()*11,-19,-10+rnd()*12,-45)
    })
  }
  // Orthographic rows of the local elevation grid, sampled north to south.
  // The projected rows overlap, so a nearby slope hides a distant one.
  // Variable vertical gain helps separate ridgelines in an illustrated view.
  const [nx,ny]=sheet.size, grid=atob(sheet.levels), delta=sheet.hi-sheet.lo
  if(grid.length!==nx*ny)throw Error('Неполная сетка высот')
  const amplitude=min(100,delta*.088+6)
  const elevated=sheet.lo<0&&sheet.hi>700
  function reliefLayer(lo,hi,depth) {
    return layer(shift*depth,w=>{
      const sx=w/(nx-1),bands=theme[1].map(hex=>[0,2,4].map(i=>parseInt(hex.slice(i,i+2),16)))
      const n=(x,y)=>grid.charCodeAt(x+y*nx)/255
      for(let row=lo;row<hi;row+=2){
        const d=row/(ny-1),tone=d*(bands.length-1)
        const b=min(bands.length-2,Math.floor(tone)),u=tone-b
        const color=bands[b].map((v,i)=>v*(1-u)+bands[b+1][i]*u)
        // Establish the skyline and vary light with the slope of each facet.
        const y=x=>125+d*62 - amplitude*(n(x,row)-(elevated?.12:0))
        const ridge=new Path2D()
        ridge.moveTo(0,H+1)
        for(let x=0;x<nx;x++)ridge.lineTo(x*sx,y(x))
        ridge.lineTo(w,H+1)
        c.fillStyle='rgb('+color.join(',')+')'
        c.fill(ridge)
        for(let x=1;x<nx-1;x+=2){
          const dz=(n(x-1,row)-n(x+1,row))*amplitude
          const light=(dz>0?1:-1)*min(1,abs(dz)*.34)
          if(abs(light)<.025)continue
          const k=y(x)
          c.fillStyle=light>0?'rgba(255,218,148,'+light*.43+')':'rgba(18,30,46,'+(-light*.39)+')'
          c.beginPath();c.moveTo((x-2)*sx,k);c.lineTo(x*sx,k)
          c.lineTo(x*sx+dz*.6,k+2+abs(dz)*.54);c.lineTo(x*sx-2*sx,k+2);c.fill()
        }
      }
    })
  }
  yield
  const far=reliefLayer(0,36,.028)
  yield
  const middle=reliefLayer(36,71,.065)
  yield
  const nearby=reliefLayer(71,96,.115)
  yield
  function palm(x,y,z,color) {
    group(x,y,z,()=>{
      path('M-3 1 Q1 -30 -5 -64 L-1 -65 Q5 -40 3 1Z',color)
      for(let k=0;k<16;k++){
        const a=(k+.5)*.352-2.8
        const dx=Math.sin(a)*(26+rnd()*14),dy=-Math.cos(a)*(14+rnd()*9)
        const cx=dx*.66-3,cy=-79+dy*.57-rnd()*7
        path('M-3 -63 Q'+cx+' '+cy+' '+dx+' '+(dy-59),null,color,1.3)
        for(let j=0;j<28;j++){
          const t=j/28,p=1-t,l=(3+6*sin(PI*t))*(.53+rnd()*.65)
          const u=p*p*-3+2*p*t*cx+t*t*dx,v=p*p*-64+2*p*t*cy+t*t*(dy-58)
          line(color,.86,u,v,u+dx*.101,v+l)
        }
      }
      for(let j=0;j<16;j++)line('#a877503d',.48,-1,-64+j*3,-4,-61+j*3)
    })
  }
  const scenery=layer(shift*.32,w=>{
    if([0,1,7].includes(index)||scene===15||scene===16) {
      const river=grad(144,26,[[0,'#556771'],[.47,'#ecc587'],[.72,'#e69b63'],[1,'#67443e']])
      box(0,146,w,27,river)
      for(let i=0;i<1220;i++){
        const x=rnd()*w,y=146+23*rnd()
        line(rnd()<.48?'#ffebba99':'#61373666',.3+rnd()*.55,x,y,x+2+rnd()*21,y)
      }
      for(let i=0;i<(nightScene(scene)?220:70);i++){
        const x=rnd()*w
        dot(x,146,3+13*rnd(),.8+rnd()*2,'#493739')
        if(i%3===0)palm(x,146,.07+rnd()*.14,'#483436')
      }
      for(const x of [W*.034,W*.071,W*.84+shift*.165])palm(x,166,.7+rnd()*.68,'#232a2e')
    } else {
      ridges(w,164,9,index===3?'#393644':'#744339',1.8)
      if(index!==6)for(let j=0;j<24;j++)grove(rnd()*w,165,.046+.086*rnd(),'#473338')
      if(index===2||index===4)grove(W*.055,163,.52,'#2c3032')
      if(index===3||index===5)grove(W*.97+shift*.16,169,.41,'#292d34')
    }
  })
  yield
  const road=layer(shift,w=>{
    box(0,169,w,50,grad(169,40,[[0,'#d8954e'],[.29,'#fad078'],[.36,'#9b5031'],[.82,'#392b2b'],[1,ink]]))
    for(let j=0;j<2400;j++){
      const x=rnd()*w,y=169+rnd()*37
      line(rnd()<.36?'#ffd57588':'#40242e60',.4+rnd()*1.1,x,y,x+rnd()*14,y+rnd()*.7)
    }
    const root=W*.06
    if(scene===18){
      group((W+shift)*.63,176,.85,()=>{
        path('M-42 -23L-41 -2Q-8 9 44 -1L44 -21Z','#9a6847',ink,2)
        dot(1,-21,44,12,ink);dot(1,-20,42,10,'#edbb75');dot(1,-20,32,7,'#292633')
        for(let i=0;i<5;i++)line('#5c3a30',1.8,-39+19*i,-12,-39+19*i,-2)
        line(ink,4,-35,-22,-35,-82,35,-82,35,-20)
        line(wheat,1.8,1,-82,1,-29)
        path('M-8 -34H10L7 -22H-5Z','#b87d49',ink,2)
      })
    }
    if(index===4){
    grove(root-98,173,.76,'#273034')
    grove(root,176,1.18,'#15262c')
    for(let j=0;j<100;j++){
      const x=root+(rnd()-.37)*156
      dot(x,177-rnd()*6,2+rnd()*6,2+rnd()*4,'#202930')
    }
    } else if(index===2||index===5){
      grove(root+24,174,index===2?.86:.40,'#1e2b30')
    } else if([0,7].includes(index)){
      palm(root-23,175,1.68,ink)
      palm(root-42,175,1.12,'#293034')
    }
  })
  yield
  const rocks=layer(shift*1.35,w=>{
    ridges(w,204,10,ink,2.4)
    for(let j=0;j<w*.68;j++){
      const x=rnd()*w,y=196+sin(x*.04)*5+rnd()*17
      dot(x,y,rnd()*12,rnd()*5,ink,rnd()*.5-.25)
      if(rnd()<.12)for(let k=0;k<12;k++)line(ink,.3+rnd()*1.4,x,y,x-9+rnd()*19,y-22*rnd())
    }
  })
  yield
  const grain=layer(0,w=>{
    for(let i=0;i<w*5;i++){
      const x=rnd()*w,y=rnd()*H
      box(x,y,.6+rnd()*.68,.35+rnd()*.49,rnd()<.5?'#2a19251e':'#fff0c51f')
    }
  })
  return {index:scene,sky,far,middle,nearby,scenery,road,rocks,grain,sun:[(W+1)*theme[2],theme[3]]}
}

// A discarded generator can still own several raster surfaces. Explicitly
// drop the pixel stores on rapid seeks, rotation, hiding and leaving.
function discardPlate(layout,key){
  const entry=layout.frames.get(key)
  entry.builder?.return()
  for(const paper of entry.owned)paper.width=paper.height=0
  layout.frames.delete(key)
}
function releaseJourney(canvas){
  const layout=canvas.prints
  if(!layout)return
  for(const key of layout.frames.keys())discardPlate(layout,key)
  if(layout.buffer)layout.buffer.canvas.width=layout.buffer.canvas.height=0
  canvas.prints=null
}
function journeyLayout(canvas) {
  const H=216,W=H*canvas.clientWidth/canvas.clientHeight
  const dpr=Math.min(2.5,Math.max(1.55,devicePixelRatio))
  const span=Math.min(.99,W/570)
  // Budget for both sides of the dissolve, even on a very wide phone.
  const scale=Math.min(2.6,3200/W,Math.sqrt(845000/((W+passage*span*.65)*H)),dpr*canvas.clientHeight/H)
  const width=Math.ceil(W*scale),height=Math.ceil(H*scale)
  const old=canvas.prints
  if(old&&old.W===W&&old.scale===scale)return old
  releaseJourney(canvas)
  canvas.width=width;canvas.height=height
  return canvas.prints={W,H,scale,span,shift:passage*span*1.16,frames:new Map()}
}

// Cache only the visible landscape and its neighbour. Build at most one
// plate per warm-up frame. An explicit seek can finish the job synchronously.
function ensureScene(layout,sheets,index,warm=false){
  const frames=layout.frames
  if(!frames.has(index)){
    const owned=[]
    frames.set(index,{owned,builder:makeLandscape(layout,sheets[journeySheets[index]],index,owned)})
  }
  const entry=frames.get(index)
  while(entry.builder){
    const step=entry.builder.next()
    if(step.done){entry.data=step.value;entry.builder=null}
    if(warm)break
  }
  return entry.data
}

function drawJourney(canvas,scene,sheets,blend,preheat,clock,castAlpha) {
  const layout=journeyLayout(canvas)
  const {W,H,span,scale,frames}=layout
  const {from,to,alpha}=blend
  const beat=stageBeat(scene)
  const warm=preheat&&from===to&&to<journeyEnd-1&&scene-to>.40
  for(const key of frames.keys()){
    if(key!==from&&key!==to&&!(warm&&key===to+1))discardPlate(layout,key)
  }
  const first=ensureScene(layout,sheets,from)
  const second=from!==to&&alpha>0?ensureScene(layout,sheets,to):null
  if(warm)ensureScene(layout,sheets,to+1,true)
  const c=canvas.getContext('2d',{alpha:false})
  c.setTransform(scale,0,0,scale,0,0);c.lineJoin=c.lineCap='round'
  // Follow the company with a small continuous camera drift. The road and
  // every planted contact have the same derivative in screen coordinates.
  const drift=-span*29*Math.sin(Math.PI*beat)
  const breeze=stationary(scene)?Math.sin((scene-beat)*Math.PI)*span:0
  const headX=W*.5-133*span+drift
  function offset(index){
    // Both plates travel the same physical distance during a dissolve.
    const dir=east(index)?-1:1
    const local=(dir<0?1:0)+dir*Math.max(-.06,Math.min(1.06,beat-index))
    return passage*span*(local-1.08)+drift
  }
  function show(ctx,plate,x){
    ctx.drawImage(plate,x,0,plate.width/scale,plate.height/scale)
  }
  function background(ctx,plates,visibility){
    const {index,sky,far,middle,nearby,scenery,road,sun}=plates
    const x=offset(index)
    show(ctx,sky,0)
    // Let the sun disappear into the haze before the next disc appears.
    if(visibility>0){
      ctx.save()
      ctx.globalAlpha=visibility
      const disk=(u,v,r,color)=>{
        ctx.fillStyle=color;ctx.beginPath();ctx.arc(u,v,r,0,2*Math.PI);ctx.fill()
      }
      const [u,v]=sun
      if(nightScene(index)){disk(u,v,17,'#ffecbe');disk(u-6,v-4,15,'#505573')}
      else disk(u,v,31,'#fff1b7')
      ctx.restore()
    }
    const flight=stationary(scene)?scene:beat
    for(let i=0;i<7;i++){
      const u=W*(.06+i*.047)+flight*35,v=38+Math.sin(i*4.3)*12-7*Math.sin(flight*.8)
      const z=1.5+2*Math.sin(17*flight+i)
      ctx.strokeStyle='#4b4141';ctx.lineWidth=1;ctx.beginPath()
      ctx.moveTo(u-5,v-z);ctx.lineTo(u-2,v-z*.86);ctx.lineTo(u,v)
      ctx.lineTo(u+3,v-z);ctx.lineTo(u+6,v-z*.75);ctx.stroke()
    }
    show(ctx,far,x*.028+breeze);show(ctx,middle,x*.065+breeze*3);show(ctx,nearby,x*.115+breeze*6)
    show(ctx,scenery,x*.32+breeze*12);show(ctx,road,x)
  }
  background(c,first,Math.max(0,1-2*alpha))
  if(second){
    if(!layout.buffer){
      const temp=document.createElement('canvas')
      temp.width=canvas.width;temp.height=canvas.height
      layout.buffer=temp.getContext('2d',{alpha:false})
      layout.buffer.setTransform(scale,0,0,scale,0,0)
    }
    background(layout.buffer,second,Math.max(0,2*alpha-1))
    c.save();c.resetTransform();c.globalAlpha=alpha
    c.drawImage(layout.buffer.canvas,0,0)
    c.restore()
  }
  // Draw only one set of people. Blending complete frames produces ghosts.
  // Reserve clearance for the staff and the loaded muzzle in either
  // direction. The spacing stays fixed even during a halt or a seek.
  const role=cast(scene)
  const stations=new Map([[0,-12],[-49,53],[-140,135],[-213,227],[-268,279],[-324,341]])
  const origin=role==='pair'?W*.5-62*span+drift:role==='field'?W*.5-64*span:headX
  c.save()
  c.globalAlpha=castAlpha
  drawCompany(c,beat,span,(offset,base)=>[origin+stations.get(offset)*span,base,orientation(clock,offset)],-1,false,role,clock)
  c.restore()
  function foreground(plates,weight){
    c.globalAlpha=weight
    if(nightScene(plates.index)){
      const dusk=c.createLinearGradient(0,146,0,216)
      dusk.addColorStop(0,'#16233b00');dusk.addColorStop(.51,'#11264289');dusk.addColorStop(1,'#0e233cba')
      c.fillStyle=dusk;c.fillRect(0,146,W,70)
    }
    show(c,plates.rocks,offset(plates.index)*1.35)
    show(c,plates.grain,0)
    c.globalAlpha=1
  }
  foreground(first,1-alpha)
  if(second)foreground(second,alpha)
}

// The ribbon blends across chapter boundaries, including after a seek. A
// reduced-motion frame always resolves to exactly one selected region.
function passageBlend(scene,index,animated){
  const half=.058
  const still={from:index,to:index,alpha:0}
  if(!animated)return still
  const cut=Math.round(scene)
  if(cut<=0||cut>=journeyEnd||Math.abs(scene-cut)>=half)return still
  const smooth=x=>x*x*(3-2*x)
  const phase=(scene-cut)/half
  const alpha=smooth((phase+1)/2)
  return {from:cut-1,to:cut,alpha}
}

// Distance along the illustrated foreground, independent of pixel density,
// aspect ratio, camera zoom and the length of the local map vignette.
const passage = 588
// The same cast and cue are used for both scales. A position on the
// timeline does not imply a walk between unrelated events in Genesis.
const journeySheets=[0,1,2,3,4,5,6,7,7,6,5,4,3,3,4,5,5,5,5,4,4,4]
const journeyEnd=journeySheets.length
const rests=[2,4,4.45,5,8,10,11,12,13,14,15,16,17,18,19,19.72,20,20.28,21]
const sceneCuts=[14,15,17,21]
// Transfers normally last 2.4 seconds. A direct seek can leave only
// one tenth. Limit the fraction of the remaining camera move per frame,
// including at double speed or after a delayed browser callback.
function transferStep(clock,origin,delta){
  const cut=sceneCuts.find(t=>clock<t&&t-clock<=.20)
  if(!cut)return delta
  return Math.min(delta,Math.min(.20,cut-origin)/32)
}
function cast(t){
  if(t<12)return 'family'
  if(t<14)return 'guard'
  if(t<15)return 'tent'
  if(t<16)return 'gate'
  if(t<17)return 'lot'
  if(t<19)return 'family'
  if(t<19.72||t>=20.28&&t<21)return 'ascent'
  if(t<21)return 'pair'
  return 'field'
}
function nightScene(i){return journeySheets[i]===6||i===13||i===15}
function stationary(t){return t>=14&&t<16||t>=21}
function east(t){return t>=8&&t<11||t>=12&&t<14||t>=17&&t<20}
function stageBeat(t){
  if(stationary(t))return Math.floor(Math.min(t,21))
  return travelBeat(t)
}
function travelBeat(scene) {
  // Ease the two endpoints. Interior stops are already timed by storyBeat.
  const ease=x=>x*x*(2-x)
  const ramp=.068
  return scene<ramp?ramp*ease(scene/ramp):scene>journeyEnd-ramp?journeyEnd-ramp*ease((journeyEnd-scene)/ramp):scene
}

// Both views use identical footfalls. A planted contact is stored in ground
// coordinates. Only the free limb advances. The first and last contacts of the
// performance land under the body, even when the clock stops between beats.
function footfall(beat,cycles,offset,size,duty,height,rest=0) {
  const pitch=passage/(cycles*size)
  const q=beat*cycles+offset
  const whole=Math.floor(q),phase=q-whole
  const x0=beat*passage/size
  const clamp=k=>Math.max(0,Math.min(1,k))
  const anchor=k=>clamp((k-offset+duty/2)/(cycles*journeyEnd))*journeyEnd*passage/size
  let a=anchor(whole),b=anchor(whole+1)
  // Shorten the take-off or landing swing at the ends. A paused opening
  // or closing frame must not leave a hoof or a walking stick in the air.
  let lo=Math.max(whole+duty,offset),hi=Math.min(whole+1,offset+cycles*journeyEnd)
  // Place any swing intersecting a halt fully before or after it. The
  // anchors do not move, so an already planted foot never slides.
  for(const stop of rests){
    const t=stop*cycles+offset
    if(t>lo&&t<hi){
      if(t-lo<hi-t)lo=t
      else hi=t
    }
  }
  if(hi>lo&&hi-lo<(1-duty)*.48){
    if(lo===offset)a=b
    else b=a
  }
  const swing=hi>lo?clamp((q-lo)/(hi-lo)):0
  const mix=swing*swing*(3-2*swing)
  const reach=Math.min(1,(b-a)/pitch)
  const toe=Math.sin(Math.PI*swing)
  const rise=height*reach*toe*toe*(1+.19*Math.cos(Math.PI*swing))
  return {x:a+(b-a)*mix-x0+rest,y:-rise,phase,swing,reach}
}

function castVisibility(clock,origin=-1){
  // Successive parties never overlap, including at a change of viewpoint.
  const boundaries=[12,14,15,16,17,19,19.72,20.28,21]
  return Math.min(1,...boundaries.map(t=>t<=origin?1:Math.abs(clock-t)/Math.min(.036,t-origin)))
}
function drawCompany(c,beat,span,pose,facing,mini=false,role='family',clock=beat) {
  const {sin,cos,PI,max,min,abs,pow}=Math, tau=2*PI
  const clip=x=>min(1,max(0,x)), smooth=x=>clip(x)**2*(3-2*clip(x))
  const ink='#10212a', dark='#222a2e', blue='#334c53', rust='#a44930', wheat='#edbd70', pale='#ffe8aa'
  const group=(x,y,k,fn,angle=0)=>{
    c.save();c.translate(x,y);c.scale(k,k);if(angle)c.rotate(angle);fn();c.restore()
  }
  function dot(x,y,rx,ry,col,angle=0){
    c.fillStyle=col;c.beginPath();c.ellipse(x,y,rx,ry,angle,0,tau);c.fill()
  }
  function path(d,col,stroke,width=1) {
    const p=new Path2D(d)
    if(col){c.fillStyle=col;c.fill(p)}
    if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke(p)}
  }
  function line(col,w,...points) {
    c.strokeStyle=col;c.lineWidth=w;c.beginPath();c.moveTo(points[0],points[1])
    for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1])
    c.stroke()
  }
  // Solve the bend from the two fixed segments and the planted ankle.
  function joint(x,y,u,v,a,b,sign) {
    const dx=u-x,dy=v-y,l=Math.hypot(dx,dy)||1
    const w=(l*l+a*a-b*b)/(2*l),d=sign*Math.sqrt(max(0,a*a-w*w))
    return [x+(w*dx-d*dy)/l,y+(w*dy+d*dx)/l]
  }
  const pace=smooth(Math.min(beat,journeyEnd-beat,...rests.map(t=>abs(beat-t)))/.06)
  function pilgrim(size,cycles,seed,cloth,band,staff,garb="mantle"){
    const q=beat*cycles+seed
    const sway=pace*cos(tau*(q-.038))
    const bob=pace*cos(2*tau*(q-.036))
    const breath=stationary(clock)?sin(tau*(3.25*clock+seed)):0
    const lift=1.36*bob+.6*breath
    const lean=-.022*pace+.014*sway+.009*breath
    group(0,0,size*span,()=>{
      dot(-6,-.18,30,1.9,'#43221a70')
      dot(1,-.28,15,1,'#29151d83')
      const hip=-49+lift
      for(const side of [-1,1]){
        const f=footfall(beat,cycles,seed+(side>0?.5:0),size,.61,8.5,side*1.65)
        const u=f.x,v=f.y
        // Roll from the ball of the foot into swing, then lead with the heel.
        const tilt=.38*sin(tau*f.swing)*f.reach
        const ankleY=v-3.1
        const [a,b]=joint(0,hip,u,ankleY,26,26,-1)
        const far=side<0
        dot(u+2,0,9+v*.45,.95,'#391e1966')
        line(far?'#252329':ink,5.8,0,hip,a,b,u,ankleY)
        line(far?'#754735':'#bf7446',2.55,a+.4,b+.4,u+.15,ankleY)
        line(far?'#99623a':'#efa961',.75,a+1,b+1,u+1,ankleY-1)
        group(u,ankleY,1,()=>{
          path('M-3 -1L1 -1 4 .5 9 .9 10 2.6Q5 3.3 -3 3Z',ink)
          line(far?'#975b3c':'#d18a54',1,1,-1.3,4,1.25,8,1.5)
        },tilt)
      }
      group(0,lift,1,()=>{
        // The distant sleeve swings in opposition to the near arm.
        const offX=1-13*sway,offY=-43-3*sway*sway
        const [ux,uy]=joint(2,-74,offX,offY,18,19,1)
        line(ink,7,2,-74,ux,uy,offX,offY)
        line('#6c4637',4,2,-74,ux,uy,offX,offY)
        dot(offX,offY,2.95,3.55,'#ac6544')
        const fold=pace*sin(tau*(q-.135))
        const hem=-16+1.9*fold,fly=-21-3.8*fold
        path('M-8 -85 Q-17 -75 -15 -56 L'+fly+' '+hem+' Q-6 -12 17 -16 L9 -50 12 -75 5 -87Z',ink,ink,2)
        path('M-8 -83 Q-14 -75 -11 -49 L'+(fly+3)+' '+(hem-1)+' Q-5 -19 13 -17 L6 -50 11 -73 7 -85Z',cloth)
        path('M-8 -79 L-8 -48 -14 -20 -6 -37 -5 -20 2 -56 4 -19 9 -21 4 -59Z','#191e2f78')
        line(band,1.6,fly+3,hem-4,-3,-21,13,-21)
        line(wheat,.85,fly+3,hem-2,-3,-19,14,-19)
        line(ink,4,-11,-55,0,-53,8,-55)
        line(wheat,.9,-11,-56,0,-54,8,-56)
        path('M-4 -87L-3 -94 -7 -99 -3 -107 8 -108 12 -102 12 -98 15 -94 12 -93 11 -87 5 -84Z','#8a452e',ink,1.7)
        if(staff)path('M5 -95L7 -93 12 -92 11 -84 8 -81 3 -85 2 -94Z',ink)
        dot(10,-98,1,.65,ink)
        path('M-9 -101Q-7 -114 5 -112Q14 -111 13 -102L6 -103 -1 -98 -5 -87 -18 -73 -13 -88Z',band,ink,1.7)
        line('#fff0bc',1.8,-7,-105,0,-108,10,-108)
        line(ink,1.2,-9,-101,3,-105,13,-104)
        path('M-4 -100L4 -100 -2 -90 -3 -82 7 -77 -4 -70 -15 -72 -17 -56 -28 -46 -23 -67 -14 -83Z',band,ink,1.2)
        line('#352d2db0',1.3,-4,-96,-8,-83,-17,-72,-23,-53)
        line('#fff1bd',1.3,-13,-76,-6,-74,3,-77)
        if(garb==='veil'){
          path('M7 -106Q-6 -117 -13 -103Q-18 -89 -18 -77L-26 -45Q-13 -50 -9 -63L1 -84Z',band,ink,1.3)
          line(pale,1,-17,-61,-11,-87,-7,-102,3,-108)
          line(rust,1.2,-22,-52,-18,-65,-14,-87)
        }
        if(garb==='bundle'){
          path('M-16 -75Q-31 -81 -33 -59L-28 -44L-15 -46Z','#a6683c',ink,2)
          line(wheat,1.5,-29,-68,-17,-66,-29,-53,-15,-50)
          path('M-6 -99Q-2 -106 6 -106L13 -104L12 -110Q-7 -119 -10 -105Z',rust,ink,1.4)
        }
        const pole=footfall(beat,cycles,seed+.05,size,.54,8.7)
        // The tip stays planted and the hand follows a rigid shaft.
        const localX=25+pole.x,localY=pole.y-lift
        const gx=localX*cos(lean)+localY*sin(lean),gy=localY*cos(lean)-localX*sin(lean)
        const gripX=22+.42*pole.x
        const gripY=gy-Math.sqrt(66*66-(gripX-gx)**2)
        if(staff&&garb!=='guard') {
          const tx=gx+(gripX-gx)*1.54,ty=gy+(gripY-gy)*1.54
          dot(gx,gy-pole.y,2.8,.85,'#37272095')
          line(ink,3.7,gx,gy-1.6,tx,ty,tx+2,ty-3)
          line('#e6ad58',1.22,gx+.4,gy-1.9,tx+.4,ty,tx+2,ty-2)
          line('#875638',2.1,gripX,gripY+2.6,gripX,gripY-4)
        }
        const u=staff?gripX:2+14*sway,v=staff?gripY:-42-4.1*sway*sway
        const [a,b]=joint(-4,-75,u,v,18.5,20,1)
        line(ink,10,-4,-76,a,b,u,v)
        line(cloth,7,-4,-76,a,b,u-1,v)
        line(band,1.35,-3,-75,a,b-3,u,v-3)
        dot(u,v,3.7,3.8,'#cd8954')
        if(garb==='wood'){
          for(let k=0;k<4;k++){
            const l=-17-k*4
            line(ink,5.6,l-4,-46+k,l+4,-93+k*3)
            line(k%2?'#aa643b':'#df9f54',3,l-4,-47+k,l+4,-93+k*3)
          }
          line('#e9c27f',2,-33,-56,-14,-56,-32,-72,-13,-72)
          line(ink,1.8,-20,-74,8,-66)
        }
        if(garb==='guard'){
          // Keep the spear and shield separate from the walking staff.
          const h=2.8*sway
          line(ink,3.8,17,-29+h,32,-120+h)
          line(wheat,1.4,17,-29+h,32,-120+h)
          path('M32 '+(-116+h)+'l-4 -5 7 -14 2 15Z','#dcc7a0',ink,1.5)
          dot(-12,-54+h,22,25,ink)
          dot(-12,-54+h,19.5,22,'#cd8b41')
          dot(-12,-54+h,16.5,19,'#6c3930')
          for(let i=0;i<8;i++)dot(-12+13*cos(tau*i/8),-54+h+15*sin(tau*i/8),1.25,1.25,wheat)
          dot(-12,-54+h,6,6,'#daa156');dot(-14,-56+h,2,2,pale)
        }
        if(garb!=="veil"&&garb!=="guard")path('M-13 -65 L-3 -60 -7 -45 -19 -45 -21 -56Z','#6e422b',ink,1.45)
        line(wheat,1,-17,-59,-11,-55,-6,-58)
        line('#eeac5c',2,-10,-61,5,-80)
        line(pale,.82,13,-101,14,-95,12,-94)
      },lean)
    })
  }
  function beast(size) {
    const cycles=8.75,phase=.29,q=beat*cycles+phase
    const pulse=pace*cos(2*tau*(q-.064)),weight=pace*sin(tau*q)
    const lift=-.92*pulse
    const tilt=.024*pace*sin(2*tau*(q-.122))
    group(0,0,size*span,()=>{
      dot(-5,-.4,49,2.1,'#43232577')
      dot(-1,0,28,1.3,'#291b215c')
      // Four beats: near hind, near fore, far hind, far fore. The opposite
      // pair is half a cycle later. Stance overlap keeps two hooves grounded.
      function limb(hind,far){
        const offset=phase-(hind?0:.245)-(far?.5:0)
        const f=footfall(beat,cycles,offset,size,.645,hind?8.3:10.2,far?-2.3:2.3)
        const root=hind?-24:24
        const shoulder=root+(far?-1:1)+f.x*.25+pace*1.1*cos(tau*(f.phase-.07))
        const top=-46+lift+root*tilt
        const x=root+f.x,y=f.y
        // The hind stifle swings forward above a backward hock. The
        // foreleg folds at the carpus and the pastern trails during lift.
        const flex=sin(PI*f.swing)*f.reach
        const ankleX=x-2.25+flex*(hind?-2.5:3.4)
        const ankleY=y-5.3-flex*1.4
        const shade=far?'#302627':ink,coat=far?'#402c2b':'#835b41'
        const edge=far?'#634333':'#e29557'
        let kx,ky
        if(hind){
          const sx=shoulder+5.25+f.x*.21-flex*1.3
          const sy=ankleY-Math.sqrt(32.4**2-(ankleX-sx)**2)+flex*4.9
          ;[kx,ky]=joint(sx,sy,ankleX,ankleY,17.9,17.1,1)
          line(shade,10.4,shoulder,top,sx,sy)
          line(coat,7,shoulder,top,sx,sy)
          line(shade,7.5,sx,sy,kx,ky)
          line(coat,4.75,sx,sy,kx,ky)
          line(edge,1.1,sx+2.3,sy+1,kx+1,ky)
        }else{
          const ex=shoulder-2.8+f.x*.15
          const ey=ankleY-Math.sqrt(36.8**2-(ankleX-ex)**2)+flex*7.9
          ;[kx,ky]=joint(ex,ey,ankleX,ankleY,18.95,18.05,-1)
          line(shade,10.1,shoulder,top,ex,ey)
          line(shade,7.8,ex,ey,kx,ky)
          line(coat,4.8,ex,ey,kx,ky)
          line(edge,1.2,ex+1.9,ey,kx+2,ky)
        }
        line(shade,5.3,kx,ky,ankleX,ankleY,x,y-2.5)
        line(coat,2.9,kx,ky,ankleX,ankleY,x,y-2.5)
        line(edge,.96,kx+1.3,ky,ankleX+1.3,ankleY,x+1,y-2.5)
        dot(kx,ky,2.65,2.9,coat)
        dot(x+1,-.17,6.8+f.y*.32,.88,'#351c1b86')
        group(x,y-2,1,()=>{
          path('M-2.6 -2.4L1.8 -2.6 5 1.4 4.7 2H-3Z',shade)
          line('#c4a078',.75,-1.8,-1.55,1.5,-1.55)
        },.31*sin(tau*f.swing)*f.reach)
      }
      limb(true,true);limb(false,true)
      const tail=pace*(2.9*sin(tau*q-.6)+8.7*pow(max(0,sin(1.52*beat*tau-.2)),7))
      const trail=-49-tail
      path('M-31 '+(-58+lift)+'Q-46 -54 -43 -36 Q-44 -29 '+trail+' -20L'+(trail-6)+' -13Q-45 -16 -40 -33Q-41 -50 -29 -51Z',ink)
      line('#93603b',1.25,-37,-54+lift,-42,-47,-42,-36,trail+2,-19)
      limb(true,false);limb(false,false)
      group(0,lift,1,()=>{
        path('M-35 -59Q-44 -50 -37 -39Q-31 -32 -23 -33Q3 -26 28 -32Q39 -35 40 -46L34 -64Q10 -62 -7 -63Q-28 -69 -35 -59Z','#58423a',ink,2.3)
        path('M-32 -58Q-40 -51 -35 -44L-34 -50Q-28 -58 -16 -58L-18 -62Z','#976645')
        line('#cb864b',1.15,-35,-57,-30,-60,-25,-61)
        group(25,-48,1,()=>{
          path('M-2 10L0 -14Q12 -23 20 -35L30 -34 39 -26 50 -11 46 -5 39 -6 22 -17 13 3Z','#665046',ink,2)
          path('M6 -11L17 -29 25 -26 21 -20 11 0Z','#916447')
          const flick=pace*pow(max(0,sin(beat*2.3*tau+1)),9)
          group(19,-33,1,()=>{
            path('M-3 3Q-11 -7 -7 -20Q1 -12 2 0Z',ink)
            line('#b97a4e',1,-5,-14,-2,-4)
          },-.17*flick-.04*weight)
          group(25,-32,1,()=>{
            path('M-3 0Q-2 -13 6 -19Q9 -12 2 0Z',ink)
            line('#c3834d',1,4,-13,0,-4)
          },.18*flick+.07*weight)
          path('M0 -8L-4 -14 11 -33 19 -36 21 -28 14 -25Z',ink)
          path('M40 -16 L50 -11 46 -5 38 -7Z','#c78e5b')
          line(wheat,1.3,25,-33,22,-16,42,-10,46,-15)
          dot(30,-23,2,1.6,ink);dot(30,-23,.62,.56,pale)
          dot(46,-11,1.3,1,ink)
          line('#37201e',.95,41,-7.8,45,-7)
        },pace*(.057*sin(2*tau*q-.78)+.017*cos(tau*q)))
        // Saddle blanket follows the withers. Loaded bags lag a little.
        path('M-29 -64 L20 -64 25 -35 -26 -35Z',rust,ink,2)
        for(let i=0;i<8;i++)line(wheat,1,-25+6*i,-39,-22+6*i,-42,-19+6*i,-39)
        line(wheat,1,-25,-37,24,-37)
        group(0,-.58*weight,1,()=>{
          path('M-27 -65Q-21 -85 -14 -81Q-4 -87 3 -77Q17 -79 20 -67L16 -60H-18Z','#c28847',ink,2)
          path('M-31 -66L-9 -69 12 -67 17 -46 -24 -45Z','#b37e4b',ink,2)
          line(ink,2,-23,-67,-18,-46,-6,-68,-1,-46,10,-67)
          line(pale,1,-28,-63,12,-65);line(wheat,1,-24,-48,14,-49)
          line(ink,2,-15,-80,-10,-70,0,-80)
        },-.026*weight)
        line(ink,1.6,22,-54,35,-43,49,-49)
      },tilt)
    })
  }
  function actor(offset,base,fn,direction) {
    const [x,y,look=facing]=pose(offset,base)
    c.save();c.translate(x,y);c.scale(direction??look,1);fn();c.restore()
  }

  // Distinct silhouettes avoid sending the household on the pursuit or
  // sending Abraham through Sodom. These are emblems, not a head count.
  const walk=(offset,base,size,seed,cloth,band,staff,garb,look)=>{
    actor(offset,base,()=>pilgrim(size,Math.round(10/size),seed,cloth,band,staff,garb),look)
  }
  if(role==='guard'){
    const band=mini?[[-206,.8],[-108,.92],[0,1]]:[[-268,.76],[-213,.8],[-140,.89],[-49,.84],[0,1]]
    for(const [i,[offset,size]] of band.entries())
      walk(offset,178+i%3,size,.09+.17*i,offset?'#445967':'#a7462b',offset?'#e4b16e':'#ffe6ae',true,'guard')
    return
  }
  if(role==='tent'||role==='gate'||role==='field'){
    const [x,y]=pose(0,180)
    group(x,y,span,()=>{
      if(role==='tent'){
        // A woven shelter with an open, shaded doorway and guy ropes.
        path('M-97 0L-83 -53 -21 -86 43 -49 63 0Z','#3c2927',ink,3)
        path('M-97 0L-83 -53 -21 -86 -48 -45 -38 0Z','#985137',ink,2)
        path('M-85 -54L-21 -86 43 -49 35 -40 -48 -37Z','#b36942',ink,2)
        line(wheat,3,-84,-50,-48,-42,38,-45)
        for(let i=0;i<5;i++)line('#dc9956',1.8,-90+i*10,-3,-79+i*7,-44)
        path('M-34 -39L4 -39 7 0H-31Z','#15191d')
        path('M-34 -39Q-12 -20 -10 -32L4 -39 25 -2 6 0Z','#c47c4c',ink,2)
        line(ink,2,-116,0,-84,-54,-21,-86,-19,-92)
        line(ink,2,43,-49,84,0)
      }else if(role==='field'){
        path('M-92 0L-72 -25 -60 -52 -20 -68 0 -62 12 -51 39 -44 64 -18 88 0Z','#805340',ink,2.6)
        path('M-72 -25L-60 -52 -20 -68 0 -62 -38 -48 -53 -26Z','#d58d59')
        path('M-8 -49L12 -51 39 -44 58 -22 31 -31Z','#c88554')
        path('M-43 0Q-42 -38 -16 -39Q14 -45 24 0Z','#262027',ink,3)
        line('#f4ba72',2,-47,-4,-42,-23,-28,-39,-10,-42,7,-37)
        for(let i=0;i<13;i++)dot(36+i*4,-3-(i%3)*1.3,4,3,i%2?ink:'#a8673b')
      }
    })
    if(role==='gate'){
      walk(0,180,.95,.05,'#773d2b','#dfba7c',true,'mantle',1)
      walk(mini?-108:-140,178,.93,.32,'#d7c6a9','#fff1cb',false,'mantle',-1)
      walk(mini?-206:-213,175,.88,.62,'#beaa89','#f0dcb7',false,'mantle',-1)
    }else{
      walk(mini?-108:-140,180,.94,.06,'#91402b','#f4bf72',true,'mantle',role==='field'?-1:1)
      if(role==='tent'){
        const guests=mini?[-206,-268]:[-213,-268]
        for(const [i,k] of guests.entries())walk(k,179-i*4,.85,.25+i*.3,'#c7af84','#fff2c6',false,'mantle',-1)
        walk(-324,175,.8,.58,'#b37551','#f1d9a8',false,'mantle',-1)
      }
    }
    return
  }
  if(role==='lot'){
    walk(mini?-268:-213,172,.72,.24,'#734349','#e7c37a',false,'veil')
    walk(mini?-206:-140,177,.79,.42,'#294559','#dab068',false,'veil')
    walk(mini?-108:-49,178,.87,.7,'#7c3d2c','#f9d49b',false,'veil')
    walk(0,180,.98,.09,'#81412c','#f7c476',true,'mantle')
    return
  }
  if(role==='pair'){
    walk(mini?-108:-140,178,.79,.36,'#385b67','#d39746',false,beat<20?'wood':'mantle')
    walk(0,180,1,.06,'#a7462b','#ecc888',true)
    return
  }
  if(role==='ascent'){
    if(!mini){
      walk(-268,173,.76,.14,'#5e3a32','#e8b764',false,'bundle')
      walk(-213,175,.84,.48,'#384a55','#ce9849',false,'mantle')
    }
    actor(mini?-206:-140,179,()=>beast(.84))
    walk(mini?-108:-49,178,.79,.36,'#385b67','#d39746',false,'mantle')
    walk(0,180,1,.06,'#a7462b','#ecc888',true)
    return
  }
  if(mini){
    actor(-206,175,()=>pilgrim(.82,12,.48,'#813c2e','#d1aa6d',true,'bundle'))
    actor(-108,179,()=>beast(.95))
    actor(0,180,()=>pilgrim(1,10,.06,'#a7462b','#ecc888',true))
    return
  }
  actor(-268,173,()=>pilgrim(.60,14,.17,blue,'#d78445',false,'bundle'))
  actor(-213,176,()=>pilgrim(.74,12,.48,'#813c2e','#d1aa6d',true,'bundle'))
  actor(-140,179,()=>beast(.86))
  actor(-49,178,()=>pilgrim(.72,12.5,.89,'#286372','#e7ba75',false,'veil'))
  actor(0,180,()=>pilgrim(1,10,.06,'#a7462b','#ecc888',true))
}

// Presentation geometry only. Never write these illustrative bends to route.json,
// research waypoints, the URL, the distance tool or the 19-event itinerary.
function journeyPath(places) {
  const known=id=>{
    const p=places.find(x=>x.id===id)
    return p
  }
  const bends=[
    [known('ur'),[45.86,31.12],[45.54,31.32],[45.2,31.44],[44.94,31.85],
     [44.52,32.43],[44.31,32.78],[44.08,33.23],[43.68,33.39],[43.2,33.43],[42.85,33.63],[42.55,33.8]],
    [[42.55,33.8],[42.37,34.19],[41.93,34.41],[41.2,34.46],[40.89,34.56],[40.5,35],[40.12,35.35],
     [39.78,35.66],[39.24,35.86],[39.05,36.29],[38.94,36.72],known('harran')],
    [known('harran'),[38.68,36.8],[38.12,36.72],[37.58,36.41],[37.15,36.13],
     [36.89,35.59],[36.72,35.12],[36.69,34.77],[36.48,34.45],[36.33,34.21]],
    [[36.33,34.21],[36.14,33.98],[35.96,33.79],[35.79,33.52],[35.61,33.23],
     [35.52,33.02],[35.39,32.82],[35.32,32.58],[35.25,32.45],known('shechem')],
    [known('shechem'),[35.266,32.18],[35.248,32.15],[35.27,32.1],[35.24,32.032],
     [35.264,31.99],[35.26,31.954],[35.266,31.928]],
    [[35.266,31.928],[35.21,31.82],[35.16,31.72],[35.14,31.61],[35.075,31.49],
     [34.98,31.38],[34.93,31.31],[34.82,31.23]],
    [[34.82,31.23],[34.62,31.19],[34.43,31.11],[34.18,30.99],[33.97,30.89],[33.58,30.86],[33.15,30.79]],
    [[33.15,30.79],[32.94,30.82],[32.68,30.88],[32.45,30.91],[32.27,30.94],[32.03,30.94],[31.81,30.87]],
    [[31.81,30.87],[31.65,30.81],[31.47,30.68],[31.32,30.47],[31.25,30.31],[31.17,30.18]]
  ]
  // Retrace the illustrated corridor to the former camp, then turn
  // south. Hebron is a city anchor, not a surveyed location of the oak.
  const reverse=i=>bends[i].slice().reverse()
  bends.push(reverse(8).concat(reverse(7).slice(1)),reverse(6),reverse(5),
    [[35.266,31.928],[35.21,31.82],[35.16,31.72],[35.14,31.61],known('hebron')])
  // Unpinned landforms supply context when the endpoints are off screen.
  const terrainNames=[
    [45.38,31.8,'Нижний Евфрат'],[44.35,32.96,'Месопотамия'],
    [41.16,34.93,'Средний Евфрат'],[38.71,36.1,'Верхний Евфрат'],
    [36.31,33.51,'Дамаск'],[36.36,35.6,'Оронт'],[35.87,33.42,'Ермон'],[35.565,32.805,'Хиннереф'],
    [35.46,31.65,'Мёртвое море'],[34.1,30.73,'Синай'],[31.34,30.87,'Дельта Нила']
  ].map(([lon,lat,text])=>({pos:project(lon,lat),text}))
  // Distinct narratives have distinct polylines. A change of viewpoint
  // must never leave a route from Hovah to Mamre or from Zoar to Gerar.
  bends.push([known('hebron'),[35.18,31.72],[35.25,31.97],[35.27,32.19],
      [35.34,32.43],[35.44,32.62],[35.49,32.8],[35.53,32.98],[35.6,33.13],known('dan')],
    [known('dan'),[35.74,33.36],[35.86,33.49],[36.02,33.59],[36.14,33.68],[36.27,33.76]])
  const main=course(bends,[0,1,2,3,4,4.45,5,6,7,8,9,10,11,12,13,14],
    [176,302,214,178,82,63,125,179,164,101,179,125,63,80,99,140],
    ['Ур','Евфрат','Харран','Бекаа','Сихем','К востоку от Вефиля','Негев','Северный Синай','Египет','Нил','Северный Синай','Негев','К востоку от Вефиля','Хеврон','Дан','Район Ховы?'])
  // The southern candidate pin lies in today's water mask. Leave it in
  // the dossier and stage the illustration on the eastern shore instead.
  const escape=course([[[35.545,31.208],[35.563,31.173],[35.57,31.137],
      [35.545,31.094],[35.515,31.056],known('zoar')]],
    [16,17],[72,65],['Район Содома?','Цоар?'])
  const ascent=[known('beersheba'),[34.96,31.32],[35.05,31.395],[35.1,31.49],
    [35.15,31.58],[35.19,31.685],known('salem')]
  const south=course([[[34.49,30.77],[34.55,30.88],[34.56,31.04],[34.6,31.16],known('gerar')],
    [known('gerar'),[34.69,31.35],[34.76,31.31],known('beersheba')],ascent,ascent.slice().reverse()],
    [17,18,19,20,21],[114,74,78,67,78],['Юг Ханаана','Герар?','Беэр-Шева?','Мория · традиция','Беэр-Шева?'])
  const tracks=[main,still(14,15,known('hebron')),escape,south,still(21,22,known('hebron'))]
  function track(t){return tracks.find(r=>r.end>t)||tracks.at(-1)}
  return {track,tracks}
  function still(start,end,point){
    const sample=()=>({x:point.x,y:point.y,d:0,i:0,width:72})
    return {start,end,length:0,at:sample,sample,points:[],labels:[{...sample(),t:start,text:'Хеврон',site:true}],terrainNames}
  }
  function course(bends,times,widths,guides){
    const points=[],marks=[]
    let length=0
    bends.forEach((knots,i)=>{
      const start=length
      marks.push({t:times[i],d:start})
      const nodes=knots.map(p=>Array.isArray(p)?project(...p):[p.x,p.y])
      for(let k=0;k<nodes.length-1;k++){
        const b=nodes[k],c=nodes[k+1],a=nodes[k-1]||b,d=nodes[k+2]||c
        for(let j=points.length?1:0;j<=12;j++){
          const f=j/12
          const [x,y]=b.map((v,n)=>v+.5*f*(c[n]-a[n]+f*(2*a[n]-5*v+4*c[n]-d[n]+f*(3*(v-c[n])+d[n]-a[n]))))
          const prev=points.at(-1)
          if(prev)length+=Math.hypot(x-prev.x,y-prev.y)
          points.push({x,y,d:length})
        }
      }
    })
    marks.push({t:times.at(-1),d:length})
    const smooth=u=>u*u*(3-2*u)
    function sample(d){
      d=Math.max(0,Math.min(length,d))
      let l=0,r=points.length-1
      while(r-l>1){const m=(l+r)>>1;if(points[m].d<d)l=m;else r=m}
      const a=points[l],b=points[r],f=(d-a.d)/(b.d-a.d)
      return {x:a.x+f*(b.x-a.x),y:a.y+f*(b.y-a.y),d,i:l}
    }
    function at(t){
      t=Math.max(times[0],Math.min(t,times.at(-1)))
      let i=0
      while(i<marks.length-2&&marks[i+1].t<=t)i++
      const a=marks[i],b=marks[i+1],u=(t-a.t)/(b.t-a.t)
      // Ease into the named stops, pass through landscape references.
      const blend=[1,3,6,7,9].includes(a.t)?.45:0
      const next=[1,3,6,7,9].includes(b.t)?.45:0
      const span=b.d-a.d
      const s0=blend?blend*Math.min(span,a.d-marks[i-1].d):0
      const s1=next?next*Math.min(span,marks[i+2].d-b.d):0
      const result=sample(a.d+smooth(u)*span+u*(1-u)*((1-u)*s0-u*s1))
      result.width=widths[i]+smooth(u)*(widths[i+1]-widths[i])
      return result
    }
    const labels=marks.map(({d,t},i)=>({...sample(d),t,text:guides[i],site:[0,2,4,12,13].includes(t)}))
    return {at,points,labels,sample,length,terrainNames,start:times[0],end:times.at(-1)}
  }
}

// A short pause on arrival. Use one position for ground, feet and camera.
function storyBeat(scene){
  for(const stop of rests){
    const delta=scene-stop
    if(delta<0&&delta>-.09){
      const u=-delta/.09
      return stop-.09*u*u*(2-u)
    }
    if(delta>=0&&delta<.24){
      if(delta<.084)return stop
      const u=(delta-.084)/.156
      return stop+.24*u*u*(2.35-1.35*u)
    }
  }
  return scene
}

// Lay out the train by distance along the route, in screen pixels. Each link
// samples its own stretch of terrain. A small lateral bias keeps upright
// figures readable when the road runs almost due north or south.
function orientation(clock,offset=0){
  const delay=.017+Math.abs(offset)*.00016
  if(clock>=12)return clock<14||clock>=17&&clock<20+delay?1:-1
  return clock>=8+delay&&clock<11+delay?1:-1
}
function formation(route,scene,clock,pixels,scale,mini){
  const {at,sample}=route,here=at(scene)
  const group=new Map([[0,[0,0,orientation(clock)]]])
  const role=cast(scene)
  const gaps=mini?[108,206]:[49,140,213,268]
  if(role==='lot'&&mini)gaps.push(268)
  if(stationary(scene)){
    if(role==='tent')gaps.push(...(mini?[268,324]:[324]))
    for(const gap of gaps)group.set(-gap,[gap*scale,0,-1])
    return group
  }
  const lastTurn=scene>=20?20:scene>=12?12:scene>=11?11:scene>=8?8:0
  const start=at(Math.max(route.start,lastTurn)).d
  function trail(d,origin){
    if(d>=origin)return sample(d)
    const p=sample(origin),q=sample(origin+Math.min(14,route.length-origin))
    return {x:p.x+(q.x-p.x)*(d-origin)/(q.d-origin),y:p.y+(q.y-p.y)*(d-origin)/(q.d-origin)}
  }
  let x=0,y=0,last=0
  for(const gap of gaps){
    const span=(gap-last)*scale
    const bearing=(origin,sign)=>{
      const p=trail(here.d-last*scale/pixels,origin)
      const q=trail(here.d-gap*scale/pixels,origin)
      const tilt=Math.atan2((q.y-p.y)*pixels*.86,Math.abs(q.x-p.x)*pixels+span*.49)
      return sign<0?tilt:Math.PI-tilt
    }
    let angle=bearing(start,east(scene)?1:-1)
    if([8,11,20].includes(scene)&&clock<scene+.084){
      const prev=scene===8?bearing(0,-1):bearing(at(scene===11?8:17).d,1)
      const phase=Math.min(1,Math.max(0,(clock-scene-gap*.00007)/.064))
      const delta=angle-prev
      angle=prev+Math.atan2(Math.sin(delta),Math.cos(delta))*phase*phase*(3-2*phase)
    }
    x+=Math.cos(angle)*span
    y+=Math.sin(angle)*span
    group.set(-gap,[x,y,orientation(clock,-gap)])
    last=gap
  }
  return group
}

function drawMapCompany(canvas,camera,route,scene,overview,clock,visibility,atlas,stops) {
  const box=canvas.getBoundingClientRect(),m=camera.getScreenCTM()
  if(!box.width||!box.height||!m||m.a<=0)return
  const ratio=Math.min(2,window.devicePixelRatio||1)
  const width=Math.round(box.width*ratio),height=Math.round(box.height*ratio)
  const road=document.getElementById('routeInk')
  for(const sheet of [canvas,road]){
    if(sheet.width!==width||sheet.height!==height){sheet.width=width;sheet.height=height}
    const ctx=sheet.getContext('2d')
    ctx.setTransform(ratio,0,0,ratio,0,0)
    ctx.globalAlpha=1
    ctx.clearRect(0,0,box.width,box.height)
    ctx.lineJoin=ctx.lineCap='round'
  }
  const c=road.getContext('2d'),actors=canvas.getContext('2d')
  canvas.style.opacity=String(visibility)
  road.style.opacity=overview?'1':String(visibility)
  const screen=p=>[m.a*p.x+m.e-box.left,m.d*p.y+m.f-box.top]
  const here=route.at(scene),[x,y]=screen(here)
  const compact=box.width<570||box.height<350
  const scale=(overview?.155:Math.min(.36,(compact?.188:.218)+.009*m.a))
  const mini=overview||compact
  const offsets=formation(route,scene,clock,m.a,scale,mini)
  function pose(offset,base){
    const [dx,dy,look]=offsets.get(offset)
    return [x+dx,y-6+dy+(base-180)*scale,look]
  }
  // Start fresh at the Nile and at the former camp. Keep earlier progress
  // faint on the overview so a retraced route never looks complete at once.
  const begin=scene<8?0:scene<11?8:scene<12?11:scene<14?12:scene<20?route.start:scene<21?20:21
  const end=begin===0?8:begin===8?11:begin===11?12:begin===17?20:route.end
  const start=route.at(begin),finish=route.at(end)
  const roadPath=new Path2D(),past=new Path2D()
  roadPath.moveTo(...screen(start));past.moveTo(...screen(start))
  for(let i=0;i<route.points.length;i++){
    const p=route.points[i]
    if(scene<route.start)break
    if(p.d<start.d)continue
    if(p.d>finish.d)break
    roadPath.lineTo(...screen(p))
    if(i<=here.i)past.lineTo(...screen(p))
  }
  past.lineTo(x,y)
  const stroke=(path,tint,w,dash=[])=>{
    c.setLineDash(dash);c.strokeStyle=tint;c.lineWidth=w;c.stroke(path);c.setLineDash([])
  }
  const fine=overview?.72:1
  // Several accounts can share the same ground. Start a fresh path for
  // each, even at small scales. Never draw a road to the next narrator.
  if(overview){
    for(const track of atlas.tracks){
      if(!track.length)continue
      const time=track===route&&scene>=track.start?begin:scene
      const seen=new Path2D(),later=new Path2D()
      const split=track.at(time)
      seen.moveTo(...screen(track.points[0]))
      later.moveTo(...screen(split))
      for(const point of track.points){
        if(point.d<=split.d)seen.lineTo(...screen(point))
        else later.lineTo(...screen(point))
      }
      seen.lineTo(...screen(split))
      const lot=track.start===16
      stroke(later,'#121d26be',3.5,[3,5])
      stroke(later,lot?'#a2e8e4':'#f9e3bba3',1.65,[3,5])
      stroke(seen,'#17202ad9',4.4)
      stroke(seen,lot?'#83d8d1':'#efb363',2.35)
    }
  }
  stroke(roadPath,'#231c19cd',5*fine,[5,7])
  stroke(roadPath,'#fff2cb',2.2*fine,[5,7])
  stroke(past,'#261907e0',6*fine)
  stroke(past,route.start===16?'#48b9b1':'#ec9e37',3.6*fine)
  stroke(past,route.start===16?'#c3fff4':'#ffe096',1.45*fine)
  function dot(u,v,r,fill,line,w){
    c.fillStyle=fill;c.strokeStyle=line;c.lineWidth=w
    c.beginPath();c.arc(u,v,r,0,2*Math.PI);c.fill();c.stroke()
  }
  const busy=Array.from(offsets.keys(),offset=>{
    const [u,v]=pose(offset,180)
    return [u-61*scale,v-136*scale,u+61*scale,v+24*scale]
  })
  for(const el of document.querySelectorAll('#ruler,#conditional,#journeyKey,#stage .me-zoom,#whereBook,#legendBook,#restoreBook')){
    if(!el.getClientRects().length)continue
    const r=el.getBoundingClientRect()
    busy.push([r.left-box.left-4,r.top-box.top-4,r.right-box.left+4,r.bottom-box.top+4])
  }
  const font=compact?16:21
  // Stable landmarks in overview. Neither the progress line nor a passing
  // party should make the buttons swap sides under a finger.
  if(overview){
    const bounds=busy.slice(offsets.size)
    const {width:w,height:h}=box
    const short=h<280
    const line=new Path2D()
    const marks=stops.map(s=>({...s,xy:screen(s.point),size:s.button.offsetWidth}))
    for(const {xy:[u,v]} of marks)bounds.push([u-8,v-10,u+8,v+8])
    for(const {button,xy:[u,v],size,side,point} of marks){
      const half=size/2
      const left=[u-half-14,v+4],right=[u+half+14,v+4]
      const top=[u,v-52],bottom=[u,v+(point.t===7&&!short?45:38)]
      const options=side==='lowerLeft'?[[left[0],v+17],[right[0],v+18],left,right,bottom,top]:
        side==='upperLeft'?[[left[0],v-27],left,top,right,bottom]:
        side==='right'?[right,[left[0],v-5],[left[0],v-6],[left[0],v+5],left,top,bottom]:side==='top'?[top,right,left,bottom]:[bottom,left,right,top]
      const shifts=short?[0,-15,15]:[0,16,-19,32]
      let spot
      for(const shift of shifts){
        for(const [a,b] of options){
          const l=Math.max(4,Math.min(w-size-4,a-half)),t=b-22+shift
          if(t<1||t+44>h-1||Math.abs(l+half-u)>half+24)continue
          if(bounds.some(([xa,ya,xb,yb])=>l<xb&&l+size>xa&&t<yb&&t+44>ya))continue
          spot=[Math.round(l),Math.round(t)]
          break
        }
        if(spot)break
      }
      if(button.style.visibility!==(spot?'visible':'hidden'))button.style.visibility=spot?'visible':'hidden'
      if(!spot)continue
      const [l,t]=spot
      bounds.push([l-3,t,l+size+3,t+44])
      if(button.style.left!==l+'px')button.style.left=l+'px'
      if(button.style.top!==t+'px')button.style.top=t+'px'
      line.moveTo(u,v)
      line.lineTo(Math.max(l+6,Math.min(l+size-6,u)),Math.max(t+13,Math.min(t+31,v)))
    }
    stroke(line,'#0c18229c',2.75)
    stroke(line,'#ffe0abbe',1)
    for(const {xy:[u,v],point} of marks){
      if(point.site)dot(u,v,compact?4:5,'#ffdea2','#312315',1.8)
    }
  }
  const labels=overview?[]:[...route.labels]
  for(const a of labels.sort((a,b)=>Number(b.site)-Number(a.site)||Math.abs(a.t-scene)-Math.abs(b.t-scene))){
    if(scene<route.start&&a.t>route.start)continue
    if(a.t>end||a.t<begin)continue
    const [u,v]=screen(a)
    if(u<5||u>box.width-5||v<6||v>box.height-6)continue
    if(a.t===14&&route.end===14){
      c.setLineDash([3,5])
      c.strokeStyle='#ffdda5';c.lineWidth=1.5
      c.fillStyle='#ffde961a';c.beginPath()
      c.ellipse(u,v,Math.min(m.a*19,93),Math.min(m.a*10,52),-.19,0,Math.PI*2)
      c.fill();c.stroke();c.setLineDash([])
    }else if(a.site)dot(u,v,5,'#ffdea2','#312315',2)
    else if(!overview){
      c.setLineDash([2,4]);dot(u,v,11,'#ebc6711a','#ffdf9a',1.5);c.setLineDash([])
    }
    const fs=a.site?font:font-2
    c.font=(a.site?'700 ':'600 ')+fs+'px alegreya,Georgia,serif'
    const text=a.text,w=c.measureText(text).width+8,h=fs+7
    const first=a.t===7?[u-w-18,v-h/2]:[u+14,v-h/2]
    for(const [l,top] of [first,[u+14,v-h/2],[u-w-14,v-h/2],[u-w/2,v+15],[u-w/2,v-h-15],[u-w/2,v+30]]){
      if(l<6||l+w>box.width-6||top<6||top+h>box.height-6)continue
      if(busy.some(([xa,ya,xb,yb])=>l<xb&&l+w>xa&&top<yb&&top+h>ya))continue
      busy.push([l-6,top-5,l+w+6,top+h+5])
      c.textBaseline='middle';c.lineWidth=3.5;c.strokeStyle='#102330'
      c.strokeText(text,l+4,top+h/2)
      c.fillStyle=a.site?'#fff5dc':'#ffe6b5';c.fillText(text,l+4,top+h/2)
      break
    }
  }
  if(!overview){
    c.font='600 '+(font-2)+'px alegreya,Georgia,serif'
    c.textAlign='center';c.textBaseline='middle'
    for(const {pos:[px,py],text} of route.terrainNames){
      const [u,v]=screen({x:px,y:py})
      const r=c.measureText(text).width/2+6
      if(u-r<8||u+r>box.width-8||v<18||v>box.height-18)continue
      if(busy.some(([l,t,h,b])=>u+r>l&&u-r<h&&v+18>t&&v-18<b))continue
      if(route.points.some(p=>Math.abs(p.x-px)*m.a<r&&Math.abs(p.y-py)*m.a<15))continue
      busy.push([u-r,v-19,u+r,v+19])
      c.strokeStyle='#132738';c.lineWidth=3.2;c.strokeText(text,u,v)
      c.fillStyle='#cee4e6';c.fillText(text,u,v)
    }
    c.textAlign='start'
  }
  if(overview)c.globalAlpha=visibility
  const role=cast(scene)
  for(const offset of offsets.keys()){
    if(role==='lot'&&!mini&&offset===-268)continue
    if((role==='pair'||role==='field')&&offset!==0&&offset!==(mini?-108:-140))continue
    const [u,v]=pose(offset,180)
    const halo=c.createRadialGradient(u,v-45*scale,0,u,v-45*scale,100*scale)
    halo.addColorStop(0,'#ffecbfe6');halo.addColorStop(.58,'#ffe2a994');halo.addColorStop(1,'#ffdfa200')
    c.fillStyle=halo;c.fillRect(u-101*scale,v-146*scale,202*scale,202*scale)
  }
  drawCompany(actors,stageBeat(scene),scale,pose,orientation(clock),mini,role,clock)
  if(scene<13.75||scene>=14)dot(x,y,4,'#ffce69','#2c1b10',1.8)
}

// Entry points share the same W13 instance, canvas pair and clock. The relief
// strips are lazy and disposable. They never block the ordinary atlas boot.
function installCaravan({map,camera,places,main,dlg,travel,currentStep,reset,notify}) {
 const el=id=>document.getElementById(id)
 const leaves=[
   ['ur','Ур','Из Ура Халдейского','Бытие 11:31','Ур · южная версия','Фарра берёт с собой сына Аврама, невестку Сару и внука Лота. Они покидают Ур Халдейский, чтобы идти в землю Ханаанскую.'],
   ['view-middle','Евфрат','У Евфрата','География','Средний Евфрат','Среди сухих холмов тянется речная долина. Если семья вышла из южного Ура, она могла идти вдоль Евфрата. Промежуточные стоянки в Бытии не названы.'],
   ['harran','Харран','Из Харрана','Бытие 11:32 · 12:4–5','Харран','В Харране умирает Фарра. По слову Господа Аврам отправляется дальше вместе с Сарой и Лотом. Авраму семьдесят пять лет.'],
   ['view-bekaa','Бекаа','Долина Бекаа','География','Долина Бекаа','Между Ливаном и Антиливаном лежит длинная долина. Так выглядит один из горных проходов Леванта. Писание не уточняет, каким путём Аврам вошёл в Ханаан.'],
   ['samaria','Сихем','Сихем · дубрава Море','Бытие 12:6–7','Сихем и Иордан','Аврам доходит до Сихема, до дубравы Море. Господь является ему и обещает отдать эту землю его потомству. Здесь Аврам устраивает жертвенник.'],
   ['negev','Негев','Дальше к югу','Бытие 12:9','Негев','Аврам снимается с места и продолжает переходы на юг, в Негев. В рассказе названа область. Точные места стоянок неизвестны.'],
   ['view-sinai','Синай','Северный Синай','География','Северный Синай','Север Синая лежит между южной частью Ханаана и дельтой Нила. Как именно семья пересекла этот край, книга Бытия не сообщает.'],
   ['nile','Египет','В Египет','Бытие 12:10','Долина Нила','В Ханаане начинается сильный голод. Аврам уходит в Египет, чтобы на время поселиться там. Долина Нила показана для ориентира. Точное место стоянки неизвестно.'],
   ['nile','Из Египта','Возвращение из Египта','Бытие 13:1','Дельта Нила','Аврам выходит из Египта с женой и всем своим имуществом. Вместе с ними идёт Лот. Их путь лежит на юг Ханаана, в Негев.'],
   ['view-sinai','Синай','На пути в Ханаан','География','Северный Синай','Позади остаётся долина Нила. Мы вновь показываем север Синая, чтобы связать Египет и Негев на карте. Точная дорога обратно неизвестна.'],
   ['negev','Негев','Снова в Негеве','Бытие 13:1–3','Негев','Из Негева Аврам идёт от стоянки к стоянке до того места между Вефилем и Гаем, где прежде стоял его шатёр.'],
   ['judea','Вефиль','У прежнего жертвенника','Бытие 13:3–4','Нагорье Ханаана','На месте прежнего жертвенника Аврам призывает имя Господа. Впереди у него расставание с Лотом.'],
   ['hermon','Дан','Погоня до Дана','Бытие 14:13–14','От Мамре к Дану','В Мамре Аврам узнаёт, что Лот в плену. Он вооружает 318 человек, родившихся в его доме, и преследует противника до Дана. Фигурки обозначают отряд.'],
   ['damascus','Хова','К северу от Дамаска','Бытие 14:15–16','Окрестности Дамаска','Ночью Аврам разделяет отряд и нападает на противника. Погоня продолжается до Ховы. Аврам освобождает Лота и других пленников и возвращает имущество. Где именно находилась Хова, неизвестно.'],
   ['judea','Мамре','Три путника у шатра','Бытие 18:1–2','Дубрава Мамре','Прошли годы. Теперь патриарх носит имя Авраам. В жаркий час дня Господь является ему у дубравы Мамре. Авраам видит трёх мужей и спешит им навстречу.'],
   ['dead-sea','Содом','Лот у ворот Содома','Бытие 19:1','Юг Мёртвого моря','Вечером два ангела приходят в Содом. У городских ворот их встречает Лот. Точное место неизвестно. Для этой сцены выбран восточный берег у южной части Мёртвого моря.'],
   ['dead-sea','Цоар','Бегство в Цоар','Бытие 19:15–23','У Мёртвого моря','На рассвете ангелы выводят Лота, его жену и двух дочерей. К восходу солнца Лот достигает Цоара, в Синодальном переводе Сигора. Здесь показан путь Лота. Обе локализации предположительны.'],
   ['negev','Герар','Авраам в Гераре','Бытие 20:1–2','Юг Ханаана','Рассказ возвращается к Аврааму. Он переселяется на юг, между Кадесом и Суром, и на время останавливается в Гераре. Карта показывает один из возможных подходов к городу.'],
   ['negev','Беэр-Шева','Клятва у колодца','Бытие 21:25–33','Беэр-Шева','Авраам говорит с Авимелехом о колодце, который захватили слуги царя. Они заключают союз в Беэр-Шеве, в Синодальном переводе Вирсавии. Авраам призывает здесь имя вечного Бога.'],
   ['judea','Мория','Авраам и Исаак','Бытие 22:2–8','Земля Мория','Авраам берёт Исаака, двух слуг и осла. На третий день он видит место издали. Слуги остаются с ослом. Дальше отец и сын идут вдвоём, Исаак несёт дрова. Связь Мории с Иерусалимом следует традиции.'],
   ['negev','Обратно','В Беэр-Шеву','Бытие 22:11–19','На юг от нагорья','Ангел Господень останавливает Авраама. Вместо сына Авраам приносит в жертву овна. Затем он возвращается к слугам, и они вместе идут в Беэр-Шеву.'],
   ['judea','Махпела','Поле и пещера','Бытие 23:2, 17–20','Окрестности Хеврона','Сарра умирает в Хевроне. Авраам приобретает у Ефрона поле с пещерой Махпела напротив Мамре и хоронит там Сарру. На карте отмечен Хеврон. Время и путь прибытия Авраама не указаны.']
 ]

 const links=[0,null,1,null,2,4,null,5,6,null,6,7,9,10,11,12,13,14,15,16,17,18]
 // Two landscape segments each contain a second selectable story.
 const chapters=leaves.map(([key,name],i)=>[i,name])
 chapters.splice(5,0,[4.45,'Вефиль'])
 chapters.splice(13,0,[11.45,'Мамре'])
 let chapter=0
 const paper=el('caravanFrame'),time=el('bookTime'),play=el('playBook'),views=el('viewsBook')
 const selector=el('area'),art=el('artwork'),body=document.body
 const layer=el('caravanLayer'),actors=el('terrainActors'),read=el('readBook')
 const entries=[el('enterBook'),el('fromSteps')]
 main.append(layer)
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 const total=Number(time.max),segment=total/leaves.length
 let active=false,playing=false,position=0,last=-1,frame=0,lastTick=0,painted=0,lastRead=-1
 let grids=null,request=null,previous=-1,opener=null,terrainOnly=false
 const pad=n=>String(n).padStart(2,'0')
 const narrative=journeyPath(places)
 const overview=el('wholeBook')
 const quiet=el('quietBook'),restore=el('restoreBook')
 const landmarks=el('journeyPlaces')
 const stops=[
   [0,0,'bottom'],[2,2,'top'],[7,7,'bottom'],[12,11.45,'lowerLeft'],
   [13,12,'upperLeft'],[4,4,'right'],[1,1,'bottom']
 ].map(([mark,cue,side])=>{
   const point=narrative.tracks[0].labels.find(a=>a.t===mark)
   const button=document.createElement('button')
   button.type='button'
   button.dataset.cue=String(cue)
   const title=cue===11.45?'Мамре у Хеврона':leaves[cue][2]
   button.title=title
   button.setAttribute('aria-label',point.text+' · '+title)
   const caption=document.createElement('span')
   caption.textContent=point.text
   button.append(caption)
   button.onclick=()=>{
     if(!active||!wide)return
     describe(false)
     jumpTo(cue)
     region()
     play.focus({preventScroll:true})
   }
   return {point,side,button}
 })
 for(const {button} of stops.slice().sort((a,b)=>a.button.dataset.cue-b.button.dataset.cue))landmarks.append(button)
 let wide=false,free=false,manualZoom=1,lastView='',story=-1
 // A paused frame retains its original timeline, including a cut or fade.
 // An explicit chapter selection or seek starts with a fully visible cast.
 let origin=0
 function opacity(){return reduced.matches?1:castVisibility(position/segment,origin)}
 function currentScene(){return storyBeat(position/segment)}
 function placeGroup(){
   if(!active||last<0)return
   const scene=currentScene()
   const route=narrative.track(scene)
   const p=route.at(scene)
   if(stationary(scene)){
     const u=scene-Math.min(21,Math.floor(scene))
     p.width+=8*Math.cos(u*Math.PI)
   }
   const clock=position/segment
   const cut=!reduced.matches&&sceneCuts.find(t=>clock<t&&t-clock<.20)
   const phase=cut?1-(cut-clock)/Math.min(.20,cut-origin):0
   let visibility=opacity()
   const w=main.clientWidth,h=main.clientHeight
   if(!w||!h)return
   const aspect=w/h
   if(!free){
     const ratio=Math.min(2.15,Math.max(.69,aspect*.67))*manualZoom
     const ahead=route.sample(p.d+Math.min(p.width*.16,p.width/aspect*.17))
     let visible=wide?Math.max(1575+Math.max(0,490-w)*1.6,875*aspect):p.width*ratio
     let x=wide?951:p.x+(ahead.x-p.x)*.58
     let y=wide?739:p.y+(ahead.y-p.y)*.45-visible/aspect*.055
     // A camera move links separate accounts. Clear the figures and ink
     // before panning, so they cannot appear to travel through the gap.
     if(cut&&!wide){
       const t=Math.max(0,(phase-1/6)*1.2),f=t*t*(3-2*t)
       const next=narrative.track(cut),q=next.at(cut)
       const look=next.sample(q.d+Math.min(q.width*.16,q.width/aspect*.17))
       if(stationary(cut))q.width+=8
       const dx=q.x+.58*(look.x-q.x)-x,dy=q.y+.45*(look.y-q.y)-q.width*ratio/aspect*.055-y
       visible+=(q.width*ratio-visible)*f+Math.hypot(dx,dy*aspect)*4*f*(1-f)
       x+=dx*f;y+=dy*f
     }
     // The shared engine also updates all atlas labels on every camera move.
     // Quantize only the camera, keeping figure motion independent of its tick.
     const key=[x.toFixed(2),y.toFixed(2),visible.toFixed(2),w,h].join('/')
     if(lastView!==key){lastView=key;map.flyTo(x,y,visible,0)}
   }
   if(cut&&!free)visibility=Math.max(0,1-6*phase)
   drawMapCompany(actors,camera,route,scene,wide,clock,visibility,narrative,stops)
 }
 function frameMap(){
   if(!active)return
   lastView=''
   placeGroup()
 }
 function follow(all=false){
   wide=all;free=false;manualZoom=1
   landmarks.hidden=!wide
   overview.setAttribute('aria-pressed',String(wide))
   overview.title=wide?'Следовать за караваном':'Весь путь'
   overview.setAttribute('aria-label',overview.title)
   el('centerBook').setAttribute('aria-pressed',String(!wide&&!free))
   frameMap()
 }
 function region(){follow(false)}
 overview.onclick=()=>follow(!wide)
 // Respect manual exploration. The crosshair resumes tracking where the
 // visitor left off. Do not trap pointer or wheel input in a second engine.
 function explore(){
   if(!active||free)return
   free=true;wide=false
   landmarks.hidden=true
   placeGroup()
   overview.setAttribute('aria-pressed','false')
   overview.title='Весь путь'
   overview.setAttribute('aria-label',overview.title)
   el('centerBook').setAttribute('aria-pressed','false')
   pause()
 }
 const viewport=main.querySelector('.me-canvas')
 let press
 viewport.addEventListener('pointerdown',e=>{press=[e.clientX,e.clientY]},{passive:true})
 viewport.addEventListener('pointermove',e=>{
   if(press&&e.buttons&&!free&&Math.hypot(e.clientX-press[0],e.clientY-press[1])>=5)explore()
 },{passive:true})
 viewport.addEventListener('touchstart',e=>{if(e.touches.length===2)explore()},{passive:true})
 viewport.addEventListener('wheel',explore,{passive:true})
 main.addEventListener('click',e=>{
   const button=e.target.closest('[data-zoom]')
   if(!button||!active||free)return
   if(wide&&button.dataset.zoom==='out'){e.stopPropagation();return}
   if(wide){e.stopPropagation();region();return}
   if(!['in','out'].includes(button.dataset.zoom))return
   e.stopPropagation()
   manualZoom=Math.max(.35,Math.min(3,manualZoom*(button.dataset.zoom==='in'?.8:1.25)))
   frameMap()
 },true)
 function clean(on){
   body.classList.toggle('quiet-book',on)
   landmarks.inert=on
   if(active){
     if(free)region()
     const control=on?restore:quiet
     control.focus({preventScroll:true})
     if(on&&!playing&&!reduced.matches&&position<total)toggle()
     frameMap()
   }
 }
 quiet.onclick=()=>clean(true)
 restore.onclick=()=>clean(false)
 viewport.addEventListener('click',()=>{if(active&&body.classList.contains('quiet-book'))toggle()})
 let speed=1
 el('rateBook').onclick=()=>{
   speed=speed===1?1.5:speed===1.5?2:speed===2?.5:1
   el('rateBook').textContent=String(speed).replace('.',',')+'×'
 }
 const details=el('storyBook')
 function describe(open){
   details.setAttribute('aria-expanded',String(open))
   el('pageNote').hidden=!open
 }
 details.onclick=()=>{
   const open=el('pageNote').hidden
   if(open)pause()
   describe(open)
 }
 function jumpTo(i){
   pause()
   if(free)region()
   move(i*segment);label()
 }
 function paint(){
   if(!active||last<0)return
   const scene=currentScene()
   const blend=passageBlend(scene,last,!reduced.matches)
   if(!terrainOnly&&paper.clientWidth&&paper.clientHeight)drawJourney(paper,scene,grids,blend,playing,position/segment,opacity())
   placeGroup()
   time.value=Math.round(position)
   time.style.setProperty('--pos',(position/total*100)+'%')
   const s=Math.floor(position/10)
   if(s!==lastRead){
     lastRead=s
     const now=Math.floor(s/60)+':'+pad(s%60)
     el('clockBook').textContent=now+' / '+Math.floor(total/600)+':'+pad(total/10%60)
     time.setAttribute('aria-valuetext',el('panoramaName').textContent+' · '+now)
   }
 }
 function label(){
   const text=playing?'Пауза':position===total?'Сначала':reduced.matches?'Кадр':position===0?'В путь':'Дальше'
   play.querySelector('span').textContent=text
   play.setAttribute('aria-label',text)
   play.title=text
   play.querySelector('path').setAttribute('d',playing?'M4 3H8V17H4ZM12 3H16V17H12Z':'M5 3 16 10 5 17Z')
   el('prevBook').disabled=chapter===0
   el('nextBook').disabled=chapter===chapters.length-1
   el('pauseClean').textContent=playing?'Ⅱ':'▶'
 }
 function move(next,initial=false,continuous=false){
   position=Math.min(total,Math.max(0,next))
   if(!continuous)origin=position/segment
   const i=Math.min(leaves.length-1,Math.floor(position/segment))
   const camp=i===4&&position>=segment*4.45
   const mamre=i===11&&position>=segment*11.45
   const event=mamre?8:camp?3:links[i]
   const who=cast(position/segment)
   if(paper.dataset.party!==who){
     const description={guard:'Отряд Аврама',tent:'Шатёр и путники',gate:'Лот встречает двух ангелов',lot:'Семья Лота',ascent:'Авраам, Исаак, слуги и осёл',pair:'Авраам и Исаак',field:'Поле с пещерой',family:'Караван'}
     paper.dataset.party=who
     paper.setAttribute('aria-label','Художественная панорама. '+description[who]+'.')
   }
   if(i!==last||event!==story||initial){
     chapter=chapters.findLastIndex(([t])=>position>=t*segment)
     story=event
     last=i
     lookup.querySelector('span').textContent='Все главы · '+pad(chapter+1)+'/'+chapters.length+' ▾'
     const [key,,title,origin,mapName,note]=leaves[i]
     selector.value=key
     el('conditional').textContent=i<8?'Условный путь':i<11?'Обратно · условно':
       ['К Мамре · условно','Отряд Аврама','Хова · спорно','У Хеврона','Лот · южная версия','Путь Лота · условно','Герар · версия','К колодцу · условно','Мория · традиция','Обратно · условно','У Хеврона'][i-11]
     el('panoramaName').textContent=mamre?'Мамре у Хеврона':camp?'Восточнее Вефиля':title
     el('pageNote').textContent=mamre?'После расставания с Лотом Аврам ставит шатры у дубравы Мамре, близ Хеврона, и строит там жертвенник Господу. На карте отмечен Хеврон. Точное место шатров неизвестно.':camp?'Вефиль остаётся к западу, Гай к востоку. Аврам ставит шатёр, строит жертвенник и призывает имя Господа. Место стоянки показано условно.':note
     el('originStory').textContent=mamre?'Бытие 13:18':camp?'Бытие 12:8':origin
     read.hidden=event===null
     if(read.hidden&&document.activeElement===read)play.focus({preventScroll:true})
     read.textContent='Событие '+(event+1)+' →'
     paper.title=mapName
     main.dataset.journeyScene=String(i)
     for(const [k,btn] of [...views.children].entries())btn.setAttribute('aria-current',String(k===chapter))
     const btn=views.children[chapter]
     views.scrollLeft=btn.offsetLeft-views.clientWidth/2+btn.offsetWidth/2
     lastRead=-1
     label()
   }
   paint()
 }
 function pause(){
   // Freeze the submitted pixels. A second draw of a partially blended
   // landscape can change the frame even with a stationary clock.
   playing=false
   cancelAnimationFrame(frame)
   label()
 }
 function tick(now){
   if(!active||!playing)return
   if(!lastTick){
     // The first callback establishes a time origin, including on resume.
     // Keep the frame still until there is elapsed time to advance.
     lastTick=painted=now
     frame=requestAnimationFrame(tick)
     return
   }
   // Never skip an entire transition after a stalled decode or busy frame.
   // Slow down under sustained load rather than jumping past the next view.
   const dt=Math.max(0,Math.min(160,now-lastTick))
   if(now-painted>=1000/60-1){
     lastTick=painted=now
     const advance=transferStep(position/segment,origin,dt*speed/(100*segment))
     move(position+advance*segment,false,true)
   }
   if(position>=total)pause()
   else frame=requestAnimationFrame(tick)
 }
 function toggle(){
   if(!active)return
   if(playing)return pause()
   if(free)region()
   if(reduced.matches){
     describe(false)
     move(position>=total?0:position+segment/6)
     label()
     return
   }
   if(position>=total)move(0)
   describe(false)
   playing=true;painted=lastTick=0;label()
   frame=requestAnimationFrame(tick)
 }
 function select(i){
   if(i<0||i>=chapters.length)return
   jumpTo(chapters[i][0])
 }
 for(const [i,row] of chapters.entries()){
   const button=document.createElement('button')
   button.type='button'
   button.innerHTML='<i>'+pad(i+1)+'</i>'+row[1]
   button.onclick=()=>select(i)
   views.append(button)
 }

 // A single chapter list generates both the compact rail and the index.
 // It is available on landscape phones even when the rail is hidden.
 const lookup=el('openContents')
 const contents=document.createElement('dialog')
 contents.id='journeyContents'
 contents.setAttribute('aria-labelledby','contentsHeading')
 contents.innerHTML='<header><h2 id="contentsHeading">Путь Авраама</h2><button type="button" aria-label="Закрыть оглавление">×</button></header><nav aria-label="Главы путешествия"></nav>'
 body.append(contents)
 const catalogue=contents.querySelector('nav')
 contents.querySelector('button').onclick=()=>contents.close()
 contents.onclick=e=>{if(e.target===contents)contents.close()}
 for(const [i,[t,short]] of chapters.entries()){
   const button=document.createElement('button')
   const title=t===4.45?'К востоку от Вефиля':t===11.45?'У Хеврона':leaves[t][2]
   const name=t===11?'Жертвенник':t===14?'У шатра':t===20?'Возвращение':short
   button.type='button'
   button.setAttribute('aria-label',pad(i+1)+'. '+title)
   const number=document.createElement('small'),label=document.createElement('span'),full=document.createElement('b')
   number.textContent=pad(i+1);label.textContent=name;full.textContent=title
   button.append(number,label,full)
   button.onclick=()=>{
     contents.close()
     describe(false)
     select(i)
     play.focus({preventScroll:true})
   }
   catalogue.append(button)
 }
 lookup.onclick=()=>{
   pause()
   for(const [i,button] of [...catalogue.children].entries())button.setAttribute('aria-current',String(i===chapter))
   contents.showModal()
   const current=catalogue.children[chapter]
   current.focus({preventScroll:true})
   current.scrollIntoView({block:'center',inline:'nearest'})
 }

 function expand(land){
   terrainOnly=land
   if(land)releaseJourney(paper)
   body.classList.toggle('land-book',land)
   const button=el('landBook')
   button.setAttribute('aria-pressed',String(land))
   button.title=land?'Показать ленту':'Скрыть ленту'
   button.setAttribute('aria-label',button.title)
   paint()
 }
 function show(target){
   opener=target
   previous=currentStep()
   if(dlg.open)dlg.close()
   reset()
   active=true
   body.classList.add('book-open')
   window.scrollTo(0,0)
   updateArt()
   describe(false)
   region()
   const start=previous===3?4.45:previous===6?10:previous===8?11.45:links.indexOf(previous)
   move(start<0?position:start*segment,true)
   play.focus({preventScroll:true})
 }
 function leave(visit=false){
   if(!active)return
   pause()
   active=false;clean(false);expand(false)
   body.classList.remove('book-open')
   delete main.dataset.journeyScene
   window.scrollTo(0,0)
   releaseJourney(paper)
   el('routeInk').width=actors.width=paper.width=1
   const stop=visit?story:previous
   if(stop!=null&&stop>=0){
     travel(stop)
     el('jump').focus({preventScroll:true})
     return
   }
   selector.value=leaves[last][0]
   selector.dispatchEvent(new Event('change'))
   const target=opener?.getClientRects().length?opener:el('sequence')
   target.focus({preventScroll:true})
 }
 async function start(target){
   if(active||request||main.dataset.mapState!=='ready')return
   if(!grids){
     const job=request=new AbortController()
     const timer=setTimeout(()=>job.abort(),15000)
     const label=target.textContent
     target.setAttribute('aria-busy','true');target.textContent='Загрузка…'
     try{
       const response=await fetch(paper.dataset.relief,{signal:job.signal})
       if(!response.ok)throw Error('Missing relief')
       const data=await response.json()
       if(!Array.isArray(data)||data.length!==new Set(journeySheets).size||data.some((v,i)=>
          v.id!==leaves[i][0]||v.size[0]!==768||v.size[1]!==96||atob(v.levels).length!==768*96||
          !Number.isFinite(v.hi-v.lo)||v.hi<=v.lo))throw Error('Invalid terrain')
       grids=data
     } catch {
       if(target===entries[1]&&dlg.open)el('bookProblem').textContent='Панорамы не загрузились. Повторите попытку или выберите событие ниже.'
       else notify('Панорамы не загрузились. Можно открыть карту или повторить попытку.')
       return
     } finally {
       clearTimeout(timer);request=null
       target.removeAttribute('aria-busy');target.textContent=label
     }
     if(!target.getClientRects().length||document.hidden||document.activeElement!==target&&document.activeElement!==body)return
   }
   el('bookProblem').textContent=''
   show(target)
 }
 function updateArt(){
    el('dayBook').textContent=['H','G'].includes(body.dataset.art)?'День':'Ночь'
 }
 el('centerBook').onclick=region
 el('dayBook').onclick=()=>{
   art.selectedIndex=['H','G'].includes(body.dataset.art)?5:7
   art.dispatchEvent(new Event('change'))
 }
 new MutationObserver(updateArt).observe(body,{attributes:true,attributeFilter:['data-art']})
 el('leaveBook').onclick=()=>leave()
 read.onclick=()=>leave(true)
 for(const target of entries)target.onclick=()=>start(target)
 el('prevBook').onclick=()=>select(chapter-1)
 el('nextBook').onclick=()=>select(chapter+1)
 el('pauseClean').onclick=toggle
 el('landBook').onclick=()=>expand(!terrainOnly)
 play.onclick=paper.onclick=toggle
 time.oninput=()=>{pause();if(free)region();move(+time.value);label()}
 time.onpointerdown=pause
 el('aboutBook').onclick=()=>{pause();el('bookDialog').showModal()}
 el('closeAbout').onclick=()=>el('bookDialog').close()
 document.addEventListener('keydown',e=>{
   if(!active||e.altKey||e.metaKey||e.ctrlKey||document.querySelector('dialog[open]'))return
   if(e.key==='Escape'){e.preventDefault();e.stopPropagation();if(body.classList.contains('quiet-book'))clean(false);else if(!el('pageNote').hidden)describe(false);else if(wide||free)region();else if(terrainOnly)expand(false);else leave();return}
   if(e.target===time)return
   if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
     e.preventDefault();e.stopPropagation();select(chapter+(e.key==='ArrowLeft'?-1:1))
     if(views.contains(e.target))views.children[chapter].focus({preventScroll:true})
   }
   if(e.code==='Space'&&(body.classList.contains('quiet-book')||!e.target.closest('button,select,input'))){
     e.preventDefault();e.stopPropagation();toggle()
   }
 },true)
 reduced.addEventListener('change',()=>{if(active){pause();paint()}})
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&active)pause()})
 window.addEventListener('pagehide',()=>{if(active)pause()})
 window.addEventListener('beforeprint',()=>{if(active)pause()})
 new ResizeObserver(paint).observe(paper)
 new ResizeObserver(frameMap).observe(main)
 new ResizeObserver(()=>{if(active&&wide)placeGroup()}).observe(el('legendBook'))
 new MutationObserver(()=>{if(active&&free)placeGroup()}).observe(camera,{attributes:true,attributeFilter:['viewBox']})
}

})();
