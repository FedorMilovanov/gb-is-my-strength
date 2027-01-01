/* One on-demand visible-prose, anchor and native-paint owner. */
export function createRangeRuntime({normalizeText,quotes,annotationKind,annotationColor,gbHighlightPath,gbHighlightKey,MARK_COLORS,cancelScheduledPaint,rememberShareText}) {
  /* W57/Product share one positional identity and one exact DOM resolver.
     Reusing the published visible text avoids blind string-index guesses. */
  const GBReaderAnchors = (() => {
  // Background ink follows the original Range. No wrappers, text edits or scroll listeners.
  const inkBlocks = new Set();
  let inkFrame, inkObserver;
  function paintInk() {
    if (inkFrame || !globalThis.CSS?.highlights?.get || typeof ResizeObserver !== 'function') return;
    inkFrame = requestAnimationFrame(() => {
      inkFrame = 0;
      const blocks = new Map();
      for (const prefix of ['gb-hl-', 'np-w57-marker-']) for (const color of MARK_COLORS) {
        for (const range of CSS.highlights.get(prefix + color) || []) {
          const node = range.commonAncestorContainer;
          const block = (node.nodeType === 1 ? node : node.parentElement)?.closest('p,li,blockquote');
          if (!block?.isConnected) continue;
          if (!blocks.has(block)) blocks.set(block, []);
          blocks.get(block).push({range,color});
        }
      }
      // Separate geometry reads from writes. Keep native highlights for decorated
      // or multi-column blocks, and on any browser without usable line geometry.
      const layers = new Map();
      for (const [block, marks] of blocks) {
        const bounds = block.getBoundingClientRect();
        if (!bounds.width || !bounds.height || block.getClientRects().length !== 1) continue;
        if (!inkBlocks.has(block) && getComputedStyle(block).backgroundImage !== 'none') continue;
        const paths = [];
        for (const {range,color} of marks) {
          const lines = [];
          for (const r of range.getClientRects()) {
            if (r.width < .5 || r.height < 6) continue;
            const prev = lines.at(-1);
            if (prev && Math.abs(prev.top-r.top)<4 && r.left<=prev.right+1 && r.right>=prev.left-1) {
              prev.left = Math.min(prev.left,r.left);
              prev.right = Math.max(prev.right,r.right);
              prev.height = Math.max(prev.height,r.height);
            } else lines.push({left:r.left,right:r.right,top:r.top,height:r.height});
          }
          for (const line of lines) {
            // Round outward. The chisel cuts belong outside the selected glyphs,
            // even for a single letter and at the paragraph's left/right edge.
            const x = Math.max(0, Math.floor(line.left - bounds.left));
            const w = Math.min(bounds.width, Math.ceil(line.right - bounds.left)) - x;
            if (w <= 0) continue;
            const y = Math.floor(line.top - bounds.top + line.height * .19);
            const h = Math.max(4, Math.ceil(line.height * .71));
            const bleed = Math.min(1.5, h * .09, w * .25);
            const nib = Math.min(4, h * .23, w * .25);
            const left = amount => -Math.min(x, bleed + nib * amount);
            const right = amount => w + Math.min(bounds.width - x - w, bleed + nib * amount);
            const bend = (y % 5 - 2 || 1) * Math.min(1, h / 14);
            const dye = {amber:'#edb22b',sage:'#76aa56',blue:'#509dcd',lime:'#a3bc2e',rose:'#cf637e'}[color];
            const stroke = `M${left(0)} 0 Q${w*.4} ${bend*2} ${right(1)} 0
              L${right(.32)} ${h*.2} ${right(.88)} ${h*.14} ${right(.13)} ${h*.49} ${right(.55)} ${h*.42} ${right(0)} ${h}
              Q${w*.6} ${h-bend*2} ${left(1)} ${h}
              L${left(.38)} ${h*.77} ${left(.95)} ${h*.86} ${left(.12)} ${h*.46} ${left(.52)} ${h*.53}Z`;
            paths.push(`<g transform="translate(${x} ${y})" fill="${dye}">
              <path opacity=".29" d="${stroke}"/>
              <path opacity=".12" transform="translate(0 1)" d="${stroke}"/>
              <path fill="none" stroke="${dye}" stroke-width=".7" opacity=".48"
                d="M${left(.6)} ${h+1} Q${w*.4} ${h-bend*2} ${w*.96} ${h+1} M${w*.04} 0 Q${w*.5} ${bend*2} ${right(.6)} -1"/>
              <path opacity=".23" d="M0 2 Q${w*.4} ${bend-2} ${right(.8)} -1 L${w} 1Z
                M${left(.75)} ${h+1} Q${w*.5} ${h-1} ${w} ${h-2} L${w} ${h+1}Z"/>
            </g>`);
          }
        }
        if (!paths.length) continue;
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${bounds.width}" height="${bounds.height}">${paths.join('')}</svg>`;
        layers.set(block, 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")');
      }
      for (const block of inkBlocks) if (!layers.has(block)) {
        inkObserver.unobserve(block);
        inkBlocks.delete(block);
        block.removeAttribute('data-gb-ink');
        block.style.removeProperty('--gb-ink');
      }
      for (const [block, url] of layers) {
        if (!inkBlocks.has(block)) {
          (inkObserver ||= new ResizeObserver(paintInk)).observe(block);
          inkBlocks.add(block);
          block.setAttribute('data-gb-ink','');
        }
        if (block.style.getPropertyValue('--gb-ink') !== url) block.style.setProperty('--gb-ink', url);
      }
    });
  }

    const normalize = normalizeText;
    const pathname = () => location.pathname.replace(/\/+$/, '') || '/';
    const hash = s => { let h=2166136261; for(let i=0;i<s.length;i++){
      h ^= s.charCodeAt(i); h=Math.imul(h,16777619); } return (h>>>0).toString(36); };
  const blocks=(article)=>[...article.querySelectorAll('p,li,blockquote,.manuscript-quote--bilingual')]
    .filter(e=>!e.closest('.np-u-central-overview,.np-u-central-contents,.gill-card,figcaption,.np-u-series-disclosure')&&
      normalize(e.textContent).length>=6);
  function chooseBlock(node,article){
    const el=node?.nodeType===1?node:node?.parentElement;
    const parent=el?.closest('p,li,blockquote,.manuscript-quote--bilingual');
    return parent&&article.contains(parent)?parent:null;
  }
  // Source coordinates refer only to VISIBLE authored prose, not inline
  // glossary popovers hidden inside the published article's DOM.
  function visibleProjection(block, legacy = false){
    const segments=[],cached=new WeakMap(),faces=new WeakMap();
    const bilingual=block.matches('.manuscript-quote--bilingual')?block:null;
    function originalOpen(host){
      if(!faces.has(host))faces.set(host,!!host.querySelector('details.mq-translation-flip[open]'));
      return faces.get(host);
    }
    const ignored=el=>{
      if(!el)return false;
      if(cached.has(el))return cached.get(el);
      // A bilingual quote is one authored block with two mutually exclusive
      // reading faces. Never capture the toggle label or the hidden language
      // as positional prose, even when UA details styles report display:block.
      const host=bilingual||el.closest('.manuscript-quote--bilingual');
      const inactiveFace=host&&(
        !!el.closest('.mq-translation-toggle') ||
        !!el.closest(originalOpen(host)?'.mq-translation-russian':'.mq-translation-original')
      );
      // Single source of truth: whatever the reading projection refuses to
      // read aloud must not be capturable as prose either. Without these the
      // quiz inside details[data-reader-exclude]/[data-no-speech] only stayed
      // out while closed — opened by the reader it became library text.
      let excluded=inactiveFace || el.matches('.gtip,.btip,.tooltip,[hidden],[inert],[aria-hidden="true"],[role="tooltip"],' +
        '[data-pagefind-ignore],[data-reader-exclude],[data-no-speech]') ||
        (legacy&&el.matches('script,style,textarea,input,#gb-hl-panel,#gb-hl-selbar'));
      const parent=el.parentElement;
      // The root and its ancestors must also be visible. Closed native
      // details hide all direct children except their first summary even
      // where computedStyle still reports normal display/visibility.
      if(!excluded&&parent?.matches('details:not([open])'))
        excluded=el!==parent.querySelector(':scope > summary');
      if(!excluded){
        const style=getComputedStyle(el);
        excluded=style.display==='none'||style.visibility==='hidden'||style.visibility==='collapse'||ignored(parent);
      }
      cached.set(el,excluded);return excluded;
    };
    if(ignored(block))return{text:'',segments};
    const walker=document.createTreeWalker(block,NodeFilter.SHOW_TEXT);
    let text='',node;
    while((node=walker.nextNode())){
      if(!node.nodeValue||(legacy&&!node.nodeValue.trim())||ignored(node.parentElement))continue;
      const start=text.length;text+=node.nodeValue;
      segments.push({node,start,end:text.length});
    }
    return{text,segments};
  }
  function projectedOffset(p,container,offset){
    const at=document.createRange();
    try{at.setStart(container,offset);at.collapse(true)}catch(_){return null}
    for(const segment of p.segments){
      if(container===segment.node)return segment.start+offset;
      if(at.comparePoint(segment.node,segment.node.nodeValue.length)<0)continue;
      return segment.start;
    }
    return p.text.length;
  }
  function makeRange(p,start,end){
    if(!Number.isInteger(start)||!Number.isInteger(end)||
       start<0||end<=start||end>p.text.length)return null;
    const from=p.segments.find(s=>s.start<=start&&start<s.end);
    const to=p.segments.find(s=>s.start<end&&end<=s.end);
    if(!from||!to)return null;
    try {
      const r=document.createRange();
      r.setStart(from.node,start-from.start);
      r.setEnd(to.node,end-to.start);
      return r;
    } catch { return null; }
  }
  function contextBlock(range){
    const origin=range.startContainer.nodeType===1?range.startContainer:range.startContainer.parentElement;
    const block=origin?.closest('p,li,blockquote');
    return block?.contains(range.endContainer)?block:null;
  }
  function contextAt(p,start,end,text){
    if(start===null||end===null||start<0||end<=start||end>p.text.length||
       normalize(p.text.slice(start,end))!==normalize(text))return {before:'',after:''};
    return {
      before:p.text.slice(Math.max(0,start-240),start).replace(/\s+/g,' '),
      after:p.text.slice(end,end+240).replace(/\s+/g,' ')
    };
  }
  function selectionContext(selection,text){
    try{
      if(!selection?.rangeCount||selection.isCollapsed)return {before:'',after:''};
      const r=selection.getRangeAt(0),block=contextBlock(r);
      if(block){
        const p=visibleProjection(block);
        return contextAt(p,projectedOffset(p,r.startContainer,r.startOffset),projectedOffset(p,r.endContainer,r.endOffset),text);
      }
    }catch{}
    return {before:'',after:''};
  }
  function capture(article,selectedText){
    const sel=window.getSelection?.();
    if(!sel||sel.isCollapsed||!sel.rangeCount)return null;
    const r=sel.getRangeAt(0).cloneRange(),block=chooseBlock(r.startContainer,article);
    if(!block||chooseBlock(r.endContainer,article)!==block)return null;
    const visual=r.getBoundingClientRect();
    if(visual.width<2||visual.height<2||visual.bottom<0||visual.top>innerHeight||
       !block.getClientRects().length||block.closest('[hidden],[inert],[aria-hidden="true"]'))
      return null;
    const p=visibleProjection(block),start=projectedOffset(p,r.startContainer,r.startOffset),
      end=projectedOffset(p,r.endContainer,r.endOffset);
    if(start===null||end===null||end<=start)return null;
    const text=p.text.slice(start,end);
    if(normalize(text).length<6||text.length>3000)return null;
    const list=blocks(article),index=list.indexOf(block);
    if(index<0)return null;
    const anchor={
      projection:'reader-visible-v1',blockId:block.id||'',blockIndex:index,start,end,
      exact:text,prefix:p.text.slice(Math.max(0,start-64),start),
      suffix:p.text.slice(end,end+64),
      blockHash:hash(normalize(p.text)),
      fingerprint:hash(pathname()+'|'+index+'|'+start+':'+end+'|'+text)
    };
    const context=selectedText!==undefined&&contextBlock(r)===block?contextAt(p,start,end,selectedText):undefined;
    return{text,anchor,range:r,rect:visual,...(context?{context}:{})};
  }
  function resolution(article){
    let list;
    const projected=new WeakMap();
    const projection=block=>{let p=projected.get(block);if(!p){p=visibleProjection(block);projected.set(block,p)}return p};
    return function resolveAnchor(anchor){
    if(!anchor||typeof anchor.exact!=='string'||!anchor.exact)return null;
    list ||= blocks(article);
    // Legacy annotations are preserved exactly. If old coordinates included
    // hidden glossary prose, do NOT guess a new author or passage.
    const surroundingMatches=(raw,start,end)=>{
      const prefix=String(anchor.prefix||'').slice(-24),suffix=String(anchor.suffix||'').slice(0,24);
      if(!prefix&&!suffix)return false;
      if(prefix&&!raw.slice(Math.max(0,start-prefix.length),start).endsWith(prefix))return false;
      if(suffix&&!raw.slice(end,end+suffix.length).startsWith(suffix))return false;
      return true;
    };
    const probe=(block,start=anchor.start,end=anchor.end)=>{
      if(!block)return null;
      const p=projection(block),raw=p.text;
      if(raw.slice(start,end)!==anchor.exact)return null;
      const sameBlock=anchor.blockHash&&hash(normalize(raw))===anchor.blockHash;
      if(!sameBlock&&!surroundingMatches(raw,start,end))return null;
      return makeRange(p,start,end);
    };
    const preferred=anchor.blockId?
      article.querySelector('#'+CSS.escape(anchor.blockId)):list[anchor.blockIndex];
    const stablePreferred=!!anchor.blockId&&preferred&&list.includes(preferred);
    if(stablePreferred){
      const found=probe(preferred);if(found)return found;
    }
    // If the source block still has its authored ID, never let a matching
    // phrase in some other block steal its annotation. Search only inside that
    // identified block (for a safe in-block relocation); a failed result stays
    // orphaned instead of jumping to a coincidental paragraph.
    const searchBlocks=stablePreferred?[preferred]:list;
    const candidates=[];
    for(const block of searchBlocks){
      const p=projection(block),raw=p.text;
      const sameBlock=anchor.blockHash&&hash(normalize(raw))===anchor.blockHash;
      // Without a stable block ID, cross-block relocation is safe only when
      // the complete original block fingerprint and local context both agree.
      if(!stablePreferred&&!sameBlock)continue;
      // A complete unchanged block has no surrounding context by definition.
      // Exact full text and its block hash are sufficient only if this
      // occurrence is unique across the eligible source blocks.
      if(sameBlock&&anchor.start===0&&anchor.end===anchor.exact.length&&
         !anchor.prefix&&!anchor.suffix&&raw===anchor.exact){
        const range=makeRange(p,0,raw.length);
        if(range)candidates.push(range);
        continue;
      }
      let at=0;
      while((at=raw.indexOf(anchor.exact,at))!==-1){
        if(surroundingMatches(raw,at,at+anchor.exact.length)){
          const range=makeRange(p,at,at+anchor.exact.length);
          if(range)candidates.push(range);
        }
        at++;
      }
    }
    const distinct=candidates.filter((r,i)=>!candidates.slice(0,i).some(other=>sameRange(r,other)));
    return distinct.length===1?distinct[0]:null;
    };
  }
  function resolve(article,anchor){return resolution(article)(anchor)}
    function sameRange(a,b) {
      if(!a||!b)return false;
      try { return a.compareBoundaryPoints(Range.START_TO_START,b)===0
        && a.compareBoundaryPoints(Range.END_TO_END,b)===0; }
      catch(_) {return false;}
    }
    return Object.freeze({blocks,visibleProjection,makeRange,capture,resolve,resolution,sameRange,selectionContext,paintInk});
  })();

  /* Цветные пометы: одно хранилище (gb-highlights-v1), один владелец.
     Запись — обычная цитата плюс kind:'marker' и color. Рисуем через
     CSS Custom Highlight API: текст статьи не оборачивается в <mark>, разметка
     не мутируется, поэтому аннотации не ломают якоря, озвучку и поиск.
     Если браузер не поддерживает ::highlight() — помета всё равно сохраняется
     и видна в библиотеке, просто не подсвечивается в тексте. */
  // Legacy records use the same visible prose as positional anchors, but
  // retain their original whitespace-only-node exclusion and text search.
  function textIndex(scope) {
    return GBReaderAnchors.visibleProjection(scope,true);
  }

  const REGEXP_SPECIAL = /[.*+?^${}()|[\]\\]/g;
  function tolerantPattern(value) {
    const chunks = normalizeText(value).split(' ').filter(Boolean).map((chunk) => chunk.replace(REGEXP_SPECIAL, '\\$&'));
    return chunks.length ? chunks.join('\\s*') : '';
  }

  function locateIn(index, text, before = '', after = '') {
    const pattern = tolerantPattern(text);
    if (!pattern) return null;
    let match = null;
    try {
      const prefix=tolerantPattern(before),suffix=tolerantPattern(after);
      const expression = new RegExp('(' + (prefix?prefix+'\\s*':'') + ')(' + pattern + ')' + (suffix?'\\s*'+suffix:''), 'ig');
      match = expression.exec(index.text);
      if (match) {
        // Non-overlapping RegExp iteration misses a second occurrence that
        // begins inside the first match. Such a legacy anchor is ambiguous.
        expression.lastIndex=match.index+1;
        if(expression.exec(index.text))return null;
      }
    }
    catch { return null; }
    if (!match) return null;
    const start=match.index+match[1].length;
    return GBReaderAnchors.makeRange(index,start,start+match[2].length);
  }

  function locate(index, item) {
    const needle = normalizeText(item && item.text);
    if (!needle || needle.length < 3) return null;
    const before = normalizeText(item.before);
    const after = normalizeText(item.after);
    /* Сначала пробуем привязку по контексту — так одна и та же фраза,
       выделенная в двух разных абзацах, попадает каждая на своё место. */
    return locateIn(index, needle, before, after);
  }

  function paintMarks() {
    cancelScheduledPaint();
    if (!window.CSS || !CSS.highlights) return { supported: false, painted: 0, placed: new Set() };
    const scope = document.querySelector('article.article-body') || document.querySelector('article') || document.querySelector('main');
    if (!scope) {
      for (const color of MARK_COLORS) {
        CSS.highlights.delete('gb-hl-' + color);
        if (CSS.highlights.has?.('gb-hl-underline-' + color)) CSS.highlights.delete('gb-hl-underline-' + color);
      }
      GBReaderAnchors.paintInk?.();
      return { supported: true, painted: 0, placed: new Set() };
    }
    let index = null, resolve;
    const groups = new Map();
    const placed = new Set();
    const desktopW57 = document.body?.classList.contains('np-w57-ready')
      && !!document.querySelector('#npUResearch .np-u-right-scroll')
      && matchMedia('(min-width:1121px)').matches;
    let painted = 0;
    const here = gbHighlightPath({url: location.href});
    for (const item of quotes()) {
      if (gbHighlightPath(item) !== here) continue;
      const annotated = item?.annotation?.version === 1;
      if (annotated && desktopW57) continue;
      const kind = typeof annotationKind === 'function' ? annotationKind(item) : item.annotation?.kind || item.kind;
      if (kind === 'quote') continue;
      const color = typeof annotationColor === 'function' ? annotationColor(item) : String(item.annotation?.color || item.color || '');
      if (!MARK_COLORS.includes(color)) continue;
      const range = annotated
        ? (resolve ||= GBReaderAnchors.resolution(scope))(item.annotation.anchor) : locate(index ||= textIndex(scope), item);
      if (!range) continue;
      const key = kind === 'underline' ? 'underline-' + color : color;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(range);
      placed.add(gbHighlightKey(item));
      painted++;
    }
    for (const color of MARK_COLORS) for (const key of [color, 'underline-' + color]) {
      const name = 'gb-hl-' + key;
      if (groups.has(key)) CSS.highlights.set(name, new Highlight(...groups.get(key)));
      else if (key === color || CSS.highlights.has?.(name)) CSS.highlights.delete(name);
    }
    GBReaderAnchors.paintInk?.();
    return { supported: true, painted, placed };
  }


  function rememberSelection() {
    const selected=rememberShareText();
    if(!selected)return null;
    const {selection,text}=selected;
    let anchor = '';
    try {
      const root = document.querySelector('article,main,[data-pagefind-body]') || document.body;
      for (let e = selection.getRangeAt(0).commonAncestorContainer; e && e !== root.parentElement; e = e.parentElement) {
        if (e.nodeType === 1 && e.id) { anchor = e.id; break; }
      }
    } catch {}
    const article = document.querySelector('article.article-body') || document.querySelector('article');
    const positional = article && GBReaderAnchors.capture(article,text);
    const {before,after}=positional?.context || GBReaderAnchors.selectionContext(selection,text);
    return { text, anchor, url: location.href, before, after,
      positionalAnchor: positional && normalizeText(positional.text) === text ? positional.anchor : null };
  }
  function selection() {
    return rememberSelection() || { text: '', anchor: '', url: '' };
  }
  function currentTitle() { return normalizeText(document.title.replace(/\s*[·—|].*$/, '')) || 'Статья'; }
  function uid(prefix) { return prefix + Date.now() + Math.random().toString(36).slice(2, 7); }
  return Object.freeze({GBReaderAnchors, textIndex, locate, paintMarks, rememberSelection, selection, currentTitle, uid});
}
