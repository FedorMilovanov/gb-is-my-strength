export {};
type LocalTranslator = {
  translate(text: string): Promise<string>;
  destroy(): void;
};
const pair = {sourceLanguage:'en',targetLanguage:'ru'};
const engine = (globalThis as typeof globalThis & {Translator?:{
  availability(pair: object): Promise<string>;
  create(options: object): Promise<LocalTranslator>;
}}).Translator;

type Part = {start:number; end:number; url:string};
function timestamp(s:string) { const [h,m,n]=s.split(':').map(Number); return 3600*h+60*m+n; }
async function captionIndex(src:string, signal:AbortSignal) {
  // Read only the published English track of this exact sermon. Signed
  // segment URLs are intentionally not stored in the repository or cache.
  async function get(url:string){
    const u=new URL(url);
    if(u.origin!=='https://mall-video-cloud.sermonaudio.com' && u.href!==src) throw Error('Unsupported caption origin');
    const r=await fetch(u,{signal,credentials:'omit',referrerPolicy:'no-referrer'});
    if(!r.ok) throw Error('No captions');
    return r.text();
  }
  const master=await get(src);
  const line=master.split('\n').find(l=>l.includes('TYPE=SUBTITLES') && /LANGUAGE="en(g)?"/.test(l));
  const index=line?.match(/URI="([^"]+)"/)?.[1];
  if(!index)throw Error('English captions unavailable');
  const playlist=new URL(index,src).href;
  const parts:Part[]=[];
  let start=0, duration=0;
  for (const raw of (await get(playlist)).split(/\r?\n/)){
    const row=raw.trim();
    if(row.startsWith('#EXTINF:')) duration=parseFloat(row.slice(8));
    if(!row || row[0]==='#')continue;
    if(!Number.isFinite(duration) || duration<=0)throw Error('Invalid segment');
    parts.push({start,end:start+duration,url:new URL(row,playlist).href});
    start+=duration;
    duration=0;
  }
  if(!parts.length) throw Error('Empty captions');
  return {parts,get};
}

// Translate a small rolling window on this device. A seek invalidates pending
// work, and only successfully translated intervals enter the session track.
async function autoCaptions(src:string, translator:LocalTranslator, video:HTMLVideoElement,
    track:TextTrack, reviewed:Caption[], signal:AbortSignal, report:(text:string)=>void) {
  const {parts,get}=await captionIndex(src,signal);
  const completed=new Set<number>(), seen=new Set<number>();
  const begin=reviewed[0][0], finish=reviewed[reviewed.length-1][1];
  let pending=false, generation=0, retryAt=0;
  async function fill() {
    if(pending || signal.aborted || Date.now()<retryAt)return;
    const token=generation;
    pending=true;
    try {
      const now=video.currentTime;
      const selection=parts.filter(p=>p.end>=now-12 && p.start<now+45 && !completed.has(p.start));
      for(const part of selection) {
        if(signal.aborted || token!==generation)return;
        const text=await get(part.url);
        for(const entry of text.split(/\r?\n\r?\n/)) {
          const cue=entry.match(/(\d\d:\d\d:\d\d\.\d+) --> (\d\d:\d\d:\d\d\.\d+).*?\n([\s\S]*)/);
          if(!cue)continue;
          const a=timestamp(cue[1]), b=timestamp(cue[2]);
          if(b<=a || seen.has(a) || (a<finish && b>begin))continue;
          const input=cue[3].replace(/<[^>]*>/g,'').replace(/\s+/g,' ').trim();
          if(!input)continue;
          if(signal.aborted || token!==generation)return;
          const text=(await translator.translate(input)).trim();
          if(signal.aborted || token!==generation)return;
          if(text)track.addCue(new VTTCue(a,b,text));
          seen.add(a);
        }
        completed.add(part.start);
      }
      report('');
    } catch {
      if(!signal.aborted){report('Не удалось получить часть субтитров. Повторяем загрузку…');retryAt=Date.now()+7000;}
    } finally {
      pending=false;
      if(token!==generation && !signal.aborted && !video.seeking) void fill();
    }
  }
  video.addEventListener('seeking',()=>{ generation++; retryAt=0; },{signal});
  video.addEventListener('seeked',fill,{signal});
  video.addEventListener('timeupdate',fill,{signal});
  await fill();
}

