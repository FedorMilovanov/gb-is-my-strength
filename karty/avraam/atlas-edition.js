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
    const middle=painted?0:fade((Math.min(zoom,1.35*density)-2)/1.45)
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
      if(sheet.intermediate){
        sheet.state='queued'
        sheet.timer=setTimeout(()=>request(sheet),85)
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
   const km=[500,250,200,100,50,25,20,10,5,2,1].find(k=>pxPerKm*k<=(showDate?57:122))||1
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
  window.addEventListener('beforeprint',()=>{
   if(screenArt===null)screenArt=chosen
   art(5);ruler();main.append(document.querySelector('#ruler'))
  })
  window.addEventListener('afterprint',()=>{
   if(screenArt!==null)art(screenArt)
   screenArt=null;ruler();map.refreshLabels()
  })
}
})();
