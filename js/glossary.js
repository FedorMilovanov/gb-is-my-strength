(()=>{"use strict"
function e(e){if((e=e&&e.querySelectorAll?e:document).closest&&e.closest(".summary-card"))return Promise.resolve()
var i=e.closest&&e.closest("article,main[data-pagefind-body]")
if(i&&(e=i),x.hydrations=x.hydrations||new WeakMap,x.hydrations.has(e))return x.hydrations.get(e)
var b=(()=>{if(x.dict&&x.policy&&x.aliasToCanonical&&x.regex)return Promise.resolve(x)
if(x.promise)return x.promise
if(C>Date.now())return Promise.resolve(null)
var e,i=window.AbortController?new AbortController:null,l=i?{signal:i.signal}:void 0,c=0,s=Promise.all([fetch("/data/glossary.json",l).then(e=>e.ok?e.json():null),fetch("/data/glossary-policy.json",l).then(e=>e.ok?e.json():null).catch(()=>null)]).then(e=>{if(c)return null
var i=e[0]
if(!(e=>e&&"object"==typeof e&&!Array.isArray(e)&&Object.keys(e).length?Object.keys(e).every(t=>{var r=e[t],a=r&&r.definition&&"object"==typeof r.definition&&!Array.isArray(r.definition)?r.definition:null,i=r&&"string"==typeof r.definition?r.definition:a&&a.definition
return t.trim()&&r&&"object"==typeof r&&!Array.isArray(r)&&"string"==typeof i&&i.trim()&&o(r.aliases)&&(!a||o(a.aliases))}):0)(i))return null
var n=(e=>{var r={},i={},n=[]
Object.keys(e).forEach(o=>{var d=e[o]||{},l=d.definition&&"object"==typeof d.definition?d.definition:{},c=Array.isArray(d.aliases)?d.aliases.slice():Array.isArray(l.aliases)?l.aliases.slice():[]
0>c.indexOf(o)&&c.unshift(o)
var s=a(e,o)
c.forEach(e=>{var a=t(e)
a&&(i[a]||(i[a]=o),s.autoHydrate&&!r[a]&&(r[a]=o,0>n.indexOf(e)&&n.push(e)))})}),n.sort((e,t)=>t.length-e.length)
var o=n.map(d).join("|"),l=null
if(o)try{l=RegExp("(^|[^\\p{L}\\p{N}_])("+o+")(?=$|[^\\p{L}\\p{N}_])","giu")}catch(e){try{l=RegExp("(^|[^а-яёА-ЯЁa-zA-Z0-9_])("+o+")(?=$|[^а-яёА-ЯЁa-zA-Z0-9_])","gi")}catch(e){}}return{auto:r,all:i,regex:l}})(i)
return x.dict=i,x.policy=(e=>{var t=Array.isArray((e=e&&"object"==typeof e?e:{}).forbiddenSelectors)?e.forbiddenSelectors:null,a=e.cadence||{}
return{rootSelectors:Array.isArray(e.rootSelectors)?e.rootSelectors:A.rootSelectors,proseSelectors:Array.isArray(e.proseSelectors)?e.proseSelectors:A.proseSelectors,hydrationForbiddenSelectors:Array.isArray(e.hydrationForbiddenSelectors)?e.hydrationForbiddenSelectors:t||A.hydrationForbiddenSelectors,placementForbiddenSelectors:Array.isArray(e.placementForbiddenSelectors)?e.placementForbiddenSelectors:A.placementForbiddenSelectors,cadence:{minWordGap:r(a.minWordGap)??A.cadence.minWordGap,minBlockGap:r(a.minBlockGap)??A.cadence.minBlockGap,maxPerArticle:r(a.maxPerArticle)??A.cadence.maxPerArticle}}})(e[1]),x.aliasToCanonical=n.auto,x.aliasAll=n.all,x.regex=n.regex,x}),p=new Promise((t,r)=>{e=setTimeout(()=>{c=1,i&&i.abort(),r(Error("glossary timeout"))},15e3)})
return x.promise=Promise.race([s,p]).then(t=>(clearTimeout(e),t?(N=0,t):n()),()=>(clearTimeout(e),n())),x.promise})().then(r=>{r?(((e,t)=>{Array.from(e.querySelectorAll(".gterm")).forEach(e=>{if(l(e.parentElement,t.policy,"placementForbiddenSelectors")){var r=e.cloneNode(1)
r.querySelectorAll(".gtip").forEach(e=>{e.remove()}),e.replaceWith(document.createTextNode(r.textContent||""))}})})(e,r),((e,r)=>{if(r.regex){var a={},i=0;((e,t)=>{var r=t.proseSelectors.join(","),a=Array.from(e.querySelectorAll(r)).filter(e=>!l(e,t,"hydrationForbiddenSelectors"))
return a.filter(e=>!a.some(t=>t!==e&&e.contains(t)))})(e,r.policy).forEach((e,n)=>{var o=i
i+=p(e.textContent||"")
for(var d=document.createTreeWalker(e,NodeFilter.SHOW_TEXT,{acceptNode:e=>e.parentElement&&e.parentElement.closest(".summary-card")?NodeFilter.FILTER_REJECT:e.nodeValue&&e.nodeValue.trim()?l(e,r.policy,"hydrationForbiddenSelectors")?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT:NodeFilter.FILTER_REJECT}),m=[];d.nextNode();)m.push(d.currentNode)
var y=0
m.forEach(e=>{var i,d=e.nodeValue,l=r.regex,m=0,g=0,f=document.createDocumentFragment()
for(l.lastIndex=0;i=l.exec(d);){var h=i[1]||"",b=i[2]||"",v=r.aliasToCanonical[t(b)]
if(v){var A=i.index+h.length,x=o+y+p(d.slice(0,A))
if(c(v,n,x,a,r)){f.appendChild(document.createTextNode(d.slice(m,A)))
var S=u(b,v,r.dict)
S.dataset.glossaryAuto="1",f.appendChild(S),m=A+b.length,g=1,s(v,n,x,a)}}}g&&(f.appendChild(document.createTextNode(d.slice(m))),e.replaceWith(f)),y+=p(d)})})}})(e,r),((e,r)=>{Array.from(e.querySelectorAll(".gterm")).forEach(e=>{if(!l(e.parentElement,r.policy,"placementForbiddenSelectors")){var a=e.getAttribute("data-term")||e.getAttribute("data-term-title")||(e=>{var t=Array.from(e.childNodes).find(e=>e.nodeType===Node.TEXT_NODE&&((e.textContent||"")+"").trim())
return t?t.textContent:e.textContent})(e),i=r.aliasAll[t(a)]||r.aliasToCanonical[t(a)]
if(i){e.dataset.term=i,e.setAttribute("data-term-title",m(i,r.dict)),e.setAttribute("role","button"),e.hasAttribute("tabindex")||(e.tabIndex=0),y(e,i,r.dict)
var n=window.SiteUtils?.getGlossaryTip?.(e)||e.querySelector(".gtip")
n?((e,t,r,a)=>{if("1"!==e.dataset.gtipUpgraded){var i=t.querySelector(".gtip-luxury__definition")||t.querySelector(".gtip-luxury")||t
if(i.querySelector(".gtip-brief"))e.dataset.gtipUpgraded="1"
else{var n=g(a,r),o=i.querySelector('[data-reader-linear-boundary="start"]'),d=i.querySelector('[data-reader-linear-boundary="end"]'),l=(e=>{var t=e.cloneNode(1)
return t.querySelectorAll("[data-reader-linear-boundary]").forEach(e=>{e.remove()}),((t.textContent||"")+"").trim()})(i)||n.brief
i.textContent="",o&&i.appendChild(o),h(i,l,n.detail),d&&i.appendChild(d),e.dataset.gtipUpgraded="1"}}})(e,n,i,r.dict):e.appendChild(f(r.dict,i))}}})})(e,r),(e=>{window.SiteUtils&&"function"==typeof window.SiteUtils.initGlossaryTooltips&&window.SiteUtils.initGlossaryTooltips(e)})(e)):x.hydrations.delete(e)})
return x.hydrations.set(e,b),b.catch(t=>{throw x.hydrations.delete(e),t})}function t(e){return((e||"")+"").toLowerCase().replace(/ё/g,"е").replace(/[‐‑‒–—−]/g,"-").replace(/\s+/g," ").trim()}function r(e){return Number.isFinite(e=+e)?e:null}function a(e,t){var a=e&&e[t]||{},i=a.definition&&"object"==typeof a.definition?a.definition:{}
return{conceptId:a.conceptId||i.conceptId||"",category:a.category||i.category||"",categorySlug:a.categorySlug||a.category_slug||i.categorySlug||i.category_slug||"",autoHydrate:0!=a.autoHydrate&&0!=i.autoHydrate,minWordGap:r(a.minWordGap)??r(i.minWordGap),minBlockGap:r(a.minBlockGap)??r(i.minBlockGap),maxPerArticle:r(a.maxPerArticle)??r(i.maxPerArticle)}}function i(){x.dict||(x.promise?N=1:(clearTimeout(w),C=0,e(S).catch(()=>{})))}function n(){var e=N
return N=0,C=Date.now()+E,E=Math.min(3e4,2*E),x.promise=null,e&&(w=setTimeout(i,0)),null}function o(e){return null==e||Array.isArray(e)&&e.every(e=>"string"==typeof e&&e.trim())}function d(e){return(e+"").replace(/[.*+?^${}()|[\]\\]/g,"\\$&")}function l(e,t,r){return((e,t)=>{var r=e&&e.nodeType===Node.ELEMENT_NODE?e:e&&e.parentElement
return r?t.some(e=>{try{return!!r.closest(e)}catch(e){return 0}}):1})(e,t[r])}function c(e,t,r,i,n){var o=i[e],d=a(n.dict,e),l=n.policy.cadence,c=d.maxPerArticle??l.maxPerArticle
return o?c>o.count?t-o.blockIndex>=(d.minBlockGap??l.minBlockGap)&&r-o.wordPosition>=(d.minWordGap??l.minWordGap):0:c>0}function s(e,t,r,a){var i=a[e]
a[e]={count:i?i.count+1:1,blockIndex:t,wordPosition:r}}function p(e){var t=((e||"")+"").match(/[\p{L}\p{N}]+/gu)
return t?t.length:0}function u(e,t,r){var a=document.createElement("abbr")
return a.className="gterm",a.dataset.term=t,a.tabIndex=0,a.setAttribute("role","button"),a.setAttribute("data-term-title",m(t,r)),y(a,t,r),a.appendChild(document.createTextNode(e)),a.appendChild(f(r,t)),a}function m(e,t){var r=t[e]?.displayTitle
return"string"==typeof r&&r.trim()?r.trim():e}function y(e,t,r){var i=a(r,t)
i.conceptId&&(e.dataset.conceptId=i.conceptId),i.category&&(e.dataset.category=i.category),i.categorySlug&&(e.dataset.categorySlug=i.categorySlug)}function g(e,t){var r=e&&e[t]
if(!r)return{brief:t,detail:""}
var a=t
return"string"==typeof r?a=r:"string"==typeof r.definition?a=r.definition:r.definition&&"string"==typeof r.definition.definition&&(a=r.definition.definition),{brief:a,detail:r&&"string"==typeof r.detail?r.detail:""}}function f(e,t){var r=a(e,t),i=g(e,t),n=document.createElement("span")
return n.className="gtip",r.category&&(n.dataset.category=r.category),r.categorySlug&&(n.dataset.categorySlug=r.categorySlug),h(n,i.brief,i.detail),n}function h(e,t,r){var a=document.createElement("span")
if(a.className="gtip-brief",a.textContent=(t||"")+"",e.appendChild(a),r){var i=document.createElement("button")
i.type="button",i.className="gtip-expand-btn",i.setAttribute("aria-label","Подробнее"),i.setAttribute("aria-expanded","false"),i.setAttribute("data-gtip-expand","")
var n=document.createElement("span")
n.className="gtip-expand-txt",n.textContent="Подробнее",i.appendChild(n)
var o=document.createElementNS("http://www.w3.org/2000/svg","svg")
o.setAttribute("class","gtip-expand-ico"),o.setAttribute("width","10"),o.setAttribute("height","10"),o.setAttribute("viewBox","0 0 10 10"),o.setAttribute("aria-hidden","true")
var d=document.createElementNS("http://www.w3.org/2000/svg","path")
d.setAttribute("d","M2 3.5 5 6.5 8 3.5"),d.setAttribute("fill","none"),d.setAttribute("stroke","currentColor"),d.setAttribute("stroke-width","1.6"),d.setAttribute("stroke-linecap","round"),d.setAttribute("stroke-linejoin","round"),o.appendChild(d),i.appendChild(o),e.appendChild(i)
var l=document.createElement("span")
l.className="gtip-detail-wrap",l.setAttribute("aria-hidden","true")
var c=document.createElement("span")
c.className="gtip-detail"
var s=document.createElement("span")
s.className="gtip-papyrus",((e,t)=>{for(var r,a=(t||"")+"",i=/<\/?em\s*>/gi,n=0,o=[e];r=i.exec(a);){if(o[o.length-1].appendChild(document.createTextNode(a.slice(n,r.index))),/^<\s*\/em/i.test(r[0]))o.length>1&&o.pop()
else{var d=document.createElement("em")
o[o.length-1].appendChild(d),o.push(d)}n=i.lastIndex}o[o.length-1].appendChild(document.createTextNode(a.slice(n)))})(s,r),c.appendChild(s),l.appendChild(c),e.appendChild(l)}}if(!window.__gbGlossaryInitialized){window.__gbGlossaryInitialized=1
var b=["a","abbr",".gterm","code","pre","kbd","samp","nav","figure","figcaption","caption","table","thead","tbody","tfoot","tr","th","td",".article-header",".author-card",".series-nav",".article-toc",".summary-card",".note-box",".context-bridge",".ancient-epigraph",".reading-list-section",".fact-card",".quick-fact",".key-point",".fn-marker",".tooltip",".btip",".gtip",".quiz-wrapper",".flip-card",".error-flip-card",".gbs2-timeline",".gbs2-next","[data-glossary-skip]","[hidden]","[data-pagefind-meta]","[data-pagefind-ignore]","h1","h2","h3","h4","h5","h6","script","style"],v=["a","abbr",".gterm","code","pre","kbd","samp",".gtip","script","style"],A={rootSelectors:["article","main[data-pagefind-body]"],proseSelectors:["p","div.reveal","[data-glossary-zone='prose']"],hydrationForbiddenSelectors:b,placementForbiddenSelectors:b.filter(e=>0>v.indexOf(e)),cadence:{minWordGap:1200,minBlockGap:20,maxPerArticle:3}},x=window.__gbGlossaryRuntime=window.__gbGlossaryRuntime||{},S=document.querySelector("article,main[data-pagefind-body]")
window.SiteUtils=window.SiteUtils||{},window.SiteUtils.hydrateGlossaryTerms=e,S&&(S.addEventListener("pointerover",i),S.addEventListener("focusin",i),window.addEventListener("online",i),window.addEventListener("focus",i),window.addEventListener("scroll",i,{passive:1}),document.addEventListener("visibilitychange",()=>{document.hidden||i()}),document.addEventListener("resume",i),window.addEventListener("pageshow",e=>{e.persisted&&i()}),e(S).catch(()=>{})),document.addEventListener("gb:quiz-rendered",t=>{e(t&&t.detail&&t.detail.root||document)})
var w,E=500,C=0,N=0}})()
