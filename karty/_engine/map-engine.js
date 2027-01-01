/**
 * map-engine.js v0.63.0 — reusable biblical map rendering engine. Provenance projection + authored route geometry + viewport-bound panels.
 * v0.53 (§11 P-8/P-9): label-модель v2 — 8 якорей place.labelAnchor + выноски place.leader{dx,dy};
 * labelBg следует за сдвигом текста (фикс разорванных плашек). Legacy side 'l'/'r' полностью совместим.
 *
 * PUBLIC API:
 *   // Data layer (v0.2):
 *   MapEngine.loadRoute(url) -> Promise<NormalizedRoute>
 *   MapEngine.validateRoute(route) -> {ok, errors, warnings, stats}
 *   MapEngine.compareRouteData(a, b) -> {ok, errors, warnings}
 *   MapEngine.normalizeRouteData(data) -> NormalizedRoute
 *   MapEngine.collectPhotoHosts(route) -> string[]
 *
 *   // Rendering layer (v0.3 — NEW):
 *   MapEngine.createMap(container, routeData, opts) -> MapInstance
 *
 *   MapInstance:
 *     .open(id, {preserveView}) — open a dossier, optionally retaining the reading frame
 *     .close()                 — close detail panel
 *     .setStory(storyId)       — filter places by story
 *     .startTour() / .stopTour() — auto-advance through stages
 *     .flyTo(cx, cy, width, ms, {avoidControls}) — animate viewport
 *     .destroy()               — cleanup
 *
 * DESIGN:
 *   - Self-contained: creates all DOM elements internally
 *   - Styleable via CSS custom properties and class names
 *   - No framework dependency
 *   - Works with any route.json conforming to route.schema.json
 */
'use strict';

