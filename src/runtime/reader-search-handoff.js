/* W121/W123: source-word handoff for the canonical Pagefind command palette.
   Search remains owned by js/search.js. Exact literal hits focus their prose;
   unresolved morphology gets an honest, validated article-level fallback.
   No second modal, parser or index. */
const KEY='gb-reader-pagefind-hit-v1';
const norm=value=>String(value||'').toLocaleLowerCase('ru').replaceAll('ё','е');
// The body region of a destination page, decided by evidence rather than by one
// guessed tag name. The old expression knew only `article`, so it returned null
// on every hub page (nagornaya/*, biografii, hard-texts, karty, journal……)
// whose prose lives in <main>. It also returned null for pages that mark
// <body>, and it picked the hidden 9-word `.sr-only` projection on kod-da-vinchi.
// Every candidate here is marked by Pagefind itself, so the region we search is
// exactly the region that was indexed — no second notion of "article body".
const MIN_REGION_CHARS=200;
function visibleChain(el){
 for(let node=el;node&&node.nodeType===1;node=node.parentElement){
  if(node.hidden||node.getAttribute('aria-hidden')==='true')return false;
 }
 return true;
}
// Chrome gives `clip:rect(0 0 0 0)` boxes a 1x1 rect, so rect emptiness cannot
// identify a screen-reader projection. Its geometry can: a real prose region
// spans most of the viewport, a clipped one never does.
function projectedWidth(el){
 try{
  const rect=el.getBoundingClientRect();
  const width=Number.isFinite(rect.width)?rect.width:0;
  return width>=Math.min(320,window.innerWidth||320)/2;
 }catch(_){return false;}
}
function regionText(el){
 try{return String(el.textContent||'').replace(/\s+/g,' ').trim();}catch(_){return '';}
}
function mayHoldProse(el){
 let marked=[];
 try{marked=Array.prototype.slice.call(document.querySelectorAll('[data-pagefind-body]'));}catch(_){}
 const mains=Array.prototype.slice.call(document.getElementsByTagName('main'));
 // The anchor must be a main that can actually hold prose. Choosing it before
 // the visibility filters let a 1x1 `h1.sr-only[data-pagefind-body]` (karty/*)
 // become the anchor, which then rejected every real visible region inside
 // <main> — the opposite of what this function is for.
 const usable=mains.filter(node=>visibleChain(node)&&projectedWidth(node)&&regionText(node).length>=MIN_REGION_CHARS);
 const main=usable.find(node=>node.hasAttribute&&node.hasAttribute('data-pagefind-body'))
   ||usable.find(node=>marked.some(el=>el!==node&&node.contains(el)))
   ||usable[0]||null;
 // `contains` must hold in EITHER direction. A body-level Pagefind root
 // (diotrefy: <body data-pagefind-body>) contains <main>; an article-level root
 // (<article class="article-body" data-pagefind-body>) sits INSIDE <main>. Testing
 // only el.contains(main) accepted the first shape and silently rejected the
 // second — every ordinary article — which then failed the handoff with
 // article-root-not-found. Unrelated regions are still excluded: neither
 // direction can hold between two disjoint subtrees.
 if(el!==main&&main&&!el.contains(main)&&!main.contains(el))return false;
 if(!visibleChain(el)||!projectedWidth(el))return false;
 return regionText(el).length>=MIN_REGION_CHARS;
}
function targetArticle(){
 let marked=[];
 try{marked=Array.prototype.slice.call(document.querySelectorAll('[data-pagefind-body]'));}catch(_){}
 const clean=marked.filter(mayHoldProse);
 const tagged=clean.filter(node=>node.tagName==='MAIN'||node.tagName==='ARTICLE');
 if(tagged.length)return tagged[0];
 if(clean.length){
  // An untagged region is still the indexed one, but when the page has a
  // <main> the prose lives inside it. Descending to <main> keeps the whole
  // article reachable on pages that mark <body> (diotrefy) while still
  // admitting hub pages with no <main> at all (journal).
  const mains=Array.prototype.slice.call(document.getElementsByTagName('main'));
  const host=mains.find(node=>clean.some(el=>el===node||el.contains(node)||node.contains(el)));
  if(host&&regionText(host).length>=MIN_REGION_CHARS)return host;
  return clean[0];
 }
 // Some routes deliberately hide their only prose region: maps ship a static
 // text projection as an .sr-only block that becomes visible for screen readers
 // and for print, while the map stage stays on screen (MapRuntimeFallback). The
 // indexed region is therefore correct and must not be replaced by <main> — the
 // map stage is an interaction surface, not readable prose. There is no landing
 // target here, and the honest 'article-root-not-found' signal is kept rather
 // than inventing a destination.
 return null;
}
// The canonical palette passes the actual activated result, never a preview
// link inferred from hover, focus, or an independently updated result list.
function prepare(href,rawQuery,options={}){
 clearHandoff();
 // Scripture index fragments are already authoritative occurrence anchors.
 // Do not replace them with a literal-query handoff or its fallback.
 if(options.exactScripture)return href;
 if(typeof href!=='string'||!href.trim()||href==='#')return href;
 let target;
 try{target=new URL(href,location.href);}catch(_){return href;}
 if(target.origin!==location.origin||!/^https?:$/.test(target.protocol))return href;
 const query=String(rawQuery||'').trim();
 if(query.length<2||query.length>120)return href;
 const params=new URLSearchParams(location.search);
 const pilot=params.get('reader-pilot')==='1';
 const paper=params.get('paper'),panel=params.get('panel');
 if(pilot&&/^(?:\/articles\/|\/baptisty-rossii\/|\/biografii\/)/.test(target.pathname)){
  target.searchParams.set('reader-pilot','1');
  if(paper==='space'||paper==='book')target.searchParams.set('paper',paper);
  if(panel==='open'||panel==='closed')target.searchParams.set('panel',panel);
 }
 try{sessionStorage.setItem(KEY,JSON.stringify({query,path:target.pathname,
  timestamp:Date.now(),pilot,paper,panel}));}catch(_){}
 return target.href;
}
function clearHandoff(){try{sessionStorage.removeItem(KEY)}catch(_){}}
function locate(query){
 const article=targetArticle();if(!article)return false;
 const needle=norm(query.trim());if(needle.length<2||needle.length>120)return false;
 for(const block of article.querySelectorAll('p,li,blockquote')){
  // `.summary-card` ("Коротко") is a collapsed disclosure managed by
  // GBSummaryDisclosure, which runs after this module and moves the list into an
  // inert panel. Focusing a thesis there handed the reader a scroll then stole
  // focus and selection back to <body> (measured on 53 article routes).
  if(block.closest('nav,aside,footer,.related-articles,.faq-accordion,#gbAnalyticsStudy,.summary-card,[data-summary-card]'))continue;
  if(!block.getClientRects().length)continue;
  const walker=document.createTreeWalker(block,NodeFilter.SHOW_TEXT);
  const segments=[];let value='',node;
  while((node=walker.nextNode())){
   const parent=node.parentElement;
   if(!parent||parent.closest('.gtip,.btip,.tooltip,script,style,[hidden],[inert],[aria-hidden="true"],[data-reader-exclude]'))continue;
   if(getComputedStyle(parent).display==='none'||getComputedStyle(parent).visibility==='hidden')continue;
   const text=node.nodeValue||'';if(!text)continue;
   const start=value.length;value+=text;
   segments.push({node,start,end:value.length});
  }
  const at=norm(value).indexOf(needle);if(at<0)continue;
  const from=segments.find(s=>s.start<=at&&at<s.end);
  const to=segments.find(s=>s.start<at+needle.length&&at+needle.length<=s.end);
  if(!from||!to)continue;
  const range=document.createRange();range.setStart(from.node,at-from.start);range.setEnd(to.node,at+needle.length-to.start);
  block.scrollIntoView({block:'center',behavior:'auto'});
  if(!block.hasAttribute('tabindex')){
   block.setAttribute('tabindex','-1');
   block.addEventListener('blur',()=>block.removeAttribute('tabindex'),{once:true});
  }
  block.focus({preventScroll:true});
  const selection=window.getSelection();
  if(selection){selection.removeAllRanges();selection.addRange(range);}
  return true;
 }
 return false;
}
function focusArticleFallback(article){
 const root=article?.closest('main')||article;
 // A hub page can mark only its content wrapper, leaving the page heading in a
 // hero *above* that region (biografii, hard-texts, pastor-series all do this).
 // Requiring the heading to be inside the region made the fallback fail and the
 // reader landed at scrollY 0 with nothing focused. The page heading is unique
 // and visible, so the document is the correct search scope; if it is genuinely
 // outside every region there is simply nothing to focus.
 const heading=article?.querySelector('h1')||root?.querySelector('h1')||document.querySelector('h1');
 if(!(heading instanceof HTMLElement)||!heading.getClientRects().length)return false;
 if(!heading.hasAttribute('tabindex')){
  heading.setAttribute('tabindex','-1');
  heading.addEventListener('blur',()=>heading.removeAttribute('tabindex'),{once:true});
 }
 heading.scrollIntoView({block:'start',behavior:'auto'});
 window.getSelection()?.removeAllRanges();
 heading.focus({preventScroll:true});
 return document.activeElement===heading;
}
function fallback(entry,reason,article){
 clearHandoff();
 let fallbackFocused=false;
 if(reason==='literal-occurrence-not-found'){
  // Pagefind may attach a heading fragment to an excerpt. Morphology is not
  // evidence for that exact location. But an authored anchor that really exists
  // on the page (the exact-scripture index ships validated fragments) IS
  // evidence: never clear it and never yank focus to <h1>.
  let resolvedHash=false;
  try{
   if(location.hash&&location.hash.length>1){
    const id=decodeURIComponent(location.hash.slice(1));
    resolvedHash=!!(id&&document.getElementById(id));
   }
  }catch(_){}
  if(!resolvedHash){
   try{
    if(location.hash&&typeof history!=='undefined'&&typeof history.replaceState==='function'){
     const unanchored=new URL(location.href);
     unanchored.hash='';
     history.replaceState(history.state,'',unanchored.href);
    }
   }catch(_){}
   try{fallbackFocused=focusArticleFallback(article)}catch(_){}
  }
 }
 document.dispatchEvent(new CustomEvent('gb:search-source-fallback',{detail:{
  query:entry.query,path:location.pathname,targetPath:entry.path,reason,fallbackFocused
 }}));
}
function consume(){
 let entry;try{entry=JSON.parse(sessionStorage.getItem(KEY)||'null')}catch(_){}
 if(!entry)return;
 const age=Date.now()-Number(entry.timestamp);
 const valid=typeof entry.query==='string'&&entry.query.trim().length>=2&&entry.query.trim().length<=120&&
  Number.isFinite(Number(entry.timestamp))&&age>=0&&age<20000&&typeof entry.path==='string'&&
  entry.path.startsWith('/')&&!entry.path.startsWith('//')&&entry.path.length<=2048;
 if(!valid){clearHandoff();return;}
 let targetPath='';
 try{
  const target=new URL(entry.path,location.href);
  if(target.origin===location.origin)targetPath=target.pathname;
 }catch(_){}
 // A stale or mismatched one-shot must never be replayed on another page.
 if(!targetPath||targetPath!==location.pathname){clearHandoff();return;}
 const article=targetArticle();
 if(!article){fallback(entry,'article-root-not-found',null);return;}
 // Presentation is carried in the original destination. Never issue a
 // second navigation during consume; a mismatched old one-shot is discarded.
 if(entry.pilot&&/^(?:\/articles\/|\/baptisty-rossii\/|\/biografii\/)/.test(location.pathname)&&
    new URLSearchParams(location.search).get('reader-pilot')!=='1'){
  clearHandoff();return;
 }
 let focused=false;
 try{focused=locate(entry.query)}catch(_){}
 if(focused){
  clearHandoff();
  document.dispatchEvent(new CustomEvent('gb:search-source-focused',{detail:{query:entry.query,path:location.pathname}}));
 }else{
  fallback(entry,'literal-occurrence-not-found',article);
 }
}
function init(){
 window.GBReaderSearchHandoff=Object.freeze({prepare});
 consume();
 window.addEventListener('pageshow',consume);
 // A legitimate same-document fragment navigation may not fire pageshow.
 window.addEventListener('hashchange',consume);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});
else init();