// Excerpts and full sermons share the same playback owner. Never estimate an
// iframe's clock. Clip captions are native timed cues on the video element.
type Caption = [number, number, string, string?];

// Both reviewed cues and browser translations are plain text. The optional
// emphasis names an exact substring, never HTML supplied by a provider.
function renderCaption(overlay: HTMLElement, text: string, focus?: string) {
  if (overlay.textContent === text) return;
  overlay.replaceChildren();
  if (!text) return;
  const line = document.createElement('span');
  const at = focus ? text.indexOf(focus) : -1;
  if (focus && at >= 0) {
    const accent = document.createElement('em');
    accent.textContent = focus;
    line.append(text.slice(0, at), accent, text.slice(at + focus.length));
  } else {
    line.textContent = text;
  }
  overlay.append(line);
}
let closeActive: (() => void) | undefined;

for (const host of document.querySelectorAll<HTMLElement>('.news-recording')) {
  const full = host.querySelector<HTMLButtonElement>('[data-full]')!;
  const clip = host.querySelector<HTMLButtonElement>('[data-clip]')!;
  const auto = host.querySelector<HTMLButtonElement>('[data-auto]')!;
  if(engine && document.createElement('video').canPlayType('application/vnd.apple.mpegurl')){
    engine.availability(pair).then(mode=>{
      if (['available','downloadable','downloading'].includes(mode)) auto.parentElement!.hidden=false;
    }).catch(()=>{});
  }
  const stage = host.querySelector<HTMLElement>('.recording-screen')!;
  const privacy = host.querySelector('small')!;
  const frame = host.querySelector<HTMLTemplateElement>('[data-iframe]')!;
  const film = host.querySelector<HTMLTemplateElement>('[data-film]')!;
  const cues: Caption[] = JSON.parse(clip.dataset.clip!);
  const jumps = Array.from(host.querySelectorAll<HTMLButtonElement>('[data-cue]'));
  let returnTo: HTMLButtonElement | undefined;
  let seekClip: ((time: number) => void) | undefined;
  let active: HTMLButtonElement | undefined;
  let dispose: (() => void) | undefined;

  function close() {
    dispose?.();
    dispose = undefined;
    seekClip = undefined;
    returnTo = undefined;
    stage.replaceChildren();
    stage.hidden = true;
    if (active) active.setAttribute('aria-expanded', 'false');
    privacy.hidden = false;
    active = undefined;
    closeActive = undefined;
  }

  function playClip(automatic: boolean, initial = cues[0][0]) {
    const from = automatic ? 0 : cues[0][0];
    let to = automatic ? 0 : cues[cues.length-1][1];
    stage.append(film.content.cloneNode(true));
    const video = stage.querySelector('video')!;
    const toggle = stage.querySelector<HTMLButtonElement>('[data-toggle]')!;
    const timeline = stage.querySelector<HTMLInputElement>('input')!;
    const clock = stage.querySelector('output')!;
    const status = stage.querySelector<HTMLElement>('[role=status]')!;
    const cc = stage.querySelector<HTMLButtonElement>('[data-cc]')!;
    const audio = stage.querySelector<HTMLButtonElement>('[data-sound]')!;
    const wide = stage.querySelector<HTMLButtonElement>('[data-wide]')!;
    const controller = new AbortController();
    const opts = {signal:controller.signal};
    const overlay = stage.querySelector<HTMLElement>('.clip-caption')!;
    const notice = stage.querySelector<HTMLElement>('.clip-notice')!;
    let translator: LocalTranslator | undefined;
    let frameId = 0;
    let lastSync=0;
    let ended = false;
    const fmt = (n: number) => Math.floor(n / 60) + ':' + String(Math.floor(n % 60)).padStart(2, '0');
    timeline.disabled = true;
    timeline.max = String(to - from);
    const track = video.addTextTrack('subtitles', 'Русский', 'ru');
    const disableExternal=(candidate:TextTrack)=>{
      if(candidate!==track && ['subtitles','captions'].includes(candidate.kind))candidate.mode='disabled';
    };
    Array.from(video.textTracks).forEach(disableExternal);
    video.textTracks.addEventListener('addtrack', e=>{if(e.track)disableExternal(e.track as TextTrack);},opts);
    for (const [start, end, text] of cues) track.addCue(new VTTCue(start, end, text));
    track.mode='hidden';
    let highlighted: HTMLButtonElement | undefined;
    function highlight(next?: HTMLButtonElement) {
      if (next === highlighted) return;
      highlighted?.removeAttribute('aria-current');
      highlighted = next;
      highlighted?.setAttribute('aria-current', 'time');
    }
    function paint() {
      const now = video.currentTime;
      // Native HLS may leave activeCues stale after a seek. Resolve the
      // reviewed subtitle and its transcript row from the same media time.
      const index = cues.findIndex(([a,b]) => a <= now && now < b);
      highlight(jumps[index]);
      const inExcerpt = now >= cues[0][0] && now < cues[cues.length-1][1];
      const generated = automatic && !inExcerpt ? track.activeCues?.[0] as VTTCue | undefined : undefined;
      const line = cues[index]?.[2] ?? generated?.text ?? '';
      const text = track.mode === 'hidden' ? line : '';
      renderCaption(overlay, text, cues[index]?.[3]);
    }
    track.addEventListener('cuechange',paint,opts);
    cc.onclick = () => {
      track.mode = track.mode === 'hidden' ? 'disabled' : 'hidden';
      cc.setAttribute('aria-pressed',String(track.mode === 'hidden'));
      paint();
    };
    audio.onclick = () => { video.muted = !video.muted; };
    video.addEventListener('volumechange', () => {
      audio.setAttribute('aria-pressed',String(!video.muted));
      audio.setAttribute('aria-label',video.muted ? 'Включить звук' : 'Выключить звук');
    },opts);
    if (!stage.requestFullscreen) wide.hidden = true;
    wide.onclick = () => {
      const current = document.fullscreenElement === stage;
      (current ? document.exitFullscreen() : stage.requestFullscreen()).catch(() => { wide.hidden = true; });
    };
    document.addEventListener('fullscreenchange', () => {
      wide.setAttribute('aria-label',document.fullscreenElement === stage ? 'Выйти из полноэкранного режима' : 'На весь экран');
    },opts);
    function state() {
      toggle.setAttribute('aria-label',ended ? 'Сначала' : video.paused ? 'Воспроизвести' : 'Пауза');
      toggle.setAttribute('data-playing',String(!video.paused));
    }
    function sync() {
      const seconds = Math.max(0, Math.min(to-from, video.currentTime-from));
      if (to && video.currentTime >= to && !ended) {
        video.pause();
        ended = true;
        if(!automatic)video.currentTime = to - .06;
        state();
      }
      const elapsed = ended ? Math.round(to-from) : seconds;
      paint();
      timeline.value = String(elapsed);
      clock.value = fmt(elapsed)+' / '+fmt(Math.round(to-from));
      timeline.setAttribute('aria-valuetext',clock.value);
    }
    function render() {
      if (performance.now()-lastSync > 140 || (!automatic && video.currentTime >= to)) {lastSync=performance.now();sync();}
      if (!video.paused && !controller.signal.aborted) frameId=requestAnimationFrame(render);
    }
    function start() {
      if (ended || (video.readyState >= 1 && (video.currentTime < from || (to && video.currentTime >= to)))) video.currentTime=from;
      ended=false;
      video.play().catch(() => { if (!controller.signal.aborted) state(); });
    }
    function togglePlay() { if (video.paused) start(); else video.pause(); }
    toggle.onclick=togglePlay;
    video.onclick=togglePlay;
    // A native HLS rendition switch can finish a seek at the previous
    // segment boundary. Retry that explicit user selection once, never
    // advance the subtitles independently of the actual decoder clock.
    let requested: number | undefined = automatic ? undefined : initial;
    if (!automatic) seekClip = time => {
      ended = false;
      requested = time;
      video.currentTime = time;
      start();
    };
    timeline.oninput=() => {
      ended=false;
      requested=from+Number(timeline.value);
      video.currentTime=requested;
      state();
    };
    video.addEventListener('play', () => {state(); cancelAnimationFrame(frameId);render();},opts);
    video.addEventListener('pause', () => {cancelAnimationFrame(frameId);state();},opts);
    video.addEventListener('timeupdate',sync,opts);
    video.addEventListener('seeked',()=>{
      if(video.seeking)return;
      const target=requested;
      requested=undefined;
      if(target!==undefined && Math.abs(video.currentTime-target)>1 && target<to){
        video.currentTime=target;
        return;
      }
      sync();
    },opts);
    video.addEventListener('loadedmetadata', () => {
      if(automatic && Number.isFinite(video.duration)){
        to=video.duration;
        timeline.max=String(to);
      }
      if (!automatic) {
        const target = requested ?? from;
        if (Math.abs(video.currentTime - target) > .05) video.currentTime = target;
      }
    },opts);
    video.addEventListener('playing', () => { timeline.disabled=false; status.textContent=''; },opts);
    video.addEventListener('waiting', () => { status.textContent='Загрузка…'; },opts);
    video.addEventListener('canplay', () => { timeline.disabled=false; status.textContent=''; },opts);
    video.addEventListener('error', () => {
      seekClip = undefined;
      highlight();
      host.querySelector('details')!.open = true;
      status.textContent='Видео недоступно. Ниже есть русский текст. Полную запись можно открыть на SermonAudio.';
      // A stalled provider must not strand keyboard users on the document
      // body when we remove the focused playback controls.
      const controls = stage.querySelector<HTMLElement>('.clip-controls')!;
      if (controls.contains(document.activeElement)) {
        status.tabIndex = -1;
        status.focus({preventScroll:true});
      }
      controls.hidden=true;
    },opts);
    dispose=() => {
      controller.abort();
      highlight();
      cancelAnimationFrame(frameId);
      translator?.destroy();
      video.pause();
      video.removeAttribute('src');
      video.load();
    };
    state();
    sync();
    const src=clip.dataset.media!;
    if(!automatic){
      video.src=src+'#t='+initial;
      start();
      return;
    }
    const report=(message:string)=>{
      notice.textContent=message || 'Автоперевод · Браузер может искажать смысл, в том числе в цитатах из Писания.';
    };
    report('');
    const controls=stage.querySelector<HTMLElement>('.clip-controls')!;
    controls.hidden=true;
    status.textContent='Подготовка перевода в браузере…';
    const wait=window.setTimeout(()=>{
      if(!translator)status.textContent='Браузер ещё готовит перевод. Можно закрыть это окно и посмотреть отрывок с готовыми субтитрами.';
    },15000);
    controller.signal.addEventListener('abort',()=>clearTimeout(wait),{once:true});
    engine!.create({...pair,signal:controller.signal}).then(async model=>{
      clearTimeout(wait);
      if(controller.signal.aborted){model.destroy();return;}
      translator=model;
      status.textContent='Перевод первых реплик…';
      await autoCaptions(src,model,video,track,cues,controller.signal,report);
      if(controller.signal.aborted)return;
      video.src=src;
      status.textContent='';
      controls.hidden=false;
      start();
    }).catch(()=>{
      clearTimeout(wait);
      if(!controller.signal.aborted)status.textContent='Автоперевод недоступен. Выберите отрывок с готовыми субтитрами или полную запись на английском.';
    });
  }

  function open(btn: HTMLButtonElement, initial?: number) {
    closeActive?.();
    active=btn;
    closeActive=close;
    btn.setAttribute('aria-expanded','true');
    privacy.hidden=true;
    stage.hidden=false;
    if (btn===full) stage.append(frame.content.cloneNode(true));
    else playClip(btn===auto, initial);
  }
  function showStage() {
    const rect=stage.getBoundingClientRect();
    if (rect.bottom > innerHeight - 80 || rect.top < 80)
      stage.scrollIntoView({block:'center',behavior:'instant'});
  }
  for (const btn of [clip,full,auto]) {
    btn.hidden=false;
    btn.addEventListener('click', () => {
      if (active===btn) { close(); return; }
      open(btn);
      showStage();
    });
  }
  for (const jump of jumps) {
    const [time] = cues[Number(jump.dataset.cue)];
    jump.disabled = false;
    jump.addEventListener('click', () => {
      if (active===clip && seekClip) seekClip(time);
      else open(clip, time);
      returnTo = jump;
      showStage();
      stage.querySelector<HTMLButtonElement>('[data-toggle]')?.focus({preventScroll:true});
    });
  }
  host.addEventListener('keydown', ev => {
    if (ev.key!=='Escape' || !active || document.fullscreenElement) return;
    const back=returnTo?.closest('details[open]') ? returnTo : active;
    close();
    back.focus();
    if (back.hasAttribute('data-cue')) back.scrollIntoView({block:'center',behavior:'instant'});
  });
  privacy.hidden=false;
}
window.addEventListener('pagehide', () => closeActive?.());