const MapEngine = (function() {
  const DEFAULTS = { W0: 1900, H0: 1430, minW: 300, maxW: 2600, padX: 450, padY: 380, tourDelay: 2500, kmPerUnit: null, scaleStatus: 'uncalibrated', kmPerDay: 30 };
  const EASE = { outCubic: p => 1 - Math.pow(1 - p, 3) };
  let mapOverlaySequence = 0;

  // Shared route palette and tab vocabulary.
  const STAGE_COLORS = ['#e8c879','#e0813f','#4a9e6e','#cf5b6b','#8b6b4a','#4a80b4'];
  const ROUTE_PATH_COLORS=Object.freeze({gold:STAGE_COLORS[0],lot:STAGE_COLORS[1],war:STAGE_COLORS[3]});
  let baseCssLeaseCount = 0;

  function getStageColor(index=0){
    const parsed=Number(index);
    const normalized=Number.isFinite(parsed)?Math.max(0,Math.trunc(parsed)):0;
    if(STAGE_COLORS[normalized])return STAGE_COLORS[normalized];
    return `hsl(${(38+normalized*47)%360} 48% 58%)`;
  }

  // Match SVG preserveAspectRatio="xMidYMid meet" in every spatial consumer.
  function getViewScale(rect,view){
    const width=Number(rect?.width),height=Number(rect?.height),w=Number(view?.w),h=Number(view?.h);
    return width>0&&height>0&&w>0&&h>0?Math.min(width/w,height/h):0;
  }
  // An oversized viewport can enclose the entire map. The two valid bounds
  // then swap order; clamping against an inverted interval causes a jump.
  function clampViewAxis(start,extent,worldExtent,padding){
    const a=-padding,b=worldExtent+padding-extent;
    return clamp(start,Math.min(a,b),Math.max(a,b));
  }
  function clientPointToView(rect,view,clientX,clientY){
    const width=Number(rect?.width),height=Number(rect?.height);
    const viewW=Number(view?.w),viewH=Number(view?.h);
    if(!(width>0&&height>0&&viewW>0&&viewH>0))return {x:Number(view?.x)||0,y:Number(view?.y)||0};
    const scale=getViewScale(rect,view);
    const offsetX=(width-viewW*scale)/2;
    const offsetY=(height-viewH*scale)/2;
    const localX=Number(clientX)-(Number(rect.left)||0)-offsetX;
    const localY=Number(clientY)-(Number(rect.top)||0)-offsetY;
    return {
      x:(Number(view.x)||0)+clamp(localX/scale,0,viewW),
      y:(Number(view.y)||0)+clamp(localY/scale,0,viewH)
    };
  }

  function hasDistanceScale(kmPerUnit,scaleStatus='approximate'){
    return scaleStatus==='approximate'&&Number.isFinite(kmPerUnit)&&kmPerUnit>0;
  }
  function distanceKm(p1,p2,kmPerUnit=DEFAULTS.kmPerUnit){
    // The historical coefficient is only the default when omitted. An
    // explicitly unavailable scale must never become a number silently.
    if(!hasDistanceScale(kmPerUnit)||![p1?.x,p1?.y,p2?.x,p2?.y].every(Number.isFinite))return NaN;
    return Math.hypot(p2.x-p1.x,p2.y-p1.y)*kmPerUnit;
  }
  function formatApproximateDistance(km){
    return Number.isFinite(km)&&km>=0?'≈ '+Number(km.toPrecision(2))+' км':'Масштаб условный';
  }
  function normalizeCoordinateSpace(input,mapId){
    if(!input||typeof input!=='object')throw new Error('MapEngine: coordinate-space manifest missing');
    if(input.status!=='active')throw new Error('MapEngine: coordinate-space family is not active');
    if(typeof mapId!=='string'||!mapId||input.mapId!==mapId)throw new Error('MapEngine: coordinate-space map identity mismatch');
    if(typeof input.family!=='string'||!input.family.trim())throw new Error('MapEngine: coordinate-space family id missing');
    if(!Array.isArray(input.maps)||input.maps.filter(item=>item===mapId).length!==1)throw new Error('MapEngine: map membership must be unique within its coordinate family');
    const box=String(input.viewBox||'').trim().split(/\s+/).map(Number);
    if(box.length!==4||!box.every(Number.isFinite)||box[0]!==0||box[1]!==0||box[2]<=0||box[3]<=0)throw new Error('MapEngine: unsupported coordinate-space viewBox');
    const W0=Number(input.W0),H0=Number(input.H0),padX=Number(input.pad?.x),padY=Number(input.pad?.y);
    const minW=Number(input.zoom?.minW),maxW=Number(input.zoom?.maxW);
    if(W0!==box[2]||H0!==box[3]||![padX,padY,minW,maxW].every(Number.isFinite)||padX<0||padY<0||minW<=0||maxW<minW)throw new Error('MapEngine: invalid coordinate-space camera contract');
    const kmPerUnit=input.kmPerUnit;
    const scaleStatus=input.scaleStatus??(kmPerUnit==null?'uncalibrated':'approximate');
    if(scaleStatus==='approximate'){
      if(typeof kmPerUnit!=='number'||!Number.isFinite(kmPerUnit)||kmPerUnit<=0)throw new Error('MapEngine: invalid approximate coordinate-space scale');
    }else if(scaleStatus!=='uncalibrated'||kmPerUnit!==null&&kmPerUnit!==undefined){
      throw new Error('MapEngine: invalid or ambiguous coordinate-space scale status');
    }
    return Object.freeze({mapId,family:input.family,viewBox:input.viewBox,W0,H0,padX,padY,minW,maxW,kmPerUnit:scaleStatus==='approximate'?kmPerUnit:null,scaleStatus});
  }
  function resolveCoordinateSpace(registry,mapId){
    if(!registry||!registry.spaces||typeof registry.spaces!=='object')throw new Error('MapEngine: coordinate-space registry missing');
    const matches=Object.entries(registry.spaces).filter(([,space])=>space?.status==='active'&&Array.isArray(space.maps)&&space.maps.includes(mapId));
    if(matches.length!==1)throw new Error('MapEngine: expected exactly one active coordinate family for '+mapId+'; found '+matches.length);
    const [family,space]=matches[0];
    return normalizeCoordinateSpace({...space,mapId,family},mapId);
  }
  function readCoordinateSpacePayload(config={},mapId){
    if(config.coordinateSpace)return normalizeCoordinateSpace(config.coordinateSpace,mapId);
    if(typeof document==='undefined')throw new Error('MapEngine: coordinate-space manifest unavailable outside browser runtime');
    const payload=document.getElementById(config.coordinateSpacePayloadId||'map-coordinate-space');
    if(!payload)throw new Error('MapEngine: coordinate-space manifest missing');
    if(payload.dataset?.mapId!==mapId)throw new Error('MapEngine: coordinate-space payload map identity mismatch');
    const raw=payload.dataset?.coordinateSpaces;
    if(!raw)throw new Error('MapEngine: coordinate-space registry payload is empty');
    let registry;
    try{registry=JSON.parse(raw)}catch(error){throw new Error('MapEngine: invalid coordinate-space registry JSON: '+error.message)}
    return resolveCoordinateSpace(registry,mapId);
  }
  const TAB_LABELS = {story:'Сюжет',bible:'Писание',arch:'Археология',he:'Иврит',dispute:'Дискуссия',sci:'Наука',photos:'Фото',extra:'Библ.контекст'};
  const TAB_KEYS = ['story','bible','arch','he','dispute','sci','photos','extra'];
  const ROUTE_CAPABILITY_VALUES = Object.freeze(['stages','stories','layers','timeline','signature','interpretations','uncertainty','regions']);
  const ROUTE_CAPABILITY_SET = new Set(ROUTE_CAPABILITY_VALUES);
  const ROUTE_ARCHETYPE_VALUES = Object.freeze(['route','political','thematic','territorial','overview']);
  const ROUTE_ARCHETYPE_SET = new Set(ROUTE_ARCHETYPE_VALUES);

  function deriveLegacyRouteCapabilities(data={}){
    const inferred=new Set();
    if(Array.isArray(data?.stages)&&data.stages.length>0)inferred.add('stages');
    if(Array.isArray(data?.stories)&&data.stories.length>0)inferred.add('stories');
    if(Array.isArray(data?.layers)&&data.layers.length>0)inferred.add('layers');
    if(Array.isArray(data?.timeline)&&data.timeline.length>0)inferred.add('timeline');
    if(Array.isArray(data?.regions)&&data.regions.length>0)inferred.add('regions');
    if(data?.signature&&typeof data.signature==='object')inferred.add('signature');
    const places=Array.isArray(data?.places)?data.places:(Array.isArray(data?.places_index)?data.places_index:[]);
    const hasInterpretations=Boolean(
      (data?.scientific_variants&&typeof data.scientific_variants==='object')||
      (data?.variants&&typeof data.variants==='object')||
      places.some(place=>place&&typeof place==='object'&&(
        (typeof place.arch==='string'&&place.arch.trim())||
        (typeof place.dispute==='string'&&place.dispute.trim())
      ))
    );
    if(hasInterpretations)inferred.add('interpretations');
    return ROUTE_CAPABILITY_VALUES.filter(capability=>inferred.has(capability));
  }

  function normalizeRouteCapabilities(data={}){
    const hasDeclared=Object.prototype.hasOwnProperty.call(data||{},'capabilities');
    if(!hasDeclared)return deriveLegacyRouteCapabilities(data);
    const declared=Array.isArray(data?.capabilities)?data.capabilities:[];
    const seen=new Set(declared.filter(value=>typeof value==='string'));
    return ROUTE_CAPABILITY_VALUES.filter(capability=>seen.has(capability));
  }

  function hasRouteCapability(data={},capability){
    return ROUTE_CAPABILITY_SET.has(capability)&&normalizeRouteCapabilities(data).includes(capability);
  }

  // ═══ Regions (v0.62, capability `regions`) — территория ниже маршрутов.
  // Палитра обязана совпадать с scripts/lib/regions-grammar.js (зеркало, не источник:
  // браузер не может require(); источник решений — regions-grammar + route.schema.json).
  const REGION_TINTS = Object.freeze({
    judah: '#c0603f', benjamin: '#d9a441', ephraim: '#6f9a52', manasseh: '#4fa39a',
    dan: '#d98b6a', simeon: '#9a6fa8', gad: '#d98a45', reuben: '#6a86b8',
    asher: '#8f9a52', naphtali: '#d7c24a', zebulun: '#a86fa0', issachar: '#c9b877',
    levi: '#9a7fb0',
    israel: '#6a86b8', judah_k: '#d9a441', other: '#b0a486', edom: '#b07a55',
  });
  // Валидатор для runtime — мягче, чем regions-grammar.js: движок обязан пережить
  // любой ввод; некорректные регионы выкидываются с предупреждением, не броском.
  // Полная грамматика (площадь, знаковое ветвление) — build-time/CI, не здесь.
  const REGION_NUMBER = String.raw`-?(?:\d+(?:\.\d*)?|\.\d+)`;
  const REGION_PAIR = `${REGION_NUMBER},${REGION_NUMBER}`;
  const REGION_RUNTIME_PATH = new RegExp(`^M\\s*${REGION_PAIR}(?:\\s+L\\s*${REGION_PAIR}){2,}\\s+Z\\s*$`);
  function sanitizeRouteRegions(list){
    if(!Array.isArray(list))return [];
    const out=[];const ids=new Set();
    for(const [index,region] of list.entries()){
      if(!region||typeof region!=='object'||Array.isArray(region)){console.warn(`MapEngine regions: regions[${index}] is not an object — skipped`);continue}
      const id=typeof region.id==='string'?region.id:'';
      if(!/^[a-z0-9_-]+$/.test(id)||ids.has(id)){console.warn(`MapEngine regions: regions[${index}] has an invalid or duplicate id — skipped`);continue}
      const d=region.d;
      if(typeof d!=='string'||d.length>65536||!REGION_RUNTIME_PATH.test(d)){console.warn(`MapEngine regions: regions[${index}].d is not a closed M/L polygon — skipped`);continue}
      if(!d.match(new RegExp(REGION_NUMBER,'g')).every(n=>Number.isFinite(Number(n)))){console.warn(`MapEngine regions: regions[${index}].d has a non-finite coordinate — skipped`);continue}
      ids.add(id);
      const tintKey=(typeof region.tint==='string'&&Object.prototype.hasOwnProperty.call(REGION_TINTS,region.tint))?region.tint:undefined;
      if(region.tint!==undefined&&tintKey===undefined){console.warn(`MapEngine regions: regions[${index}].tint is not a palette entry — falling back to 'other'`);}
      const tint=tintKey!==undefined?REGION_TINTS[tintKey]:REGION_TINTS.other;
      const labelPos=Array.isArray(region.labelPos)&&region.labelPos.length===2&&
        Number.isFinite(region.labelPos[0])&&Number.isFinite(region.labelPos[1])?[region.labelPos[0],region.labelPos[1]]:undefined;
      const labelSize=Number.isFinite(region.labelSize)&&region.labelSize>0&&region.labelSize<=64?region.labelSize:6;
      const badge=Number.isInteger(region.badge)&&region.badge>=1&&region.badge<=12?region.badge:undefined;
      out.push({
        id,name:typeof region.name==='string'?region.name:'',d,tint,labelPos,labelSize,badge,
        dossierId:typeof region.dossierId==='string' && /^[a-z0-9_-]+$/.test(region.dossierId) ? region.dossierId : undefined,
        border:region.border==='kingdom'?'kingdom':'tribe',
        era:region.era==='united'||region.era==='divided'?region.era:undefined,
      });
    }
    return out;
  }

  function normalizeRouteArchetype(data={}){
    const value=typeof data?.archetype==='string'?data.archetype.trim():'';
    return ROUTE_ARCHETYPE_SET.has(value)?value:null;
  }

  function projectRouteCapabilities(data={}){
    const route=normalizeRouteData(data);
    const capabilities=normalizeRouteCapabilities(route);
    const active=new Set(capabilities);
    const withStages=active.has('stages');
    const withInterpretations=active.has('interpretations');
    const places=(withStages&&withInterpretations)?route.places:route.places.map(place=>{
      if(!place||typeof place!=='object')return place;
      const projected={...place};
      if(!withStages)delete projected.stage;
      if(!withInterpretations){delete projected.arch;delete projected.dispute}
      return projected;
    });
    const projected={...route,capabilities,places};
    if(!withStages)projected.stages=[];
    if(!active.has('stories'))projected.stories=[];
    if(!active.has('layers'))projected.layers=[];
    if(!active.has('timeline'))projected.timeline=[];
    if(!active.has('regions'))delete projected.regions;
    else if(Array.isArray(projected.regions)){
      // Regional x/y values belong to the historic placement registry. On this
      // surface the outline owns selection, camera and the regional label.
      const linked=new Set(projected.regions.map(r=>r?.dossierId).filter(Boolean));
      if(linked.size)projected.places=places.map(place=>{
        if(!place?.asRegion||!linked.has(place.id))return place;
        const dossier={...place,renderSinglePoint:false};
        delete dossier.x;
        delete dossier.y;
        return dossier;
      });
    }
    if(!active.has('signature'))delete projected.signature;
    if(!withInterpretations){delete projected.scientific_variants;delete projected.variants}
    return projected;
  }

  function clamp(n,a,b){return Math.min(Math.max(n,a),b)}
  function esc(s){return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')}
  // Русская плюрализация счётчиков: 1 место / 2 места / 5 мест / 11 мест / 21 место /
  // 22 места. Своего плюрализатора у движка нет, а window.SiteUtils.pluralRu зависит от
  // порядка загрузки, поэтому функция локальная и без зависимостей. Без неё доступные
  // строки маршрута звучали как «22 мест» и «4 сюжетов».
  function pluralRu(n, one, few, many){
    const mod10 = Number(n) % 10, mod100 = Number(n) % 100;
    if (mod10 === 1 && mod100 !== 11) return one;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
    return many;
  }

  // ── v0.2 DATA LAYER (preserved) ──

  function normalizeRouteData(data={}){
    const places=Array.isArray(data.places)?data.places:(data.places_index||[]);
    const stages=Array.isArray(data.stages)?data.stages:(data.stages_index||[]);
    const ctx=Array.isArray(data.ctx)?data.ctx:(data.ctx_index||[]);
    const stories=Array.isArray(data.stories)?data.stories:[];
    return {...data,places,stages,ctx,stories};
  }

  async function loadRoute(url,opts={}){
    const res=await fetch(url,{credentials:opts.credentials||'same-origin',headers:{Accept:'application/json',...(opts.headers||{})}});
    if(!res.ok)throw new Error(`MapEngine.loadRoute: ${res.status} ${url}`);
    return normalizeRouteData(await res.json());
  }

  async function loadJsonResource(url,opts={}){
    const res=await fetch(url,{credentials:opts.credentials||'same-origin',headers:{Accept:'application/json',...(opts.headers||{})}});
    if(!res.ok)throw new Error(`MapEngine.loadJsonResource: ${res.status} ${url}`);
    return res.json();
  }

  function resolveMountContainer(target){
    if(typeof document==='undefined')return null;
    if(typeof target==='string')return document.querySelector(target);
    return target&&target.nodeType===1?target:null;
  }

  function readArchaeologyProjection(payloadId='map-archaeology-projection'){
    if(typeof document==='undefined')return null;
    const payload=document.getElementById(payloadId);
    if(!payload)return null;
    try{return JSON.parse(payload.dataset?.projection||'null')}
    catch(error){console.error('[map-archaeology] invalid projection payload:',error);return null}
  }

  function bindMapSkipLink(container,selector='[data-map-skip-link]'){
    if(typeof document==='undefined'||!container)return;
    const skipLink=document.querySelector(selector);
    if(!skipLink||skipLink.dataset.mapEngineBound==='1')return;
    skipLink.dataset.mapEngineBound='1';
    skipLink.addEventListener('click',()=>{
      setTimeout(()=>{
        try{container.focus({preventScroll:true})}
        catch(_){try{container.focus()}catch(__){}}
      },0);
    });
  }

  async function mountRoute(target,config={}){
    const container=resolveMountContainer(target||config.container||'#stage');
    if(!container)throw new Error('MapEngine.mountRoute: map container missing');

    bindMapSkipLink(container,config.skipLinkSelector||'[data-map-skip-link]');

    const routeUrl=config.routeUrl||'route.json';
    const resourceEntries=Object.entries(config.resources||{});
    const loaded=await Promise.all([
      loadRoute(routeUrl,config.fetchOptions||{}),
      ...resourceEntries.map(([,url])=>loadJsonResource(url,config.fetchOptions||{}))
    ]);
    let route=loaded[0];
    const resources={};
    resourceEntries.forEach(([key],index)=>{resources[key]=loaded[index+1]});

    if(typeof config.transformRoute==='function'){
      const transformed=await config.transformRoute(route,resources);
      if(transformed)route=transformed;
    }

    let mapOptions=typeof config.mapOptions==='function'
      ? await config.mapOptions(route,resources)
      : {...(config.mapOptions||{})};
    if(!mapOptions||typeof mapOptions!=='object')mapOptions={};
    const coordinateSpace=readCoordinateSpacePayload(config,route?.meta?.id);
    mapOptions={
      ...mapOptions,
      W0:coordinateSpace.W0,H0:coordinateSpace.H0,
      padX:coordinateSpace.padX,padY:coordinateSpace.padY,
      minW:coordinateSpace.minW,maxW:coordinateSpace.maxW,
      kmPerUnit:coordinateSpace.kmPerUnit,scaleStatus:coordinateSpace.scaleStatus,
      coordinateSpace
    };

    if(mapOptions.baseGeoUrl==null){
      const baseGeoUrl=config.baseGeoUrl??route?.meta?.base_geo_url;
      if(baseGeoUrl)mapOptions.baseGeoUrl=baseGeoUrl;
    }
    if(hasRouteCapability(route,'interpretations')){
      if(!Object.prototype.hasOwnProperty.call(mapOptions,'archaeologyProjection')){
        const archaeologyProjection=readArchaeologyProjection(config.archaeologyPayloadId||'map-archaeology-projection');
        if(archaeologyProjection!==null)mapOptions.archaeologyProjection=archaeologyProjection;
      }
    }else{
      delete mapOptions.archaeologyProjection;
    }

    const instance=createMap(container,route,mapOptions);
    if(!instance)throw new Error('MapEngine.mountRoute: createMap returned no instance');

    try{
      if(mapOptions.requiredBaseSelector && !(await instance.baseReady)){
        throw Error('Не удалось загрузить географическую основу карты');
      }
      if(typeof config.afterCreate==='function'){
        await config.afterCreate({container,route,resources,instance,mapOptions});
      }
    }catch(error){
      try{if(typeof instance.destroy==='function')instance.destroy()}catch(cleanupError){console.error('[MapEngine] mount cleanup failed:',cleanupError)}
      throw error;
    }

    container.setAttribute('data-map-state','ready');
    container.setAttribute('aria-busy','false');
    return {container,route,resources,instance,mapOptions};
  }

  function reportMountFailure(container,error,config={}){
    const detail=error&&error.message
      ? 'Не удалось запустить карту: '+error.message
      : 'Не удалось запустить интерактивную карту.';
    const runtime=typeof window!=='undefined'?window.GBMapRuntime:null;
    if(container&&runtime&&typeof runtime.renderFailure==='function'){
      runtime.renderFailure(container,{
        title:config.errorTitle||'Интерактивная карта временно недоступна',
        message:detail
      });
    }else if(container){
      container.setAttribute('data-map-state','error');
      container.setAttribute('aria-busy','false');
    }
    if(typeof config.onError==='function'){
      try{config.onError(error,container)}catch(hookError){console.error('[MapEngine] onError hook failed:',hookError)}
    }
    console.error(`[${config.logLabel||'map'}] MapEngine mount failed:`,error);
  }

  function bootRoute(config={}){
    const start=()=>{
      const container=resolveMountContainer(config.container||'#stage');
      return mountRoute(container,config).catch(error=>{
        reportMountFailure(container,error,config);
        if(config.rethrow===true)throw error;
        return null;
      });
    };
    if(typeof document!=='undefined'&&document.readyState==='loading'){
      return new Promise(resolve=>{
        document.addEventListener('DOMContentLoaded',()=>resolve(start()),{once:true});
      });
    }
    return start();
  }

  function validateRoute(data={}){
    const route=normalizeRouteData(data),errors=[],warnings=[],ids=new Set();
    route.places.forEach((p,i)=>{
      if(!p||!p.id)errors.push(`places[${i}] has no id`);
      if(p&&p.id){if(ids.has(p.id))errors.push(`duplicate place id: ${p.id}`);ids.add(p.id);}
      if(p?.renderSinglePoint===false){
        if(p.x!==undefined||p.y!==undefined)errors.push(`place ${p.id||i}: non-point dossier must not own x/y`);
      }else if(!hasRenderablePoint(p))warnings.push(`place ${p?.id||i}: x/y should be finite numbers`);
    });
    route.stories.forEach(st=>{
      (st.places||st.place_ids||[]).forEach(pid=>{if(!ids.has(pid))errors.push(`story ${st.id}: unknown place ${pid}`);});
      (st.stages||st.stage_ids||[]).forEach(si=>{if(si<0||si>=route.stages.length)errors.push(`story ${st.id}: unknown stage ${si}`);});
    });
    const metaStats=route.meta?.stats||{};
    if(metaStats.places&&metaStats.places!==route.places.length)warnings.push(`meta.stats.places mismatch`);
    if(metaStats.stages&&metaStats.stages!==route.stages.length)warnings.push(`meta.stats.stages mismatch`);
    return {ok:errors.length===0,errors,warnings,stats:{places:route.places.length,stages:route.stages.length,stories:route.stories.length,ctx:route.ctx.length}};
  }

  function compareRouteData(left={},right={}){
    const a=normalizeRouteData(left),b=normalizeRouteData(right),errors=[],warnings=[];
    const idsA=a.places.map(p=>p.id),idsB=b.places.map(p=>p.id);
    if(JSON.stringify(idsA)!==JSON.stringify(idsB))errors.push(`place id drift`);
    if(a.stages.length!==b.stages.length)errors.push(`stage count drift`);
    if(a.stories.length!==b.stories.length)errors.push(`story count drift`);
    a.places.forEach(pA=>{
      const pB=b.places.find(p=>p.id===pA.id);
      if(pB&&(pA.x!==pB.x||pA.y!==pB.y))errors.push(`place coord drift: ${pA.id}`);
    });
    return {ok:errors.length===0,errors,warnings,stats:{places:idsA.length,stages:a.stages.length,stories:a.stories.length}};
  }

  function collectPhotoHosts(route={}){
    const data=normalizeRouteData(route),hosts=new Set();
    data.places.forEach(p=>(p.photos||[]).forEach(ph=>{
      for(const key of['src','thumb']){if(!ph[key]||!/^https?:\/\//.test(ph[key]))continue;try{hosts.add(new URL(ph[key]).origin)}catch(_){}}
    }));
    return [...hosts].sort();
  }

  // Panel model helpers
  // A dossier can describe an area without owning a point. Spatial consumers
  // must use the same predicate; a hidden SVG marker is not a geometry contract.
  function hasRenderablePoint(place){return place?.renderSinglePoint!==false&&Number.isFinite(place?.x)&&Number.isFinite(place?.y)}
  function getPlaceIndex(route,placeId){return (route.places||[]).findIndex(p=>p.id===placeId)}
  function getPlaceById(route,placeId){return (route.places||[]).find(p=>p.id===placeId)}
  // A non-point dossier can belong to a narrative stage without supplying
  // a coordinate for route drawing, framing or measurement.
  // Story-specific readings do not change a marker's geometry, route segment
  // or membership in the chronological overview.
  function narrativeStage(route,place,storyId){
    if(!place)return;
    const state=storyId && getStoryState(route,storyId);
    const local=state?.story?.narrative_stages?.[place.id];
    if(Number.isInteger(local) && route.stages?.[local] &&
       state.placeIds?.includes(place.id) && state.stageIds?.includes(local))return local;
    return place.renderSinglePoint===false && Number.isInteger(place.narrativeStage)
      ? place.narrativeStage : place.stage;
  }
  function getStageForPlace(route,place,storyId){return route.stages?.[narrativeStage(route,place,storyId)]||null}
  function getRelatedPlaceIds(route,placeId){
    const related=[];
    for(const p of(route.places||[])){if(p.related&&p.related.includes(placeId))related.push(p.id)}
    return related;
  }
  function getTabContentKey(place,tab){return place&&place[tab]?tab:null}

  function getPanelModel(route,placeId,storyId){
    const idx=getPlaceIndex(route,placeId);
    const place=idx>=0?route.places[idx]:null;
    return {index:idx,place,stage:getStageForPlace(route,place,storyId),relatedIds:place?getRelatedPlaceIds(route,place.id):[],photoCount:Array.isArray(place?.photos)?place.photos.length:0};
  }

  function getPanelSections(route,placeId,tab,relatedMap){
    const model=getPanelModel(route,placeId),place=model.place;
    return {
      hasStory:!!(place&&place.story),hasBible:!!(place&&place.bible),hasArch:!!(place&&place.arch),
      hasHe:!!(place&&place.he_deep),hasDispute:!!(place&&place.dispute),hasPhotos:!!(place&&Array.isArray(place.photos)&&place.photos.length),
      hasExtra:!!(place&&place.bible_extra),hasRelated:model.relatedIds.length>0,contentKey:place&&place[tab]?tab:null
    };
  }

  function getStoryViewport(data = {}, storyId = 'main', opts = {}) {
    const route = normalizeRouteData(data);
    const worldW=Number(opts.W0)||DEFAULTS.W0,worldH=Number(opts.H0)||DEFAULTS.H0;
    const story = (route.stories || []).find(s => s.id === storyId) || (route.stories || [])[0] || null;
    const explicit = story && (story.viewport || story.cam);
    if (Array.isArray(explicit) && explicit.length >= 3) return explicit;
    if ((!story || story.id === 'main') && route.meta?.viewport_init) {
      const v = route.meta.viewport_init;
      return [v.cx, v.cy, v.w];
    }
    const state = getStoryState(route, storyId);
    const ids = new Set(state?.placeIds || []);
    const places = (route.places || []).filter(p => ids.has(p.id) && !p.asRegion && hasRenderablePoint(p));
    if(Array.isArray(route.regions) && hasRouteCapability(route,'regions')){
      for(const area of route.regions){
        if(!area?.dossierId || !ids.has(area.dossierId) || typeof area.d!=='string' || area.d.length>65536 || !REGION_RUNTIME_PATH.test(area.d))continue;
        for(const m of area.d.matchAll(new RegExp('[ML]\\s*('+REGION_NUMBER+'),('+REGION_NUMBER+')','g'))){
          const x=Number(m[1]),y=Number(m[2]);
          if(Number.isFinite(x)&&Number.isFinite(y))places.push({x,y});
        }
      }
    }
    if (!places.length && route.meta?.viewport_init) {
      const v = route.meta.viewport_init;
      return [v.cx, v.cy, v.w];
    }
    if (!places.length) return [worldW / 2, worldH / 2, worldW];
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    places.forEach(p => {
      minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
    });
    const pad = opts.padding ?? 1.75;
    const minW = opts.minW ?? 420;
    const maxW = opts.maxW ?? (route.meta?.viewport_init?.w || worldW);
    const widthByX = Math.max(minW, (maxX - minX) * pad + 160);
    const widthByY = Math.max(minW, (maxY - minY) * pad * worldW / worldH + 160);
    const w = clamp(Math.max(widthByX, widthByY), minW, maxW);
    return [(minX + maxX) / 2, (minY + maxY) / 2, w];
  }

  function getStoryState(route,storyId){
    const story=(route.stories||[]).find(s=>s.id===storyId);
    return story?{
      story,
      placeIds:story.places||story.place_ids||null,
      focusPlaceIds:story.focus_places||story.focusPlaceIds||null,
      contextPlaceIds:story.context_places||story.contextPlaceIds||null,
      stageIds:story.stages||story.stage_ids||null
    }:null;
  }

  function _defaultStoryId(route){
    return (route.stories||[]).find(s=>s.active_by_default)?.id || (route.stories||[])[0]?.id || 'main';
  }

  function _normalizeMapStateCandidate(route,candidate={},fallbackStoryId){
    const stories=route.stories||[];
    const places=route.places||[];
    const validStory=id=>typeof id==='string'&&stories.some(s=>s.id===id);
    const validPlace=id=>typeof id==='string'&&places.some(p=>p.id===id);
    let story=validStory(candidate.story)?candidate.story:(validStory(fallbackStoryId)?fallbackStoryId:_defaultStoryId(route));
    const place=validPlace(candidate.place)?candidate.place:null;
    if(place){
      const selected=stories.find(s=>s.id===story);
      const selectedIds=new Set(selected?(selected.places||selected.place_ids||places.map(p=>p.id)):places.map(p=>p.id));
      if(!selectedIds.has(place)){
        const containing=stories.find(s=>(s.places||s.place_ids||[]).includes(place));
        if(containing)story=containing.id;
      }
    }
    return {story,place};
  }

  function parseMapStateFromLocation(data={},locationLike={}){
    const route=normalizeRouteData(data);
    const query=new URLSearchParams(String(locationLike.search||'').replace(/^\?/,''));
    const hash=new URLSearchParams(String(locationLike.hash||'').replace(/^#/,''));
    const queryHas=query.has('story')||query.has('place');
    const hashHas=hash.has('story')||hash.has('place');
    const sourceParams=queryHas?query:hash;
    const normalized=_normalizeMapStateCandidate(route,{
      story:sourceParams.get('story'),
      place:sourceParams.get('place')
    },_defaultStoryId(route));
    return {...normalized,hasExplicit:queryHas||hashHas,source:queryHas?'query':(hashHas?'hash':'default')};
  }

  function resolveInitialMapState(data={},locationLike={},savedState=null,viewportOptions={}){
    const route=normalizeRouteData(data);
    const explicit=parseMapStateFromLocation(route,locationLike);
    if(explicit.hasExplicit)return {...explicit,viewport:getStoryViewport(route,explicit.story,viewportOptions)};
    const saved=savedState&&typeof savedState==='object'?savedState:{};
    const savedStoryValid=typeof saved.story==='string'&&(route.stories||[]).some(s=>s.id===saved.story);
    const savedPlaceValid=typeof saved.place==='string'&&(route.places||[]).some(p=>p.id===saved.place);
    if(savedStoryValid||savedPlaceValid){
      const normalized=_normalizeMapStateCandidate(route,saved,_defaultStoryId(route));
      return {...normalized,hasExplicit:false,source:'saved',viewport:getStoryViewport(route,normalized.story,viewportOptions)};
    }
    const normalized=_normalizeMapStateCandidate(route,{},_defaultStoryId(route));
    return {...normalized,hasExplicit:false,source:'default',viewport:getStoryViewport(route,normalized.story,viewportOptions)};
  }

  function buildMapStateUrl(locationLike={},state={}){
    const origin=String(locationLike.origin||'');
    const pathname=String(locationLike.pathname||'/');
    const query=new URLSearchParams(String(locationLike.search||'').replace(/^\?/,''));
    query.delete('story');query.delete('place');
    if(state.story&&state.story!=='main')query.set('story',state.story);
    if(state.place)query.set('place',state.place);
    let hash=String(locationLike.hash||'');
    const hashParams=new URLSearchParams(hash.replace(/^#/,''));
    if(hashParams.has('story')||hashParams.has('place'))hash='';
    const search=query.toString();
    return origin+pathname+(search?'?'+search:'')+hash;
  }


  const MAP_THEME_PALETTES=Object.freeze({
    dark:Object.freeze({id:'dark',bg:'#070a10',panelBg:'rgba(13,17,26,.95)',text:'#e9e4d6',muted:'#9aa2ae',accent:'#e8c879',controlBg:'rgba(0,0,0,.55)',border:'rgba(255,255,255,.12)',labelBg:'rgba(7,10,16,.78)',labelText:'#f4eedd',baseFill:'#0d1d2e',baseOpacity:'0.4',svgFilter:'none'}),
    light:Object.freeze({id:'light',bg:'#e4d8c1',panelBg:'rgba(250,246,236,.98)',text:'#2e2418',muted:'#6b5b47',accent:'#8b5a0b',controlBg:'rgba(255,250,239,.94)',border:'rgba(72,51,27,.25)',labelBg:'rgba(255,249,235,.92)',labelText:'#2d2317',baseFill:'#d7c5a4',baseOpacity:'0.22',svgFilter:'brightness(1.015) saturate(1.035) contrast(1.01)'})
  });

  function getMapThemePalette(theme){return MAP_THEME_PALETTES[theme]||MAP_THEME_PALETTES.dark}

  function normalizeLayerTokens(value){
    const values=Array.isArray(value)?value:[value];
    const out=[];
    const seen=new Set();
    values.forEach(item=>String(item||'').split(/[\s,]+/).forEach(token=>{
      token=token.trim();
      if(token&&!seen.has(token)){seen.add(token);out.push(token)}
    }));
    return out;
  }

  function _layerRefs(layer,a,b){
    const value=layer&&(layer[a]!==undefined?layer[a]:layer[b]);
    return Array.isArray(value)?value:[];
  }

  function getPlaceLayerMembership(data={},place={}){
    const route=normalizeRouteData(data);
    const all=new Set(['main']);
    const any=new Set();
    const stage=Number.isInteger(place.stage)?(route.stages||[])[place.stage]:null;
    if(Number.isInteger(place.stage))all.add('stage-'+place.stage);
    normalizeLayerTokens(stage&&stage.cls).forEach(token=>all.add(token));
    normalizeLayerTokens(place.type).filter(token=>token!=='main').forEach(token=>all.add(token));
    normalizeLayerTokens(place.layers||place.layer).forEach(token=>all.add(token));
    (route.layers||[]).forEach(layer=>{
      const id=String(layer&&layer.id||'').trim();
      if(!id)return;
      if(id==='main')all.add(id);
      const placeIds=_layerRefs(layer,'place_ids','places');
      const stageIds=_layerRefs(layer,'stage_ids','stages');
      const types=_layerRefs(layer,'types','place_types');
      const explicitFacet=placeIds.includes(place.id)||(Number.isInteger(place.stage)&&stageIds.includes(place.stage))||(place.type&&types.includes(place.type))||id===(stage&&stage.cls)||id===place.type;
      if(explicitFacet)all.add(id);
      const story=(route.stories||[]).find(item=>item&&item.id===id);
      if(story&&!explicitFacet){
        const storyPlaceIds=story.places||story.place_ids||[];
        const storyStageIds=story.stages||story.stage_ids||[];
        if(storyPlaceIds.includes(place.id)||(Number.isInteger(place.stage)&&storyStageIds.includes(place.stage)))any.add(id);
      }
    });
    any.forEach(token=>all.delete(token));
    return {all:[...all],any:[...any],tokens:[...new Set([...all,...any])]};
  }

  function getStageLayerMembership(data={},stageIndex){
    const route=normalizeRouteData(data);
    const all=new Set(['main','stage-'+stageIndex]);
    const any=new Set();
    const stage=(route.stages||[])[stageIndex]||{};
    normalizeLayerTokens(stage.cls).forEach(token=>all.add(token));
    normalizeLayerTokens(stage.layers||stage.layer).forEach(token=>all.add(token));
    (route.layers||[]).forEach(layer=>{
      const id=String(layer&&layer.id||'').trim();
      if(!id)return;
      if(id==='main')all.add(id);
      const explicitFacet=_layerRefs(layer,'stage_ids','stages').includes(stageIndex)||id===stage.cls;
      if(explicitFacet)all.add(id);
      const story=(route.stories||[]).find(item=>item&&item.id===id);
      if(story&&!explicitFacet&&((story.stages||story.stage_ids||[]).includes(stageIndex)))any.add(id);
    });
    any.forEach(token=>all.delete(token));
    return {all:[...all],any:[...any],tokens:[...new Set([...all,...any])]};
  }

  function getPlaceOrder(route,storyId,includeCandidates=true){
    const state=getStoryState(route,storyId);
    const places=route.places||[];
    let filtered=places;
    if(state&&state.placeIds){const ids=new Set(state.placeIds);filtered=places.filter(p=>ids.has(p.id))}
    if(!includeCandidates)filtered=filtered.filter(p=>p.type!=='cand');
    return {ids:filtered.map(p=>p.id),indexes:filtered.map(p=>places.indexOf(p)),includeCandidates,storyId,count:filtered.length};
  }

  function auditStoryDefinitions(route){
    const errors=[];
    (route.stories||[]).forEach(st=>{
      const ids=st.places||st.place_ids||[];
      ids.forEach(id=>{if(!(route.places||[]).find(p=>p.id===id))errors.push(`story ${st.id}: place ${id} not found`)});
      for(const [id,index] of Object.entries(st.narrative_stages||{})){
        if(!ids.includes(id)||!Number.isInteger(index)||!route.stages?.[index]||!(st.stages||st.stage_ids||[]).includes(index))
          errors.push(`story ${st.id}: invalid narrative stage for ${id}`);
      }
    });
    return {ok:errors.length===0,errors};
  }

  // ── v0.3 RENDERING LAYER ──

  
    // Marker ripple effect
    function addRipple(parentSvg, cx, cy, color) {
      const ripple = document.createElementNS('http://www.w3.org/2000/svg','circle');
      ripple.setAttribute('cx', cx);
      ripple.setAttribute('cy', cy);
      ripple.setAttribute('r', '6');
      ripple.setAttribute('fill', 'none');
      ripple.setAttribute('stroke', color || '#e8c879');
      ripple.setAttribute('stroke-width', '2');
      ripple.setAttribute('opacity', '0.8');
      ripple.setAttribute('filter', 'url(#me-glow)');
      ripple.style.pointerEvents = 'none';
      (parentSvg || document.querySelector('.me-canvas svg'))?.appendChild(ripple);
      
      let r = 6;
      function animate() {
        r += 2.5;
        const progress = (r-6)/40;
        // Use ease-out cubic for smoother ripple
        const ease = 1 - Math.pow(1 - Math.min(progress, 1), 3);
        ripple.setAttribute('r', 6 + ease * 40);
        ripple.setAttribute('opacity', Math.max(0, 0.8 * (1 - ease)));
        if (r < 48) requestAnimationFrame(animate);
        else ripple.remove();
      }
      requestAnimationFrame(animate);
    }

  function createMap(container, routeData, opts={}) {
    // Validate input
    if (!container) { console.error('MapEngine.createMap: container is required'); return null; }
    if (!routeData || !routeData.places || !routeData.places.length) {
      container.innerHTML = '<div class="me-error" style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;color:#9aa2ae;font-family:Georgia,serif"><div style="font-size:48px;margin-bottom:12px">⚠</div><div style="font-size:16px;color:#e9e4d6;margin-bottom:4px">Карта пуста</div><div style="font-size:12px">route.json не содержит мест для отображения</div></div>';
      return null;
    }
    const route = projectRouteCapabilities(routeData);
    const cfg = {...DEFAULTS, ...opts};
    const routeCapabilities=normalizeRouteCapabilities(route);
    const capabilitySet=new Set(routeCapabilities);
    const hasCapability=capability=>capabilitySet.has(capability);
    const routeArchetype=normalizeRouteArchetype(route);
    if(!hasCapability('interpretations'))cfg.archaeologyProjection=null;
    const semanticZoomConfig = route.meta?.semantic_zoom || route.semantic_zoom || {};
    const semanticOverviewMinW = Number(semanticZoomConfig.overview_min_w ?? semanticZoomConfig.overviewMinW) || cfg.W0 * 0.68;
    const semanticDetailMaxW = Number(semanticZoomConfig.detail_max_w ?? semanticZoomConfig.detailMaxW) || cfg.W0 * 0.34;

    const overlayRuntime = window.OverlayRuntime || window.SiteUtils?.OverlayRuntime || null;
    const mapInstanceToken = ++mapOverlaySequence;
    const mapOwnerStem = `special:map:${String(route.meta?.id || 'map').replace(/[^a-zA-Z0-9_-]+/g, '-')}:${mapInstanceToken}`;
    const introOverlayOwner = `${mapOwnerStem}:intro`;
    const panelOverlayOwner = `${mapOwnerStem}:panel`;
    const photoOverlayOwner = `${mapOwnerStem}:photo`;
    const fallbackOverlayOpeners = new Map();
    const fallbackOverlayOwners = new Set();
    const fallbackOverlayStates = new Map();
    let panelRestoreMarkerOnClose = false;

    function specialInertTargets(exclusions = []) {
      const excluded = new Set(exclusions.filter(Boolean));
      return Array.from(container.children).filter(element => !excluded.has(element));
    }

    function focusSpecialTarget(target) {
      target = typeof target === 'function' ? target() : target;
      if (!target || typeof target.focus !== 'function') return;
      try { target.focus({preventScroll:true}); }
      catch (_) { try { target.focus(); } catch (_) {} }
    }

    function openSpecialOverlay(ownerId, options = {}) {
      if (overlayRuntime?.open) return overlayRuntime.open(ownerId, options);
      // Changing places reuses the same panel. Preserve the outside opener
      // and the original inert state until that panel actually closes.
      const wasOpen = fallbackOverlayOwners.has(ownerId);
      if (wasOpen && fallbackOverlayStates.get(ownerId)?.element === options.element) {
        _tm(() => focusSpecialTarget(options.focusTarget), 0);
        return {ownerId, element:options.element};
      }
      const opener = options.opener || document.activeElement;
      if (opener && opener !== document.body && opener !== document.documentElement) fallbackOverlayOpeners.set(ownerId, opener);
      fallbackOverlayOwners.add(ownerId);
      if (!wasOpen && options.lockScroll !== false) window.SiteUtils?.lockScroll?.(ownerId);
      const element = options.element || null;
      const inertTargets = Array.isArray(options.inertTargets) ? options.inertTargets.filter(Boolean) : [];
      const targetStates = inertTargets.map(target => ({
        target,
        hadInert: target.hasAttribute('inert'),
        ariaHidden: target.getAttribute('aria-hidden'),
      }));
      targetStates.forEach(({target}) => {
        target.setAttribute('inert', '');
        target.setAttribute('aria-hidden', 'true');
      });
      if (element) {
        element.removeAttribute('inert');
        element.setAttribute('aria-hidden', 'false');
      }
      fallbackOverlayStates.set(ownerId, {element, targetStates});
      _tm(() => focusSpecialTarget(options.focusTarget), 0);
      return {ownerId, element};
    }

    function closeSpecialOverlay(ownerId, reason = 'close', options = {}) {
      if (overlayRuntime?.close) return overlayRuntime.close(ownerId, reason, options);
      if (!fallbackOverlayOwners.has(ownerId)) return false;
      fallbackOverlayOwners.delete(ownerId);
      window.SiteUtils?.unlockScroll?.(ownerId);
      const overlayState = fallbackOverlayStates.get(ownerId);
      fallbackOverlayStates.delete(ownerId);
      if (overlayState?.element) {
        overlayState.element.setAttribute('aria-hidden', 'true');
        overlayState.element.setAttribute('inert', '');
      }
      (overlayState?.targetStates || []).forEach(({target, hadInert, ariaHidden}) => {
        if (hadInert) target.setAttribute('inert', ''); else target.removeAttribute('inert');
        if (ariaHidden === null) target.removeAttribute('aria-hidden'); else target.setAttribute('aria-hidden', ariaHidden);
      });
      const opener = fallbackOverlayOpeners.get(ownerId);
      fallbackOverlayOpeners.delete(ownerId);
      if (options.restoreFocus !== false && opener) _tm(() => focusSpecialTarget(opener), 0);
      return true;
    }

    function destroySpecialOverlay(ownerId) {
      if (overlayRuntime?.destroy) return overlayRuntime.destroy(ownerId);
      return closeSpecialOverlay(ownerId, 'destroy', {restoreFocus:false});
    }

    // State: one deterministic transaction before the first render.
    const stateStorageKey='me-map-state-'+(route.meta?.id||'map');
    let savedInitialState=null;
    try{
      const raw=localStorage.getItem(stateStorageKey);
      if(raw)savedInitialState=JSON.parse(raw);
    }catch(e){}
    const viewportOptions={W0:cfg.W0,H0:cfg.H0,minW:cfg.minW,maxW:cfg.maxW};
    const initialState = resolveInitialMapState(route, location, savedInitialState,viewportOptions);
    const initialPlaceId = initialState.place;
    let activePlaceId = null;
    let activeStoryId = initialState.story;
    container.setAttribute('data-active-story',activeStoryId);
    function activeMinViewWidth(){
      const authored=matchMedia('(max-width:560px)').matches
        ?route.meta?.mobile_story_min_widths?.[activeStoryId]
        :route.meta?.story_min_widths?.[activeStoryId];
      const parsed=Number(authored);
      return Number.isFinite(parsed)&&parsed>0?Math.min(cfg.minW,parsed):cfg.minW;
    }
    let touring = false;
    let tourStepIdx = 0;
    let rafId = null;
    let activeFlight = null;
    let guidedFrame = null;
    function cancelFlight(){
      cancelAnimationFrame(rafId);
      rafId = null;
      activeFlight = null;
      guidedFrame = null;
    }
    let dragState = null;
    let tourTimer = null;
    let view = {x:0, y:0, w:cfg.W0, h:cfg.H0};

    function getState() {
      return { place: activePlaceId, story: activeStoryId };
    }

    const layerDefinitions=[...(opts.layers||route.layers||[])];
    if(route.signature&&route.signature.type)layerDefinitions.push({id:'signature',label:route.signature.label||'Сигнатура',color:'#e8c879',on:true,selector:'#me-signature'});
    const layerState=new Map(layerDefinitions.filter(layer=>layer&&layer.id).map(layer=>[String(layer.id),layer.on!==false]));
    // Facets the reader switched by hand. A story may reveal its own places when
    // an untouched facet is off, but an explicit choice must survive a story change.
    const explicitLayerChoices=new Set();
    const themeStorageKey='me-map-theme';
    let activeTheme='dark';
    try{activeTheme=localStorage.getItem(themeStorageKey)==='light'?'light':'dark'}catch(e){}
    
    // Cleanup tracking
    const _listeners = [];
    const _timers = [];
    const _intervals = new Set();
    let baseController = null;
    let scaleResizeObserver = null;
    let baseCssLeaseActive = false;
    let cleanupComplete = false;
    // Declared with the rest of the map state: the boot path applies the palette
    // before the label-declutter section below is evaluated, and that early call
    // must not hit the temporal dead zone.
    let labelDeclutterFrame = 0;
    let legendObserver = null;
    function _on(el, ev, fn, opts) { el.addEventListener(ev, fn, opts); _listeners.push({el, ev, fn, opts}); }
    function _tm(fn, ms) { const t = setTimeout(fn, ms); _timers.push(t); return t; }
    function _ti(fn, ms) { const t = setInterval(fn, ms); _intervals.add(t); return t; }
    function _stopInterval(t) { if (_intervals.delete(t)) clearInterval(t); }
    
    // Haptic feedback
    function haptic(ms = 15) {
      try { if (navigator.vibrate) navigator.vibrate(ms); } catch(e) {}
    }

    function _cleanupAll() {
      if(cleanupComplete)return;
      cleanupComplete=true;
      _listeners.forEach(l => { try { l.el.removeEventListener(l.ev, l.fn, l.opts); } catch(e) {} });
      _listeners.length = 0;
      _timers.forEach(t => clearTimeout(t));
      _timers.length = 0;
      _intervals.forEach(_stopInterval);
      cancelFlight();
      cancelAnimationFrame(labelDeclutterFrame);
      if (tourTimer) clearTimeout(tourTimer);
      baseController?.abort();
      scaleResizeObserver?.disconnect();
      scaleResizeObserver = null;
      legendObserver?.disconnect();
      legendObserver = null;
      if(baseCssLeaseActive){
        baseCssLeaseActive=false;
        baseCssLeaseCount=Math.max(0,baseCssLeaseCount-1);
        if(baseCssLeaseCount===0){
          const css=document.getElementById('me-base-css');
          if(css)css.remove();
        }
      }
    }
    const initVp = initialState.viewport || [cfg.W0/2,cfg.H0/2,cfg.W0];
    const rawCx=Number(initVp[0]),rawCy=Number(initVp[1]),rawW=Number(initVp[2]);
    const initCx=Number.isFinite(rawCx)?rawCx:cfg.W0/2;
    const initCy=Number.isFinite(rawCy)?rawCy:cfg.H0/2;
    const initW=clamp(Number.isFinite(rawW)&&rawW>0?rawW:cfg.W0,activeMinViewWidth(),cfg.maxW);
    const initH=initW*cfg.H0/cfg.W0;
    view={
      x:clamp(initCx-initW/2,-cfg.padX,cfg.W0+cfg.padX-initW),
      y:clamp(initCy-initH/2,-cfg.padY,cfg.H0+cfg.padY-initH),
      w:initW,h:initH
    };

    // ── DOM construction ──

    // Inject base CSS
    if(!document.getElementById('me-base-css')){
      const css=document.createElement('style');
      css.id='me-base-css';
      css.textContent=`
/* === MAP ENGINE v0.25 CSS === */
/* Base */
.me-map{position:relative;width:100%;height:100%;overflow:hidden;overscroll-behavior:contain;background:var(--me-bg,#070a10);color:var(--me-text,#e9e4d6);user-select:none;font-family:Georgia,'Times New Roman',serif;transition:background .35s ease,color .35s ease}
.me-map *{box-sizing:border-box}
.me-canvas{position:absolute;inset:0;cursor:grab;will-change:transform;touch-action:none}.me-canvas svg{will-change:transform;filter:var(--me-svg-filter,none);transition:filter .35s ease}
.me-canvas:active{cursor:grabbing}
/* Regions remain decorative unless explicitly linked to an area dossier. */
.me-regions [role="button"]{cursor:pointer;pointer-events:visiblePainted}
.me-regions [data-map-match] .region-border,.me-regions [role="button"]:focus-visible .region-border,.me-regions [aria-expanded="true"] .region-border{stroke:var(--me-text,#fff);stroke-width:3px;stroke-dasharray:none}
.me-regions [role="button"]:hover .region-fill,.me-regions [aria-expanded="true"] .region-fill{fill-opacity:.94}
.me-regions [data-story-active="0"]{opacity:.16;pointer-events:none}
.me-regions path.region-fill{fill-opacity:.62;transition:fill-opacity .25s ease}
.me-regions path.region-border{fill:none;stroke-opacity:.75;stroke-linejoin:round;vector-effect:non-scaling-stroke}
.me-regions path.region-border-k{stroke-width:1.8px;stroke-opacity:.9}
.me-regions path.region-border-t{stroke-dasharray:5 3.5;stroke-width:1.3px}
.me-regions .region-name{fill:#e9dfc0;font-family:Georgia,serif;letter-spacing:.13em;opacity:.92;paint-order:stroke;stroke:rgba(13,24,38,.72);stroke-width:3.2px;stroke-linejoin:round;pointer-events:none}
.me-regions .region-badge{fill-opacity:.92;stroke:#ecdcb4;stroke-opacity:.8;stroke-width:1px;vector-effect:non-scaling-stroke;pointer-events:none}
.me-regions .region-badge-t{fill:#fffdf4;font-family:Georgia,serif;font-weight:700;pointer-events:none}
.me-canvas svg{width:100%;height:100%;display:block;touch-action:none}

/* Header */
.me-header{position:absolute;top:0;left:0;right:0;padding:12px 16px;z-index:10;pointer-events:none;display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap}
.me-header>*{pointer-events:auto}
.me-back{display:inline-flex;align-items:center;justify-content:center;gap:6px;color:#9aa2ae;font-size:10px;letter-spacing:.15em;text-transform:uppercase;text-decoration:none;padding:11px 16px;min-height:44px;border-radius:999px;background:rgba(0,0,0,.5);border:1px solid rgba(255,255,255,.1);backdrop-filter:blur(8px);transition:color .2s}
.me-back:hover{color:#e8c879}
.me-title{color:#fff;font-size:22px;line-height:1.2;text-shadow:0 2px 8px rgba(0,0,0,.6)}
.me-title-he{color:#e8c879;font-size:15px;letter-spacing:.2em;margin-top:2px;direction:rtl;text-shadow:0 2px 6px rgba(0,0,0,.5)}
.me-subtitle{color:#9aa2ae;font-size:11px;margin-top:2px}

/* Story chips */
.me-stories{position:absolute;top:10px;right:286px;max-width:calc(100% - 690px);display:flex;gap:6px;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;overscroll-behavior-x:contain;padding-bottom:3px}.me-stories::-webkit-scrollbar{display:none}
.me-story-chip{padding:10px 14px;min-height:44px;border-radius:999px;border:1px solid rgba(255,255,255,.1);background:rgba(0,0,0,.5);color:#9aa2ae;font-size:11px;cursor:pointer;backdrop-filter:blur(8px);transition:all .2s;font-family:inherit;white-space:nowrap;display:inline-flex;align-items:center;justify-content:center}
.me-story-chip:hover{border-color:rgba(255,255,255,.3);color:#e9e4d6}
.me-story-chip:focus-visible{outline:2px solid currentColor;outline-offset:-3px}
.me-story-chip--active{background:rgba(232,200,121,.2);color:#e8c879;border-color:rgba(232,200,121,.4)}

/* Stage dots */
.me-stages{position:absolute;bottom:8px;right:8px;z-index:10;display:flex;gap:8px;padding:6px 14px;border-radius:999px;background:rgba(0,0,0,.6);border:1px solid rgba(255,255,255,.1);backdrop-filter:blur(8px)}
.me-stage-dot{display:flex;align-items:center;gap:4px;font-size:10px;color:#9aa2ae;white-space:nowrap}
.me-stage-dot::before{content:'';width:6px;height:6px;border-radius:50%;background:currentColor}

/* Panel */
.me-panel{position:absolute;bottom:0;left:0;right:0;box-sizing:border-box;max-height:calc(100% - 8px);max-height:calc(100% - max(8px,env(safe-area-inset-top)));overflow:hidden;background:rgba(13,17,26,.95);backdrop-filter:blur(16px);border-top:1px solid rgba(232,200,121,.2);z-index:20;transition:transform .35s cubic-bezier(.4,0,.2,1),opacity .2s ease,visibility 0s linear .35s;transform:translateY(calc(100% + 32px));opacity:0;visibility:hidden;pointer-events:none;display:flex;flex-direction:column;border-radius:16px 16px 0 0;box-shadow:0 -8px 32px rgba(0,0,0,.4)}
.me-panel--open{transform:translateY(0);opacity:1;visibility:visible;pointer-events:auto;transition-delay:0s}
.me-panel__close{position:absolute;top:8px;right:10px;z-index:5;background:none;border:none;font-size:20px;color:#9aa2ae;cursor:pointer;padding:10px;min-width:44px;min-height:44px;border-radius:10px;line-height:1;display:inline-flex;align-items:center;justify-content:center}
.me-panel__close:hover{color:#fff;background:rgba(255,255,255,.05)}
.me-panel__head{padding:16px 16px 10px;border-bottom:1px solid rgba(255,255,255,.06);background:linear-gradient(to bottom,rgba(232,200,121,.06),rgba(232,200,121,.01) 60%,transparent);position:relative;transition:background .3s ease}
.me-panel__head::after{content:"";position:absolute;bottom:0;left:16px;right:16px;height:1px;background:linear-gradient(to right,transparent,rgba(232,200,121,.2),transparent)}
.me-panel__stage{font-size:9px;letter-spacing:.2em;text-transform:uppercase;color:#e8c879;margin-bottom:4px}
.me-panel__name{font-size:20px;color:#fff;font-weight:700;margin-bottom:2px;padding-right:32px}
.me-panel__he{font-size:14px;color:#e8c879;margin-bottom:4px;direction:rtl}
.me-panel__kick{font-size:12px;color:#9aa2ae;font-weight:700}
.me-panel__meta{display:flex;flex-wrap:wrap;gap:4px;margin-top:6px}
.me-panel__meta span{font-size:9px;color:rgba(154,162,174,.7);padding:3px 10px;border:1px solid rgba(255,255,255,.06);border-radius:6px;background:rgba(255,255,255,.02)}
.me-panel__backdrop{position:fixed;inset:0;background:rgba(0,0,0,.3);z-index:19;opacity:0;pointer-events:none;transition:opacity .3s}
.me-panel__backdrop--active{opacity:1}
.me-panel__resize{position:absolute;left:-6px;top:50%;transform:translateY(-50%);width:12px;height:60px;cursor:ew-resize;z-index:25;display:none}
.me-panel__resize::after{content:'';position:absolute;left:4px;top:10px;bottom:10px;width:3px;border-radius:2px;background:rgba(255,255,255,.15);transition:background .2s}
.me-panel__resize:hover::after{background:rgba(232,200,121,.4)}
.me-panel__stage-dot{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:6px;vertical-align:middle}
.me-panel__head,.me-tabs,.me-nav{flex:0 0 auto}

/* Tabs */
.me-tabs{display:flex;gap:2px;padding:0 38px 0 12px;border-bottom:1px solid rgba(255,255,255,.06);overflow-x:auto;scrollbar-width:none;scroll-snap-type:x proximity;overscroll-behavior-x:contain;mask-image:linear-gradient(to right,#000 0,#000 calc(100% - 34px),transparent)}.me-tabs::-webkit-scrollbar{display:none}
.me-tab{padding:8px 14px;min-height:44px;font-size:11px;border:none;background:none;color:#9aa2ae;cursor:pointer;border-bottom:2px solid transparent;transition:all .2s;font-family:inherit;white-space:nowrap;position:relative;top:1px;display:inline-flex;align-items:center;justify-content:center;scroll-snap-align:center;flex:0 0 auto}
.me-tab:hover{color:#e9e4d6}
.me-tabs::after{content:'';position:sticky;right:-38px;width:38px;flex:0 0 38px;background:linear-gradient(to right,transparent,var(--me-panel-bg,rgba(13,17,26,.96)) 72%);pointer-events:none}
.me-tab--active{color:#e8c879;border-bottom-color:#e8c879;background:linear-gradient(to top,rgba(232,200,121,.08),transparent)}

/* Content */
.me-content{padding:12px 16px;min-height:0;overflow-y:auto;overscroll-behavior:contain;flex:1;font-size:13px;line-height:1.65;color:#9aa2ae;scroll-behavior:smooth;-webkit-overflow-scrolling:touch}.me-content *{will-change:auto}
.me-content::-webkit-scrollbar{width:4px}
.me-content::-webkit-scrollbar-thumb{background:rgba(255,255,255,.1);border-radius:2px}
.me-content::-webkit-scrollbar-track{background:transparent}
.me-content p{margin-bottom:8px;color:#e9e4d6}
.me-content .verse{font-style:italic;border-left:3px solid rgba(232,200,121,.6);padding:8px 12px;margin:12px 0;color:#e9e4d6;font-size:13px;line-height:1.55;background:rgba(232,200,121,.04);border-radius:0 6px 6px 0;position:relative}.me-content .verse::before{content:'«';position:absolute;left:6px;top:2px;font-size:24px;color:rgba(232,200,121,.15);pointer-events:none}
.me-content .verse span{display:block;font-size:9px;color:#e8c879;margin-top:6px;letter-spacing:.06em;font-style:normal}
.me-content .note{background:rgba(255,255,255,.03);padding:10px 14px;border-radius:8px;font-size:11px;margin:8px 0;border-left:3px solid rgba(232,200,121,.3);line-height:1.5}
.me-content .he-block{background:rgba(255,255,255,.03);padding:12px 14px;border-radius:10px;margin:10px 0;border:1px solid rgba(255,255,255,.05);position:relative;overflow:hidden}
.me-content .he-block::after{content:"א";position:absolute;top:-12px;right:8px;font-size:72px;color:rgba(232,200,121,.03);font-family:Georgia,serif;pointer-events:none}
.me-content .hw{color:#e8c879;font-size:20px;font-family:"Noto Sans Hebrew","Arial Hebrew",Arial,sans-serif;direction:rtl;unicode-bidi:isolate}
.me-content .he-tr{color:#9aa2ae;font-size:11px;margin-left:8px}
.me-content .he-etym{font-size:11px;margin-top:4px;color:#e9e4d6}
.me-content .he-refs{font-size:9px;color:rgba(154,162,174,.6);margin-top:4px}
.me-content .dispute-block{background:rgba(255,255,255,.03);padding:12px 14px;border-radius:10px;margin:10px 0;border:1px solid rgba(255,255,255,.05);position:relative}.me-content .dispute-block::before{content:'⚡';position:absolute;top:-8px;right:8px;font-size:14px;opacity:.5}
.me-content .dispute-title{font-weight:700;color:#e8c879;margin-bottom:8px;font-size:13px;display:flex;align-items:center;gap:6px}
.me-content .dispute-pos{padding-left:8px;margin:4px 0;border-left:2px solid rgba(255,255,255,.1)}
.me-content .dispute-note{font-size:10px;color:rgba(154,162,174,.6);font-style:italic;margin-top:6px}
.me-content .conf-hi{color:#4ade80;font-size:9px}
.me-content .conf-med{color:#facc15;font-size:9px}
.me-content .conf-lo{color:#f87171;font-size:9px}
.me-content .bib-note{background:rgba(255,255,255,.04);padding:10px 12px;border-radius:8px;font-size:11px;margin:8px 0}
.me-content .bib-note b{color:#e8c879}
.me-content img{max-width:100%;border-radius:6px;margin:6px 0}

/* Photo */
.me-photo-label{font-size:9px;color:rgba(154,162,174,.5);margin-top:3px;text-align:center}
.me-photo-gallery{position:relative}
.me-photo-slide{animation:mePhotoFadeIn .3s ease}
.me-photo-slide img{max-width:100%;border-radius:6px;margin:0}
@keyframes mePhotoFadeIn{from{opacity:0;transform:translateX(5px)}to{opacity:1;transform:translateX(0)}}
.me-photo-nav{display:flex;justify-content:center;gap:6px;margin-top:8px;padding:4px 0}
.me-photo-dot{width:7px;height:7px;border-radius:50%;background:rgba(255,255,255,.15);cursor:pointer;transition:all .2s;position:relative}.me-photo-dot:hover{transform:scale(1.4)}.me-photo-dot:active{transform:scale(.85)}
.me-photo-dot:hover{background:rgba(255,255,255,.3)}
.me-photo-dot--active{background:#e8c879;transform:scale(1.3)}

/* Nav */
.me-nav{display:flex;align-items:center;padding:10px 16px;border-top:1px solid rgba(255,255,255,.08);gap:8px}
.me-nav button{flex:0;padding:6px 14px;min-width:44px;min-height:44px;border-radius:6px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.03);color:#9aa2ae;font-size:11px;cursor:pointer;font-family:inherit;transition:all .15s}
.me-nav button:hover:not(:disabled){border-color:#e8c879;color:#e8c879}
.me-nav button:disabled{opacity:.3;cursor:default}
.me-content .act-btn{min-height:44px;padding:10px 12px;border-radius:6px;cursor:pointer}
.me-nav__info{display:flex;flex-direction:column;align-items:center;gap:7px;flex:1;min-width:0}
.me-nav__counter{font-size:10px;color:var(--me-accent,#e8c879);font-weight:700;letter-spacing:.08em}
.me-nav__progress{width:min(160px,100%);height:3px;border-radius:999px;background:rgba(255,255,255,.09);overflow:hidden}
.me-nav__progress-fill{display:block;height:100%;border-radius:inherit;background:linear-gradient(to right,color-mix(in srgb,var(--me-accent,#e8c879) 58%,transparent),var(--me-accent,#e8c879));transition:width .3s ease}

/* Markers & SVG filters */
.me-marker-pulse{animation:mePulse 2s ease-in-out infinite}
@keyframes mePulse{0%,100%{r:5;opacity:1}50%{r:8;opacity:.6}}
.me-marker-spring{animation:meSpringIn .5s cubic-bezier(.34,1.56,.64,1) both}
@keyframes meSpringIn{0%{opacity:0;transform:scale(0.3)}60%{transform:scale(1.08)}100%{opacity:1;transform:scale(1)}}
.me-marker-glow{filter:url(#me-glow)}
.me-marker-glow-strong{filter:url(#me-glow-strong)}
.me-path-draw{stroke-dasharray:var(--me-path-len,2000);stroke-dashoffset:var(--me-path-len,2000);animation:meDrawPath 1.8s cubic-bezier(.4,0,.2,1) forwards}
@keyframes meDrawPath{to{stroke-dashoffset:0}}

/* Zoom */
.me-zoom{position:absolute;top:50%;right:8px;transform:translateY(-50%);z-index:10;display:flex;flex-direction:column;gap:4px}
.me-zoom-btn{width:44px;height:44px;min-width:44px;min-height:44px;border-radius:8px;border:1px solid rgba(255,255,255,.1);background:rgba(0,0,0,.6);color:#9aa2ae;font-size:16px;cursor:pointer;display:flex;align-items:center;justify-content:center;backdrop-filter:blur(8px);transition:all .15s;font-family:inherit;line-height:1;user-select:none;-webkit-user-select:none}.me-zoom-btn:active{background:rgba(232,200,121,.2);border-color:rgba(232,200,121,.5);color:#e8c879;transform:scale(.92)}
.me-zoom-btn:hover{color:#e8c879;border-color:rgba(232,200,121,.4);background:rgba(0,0,0,.8)}
.me-scale{right:60px;bottom:22px}
.me-scale #me-scale-label{color:var(--me-muted,#9aa2ae)!important}
.me-map[data-map-theme="light"] #me-scale-line{background:rgba(72,51,27,.56)!important}

/* Tour */
.me-tour-progress{position:relative;flex:0 0 52px;height:52px;display:none;border-bottom:1px solid var(--me-border)}
.me-tour-progress #me-tour-speed{display:flex;align-items:center;gap:4px;padding:3px 88px 3px 8px}
.me-tour-progress button{min-width:44px;min-height:44px;padding:0 7px;font:600 16px system-ui;color:var(--me-text);border:1px solid var(--me-border);border-radius:9px;background:transparent;cursor:pointer}
.me-tour-progress #me-tour-stop{font-size:13px;color:var(--me-accent)}
.me-tour-step{font:500 12px system-ui;color:var(--me-muted);padding-inline-start:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.me-panel--open ~ .me-caption{display:none}
.me-tour-progress__fill{height:2px;background:linear-gradient(90deg,#e8c879,#e0813f,#e8c879);background-size:200% 100%;animation:meProgressFlow 1.5s linear infinite;transition:width .3s ease;width:0%;border-radius:0 2px 2px 0}

/* Share */
.me-share-btn{position:absolute;top:10px;right:10px;z-index:15;width:44px;height:44px;min-width:44px;min-height:44px;border-radius:6px;border:1px solid rgba(255,255,255,.1);background:rgba(0,0,0,.5);color:#9aa2ae;font-size:14px;cursor:pointer;display:flex;align-items:center;justify-content:center;backdrop-filter:blur(8px);transition:all .15s}
.me-share-btn:hover{color:#e8c879;border-color:rgba(232,200,121,.3)}

/* Legend */
.me-legend{position:absolute;bottom:40px;left:8px;z-index:10;padding:8px 12px;border-radius:10px;background:rgba(0,0,0,.6);border:1px solid rgba(255,255,255,.1);backdrop-filter:blur(8px);font-size:10px;display:none;cursor:pointer;max-width:180px;transition:all .25s cubic-bezier(.4,0,.2,1);overflow:hidden;max-height:32px}.me-legend--expanded{max-height:300px;background:rgba(0,0,0,.8)}
.me-legend__title{color:#e8c879;font-weight:700;margin-bottom:4px;font-size:9px;letter-spacing:.08em;text-transform:uppercase;display:flex;justify-content:space-between;align-items:center}.me-legend__arrow{display:inline-block;font-size:7px;transition:transform .25s ease}
.me-legend__item{display:flex;align-items:center;gap:6px;color:#9aa2ae;margin:2px 0}
.me-legend__item--signature{margin-top:7px;padding-top:7px;border-top:1px solid rgba(232,200,121,.14);align-items:flex-start}
.me-legend__dot{width:6px;height:6px;border-radius:50%;flex-shrink:0}
.me-legend__sig-body{min-width:0}.me-legend__sig-label{display:block;color:#e8c879;font-weight:700;font-size:10px;line-height:1.25}.me-legend__sig-desc{display:block;margin-top:3px;color:rgba(233,228,214,.72);font-size:9px;line-height:1.35}
.me-route-underlay{pointer-events:none;mix-blend-mode:screen}
.me-route-main{filter:url(#me-shadow);transition:opacity .4s ease,stroke-width .4s ease,filter .4s ease}
.me-route-label{display:none}
.me-signature{pointer-events:none;mix-blend-mode:screen}
.me-story-focus{display:none}
@keyframes meStoryFocus{0%{opacity:0;stroke-dashoffset:42}35%{opacity:.78}100%{opacity:.38;stroke-dashoffset:0}}
.me-sig-pulse{animation:meSigPulse 2.8s ease-in-out infinite;transform-box:fill-box;transform-origin:center}
@keyframes meSigPulse{0%,100%{opacity:.32;transform:scale(.94)}50%{opacity:.72;transform:scale(1.08)}}
.me-sig-lamp path,.me-sig-lamp line{vector-effect:non-scaling-stroke}
.me-sig-wave{fill:none;stroke:rgba(232,200,121,.35);stroke-width:2;vector-effect:non-scaling-stroke;animation:meSigWave 3.6s ease-out infinite;transform-box:fill-box;transform-origin:center}
.me-sig-wave:nth-child(2){animation-delay:.8s}.me-sig-wave:nth-child(3){animation-delay:1.6s}
@keyframes meSigWave{0%{opacity:.55;transform:scale(.45)}100%{opacity:0;transform:scale(1.45)}}
.me-sig-water-wall{fill:rgba(74,128,168,.13);stroke:rgba(127,198,232,.42);stroke-width:2.2;vector-effect:non-scaling-stroke;filter:url(#me-glow);animation:meWaterBreathe 4.2s ease-in-out infinite}
.me-sig-water-lane{stroke:rgba(232,200,121,.55);stroke-width:2;stroke-dasharray:7 8;vector-effect:non-scaling-stroke;filter:url(#me-gold-glow);animation:meDashFlow 5s linear infinite}
@keyframes meWaterBreathe{0%,100%{opacity:.38;transform:translateX(0)}50%{opacity:.72;transform:translateX(2px)}}
@keyframes meDashFlow{to{stroke-dashoffset:-60}}
.me-sig-ship path,.me-sig-ship line{vector-effect:non-scaling-stroke}.me-sig-ship{filter:url(#me-gold-glow);opacity:.78}.me-sig-ship .sail{fill:rgba(232,200,121,.18);stroke:#e8c879;stroke-width:1.2}.me-sig-ship .hull{fill:rgba(10,13,20,.88);stroke:#e8c879;stroke-width:1.2}.me-sig-ship .wake{fill:none;stroke:rgba(127,198,232,.45);stroke-width:1.1;stroke-linecap:round}
.me-sig-menorah{filter:url(#me-gold-glow);opacity:.88}.me-sig-menorah path,.me-sig-menorah line{vector-effect:non-scaling-stroke}.me-sig-menorah .stem{stroke:#e8c879;stroke-width:1.35;fill:none;stroke-linecap:round}.me-sig-menorah .flame{fill:#ffd36a;animation:meSigPulse 2.1s ease-in-out infinite;transform-box:fill-box;transform-origin:center}
.me-sig-kingdom path{vector-effect:non-scaling-stroke}.me-sig-kingdom .north{fill:rgba(74,128,168,.08);stroke:rgba(127,198,232,.34);stroke-width:2;filter:url(#me-glow)}.me-sig-kingdom .south{fill:rgba(232,200,121,.075);stroke:rgba(232,200,121,.34);stroke-width:2;filter:url(#me-gold-glow)}.me-sig-kingdom .divide{fill:none;stroke:rgba(255,255,255,.24);stroke-width:1.5;stroke-dasharray:6 7}.me-sig-kingdom text{font-size:9px;letter-spacing:.16em;stroke:#070a10;stroke-width:2.2;paint-order:stroke}
.me-sig-cycle-ring{fill:none;stroke:rgba(232,200,121,.32);stroke-width:1.6;stroke-dasharray:5 7;vector-effect:non-scaling-stroke;animation:meSigRotate 9s linear infinite;transform-box:fill-box;transform-origin:center}.me-sig-cycle-dot{fill:#e8c879;filter:url(#me-gold-glow);animation:meSigPulse 2.4s ease-in-out infinite}@keyframes meSigRotate{to{transform:rotate(360deg)}}
.me-sig-tribe-star{fill:rgba(232,200,121,.84);stroke:#070a10;stroke-width:.8;filter:url(#me-gold-glow);animation:meSigPulse 3.4s ease-in-out infinite}.me-sig-tribe-line{stroke:rgba(232,200,121,.16);stroke-width:1;stroke-dasharray:3 6;vector-effect:non-scaling-stroke}
.me-sig-light-trail{fill:none;stroke:rgba(232,200,121,.46);stroke-width:2.4;stroke-dasharray:9 9;filter:url(#me-gold-glow);vector-effect:non-scaling-stroke;animation:meDashFlow 5s linear infinite}.me-sig-light-node{fill:rgba(232,200,121,.18);stroke:#e8c879;stroke-width:1.2;filter:url(#me-gold-glow);animation:meSigPulse 2.6s ease-in-out infinite;vector-effect:non-scaling-stroke}
.me-source-badges{display:flex;gap:5px;flex-wrap:wrap;margin-bottom:8px}
.me-source-badge{font-size:8px;letter-spacing:.08em;text-transform:uppercase;border:1px solid rgba(255,255,255,.1);border-radius:999px;padding:2px 7px;background:rgba(255,255,255,.035);color:#9aa2ae}
.me-source-badge--primary{color:#9ee7ad;border-color:rgba(74,222,128,.28);background:rgba(74,222,128,.07)}
.me-source-badge--field{color:#e8c879;border-color:rgba(232,200,121,.28);background:rgba(232,200,121,.07)}
.me-source-badge--academic{color:#9fc0dd;border-color:rgba(127,167,196,.28);background:rgba(127,167,196,.07)}
.me-source-badge--conservative{color:#d7b86b;border-color:rgba(215,184,107,.28);background:rgba(215,184,107,.07)}
.me-source-badge--heritage{color:#c7a5ff;border-color:rgba(199,165,255,.28);background:rgba(199,165,255,.06)}
.me-arch-footer{margin-top:16px;padding:12px 0;border-top:1px solid rgba(255,255,255,.06)}
.me-arch-eyebrow{font-size:10px;color:rgba(74,222,128,.7);letter-spacing:.08em;text-transform:uppercase;margin-bottom:10px;display:flex;align-items:center;gap:6px}
.me-arch-eyebrow-dot{display:inline-block;width:6px;height:6px;border-radius:50%;background:rgba(74,222,128,.5)}
.me-arch-title{font-size:13px;color:#4ade80;font-weight:700;margin-bottom:6px}
.me-arch-item{margin-bottom:8px;padding:7px 10px;border-left:2px solid rgba(74,222,128,.15);font-size:11px;line-height:1.5;background:rgba(255,255,255,.018);border-radius:0 7px 7px 0}
.me-arch-item--extra{display:none}.me-arch-footer--expanded .me-arch-item--extra{display:block}
.me-arch-text{color:#e9e4d6;margin-bottom:2px}.me-arch-meta{font-size:9px;color:rgba(154,162,174,.4);display:flex;gap:8px;flex-wrap:wrap}.me-arch-meta-mark{color:rgba(74,222,128,.5)}
.me-arch-more{margin:4px 0 0;padding:7px 12px;min-height:32px;border-radius:999px;border:1px solid rgba(74,222,128,.22);background:rgba(74,222,128,.055);color:#9ee7ad;font-size:10px;letter-spacing:.08em;text-transform:uppercase;cursor:pointer;font-family:inherit;transition:all .18s}.me-arch-more:hover{background:rgba(74,222,128,.11);border-color:rgba(74,222,128,.38)}

/* Photo modal */
.me-photo-modal{position:fixed;inset:0;z-index:100;display:flex;align-items:center;justify-content:center;opacity:0;pointer-events:none;transition:opacity .3s}
.me-photo-modal--open{opacity:1;pointer-events:auto}
.me-photo-modal__backdrop{position:absolute;inset:0;background:rgba(0,0,0,.92);cursor:pointer}
.me-photo-modal__close{position:absolute;top:16px;right:16px;z-index:2;width:44px;height:44px;min-width:44px;min-height:44px;border-radius:50%;border:1px solid rgba(255,255,255,.2);background:rgba(0,0,0,.5);color:#fff;font-size:18px;cursor:pointer;display:flex;align-items:center;justify-content:center;backdrop-filter:blur(8px);transition:all .15s}
.me-photo-modal__close:hover{border-color:rgba(232,200,121,.5);color:#e8c879}
.me-content .me-photo-trigger{display:block;width:100%;height:auto;padding:0;cursor:zoom-in}
.me-photo-trigger img{display:block;width:100%;height:auto}
.me-photo-trigger:focus-visible{outline:3px solid currentColor;outline-offset:3px}
.me-photo-modal__img{max-width:90vw;max-height:80vh;border-radius:8px;box-shadow:0 16px 48px rgba(0,0,0,.6);position:relative;z-index:1}
.me-photo-modal__caption{position:absolute;bottom:16px;left:50%;transform:translateX(-50%);z-index:2;color:#9aa2ae;font-size:12px;text-align:center;max-width:80vw;background:rgba(0,0,0,.7);padding:6px 16px;border-radius:999px}
.me-photo-modal__credit{color:rgba(232,200,121,.7);font-size:10px}

/* Intro */
.me-intro{position:absolute;inset:0;z-index:50;display:flex;align-items:center;justify-content:center;transition:opacity .5s}
.me-intro__bg{position:absolute;inset:0;background:rgba(7,10,16,.95);cursor:pointer}
.me-intro__content{position:relative;z-index:1;text-align:center;padding:2rem;max-width:500px}
.me-intro__title{font-family:Georgia,serif;font-size:32px;color:#fff;margin-bottom:.5rem;line-height:1.2}
.me-intro__he{font-size:18px;color:#e8c879;letter-spacing:.15em;margin-bottom:.75rem}
.me-intro__sub{font-size:13px;color:#9aa2ae;margin-bottom:1rem}
.me-intro__stats{display:flex;gap:12px;justify-content:center;margin-bottom:1.5rem}
.me-intro__stats span{font-size:11px;color:rgba(154,162,174,.6);padding:4px 12px;border:1px solid rgba(255,255,255,.08);border-radius:999px}
.me-intro__btn{padding:10px 28px;min-height:44px;border-radius:999px;border:1px solid #e8c879;background:rgba(232,200,121,.1);color:#e8c879;font-size:14px;cursor:pointer;font-family:inherit;transition:all .2s;display:inline-flex;align-items:center;justify-content:center}
.me-intro__btn:hover{background:rgba(232,200,121,.25)}

/* Timeline */
.me-timeline{position:absolute;top:0;left:0;right:0;z-index:5;padding:4px 8px;overflow-x:auto;-webkit-overflow-scrolling:touch;background:linear-gradient(to bottom,rgba(7,10,16,.9),rgba(7,10,16,.3));pointer-events:none}
.me-timeline__track{display:flex;gap:2px;align-items:flex-start;min-width:max-content;position:relative;padding:2px 0}
.me-timeline__line{position:absolute;top:14px;left:0;right:0;height:1px;background:rgba(255,255,255,.1)}
.me-timeline__item{display:flex;flex-direction:column;align-items:center;gap:2px;padding:4px 10px;cursor:pointer;pointer-events:auto;transition:opacity .2s;min-width:60px}
.me-timeline__item:hover{opacity:1}
.me-timeline__item--active .me-timeline__dot{transform:scale(1.5);box-shadow:0 0 8px currentColor}
.me-timeline__dot{width:8px;height:8px;border-radius:50%;flex-shrink:0;transition:transform .2s}
.me-timeline__era{font-size:10px;font-weight:700;color:#e9e4d6;white-space:nowrap}
.me-timeline__label{font-size:8px;color:#9aa2ae;text-align:center;line-height:1.2;max-width:80px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}

/* Layers */
.me-layers{position:absolute;bottom:40px;right:8px;z-index:10;padding:0;border-radius:10px;background:rgba(0,0,0,.6);border:1px solid rgba(255,255,255,.1);backdrop-filter:blur(8px);font-size:10px;overflow:hidden;max-width:min(220px,calc(100% - 16px))}
.me-layers__summary{width:100%;min-width:88px;min-height:44px;padding:8px 12px;border:0;background:transparent;color:#e8c879;font:700 9px/1.2 Georgia,'Times New Roman',serif;letter-spacing:.08em;text-transform:uppercase;cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:10px}
.me-layers__summary::after{content:'▴';font-size:9px;transition:transform .2s ease}
.me-layers:not(.me-layers--expanded) .me-layers__summary::after{transform:rotate(180deg)}
.me-layers__body{padding:0 10px 8px}
.me-layers:not(.me-layers--expanded) .me-layers__body{display:none}
.me-layers__row{display:flex;align-items:center;gap:6px;margin:3px 0}
.me-layers__dot{width:6px;height:6px;border-radius:50%;flex-shrink:0}
.me-layers__name{flex:1;color:#9aa2ae;white-space:nowrap}
.me-layers__toggle{width:44px;height:44px;min-width:44px;min-height:44px;border-radius:22px;border:none;background:rgba(255,255,255,.15);cursor:pointer;position:relative;transition:background .2s;flex-shrink:0}
.me-layers__toggle::after{content:'';position:absolute;top:13px;left:5px;width:18px;height:18px;border-radius:50%;background:#fff;transition:transform .2s}
.me-layers__toggle--on{background:rgba(232,200,121,.4)}
.me-layers__toggle--on::after{transform:translateX(16px)}

/* Tour caption */
.me-caption{position:absolute;bottom:50%;left:50%;transform:translate(-50%,50%);z-index:8;pointer-events:none;opacity:0;transition:opacity .4s;text-align:center}
.me-caption--visible{opacity:1}
.me-caption__stage{font-size:9px;letter-spacing:.2em;text-transform:uppercase;color:#e8c879;margin-bottom:2px;text-shadow:0 0 12px rgba(0,0,0,.8)}
.me-caption__title{font-family:Georgia,serif;font-size:20px;color:#fff;text-shadow:0 0 16px rgba(0,0,0,.9);margin-bottom:6px}
.me-caption__dots{display:flex;gap:4px;justify-content:center}
.me-caption__dot{width:6px;height:6px;border-radius:50%;background:rgba(255,255,255,.2);transition:all .3s}
.me-caption__dot--active{background:#e8c879;transform:scale(1.3)}
.me-caption__dot--past{background:rgba(232,200,121,.5)}

/* Toast */
.me-toast{position:absolute;top:60px;left:50%;transform:translate(-50%,-8px);z-index:25;padding:6px 16px;border-radius:999px;background:rgba(232,200,121,.15);border:1px solid rgba(232,200,121,.3);color:#e8c879;font-size:12px;backdrop-filter:blur(8px);opacity:0;pointer-events:none;transition:opacity .3s ease,transform .3s cubic-bezier(.34,1.56,.64,1);white-space:nowrap}
.me-toast--visible{opacity:1;transform:translate(-50%,0)}

/* v0.53 (D-3) — мобильный контракт: панель слоёв не перекрывает этап-бар,
   строка хоткеев (десктоп-сущность) скрыта на тач-экранах */
@media (max-width:560px){
  .me-header{padding:8px;gap:6px;display:block}
  .me-title,.me-title-he,.me-subtitle{display:none}
  .me-header>div:first-child{height:44px}
  .me-stories{position:relative;top:auto;right:auto;max-width:none;display:flex;flex-wrap:nowrap;overflow:hidden;gap:4px;margin-top:8px;padding:0;scrollbar-width:none;overscroll-behavior-x:none;mask-image:none}
  .me-stories::-webkit-scrollbar{display:none}
  .me-story-chip{flex:1 1 0;min-width:0;padding:8px 4px;font-size:9px;letter-spacing:-.015em}
  .me-header .me-back{padding-inline:10px;max-width:88px;letter-spacing:.07em}
  .me-header .me-search,.me-header .me-search:focus{top:8px;right:112px;width:calc(100% - 216px);min-width:0;max-width:190px;height:44px;padding:0 8px;font-size:12px}
  .me-header .me-search:focus{background:var(--me-control-bg,rgba(0,0,0,.82));z-index:18}
  .me-theme-btn{top:8px;right:60px}
  .me-share-btn{top:8px;right:8px}
  /* Mobile footer: keep the centre of the route free of the four-button
     rail. Separate the zoom targets from the responsive distance legend. */
  .me-zoom{top:auto;bottom:8px;left:8px;right:auto;transform:none;flex-direction:row}
  .me-scale{right:8px;bottom:22px;max-width:calc(100% - 212px)}
  .me-layers{bottom:64px;right:8px;max-width:min(210px,calc(100% - 16px));opacity:.96}
  .me-layers__name{white-space:normal;line-height:1.15}
  .me-layers--expanded{max-height:calc(100% - 136px);overflow:auto}
  .me-shortcuts{display:none}
  .me-life{display:none!important}
  .me-stages{left:8px;right:8px;overflow-x:auto;justify-content:flex-start;scrollbar-width:none}
  .me-stages::-webkit-scrollbar{display:none}
}

/* Minimap */
.me-minimap{position:absolute;bottom:8px;right:48px;z-index:10;width:140px;height:105px;border-radius:8px;overflow:hidden;border:1px solid rgba(255,255,255,.1);background:rgba(7,10,16,.8);backdrop-filter:blur(8px);cursor:pointer;opacity:.7;transition:opacity .2s}
.me-minimap:hover{opacity:1}
.me-minimap svg{width:100%;height:100%}

/* Scientific variants */
.me-sci-item{padding:8px 12px;margin:6px 0;border-radius:8px;border:1px solid rgba(255,255,255,.06);font-size:12px}
.me-sci-item:hover{border-color:rgba(255,255,255,.12)}
.me-sci--consensus{border-left:3px solid rgba(74,222,128,.4)}
.me-sci--alternative{border-left:3px solid rgba(250,204,21,.3)}
.me-sci-status{font-size:9px;text-transform:uppercase;letter-spacing:.08em;margin-bottom:3px}
.me-sci--consensus .me-sci-status,.me-sci--primary .me-sci-status{color:rgba(74,222,128,.86)}
.me-sci--alternative .me-sci-status,.me-sci--candidate .me-sci-status{color:rgba(250,204,21,.78)}
.me-sci--caveat .me-sci-status,.me-sci--minor .me-sci-status{color:rgba(159,192,221,.78)}
.me-sci--rejected .me-sci-status{color:rgba(248,113,113,.82)}
.me-sci--primary{border-left:3px solid rgba(74,222,128,.45)}
.me-sci--candidate{border-left:3px solid rgba(250,204,21,.35)}
.me-sci--caveat{border-left:3px solid rgba(127,167,196,.35)}
.me-sci--minor{border-left:3px solid rgba(199,165,255,.3)}
.me-sci--rejected{border-left:3px solid rgba(248,113,113,.35)}
.me-sci-title{font-weight:700;color:#e9e4d6;margin-bottom:2px}
.me-sci-detail{font-size:11px;color:#9aa2ae;line-height:1.45}
.me-sci-sources{margin-top:5px;display:flex;gap:4px;flex-wrap:wrap}
.me-sci-source{font-size:8px;color:rgba(232,200,121,.65);border:1px solid rgba(232,200,121,.16);border-radius:999px;padding:1px 6px;background:rgba(232,200,121,.04)}

/* Governed archaeology projection */
.map-arch-projection{--map-arch-badge-size:11px;--map-arch-secondary-size:12px;--map-arch-link-size:13px;--map-arch-claim-size:14px;margin-top:18px;padding:14px 0 4px;border-top:1px solid rgba(232,200,121,.2)}
.map-arch-projection__eyebrow{display:flex;align-items:center;gap:7px;color:var(--me-accent,#e8c879);font-size:var(--map-arch-badge-size);line-height:1.45;font-weight:700;letter-spacing:.1em;text-transform:uppercase}
.map-arch-projection__eyebrow::before{content:'';width:6px;height:6px;border-radius:50%;background:currentColor;box-shadow:0 0 10px rgba(232,200,121,.55)}
.map-arch-projection__title{margin:7px 0 2px;color:var(--me-text,#e9e4d6);font-family:Georgia,serif;font-size:16px}
.me-content .map-arch-projection__note{color:var(--me-muted,#9aa2ae);font-size:var(--map-arch-secondary-size);line-height:1.55}
.map-arch-card{padding:12px 0;border-top:1px solid rgba(255,255,255,.07)}
.map-arch-card:first-of-type{margin-top:8px}
.map-arch-card__badges{display:flex;gap:5px;flex-wrap:wrap;margin-bottom:6px}
.map-arch-badge{padding:2px 7px;border:1px solid var(--me-border,rgba(255,255,255,.14));border-radius:999px;color:var(--me-muted,#9aa2ae);font-size:var(--map-arch-badge-size);line-height:1.45;overflow-wrap:anywhere;max-width:100%;box-sizing:border-box}
.map-arch-badge--accepted-context,.map-arch-badge--primary-identification,.map-arch-badge--high,.map-arch-badge--supporting{border-color:rgba(74,222,128,.28);color:rgba(134,239,172,.92)}
.map-arch-badge--project-interpretation,.map-arch-badge--interpretation,.map-arch-badge--methodological-guardrail{border-color:rgba(232,200,121,.3);color:var(--me-accent,#e8c879)}
.map-arch-badge--candidate,.map-arch-badge--disputed{border-color:rgba(250,204,21,.3);color:rgba(253,224,71,.9)}
.map-arch-badge--rejected,.map-arch-badge--negative,.map-arch-badge--retracted{border-color:rgba(248,113,113,.3);color:rgba(252,165,165,.94)}
.me-map[data-map-theme="light"] :is(.map-arch-badge--accepted-context,.map-arch-badge--primary-identification,.map-arch-badge--high,.map-arch-badge--supporting){color:#21643b;border-color:#759a7c}
.me-map[data-map-theme="light"] :is(.map-arch-badge--candidate,.map-arch-badge--disputed){color:#775000;border-color:#ac8b4e}
.me-map[data-map-theme="light"] :is(.map-arch-badge--rejected,.map-arch-badge--negative,.map-arch-badge--retracted){color:#9e3030;border-color:#c78d87}
.map-arch-card__statement{color:var(--me-text,#e9e4d6);font-size:var(--map-arch-claim-size);line-height:1.55;overflow-wrap:anywhere}
.map-arch-card__limitations{margin-top:6px;color:var(--me-muted,#9aa2ae);font-size:var(--map-arch-secondary-size);line-height:1.55;overflow-wrap:anywhere}
.map-arch-sources{display:grid;gap:7px;margin-top:9px}
.map-arch-source{display:block;padding-left:9px;border-left:2px solid rgba(232,200,121,.22)}
.map-arch-source__link{color:var(--me-accent,#e8c879);font-size:var(--map-arch-link-size);line-height:1.5;text-decoration:none;overflow-wrap:anywhere}
a.map-arch-source__link{text-decoration:underline;text-underline-offset:.15em}
a.map-arch-source__link:focus-visible{outline:2px solid currentColor;outline-offset:2px;border-radius:2px}
span.map-arch-source__link{color:var(--me-text,#e9e4d6)}
.map-arch-source__meta{display:block;margin-top:2px;color:var(--me-muted,#9aa2ae);font-size:var(--map-arch-secondary-size);line-height:1.5;overflow-wrap:anywhere}
.map-arch-source__id{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;color:color-mix(in srgb,var(--me-muted,#9aa2ae) 80%,transparent)}

/* Life timeline */
.me-life{position:absolute;bottom:0;left:0;right:0;z-index:6;padding:4px 8px 6px;overflow-x:auto;-webkit-overflow-scrolling:touch;background:linear-gradient(to top,rgba(7,10,16,.95),rgba(7,10,16,.4));pointer-events:none;display:none}
.me-life__track{display:flex;gap:0;align-items:flex-start;min-width:max-content;position:relative;padding:6px 2px 2px}
.me-life__line{position:absolute;top:12px;left:0;right:0;height:2px;background:rgba(255,255,255,.06)}
.me-life__item{display:flex;flex-direction:column;align-items:center;gap:1px;padding:2px 8px;cursor:pointer;pointer-events:auto;min-width:50px;transition:all .2s;position:relative}
.me-life__item:hover{opacity:1}
.me-life__item--active .me-life__dot{transform:scale(1.8);box-shadow:0 0 12px var(--me-life-clr,#e8c879)}
.me-life__dot{width:6px;height:6px;border-radius:50%;flex-shrink:0;transition:all .2s;position:relative;z-index:1}
.me-life__era{font-size:9px;font-weight:700;color:rgba(232,200,121,.8);white-space:nowrap;margin-top:2px}
.me-life__label{font-size:7px;color:#9aa2ae;text-align:center;line-height:1.15;max-width:70px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}

/* Shortcuts */
.me-shortcuts{position:absolute;bottom:50px;left:50%;transform:translateX(-50%);z-index:12;padding:5px 14px;border-radius:999px;background:rgba(0,0,0,.7);color:#9aa2ae;font-size:10px;backdrop-filter:blur(8px);border:1px solid rgba(255,255,255,.06);pointer-events:none;transition:opacity .5s;white-space:nowrap}
.me-shortcuts kbd{padding:1px 5px;border-radius:4px;background:rgba(255,255,255,.1);font-family:inherit;font-size:9px;color:rgba(232,200,121,.8);margin:0 1px}


/* Premium map-first chrome: one quiet timeline, no duplicate stage rails or shortcut billboard. */
.me-timeline,.me-stages,.me-shortcuts{display:none!important}
.me-life{opacity:.78;border-top:1px solid rgba(255,255,255,.035)}
.me-map[data-zoom-bucket="region"] .me-life,.me-map[data-zoom-bucket="detail"] .me-life{opacity:.48}


/* Premium quiet panel navigation: map first, contextual detail second. */
.me-life{display:none!important}
.me-map #me-compass{display:none!important}
.me-theme-btn,.me-share-btn,.me-zoom-btn{border-radius:999px}
.me-layers{border-radius:14px}

/* Theme toggle */
.me-theme-btn{position:absolute;top:10px;right:62px;z-index:15;width:44px;height:44px;min-width:44px;min-height:44px;border-radius:6px;border:1px solid rgba(255,255,255,.1);background:rgba(0,0,0,.5);color:#9aa2ae;font-size:14px;cursor:pointer;display:flex;align-items:center;justify-content:center;backdrop-filter:blur(8px);transition:all .15s}
.me-theme-btn:hover{color:#e8c879;border-color:rgba(232,200,121,.3)}

/* Progress bar */
.me-progress{position:absolute;top:0;left:0;right:0;height:2px;z-index:60;transition:opacity .4s}
.me-progress__fill{height:100%;background:linear-gradient(90deg,#e8c879,#e0813f,#e8c879);background-size:200% 100%;animation:meProgressFlow 1.5s linear infinite;width:0%;transition:width .3s}
@keyframes meProgressFlow{0%{background-position:200% 0}100%{background-position:-200% 0}}

/* Error */
.me-error{position:absolute;inset:0;z-index:100;display:flex;flex-direction:column;align-items:center;justify-content:center;background:rgba(7,10,16,.95);color:#9aa2ae;font-family:Georgia,serif;gap:8px}
.me-error__icon{font-size:48px}
.me-error__title{font-size:16px;color:#e9e4d6}
.me-error__msg{font-size:12px}

/* Search */
.me-search{position:absolute;top:10px;right:116px;z-index:15;width:150px;padding:5px 10px;border-radius:8px;border:1px solid rgba(255,255,255,.1);background:rgba(0,0,0,.5);color:#e9e4d6;font-size:11px;font-family:inherit;backdrop-filter:blur(8px);outline:none;transition:border-color .2s}
.me-search:focus{border-color:rgba(232,200,121,.4);width:210px}
.me-search::placeholder{color:rgba(154,162,174,.5)}

/* Loading */
.me-loading{position:absolute;inset:0;z-index:50;display:flex;flex-direction:column;align-items:center;justify-content:center;background:rgba(7,10,16,.9);transition:opacity .3s;gap:12px}
.me-loading__spinner{width:24px;height:24px;border:2px solid rgba(255,255,255,.08);border-top-color:#e8c879;border-right-color:rgba(232,200,121,.3);border-radius:50%;animation:meSpin .8s linear infinite, meSpinnerPulse 2s ease-in-out infinite}@keyframes meSpinnerPulse{0%,100%{box-shadow:0 0 0 0 rgba(232,200,121,0)}50%{box-shadow:0 0 12px 2px rgba(232,200,121,.15)}}
@keyframes meSpin{to{transform:rotate(360deg)}}
.me-loading__text{color:#9aa2ae;font-size:11px}


/* Functional map palette — changes actual canvas and key chrome, not only the icon. */
.me-map .me-title,.me-map .me-panel__name,.me-map .me-search{color:var(--me-text,#e9e4d6)}
.me-map .me-subtitle,.me-map .me-panel__kick,.me-map .me-layer__name,.me-map .me-layers__name{color:var(--me-muted,#9aa2ae)}
.me-map .me-title-he,.me-map .me-panel__stage,.me-map .me-panel__he,.me-map .me-theme-btn:hover{color:var(--me-accent,#e8c879)}
.me-map .me-panel{background:var(--me-panel-bg,rgba(13,17,26,.95));border-color:var(--me-border,rgba(255,255,255,.12))}
.me-map .me-story-chip,.me-map .me-back,.me-map .me-search,.me-map .me-theme-btn,.me-map .me-share-btn,.me-map .me-zoom,.me-map .me-layers,.me-map .me-legend{background:var(--me-control-bg,rgba(0,0,0,.55));border-color:var(--me-border,rgba(255,255,255,.12));color:var(--me-muted,#9aa2ae)}


/* Cartographic text is a separate semantic layer: unstyled SVG text
   defaults to black, which is not an acceptable dark-map palette. */
.me-map[data-map-theme="dark"] #me-base-geo .region-label{fill:#c6b797!important;opacity:.82}
.me-map[data-map-theme="dark"] #me-base-geo .sea-label{fill:#9ac2d7!important;opacity:.86}
.me-map[data-map-theme="dark"] #me-base-geo .region-he{fill:#b2a689!important;opacity:.70}
.me-map[data-map-theme="dark"] #me-base-geo .lbl-overview.region-label,
.me-map[data-map-theme="dark"] #me-base-geo .lbl-overview.sea-label{opacity:.94}
/* Premium cartographic light palette: independent land, water, labels and chrome. */
.me-map[data-map-theme="light"] .me-canvas svg{filter:var(--me-svg-filter)}
.me-map[data-map-theme="light"] #me-base-geo [fill="url(#landG)"]{fill:#d7c29d!important}
.me-map[data-map-theme="light"] #me-base-geo [fill="url(#richLandG)"]{fill:#bca57d!important;opacity:.16!important;filter:none!important}
.me-map[data-map-theme="light"] #me-base-geo [fill="url(#seaG)"]{fill:#86a6b6!important;stroke:#5f8092!important;stroke-opacity:.65!important}
.me-map[data-map-theme="light"] #me-base-geo .region-label{fill:#5b4933!important;opacity:.68}
.me-map[data-map-theme="light"] #me-base-geo .sea-label{fill:#315c70!important;opacity:.76}
.me-map[data-map-theme="light"] #me-base-geo .region-he{fill:#715d43!important;opacity:.62}
.me-map[data-map-theme="light"] .me-route-main{filter:drop-shadow(0 1px .8px rgba(255,255,255,.92))}
.me-map[data-map-theme="light"] .me-route-underlay{mix-blend-mode:multiply}
.me-map[data-map-theme="light"] .me-story-chip--active{background:#ead8ad;border-color:#a77a25;color:#684300}
.me-map[data-map-theme="light"] .me-zoom{background:transparent!important;border-color:transparent!important;color:inherit}
.me-map[data-map-theme="light"] .me-zoom-btn{background:rgba(255,250,239,.94);border-color:rgba(72,51,27,.25);color:#5e5140}
.me-map[data-map-theme="light"] .me-zoom-btn:hover{background:#fff8e9;color:#7a4d05;border-color:#a77a25}
.me-map[data-map-theme="light"] .me-scale{color:#655846}

/* Semantic zoom: the authored base already marks regional/detail objects with
   lbl-z1/lbl-z2. Overview stays calm; regional and close views reveal evidence
   progressively without mutating route truth or using a map-specific branch. */

.me-map #me-base-geo{opacity:.74;transition:opacity .35s ease}
.me-map[data-map-theme="light"] #me-base-geo{opacity:.86}
.me-map svg:not([data-zoom-bucket="overview"]) #me-base-geo .lbl-overview{display:none}
.me-map[data-active-story]:not([data-active-story="main"]) #me-base-geo .lbl-overview{display:none}
.me-map[data-active-story]:not([data-active-story="main"]) svg #me-base-geo .lbl-z2{display:none!important}

/* Premium narrative composition: geography remains legible without restoring
   forensic labels; focus/context/candidate read as editorial cartography. */
.me-map[data-map-theme="dark"][data-active-story]:not([data-active-story="main"]) #me-base-geo{
  opacity:.92;
  filter:brightness(1.18) contrast(1.06) saturate(.92);
}
.me-map[data-active-story]:not([data-active-story="main"]) .me-route-main[data-story-active="1"]{
  stroke-width:3.05!important;
  opacity:.96!important;
}
.me-map[data-active-story]:not([data-active-story="main"]) .me-route-underlay[data-story-active="1"]{
  stroke-width:7!important;
  opacity:.16!important;
}
.me-map [data-story-role="focus"] .me-place-label-bg{
  fill:rgba(5,9,14,.82);
  stroke:color-mix(in srgb,var(--me-accent,#e8c879) 38%,transparent);
  stroke-width:.7;
}
.me-map [data-story-role="focus"] .me-place-label{
  fill:#f7efd9;
  font-weight:650;
}
.me-map [data-story-role="context"] .me-place-label-bg{
  fill:rgba(7,11,16,.58);
  stroke:color-mix(in srgb,var(--me-accent,#e8c879) 16%,transparent);
  stroke-width:.45;
}
.me-map [data-story-role="context"] .me-place-label{
  fill:color-mix(in srgb,var(--me-label-text,#f4eedd) 76%,var(--me-muted,#9aa2ae));
  font-weight:520;
}
.me-map [data-story-role="candidate"] .me-place-label-bg{
  fill:rgba(7,11,16,.42);
  stroke:rgba(155,140,240,.28);
  stroke-width:.45;
  stroke-dasharray:2 2;
}
.me-map [data-story-role="candidate"] .me-place-label{
  fill:color-mix(in srgb,#b6a9ff 64%,var(--me-muted,#9aa2ae));
  font-style:italic;
}
.me-map[data-map-theme="light"] [data-story-role="focus"] .me-place-label-bg{
  fill:rgba(255,249,235,.94);
  stroke:rgba(126,82,12,.42);
}
.me-map[data-map-theme="light"] [data-story-role="focus"] .me-place-label{fill:#2d2317}
.me-map[data-map-theme="light"] [data-story-role="context"] .me-place-label-bg{fill:rgba(255,249,235,.72)}
.me-map[data-map-theme="light"] [data-story-role="candidate"] .me-place-label-bg{fill:rgba(249,244,255,.72)}
/* Label declutter: a suppressed label keeps its authored opacity but stops
   painting, so clipped or colliding captions never reach the reader. A suppressed
   annotation (a geography name or a corridor caption) is its own background layer
   and is hidden on the node itself, never together with its sibling labels. */
.me-map [data-label-annotation="1"][data-label-declutter="hidden"]{opacity:0!important}
.me-map g[data-label-declutter="hidden"] .me-place-label,
.me-map g[data-label-declutter="hidden"] .me-place-label-bg,
.me-map g[data-label-declutter="hidden"] .me-place-label-leader{opacity:0!important}

.me-map svg[data-zoom-bucket="overview"] #me-base-geo .lbl-z1,
.me-map svg[data-zoom-bucket="overview"] #me-base-geo .lbl-z2,
.me-map svg[data-zoom-bucket="overview"] #me-base-geo .region-he,
.me-map svg[data-zoom-bucket="overview"] #me-base-geo #routeWaypoints,
.me-map svg[data-zoom-bucket="overview"] #me-base-geo #tradeRoutes,
.me-map svg[data-zoom-bucket="overview"] #me-base-geo #coordGrid,
.me-map svg[data-zoom-bucket="overview"] #me-base-geo #starDeep,
.me-map svg[data-zoom-bucket="overview"] #me-base-geo #starMid,
.me-map svg[data-zoom-bucket="overview"] #me-base-geo #starField,
.me-map svg[data-zoom-bucket="overview"] #me-base-geo #starMilky,
.me-map svg[data-zoom-bucket="overview"] #me-base-geo #starShoot,
.me-map svg[data-zoom-bucket="overview"] #me-base-geo #starMoriah,
.me-map svg[data-zoom-bucket="overview"] #me-ctx,
.me-map svg[data-zoom-bucket="overview"] #me-markers [data-label-priority="detail"] .me-place-label-part,
.me-map svg[data-zoom-bucket="region"] #me-base-geo .lbl-z2,
.me-map svg[data-zoom-bucket="region"] #me-base-geo .region-he,
.me-map svg[data-zoom-bucket="region"] #me-base-geo #coordGrid{display:none}
.me-map svg[data-zoom-bucket="region"] #me-ctx{opacity:.35}
.me-map svg[data-zoom-bucket="detail"] #me-ctx{opacity:.55}
.me-map svg[data-zoom-bucket="region"] #me-base-geo #tradeRoutes{opacity:.18}
.me-map svg[data-zoom-bucket="detail"] #me-base-geo #tradeRoutes{opacity:.1}
.me-map svg[data-zoom-bucket="detail"] #me-base-geo #routeWaypoints{opacity:.2}

.me-map .me-story-chip--active{background:color-mix(in srgb,var(--me-accent,#e8c879) 20%,transparent);border-color:color-mix(in srgb,var(--me-accent,#e8c879) 45%,transparent);color:var(--me-accent,#e8c879)}
.me-map [data-me-layer-hidden="1"]{visibility:hidden;pointer-events:none}


/* Premium light cartography: authored colors per layer, never one global wash. */
.me-map[data-map-theme="light"] .me-canvas svg{filter:var(--me-svg-filter)}
.me-map[data-map-theme="light"] #me-base-geo{opacity:1}
.me-map[data-map-theme="light"] #terrain>rect:first-child{fill:#d8c9aa!important}
.me-map[data-map-theme="light"] #terrain>rect:nth-child(2){fill:#b7a47c!important;opacity:.16!important;filter:none!important}
.me-map[data-map-theme="light"] #terrain .water-body{fill:#9db9b8!important;stroke:#68898d!important;stroke-opacity:.72!important}
.me-map[data-map-theme="light"] #terrain .water-pattern{fill:#6f939a!important;opacity:.12!important}
.me-map[data-map-theme="light"] #terrain path[stroke="#2d4a66"],.me-map[data-map-theme="light"] #terrain path[stroke="#4a80a8"]{stroke:#5f8790!important}
.me-map[data-map-theme="light"] #terrain .sea-label{fill:#416772!important;opacity:.58}
.me-map[data-map-theme="light"] #terrain .region-label{fill:#665a43!important;opacity:.58}
.me-map[data-map-theme="light"] #terrain #tradeRoutes{opacity:.34}
.me-map[data-map-theme="light"] #me-paths .me-route-main{filter:brightness(.68) saturate(1.28)}
.me-map[data-map-theme="light"] #me-paths .me-route-underlay{mix-blend-mode:multiply;opacity:.09}
.me-map[data-map-theme="light"] .me-place-label{fill:var(--me-label-text,#30291f)!important}
.me-map[data-map-theme="light"] .me-stage-dot,.me-map[data-map-theme="light"] .me-subtitle{color:#655b4e}

/* Media queries */
@media(min-width:640px){
  .me-title{font-size:28px}
  .me-panel{left:12px;right:auto;bottom:12px;width:420px;max-height:calc(100% - 24px);border-radius:14px;border:1px solid rgba(232,200,121,.2);transform:translateX(calc(-100% - 32px))}
  .me-panel--open{transform:translateX(0)}
  .me-header{padding:16px 20px}
  .me-life{display:none!important}
  .me-panel__resize{display:block}
  .me-minimap{width:170px;height:128px;bottom:12px;right:60px}
  .me-intro__title{font-size:38px}
  .me-intro__he{font-size:20px}
  .me-legend{display:block}
}
/* Respect reduced-motion preference (a11y): disable decorative animations
   so the map stays fully usable without vestibular triggers. Pan/zoom and
   all interactive behaviour remain functional — only transitions/animations
   are neutralised. */
@media(prefers-reduced-motion:reduce){
  .me-map *,.me-map *::before,.me-map *::after{
    animation-duration:.001ms !important;
    animation-iteration-count:1 !important;
    transition-duration:.001ms !important;
    scroll-behavior:auto !important;
  }
  .me-canvas,.me-canvas svg{will-change:auto}
}

      `;
      document.head.appendChild(css);
    }
    baseCssLeaseCount+=1;
    baseCssLeaseActive=true;

    // Build DOM
    container.innerHTML='';
    container.className='me-map'+(routeArchetype?` me-map--${routeArchetype}`:'');
    if(routeArchetype)container.setAttribute('data-map-archetype',routeArchetype);
    else container.removeAttribute('data-map-archetype');
    container.setAttribute('data-map-capabilities',routeCapabilities.join(' '));
    container.setAttribute('data-map-coordinate-family',cfg.coordinateSpace?.family||'unassigned');
    container.setAttribute('data-map-scale-status',cfg.scaleStatus||'uncalibrated');
    if(hasDistanceScale(cfg.kmPerUnit,cfg.scaleStatus))container.setAttribute('data-map-km-per-unit',String(cfg.kmPerUnit));
    else container.removeAttribute('data-map-km-per-unit');
    
    const canvas=document.createElement('div');canvas.className='me-canvas';
    function viewportAspect(){
      const r=canvas.isConnected?canvas.getBoundingClientRect():container.getBoundingClientRect();
      return r.width>1&&r.height>1?r.height/r.width:cfg.H0/cfg.W0;
    }
    function viewHeightForWidth(width){return width*viewportAspect()}
    function clampViewAround(cx,cy,width){
      const w=clamp(width,activeMinViewWidth(),cfg.maxW),h=viewHeightForWidth(w);
      // A tall portrait frame can be higher than the authored map plus its
      // padding, which inverts the vertical clamp interval. Clamping into an
      // inverted interval throws the frame to one of its bounds and pushes the
      // route to the edge of the screen; an authored frame that large is kept
      // centred instead.
      return{x:clampViewAxis(cx-w/2,w,cfg.W0,cfg.padX),y:clampViewAxis(cy-h/2,h,cfg.H0,cfg.padY),w,h};
    }
    const authoredMobileInit=route.meta?.mobile_viewport_init;
    if(matchMedia('(max-width:560px)').matches&&authoredMobileInit){
      const mv=Array.isArray(authoredMobileInit)?{cx:authoredMobileInit[0],cy:authoredMobileInit[1],w:authoredMobileInit[2]}:authoredMobileInit;
      view=clampViewAround(Number(mv.cx)||cfg.W0/2,Number(mv.cy)||cfg.H0/2,Number(mv.w)||Math.min(cfg.W0,680));
    }else{
      const centerX=view.x+view.w/2,centerY=view.y+view.h/2;
      view=clampViewAround(centerX,centerY,view.w);
    }
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox',`${view.x} ${view.y} ${view.w} ${view.h}`);
    svg.setAttribute('preserveAspectRatio','xMidYMid meet');
    // Rendering quality: keep glyph shaping and curve geometry at full precision
    // so labels and the authored geography stay crisp at every zoom and in the
    // exported 2x/3x PNG previews.
    svg.setAttribute('text-rendering','optimizeLegibility');
    svg.setAttribute('shape-rendering','geometricPrecision');
    // GBS-KARTY-SVG-UNNAMED: корень карты не имел ни роли, ни доступного имени, поэтому
    // AT входила в безымянную графику 1440x900, содержащую десятки контролов
    // «Открыть досье: …». Внутрипродуктовый эталон /map/ (src/components/map/
    // AtlasBody.astro:90) объявляет role="application" с aria-label, называющим
    // поверхность и способ управления; здесь тот же приём и имя называет МАРШРУТ.
    //
    // Имя задано через aria-label, а НЕ через <title>: браузеры показывают SVG <title>
    // как нативный тултип при наведении, и корневой <title> дал бы всплывающую подпись
    // на всю площадь карты. Нативный тултип рисуется слоем ОС, в headless-снимке его не
    // видно, то есть проверить такой побочный эффект инструментом нельзя — поэтому он
    // не вносится вовсе. <desc> тултип не порождает и оставлен для развёрнутого
    // описания через aria-describedby.
    //
    // Идентификатор привязан к mapInstanceToken, как остальные id движка
    // (me-tab-…, me-tabpanel-…), поэтому перерисовки не плодят дубли.
    const svgDescId=`me-svg-desc-${mapInstanceToken}`;
    const routeTitle=String(route.meta?.title||'').trim()||'Интерактивная карта';
    const placesCount=Number((route.places||[]).length);
    const storiesCount=Number((route.stories||[]).length);
    svg.setAttribute('role','application');
    svg.setAttribute('aria-label',`Интерактивная карта: ${routeTitle}. Tab — переход по местам, Enter или пробел — досье места, Escape — закрыть.`);
    svg.setAttribute('aria-describedby',svgDescId);
    const svgDescEl=document.createElementNS('http://www.w3.org/2000/svg','desc');
    svgDescEl.id=svgDescId;
    svgDescEl.textContent=`${routeTitle}. Маршрут содержит ${placesCount} `
      +`${pluralRu(placesCount,'место','места','мест')} и ${storiesCount} `
      +`${pluralRu(storiesCount,'сюжет','сюжета','сюжетов')}. Интерактивные места — в отдельном`
      +` слое и доступны клавиатурой: Tab переходит по местам, Enter или пробел открывает`
      +` досье места, Escape закрывает его. Географическая основа карты — отдельный`
      +` неинтерактивный слой.`;
    svg.appendChild(svgDescEl);
    function semanticZoomBucket(width=view.w){
      // Authored map width remains the primary semantic contract. Rendered
      // density only resolves narrow portrait canvases where raw width lies.
      if(width>=semanticOverviewMinW)return 'overview';
      const renderedWidth=(canvas.isConnected?canvas:container).getBoundingClientRect().width;
      if(renderedWidth>1){
        const unitsPerPixel=width/renderedWidth;
        const overviewMinDensity=Number(semanticZoomConfig.overview_min_units_per_pixel ?? semanticZoomConfig.overviewMinUnitsPerPixel) || 1.25;
        const detailMaxDensity=Number(semanticZoomConfig.detail_max_units_per_pixel ?? semanticZoomConfig.detailMaxUnitsPerPixel) || 0.72;
        if(unitsPerPixel>=overviewMinDensity)return 'overview';
        if(width<=semanticDetailMaxW&&unitsPerPixel<=detailMaxDensity)return 'detail';
        return 'region';
      }
      if(width>semanticDetailMaxW)return 'region';
      return 'detail';
    }
    function applySemanticZoom(){
      const bucket=semanticZoomBucket(view.w);
      svg.setAttribute('data-zoom-bucket',bucket);
      container.setAttribute('data-zoom-bucket',bucket);
      return bucket;
    }
    applySemanticZoom();
    
    // SVG layers
    const bgRect=document.createElementNS('http://www.w3.org/2000/svg','rect');
    bgRect.setAttribute('x','-400');bgRect.setAttribute('y','-400');bgRect.setAttribute('width','2700');bgRect.setAttribute('height','2230');
    bgRect.setAttribute('class','me-map-bg');bgRect.setAttribute('fill','#0d1d2e');bgRect.setAttribute('opacity','0.4');
    // Декоративная подложка: информации не несёт, поэтому явно выведена из AT.
    bgRect.setAttribute('aria-hidden','true');
    svg.appendChild(bgRect);

    // SVG defs — glow filters, gradients
    const defs=document.createElementNS('http://www.w3.org/2000/svg','defs');
    defs.innerHTML=`
      <filter id="me-glow" x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="2.5" result="blur"/>
        <feComposite in="SourceGraphic" in2="blur" operator="over"/>
      </filter>
      <filter id="me-glow-strong" x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="4" result="blur"/>
        <feColorMatrix in="blur" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 .6 0" result="color"/>
        <feComposite in="SourceGraphic" in2="color" operator="over"/>
      </filter>
      <filter id="me-shadow" x="-30%" y="-30%" width="160%" height="160%">
        <feDropShadow dx="0" dy="1" stdDeviation="2" flood-color="#000" flood-opacity="0.5"/>
      </filter>
      <filter id="me-gold-glow" x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="3" result="blur"/>
        <feColorMatrix in="blur" type="matrix" values="0.91 0 0 0 0  0.78 0 0 0 0  0.47 0 0 0 0  0 0 0 0.7 0" result="gold"/>
        <feComposite in="SourceGraphic" in2="gold" operator="over"/>
      </filter>
      <radialGradient id="me-marker-grad">
        <stop offset="0%" stop-color="#fff" stop-opacity="1"/>
        <stop offset="40%" stop-color="#e8c879" stop-opacity="0.9"/>
        <stop offset="100%" stop-color="#e8c879" stop-opacity="0"/>
      </radialGradient>
    `;
    // Arrowhead markers for stage paths
    STAGE_COLORS.forEach((clr,i) => {
      const marker = document.createElementNS('http://www.w3.org/2000/svg','marker');
      marker.setAttribute('id','me-arrow-'+i);
      marker.setAttribute('markerWidth','5');marker.setAttribute('markerHeight','4');
      marker.setAttribute('refX','4.6');marker.setAttribute('refY','2');marker.setAttribute('markerUnits','strokeWidth');marker.setAttribute('viewBox','0 0 5 4');
      marker.setAttribute('orient','auto');
      marker.innerHTML = `<path d="M0,0 L5,2 L0,4 L1.4,2 Z" fill="${clr}" opacity="0.72"/>`;
      defs.appendChild(marker);
    });
    svg.appendChild(defs);

    // ═══ Regions layer (v0.62) — capability `regions`. Территории под маршрутами
    // и маркерами: пользователь видит уделы/царства сразу, до любой интеракции.
    // v0.62 piggybacks на существующий слой-контракт: hasCapability('regions')
    // выключает слой целиком; тени, гало и подписи — атрибутами, без CSS-хаков.
    const REGION_LABEL_SCALE = 1.4; // labelSize авторится в печатной шкале листа; в рантайме 1900×1430 применяем ×1.4 — при boot-viewport карт (w≈400) даёт ≈23px, при полном обзоре ≈6px
    const regionsG=document.createElementNS('http://www.w3.org/2000/svg','g');
    regionsG.id='me-regions';
    regionsG.setAttribute('class','me-regions');
    const regionControls=new Map();
    regionsG.setAttribute('data-layer','regions');
    regionsG.setAttribute('role','group');
    regionsG.setAttribute('aria-label','Территории карты: уделы, царства и их названия');
    regionsG.setAttribute('pointer-events','none');
    if(hasCapability('regions')){
      const CLEAN=sanitizeRouteRegions(route.regions);
      for(const region of CLEAN){
        const group=document.createElementNS('http://www.w3.org/2000/svg','g');
        group.setAttribute('class','region');
        group.setAttribute('data-rid',region.id);
        const dossier=region.dossierId && route.places.find(p=>p?.asRegion && p.id===region.dossierId);
        if(dossier && !regionControls.has(dossier.id)){
          regionControls.set(dossier.id, group);
          group.setAttribute('data-place-id',dossier.id);
          group.setAttribute('aria-label',dossier.name||region.name||region.id);
          group.setAttribute('aria-haspopup','dialog');
          group.setAttribute('data-map-search-id',dossier.id);
          group.setAttribute('data-map-search-terms',[dossier.name,region.name,dossier.he,dossier.kick,dossier.id2].filter(Boolean).join(' '));
          const activate=event=>{
            if(measuring||group.getAttribute('role')!=='button'||group.getAttribute('data-me-layer-hidden')==='1')return;
            event.preventDefault();
            event.stopPropagation();
            group.focus({preventScroll:true});
            open(dossier.id);
          };
          _on(group,'click',activate);
          _on(group,'keydown',event=>{
            if(!event.repeat && (event.key==='Enter'||event.key===' '))activate(event);
          });
        }
        if(region.era)group.setAttribute('data-era',region.era);
        const fill=document.createElementNS('http://www.w3.org/2000/svg','path');
        fill.setAttribute('d',region.d);
        fill.setAttribute('class','region-fill');
        fill.setAttribute('fill',region.tint);
        fill.setAttribute('stroke','none');
        group.appendChild(fill);
        const border=document.createElementNS('http://www.w3.org/2000/svg','path');
        border.setAttribute('d',region.d);
        border.setAttribute('class',region.border==='kingdom'?'region-border region-border-k':'region-border region-border-t');
        border.setAttribute('stroke',region.tint);
        group.appendChild(border);
        const lp=region.labelPos;
        const fs=region.labelSize*REGION_LABEL_SCALE;
        if(lp){
          if(region.badge!==undefined){
            const badgeY=lp[1]-fs*1.25;
            const circle=document.createElementNS('http://www.w3.org/2000/svg','circle');
            circle.setAttribute('cx',String(lp[0]));circle.setAttribute('cy',String(badgeY.toFixed(2)));
            circle.setAttribute('r',String((fs*0.62).toFixed(2)));
            circle.setAttribute('class','region-badge');circle.setAttribute('fill',region.tint);
            group.appendChild(circle);
            const badgeText=document.createElementNS('http://www.w3.org/2000/svg','text');
            badgeText.setAttribute('x',String(lp[0]));badgeText.setAttribute('y',String((badgeY+fs*0.22).toFixed(2)));
            badgeText.setAttribute('text-anchor','middle');
            badgeText.setAttribute('class','region-badge-t');
            badgeText.setAttribute('font-size',String((fs*0.72).toFixed(2)));
            badgeText.textContent=String(region.badge);
            group.appendChild(badgeText);
          }
          const name=document.createElementNS('http://www.w3.org/2000/svg','text');
          name.setAttribute('x',String(lp[0]));name.setAttribute('y',String(lp[1]));
          name.setAttribute('text-anchor','middle');
          name.setAttribute('class','region-name');
          name.setAttribute('font-size',String(fs.toFixed(2)));
          name.setAttribute('stroke-width',String((fs*0.2).toFixed(2)));
          name.setAttribute('letter-spacing',String((fs*0.09).toFixed(2)));
          name.textContent=(region.name||'').toUpperCase();
          group.appendChild(name);
        }
        regionsG.appendChild(group);
      }
    }

    const pathsG=document.createElementNS('http://www.w3.org/2000/svg','g');pathsG.id='me-paths';
    // Базовая карта — отдельный именованный слой, чтобы AT отличала её от
    // интерактивных мест. Не aria-hidden: подписи путей авторские (IshodMap.astro
    // задаёт path[aria-label] для коридоров с уровнем уверенности).
    pathsG.setAttribute('role','group');
    // Имя слоя не должно почти совпадать с авторским aria-label группы коридоров
    // Пи-Гахирота на Исходе («Географическая основа карты Исхода»): две группы с
    // почти одинаковым доступным именем на одной поверхности путают AT.
    pathsG.setAttribute('aria-label','Линии маршрута и географическая подложка');
    svg.appendChild(regionsG);
    svg.appendChild(pathsG);
    const waypointsG=document.createElementNS('http://www.w3.org/2000/svg','g');waypointsG.id='me-waypoints';svg.appendChild(waypointsG);
    let signatureG=document.createElementNS('http://www.w3.org/2000/svg','g');signatureG.id='me-signature';signatureG.setAttribute('data-layer','signature');signatureG.setAttribute('data-layer-all','signature');svg.appendChild(signatureG);
    const storyFocusG=document.createElementNS('http://www.w3.org/2000/svg','g');storyFocusG.id='me-story-focus';svg.appendChild(storyFocusG);
    const markersG=document.createElementNS('http://www.w3.org/2000/svg','g');markersG.id='me-markers';
    // Интерактивный слой: именно здесь живут g[role=button][tabindex=0] с
    // aria-label «Открыть досье: …». Имя слоя не содержит числа, потому что
    // фактически отрисованное количество мест зависит от semantic-zoom и
    // деклаттера — счётчик в имени врал бы на части зумов.
    markersG.setAttribute('role','group');
    markersG.setAttribute('aria-label','Интерактивные места карты: Tab — переход по местам, Enter или пробел — досье места');
    svg.appendChild(markersG);
    const ctxG=document.createElementNS('http://www.w3.org/2000/svg','g');ctxG.id='me-ctx';svg.appendChild(ctxG);
    canvas.appendChild(svg);
    container.appendChild(canvas);

    // Compass rose
    if (opts.showCompass !== false) {
      const compass = document.createElementNS('http://www.w3.org/2000/svg','g');
      compass.setAttribute('transform', 'translate(50, 80)');
      compass.style.opacity = '0.5';
      compass.style.pointerEvents = 'none';
      compass.innerHTML = `
        <circle cx="0" cy="0" r="24" fill="rgba(7,10,16,.6)" stroke="rgba(255,255,255,.1)" stroke-width="0.8"/>
        <circle cx="0" cy="0" r="20" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="0.5"/>
        <circle cx="0" cy="0" r="16" fill="none" stroke="rgba(255,255,255,.06)" stroke-width="0.3"/>
        <!-- Tick marks every 30 degrees -->
        ${Array.from({length:12},(_,i)=>`<line x1="${Math.sin(i*Math.PI/6)*18}" y1="${-Math.cos(i*Math.PI/6)*18}" x2="${Math.sin(i*Math.PI/6)*20}" y2="${-Math.cos(i*Math.PI/6)*20}" stroke="${i%3===0?'rgba(232,200,121,.4)':'rgba(255,255,255,.1)'}" stroke-width="${i%3===0?'1':'0.4'}"/>`).join('')}
        <text x="0" y="-10" text-anchor="middle" fill="#e8c879" font-size="10" font-weight="700">N</text>
        <text x="0" y="20" text-anchor="middle" fill="rgba(255,255,255,.25)" font-size="7">S</text>
        <text x="14" y="4" text-anchor="middle" fill="rgba(255,255,255,.25)" font-size="7">E</text>
        <text x="-14" y="4" text-anchor="middle" fill="rgba(255,255,255,.25)" font-size="7">W</text>
        <line x1="0" y1="-7" x2="0" y2="7" stroke="#e8c879" stroke-width="1"/>
        <line x1="-7" y1="0" x2="7" y2="0" stroke="rgba(255,255,255,.25)" stroke-width="0.5"/>
        <polygon points="0,-16 -3.5,-7 0,-8 3.5,-7" fill="#e8c879" opacity="0.85"/>
        <polygon points="0,16 -3.5,7 0,8 3.5,7" fill="rgba(255,255,255,.15)"/>
      `;
      compass.setAttribute('id','me-compass');
      compass.style.transition = 'transform .3s ease-out';
      svg.appendChild(compass);
    }


    // Header
    const header=document.createElement('div');header.className='me-header';
    const headerLeft=document.createElement('div');
    const backLink=document.createElement('a');backLink.className='me-back';backLink.href=opts.backUrl||'/karty/';backLink.textContent='← Карты';
    const titleEl=document.createElement('div');titleEl.className='me-title';titleEl.textContent=route.meta?.title||'';
    headerLeft.appendChild(backLink);headerLeft.appendChild(titleEl);
    if(route.meta?.title_he){const he=document.createElement('div');he.className='me-title-he';he.setAttribute('lang','he');he.setAttribute('dir','rtl');he.textContent=route.meta.title_he;headerLeft.appendChild(he)}
    if(route.meta?.subtitle){const sub=document.createElement('div');sub.className='me-subtitle';sub.textContent=route.meta.subtitle;headerLeft.appendChild(sub)}
    header.appendChild(headerLeft);
    
    const storiesBar=document.createElement('div');storiesBar.className='me-stories';storiesBar.setAttribute('data-horizontal-scroll','stories');storiesBar.setAttribute('role','tablist');storiesBar.setAttribute('aria-label','Сюжеты карты');
    if(hasCapability('stories'))header.appendChild(storiesBar);
    // Search input
const searchInput=document.createElement('input');searchInput.className='me-search';searchInput.type='text';searchInput.placeholder='Поиск места…';searchInput.setAttribute('aria-label','Поиск места на карте');searchInput.setAttribute('role','searchbox');
function markerStoryOpacity(inStory) {
  return inStory ? '1' : (activeStoryId === 'main' ? '.15' : '0');
}
function applySearch(announce) {
    const q = searchInput.value.toLowerCase().trim();
    const allG = markersG.querySelectorAll('g[transform]');
    const visibleIds = new Set(visiblePlaces().map(p => p.id));
    container.querySelectorAll('[data-map-match]').forEach(el=>el.removeAttribute('data-map-match'));
    if (!q) {
      allG.forEach(g => {
        const placeId = g.getAttribute('data-place-id');
        g.style.opacity = markerStoryOpacity(!placeId || visibleIds.has(placeId));
      });
      return;
    }
    let matchCount = 0;
    allG.forEach(g => {
      const placeId = g.getAttribute('data-place-id');
      if (placeId && !visibleIds.has(placeId)) {
        g.style.opacity = '0';
        return;
      }
      const text = g.querySelector('text');
      let match = false;
      if (text && text.textContent && text.textContent.toLowerCase().includes(q)) match = true;
      if (!match) {
        if (placeId) {
          const place = (route.places||[]).find(p => p.id === placeId);
          if (place) {
            const haystack = [place.story, place.bible, place.arch, place.kick, place.id1, place.id2].join(' ').toLowerCase();
            if (haystack.includes(q)) match = true;
          }
        }
      }
      g.style.opacity = match ? '1' : '.08';
      // Highlight matching text in label
      if (announce && match && q.length >= 2) {
        const labelEl = g.querySelector('text');
        if (labelEl) {
          labelEl.setAttribute('fill', '#e8c879');
          labelEl.setAttribute('font-weight', '700');
          _tm(() => {
            const markerStillInStory = !placeId || visiblePlaces().some(p => p.id === placeId);
            labelEl.setAttribute('fill', markerStillInStory ? '#f4eedd' : '#555');
            labelEl.setAttribute('font-weight','');
          }, 3000);
        }
      }
      if (match) matchCount++;
      // Pulse the dot of matching marker
      const dot = g.querySelector('.me-marker-dot');
      if (announce && dot && match) {
        dot.style.transition = 'r .15s cubic-bezier(.34,1.56,.64,1)';
        dot.setAttribute('r', '7');
        _tm(() => { if(dot) { dot.setAttribute('r','4.5'); dot.style.transition = 'r .2s ease, fill .2s ease, filter .2s ease'; } }, 400);
      }
    });
    // A filtered-out marker has zero opacity, which is not evidence of
    // a match. Editions can expose a named dossier without a point.
    for(const action of container.querySelectorAll('[data-map-search-id]')){
      if(!visibleIds.has(action.dataset.mapSearchId))continue;
      if(action.dataset.mapSearchTerms?.toLowerCase().includes(q)){
        matchCount++;
        action.setAttribute('data-map-match','');
      }
    }
    if(announce) showToast(matchCount ? 'Найдено: ' + matchCount : 'Ничего не найдено в активном сюжете', 1500);
    applyLayerVisibility();
}
if(opts.searchMode!=='external'){
  let searchTimer = null;
  _on(searchInput,'input',()=>{
    if(searchTimer) clearTimeout(searchTimer);
    searchTimer = _tm(() => applySearch(true), 200);
  });
}
header.appendChild(searchInput);
container.appendChild(header);

    // Theme toggle — one palette drives canvas, SVG and chrome.
    const themeBtn = document.createElement('button');
    themeBtn.className = 'me-theme-btn';
    themeBtn.title = 'Сменить тему';
    themeBtn.setAttribute('aria-label', 'Переключить тему');
    function applyMapTheme(theme,persist=true,announce=true){
      const palette=getMapThemePalette(theme);
      activeTheme=palette.id;
      container.setAttribute('data-map-theme',palette.id);
      scheduleLabelDeclutter();
      container.style.backgroundColor=palette.bg;
      container.style.color=palette.text;
      container.style.setProperty('--me-bg',palette.bg);
      container.style.setProperty('--me-panel-bg',palette.panelBg);
      container.style.setProperty('--me-text',palette.text);
      container.style.setProperty('--me-muted',palette.muted);
      container.style.setProperty('--me-accent',palette.accent);
      container.style.setProperty('--me-control-bg',palette.controlBg);
      container.style.setProperty('--me-border',palette.border);
      container.style.setProperty('--me-label-bg',palette.labelBg);
      container.style.setProperty('--me-label-text',palette.labelText);
      container.style.setProperty('--me-svg-filter',palette.svgFilter);
      bgRect.setAttribute('fill',palette.baseFill);
      bgRect.setAttribute('opacity',palette.baseOpacity);
      themeBtn.textContent=palette.id==='dark'?'🌙':'☀️';
      themeBtn.setAttribute('aria-pressed',palette.id==='light'?'true':'false');
      if(persist){try{localStorage.setItem(themeStorageKey,palette.id)}catch(e){}}
      if(announce)showToast(palette.id==='dark'?'Тёмная тема':'Светлая тема',1200);
      return palette;
    }
    themeBtn.addEventListener('click',()=>applyMapTheme(activeTheme==='dark'?'light':'dark',true,false));
    header.appendChild(themeBtn);

// Share button
const shareBtn=document.createElement('button');shareBtn.className='me-share-btn';shareBtn.title='Поделиться';shareBtn.textContent='↗';
_on(shareBtn,'click',()=>{
  const st=getState();
  const url=buildMapStateUrl(location,st);
  if(navigator.share)navigator.share({title:document.title,url}).catch(()=>navigator.clipboard?.writeText(url));
  else navigator.clipboard?.writeText(url).then(()=>{
    showToast('Ссылка скопирована');shareBtn.textContent='✓';_tm(()=>shareBtn.textContent='↗',1500);
  });
});
header.appendChild(shareBtn);

    // Toast notification
    const toastEl = document.createElement('div');
    toastEl.className = 'me-toast';
    toastEl.setAttribute('role','status');
    toastEl.setAttribute('aria-live','polite');
    toastEl.setAttribute('aria-atomic','true');
    container.appendChild(toastEl);
    function showToast(msg, duration = 2000) {
      toastEl.textContent = msg;
      toastEl.classList.add('me-toast--visible');
      clearTimeout(toastEl._timeout);
      toastEl._timeout = _tm(() => toastEl.classList.remove('me-toast--visible'), duration);
    }
    applyMapTheme(activeTheme,false,false);

    // Stage dots
    const stagesBar=document.createElement('div');stagesBar.className='me-stages';
    if(hasCapability('stages'))container.appendChild(stagesBar);


    // Timeline bar
    if (hasCapability('stages') && (route.stages||[]).length > 1) {
      const timelineWrap = document.createElement('div');
      timelineWrap.className = 'me-timeline';
      const timelineTrack = document.createElement('div');
      timelineTrack.className = 'me-timeline__track';
      timelineTrack.innerHTML = '<span class="me-timeline__line"></span>';
      (route.stages||[]).forEach((st, i) => {
        const item = document.createElement('div');
        item.className = 'me-timeline__item';
        item.innerHTML = `<span class="me-timeline__dot" style="background:${getStageColor(i)}"></span><span class="me-timeline__era">${esc(st.n)}</span><span class="me-timeline__label">${esc(st.age||st.t||'')}</span>`;
        item.addEventListener('click', () => {
          const place = firstPlaceForStage(i);
          if (place) open(place.id);
          // Highlight clicked
          timelineTrack.querySelectorAll('.me-timeline__item').forEach(el => el.classList.remove('me-timeline__item--active'));
          item.classList.add('me-timeline__item--active');
        });
        timelineTrack.appendChild(item);
      });
      timelineWrap.appendChild(timelineTrack);
      container.appendChild(timelineWrap);
    }


    // Life Timeline (bottom)
    if (hasCapability('timeline') && route.timeline && route.timeline.length > 0) {
      const lifeWrap = document.createElement('div');
      lifeWrap.className = 'me-life';
      const lifeTrack = document.createElement('div');
      lifeTrack.className = 'me-life__track';
      lifeTrack.innerHTML = '<span class="me-life__line"></span>';
      
      route.timeline.forEach((item, i) => {
        const div = document.createElement('div');
        div.className = 'me-life__item';
        const clr = item.color || getStageColor(item.stage||0);
        div.style.setProperty('--me-life-clr', clr);
        div.innerHTML = `<span class="me-life__dot" style="background:${clr}"></span><span class="me-life__era">${esc(item.era||'')}</span><span class="me-life__label">${esc(item.label||'')}</span>`;
        div.addEventListener('click', () => {
          const place = firstPlaceForStage(item.stage);
          if (place) open(place.id);
          lifeTrack.querySelectorAll('.me-life__item').forEach(el => el.classList.remove('me-life__item--active'));
          div.classList.add('me-life__item--active');
        });
        lifeTrack.appendChild(div);
      });
      lifeWrap.appendChild(lifeTrack);
      container.appendChild(lifeWrap);
    }
  
    // Zoom controls
    const zoomControls=document.createElement('div');zoomControls.className='me-zoom';
    zoomControls.innerHTML='<button class="me-zoom-btn" data-zoom="in" title="Приблизить">+</button><button class="me-zoom-btn" data-zoom="out" title="Отдалить">−</button><button class="me-zoom-btn" data-zoom="reset" title="Сбросить">⌂</button><button class="me-zoom-btn" data-measure title="Измерить расстояние" aria-pressed="false" style="font-size:12px">↔</button>';
    container.appendChild(zoomControls);
    // Zoom with hold-to-repeat
    let zoomRepeatTimer = null;
    let suppressZoomClickUntil = 0;
    function zoomOnce(dir) {
      const cx=view.x+view.w/2,cy=view.y+view.h/2;
      const nw=dir==='in'?Math.max(activeMinViewWidth(),view.w*0.85):Math.min(cfg.maxW,view.w*1.15);
      flyTo(cx,cy,nw,150);
    }
    function startZoomRepeat(dir) {
      // Another finger may start a hold before the first one ends.
      stopZoomRepeat();
      zoomOnce(dir);
      zoomRepeatTimer = _ti(() => zoomOnce(dir), 120);
    }
    function stopZoomRepeat() {
      _stopInterval(zoomRepeatTimer);
      zoomRepeatTimer = null;
    }
    _on(window, 'blur', stopZoomRepeat);
    _on(window, 'pagehide', stopZoomRepeat);
    ['in','out'].forEach(dir => {
      const btn = zoomControls.querySelector('[data-zoom='+dir+']');
      if (!btn) return;
      _on(btn, 'mousedown', (e) => { e.preventDefault(); suppressZoomClickUntil=Date.now()+800; startZoomRepeat(dir); });
      _on(btn, 'mouseup', stopZoomRepeat);
      _on(btn, 'mouseleave', stopZoomRepeat);
      _on(btn, 'pointercancel', stopZoomRepeat);
      _on(btn, 'touchcancel', stopZoomRepeat);
      _on(btn, 'touchstart', (e) => { e.preventDefault(); suppressZoomClickUntil=Date.now()+800; startZoomRepeat(dir); });
      _on(btn, 'touchend', stopZoomRepeat);
      _on(btn, 'click', (e) => {
        e.preventDefault();
        if(Date.now()<suppressZoomClickUntil)return;
        zoomOnce(dir);
      });
    });
    _on(zoomControls.querySelector('[data-zoom=reset]'),'click',()=>{
      const raw=matchMedia('(max-width:560px)').matches?(route.meta?.mobile_viewport_init||route.meta?.viewport_init):route.meta?.viewport_init;
      const initVp=Array.isArray(raw)?{cx:raw[0],cy:raw[1],w:raw[2]}:(raw||{cx:cfg.W0/2,cy:cfg.H0/2,w:cfg.W0});
      flyTo(initVp.cx,initVp.cy,initVp.w,500);
    });

    // Scale bar
    const scaleBar2 = document.createElement('div');
    scaleBar2.className = 'me-scale';
    scaleBar2.setAttribute('role','img');
    scaleBar2.setAttribute('data-scale-status',hasDistanceScale(cfg.kmPerUnit,cfg.scaleStatus)?'approximate':'uncalibrated');
    scaleBar2.style.cssText = 'position:absolute;z-index:10;display:flex;align-items:center;gap:6px;pointer-events:none';
    scaleBar2.innerHTML = '<div id="me-scale-line" style="height:4px;background:rgba(255,255,255,.3);border-radius:2px;transition:width .3s ease;min-width:0;flex:0 0 auto"></div><span id="me-scale-label" style="font-size:9px;color:rgba(255,255,255,.4);white-space:nowrap"></span>';
    container.appendChild(scaleBar2);
    function updateScaleBar() {
      const lineEl=scaleBar2.querySelector('#me-scale-line');
      const labelEl=scaleBar2.querySelector('#me-scale-label');
      if(!hasDistanceScale(cfg.kmPerUnit,cfg.scaleStatus)){
        lineEl.style.display='none';
        labelEl.textContent='Масштаб условный';
        scaleBar2.setAttribute('aria-label','Масштаб условный; числовая оценка расстояний недоступна');
        return;
      }
      const pxPerKm = 1 / cfg.kmPerUnit;
      const viewScale = getViewScale(canvas.getBoundingClientRect(),view);
      if (!(viewScale > 0)) return;
      const screenPxPerKm = viewScale * pxPerKm;
      // The footer reserves its own width; fit the distance bar rather
      // than letting a long scale cover a touch target.
      const horizontalDock = getComputedStyle(zoomControls).flexDirection === 'row';
      const dockGap = horizontalDock
        ? scaleBar2.getBoundingClientRect().right - zoomControls.getBoundingClientRect().right - 16
        : Infinity;
      const maxBarPx = Math.max(40, Math.min(180, dockGap - 54));
      let km = 200;
      while (km * screenPxPerKm > maxBarPx && km > 0.1) { km /= 2; }
      while (km * screenPxPerKm < 40 && km < 3200 && km * screenPxPerKm * 2 <= maxBarPx) { km *= 2; }
      const barW = Math.round(km * screenPxPerKm);
      // Keep the scale tick value exact to the rendered length; unlike
      // measured distances this is a reference interval, not a result.
      const displayKm=Number(km.toFixed(4));
      lineEl.style.width = barW + 'px';
      labelEl.textContent = '≈ ' + displayKm + ' км';
      scaleBar2.setAttribute('aria-label','Приблизительный масштаб: '+displayKm+' км');
    }
    if (typeof ResizeObserver === 'function') {
      scaleResizeObserver = new ResizeObserver(() => {
        const rect=canvas.getBoundingClientRect();
        if(!(rect.width>1&&rect.height>1))return;
        if(opts.fitWorldOnResize)cfg.maxW=Math.max(2600,cfg.H0*rect.width/rect.height);
        const nextHeight=view.w*rect.height/rect.width;
        if(Math.abs(nextHeight-view.h)>0.01){
          // A panel may resize the canvas during a camera flight. The target
          // belongs to the map, but the interpolated box belongs to the old
          // viewport. Refit both endpoints without scheduling a second flight.
          if(activeFlight)activeFlight.refit();
          if(guidedFrame&&!activeFlight)view=guidedFrame();
          else view=clampViewAround(view.x+view.w/2,view.y+view.h/2,view.w);
        }
        applyViewBox();
      });
      scaleResizeObserver.observe(canvas);
    }

    // Panel backdrop. It is purely a dimming layer: it must stay inert so a
    // marker under the scrim is still clickable while a dossier is open.
    // "Click outside closes" is handled on the canvas instead (see below).
    const panelBackdrop=document.createElement('div');panelBackdrop.className='me-panel__backdrop';
    panelBackdrop.setAttribute('aria-hidden','true');
    container.appendChild(panelBackdrop);
    
    // Panel
    const panel=document.createElement('div');panel.className='me-panel';
    // The panel behaves modally (the map behind it is inert while it is open),
    // so it is announced as a dialog and labelled with the open place.
    panel.setAttribute('role','dialog');
    panel.setAttribute('aria-modal','true');
    panel.setAttribute('aria-label','Досье места');
    panel.setAttribute('aria-hidden','true');
    panel.setAttribute('inert','');
    panel.innerHTML='<button class="me-panel__close" type="button" aria-label="Закрыть досье">×</button><button class="me-panel__scroll-top" type="button" aria-label="К началу досье" style="display:none;position:absolute;top:10px;right:44px;z-index:5;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.1);border-radius:6px;color:#9aa2ae;font-size:14px;cursor:pointer;padding:3px 7px;line-height:1">↑</button><div class="me-panel__resize"></div><div class="me-tour-progress" id="me-tour-bar"><div class="me-tour-progress__fill"></div><div id="me-tour-speed" role="group" aria-label="Автоматический тур"><button type="button" id="me-tour-stop" aria-label="Остановить тур">Стоп</button><button type="button" id="me-tour-slower" aria-label="Замедлить тур" title="Медленнее">−</button><button type="button" id="me-tour-faster" aria-label="Ускорить тур" title="Быстрее">+</button><span class="me-tour-step"></span></div></div><div class="me-panel__head"></div><div class="me-tabs"></div><div class="me-content"></div><div class="me-nav"></div>';
    // Scroll-to-top button logic
    const scrollTopBtn = panel.querySelector('.me-panel__scroll-top');
    const contentEl = panel.querySelector('.me-content');
    if (scrollTopBtn && contentEl) {
      scrollTopBtn.addEventListener('click', () => { contentEl.scrollTo({top:0, behavior:'smooth'}); });
      const origShowScroll = () => {
        if (contentEl.scrollTop > 200) { scrollTopBtn.style.display = 'block'; }
        else { scrollTopBtn.style.display = 'none'; }
      };
      contentEl.addEventListener('scroll', origShowScroll);
    }
    // Panel resize (desktop sidebar)
    const resizeHandle = panel.querySelector('.me-panel__resize');
    let resizing = false;
    let resizeStartX = 0;
    let panelStartWidth = 0;
    if (resizeHandle) {
      resizeHandle.addEventListener('pointerdown', e => {
        e.preventDefault();
        resizeHandle.setPointerCapture(e.pointerId);
        resizing = true;
        resizeStartX = e.clientX;
        panelStartWidth = panel.offsetWidth;
        document.body.style.userSelect = 'none';
      });
      // Use _on() so document-level listeners are tracked and cleaned up by _cleanupAll()
      // (avoids the only real listener leak: document.pointermove/pointerup during panel resize)
      _on(document, 'pointermove', e => {
        if (!resizing) return;
        const dx = resizeStartX - e.clientX;
        const newWidth = clamp(panelStartWidth + dx, 280, 700);
        panel.style.width = newWidth + 'px';
      });
      _on(document, 'pointerup', () => {
        if (resizing) {
          resizing = false;
          document.body.style.userSelect = '';
          // Save panel width
          try {
            localStorage.setItem('me-panel-width-' + (route.meta?.id || 'map'), panel.style.width);
          } catch(e) {}
        }
      });
      // Restore saved panel width
      try {
        const saved = localStorage.getItem('me-panel-width-' + (route.meta?.id || 'map'));
        if (saved) panel.style.width = saved;
      } catch(e) {}
    }
    // Legend
const legend=document.createElement('div');legend.className='me-legend';
const legendItems=(route.stages||[]).map((st,i)=>`<div class="me-legend__item"><span class="me-legend__dot" style="background:${getStageColor(i)}"></span>${st.t||''}</div>`).join('');
const sigLegend=route.signature?`<div class="me-legend__item me-legend__item--signature me-signature-note" data-signature-note="${esc(route.signature.type||'')}"><span class="me-legend__dot" style="background:#e8c879;box-shadow:0 0 8px rgba(232,200,121,.55)"></span><span class="me-legend__sig-body"><span class="me-legend__sig-label">${esc(route.signature.label||'Сигнатура карты')}</span>${route.signature.description?`<span class="me-legend__sig-desc">${esc(route.signature.description)}</span>`:''}</span></div>`:'';
legend.innerHTML=`<div class="me-legend__title">Этапы <span class="me-legend__arrow">▾</span></div>${legendItems}${sigLegend}`;
// Legend arrow rotation on expand
const legendArrow = legend.querySelector('.me-legend__arrow');
legendObserver = new MutationObserver(() => {
  if (legendArrow) {
    legendArrow.style.transform = legend.classList.contains('me-legend--expanded') ? 'rotate(180deg)' : 'rotate(0deg)';
    legendArrow.style.transition = 'transform .25s ease';
  }
});
legendObserver.observe(legend, { attributes: true, attributeFilter: ['class'] });
container.appendChild(legend);
container.appendChild(panel);

    // Minimap (if opts.showMinimap)
    if (opts.showMinimap) {
      const mm = document.createElement('div');
      mm.className = 'me-minimap';
      mm.innerHTML = '<svg viewBox="0 0 1900 1430" preserveAspectRatio="xMidYMid meet"><rect x="0" y="0" width="1900" height="1430" fill="rgba(7,10,16,.6)" stroke="rgba(255,255,255,.15)" stroke-width="2"/><g id="me-mm-dots"></g><rect id="me-mm-rect" fill="rgba(232,200,121,.08)" stroke="rgba(232,200,121,.4)" stroke-width="1" rx="4" style="transition: all .2s ease"/></svg>';
      // Add place dots to minimap
      const mmDots = mm.querySelector('#me-mm-dots');
      (route.places||[]).filter(hasRenderablePoint).forEach(place => {
        const dot = document.createElementNS('http://www.w3.org/2000/svg','circle');
        dot.setAttribute('cx', place.x);
        dot.setAttribute('cy', place.y);
        dot.setAttribute('r', '2.5');
        dot.setAttribute('fill', getStageColor(place.stage||0));
        dot.setAttribute('opacity', '0.7');
        mmDots.appendChild(dot);
      });
      container.appendChild(mm);
      // Click minimap to navigate
      mm.addEventListener('click', (e) => {
        const svgEl = mm.querySelector('svg');
        if (!svgEl) return;
        const rect = svgEl.getBoundingClientRect();
        const scX = 1900 / rect.width;
        const scY = 1430 / rect.height;
        const mx = (e.clientX - rect.left) * scX;
        const my = (e.clientY - rect.top) * scY;
        flyTo(mx, my, view.w);
        haptic();
      });
      
      function updateMinimap() {
        const mmRect = mm.querySelector('#me-mm-rect');
        if (!mmRect) return;
        mmRect.setAttribute('x', view.x);
        mmRect.setAttribute('y', view.y);
        mmRect.setAttribute('width', view.w);
        mmRect.setAttribute('height', view.h);
      }
      
      // Update minimap on view change (call after flyTo/pan/zoom)
      const origFlyTo = flyTo;
      flyTo = function(cx, cy, w, duration) {
        const result = origFlyTo(cx, cy, w, duration);
        updateMinimap();
        return result;
      };
    }

    // Layer toggles — persistent token membership, reapplied after every render.
    function collectLayerElements(layer){
      const elements=new Set();
      svg.querySelectorAll('[data-layer]').forEach(el=>{
        if(normalizeLayerTokens(el.getAttribute('data-layer')).includes(String(layer.id)))elements.add(el);
      });
      if(layer.selector){try{svg.querySelectorAll(layer.selector).forEach(el=>elements.add(el))}catch(e){}}
      if(layer.pathSelector){try{svg.querySelectorAll(layer.pathSelector).forEach(el=>elements.add(el))}catch(e){}}
      return [...elements];
    }
    function applyLayerVisibility(){
      const membership=new Map();
      layerDefinitions.forEach(layer=>{
        if(!layer||!layer.id)return;
        collectLayerElements(layer).forEach(el=>{
          if(!membership.has(el))membership.set(el,{all:new Set(normalizeLayerTokens(el.getAttribute('data-layer-all'))),any:new Set(normalizeLayerTokens(el.getAttribute('data-layer-any'))),explicit:new Set()});
          const info=membership.get(el);
          if(!info.all.has(String(layer.id))&&!info.any.has(String(layer.id)))info.explicit.add(String(layer.id));
        });
      });
      membership.forEach((info,el)=>{
        if(el.getAttribute('data-me-layer-hidden')!=='1'){
          el.setAttribute('data-me-layer-visible-opacity',el.style.opacity||'');
          el.setAttribute('data-me-layer-visible-visibility',el.style.visibility||'');
          el.setAttribute('data-me-layer-visible-pointer',el.style.pointerEvents||'');
        }
        const restrictive=[...info.all,...info.explicit].filter(id=>layerState.has(id));
        const alternatives=[...info.any].filter(id=>layerState.has(id));
        const selectedStoryElement=activeStoryId!=='main'&&el.getAttribute('data-story-active')==='1';
        // A selected story reveals its own places, yet a facet the reader switched
        // off explicitly stays off across story changes.
        const restrictivelyHidden=restrictive.some(id=>layerState.get(id)===false&&(!selectedStoryElement||explicitLayerChoices.has(id)));
        const withoutAlternative=alternatives.length>0&&!alternatives.some(id=>layerState.get(id)!==false)&&(!selectedStoryElement||alternatives.some(id=>explicitLayerChoices.has(id)));
        const hidden=restrictivelyHidden||withoutAlternative;
        el.setAttribute('data-me-layer-hidden',hidden?'1':'0');
        if(hidden){
          el.style.opacity='0';el.style.visibility='hidden';el.style.pointerEvents='none';el.setAttribute('aria-hidden','true');
        }else{
          el.style.opacity=el.getAttribute('data-me-layer-visible-opacity')||'';
          el.style.visibility=el.getAttribute('data-me-layer-visible-visibility')||'';
          el.style.pointerEvents=el.getAttribute('data-me-layer-visible-pointer')||'';
          el.removeAttribute('aria-hidden');
        }
      });
    }
    function setLayerEnabled(id,enabled,announce=true){
      if(!layerState.has(id))return false;
      layerState.set(id,!!enabled);
      explicitLayerChoices.add(String(id));
      const row=container.querySelector(`.me-layers__row[data-layer-id="${id}"]`);
      const toggle=row&&row.querySelector('.me-layers__toggle');
      if(toggle){toggle.classList.toggle('me-layers__toggle--on',!!enabled);toggle.setAttribute('aria-pressed',enabled?'true':'false')}
      applyLayerVisibility();
      if(announce){const layer=layerDefinitions.find(item=>String(item.id)===String(id));showToast((layer?.label||id)+(enabled?' показан':' скрыт'),1200)}
      return true;
    }
    if(layerDefinitions.length){
      const layerPanel=document.createElement('div');
      layerPanel.className='me-layers';
      const layerSummary=document.createElement('button');
      layerSummary.type='button';
      layerSummary.className='me-layers__summary';
      layerSummary.textContent='Слои';
      layerSummary.setAttribute('aria-expanded','false');
      const layerBody=document.createElement('div');
      layerBody.className='me-layers__body';
      layerBody.id=`me-layers-body-${mapInstanceToken}`;
      layerSummary.setAttribute('aria-controls',layerBody.id);
      layerPanel.appendChild(layerSummary);
      layerPanel.appendChild(layerBody);
      _on(layerSummary,'click',()=>{
        const expanded=layerPanel.classList.toggle('me-layers--expanded');
        layerSummary.setAttribute('aria-expanded',expanded?'true':'false');
      });
      layerDefinitions.forEach((layer,i)=>{
        const id=String(layer.id||'');
        const row=document.createElement('div');row.className='me-layers__row';row.setAttribute('data-layer-id',id);
        const color=layer.color||getStageColor(i);
        row.innerHTML=`<span class="me-layers__dot" style="background:${color}"></span><span class="me-layers__name">${esc(layer.label||id)}</span>`;
        const toggle=document.createElement('button');
        const enabled=layerState.get(id)!==false;
        toggle.className=`me-layers__toggle${enabled?' me-layers__toggle--on':''}`;
        toggle.setAttribute('aria-label',`Переключить слой ${layer.label||id}`);
        toggle.setAttribute('aria-pressed',enabled?'true':'false');
        toggle.addEventListener('click',()=>setLayerEnabled(id,layerState.get(id)===false));
        row.appendChild(toggle);layerBody.appendChild(row);
      });
      container.appendChild(layerPanel);
    }


    // Toggle legend on click
    _on(legend,'click', () => {
      legend.classList.toggle('me-legend--expanded');
    });


    // ── State helpers ──
    function visiblePlaces(){
      const story=(route.stories||[]).find(s=>s.id===activeStoryId);
      if(!story||!(story.places||story.place_ids))return route.places||[];
      const ids=new Set(story.places||story.place_ids||[]);
      return (route.places||[]).filter(p=>ids.has(p.id));
    }
    function firstPlaceForStage(index){
      if(!Number.isInteger(index))return;
      return visiblePlaces().find(place=>narrativeStage(route,place,activeStoryId)===index);
    }
    function getActivePlace(){return activePlaceId?(route.places||[]).find(p=>p.id===activePlaceId)||null:null}
    function placeIndexInStory(){
      const v=visiblePlaces();
      return activePlaceId?v.findIndex(p=>p.id===activePlaceId):-1;
    }

    // ── SVG rendering ──
    function applyViewBox(){
      svg.setAttribute('viewBox',`${view.x} ${view.y} ${view.w} ${view.h}`);
      applySemanticZoom();
      const canvasRect=canvas.getBoundingClientRect();
      const viewScale=getViewScale(canvasRect,view);
      if(!(viewScale>0))return;
      const unitsPerPixel=1/Math.max(viewScale,Number.EPSILON);
      svg.querySelectorAll('[data-screen-anchor][data-map-x][data-map-y]').forEach(anchor=>{
        const x=Number(anchor.getAttribute('data-map-x')),y=Number(anchor.getAttribute('data-map-y'));
        if(Number.isFinite(x)&&Number.isFinite(y))anchor.setAttribute('transform',`translate(${x},${y}) scale(${unitsPerPixel.toFixed(4)})`);
      });
      // Compass is anchored in screen space, not at a fixed map coordinate.
      const compass = svg.querySelector('#me-compass');
      if (compass) {
        const tiltX=(view.x/cfg.W0-0.5)*3;
        const compassX=view.x+34*unitsPerPixel;
        const compassY=view.y+54*unitsPerPixel;
        compass.setAttribute('transform',`translate(${compassX.toFixed(2)},${compassY.toFixed(2)}) scale(${unitsPerPixel.toFixed(4)}) rotate(${tiltX.toFixed(1)})`);
      }
      // Update scale bar
      if (typeof updateScaleBar === 'function') updateScaleBar();
      // Update minimap viewport rect (if minimap exists)
      const mmRect = document.getElementById('me-mm-rect');
      if (mmRect) {
        mmRect.setAttribute('x', view.x);
        mmRect.setAttribute('y', view.y);
        mmRect.setAttribute('width', view.w);
        mmRect.setAttribute('height', view.h);
      }
      scheduleLabelDeclutter();
    }

    // ── Label declutter ──
    // Place labels keep a constant CSS-pixel size, so a wide or zoomed-out view
    // can push a caption past the canvas edge or on top of a neighbour. The
    // repository contract (scripts/avraam-reference-baseline.mjs) counts clipped
    // labels and overlapping labels as verification failures, and the hub states
    // that a map must not ship with overlapping captions. A caption that does not
    // fit is therefore first mirrored to the other side of its marker and only
    // suppressed when neither side has room.
    function scheduleLabelDeclutter(){
      if(labelDeclutterFrame)return;
      labelDeclutterFrame=requestAnimationFrame(()=>{labelDeclutterFrame=0;declutterPlaceLabels();});
    }
    // The caption plate is sized from the painted text, and the webfonts arrive
    // after the first layout: without this hook the plate keeps the fallback
    // metrics and ends up narrower than the final glyph run, so two captions can
    // also drift into each other. Re-run once the fonts settle.
    if(document.fonts&&typeof document.fonts.ready?.then==='function'){
      document.fonts.ready.then(()=>{scheduleLabelDeclutter();});
      _on(document.fonts,'loadingdone',()=>{scheduleLabelDeclutter();});
    }
    function visibleOnMap(el){
      if(typeof el.checkVisibility==='function'){
        return el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true,contentVisibilityAuto:true});
      }
      const cs=getComputedStyle(el);
      return cs.visibility!=='hidden'&&Number(cs.opacity)>0.05&&el.getClientRects().length>0;
    }
    function mapReserves(forFlight=false){
      // Reserves: the canvas edge, the open dossier and every on-map control
      // (zoom column, chips, search, legend, scale bar). A caption must never sit
      // under a control, otherwise it reads as a torn-off fragment of text.
      const reserves=[];
      if(panel.classList.contains('me-panel--open')){
        const p=panel.getBoundingClientRect();
        if(p.width>1&&p.height>1)reserves.push(p);
      }
      // The intro card is a full-screen scrim, not a control: while it is up the
      // reader is looking at the card, and treating it as a reserve would
      // suppress every caption at once.
      // Editions can reserve their own controls without teaching MapEngine
      // their layout or IDs. Ignore hidden controls just like built-in ones.
      const controlSelectors=['[data-map-reserve]','.me-zoom-btn','.me-zoom','.me-share-btn','.me-theme-btn','.me-search','.me-stories','.me-story-chip','.me-stages','.me-layers','.me-legend','.me-minimap','.me-scale','.me-shortcuts','.me-back'];
      controlSelectors.forEach(selector=>{
        container.querySelectorAll(selector).forEach(el=>{
          // A dismissed overlay (the intro card) keeps its box but paints
          // nothing, so ask the engine what is actually visible instead of
          // trusting a class list.
          if(!visibleOnMap(el))return;
          const b=el.getBoundingClientRect();
          if(b.width<=1||b.height<=1)return;
          // A scale bar can grow as the camera moves. An edition may reserve
          // its full span for framing, while captions use its actual width.
          const width=forFlight&&Number(el.dataset.mapReserveWidth);
          reserves.push(width>b.width?{left:b.left,top:b.top,right:b.left+width,bottom:b.bottom}:b);
        });
      });
      return reserves;
    }
    function declutterPlaceLabels(){
      if(!markersG)return;
      const rect=(canvas.isConnected?canvas:container).getBoundingClientRect();
      if(!(rect.width>1&&rect.height>1))return;
      const reserves=mapReserves();
      const GAP=3;
      // The canvas edge is a hard boundary: a plate that crosses it reads as a
      // torn-off fragment, so captions get no outward tolerance there.
      const EDGE=0.5;
      const fits=(box)=>{
        if(box.left<rect.left+EDGE||box.top<rect.top+EDGE||box.right>rect.right-EDGE||box.bottom>rect.bottom-EDGE)return false;
        for(const r of reserves){
          if(box.right>r.left-GAP&&box.left<r.right+GAP&&box.bottom>r.top-GAP&&box.top<r.bottom+GAP)return false;
        }
        return true;
      };
      // The authored plate width is estimated from the average glyph width, which
      // under-covers long names and wide letters. Measure the painted text and
      // widen the plate so a caption never reads as a torn-off fragment.
      const fitPlate=(item)=>{
        const bg=item.bg,label=item.label;
        if(!bg||typeof label.getComputedTextLength!=='function')return;
        let textLength=0;
        try{textLength=label.getComputedTextLength()}catch(e){return}
        if(!(textLength>0))return;
        const anchorAttr=label.getAttribute('text-anchor')||'start';
        const x=Number(label.getAttribute('x'))||0;
        const room=textLength+8;
        if(anchorAttr==='middle'){
          bg.setAttribute('x',String(x-room/2));
        }else if(anchorAttr==='end'){
          bg.setAttribute('x',String(x-room+4));
        }else{
          bg.setAttribute('x',String(x-3));
        }
        bg.setAttribute('width',String(room));
      };
      const authoredOf=(g,label,bg,leader)=>{
        if(g.__meLabelAuthored)return g.__meLabelAuthored;
        const authored={
          lx:Number(label.getAttribute('x'))||0,
          ly:Number(label.getAttribute('y'))||0,
          ta:label.getAttribute('text-anchor')||'start',
          bgX:bg?Number(bg.getAttribute('x'))||0:0,
          bgW:bg?Number(bg.getAttribute('width'))||0:0,
          leader:leader?{x1:Number(leader.getAttribute('x1'))||0,y1:Number(leader.getAttribute('y1'))||0,x2:Number(leader.getAttribute('x2'))||0,y2:Number(leader.getAttribute('y2'))||0}:null,
        };
        g.__meLabelAuthored=authored;
        return authored;
      };
      const paint=(label,bg,leader,authored,mirrored)=>{
        const ta=mirrored?(authored.ta==='middle'?'middle':(authored.ta==='end'?'start':'end')):authored.ta;
        const lx=mirrored&&authored.ta!=='middle'?-authored.lx:authored.lx;
        label.setAttribute('text-anchor',ta);
        label.setAttribute('x',String(lx));
        label.setAttribute('y',String(authored.ly));
        if(bg){
          const bgX=authored.bgW?authored.bgX:0;
          const width=bg.getAttribute('width');
          const newBgX=ta==='end'?lx-Number(width)+3:ta==='middle'?authored.bgX:lx-3;
          // keep the authored background width; only its anchor follows the text
          bg.setAttribute('x',String(authored.bgW?newBgX:bgX));
        }
        if(leader&&authored.leader){
          const sign=mirrored?-1:1;
          leader.setAttribute('x1',String(authored.leader.x1*sign));
          leader.setAttribute('x2',String(authored.leader.x2*sign));
        }
      };
      const items=[];
      const callouts=opts.labelCallouts===true;
      // Waypoints also need a free placement when both sides of their pin
      // are occupied. Recompute from authored positions on every pass.
      if(callouts)for(const layer of [markersG,waypointsG]){
        layer.querySelectorAll('.study-callout').forEach(l=>l.remove());
        layer.querySelectorAll('.me-place-label,.me-place-label-bg').forEach(el=>el.removeAttribute('transform'));
      }
      markersG.querySelectorAll('g[data-place-id] .me-place-label').forEach(label=>{
        const g=label.closest('g[data-place-id]');
        if(!g)return;
        g.removeAttribute('data-label-declutter');
        g.removeAttribute('data-label-mirrored');
        const bg=g.querySelector('.me-place-label-bg');
        const leader=g.querySelector('.me-place-label-leader');
        const authored=authoredOf(g,label,bg,leader);
        paint(label,bg,leader,authored,false);
        fitPlate({label,bg});
        const role=g.getAttribute('data-story-role')||'';
        items.push({
          g,label,bg,leader,authored,
          placeholder:!g.getAttribute('data-place-id'),
          rank:role==='focus'?0:role==='context'?1:2,
          isActive:g.getAttribute('data-place-id')===activePlaceId?0:1,
          canMirror:authored.ta!=='middle',
        });
      });
      // The authored background rect is sized from an estimated glyph width and
      // can be narrower than the painted text, so the reserved box is the union
      // of the caption and its plate.
      // The waypoint captions are engine-rendered too, so they take part in the
      // same pass: they are the scientific layer, not the reading path, so they
      // queue behind the place captions and mirror to the other side of their
      // marker before they are given up.
      // The authored annotations — geography names of the shared basemap and the
      // corridor captions rendered by the route page — are not the engine's to
      // move, but they are the lowest tier: when one of them lands on a place
      // caption the annotation yields (background geography gives way to the
      // interactive reading path) and comes back as soon as the frame has room.
      const annotations=[...container.querySelectorAll('#me-base-geo text,[data-map-declutter-annotation]')];
      annotations.forEach(el=>{
        el.removeAttribute('data-label-declutter');
        el.setAttribute('data-label-annotation','1');
        if(getComputedStyle(el).display==='none')return;
        items.push({g:el,label:el,bg:null,leader:null,authored:null,placeholder:false,rank:4,isActive:1,canMirror:false,annotation:true});
      });
      waypointsG.querySelectorAll('g[data-screen-anchor="waypoint"]').forEach(g=>{
        const label=g.querySelector('text'),bg=g.querySelector('rect');
        if(!label||!bg)return;
        g.removeAttribute('data-label-declutter');
        g.removeAttribute('data-label-mirrored');
        const authored=authoredOf(g,label,bg,null);
        paint(label,bg,null,authored,false);
        fitPlate({label,bg});
        items.push({g,label,bg,leader:null,authored,placeholder:false,rank:3,isActive:1,canMirror:true});
      });
      const boxOf=(item)=>{
        const a=item.label.getBoundingClientRect();
        if(!item.bg)return a;
        const b=item.bg.getBoundingClientRect();
        if(!b.width||!b.height)return a;
        return{left:Math.min(a.left,b.left),top:Math.min(a.top,b.top),right:Math.max(a.right,b.right),bottom:Math.max(a.bottom,b.bottom),width:Math.max(a.right,b.right)-Math.min(a.left,b.left),height:Math.max(a.bottom,b.bottom)-Math.min(a.top,b.top)};
      };
      // "Not a candidate" means the reader's own choices left the caption
      // unpublished: a switched-off layer, or a story the reader has not opened.
      // A caption caught mid-fade must stay a candidate — its geometry is what
      // will be painted a moment later, and judging by the computed opacity made
      // the pass skip labels that were still transitioning, so they came back on
      // top of their already-accepted neighbours.
      const hiddenOf=(item)=>Boolean(item.g.closest('[data-me-layer-hidden="1"]'))||item.g.getAttribute('data-story-active')==='0';
      // Candidates: authored placement first, then the mirrored side. The open
      // dossier outranks story focus, which outranks context and candidates.
      // A caption inside a story layer the reader has not opened has no painted
      // box at all; it is not a candidate and must not consume a slot.
      const placeable=items.filter(item=>{
        if(hiddenOf(item))return false;
        const b=boxOf(item);
        return b.width>1&&b.height>1;
      });
      placeable.forEach(item=>{item.area=boxOf(item).width*boxOf(item).height});
      placeable.sort((a,b)=>a.isActive-b.isActive||a.rank-b.rank||b.area-a.area);
      const accepted=[];
      const leaders=[];
      function cross(a,b,c){return (b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x)}
      function intersect(a,b,c,d){return cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0}
      const pins=!callouts?[]:[...container.querySelectorAll('#me-markers .me-marker-dot,#me-waypoints circle')].filter(el=>!el.closest('[data-me-layer-hidden="1"]')).map(el=>el.getBoundingClientRect()).filter(b=>b.width>0);

      let hidden=0;
      let anchorKept=0;
      for(const item of placeable){
        const collides=(box)=>pins.some(o=>box.right>o.left-1&&box.left<o.right+1&&box.bottom>o.top-1&&box.top<o.bottom+1)||accepted.some(o=>Math.min(o.right,box.right)-Math.max(o.left,box.left)>-GAP&&Math.min(o.bottom,box.bottom)-Math.max(o.top,box.top)>-GAP);
        let box=boxOf(item);
        if(fits(box)&&!collides(box)){
          accepted.push(box);
          continue;
        }
        if(item.canMirror){
          paint(item.label,item.bg,item.leader,item.authored,true);
          fitPlate(item);
          const mirroredBox=boxOf(item);
          if(fits(mirroredBox)&&!collides(mirroredBox)){
            item.g.setAttribute('data-label-mirrored','1');
            accepted.push(mirroredBox);
            continue;
          }
          paint(item.label,item.bg,item.leader,item.authored,false);
          fitPlate(item);
        }
        // A focus place of the active story and the place whose dossier is open are
        // the reader's anchors: their caption stays painted even when neither side
        // of the marker has room (a frame edge plus an open dossier can leave
        // none), because a nameless focus marker breaks the story-hierarchy
        // contract of scripts/avraam-reference-baseline.mjs. The frame still takes
        // its slot so that a lower tier cannot paint over the anchor.
        const pinNode=callouts&&!item.leader&&!item.annotation
          ? item.g.querySelector(item.g.dataset.screenAnchor==='waypoint'?'circle':'.me-marker-dot')
          : null;
        if(pinNode){
          const pin=pinNode.getBoundingClientRect();
          const x=pin.left+pin.width/2,y=pin.top+pin.height/2;
          const matrix=item.g.getScreenCTM();
          if(matrix?.a&&matrix.d&&x>=rect.left&&x<=rect.right&&y>=rect.top&&y<=rect.bottom){
            let found=false;
            // Near a vertical edge a cluster can exhaust all six rows.
            // Retain the compact offsets for places. A waypoint may need
            // to reach across a second column to clear a longer caption.
            // If all wider placements fail, try the native plate inset of
            // 7px, still outside the 4px waypoint. All clearance checks apply.
            const columns=item.g.dataset.screenAnchor==='waypoint'?[14,34,54,7]:[14];
            for(const dx of columns){
              for(const dy of [-20,20,-40,40,-60,60]){
                for(const side of [1,-1]){
                  const left=side===1?x+dx:x-dx-box.width;
                  const top=y+dy-box.height/2;
                  const trial={left,top,right:left+box.width,bottom:top+box.height};
                  if(!fits(trial)||collides(trial))continue;
                  const origin={x,y},tip={x:x+dx*side,y:y+dy};
                  if(leaders.some(([a,b])=>intersect(a,b,origin,tip)))continue;
                  leaders.push([origin,tip]);
                  const shift='translate('+((left-box.left)/matrix.a)+' '+((top-box.top)/matrix.d)+')';
                  item.label.setAttribute('transform',shift);
                  item.bg?.setAttribute('transform',shift);
                  const line=document.createElementNS('http://www.w3.org/2000/svg','line');
                  line.setAttribute('class','me-place-label-part study-callout');
                  line.setAttribute('x2',dx*side/matrix.a);
                  line.setAttribute('y2',dy/matrix.d);
                  line.setAttribute('stroke','#614832');line.setAttribute('stroke-width','1.15');
                  line.setAttribute('pointer-events','none');
                  item.g.prepend(line);
                  accepted.push(trial);found=true;break;
                }
                if(found)break;
              }
              if(found)break;
            }
            if(found)continue;
          }
        }
        // Preserve focus priority for visible anchors only. A cropped neighbour
        // cannot own a caption once its pin has left the map.
        const anchor=callouts&&item.g.querySelector('.me-marker-dot')?.getBoundingClientRect();
        const onSheet=anchor&&anchor.right>=rect.left&&anchor.left<=rect.right&&anchor.top<=rect.bottom&&anchor.bottom>=rect.top;
        if((!callouts||onSheet)&&(item.rank===0||item.isActive===0)){
          accepted.push(box);
          anchorKept+=1;
          continue;
        }
        (item.annotation?item.label:item.g).setAttribute('data-label-declutter','hidden');
        hidden+=1;
      }
      container.setAttribute('data-label-declutter-count',String(hidden));
      container.setAttribute('data-label-declutter-total',String(items.length));
    }

    // Resolve a tap to the marker the reader actually aimed at. Overlapping hit
    // circles (dense overview zooms) put a neighbouring marker on top of the DOM
    // hit-test, so the closest marker centre wins; markers sharing one map point
    // cannot be told apart at all, so repeated taps on one pile cycle through it.
    const MARKER_TAP_RADIUS=26;
    let pileTapState=null;
    function resolveTapTarget(clickedNode,place,clientX,clientY){
      if(!Number.isFinite(clientX)||!Number.isFinite(clientY))return place.id;
      const pile=[];
      markersG.querySelectorAll('g[data-place-id][role="button"]').forEach(node=>{
        const dot=node.querySelector('.me-marker-dot')||node;
        const r=dot.getBoundingClientRect();
        if(!r.width&&!r.height)return;
        const d=Math.hypot(clientX-(r.left+r.width/2),clientY-(r.top+r.height/2));
        if(d<=MARKER_TAP_RADIUS)pile.push({node,id:node.getAttribute('data-place-id'),d});
      });
      if(!pile.length)return place.id;
      pile.sort((a,b)=>a.d-b.d);
      const bestDist=pile[0].d;
      const grouped=pile.filter(item=>item.d<=bestDist+2);
      const clickedIndex=grouped.findIndex(item=>item.node===clickedNode);
      if(clickedIndex>0)grouped.unshift(grouped.splice(clickedIndex,1)[0]);
      if(grouped.length<2)return grouped[0].id;
      const key=grouped.map(item=>item.id).sort().join('|');
      const now=performance.now();
      if(pileTapState&&pileTapState.key===key&&now-pileTapState.at<4000&&Math.hypot(clientX-pileTapState.x,clientY-pileTapState.y)<10){
        pileTapState.index=(pileTapState.index+1)%grouped.length;
      }else{
        pileTapState={key,index:0,x:clientX,y:clientY,at:now};
      }
      pileTapState.at=now;
      return grouped[pileTapState.index].id;
    }

    function renderMarkers(){
      markersG.innerHTML='';
      waypointsG.innerHTML='';
      signatureG.innerHTML='';
      storyFocusG.innerHTML='';
      pathsG.innerHTML='';
      // CTX (context) markers
      const ctxG = document.getElementById('me-ctx');
      if (ctxG) ctxG.innerHTML = '';
      (route.ctx||[]).forEach(ctx => {
        if (!ctxG) return;
        const g = document.createElementNS('http://www.w3.org/2000/svg','g');
        g.setAttribute('transform', `translate(${ctx.x},${ctx.y})`);
        g.setAttribute('data-layer', 'ctx');
        g.setAttribute('opacity', '0.4');
        const circle = document.createElementNS('http://www.w3.org/2000/svg','circle');
        circle.setAttribute('r', '2.5');
        circle.setAttribute('fill', '#9aa2ae');
        circle.setAttribute('stroke', 'transparent');
        g.appendChild(circle);
        if (ctx.name || ctx.label) {
          const text = document.createElementNS('http://www.w3.org/2000/svg','text');
          text.setAttribute('x', '6'); text.setAttribute('y', '2.5');
          text.setAttribute('fill', '#9aa2ae'); text.setAttribute('font-size', '7');
          text.setAttribute('font-style', 'italic');
          text.textContent = ctx.name || ctx.label || '';
          g.appendChild(text);
        }
        ctxG.appendChild(g);
      });

      const vis=visiblePlaces();
      const visIds=new Set(vis.map(p=>p.id));
      const allPlaces=route.places||[];

      const showAreas=[...regionControls.keys()].some(id=>visIds.has(id));
      for(const [id,group] of regionControls){
        const inStory=visIds.has(id);
        const place=allPlaces.find(p=>p.id===id);
        applyRouteLayerMembership(group,getPlaceLayerMembership(route,place));
        group.setAttribute('data-story-active',inStory?'1':'0');
        group.style.display=showAreas?'':'none';
        group.setAttribute('role',inStory?'button':'presentation');
        group.setAttribute('tabindex',inStory?'0':'-1');
        if(inStory)group.setAttribute('aria-expanded',String(id===activePlaceId));
        else group.removeAttribute('aria-expanded');
      }

      // Stage paths — authored SVG geometry is authoritative when valid.
      function normalizeAuthoredStagePaths(stage={}){
        return (Array.isArray(stage.paths)?stage.paths:[]).map((entry,index)=>{
          const d=String(entry&&entry.d||'').trim();
          if(!/^[Mm](?:\s|[-+.\d])/.test(d))return null;
          try{
            const probe=document.createElementNS('http://www.w3.org/2000/svg','path');
            probe.setAttribute('d',d);
            const length=probe.getTotalLength();
            if(!Number.isFinite(length)||length<=0)return null;
          }catch(e){return null}
          return {d,colorKey:String(entry&&entry.c||'').trim(),dash:!!(entry&&entry.dash),index,source:'authored'};
        }).filter(Boolean);
      }

      function resolveRoutePathColor(colorKey,stageIndex){
        const fallback=getStageColor(stageIndex);
        const key=String(colorKey||'').trim();
        if(!key||key==='stage')return fallback;
        if(ROUTE_PATH_COLORS[key])return ROUTE_PATH_COLORS[key];
        if(/^(?:#|rgba?\(|hsla?\(|var\(|currentColor$)/i.test(key))return key;
        return fallback;
      }

      function applyRouteLayerMembership(element,membership){
        element.setAttribute('data-layer',membership.tokens.join(' '));
        element.setAttribute('data-layer-all',membership.all.join(' '));
        element.setAttribute('data-layer-any',membership.any.join(' '));
      }

      function ensureRouteArrowMarker(id,color){
        if(defs.querySelector('#'+id))return id;
        const marker=document.createElementNS('http://www.w3.org/2000/svg','marker');
        marker.setAttribute('id',id);marker.setAttribute('markerWidth','5');marker.setAttribute('markerHeight','4');
        marker.setAttribute('refX','4.6');marker.setAttribute('refY','2');marker.setAttribute('orient','auto');marker.setAttribute('markerUnits','strokeWidth');marker.setAttribute('viewBox','0 0 5 4');
        const arrow=document.createElementNS('http://www.w3.org/2000/svg','path');
        arrow.setAttribute('d','M0,0 L5,2 L0,4 L1.4,2 Z');arrow.setAttribute('fill',color);arrow.setAttribute('opacity','0.72');
        marker.appendChild(arrow);defs.appendChild(marker);
        return id;
      }

      function ensureAuthoredArrowMarker(stageIndex,pathIndex,color){
        return ensureRouteArrowMarker('me-arrow-authored-'+stageIndex+'-'+pathIndex,color);
      }

      function ensureGeneratedArrowMarker(stageIndex,pathIndex,color){
        return ensureRouteArrowMarker('me-arrow-generated-'+stageIndex+'-'+pathIndex,color);
      }

      const activeStoryState=getStoryState(route,activeStoryId);
      const activeStoryStages=new Set(activeStoryState?.stageIds||[]);
      const activeFocusPlaceIds=new Set(activeStoryState?.focusPlaceIds||[]);
      const activeContextPlaceIds=new Set(activeStoryState?.contextPlaceIds||[]);
      function resolveStoryRole(place,inStory){
        if(!inStory)return 'hidden';
        if(activeStoryId==='main')return 'overview';
        if(place.type==='cand')return 'candidate';
        if(activeContextPlaceIds.has(place.id))return 'context';
        if(activeFocusPlaceIds.size===0||activeFocusPlaceIds.has(place.id))return 'focus';
        return 'context';
      }
      const allStoryStages=activeStoryId==='main'||activeStoryStages.size===0;
      function appendRenderedRoutePath(stageIndex,pathIndex,spec,membership){
        const color=resolveRoutePathColor(spec.colorKey,stageIndex);
        const storyActive=allStoryStages||activeStoryStages.has(stageIndex);
        const sourceKind=spec.source||'generated';
        const markerId=sourceKind==='authored'
          ?ensureAuthoredArrowMarker(stageIndex,pathIndex,color)
          :ensureGeneratedArrowMarker(stageIndex,pathIndex,color);
        const common=(element,kind,className)=>{
          element.setAttribute('d',spec.d);element.setAttribute('fill','none');element.setAttribute('stroke',color);
          element.setAttribute('stroke-linecap','round');element.setAttribute('stroke-linejoin','round');
          element.setAttribute('data-stage',String(stageIndex));element.setAttribute('data-stage-index',String(stageIndex));
          element.setAttribute('data-route-kind',kind);element.setAttribute('data-route-source',sourceKind);
          element.setAttribute('data-route-path-index',String(pathIndex));element.setAttribute('data-route-color-key',spec.colorKey||'stage');
          element.setAttribute('data-route-dash',spec.dash?'1':'0');element.setAttribute('data-story-active',storyActive?'1':'0');element.setAttribute('class',className);
          element.setAttribute('vector-effect','non-scaling-stroke');
          applyRouteLayerMembership(element,membership);
        };

        const under=document.createElementNS('http://www.w3.org/2000/svg','path');
        common(under,'underlay','me-route-underlay');
        under.setAttribute('stroke-width','5.5');under.setAttribute('opacity',storyActive?'0.16':'0.004');
        if(spec.dash)under.setAttribute('stroke-dasharray','10 8');
        pathsG.appendChild(under);

        const path=document.createElementNS('http://www.w3.org/2000/svg','path');
        common(path,'main','me-route-main');
        path.setAttribute('stroke-width','2.6');path.setAttribute('opacity',storyActive?'0.9':'0.012');path.setAttribute('marker-end',storyActive?'url(#'+markerId+')':'');
        if(spec.dash){
          path.setAttribute('stroke-dasharray','10 8');
        }else{
          const length=path.getTotalLength();
          path.setAttribute('stroke-dasharray',String(length));path.setAttribute('stroke-dashoffset',String(length));
          path.style.transition='stroke-dashoffset 1.5s '+(stageIndex*0.3+pathIndex*0.08)+'s cubic-bezier(.4,0,.2,1), opacity .4s ease, stroke-width .4s ease, filter .4s ease';
          requestAnimationFrame(()=>{path.style.strokeDashoffset='0'});
        }
        pathsG.appendChild(path);
        return path;
      }

      const stagePaths=Array.from({length:(route.stages||[]).length},()=>[]);
      allPlaces.forEach(p=>{
        if(!hasRenderablePoint(p)||!Number.isInteger(p.stage)||p.stage<0||p.stage>=stagePaths.length)return;
        if(p.noRoute)return;
        stagePaths[p.stage].push(p);
      });
      stagePaths.forEach((places,i)=>{
        const stage=route.stages?.[i]||{};
        if(stage.geometryPending===true)return;
        const authored=normalizeAuthoredStagePaths(stage);
        const specs=authored.length
          ?authored
          :(places.length>=2?[{
              d:places.map((p,j)=>(j===0?'M':'L')+p.x+','+p.y).join(' '),
              colorKey:'stage',dash:false,index:0,source:'generated'
            }]:[]);
        if(!specs.length)return;
        const stageMembership=getStageLayerMembership(route,i);
        const rendered=specs.map((spec,pathIndex)=>appendRenderedRoutePath(i,pathIndex,spec,stageMembership));

        let labelX,labelY;
        if(places.length){
          const mid=places[Math.floor(places.length/2)];labelX=mid.x+10;labelY=mid.y-10;
        }else{
          try{
            const first=rendered[0],mid=first.getPointAtLength(first.getTotalLength()/2);labelX=mid.x+10;labelY=mid.y-10;
          }catch(e){return}
        }
        const label=document.createElementNS('http://www.w3.org/2000/svg','text');
        label.setAttribute('x',String(labelX));label.setAttribute('y',String(labelY));label.setAttribute('class','me-route-label');
        label.setAttribute('data-stage',String(i));label.setAttribute('data-stage-index',String(i));label.setAttribute('data-story-active',(allStoryStages||activeStoryStages.has(i))?'1':'0');
        applyRouteLayerMembership(label,stageMembership);label.setAttribute('opacity',(allStoryStages||activeStoryStages.has(i))?'0.62':'0');label.textContent=stage.n||(''+(i+1));
        pathsG.appendChild(label);
      });

      // Waypoints
      (route.verified_waypoints||[]).forEach(wp=>{
        const g=document.createElementNS('http://www.w3.org/2000/svg','g');
        g.setAttribute('transform',`translate(${wp.x},${wp.y})`);
        g.setAttribute('data-screen-anchor','waypoint');
        g.setAttribute('data-map-x',String(wp.x));
        g.setAttribute('data-map-y',String(wp.y));
        g.setAttribute('data-layer','wp');
        g.setAttribute('data-layer-all','wp');
        g.setAttribute('opacity','0.9');
        const c=document.createElementNS('http://www.w3.org/2000/svg','circle');c.setAttribute('r','4');c.setAttribute('fill','#e8c879');
        g.appendChild(c);
        const labelText=wp.name||'';
        const labelWidth=Math.max(30,labelText.length*6.4+8);
        const bg=document.createElementNS('http://www.w3.org/2000/svg','rect');
        bg.setAttribute('x','7');bg.setAttribute('y','-9');bg.setAttribute('width',String(labelWidth));bg.setAttribute('height','18');bg.setAttribute('rx','4');
        bg.setAttribute('fill','var(--me-label-bg,rgba(7,10,16,.78))');bg.setAttribute('stroke','var(--me-border,rgba(255,255,255,.12))');bg.setAttribute('stroke-width','.6');
        // The same part classes as a place caption: the declutter pass suppresses
        // a waypoint caption that found room neither right nor left of its
        // marker, and the shared rule does the hiding.
        bg.setAttribute('class','me-place-label-part me-place-label-bg');
        g.appendChild(bg);
        const t=document.createElementNS('http://www.w3.org/2000/svg','text');t.setAttribute('x','11');t.setAttribute('y','4');
        t.setAttribute('fill','var(--me-label-text,#f4eedd)');t.setAttribute('font-size','11');t.textContent=labelText;
        t.setAttribute('class','me-place-label-part me-place-label');
        g.appendChild(t);
        waypointsG.appendChild(g);
      });
      // Dashed connection lines between waypoints
      const wps = route.verified_waypoints||[];
      if (route.meta.connectWaypoints!==false && wps.length >= 2) {
        const wpD = wps.map((wp,j) => `${j===0?'M':'L'}${wp.x},${wp.y}`).join(' ');
        const wpLine = document.createElementNS('http://www.w3.org/2000/svg','path');
        wpLine.setAttribute('d', wpD);
        wpLine.setAttribute('fill', 'none');
        wpLine.setAttribute('stroke', 'rgba(232,200,121,.25)');
        wpLine.setAttribute('stroke-dasharray', '4 6');
        wpLine.setAttribute('stroke-width', '1.2');
        wpLine.setAttribute('opacity', '0.5');
        wpLine.setAttribute('data-layer','wp');wpLine.setAttribute('data-layer-all','wp');
        waypointsG.appendChild(wpLine);
      }

      function renderSignatureOverlay() {
        const sig = route.signature;
        if (!sig || !sig.type) {
          signatureG.removeAttribute('data-signature-kind');
          signatureG.removeAttribute('aria-label');
          return;
        }
        signatureG.setAttribute('data-signature-kind', sig.type);
        signatureG.setAttribute('aria-label', sig.label || sig.type);
        const placesById = new Map((route.places || []).map(p => [p.id, p]));
        const declaredIds = [...(sig.place_ids || []), ...(sig.north_ids || []), ...(sig.south_ids || []), sig.origin, sig.origin_id].filter(Boolean);
        if (declaredIds.some(id => placesById.has(id) && !hasRenderablePoint(placesById.get(id)))) return;
        if (sig.type === 'lampstands') {
          const ids = sig.place_ids || (route.places || []).map(p => p.id);
          ids.map(id => placesById.get(id)).filter(hasRenderablePoint).forEach((place) => {
            const g = document.createElementNS('http://www.w3.org/2000/svg','g');
            g.setAttribute('class','me-signature me-sig-lamp');
            g.setAttribute('transform',`translate(${place.x},${place.y - 18})`);
            g.setAttribute('data-signature','lampstands');
            const glow = document.createElementNS('http://www.w3.org/2000/svg','circle');
            glow.setAttribute('class','me-sig-pulse'); glow.setAttribute('r','22'); glow.setAttribute('fill','rgba(232,200,121,.11)'); glow.setAttribute('stroke','rgba(232,200,121,.18)'); glow.setAttribute('stroke-width','1');
            g.appendChild(glow);
            const stem = document.createElementNS('http://www.w3.org/2000/svg','line');
            stem.setAttribute('x1','0'); stem.setAttribute('y1','-11'); stem.setAttribute('x2','0'); stem.setAttribute('y2','10'); stem.setAttribute('stroke','#e8c879'); stem.setAttribute('stroke-width','1.4'); stem.setAttribute('stroke-linecap','round');
            g.appendChild(stem);
            const base = document.createElementNS('http://www.w3.org/2000/svg','path');
            base.setAttribute('d','M-8,10 H8 M-5,14 H5'); base.setAttribute('stroke','#e8c879'); base.setAttribute('stroke-width','1.2'); base.setAttribute('stroke-linecap','round'); base.setAttribute('fill','none');
            g.appendChild(base);
            const cup = document.createElementNS('http://www.w3.org/2000/svg','path');
            cup.setAttribute('d','M-8,-4 C-5,-12 5,-12 8,-4 M-8,-4 C-4,0 4,0 8,-4'); cup.setAttribute('stroke','#f6d98a'); cup.setAttribute('stroke-width','1.1'); cup.setAttribute('fill','none'); cup.setAttribute('stroke-linecap','round');
            g.appendChild(cup);
            const flame = document.createElementNS('http://www.w3.org/2000/svg','path');
            flame.setAttribute('class','me-sig-pulse'); flame.setAttribute('d','M0,-19 C5,-13 3,-8 0,-6 C-3,-8 -5,-13 0,-19 Z'); flame.setAttribute('fill','#ffd36a'); flame.setAttribute('opacity','.85');
            g.appendChild(flame);
            signatureG.appendChild(g);
          });
        } else if (sig.type === 'water-split') {
          const origin = placesById.get(sig.origin || sig.origin_id || 'pihahiroth') || (route.places || [])[0];
          if (!hasRenderablePoint(origin)) return;
          const g = document.createElementNS('http://www.w3.org/2000/svg','g');
          g.setAttribute('class','me-signature'); g.setAttribute('data-signature','water-split');
          const left = document.createElementNS('http://www.w3.org/2000/svg','path');
          left.setAttribute('class','me-sig-water-wall'); left.setAttribute('d',`M${origin.x-74},${origin.y-86} C${origin.x-118},${origin.y-45} ${origin.x-104},${origin.y+42} ${origin.x-64},${origin.y+88} C${origin.x-38},${origin.y+46} ${origin.x-42},${origin.y-40} ${origin.x-74},${origin.y-86} Z`);
          g.appendChild(left);
          const right = document.createElementNS('http://www.w3.org/2000/svg','path');
          right.setAttribute('class','me-sig-water-wall'); right.setAttribute('d',`M${origin.x+74},${origin.y-86} C${origin.x+118},${origin.y-45} ${origin.x+104},${origin.y+42} ${origin.x+64},${origin.y+88} C${origin.x+38},${origin.y+46} ${origin.x+42},${origin.y-40} ${origin.x+74},${origin.y-86} Z`);
          g.appendChild(right);
          const lane = document.createElementNS('http://www.w3.org/2000/svg','path');
          lane.setAttribute('class','me-sig-water-lane'); lane.setAttribute('d',`M${origin.x},${origin.y-92} C${origin.x-12},${origin.y-36} ${origin.x+10},${origin.y+34} ${origin.x},${origin.y+96}`); lane.setAttribute('fill','none');
          g.appendChild(lane);
          signatureG.appendChild(g);
        } else if (sig.type === 'sea-voyage') {
          const ids = sig.place_ids || [];
          const pts = ids.map(id => placesById.get(id)).filter(hasRenderablePoint);
          pts.slice(0,-1).forEach((a,idx) => {
            const b = pts[idx+1];
            const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
            const g = document.createElementNS('http://www.w3.org/2000/svg','g');
            g.setAttribute('class','me-signature me-sig-ship'); g.setAttribute('transform',`translate(${x},${y-12})`); g.setAttribute('data-signature','sea-voyage');
            const wake = document.createElementNS('http://www.w3.org/2000/svg','path'); wake.setAttribute('class','wake'); wake.setAttribute('d','M-18,12 C-8,7 8,17 18,12'); g.appendChild(wake);
            const hull = document.createElementNS('http://www.w3.org/2000/svg','path'); hull.setAttribute('class','hull'); hull.setAttribute('d','M-14,6 L14,6 L8,14 L-8,14 Z'); g.appendChild(hull);
            const mast = document.createElementNS('http://www.w3.org/2000/svg','line'); mast.setAttribute('x1','0'); mast.setAttribute('y1','6'); mast.setAttribute('x2','0'); mast.setAttribute('y2','-16'); mast.setAttribute('stroke','#e8c879'); mast.setAttribute('stroke-width','1.2'); g.appendChild(mast);
            const sail = document.createElementNS('http://www.w3.org/2000/svg','path'); sail.setAttribute('class','sail'); sail.setAttribute('d','M0,-15 L0,4 L12,2 Z M0,-13 L0,3 L-10,1 Z'); g.appendChild(sail);
            signatureG.appendChild(g);
          });
        } else if (sig.type === 'hanukkah-lights') {
          const origin = placesById.get(sig.origin || sig.origin_id || 'jerusalem_meet') || (route.places || [])[0];
          if (!hasRenderablePoint(origin)) return;
          const g = document.createElementNS('http://www.w3.org/2000/svg','g');
          g.setAttribute('class','me-signature me-sig-menorah'); g.setAttribute('transform',`translate(${origin.x},${origin.y-38})`); g.setAttribute('data-signature','hanukkah-lights');
          const base = document.createElementNS('http://www.w3.org/2000/svg','path'); base.setAttribute('class','stem'); base.setAttribute('d','M-30,32 H30 M-18,38 H18 M0,32 V2'); g.appendChild(base);
          [-28,-21,-14,-7,0,7,14,21,28].forEach((x,i)=>{ const arm=document.createElementNS('http://www.w3.org/2000/svg','path'); arm.setAttribute('class','stem'); const top=i===4?-12:0; arm.setAttribute('d',`M0,12 C${x/2},12 ${x},${top+8} ${x},${top}`); g.appendChild(arm); const fl=document.createElementNS('http://www.w3.org/2000/svg','path'); fl.setAttribute('class','flame'); fl.setAttribute('d',`M${x},${top-12} C${x+5},${top-6} ${x+3},${top-2} ${x},${top} C${x-3},${top-2} ${x-5},${top-6} ${x},${top-12} Z`); fl.style.animationDelay=(i*.18)+'s'; g.appendChild(fl); });
          signatureG.appendChild(g);
        } else if (sig.type === 'split-kingdom') {
          const north = (sig.north_ids || []).map(id => placesById.get(id)).filter(hasRenderablePoint);
          const south = (sig.south_ids || []).map(id => placesById.get(id)).filter(hasRenderablePoint);
          const hull = (pts, cls) => {
            if (!pts.length) return;
            let minX=Math.min(...pts.map(p=>p.x))-38, maxX=Math.max(...pts.map(p=>p.x))+38, minY=Math.min(...pts.map(p=>p.y))-34, maxY=Math.max(...pts.map(p=>p.y))+34;
            const path=document.createElementNS('http://www.w3.org/2000/svg','path'); path.setAttribute('class',cls); path.setAttribute('d',`M${minX},${minY} C${(minX+maxX)/2},${minY-22} ${maxX},${minY+8} ${maxX},${(minY+maxY)/2} C${maxX},${maxY+20} ${minX},${maxY+14} ${minX},${(minY+maxY)/2} Z`); signatureG.appendChild(path);
          };
          const g=document.createElementNS('http://www.w3.org/2000/svg','g'); g.setAttribute('class','me-signature me-sig-kingdom'); g.setAttribute('data-signature','split-kingdom'); signatureG.appendChild(g); const oldSig=signatureG; signatureG=g;
          hull(north,'north'); hull(south,'south');
          const div=document.createElementNS('http://www.w3.org/2000/svg','path'); div.setAttribute('class','divide'); div.setAttribute('d',sig.divide || 'M628,650 C646,715 626,760 638,830'); g.appendChild(div);
          const tn=document.createElementNS('http://www.w3.org/2000/svg','text'); tn.setAttribute('x','668'); tn.setAttribute('y','705'); tn.setAttribute('fill','#7fc6e8'); tn.textContent='יִשְׂרָאֵל'; g.appendChild(tn);
          const ts=document.createElementNS('http://www.w3.org/2000/svg','text'); ts.setAttribute('x','586'); ts.setAttribute('y','828'); ts.setAttribute('fill','#e8c879'); ts.textContent='יְהוּדָה'; g.appendChild(ts);
          signatureG=oldSig;
        } else if (sig.type === 'judge-cycles') {
          const ids = sig.place_ids || [];
          ids.map(id => placesById.get(id)).filter(hasRenderablePoint).forEach((place,idx)=>{
            const g=document.createElementNS('http://www.w3.org/2000/svg','g'); g.setAttribute('class','me-signature'); g.setAttribute('transform',`translate(${place.x},${place.y})`); g.setAttribute('data-signature','judge-cycles');
            const r=document.createElementNS('http://www.w3.org/2000/svg','circle'); r.setAttribute('class','me-sig-cycle-ring'); r.setAttribute('r','24'); r.style.animationDelay=(idx*.35)+'s'; g.appendChild(r);
            const d=document.createElementNS('http://www.w3.org/2000/svg','circle'); d.setAttribute('class','me-sig-cycle-dot'); d.setAttribute('cx','0'); d.setAttribute('cy','-24'); d.setAttribute('r','3'); d.style.animationDelay=(idx*.2)+'s'; g.appendChild(d);
            signatureG.appendChild(g);
          });
        } else if (sig.type === 'tribe-stars') {
          const ids = sig.place_ids || (route.places||[]).map(p=>p.id);
          const pts = ids.map(id => placesById.get(id)).filter(hasRenderablePoint);
          if (pts.length>1) {
            const line=document.createElementNS('http://www.w3.org/2000/svg','path'); line.setAttribute('class','me-sig-tribe-line'); line.setAttribute('fill','none'); line.setAttribute('d',pts.map((p,i)=>`${i?'L':'M'}${p.x},${p.y}`).join(' ')); signatureG.appendChild(line);
          }
          pts.forEach((p,idx)=>{ const star=document.createElementNS('http://www.w3.org/2000/svg','path'); star.setAttribute('class','me-signature me-sig-tribe-star'); star.setAttribute('data-signature','tribe-stars'); star.setAttribute('d',`M${p.x},${p.y-8} L${p.x+2.2},${p.y-2.2} L${p.x+8},${p.y} L${p.x+2.2},${p.y+2.2} L${p.x},${p.y+8} L${p.x-2.2},${p.y+2.2} L${p.x-8},${p.y} L${p.x-2.2},${p.y-2.2} Z`); star.style.animationDelay=(idx*.12)+'s'; signatureG.appendChild(star); });
        } else if (sig.type === 'ministry-light') {
          const ids = sig.place_ids || [];
          const pts = ids.map(id => placesById.get(id)).filter(hasRenderablePoint);
          if (pts.length>1) { const line=document.createElementNS('http://www.w3.org/2000/svg','path'); line.setAttribute('class','me-signature me-sig-light-trail'); line.setAttribute('data-signature','ministry-light'); line.setAttribute('d',pts.map((p,i)=>`${i?'L':'M'}${p.x},${p.y}`).join(' ')); signatureG.appendChild(line); }
          pts.forEach((p,idx)=>{ const node=document.createElementNS('http://www.w3.org/2000/svg','circle'); node.setAttribute('class','me-signature me-sig-light-node'); node.setAttribute('data-signature','ministry-light'); node.setAttribute('cx',p.x); node.setAttribute('cy',p.y); node.setAttribute('r',idx===0||idx===pts.length-1?'16':'11'); node.style.animationDelay=(idx*.22)+'s'; signatureG.appendChild(node); });
        } else if (sig.type === 'gospel-waves') {
          const origin = placesById.get(sig.origin || sig.origin_id || 'jerusalem_upper') || (route.places || [])[0];
          if (!hasRenderablePoint(origin)) return;
          const g = document.createElementNS('http://www.w3.org/2000/svg','g');
          g.setAttribute('class','me-signature'); g.setAttribute('transform',`translate(${origin.x},${origin.y})`); g.setAttribute('data-signature','gospel-waves');
          [38,76,114].forEach(r => { const c=document.createElementNS('http://www.w3.org/2000/svg','circle'); c.setAttribute('class','me-sig-wave'); c.setAttribute('r',String(r)); g.appendChild(c); });
          const dot=document.createElementNS('http://www.w3.org/2000/svg','circle'); dot.setAttribute('r','5'); dot.setAttribute('fill','#e8c879'); dot.setAttribute('filter','url(#me-gold-glow)'); g.appendChild(dot);
          signatureG.appendChild(g);
        }
      }
      function renderStoryFocus() {
        const story = (route.stories || []).find(s => s.id === activeStoryId);
        if (!story || story.id === 'main') return;
        const pts = visiblePlaces().filter(hasRenderablePoint);
        if (!pts.length) return;
        const pad = pts.length > 1 ? 54 : 72;
        const minX = Math.min(...pts.map(p => p.x)) - pad;
        const maxX = Math.max(...pts.map(p => p.x)) + pad;
        const minY = Math.min(...pts.map(p => p.y)) - pad;
        const maxY = Math.max(...pts.map(p => p.y)) + pad;
        const halo = document.createElementNS('http://www.w3.org/2000/svg','rect');
        halo.setAttribute('class','me-story-focus');
        halo.setAttribute('data-story-focus', story.id);
        halo.setAttribute('x', String(minX));
        halo.setAttribute('y', String(minY));
        halo.setAttribute('width', String(Math.max(36, maxX - minX)));
        halo.setAttribute('height', String(Math.max(36, maxY - minY)));
        halo.setAttribute('rx', '28');
        storyFocusG.appendChild(halo);
      }
      renderSignatureOverlay();
      renderStoryFocus();

      // Overview labels: explicit data wins; otherwise one non-candidate
      // representative per stage plus route endpoints. Dots remain visible.
      const overviewLabelIds=new Set(
        (route.meta?.overview_places||route.overview_places||[]).map(String)
      );
      vis.forEach(place=>{
        if(place.overviewLabel===true||place.label_level==='overview')overviewLabelIds.add(place.id);
      });
      const representedStages=new Set(
        [...overviewLabelIds].map(id=>allPlaces.find(p=>p.id===id)?.stage).filter(Number.isFinite)
      );
      vis.forEach(place=>{
        if(Number.isFinite(place.stage)&&!representedStages.has(place.stage)&&place.type!=='cand'){
          overviewLabelIds.add(place.id);representedStages.add(place.stage);
        }
      });
      if(vis[0])overviewLabelIds.add(vis[0].id);
      if(vis.at(-1))overviewLabelIds.add(vis.at(-1).id);

      // Place markers
      allPlaces.forEach(place=>{
        if(!hasRenderablePoint(place))return;
        const inStory=visIds.has(place.id);
        const isRoutePlace=Number.isInteger(place.stage);
        const markerInteractive=inStory&&(isRoutePlace||(opts.contextDossiers&&place.type==='ctx'));
        const storyRole=resolveStoryRole(place,inStory);
        const isFocusRole=storyRole==='focus'||storyRole==='overview';
        const isSecondaryRole=storyRole==='context'||storyRole==='candidate';
        const baseMarkerR=isFocusRole?4.8:(storyRole==='context'?3.5:3.2);
        const roleLabelOpacity=isFocusRole?.92:(storyRole==='context'?.68:.56);
        const roleBgOpacity=isFocusRole?.54:(storyRole==='context'?.28:.20);
        const roleFontSize=isFocusRole?10:8;
        const isActive=place.id===activePlaceId;
        const color=getStageColor(place.stage);
        const g=document.createElementNS('http://www.w3.org/2000/svg','g');
        g.setAttribute('transform',`translate(${place.x},${place.y})`);
        g.setAttribute('data-place-id', place.id);
        g.setAttribute('data-story-active',inStory?'1':'0');
        g.setAttribute('data-story-role',storyRole);
        g.setAttribute('data-screen-anchor','place');g.setAttribute('data-map-x',String(place.x));g.setAttribute('data-map-y',String(place.y));
        g.setAttribute('data-label-priority',overviewLabelIds.has(place.id)?'overview':'detail');
        const membership=getPlaceLayerMembership(route,place);
        g.setAttribute('data-layer',membership.tokens.join(' '));
        g.setAttribute('data-layer-all',membership.all.join(' '));
        g.setAttribute('data-layer-any',membership.any.join(' '));
        g.setAttribute('data-layer-main','');
        g.style.cursor=markerInteractive?'pointer':'default';
        if(markerInteractive){
          g.setAttribute('role','button');
          g.setAttribute('tabindex','0');
          g.setAttribute('aria-label',`Открыть досье: ${place.name||place.id}`);
        }else{
          g.setAttribute('aria-hidden','true');
        }
        g.addEventListener('mouseenter',()=>{if(markerInteractive){const d=g.querySelector('.me-marker-dot');if(d){d.setAttribute('r',String(Math.max(5.4,baseMarkerR+1.2)));d.setAttribute('filter','url(#me-gold-glow)');}const r2=g.querySelector('circle:nth-child(2)');if(r2){r2.setAttribute('opacity','0.6');r2.setAttribute('r','14');}}});
        g.addEventListener('mouseleave',()=>{const d=g.querySelector('.me-marker-dot');if(d){d.setAttribute('r',(place.id===activePlaceId)?'7':String(baseMarkerR));d.setAttribute('filter',(place.id===activePlaceId)?'url(#me-glow-strong)':'url(#me-shadow)');}const r2=g.querySelector('circle:nth-child(2)');if(r2){r2.setAttribute('opacity',(place.id===activePlaceId)?'0.5':'0');r2.setAttribute('r','12');}});
        g.style.opacity=markerStoryOpacity(inStory);
        if(markerInteractive){
              // Long-press detection for quick info tooltip
      let longPressTimer = null;
      let longPressFired = false;
      g.addEventListener('pointerdown', (e) => {
        longPressFired = false;
        longPressTimer = _tm(() => {
          longPressFired = true;
          haptic(30);
          // Show quick info tooltip
          const tooltip = document.createElement('div');
          tooltip.style.cssText = 'position:absolute;z-index:50;padding:8px 14px;border-radius:10px;background:rgba(7,10,16,.92);border:1px solid rgba(232,200,121,.3);color:#e9e4d6;font-size:12px;backdrop-filter:blur(12px);pointer-events:none;white-space:nowrap;text-align:center;transition:opacity .2s;opacity:0';
          const stage = (route.stages||[])[place.stage||0];
          tooltip.innerHTML = '<div style="font-weight:700;color:#e8c879;margin-bottom:3px">'+esc(place.name)+'</div><div style="font-size:10px;color:#9aa2ae">'+esc(place.id1||'')+'</div>'+(stage?'<div style="font-size:10px;color:#9aa2ae">'+esc(stage.n||'')+' · '+esc(stage.t||'')+'</div>':'');
          container.appendChild(tooltip);
          const r = canvas.getBoundingClientRect();
          const sc = getViewScale(r,view);
          const sx = r.left + (r.width-view.w*sc)/2 + (place.x - view.x) * sc;
          const sy = r.top + (r.height-view.h*sc)/2 + (place.y - view.y) * sc;
          tooltip.style.left = Math.min(sx + 24, r.right - 180) + 'px';
          tooltip.style.top = Math.max(sy - 60, 10) + 'px';
          requestAnimationFrame(() => { tooltip.style.opacity = '1'; });
          _tm(() => { tooltip.style.opacity = '0'; _tm(() => tooltip.remove(), 300); }, 2000);
        }, 500);
      });
      g.addEventListener('pointerup', () => { if (longPressTimer) { clearTimeout(longPressTimer); longPressTimer = null; } });
      g.addEventListener('pointerleave', () => { if (longPressTimer) { clearTimeout(longPressTimer); longPressTimer = null; } });
      g.addEventListener('click',(e)=>{if(longPressFired){longPressFired=false;return;}const targetId=resolveTapTarget(g,place,e.clientX,e.clientY);const targetPlace=(route.places||[]).find(p=>p.id===targetId)||place;haptic();addRipple(svg,targetPlace.x,targetPlace.y,getStageColor(targetPlace.stage));const d2=g.querySelector('.me-marker-dot');if(d2){d2.style.transition='transform .15s cubic-bezier(.34,1.56,.64,1)';d2.style.transform='scale(1.4)';_tm(()=>{d2.style.transform='scale(1)';_tm(()=>{d2.style.transition='r .2s ease, fill .2s ease, filter .2s ease';},160);},160);}open(targetPlace.id);e.stopPropagation();});
        g.addEventListener('keydown',(event)=>{if(event.key==='Enter'||event.key===' '||event.key==='Spacebar'){event.preventDefault();event.stopPropagation();open(place.id);}});
        g.addEventListener('dblclick',(e)=>{e.preventDefault();e.stopPropagation();flyTo(place.x,place.y,Math.min(view.w,450),600);});
      }
        
        const hit=document.createElementNS('http://www.w3.org/2000/svg','circle');hit.setAttribute('r','22');hit.setAttribute('fill','transparent');hit.setAttribute('stroke','transparent');hit.setAttribute('stroke-width','8');
        g.appendChild(hit);
        // Outer ring for active state
        const ring=document.createElementNS('http://www.w3.org/2000/svg','circle');
        ring.setAttribute('r','12');ring.setAttribute('fill','none');
        ring.setAttribute('stroke',color);ring.setAttribute('stroke-width','1.5');
        ring.setAttribute('opacity',isActive?'0.5':'0');
        ring.setAttribute('filter','url(#me-glow)');
        ring.style.transition = 'opacity .3s ease, r .3s ease';
        g.appendChild(ring);
        // Stage number badge
        if (typeof place.stage === 'number' && inStory && isFocusRole) {
          const badge = document.createElementNS('http://www.w3.org/2000/svg','circle');
          badge.setAttribute('r','8');badge.setAttribute('fill','none');
          badge.setAttribute('stroke',color);badge.setAttribute('stroke-width','1');
          badge.setAttribute('opacity','0.4');badge.setAttribute('stroke-dasharray','2 3');
          badge.style.pointerEvents = 'none';
          g.appendChild(badge);
        }
        const dot=document.createElementNS('http://www.w3.org/2000/svg','circle');
        const isCand = place.type === 'cand';
        dot.setAttribute('r',isActive?'7':String(baseMarkerR));dot.setAttribute('fill',isActive?'#fff':color);
        dot.setAttribute('opacity',isFocusRole?'1':(storyRole==='context'?'0.76':'0.66'));
        if (isCand) {
          dot.setAttribute('stroke-dasharray','3 2');
          dot.setAttribute('fill',isActive?'#fff':'none');
          dot.setAttribute('stroke-width','2');
        }
        dot.setAttribute('stroke',isActive?color:'#0b0f16');dot.setAttribute('stroke-width','2.5');
        dot.setAttribute('filter',isActive?'url(#me-glow-strong)':'url(#me-shadow)');
        dot.classList.add('me-marker-dot','me-marker-spring');
        dot.style.transition = 'r .2s ease, fill .2s ease, filter .2s ease';
        g.appendChild(dot);
        
        // Label-модель v2 (§11 P-8): 8 якорей place.labelAnchor (e/w/n/s/ne/nw/se/sw)
        // + выноска place.leader {dx,dy}. Legacy: side 'l'→'w', 'r'/умолчание→'e';
        // авто-сдвиг соседей действует только для legacy-мест без labelAnchor.
        const side=place.side||'r';
        const anchor=place.labelAnchor||(side==='l'?'w':'e');
        const labelText = place.name||'';
        const fontSize=roleFontSize;
        const textWidth=labelText.length*fontSize*0.6;
        const ANCHOR_POS={
          e:{x:14,y:4,ta:'start'},   w:{x:-14,y:4,ta:'end'},
          n:{x:0,y:-12,ta:'middle'}, s:{x:0,y:20,ta:'middle'},
          ne:{x:10,y:-8,ta:'start'}, nw:{x:-10,y:-8,ta:'end'},
          se:{x:10,y:16,ta:'start'}, sw:{x:-10,y:16,ta:'end'}
        };
        const ap=ANCHOR_POS[anchor]||ANCHOR_POS.e;
        let lx=ap.x, ly=ap.y;
        if (!place.labelAnchor) {
          // legacy-коллизия: сосед на той же стороне → сдвиг вниз
          const nearbyLabels = allPlaces.filter(op =>
            hasRenderablePoint(op) && op.id !== place.id && !op.labelAnchor &&
            Math.abs(op.x - place.x) < 100 &&
            Math.abs(op.y - place.y) < 16 &&
            (op.side||'r') === side
          );
          if (nearbyLabels.length > 0) ly += 12;
        }
        if (place.leader && typeof place.leader.dx==='number') {
          lx += place.leader.dx; ly += place.leader.dy;
          // тонкая выноска: от кромки маркера к ближнему краю текста;
          // микро-смещения (<10u) — без линии, чтобы не плодить шум
          if (Math.hypot(place.leader.dx, place.leader.dy) > 10) {
          const exEdge = ap.ta==='end' ? lx+3 : ap.ta==='middle' ? lx : lx-3;
          const eyEdge = ly-4;
          const dLen = Math.hypot(exEdge,eyEdge)||1;
          const r0 = (isActive?7:4.5)+2;
          const leaderLine=document.createElementNS('http://www.w3.org/2000/svg','line');
          leaderLine.setAttribute('x1',String(exEdge/dLen*r0));
          leaderLine.setAttribute('y1',String(eyEdge/dLen*r0));
          leaderLine.setAttribute('x2',String(exEdge));
          leaderLine.setAttribute('y2',String(eyEdge));
          leaderLine.setAttribute('stroke','var(--me-label-text,rgba(244,238,221,.38))');
          leaderLine.setAttribute('stroke-width','1');
          leaderLine.setAttribute('opacity',inStory?String(isFocusRole?.9:(storyRole==='context'?.45:.34)):'0');
          leaderLine.style.transition='opacity .3s';
          leaderLine.style.pointerEvents='none';
          leaderLine.classList.add('me-leader','me-place-label-part','me-place-label-leader');
          g.appendChild(leaderLine);
          }
        }
        // Label background for readability — следует за текстом при любом якоре
        const bgX = ap.ta==='end' ? lx-textWidth-3 : ap.ta==='middle' ? lx-textWidth/2-3 : lx-3;
        const labelBg=document.createElementNS('http://www.w3.org/2000/svg','rect');
        labelBg.setAttribute('x',String(bgX));
        labelBg.setAttribute('y',String(ly-11));
        labelBg.setAttribute('width',textWidth+6);
        labelBg.setAttribute('height','14');
        labelBg.setAttribute('rx','3');
        labelBg.setAttribute('fill','var(--me-label-bg,rgba(7,10,16,.52))');
        labelBg.setAttribute('stroke','var(--me-border,rgba(255,255,255,.08))');
        labelBg.setAttribute('stroke-width','0.35');
        labelBg.setAttribute('opacity',inStory?String(roleBgOpacity):'0');
        labelBg.style.transition = 'opacity .3s';
        labelBg.style.pointerEvents = 'none';
        labelBg.classList.add('me-place-label-part','me-place-label-bg');
        g.appendChild(labelBg);
        const label=document.createElementNS('http://www.w3.org/2000/svg','text');
        label.setAttribute('x',String(lx));
        label.setAttribute('y',String(ly));
        label.setAttribute('text-anchor',ap.ta);
        label.setAttribute('fill',inStory?'var(--me-label-text,#f4eedd)':'var(--me-muted,#666)');
        label.setAttribute('font-size',String(fontSize));
        label.setAttribute('opacity',String(roleLabelOpacity));
        label.style.transition = 'opacity .3s';
        label.classList.add('me-place-label-part','me-place-label');
        label.textContent=labelText;
        g.appendChild(label);
        markersG.appendChild(g);
      });
      applyLayerVisibility();
      if(opts.searchMode!=='external' && searchInput.value.trim()) applySearch(false);
      applyViewBox();
    }



    // ── Panel rendering ──
    function renderPanel(){
      const place=getActivePlace();
      if(!place)return;
      panel.setAttribute('aria-label','Досье места: '+(place.name||place.id));
      const head=panel.querySelector('.me-panel__head');
      const tabsEl=panel.querySelector('.me-tabs');
      const content=panel.querySelector('.me-content');
      const nav=panel.querySelector('.me-nav');
      tabsEl.setAttribute('role','tablist');
      tabsEl.setAttribute('aria-label','Разделы о месте');
      tabsEl.setAttribute('aria-orientation','horizontal');
      content.id=`me-tabpanel-${mapInstanceToken}`;
      content.setAttribute('role','tabpanel');
      content.setAttribute('tabindex','0');
      const vis=visiblePlaces();
      const idx=placeIndexInStory();
      const stageIndex=narrativeStage(route,place,activeStoryId);
      const stage=route.stages?.[stageIndex]||null;

      // Check available tabs
      const availTabs=TAB_KEYS.filter(k=>{
        if(k==='bible')return!!place.bible;
        if(k==='arch')return!!place.arch||_hasArchaeologyProjection(place.id);
        if(k==='he')return!!place.he_deep;
        if(k==='dispute')return!!place.dispute;
        if(k==='sci')return!!(route.scientific_variants||route.variants||{})[place.id];
        if(k==='photos')return!!(place.photos&&place.photos.length);
        if(k==='extra')return!!place.bible_extra;
        return k==='story';
      });
      const activeTab=availTabs[0]; // default to first available

      // Head
      head.innerHTML=`
        ${hasCapability('stages')?`<div class="me-panel__stage"><span class="me-panel__stage-dot" style="background:${getStageColor(stageIndex)}"></span>${stage?'Этап '+(stageIndex+1):'Контекст'} · ${esc(place.id2||'')}</div>`:''}
        <div class="me-panel__name">${esc(place.name)}</div>
        ${place.he?`<div class="me-panel__he" lang="he" dir="rtl">${esc(place.he)}</div>`:''}
        ${place.kick?`<div class="me-panel__kick">${esc(place.kick)}</div>`:''}
        <div class="me-panel__meta">
          ${place.id1?`<span>${esc(place.id1)}</span>`:''}
          ${place.ep1?`<span>${esc(place.ep1)}</span>`:''}
          ${stage?`<span style="border-color:${getStageColor(stageIndex)};color:${getStageColor(stageIndex)}">${esc(stage.n||'')}</span>`:''}
          ${place.dispute?`<span style="border-color:rgba(207,128,112,.5);color:#cf8070">⚡ дискуссия</span>`:''}
          ${place.photos&&place.photos.length?`<span>📷 ${place.photos.length}</span>`:''}
        </div>`;

      // Tabs — one ARIA tab widget with roving focus and local keyboard ownership.
      tabsEl.innerHTML=availTabs.map(k=>{
        const selected=k===activeTab;
        return `<button class="me-tab${selected?' me-tab--active':''}" id="me-tab-${mapInstanceToken}-${k}" data-tab="${k}" role="tab" aria-selected="${selected?'true':'false'}" aria-controls="${content.id}" tabindex="${selected?'0':'-1'}">${TAB_LABELS[k]||k}</button>`;
      }).join('');
      const tabButtons=[...tabsEl.querySelectorAll('.me-tab')];
      // The drawer can still be below the viewport while it slides in.
      // scrollIntoView on a tab would also scroll the map and its ancestors.
      // Keep navigation local to the horizontal strip, including its fade.
      const revealTab=btn=>{
        if(!btn || !tabsEl.contains(btn))return;
        if(btn===tabsEl.firstElementChild){tabsEl.scrollLeft=0;return;}
        if(btn===tabsEl.lastElementChild){tabsEl.scrollLeft=tabsEl.scrollWidth;return;}
        const strip=tabsEl.getBoundingClientRect();
        const tab=btn.getBoundingClientRect();
        const fade=parseFloat(getComputedStyle(tabsEl).paddingRight)||0;
        const right=strip.right-fade;
        if(tab.left<strip.left)tabsEl.scrollLeft+=tab.left-strip.left;
        else if(tab.right>right)tabsEl.scrollLeft+=tab.right-right;
      };
      const activateTabButton=(btn,{focus=false}={})=>{
        tabButtons.forEach(candidate=>{
          const selected=candidate===btn;
          candidate.classList.toggle('me-tab--active',selected);
          candidate.setAttribute('aria-selected',selected?'true':'false');
          candidate.tabIndex=selected?0:-1;
        });
        content.setAttribute('aria-labelledby',btn.id);
        revealTab(btn);
        renderTabContent(btn.dataset.tab||'story',place);
        if(focus)focusSpecialTarget(btn);
      };
      tabButtons.forEach((btn,index)=>{
        btn.addEventListener('click',()=>activateTabButton(btn));
        btn.addEventListener('keydown',event=>{
          const key=event.key;
          if(key===' '||key==='Spacebar'||key==='Enter'){
            event.preventDefault();event.stopPropagation();
            activateTabButton(btn,{focus:true});
            return;
          }
          let nextIndex=null;
          if(key==='ArrowRight'||key==='ArrowDown')nextIndex=(index+1)%tabButtons.length;
          else if(key==='ArrowLeft'||key==='ArrowUp')nextIndex=(index-1+tabButtons.length)%tabButtons.length;
          else if(key==='Home')nextIndex=0;
          else if(key==='End')nextIndex=tabButtons.length-1;
          if(nextIndex!==null){
            event.preventDefault();event.stopPropagation();
            activateTabButton(tabButtons[nextIndex],{focus:true});
          }
        });
      });
      const initialTab=tabButtons.find(btn=>btn.classList.contains('me-tab--active'))||tabButtons[0];
      if(initialTab)content.setAttribute('aria-labelledby',initialTab.id);

      requestAnimationFrame(()=>revealTab(initialTab));

      // Content
      renderTabContent(activeTab,place);

      // Nav
      const totalInStory=vis.length;
    const counterText=idx>=0?`${idx+1} / ${totalInStory}`:'Вне сюжета';
    const progressPct=vis.length>1?Math.round((Math.max(0,idx)/(vis.length-1))*100):100;
    nav.innerHTML=`
        <button ${idx<=0?'disabled':''} id="me-prev" title="${idx>0?esc(vis[idx-1].name):''}">←</button>
        <div class="me-nav__info"><span class="me-nav__counter">${counterText}</span><div class="me-nav__progress" aria-hidden="true"><span class="me-nav__progress-fill" style="width:${progressPct}%"></span></div></div>
        <button ${idx>=vis.length-1?'disabled':''} id="me-next" title="${idx<vis.length-1?esc(vis[idx+1].name):''}">→</button>
      `;
      // Related places
      const relatedIds = place.related||[];
      if (relatedIds.length > 0) {
        const relatedPlaces = relatedIds.map(rid => (route.places||[]).find(p => p.id === rid)).filter(Boolean);
        if (relatedPlaces.length > 0) {
          const relatedHtml = relatedPlaces.map(rp => {
            const rc = getStageColor(rp.stage||0);
            return `<span class="me-related-chip" data-pid="${esc(rp.id)}" style="display:inline-block;padding:3px 10px;margin:2px 4px;border-radius:999px;border:1px solid ${rc};color:${rc};font-size:10px;cursor:pointer;transition:all .15s">${esc(rp.name)}</span>`;
          }).join('');
          const relatedSection = document.createElement('div');
          relatedSection.style.cssText = 'padding:8px 16px;border-top:1px solid rgba(255,255,255,.06)';
          relatedSection.innerHTML = '<div style="font-size:9px;color:rgba(154,162,174,.5);margin-bottom:4px">Связанные места</div>' + relatedHtml;
          nav.parentNode.insertBefore(relatedSection, nav);
          // Wire up clicks
          relatedSection.querySelectorAll('.me-related-chip').forEach(chip => {
            chip.addEventListener('mouseenter', function(){this.style.background='rgba(255,255,255,.05)';});
            chip.addEventListener('mouseleave', function(){this.style.background='';});
            chip.addEventListener('click', () => {
              const pid = chip.dataset.pid;
              if (pid && pid !== activePlaceId) open(pid);
            });
          });
        }
      }
      nav.querySelector('#me-prev')?.addEventListener('click',()=>{if(idx>0)open(vis[idx-1].id)});
      nav.querySelector('#me-next')?.addEventListener('click',()=>{if(idx<vis.length-1)open(vis[idx+1].id)});
    }

    function _variantMeta(status='') {
      const map = {
        consensus: {cls:'me-sci--consensus', label:'Основная версия'},
        primary: {cls:'me-sci--primary', label:'Основная'},
        candidate: {cls:'me-sci--candidate', label:'Кандидат'},
        alternative: {cls:'me-sci--alternative', label:'Альтернатива'},
        caveat: {cls:'me-sci--caveat', label:'Оговорка'},
        minor: {cls:'me-sci--minor', label:'Меньшинств.'},
        rejected: {cls:'me-sci--rejected', label:'Отвергнуто'}
      };
      return map[status] || {cls:'', label: status || 'вариант'};
    }

    function _variantSources(v) {
      const raw = v.sources || v.source || v.src || '';
      if (!raw) return '';
      const parts = Array.isArray(raw) ? raw : String(raw).split(/[;·]/).map(x => x.trim()).filter(Boolean);
      return `<div class="me-sci-sources">${parts.slice(0,4).map(x => `<span class="me-sci-source">${esc(x)}</span>`).join('')}</div>`;
    }

    function renderTabContent(tab,place){
      const content=panel.querySelector('.me-content');
      content.style.opacity='0';content.style.transform='translateX(4px)';content.style.transition='opacity .18s ease, transform .22s cubic-bezier(.4,0,.2,1)';
      requestAnimationFrame(() => { content.style.opacity='1';content.style.transform='translateX(0)'; });
      const map={story:place.story,bible:place.bible,arch:place.arch,he:place.he_deep,dispute:place.dispute,extra:place.bible_extra};
      if(tab==='sci'){
        const variants = route.scientific_variants||route.variants||{};
        const rows = variants[place.id];
        if (rows) {
          content.innerHTML = rows.map(v => {
            const meta = _variantMeta(v.status);
            const detail = v.detail || v.note || v.text || '';
            return `<div class="me-sci-item ${meta.cls}">
              <div class="me-sci-status">${esc(meta.label)}</div>
              <div class="me-sci-title">${esc(v.title)}</div>
              ${detail?`<div class="me-sci-detail">${esc(detail)}</div>`:''}
              ${_variantSources(v)}
            </div>`;
          }).join('');
        }
      }else if(tab==='photos'&&place.photos){
        const photos = place.photos;
        if(opts.photoLoading==='on-demand'){
          content.replaceChildren();
          for(const [index,ph] of photos.entries()){
            const card=document.createElement('article');
            const title=document.createElement('b'),credit=document.createElement('p');
            const link=document.createElement('a'),trigger=document.createElement('button');
            title.textContent=ph.alt||ph.label||('Фото '+(index+1));
            credit.textContent=ph.credit||'';
            link.textContent='Оригинал ↗';
            link.href=_archSafeUrl(ph.src);
            link.target='_blank';
            link.rel='noopener noreferrer';
            trigger.type='button';
            trigger.textContent='Загрузить фото';
            trigger.setAttribute('aria-label','Загрузить фото · '+title.textContent);
            // Keep the same native button, including while a retry is in
            // progress. Async completion must never move the user's focus.
            trigger.onclick=()=>{
              if(trigger.hasAttribute('aria-busy')||trigger.querySelector('img'))return;
              const im=document.createElement('img');
              im.alt=title.textContent;
              im.referrerPolicy='no-referrer';
              im.className='me-clickable-photo';
              im.dataset.photoIndex=String(index);
              im.dataset.src=link.href;
              im.dataset.label=ph.label||'';
              im.dataset.credit=ph.credit||'';
              trigger.setAttribute('aria-busy','true');
              trigger.textContent='Загрузка…';
              im.onload=()=>{
                if(cleanupComplete||!trigger.isConnected)return;
                credit.textContent=ph.credit||'';
                trigger.removeAttribute('aria-busy');
                trigger.setAttribute('aria-label','Открыть фото · '+title.textContent);
                trigger.classList.add('me-photo-trigger');
                trigger.replaceChildren(im);
              };
              im.onerror=()=>{
                if(cleanupComplete||!trigger.isConnected)return;
                trigger.removeAttribute('aria-busy');
                trigger.textContent='Повторить загрузку';
                trigger.setAttribute('aria-label','Повторить загрузку · '+title.textContent);
                credit.textContent=(ph.credit||'')+' · Фото недоступно. Проверьте ссылку на оригинал.';
              };
              im.src=_archSafeUrl(ph.thumb||ph.src);
            };
            card.append(title,credit,trigger,link);
            content.append(card);
          }
        }else if (photos.length <= 1) {
          content.innerHTML = photos.map(ph=>`
            <div><img src="${esc(ph.thumb||ph.src)}" alt="${esc(ph.alt||ph.label||'')}" loading="lazy" class="me-clickable-photo" data-photo-index="0" data-src="${esc(ph.src||ph.thumb||'')}" data-label="${esc(ph.label||'')}" data-credit="${esc(ph.credit||'')}">
            <div class="me-photo-label">${esc(ph.label||'')} · ${esc(ph.credit||'')}</div></div>
          `).join('');
          content.querySelectorAll('.me-clickable-photo').forEach(img => { img.style.cursor = 'pointer'; });
        } else {
          // Multi-photo gallery with dots
          const photosHtml = photos.map((ph,i) => `
            <div class="me-photo-slide" style="display:${i===0?'block':'none'}">
              <img src="${esc(ph.thumb||ph.src)}" alt="${esc(ph.alt||ph.label||'')}" loading="lazy" class="me-clickable-photo" data-photo-index="${i}" data-src="${esc(ph.src||ph.thumb||'')}" data-label="${esc(ph.label||'')}" data-credit="${esc(ph.credit||'')}">
              <div class="me-photo-label">${esc(ph.label||'')} · ${esc(ph.credit||'')}</div>
            </div>`).join('');
          const dotsHtml = photos.map((_,i) => `
            <span class="me-photo-dot${i===0?' me-photo-dot--active':''}" data-idx="${i}"></span>`).join('');
          content.innerHTML = `
            <div class="me-photo-gallery">${photosHtml}</div>
            <div class="me-photo-nav">${dotsHtml}</div>`;
          // Wire up dot clicks
          content.querySelectorAll('.me-photo-dot').forEach(dot => {
            dot.addEventListener('click', () => {
              const idx = parseInt(dot.dataset.idx);
              content.querySelectorAll('.me-photo-slide').forEach((s,i) => s.style.display = i===idx?'block':'none');
              content.querySelectorAll('.me-photo-dot').forEach((d,i) => d.classList.toggle('me-photo-dot--active', i===idx));
            });
          });
        }
      }else if(map[tab]){
        content.innerHTML=map[tab];
      }else{
        content.innerHTML='';
      }
      content.querySelectorAll('.hw').forEach(token=>{
        if(!/[\u0590-\u05FF]/.test(token.textContent||''))return;
        if(!token.hasAttribute('lang'))token.setAttribute('lang','he');
        token.setAttribute('dir','rtl');
      });
      _renderArchaeologyProjection(tab, place);
      if(opts.notifyTab)container.dispatchEvent(new CustomEvent('atlas:tab',{detail:{id:place.id,tab,content}}));
    }

    const ARCHAEOLOGY_LABELS = Object.freeze({
      'accepted-context':'принятый контекст','primary-identification':'основная идентификация',
      'project-interpretation':'позиция проекта','methodological-guardrail':'методологическая оговорка',
      candidate:'кандидат',disputed:'дискуссионно',rejected:'отвергнуто',high:'сильная опора',
      supporting:'поддерживающая опора',interpretation:'интерпретация',negative:'отрицательное свидетельство',
      verified:'проверено',imported:'очередь проверки',active:'действующий источник',retracted:'отозвано',
      general:'академическая рамка',conservative:'консервативная интерпретация',yec:'YEC-интерпретация'
    });

    function _archSafeUrl(value){
      try{const url=new URL(String(value||''),location.href);return url.protocol==='https:'?url.href:''}catch(_){return''}
    }
    function _archText(tag,className,value){const node=document.createElement(tag);if(className)node.className=className;node.textContent=String(value||'');return node}
    function _archBadge(value){const normalized=String(value||'unknown').replace(/[^a-z0-9_-]+/gi,'-').toLowerCase();return _archText('span',`map-arch-badge map-arch-badge--${normalized}`,ARCHAEOLOGY_LABELS[value]||String(value||'неизвестно'))}
    function _archSourceNode(source){
      const node=document.createElement('div');node.className='map-arch-source';
      node.dataset.sourceId=source.id;node.dataset.evidenceUse=source.evidenceUse;node.dataset.sourceStatus=source.status;
      node.dataset.sourceVerification=source.verification;node.dataset.sourcePerspective=source.perspective;
      const href=_archSafeUrl(source.url);
      if(href){const link=_archText('a','map-arch-source__link',source.title);link.href=href;link.target='_blank';link.rel='noopener noreferrer';node.appendChild(link)}
      else node.appendChild(_archText('span','map-arch-source__link',source.title));
      const details=[source.organization,Number.isInteger(source.year)?String(source.year):'',ARCHAEOLOGY_LABELS[source.evidenceUse]||source.evidenceUse,
        ARCHAEOLOGY_LABELS[source.perspective]||source.perspective,ARCHAEOLOGY_LABELS[source.status]||source.status,
        ARCHAEOLOGY_LABELS[source.verification]||source.verification,source.accessedAt?`проверено ${source.accessedAt}`:''].filter(Boolean).join(' · ');
      node.appendChild(_archText('span','map-arch-source__meta',details));
      return node;
    }
    function _archProjectionCards(placeId){
      const projection=cfg.archaeologyProjection;
      if(!projection||typeof projection!=='object')return[];
      const cards=[...(Array.isArray(projection.mapCards)?projection.mapCards:[]),...(Array.isArray(projection.byPlace?.[placeId])?projection.byPlace[placeId]:[])];
      const seen=new Set();return cards.filter(card=>card&&card.claimId&&!seen.has(card.claimId)&&seen.add(card.claimId));
    }
    function _hasArchaeologyProjection(placeId){return _archProjectionCards(placeId).length>0}
    function _archProjectionNode(placeId,cards,projection){
      const root=document.createElement('section');root.className='map-arch-projection';root.dataset.archaeologyProjectionRoot='1';
      root.dataset.placeId=placeId;root.dataset.projectionVersion=projection.schemaVersion||'1.0.0';
      root.appendChild(_archText('div','map-arch-projection__eyebrow','Проверенный аппарат источников'));
      root.appendChild(_archText('h3','map-arch-projection__title','Археология и исторический контекст'));
      root.appendChild(_archText('p','map-arch-projection__note','Материальные данные, академическая оценка и YEC-интерпретация показаны раздельно.'));
      cards.forEach(card=>{
        const article=document.createElement('article');article.className='map-arch-card';article.dataset.claimId=card.claimId;article.dataset.claimStatus=card.status;
        if(card.category)article.dataset.runtimeCategory=card.category;
        const badges=document.createElement('div');badges.className='map-arch-card__badges';badges.appendChild(_archBadge(card.status));article.appendChild(badges);
        article.appendChild(_archText('div','map-arch-card__statement',card.statement));
        if(card.limitations)article.appendChild(_archText('div','map-arch-card__limitations',`Ограничение: ${card.limitations}`));
        const ids=[...new Set([...(card.evidenceSourceIds||[]),...(card.interpretationSourceIds||[])])];
        if(ids.length){
          const sources=document.createElement('div');sources.className='map-arch-sources';
          const badgeUses=new Set();
          ids.forEach(id=>{
            const source=projection.sourceMeta?.[id];if(!source)return;
            if(!badgeUses.has(source.evidenceUse)){badgeUses.add(source.evidenceUse);badges.appendChild(_archBadge(source.evidenceUse))}
            sources.appendChild(_archSourceNode(source));
          });
          article.appendChild(sources);
        }
        root.appendChild(article);
      });
      return root;
    }
    function _renderArchaeologyProjection(tab,place){
      const projection=cfg.archaeologyProjection;const content=panel.querySelector('.me-content');if(!content)return;
      content.querySelectorAll('[data-archaeology-projection-root]').forEach(node=>node.remove());
      if(!projection||typeof projection!=='object')return;
      const allowed=Array.isArray(projection.allowedTabs)?projection.allowedTabs:['arch','sci'];if(!allowed.includes(tab))return;
      const cards=_archProjectionCards(place.id);if(!cards.length)return;
      content.appendChild(_archProjectionNode(place.id,cards,projection));
    }

    // ── Public API ──
    let panelOpenedAt=0;
    function open(id, openOptions){
      try {
      const panelOpener = document.activeElement;
      const place=(route.places||[]).find(p=>p.id===id);
      if(!place)return;
      if(!panel.classList.contains('me-panel--open')){
        const openerPlaceId=panelOpener?.closest?.('[data-place-id]')?.getAttribute('data-place-id')||null;
        panelRestoreMarkerOnClose=openerPlaceId===id;
      }
      activePlaceId=id;
      panel.classList.add('me-panel--open');
      scheduleLabelDeclutter();
      panelOpenedAt=performance.now();
      panelBackdrop.classList.add('me-panel__backdrop--active');
      updateUrl();
      renderMarkers();
      renderPanel();
      openSpecialOverlay(panelOverlayOwner, {
        element: panel,
        opener: panelOpener,
        focusTarget: () => panel.querySelector('.me-tab:not([disabled])') || panel.querySelector('.me-panel__close'),
        inertTargets: specialInertTargets([panel, panelBackdrop, photoModal]),
        onRequestClose: reason => close(reason),
      });
      // Animate content entrance
      const content = panel.querySelector('.me-content');
      if (content) {
        content.scrollTop = 0;
        content.style.opacity = '0';
        content.style.transform = 'translateY(8px)';
        content.style.transition = 'opacity .25s ease, transform .3s cubic-bezier(.34,1.56,.64,1)';
        requestAnimationFrame(() => {
          content.style.opacity = '1';
          content.style.transform = 'translateY(0)';
        });
      }
      // A reading stop can already own the intended frame. Ordinary place
      // selections still centre on the marker as before.
      if(hasRenderablePoint(place) && openOptions?.preserveView !== true)
        flyTo(place.x,place.y,Math.min(view.w,800));
      // Auto-scroll timeline to active stage
      const stageIndex=narrativeStage(route,place,activeStoryId);
      const timelineTrack = container.querySelector('.me-timeline__track');
      if (timelineTrack && typeof stageIndex === 'number') {
        const items = timelineTrack.querySelectorAll('.me-timeline__item');
        items.forEach((el,i) => el.classList.toggle('me-timeline__item--active', i === stageIndex));
        const activeItem = items[stageIndex];
        if (activeItem) {
          activeItem.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
        }
      }

      const lifeTrack = container.querySelector('.me-life__track');
      if (lifeTrack && typeof stageIndex === 'number') {
        const items = lifeTrack.querySelectorAll('.me-life__item');
        // Simple heuristic: activate first life item matching stage
        let found = false;
        items.forEach((el,i) => {
          const itemData = route.timeline[i];
          const match = itemData && itemData.stage === stageIndex;
          el.classList.toggle('me-life__item--active', match);
          if (match && !found) {
            found = true;
            el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
          }
        });
      }

      // Highlight stage path for active place
      const activeStage = place.stage === stageIndex ? place.stage : null;
      const allPaths = pathsG.querySelectorAll('path[data-stage]');
      allPaths.forEach(p => {
        const isActive = Number(p.dataset.stage) === activeStage;
        const isUnder = p.dataset.routeKind === 'underlay';
        const storyActive=p.dataset.storyActive!=='0';
        p.setAttribute('opacity', isActive ? (isUnder ? '0.2' : '0.94') : (storyActive ? (isUnder ? '0.06' : '0.18') : (isUnder ? '0.012' : '0.035')));
        p.setAttribute('stroke-width', isActive ? (isUnder ? '7' : '2.8') : (isUnder ? '5.5' : '2.2'));
        p.style.filter = isActive && !isUnder ? 'url(#me-gold-glow)' : '';
        p.style.transition = 'opacity .4s ease, stroke-width .4s ease, filter .4s ease';
      });
      pathsG.querySelectorAll('.me-route-label').forEach(lbl => lbl.setAttribute('opacity', Number(lbl.dataset.stage) === activeStage ? '0.95' : '0.38'));
    } catch(e) {
      console.error('MapEngine open error:', e);
      showToast('⚠ Ошибка открытия', 2500);
    }
    }

    function close(reason = 'close', closeOptions = {}){
      if(touring)stopTour();
      const closingPlaceId=activePlaceId;
      const restoreMarkerOnClose=panelRestoreMarkerOnClose;
      panelRestoreMarkerOnClose=false;
      closePhoto('panel-close', {restoreFocus:false});
      activePlaceId=null;
      panel.classList.remove('me-panel--open');
      scheduleLabelDeclutter();
      // Restore story-aware route hierarchy.
      const allPaths = pathsG.querySelectorAll('path[data-stage]');
      allPaths.forEach(p => {
        const isUnder = p.dataset.routeKind === 'underlay';
        const storyActive=p.dataset.storyActive!=='0';
        p.setAttribute('opacity', storyActive ? (isUnder ? '0.16' : '0.9') : (isUnder ? '0.004' : '0.012'));
        p.setAttribute('stroke-width', isUnder ? '5.5' : '2.6');
        p.style.filter = '';
        p.style.transition = 'opacity .4s ease, stroke-width .4s ease, filter .4s ease';
      });
      pathsG.querySelectorAll('.me-route-label').forEach(lbl => lbl.setAttribute('opacity',lbl.dataset.storyActive==='0'?'0':'0.62'));
      panelBackdrop.classList.remove('me-panel__backdrop--active');
      closeSpecialOverlay(panelOverlayOwner, reason, closeOptions);
      hideCaption();
      updateUrl();
      saveState();
      renderMarkers();
      if(closeOptions.restoreFocus!==false&&restoreMarkerOnClose&&closingPlaceId){
        _tm(()=>focusSpecialTarget(regionControls.get(closingPlaceId)||markersG.querySelector(`[data-place-id="${CSS.escape(closingPlaceId)}"]`)),0);
      }
    }

    _on(panel.querySelector('.me-panel__close'),'click',close);

    // Story notifications share the canonical polite status owner.
    function showStoryToast(story) {
      showToast('📖 ' + (story.t || story.label || story.id), 1800);
    }

    function setStory(storyId){
      const story=(route.stories||[]).find(s=>s.id===storyId);
      if(!story)return;
      // Fade out all markers
      const allMarkers = markersG.querySelectorAll('g[transform]');
      allMarkers.forEach(g => { g.style.opacity = '0'; g.style.transition = 'opacity .2s ease'; });
      activeStoryId=storyId;
      container.querySelectorAll('[data-map-match]').forEach(el=>el.removeAttribute('data-map-match'));
      container.setAttribute('data-active-story',activeStoryId);
      close();
      updateUrl();
      renderStories();
      renderMarkers();
      renderStages();
      _tm(() => {
        if(opts.searchMode!=='external' && searchInput.value.trim()) applySearch(false);
        else animateMarkersIn();
      }, 150);
      scheduleLabelDeclutter();
      showStoryToast(story);
      const mobileViewport=matchMedia('(max-width:560px)').matches?route.meta?.mobile_story_viewports?.[storyId]:null;
      const storyViewport = Array.isArray(mobileViewport)?mobileViewport:getStoryViewport(route, storyId,viewportOptions);
      if(Array.isArray(storyViewport)) flyTo(storyViewport[0], storyViewport[1], storyViewport[2]);
      // Story selection focuses the narrative region without forcing a place panel.
      // The reader chooses a place explicitly, preserving a clean map-first state.
    }

    function renderStories(){
      // Story membership is immutable for one mounted route. Update selection
      // in place, so keyboard focus and the DOM opener survive story changes.
      if(!storiesBar.childElementCount){
        (route.stories||[]).forEach(story=>{
          const chip=document.createElement('button');
          chip.type='button';
          chip.className='me-story-chip';
          chip.dataset.story=story.id;
          chip.setAttribute('role','tab');
          chip.textContent=story.label;
          storiesBar.appendChild(chip);
          chip.addEventListener('click',()=>setStory(story.id));
          chip.addEventListener('keydown',event=>{
            if(event.altKey||event.ctrlKey||event.metaKey||event.isComposing)return;
            const chips=[...storiesBar.querySelectorAll('.me-story-chip')];
            const index=chips.indexOf(chip);
            let nextIndex=null;
            if(event.key==='ArrowRight')nextIndex=(index+1)%chips.length;
            else if(event.key==='ArrowLeft')nextIndex=(index-1+chips.length)%chips.length;
            else if(event.key==='Home')nextIndex=0;
            else if(event.key==='End')nextIndex=chips.length-1;
            else if(event.key==='Enter'||event.key===' '||event.key==='Spacebar')nextIndex=index;
            if(nextIndex===null||nextIndex<0)return;
            // Do not let the document-level Space shortcut start a tour.
            event.preventDefault();event.stopPropagation();
            const next=chips[nextIndex];
            setStory(next.dataset.story);
            next.focus({preventScroll:true});
          });
        });
      }
      storiesBar.querySelectorAll('.me-story-chip').forEach(chip=>{
        const selected=chip.dataset.story===activeStoryId;
        chip.classList.toggle('me-story-chip--active',selected);
        chip.setAttribute('aria-selected',selected?'true':'false');
        chip.tabIndex=selected?0:-1;
      });
      requestAnimationFrame(()=>storiesBar.querySelector('.me-story-chip--active')?.scrollIntoView({block:'nearest',inline:'nearest'}));
    }

    function renderStages(){
      stagesBar.innerHTML=(route.stages||[]).map((st,i)=>`
        <div class="me-stage-dot" style="color:${getStageColor(i)};cursor:pointer" data-stage="${i}">${esc(st.n||'')}</div>
      `).join('');
      // Click stage dot → open first place of that stage
      stagesBar.querySelectorAll('.me-stage-dot').forEach(dot => {
        dot.addEventListener('click', () => {
          const si = parseInt(dot.dataset.stage);
          const place = firstPlaceForStage(si);
          if (place) open(place.id);
        });
      });
    }

    // Compose an authored stop once, in CSS pixels. Keep every previously
    // visible marker in frame. A manual drag, pinch, wheel or ordinary flight
    // takes over immediately and clears the guided frame.
    function frameStop(cx,cy,w){
      const initial=clampViewAround(cx,cy,w),rect=canvas.getBoundingClientRect();
      const {width,height}=rect,scale=getViewScale(rect,initial);
      if(!scale)return initial;
      const gap=7;
      const controls=mapReserves(true).map(b=>({
        l:b.left-rect.left-gap,r:b.right-rect.left+gap,
        t:b.top-rect.top-gap,b:b.bottom-rect.top+gap
      }));
      const inside=(x,y)=>x>=0&&y>=0&&x<width&&y<height;
      const blocked=(x,y)=>controls.some(b=>x>b.l&&x<b.r&&y>b.t&&y<b.b);
      const points=[];
      for(const pin of markersG.querySelectorAll('[data-screen-anchor="place"]')){
        const dot=pin.querySelector('.me-marker-dot');
        if(!dot||!visibleOnMap(dot))continue;
        const x=Number(pin.dataset.mapX),y=Number(pin.dataset.mapY);
        const px=(x-initial.x)*scale,py=(y-initial.y)*scale;
        points.push({x,y,keep:inside(px,py),covered:inside(px,py)&&blocked(px,py)});
      }
      let remaining=points.filter(p=>p.covered).length;
      if(!remaining)return initial;
      let best=initial,cost=0;
      // Preserve the authored scale where possible. If the context spans
      // both rows of controls, try up to 40% more map width first. Only
      // unresolved collisions warrant a wider field (retain at least 60%
      // of the authored scale). Keep the original dots clear of the edges
      // in that fallback, so a clipped dot cannot buy a better score.
      // Enumerate control boundaries, independent of pixel density. No DOM
      // reads or raster/label work inside the search or on animation ticks.
      for(let percent=100;percent<=164;percent+=4){
        const wide=percent>140;
        if(wide&&!remaining)break;
        const factor=percent/100;
        const zoomCost=((factor-1)*Math.max(width,height))**2;
        if(!remaining&&zoomCost>=cost)break;
        const box=clampViewAround(cx,cy,w*factor),s=getViewScale(rect,box);
        const pins=points.map(p=>({...p,x:(p.x-box.x)*s,y:(p.y-box.y)*s}));
        const dxs=new Set([0]),dys=new Set([0]);
        const limitX=Math.min(115,width*.29),limitY=Math.min(120,height*.21);
        for(const pin of pins){
          for(const b of controls){
            if(pin.x<b.l-limitX||pin.x>b.r+limitX||pin.y<b.t-limitY||pin.y>b.b+limitY)continue;
            dxs.add(Math.floor(b.l-pin.x));dxs.add(Math.ceil(b.r-pin.x));
            dys.add(Math.floor(b.t-pin.y));dys.add(Math.ceil(b.b-pin.y));
          }
        }
        for(const dx of dxs)for(const dy of dys){
          const distance=zoomCost+dx*dx+dy*dy;
          if(Math.abs(dx)>limitX||Math.abs(dy)>limitY||(!remaining&&distance>=cost))continue;
          const x=box.x-dx/s,y=box.y-dy/s;
          if(x!==clampViewAxis(x,box.w,cfg.W0,cfg.padX)||y!==clampViewAxis(y,box.h,cfg.H0,cfg.padY))continue;
          let count=0;
          for(const pin of pins){
            const px=pin.x+dx,py=pin.y+dy;
            if(!inside(px,py)){if(pin.keep){count=Infinity;break;}continue;}
            if(wide&&pin.keep&&Math.min(px,py,width-px,height-py)<gap){count=Infinity;break;}
            if(blocked(px,py)){
              if(!pin.covered){count=Infinity;break;}
              count++;
            }
          }
          if(count<remaining||(count===remaining&&distance<cost)){
            best={...box,x,y};remaining=count;cost=distance;
          }
        }
      }
      return best;
    }

    function flyTo(cx,cy,w,duration=700,{avoidControls=false}={}){
      // Backward compatibility: older wrappers/modules passed a zoom factor
      // (e.g. 0.72 or 0.85) while newer engine internals pass a viewBox width.
      // Treat small positive values as zoom factors to avoid collapsed 1px viewBoxes.
      if (typeof w === 'number' && w > 0 && w <= 10) w = cfg.W0 / w;
      w = clamp(w || cfg.W0, activeMinViewWidth(), cfg.maxW);
      // Start both endpoints at the current aspect after a panel changes height.
      const from=clampViewAround(view.x+view.w/2,view.y+view.h/2,view.w);
      cancelFlight();
      if(avoidControls)guidedFrame=()=>frameStop(cx,cy,w);
      const destination=()=>guidedFrame?guidedFrame():clampViewAround(cx,cy,w);
      const to=destination();
      view={...from};
      const reduceMotion=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
      if(reduceMotion||duration<=0){
        view={...to};
        applyViewBox();
        return;
      }
      const t0=performance.now();
      const startX=from.x+from.w/2,startY=from.y+from.h/2;
      activeFlight={refit(){
        Object.assign(from,clampViewAround(startX,startY,from.w));
        Object.assign(to,destination());
      }};
      function step(t){
        let p=clamp((t-t0)/Math.max(1,duration),0,1);p=EASE.outCubic(p);
        view.x=from.x+(to.x-from.x)*p;view.y=from.y+(to.y-from.y)*p;
        view.w=from.w+(to.w-from.w)*p;view.h=from.h+(to.h-from.h)*p;
        applyViewBox();
        if(p<1)rafId=requestAnimationFrame(step);
        else{rafId=null;activeFlight=null}
      }
      rafId=requestAnimationFrame(step);
    }

    // ── Pan/Zoom ──
    // Capture must not start on pointerdown: setPointerCapture retargets every
    // following pointer event (and the derived click) to the canvas, so the click
    // never reached the marker's own handler and real clicks could not open a
    // dossier. Capture is deferred until the gesture is clearly a drag.
    const DRAG_START_THRESHOLD=5;
    function releaseDragCapture(id){
      if(id===undefined||id===null)return;
      try{ if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id); }catch(err){}
    }
    _on(canvas,'pointerdown',e=>{
      if(e.target.closest('button,a,.me-story-chip'))return;
      cancelFlight();
      dragState={sx:e.clientX,sy:e.clientY,vx:view.x,vy:view.y,moved:false,pointerId:e.pointerId};
    });
    _on(canvas,'pointermove',e=>{
      if(!dragState)return;
      if(!dragState.moved){
        if(Math.hypot(e.clientX-dragState.sx,e.clientY-dragState.sy)<DRAG_START_THRESHOLD)return;
        dragState.moved=true;
        try{canvas.setPointerCapture(dragState.pointerId)}catch(err){}
      }
      const r=canvas.getBoundingClientRect();
      const sc=getViewScale(r,view);
      if(!(sc>0))return;
      view.x=clampViewAxis(dragState.vx-(e.clientX-dragState.sx)/sc,view.w,cfg.W0,cfg.padX);
      view.y=clampViewAxis(dragState.vy-(e.clientY-dragState.sy)/sc,view.h,cfg.H0,cfg.padY);
      applyViewBox();
    });
    // Pinch-to-zoom on mobile
    let pinchDist0 = 0;
    let pinchView0 = null, pinchAnchor = null;
    const midpoint=e=>[(e.touches[0].clientX+e.touches[1].clientX)/2,(e.touches[0].clientY+e.touches[1].clientY)/2];
    _on(canvas,'touchstart', e => {
      if (e.touches.length === 2) {
        e.preventDefault();
        pinchDist0 = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        cancelFlight();
        pinchView0 = { ...view };
        pinchAnchor=clientPointToView(canvas.getBoundingClientRect(),view,...midpoint(e));
        dragState = null; // Cancel any ongoing drag
      }
    }, { passive: false });
    _on(canvas,'touchmove', e => {
      if (e.touches.length === 2 && pinchView0 && pinchAnchor) {
        e.preventDefault();
        const dist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        const scale = pinchDist0 / Math.max(1, dist);
        const nw = clamp(pinchView0.w * scale, activeMinViewWidth(), cfg.maxW);
        const r=canvas.getBoundingClientRect(),[mx,my]=midpoint(e);
        if(!(r.width>1&&r.height>1))return;
        const nh=viewHeightForWidth(nw);
        view=clampViewAround(pinchAnchor.x+(.5-(mx-r.left)/r.width)*nw,
                             pinchAnchor.y+(.5-(my-r.top)/r.height)*nh,nw);
        applyViewBox();
      }
    }, { passive: false });
    for(const ev of ['touchend','touchcancel'])_on(canvas,ev,e=>{
      if(e.touches.length<2){pinchView0=null;pinchAnchor=null}
    });
    // The captured pointer is always released when the gesture ends, so the next
    // tap is evaluated against the real element under the finger/cursor.
    const endDrag=()=>{if(dragState)releaseDragCapture(dragState.pointerId);dragState=null};
    _on(canvas,'pointerup',endDrag);
    _on(canvas,'pointercancel',endDrag);
    // With the dimming layer inert, "click outside the dossier closes it" is
    // enforced here. The listener sits on the container because the header band
    // and the map margins are not covered by the canvas element; clicking another
    // marker or a control must switch/keep the dossier instead of closing it.
    _on(container,'click',e=>{
      if(measuring)return;
      if(!panel.classList.contains('me-panel--open'))return;
      // The click that just opened a dossier (marker, stage dot, deep link) must
      // not be read as "click outside the dossier".
      if(performance.now()-panelOpenedAt<250)return;
      if(e.target.closest('.me-panel,[data-place-id],button,a,.me-story-chip'))return;
      close('outside');
    });
    _on(canvas,'wheel',e=>{
      cancelFlight();
      e.preventDefault();
      const r=canvas.getBoundingClientRect();
      const sc=getViewScale(r,view);
      if(!(sc>0))return;
      const point=clientPointToView(r,view,e.clientX,e.clientY);
      const nw=clamp(view.w*Math.exp(e.deltaY*.0014),activeMinViewWidth(),cfg.maxW);
      const nh=viewHeightForWidth(nw);
      const fx=(point.x-view.x)/view.w,fy=(point.y-view.y)/view.h;
      view={x:clampViewAxis(point.x-fx*nw,nw,cfg.W0,cfg.padX),
        y:clampViewAxis(point.y-fy*nh,nh,cfg.H0,cfg.padY),w:nw,h:nh};
      applyViewBox();
      },{passive:false});

    function resetView(duration=800){
      const mobile=matchMedia('(max-width:560px)').matches?route.meta?.mobile_viewport_init:null;
      const raw=mobile||route.meta?.viewport_init||{cx:cfg.W0/2,cy:cfg.H0/2,w:cfg.W0};
      const init=Array.isArray(raw)?{cx:raw[0],cy:raw[1],w:raw[2]}:raw;
      flyTo(init.cx,init.cy,init.w,duration);
    }

    // ── Tour ──
    
    function startTour(){
      close();
      touring=true;tourStepIdx=0;runTourStep();
    }
    // Adjust tour speed
    function adjTourSpeed(delta) {
      cfg.tourDelay = clamp(cfg.tourDelay + delta, 800, 8000);
      showToast('Тур: ' + (cfg.tourDelay/1000).toFixed(1) + 'с', 1000);
    }
    function stopTour(){
      touring=false;
      clearTimeout(tourTimer);
      tourTimer=null;
      hideCaption();
      const bar=panel.querySelector('#me-tour-bar');
      if(bar.contains(document.activeElement))focusSpecialTarget(panel.querySelector('.me-panel__close'));
      bar.style.display='none';
      bar.querySelector('.me-tour-progress__fill').style.width='0%';
    }
    function runTourStep(){
      if(!touring)return;
      const story=(route.stories||[]).find(s=>s.id===activeStoryId);
      const stageIds=story?.stages||story?.stage_ids||Array.from({length:(route.stages||[]).length},(_,i)=>i);
      if(tourStepIdx>=stageIds.length){stopTour();return;}
      const sid=stageIds[tourStepIdx];
      const place=firstPlaceForStage(sid);
      if(place)open(place.id,true);
      showCaption(route.stages?.[sid], tourStepIdx, stageIds);
      // Elastic animation follows authored stage identity, not sequence index.
      const stageDot = stagesBar.querySelector(`.me-stage-dot[data-stage="${sid}"]`);
      if (stageDot) {
        stageDot.style.transition = 'transform .2s cubic-bezier(.34,1.56,.64,1)';
        stageDot.style.transform = 'scale(1.4)';
        _tm(() => { stageDot.style.transform = 'scale(1)'; }, 300);
      }
      tourStepIdx++;
      const pct=Math.round((tourStepIdx/stageIds.length)*100);
      const bar=panel.querySelector('#me-tour-bar');
      bar.style.display='block';
      bar.querySelector('.me-tour-progress__fill').style.width=pct+'%';
      bar.querySelector('.me-tour-step').textContent=tourStepIdx+' / '+stageIds.length;
      tourTimer=_tm(runTourStep,cfg.tourDelay);
      // Keep the camera on the stop being read. The next open owns its flight.
    }

    
    // Photo modal — a nested OverlayRuntime owner above the place panel.
    const photoModal = document.createElement('div');
    photoModal.className = 'me-photo-modal';
    photoModal.setAttribute('aria-hidden','true');
    photoModal.setAttribute('inert','');
    photoModal.innerHTML = '<div class="me-photo-modal__backdrop"></div><button class="me-photo-modal__close" aria-label="Закрыть">×</button><div class="me-photo-modal__caption"></div>';
    // Изображение модалки живёт только вместе с источником: <img> без src
    // браузер разрешает в адрес самого документа, поэтому такое «пустое»
    // изображение уходит в сеть и считается битым.
    let photoImgEl = null;
    function setPhotoImage(src) {
      const clean = typeof src === 'string' ? src.trim() : '';
      if (!clean) {
        if (photoImgEl) { photoImgEl.removeAttribute('src'); photoImgEl.hidden = true; }
        return;
      }
      if (!photoImgEl) {
        photoImgEl = document.createElement('img');
        photoImgEl.className = 'me-photo-modal__img';
        photoImgEl.alt = '';
        photoImgEl.hidden = true;
        photoModal.insertBefore(photoImgEl, photoModal.querySelector('.me-photo-modal__caption'));
      }
      photoImgEl.hidden = false;
      photoImgEl.src = clean;
    };
    container.appendChild(photoModal);
    // Photo swipe
    let photoSwipeStartX = 0;
    let photoCurrentIdx = 0;
    let photoCurrentPlace = null;
    _on(photoModal, 'touchstart', (e) => {
      photoSwipeStartX = e.touches[0].clientX;
    }, {passive: true});
    _on(photoModal, 'touchend', (e) => {
      if (!photoCurrentPlace || !photoCurrentPlace.photos) return;
      const dx = e.changedTouches[0].clientX - photoSwipeStartX;
      if (Math.abs(dx) < 50) return;
      const photos = photoCurrentPlace.photos;
      const newIdx = dx > 0 ? Math.max(0, photoCurrentIdx - 1) : Math.min(photos.length - 1, photoCurrentIdx + 1);
      if (newIdx !== photoCurrentIdx) {
        photoCurrentIdx = newIdx;
        const ph = photos[newIdx];
        setPhotoImage(ph.src || ph.thumb);
        photoModal.querySelector('.me-photo-modal__caption').innerHTML = (ph.label||'') + (ph.credit ? ' · <span class="me-photo-modal__credit">' + ph.credit + '</span>' : '');
        haptic(10);
      }
    }, {passive: true});

    function closePhoto(reason = 'close', closeOptions = {}) {
      photoModal.classList.remove('me-photo-modal--open');
      closeSpecialOverlay(photoOverlayOwner, reason, closeOptions);
    }

    _on(photoModal.querySelector('.me-photo-modal__backdrop'), 'click', () => closePhoto('backdrop'));
    _on(photoModal.querySelector('.me-photo-modal__close'), 'click', () => closePhoto('button'));

    function openPhoto(src, caption, credit, place, idx, opener = document.activeElement) {
      if (place) { photoCurrentPlace = place; photoCurrentIdx = idx || 0; }
      setPhotoImage(src);
      photoModal.querySelector('.me-photo-modal__caption').innerHTML = caption ? caption + (credit ? ' · <span class="me-photo-modal__credit">' + credit + '</span>' : '') : '';
      photoModal.classList.add('me-photo-modal--open');
      openSpecialOverlay(photoOverlayOwner, {
        element: photoModal,
        opener,
        focusTarget: () => photoModal.querySelector('.me-photo-modal__close'),
        inertTargets: specialInertTargets([photoModal]),
        onRequestClose: reason => closePhoto(reason),
      });
    }
    
    // One gallery owner: delegation opens the canonical full-size source once.
    _on(panel,'click',e=>{
      const trigger=e.target.closest('button.me-photo-trigger');
      const img=trigger?trigger.querySelector('img.me-clickable-photo'):e.target.closest('img.me-clickable-photo');
      if(!img||!panel.contains(img))return;
      const src=img.dataset.src||img.currentSrc||img.src;
      if(!src)return;
      const photoContainer=img.closest('div');
      const label=img.dataset.label||photoContainer?.querySelector('.me-photo-label')?.textContent||'';
      const activePlace=getActivePlace();
      const parsedIndex=Number.parseInt(img.dataset.photoIndex||'0',10);
      const photoIndex=Number.isInteger(parsedIndex)?parsedIndex:0;
      openPhoto(src,label,img.dataset.credit||'',activePlace,photoIndex,trigger||document.activeElement);
    });

    
    // Stage caption bar
    const captionBar = document.createElement('div');
    captionBar.className = 'me-caption';
    captionBar.style.transition = 'opacity .4s, transform .35s cubic-bezier(.34,1.56,.64,1)';
    captionBar.innerHTML = '<div class="me-caption__stage"></div><div class="me-caption__title"></div><div class="me-caption__dots"></div>';
    container.appendChild(captionBar);
    
    function showCaption(stage, sequenceIndex, stageIds) {
      if (!stage) { captionBar.classList.remove('me-caption--visible'); return; }
      captionBar.style.transform = 'translate(-50%, calc(50% + 10px))';
      captionBar.querySelector('.me-caption__stage').textContent = 'ЭТАП ' + (stage.n || '') + ' · ' + (stage.r || '');
      captionBar.querySelector('.me-caption__title').textContent = stage.t || '';
      const tourStageIds=Array.isArray(stageIds)?stageIds:[];
      captionBar.querySelector('.me-caption__dots').innerHTML = tourStageIds.map((_, i) =>
        `<span class="me-caption__dot${i === sequenceIndex ? ' me-caption__dot--active' : ''}${i < sequenceIndex ? ' me-caption__dot--past' : ''}"></span>`
      ).join('');
      captionBar.classList.add('me-caption--visible');
      requestAnimationFrame(() => { captionBar.style.transform = 'translate(-50%, 50%)'; });
    }
    function hideCaption() { captionBar.classList.remove('me-caption--visible'); }

    
    // Measure tool
    let measuring = false;
    let measureStart = null;
    const measureLine = document.createElementNS('http://www.w3.org/2000/svg','line');
    measureLine.setAttribute('stroke','rgba(232,200,121,.6)');
    measureLine.setAttribute('stroke-width','2');
    measureLine.setAttribute('stroke-dasharray','6 4');
    measureLine.setAttribute('display','none');
    measureLine.setAttribute('pointer-events','none');
    svg.appendChild(measureLine);
    
    const measureLabel = document.createElementNS('http://www.w3.org/2000/svg','text');
    measureLabel.setAttribute('fill','#e8c879');
    measureLabel.setAttribute('font-size','10');
    measureLabel.setAttribute('text-anchor','middle');
    measureLabel.setAttribute('display','none');
    measureLabel.setAttribute('pointer-events','none');
    svg.appendChild(measureLabel);
    
    function toggleMeasure() {
      if(!hasDistanceScale(cfg.kmPerUnit,cfg.scaleStatus))return;
      measuring = !measuring;
      canvas.style.cursor = measuring ? 'crosshair' : '';
      measureBtn?.setAttribute('aria-pressed',measuring?'true':'false');
      if (!measuring) {
        measureStart = null;
        measureLine.setAttribute('display','none');
        measureLabel.setAttribute('display','none');
      }
    }
    
    function svgPoint(e) {
      return clientPointToView(canvas.getBoundingClientRect(),view,e.clientX,e.clientY);
    }
    
    function kmBetween(p1,p2) {
      return distanceKm(p1,p2,cfg.kmPerUnit);
    }
    
    canvas.addEventListener('click', e => {
      if (!measuring) return;
      if (e.target.closest('.me-zoom-btn,.me-share-btn,button,a')) return;
      const pt = svgPoint(e);
      if (!measureStart) {
        measureStart = pt;
        measureLine.setAttribute('x1', pt.x);
        measureLine.setAttribute('y1', pt.y);
        measureLine.setAttribute('display','');
      } else {
        measureLine.setAttribute('x2', pt.x);
        measureLine.setAttribute('y2', pt.y);
        const km = kmBetween(measureStart, pt);
        measureLabel.setAttribute('x', (measureStart.x + pt.x) / 2);
        measureLabel.setAttribute('y', (measureStart.y + pt.y) / 2 - 8);
        measureLabel.textContent = formatApproximateDistance(km);
        measureLabel.setAttribute('display','');
        measureStart = null;
      }
    });
    
    canvas.addEventListener('mousemove', e => {
      if (!measuring || !measureStart) return;
      const pt = svgPoint(e);
      measureLine.setAttribute('x2', pt.x);
      measureLine.setAttribute('y2', pt.y);
    });
    
    const measureBtn=zoomControls.querySelector('[data-measure]');
    if(measureBtn){
      const available=hasDistanceScale(cfg.kmPerUnit,cfg.scaleStatus);
      measureBtn.disabled=!available;
      measureBtn.title=available?'Приблизительное расстояние по схематической карте, не длина пути':'Числовая оценка расстояния недоступна: масштаб условный';
      measureBtn.setAttribute('aria-label',measureBtn.title);
      _on(measureBtn,'click',toggleMeasure);
    }

    // ── Keyboard ──
    // v0.53 (D-3): рудимент me-hint удалён — дублировал me-shortcuts слово в слово,
    // 2–6 c на экране жили ДВЕ одинаковые подсказки.
    
    
    // A native control owns its whole tap. Never use a previous contact (or
    // x=0) as the start of a swipe when a button or the tab strip was tapped.
    let panelTouch=null;
    const atPanelTop=()=>panel.scrollTop<=5 && (panel.querySelector('.me-content')?.scrollTop||0)<=5;
    _on(panel,'touchstart',e=>{
      panelTouch=null;
      if(!activePlaceId || e.touches.length!==1 ||
          e.target.closest('button,a,input,select,textarea,summary,[role="button"],[contenteditable],.me-tabs,.me-panel__resize'))return;
      const t=e.touches[0];
      panelTouch={id:t.identifier,x:t.clientX,y:t.clientY,place:activePlaceId,top:atPanelTop()};
    },{passive:true});
    _on(panel,'touchcancel',()=>{panelTouch=null;},{passive:true});
    _on(panel,'touchmove',e=>{
      if(!panelTouch)return;
      const t=e.touches[0];
      if(e.touches.length!==1 || t.identifier!==panelTouch.id || activePlaceId!==panelTouch.place){
        panelTouch=null;
        return;
      }
      const dx=t.clientX-panelTouch.x, dy=t.clientY-panelTouch.y;
      if(dy>40 && dy>Math.abs(dx) && panelTouch.top && atPanelTop()){
        panelTouch=null;
        close('swipe');
      }
    },{passive:true});
    _on(panel,'touchend',e=>{
      const start=panelTouch;
      panelTouch=null;
      if(!start || e.touches.length || e.changedTouches.length!==1 || activePlaceId!==start.place)return;
      const t=e.changedTouches[0];
      if(t.identifier!==start.id)return;
      const dx=t.clientX-start.x, dy=t.clientY-start.y;
      if(Math.abs(dx)<=60 || Math.abs(dx)<=Math.abs(dy))return;
      const vis=visiblePlaces(), idx=placeIndexInStory();
      const next=idx<0?null:vis[idx+(dx<0?1:-1)];
      if(next)open(next.id);
    },{passive:true});

    // Toggle shortcuts help overlay
    let shortcutsVisible = false;
    function toggleShortcutsHelp() {
      if (shortcutsEl.parentNode) {
        shortcutsVisible = !shortcutsVisible;
        shortcutsEl.style.opacity = shortcutsVisible ? '1' : '0';
        shortcutsEl.style.transform = shortcutsVisible ? 'translate(-50%, 0)' : 'translate(-50%, 12px)';
        if (!shortcutsVisible) _tm(() => { if (!shortcutsVisible) shortcutsEl.style.transform='translate(-50%, 12px)'; }, 50);
        else _tm(() => {
          shortcutsVisible = false;
          shortcutsEl.style.opacity = '0';
          shortcutsEl.style.transform = 'translate(-50%, -6px)';
        }, 8000);
      }
    }
    // Content search (Ctrl+F when panel open)
    function searchInContent(query) {
      if (!activePlaceId) return 0;
      const c = panel.querySelector('.me-content');
      if (!c) return 0;
      const text = c.innerText.toLowerCase();
      const idx = text.indexOf(query);
      if (idx === -1) return 0;
      // Count occurrences
      let count = 0, pos = 0;
      while ((pos = text.indexOf(query, pos)) !== -1) { count++; pos++; }
      return count;
    }

    _on(panel.querySelector('#me-tour-faster'),'click',()=>adjTourSpeed(-500));
    _on(panel.querySelector('#me-tour-slower'),'click',()=>adjTourSpeed(500));
    _on(panel.querySelector('#me-tour-stop'),'click',stopTour);
    // Reading, following a link or choosing a version takes over from autoplay.
    _on(panel,'click',event=>{
      if(touring&&!event.target.closest('#me-tour-speed'))stopTour();
    },true);

    function isEditableShortcutTarget(target){
      if(!target||typeof target.closest!=='function')return false;
      return !!target.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"]');
    }

    function visibleTabButtons(){
      return [...panel.querySelectorAll('.me-tabs .me-tab[data-tab]')].filter(tab=>{
        if(tab.hidden||tab.getAttribute('aria-hidden')==='true')return false;
        const style=getComputedStyle(tab);
        return style.display!=='none'&&style.visibility!=='hidden';
      });
    }

    _on(document,'keydown',function kh(e){
      if(!container.contains(document.activeElement)&&document.activeElement!==document.body)return;
      if(e.key==='Escape'){
        if(photoModal.classList.contains('me-photo-modal--open')){closePhoto('escape');return}
        if(activePlaceId||panel.classList.contains('me-panel--open')){close('escape');return}
        if(!overlayRuntime)close('escape');
        return
      }
      const editableTarget=isEditableShortcutTarget(e.target)||isEditableShortcutTarget(document.activeElement);
      if(e.isComposing||editableTarget||e.altKey||e.ctrlKey||e.metaKey)return;
      // A focused control owns Space. In particular a photo retry must not
      // start a tour, close its own dossier or lose its native keyup click.
      if((e.key===' '||e.key==='Spacebar') &&
        (e.defaultPrevented || e.target?.closest?.('button,summary,[role="button"],[role="tab"],[role="switch"],[role="checkbox"]')))return;
      if(e.key===' '||e.key==='Spacebar'){e.preventDefault();if(touring){stopTour();hideCaption()}else{startTour()};return}
      if(e.key==='?'||(e.key==='/'&&e.shiftKey)){e.preventDefault();toggleShortcutsHelp();return}
      if(!activePlaceId)return;
      // Number keys follow the actual rendered tab order; no second availability policy.
      if(e.key>='1'&&e.key<='8'){
        const numericTabs=visibleTabButtons();
        const targetTab=numericTabs[parseInt(e.key,10)-1];
        if(targetTab){e.preventDefault();targetTab.click()}
        return;
      }
      const vis=visiblePlaces();const idx=placeIndexInStory();
      if(e.key==='ArrowRight'&&idx<vis.length-1)open(vis[idx+1].id);
      if(e.key==='ArrowLeft'&&idx>0)open(vis[idx-1].id);
      if(e.key==='PageDown'&&idx<vis.length-1){e.preventDefault();open(vis[Math.min(idx+3,vis.length-1)].id);}
      if(e.key==='PageUp'&&idx>0){e.preventDefault();open(vis[Math.max(idx-3,0)].id);}
      if(e.key==='Home'&&idx>0){e.preventDefault();open(vis[0].id);}
      if(e.key==='End'&&idx<vis.length-1){e.preventDefault();open(vis[vis.length-1].id);}
    });

    // ── Marker entrance animation ──
    function animateMarkersIn() {
      const allMarkers = markersG.querySelectorAll('g[transform]');
      allMarkers.forEach((g, i) => {
        if(g.getAttribute('data-me-layer-hidden')==='1'||g.getAttribute('data-story-active')==='0'){
          g.style.opacity='0';
          return;
        }
        g.style.opacity = '0';
        g.style.transform = g.getAttribute('transform') + ' scale(0.3)';
        g.style.transition = `opacity .4s ${i * 50}ms ease-out, transform .5s ${i * 60}ms cubic-bezier(.34,1.56,.64,1)`;
        requestAnimationFrame(() => {
          g.style.opacity = '1';
          const orig = g.getAttribute('transform');
          g.style.transform = orig;
        });
        // Add spring animation to marker dots
        const dot = g.querySelector('.me-marker-dot');
        if (dot) {
          dot.style.animation = `meSpringIn .5s ${i * 60 + 50}ms cubic-bezier(.34,1.56,.64,1) both`;
          dot.addEventListener('animationend', function() { this.style.animation = ''; }, {once: true});
        }
      });
      // Every marker fades in on its own stagger, and a caption that is still
      // fully transparent is not a declutter candidate. Re-run once the last
      // marker has landed, otherwise the layout keeps the gaps of the fade and a
      // late caption can land on top of an accepted one.
      _tm(() => { scheduleLabelDeclutter(); }, Math.max(0,allMarkers.length-1)*60+700);
    }

    // ── Canonical query-based deep linking (legacy hash remains readable) ──
    function updateUrl() {
      if (location.protocol==='about:' || location.protocol==='data:' || (location.protocol!=='file:' && self.origin==='null')) return;
      const next=buildMapStateUrl(location,{story:activeStoryId,place:activePlaceId});
      const current=location.origin+location.pathname+location.search+location.hash;
      if(next!==current)history.replaceState(null,'',next);
    }

    // ── Intro screen ──

    // Intro screen: one shared special-overlay lifecycle owns underlay inerting,
    // focus entry, Escape/background/button dismissal and post-dismissal focus.
    // A resolved initial place already owns the first meaningful view. Never
    // create an intro above the asynchronously opened place panel.
    if (opts.showIntro !== false && !initialPlaceId) {
      const intro = document.createElement('div');
      intro.className = 'me-intro';
      intro.innerHTML = `
        <div class="me-intro__bg"></div>
        <div class="me-intro__content">
          <h2 class="me-intro__title">${esc(route.meta?.title || '')}</h2>
          ${route.meta?.title_he ? `<p class="me-intro__he" lang="he" dir="rtl">${esc(route.meta.title_he)}</p>` : ''}
          ${route.meta?.subtitle ? `<p class="me-intro__sub">${esc(route.meta.subtitle)}</p>` : ''}
          <div class="me-intro__stats">
            ${(route.places||[]).length ? `<span>${route.places.length} ${pluralRu(route.places.length,'место','места','мест')}</span>` : ''}
            ${(route.stories||[]).length ? `<span>${route.stories.length} ${pluralRu(route.stories.length,'сюжет','сюжета','сюжетов')}</span>` : ''}
          </div>
          <button class="me-intro__btn">Начать изучение</button>
        </div>`;
      container.appendChild(intro);

      let introDismissed = false;
      const focusMapOwner = () => focusSpecialTarget(
        container.querySelector('.me-story-chip--active') || container.querySelector('.me-search')
      );
      const dismissIntro = (reason = 'button') => {
        if (introDismissed) return false;
        introDismissed = true;
        closeSpecialOverlay(introOverlayOwner, reason, {restoreFocus:false});
        intro.style.opacity = '0';
        intro.style.transform = 'scale(0.95)';
        intro.style.transition = 'opacity .4s ease, transform .4s cubic-bezier(.4,0,.2,1)';
        intro.style.pointerEvents = 'none';
        scheduleLabelDeclutter();
        _tm(() => { intro.remove(); focusMapOwner(); scheduleLabelDeclutter(); }, 450);
        return true;
      };

      _on(intro.querySelector('.me-intro__btn'), 'click', () => dismissIntro('button'));
      _on(intro.querySelector('.me-intro__bg'), 'click', () => dismissIntro('backdrop'));
      _on(intro, 'keydown', event => {
        if (event.key !== 'Escape' && event.key !== 'Esc') return;
        event.preventDefault();
        dismissIntro('escape');
      });

      openSpecialOverlay(introOverlayOwner, {
        element: intro,
        focusTarget: () => intro.querySelector('.me-intro__btn'),
        inertTargets: specialInertTargets([intro]),
        onRequestClose: reason => dismissIntro(reason || 'request'),
      });
    }

        // Loading progress
    const progressBar = document.createElement('div');
    progressBar.className = 'me-progress';
    progressBar.innerHTML = '<div class="me-progress__fill"></div>';
    container.appendChild(progressBar);
    let loadProgress = 0;
    const progressInterval = _ti(() => {
      const remaining = 95 - loadProgress;
      loadProgress += remaining * (0.1 + Math.random() * 0.15);
      if (loadProgress > 95) loadProgress = 95;
      progressBar.querySelector('.me-progress__fill').style.width = loadProgress + '%';
    }, 150);
    // Complete on markers rendered
    _tm(() => {
      _stopInterval(progressInterval);
      const fill = progressBar.querySelector('.me-progress__fill');
      if (fill) fill.style.width = '100%';
      _tm(() => { progressBar.style.opacity = '0'; _tm(() => progressBar.remove(), 400); }, 300);
    }, 800);

    // ── Loading state ──
    // createMap receives ready route data; a blocking overlay is therefore an
    // explicit opt-in for wrappers that genuinely still have pending work.
    if (opts.showLoading === true) {
      const loadingEl=document.createElement('div');loadingEl.className='me-loading';
      const placeCount = (route.places||[]).length;
      loadingEl.innerHTML='<div class="me-loading__spinner"></div><div class="me-loading__text">Загрузка карты…</div><div style="font-size:10px;color:rgba(154,162,174,.4);margin-top:4px">'+placeCount+' мест · '+(route.stages||[]).length+' этапов</div>';
      container.appendChild(loadingEl);
      _tm(()=>{loadingEl.style.opacity='0';_tm(()=>loadingEl.remove(),400);},600);
    }

    
    // Keyboard shortcuts overlay
    // Keyboard shortcuts overlay with slide-up entrance
    const shortcutsEl = document.createElement('div');
    shortcutsEl.className = 'me-shortcuts';
    shortcutsEl.innerHTML = '<kbd>← →</kbd> навигация · <kbd>Esc</kbd> закрыть · <kbd>Space</kbd> тур · <kbd>1-8</kbd> вкладки · <kbd>?</kbd> помощь · <kbd>Колёсико</kbd> масштаб';
    shortcutsEl.style.transform = 'translate(-50%, 12px)';
    shortcutsEl.style.transition = 'opacity .5s ease, transform .5s cubic-bezier(.34,1.56,.64,1)';
    container.appendChild(shortcutsEl);
    _tm(() => { shortcutsEl.style.opacity = '1'; shortcutsEl.style.transform = 'translate(-50%, 0)'; }, 1500);
    _tm(() => { shortcutsEl.style.opacity = '0'; shortcutsEl.style.transform = 'translate(-50%, -6px)'; _tm(() => shortcutsEl.remove(), 600); }, 6000);
    
    // ── Init ──
    applyViewBox();
    renderMarkers();
    
    // Load base-geo.svg if provided
    // A route-owned wrapper may reference the shared geography through
    // <image href="...svg">; such a reference stays an opaque raster-like node, so
    // the map theme, label declutter and assistive tech could not reach it.
    // Nested SVG references are therefore flattened into real geometry.
    const nestedBaseGeoCache=new Map();
    function fetchBaseGeoSvg(url){
      if(!nestedBaseGeoCache.has(url)){
        nestedBaseGeoCache.set(url,fetch(url,{signal:baseController.signal}).then(r=>(r&&r.ok)?r.text():null).catch(()=>null));
      }
      return nestedBaseGeoCache.get(url);
    }
    async function inlineNestedBaseGeo(root,baseUrl,depth=0){
      if(!root||depth>3)return;
      for(const image of [...root.querySelectorAll('image')]){
        const href=image.getAttribute('href')||image.getAttribute('xlink:href')||'';
        if(!/\.svg(\?|#|$)/i.test(href))continue;
        let resolved=null;
        try{resolved=new URL(href,new URL(baseUrl,location.href)).href}catch(err){continue}
        const text=await fetchBaseGeoSvg(resolved);
        if(!text)continue;
        const nestedDoc=new DOMParser().parseFromString(text,'image/svg+xml');
        const nestedRoot=nestedDoc.querySelector('svg');
        if(!nestedRoot)continue;
        await inlineNestedBaseGeo(nestedRoot,resolved,depth+1);
        const wrap=document.createElementNS('http://www.w3.org/2000/svg','g');
        wrap.setAttribute('data-inlined-base','1');
        try{wrap.setAttribute('data-inlined-from',new URL(resolved).pathname)}catch(err){}
        while(nestedRoot.firstChild)wrap.appendChild(nestedRoot.firstChild);
        image.replaceWith(wrap);
      }
    }
    let baseReady=Promise.resolve(false);
    if (opts.baseGeoUrl) {
      const controller=baseController=new AbortController();
      const timeout=_tm(()=>controller.abort(),20000);
      baseReady=fetch(opts.baseGeoUrl,{signal:controller.signal}).then(response=>{
        if(!response.ok)throw Error('Atlas SVG '+response.status);
        return response.text();
      }).then(async svgText => {
        const parser = new DOMParser();
        const geoDoc = parser.parseFromString(svgText, 'image/svg+xml');
        const geoRoot = geoDoc.querySelector('svg');
        if(!geoRoot||geoDoc.querySelector('parsererror'))throw Error('Invalid map SVG');
        if (geoRoot) {
          await inlineNestedBaseGeo(geoRoot,opts.baseGeoUrl);
          if(opts.requiredBaseSelector&&!geoRoot.querySelector(opts.requiredBaseSelector))throw Error('Incomplete map SVG');
          if(cleanupComplete)return false;
          // Insert base-geo as first child of SVG (behind paths/markers)
          const baseGeoG = document.createElementNS('http://www.w3.org/2000/svg','g');
          baseGeoG.id = 'me-base-geo';
          baseGeoG.setAttribute('opacity','0.5');
          while (geoRoot.firstChild) baseGeoG.appendChild(geoRoot.firstChild);
          svg.insertBefore(baseGeoG, svg.firstChild);
          const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
          svg.setAttribute('data-reduced-motion',reduceMotion?'1':'0');
          if(reduceMotion&&typeof svg.pauseAnimations==='function'){
            try{svg.pauseAnimations();svg.setAttribute('data-smil-paused','1')}
            catch{svg.setAttribute('data-smil-paused','0')}
          }
        }
        return true;
      }).catch(e=>{
        if(!cleanupComplete)console.warn('Base geo load failed:',e);
        return false;
      }).finally(()=>clearTimeout(timeout));
    }
    renderStories();
    renderStages();

    // Persist the already-resolved state; no delayed reader may override URL intent.
    function saveState() {
      try {
        localStorage.setItem(stateStorageKey,JSON.stringify({place:activePlaceId,story:activeStoryId}));
      } catch(e) {}
    }
    const origOpen = open;
    open = function(id, options) {
      // Only the engine's own tour supplies the legacy boolean true.
      if(touring && options!==true)stopTour();
      origOpen(id,options);
      saveState();
      return (route.places||[]).find(p => p.id === id);
    };
    if(initialPlaceId){
      // A shared link must not open a stale panel above a failed base.
      const showInitial=()=>_tm(()=>open(initialPlaceId),200);
      if(opts.requiredBaseSelector)baseReady.then(ready=>{if(ready&&!cleanupComplete)showInitial()});
      else showInitial();
    }else if(initialState.source!=='default'){
      updateUrl();
      saveState();
    }

    // ── Instance ──
    const instance={
      open,close,setStory,startTour,stopTour,flyTo,resetView,setLayerEnabled,applyMapTheme,
      baseReady,refreshLabels:scheduleLabelDeclutter,
      onTab(listener){_on(container,'atlas:tab',listener)},
      get routeData(){return route},
      get archetype(){return routeArchetype},
      get capabilities(){return [...routeCapabilities]},
      hasCapability,
      get theme(){return activeTheme},
      get layers(){return Object.fromEntries(layerState)},
      destroy(){
        stopTour();
        photoModal.classList.remove('me-photo-modal--open');
        panel.classList.remove('me-panel--open');
        panelBackdrop.classList.remove('me-panel__backdrop--active');
        destroySpecialOverlay(photoOverlayOwner);
        destroySpecialOverlay(panelOverlayOwner);
        destroySpecialOverlay(introOverlayOwner);
        _cleanupAll();
        container.innerHTML='';container.className='';
        container.removeAttribute('data-map-archetype');container.removeAttribute('data-map-capabilities');container.removeAttribute('data-map-coordinate-family');container.removeAttribute('data-map-scale-status');container.removeAttribute('data-map-km-per-unit');
      }
    };
    return instance;
  }

  // ── Public exports ──
  return {
    // v0.2 data layer
    loadRoute,loadJsonResource,mountRoute,bootRoute,readArchaeologyProjection,validateRoute,compareRouteData,normalizeRouteData,collectPhotoHosts,
    ROUTE_CAPABILITY_VALUES,ROUTE_ARCHETYPE_VALUES,normalizeRouteCapabilities,hasRouteCapability,normalizeRouteArchetype,projectRouteCapabilities,
    hasRenderablePoint,getPlaceIndex,getPlaceById,getStageForPlace,getRelatedPlaceIds,getTabContentKey,
    getPanelModel,getPanelSections,getStoryViewport,getStoryState,getPlaceOrder,auditStoryDefinitions,
    parseMapStateFromLocation,resolveInitialMapState,buildMapStateUrl,
    normalizeLayerTokens,getPlaceLayerMembership,getStageLayerMembership,getMapThemePalette,
    getStageColor,getViewScale,clampViewAxis,clientPointToView,hasDistanceScale,distanceKm,formatApproximateDistance,normalizeCoordinateSpace,resolveCoordinateSpace,readCoordinateSpacePayload,
    // v0.3 rendering
    createMap,
    version:'0.63.0',buildDate:'2026-12-31'
  };
})();

if(typeof window!=='undefined')window.MapEngine=MapEngine;
if(typeof module!=='undefined')module.exports=MapEngine;
