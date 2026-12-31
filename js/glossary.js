(()=>{"use strict"
if(!window.__gbGlossaryInitialized){window.__gbGlossaryInitialized=!0
var e=["a","abbr",".gterm","code","pre","kbd","samp","nav","figure","figcaption","caption","table","thead","tbody","tfoot","tr","th","td",".article-header",".author-card",".series-nav",".article-toc",".summary-card",".note-box",".context-bridge",".ancient-epigraph",".reading-list-section",".fact-card",".quick-fact",".key-point",".fn-marker",".tooltip",".btip",".gtip",".quiz-wrapper",".flip-card",".error-flip-card",".gbs2-timeline",".gbs2-next","[data-glossary-skip]","[hidden]","[data-pagefind-meta]","[data-pagefind-ignore]","h1","h2","h3","h4","h5","h6","script","style"],t=["a","abbr",".gterm","code","pre","kbd","samp",".gtip","script","style"],r={rootSelectors:["article","main[data-pagefind-body]"],proseSelectors:["p","div.reveal","[data-glossary-zone='prose']"],hydrationForbiddenSelectors:e,placementForbiddenSelectors:e.filter(e=>t.indexOf(e)<0),cadence:{minWordGap:1200,minBlockGap:20,maxPerArticle:3}},i=window.__gbGlossaryRuntime=window.__gbGlossaryRuntime||{},n=document.querySelector("article,main[data-pagefind-body]")
window.SiteUtils=window.SiteUtils||{},window.SiteUtils.hydrateGlossaryTerms=c,n&&(n.addEventListener("pointerover",m),n.addEventListener("focusin",m),window.addEventListener("online",m),window.addEventListener("focus",m),window.addEventListener("scroll",m,{passive:!0}),document.addEventListener("visibilitychange",e=>{document.hidden||m(e)}),document.addEventListener("resume",m),window.addEventListener("pageshow",e=>{e.persisted&&m(e)}),c(n).catch(()=>{})),document.addEventListener("gb:quiz-rendered",e=>{c(e&&e.detail&&e.detail.root||document)})
var a,o=500,d=0,l=!1}function c(e){if((e=e&&e.querySelectorAll?e:document).closest&&e.closest(".summary-card"))return Promise.resolve()
var t=e.closest&&e.closest("article,main[data-pagefind-body]")
if(t&&(e=t),i.hydrations=i.hydrations||new WeakMap,i.hydrations.has(e))return i.hydrations.get(e)
var n=function(){if(i.dict&&i.policy&&i.aliasToCanonical&&i.regex)return Promise.resolve(i)
if(i.promise)return i.promise
if(Date.now()<d)return Promise.resolve(null)
var e,t=window.AbortController?new AbortController:null,n=t?{signal:t.signal}:void 0,a=!1,o=Promise.all([fetch("/data/glossary.json",n).then(e=>e.ok?e.json():null),fetch("/data/glossary-policy.json",n).then(e=>e.ok?e.json():null).catch(()=>null)]).then(e=>{if(a)return null
var t=e[0]
if(!function(e){return!(!e||"object"!=typeof e||Array.isArray(e)||!Object.keys(e).length)&&Object.keys(e).every(t=>{var r=e[t],i=r&&r.definition&&"object"==typeof r.definition&&!Array.isArray(r.definition)?r.definition:null,n=r&&"string"==typeof r.definition?r.definition:i&&i.definition
return t.trim()&&r&&"object"==typeof r&&!Array.isArray(r)&&"string"==typeof n&&n.trim()&&f(r.aliases)&&(!i||f(i.aliases))})}(t))return null
var n=function(e){var t={},r={},i=[]
Object.keys(e).forEach(n=>{var a=e[n]||{},o=a.definition&&"object"==typeof a.definition?a.definition:{},d=Array.isArray(a.aliases)?a.aliases.slice():Array.isArray(o.aliases)?o.aliases.slice():[]
d.indexOf(n)<0&&d.unshift(n)
var l=p(e,n)
d.forEach(e=>{var a=s(e)
a&&(r[a]||(r[a]=n),l.autoHydrate&&!t[a]&&(t[a]=n,i.indexOf(e)<0&&i.push(e)))})}),i.sort((e,t)=>t.length-e.length)
var n=i.map(g).join("|"),a=null
if(n)try{a=new RegExp("(^|[^\\p{L}\\p{N}_])("+n+")(?=$|[^\\p{L}\\p{N}_])","giu")}catch(e){try{a=new RegExp("(^|[^а-яёА-ЯЁa-zA-Z0-9_])("+n+")(?=$|[^а-яёА-ЯЁa-zA-Z0-9_])","gi")}catch(e){}}return{auto:t,all:r,regex:a}}(t)
return i.dict=t,i.policy=function(e){e=e&&"object"==typeof e?e:{}
var t=Array.isArray(e.forbiddenSelectors)?e.forbiddenSelectors:null,i=e.cadence||{}
return{rootSelectors:Array.isArray(e.rootSelectors)?e.rootSelectors:r.rootSelectors,proseSelectors:Array.isArray(e.proseSelectors)?e.proseSelectors:r.proseSelectors,hydrationForbiddenSelectors:Array.isArray(e.hydrationForbiddenSelectors)?e.hydrationForbiddenSelectors:t||r.hydrationForbiddenSelectors,placementForbiddenSelectors:Array.isArray(e.placementForbiddenSelectors)?e.placementForbiddenSelectors:r.placementForbiddenSelectors,cadence:{minWordGap:u(i.minWordGap)??r.cadence.minWordGap,minBlockGap:u(i.minBlockGap)??r.cadence.minBlockGap,maxPerArticle:u(i.maxPerArticle)??r.cadence.maxPerArticle}}}(e[1]),i.aliasToCanonical=n.auto,i.aliasAll=n.all,i.regex=n.regex,i}),c=new Promise((r,i)=>{e=setTimeout(()=>{a=!0,t&&t.abort(),i(new Error("glossary timeout"))},15e3)})
return i.promise=Promise.race([o,c]).then(t=>(clearTimeout(e),t?(l=!1,t):y()),()=>(clearTimeout(e),y())),i.promise}().then(t=>{t?(function(e,t){Array.from(e.querySelectorAll(".gterm")).forEach(e=>{if(h(e.parentElement,t.policy,"placementForbiddenSelectors")){var r=e.cloneNode(!0)
return r.querySelectorAll(".gtip").forEach(e=>{e.remove()}),void e.replaceWith(document.createTextNode(r.textContent||""))}var i=e.getAttribute("data-term")||e.getAttribute("data-term-title")||function(e){var t=Array.from(e.childNodes).find(e=>e.nodeType===Node.TEXT_NODE&&String(e.textContent||"").trim())
return t?t.textContent:e.textContent}(e),n=t.aliasAll[s(i)]||t.aliasToCanonical[s(i)]
if(n){e.dataset.term=n,e.setAttribute("data-term-title",w(n,t.dict)),e.setAttribute("role","button"),e.hasAttribute("tabindex")||(e.tabIndex=0),x(e,n,t.dict)
var a=window.SiteUtils?.getGlossaryTip?.(e)||e.querySelector(".gtip")
a?function(e,t,r,i){if("1"!==e.dataset.gtipUpgraded){var n=t.querySelector(".gtip-luxury__definition")||t.querySelector(".gtip-luxury")||t
if(n.querySelector(".gtip-brief"))e.dataset.gtipUpgraded="1"
else{var a=E(i,r),o=n.querySelector('[data-reader-linear-boundary="start"]'),d=n.querySelector('[data-reader-linear-boundary="end"]'),l=function(e){var t=e.cloneNode(!0)
return t.querySelectorAll("[data-reader-linear-boundary]").forEach(e=>{e.remove()}),String(t.textContent||"").trim()}(n)||a.brief
n.textContent="",o&&n.appendChild(o),N(n,l,a.detail),d&&n.appendChild(d),e.dataset.gtipUpgraded="1"}}}(e,a,n,t.dict):e.appendChild(C(t.dict,n))}})}(e,t),function(e,t){if(t.regex){var r={},i=0;(function(e,t){var r=t.proseSelectors.join(","),i=Array.from(e.querySelectorAll(r)).filter(e=>!h(e,t,"hydrationForbiddenSelectors"))
return i.filter(e=>!i.some(t=>t!==e&&e.contains(t)))})(e,t.policy).forEach((e,n)=>{var a=i,o=e.textContent||""
i+=A(o)
for(var d=document.createTreeWalker(e,NodeFilter.SHOW_TEXT,{acceptNode:e=>e.parentElement&&e.parentElement.closest(".summary-card")?NodeFilter.FILTER_REJECT:e.nodeValue&&e.nodeValue.trim()?h(e,t.policy,"hydrationForbiddenSelectors")?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT:NodeFilter.FILTER_REJECT}),l=[];d.nextNode();)l.push(d.currentNode)
var c=0
l.forEach(e=>{var i,o=e.nodeValue,d=t.regex,l=0,u=!1,p=document.createDocumentFragment()
for(d.lastIndex=0;i=d.exec(o);){var m=i[1]||"",y=i[2]||"",f=t.aliasToCanonical[s(y)]
if(f){var g=i.index+m.length,h=a+c+A(o.slice(0,g))
if(b(f,n,h,r,t)){p.appendChild(document.createTextNode(o.slice(l,g)))
var w=S(y,f,t.dict)
w.dataset.glossaryAuto="1",p.appendChild(w),l=g+y.length,u=!0,v(f,n,h,r)}}}u&&(p.appendChild(document.createTextNode(o.slice(l))),e.replaceWith(p)),c+=A(o)})})}}(e,t),function(e){window.SiteUtils&&"function"==typeof window.SiteUtils.initGlossaryTooltips&&window.SiteUtils.initGlossaryTooltips(e)}(e)):i.hydrations.delete(e)})
return i.hydrations.set(e,n),n.catch(t=>{throw i.hydrations.delete(e),t})}function s(e){return String(e||"").toLowerCase().replace(/ё/g,"е").replace(/[‐‑‒–—−]/g,"-").replace(/\s+/g," ").trim()}function u(e){return e=Number(e),Number.isFinite(e)?e:null}function p(e,t){var r=e&&e[t]||{},i=r.definition&&"object"==typeof r.definition?r.definition:{}
return{conceptId:r.conceptId||i.conceptId||"",category:r.category||i.category||"",categorySlug:r.categorySlug||r.category_slug||i.categorySlug||i.category_slug||"",autoHydrate:!1!==r.autoHydrate&&!1!==i.autoHydrate,minWordGap:u(r.minWordGap)??u(i.minWordGap),minBlockGap:u(r.minBlockGap)??u(i.minBlockGap),maxPerArticle:u(r.maxPerArticle)??u(i.maxPerArticle)}}function m(e){if(!i.dict){var t="online"===e?.type
if(i.promise)!t&&l||(l=t?"online":"activity")
else{var r=d-Date.now()
!t&&r>0?null==a&&(a=setTimeout(()=>{a=null,m()},r)):(clearTimeout(a),a=null,d=0,c(n).catch(()=>{}))}}}function y(){var e=l
return l=!1,d=Date.now()+o,o=Math.min(3e4,2*o),i.promise=null,e&&(a=setTimeout(()=>{a=null,m({type:e})},0)),null}function f(e){return null==e||Array.isArray(e)&&e.every(e=>"string"==typeof e&&e.trim())}function g(e){return String(e).replace(/[.*+?^${}()|[\]\\]/g,"\\$&")}function h(e,t,r){return function(e,t){var r=e&&e.nodeType===Node.ELEMENT_NODE?e:e&&e.parentElement
return!r||t.some(e=>{try{return!!r.closest(e)}catch(e){return!1}})}(e,t[r])}function b(e,t,r,i,n){var a=i[e],o=p(n.dict,e),d=n.policy.cadence,l=o.maxPerArticle??d.maxPerArticle,c=o.minBlockGap??d.minBlockGap,s=o.minWordGap??d.minWordGap
return a?!(a.count>=l)&&t-a.blockIndex>=c&&r-a.wordPosition>=s:l>0}function v(e,t,r,i){var n=i[e]
i[e]={count:n?n.count+1:1,blockIndex:t,wordPosition:r}}function A(e){var t=String(e||"").match(/[\p{L}\p{N}]+/gu)
return t?t.length:0}function S(e,t,r){var i=document.createElement("abbr")
return i.className="gterm",i.dataset.term=t,i.tabIndex=0,i.setAttribute("role","button"),i.setAttribute("data-term-title",w(t,r)),x(i,t,r),i.appendChild(document.createTextNode(e)),i.appendChild(C(r,t)),i}function w(e,t){var r=t[e]?.displayTitle
return"string"==typeof r&&r.trim()?r.trim():e}function x(e,t,r){var i=p(r,t)
i.conceptId&&(e.dataset.conceptId=i.conceptId),i.category&&(e.dataset.category=i.category),i.categorySlug&&(e.dataset.categorySlug=i.categorySlug)}function E(e,t){var r=e&&e[t]
if(!r)return{brief:t,detail:""}
var i=t
return"string"==typeof r?i=r:"string"==typeof r.definition?i=r.definition:r.definition&&"string"==typeof r.definition.definition&&(i=r.definition.definition),{brief:i,detail:r&&"string"==typeof r.detail?r.detail:""}}function C(e,t){var r=p(e,t),i=E(e,t),n=document.createElement("span")
return n.className="gtip",r.category&&(n.dataset.category=r.category),r.categorySlug&&(n.dataset.categorySlug=r.categorySlug),N(n,i.brief,i.detail),n}function N(e,t,r){var i=document.createElement("span")
if(i.className="gtip-brief",i.textContent=String(t||""),e.appendChild(i),r){var n=document.createElement("button")
n.type="button",n.className="gtip-expand-btn",n.setAttribute("aria-label","Подробнее"),n.setAttribute("aria-expanded","false"),n.setAttribute("data-gtip-expand","")
var a=document.createElement("span")
a.className="gtip-expand-txt",a.textContent="Подробнее",n.appendChild(a)
var o=document.createElementNS("http://www.w3.org/2000/svg","svg")
o.setAttribute("class","gtip-expand-ico"),o.setAttribute("width","10"),o.setAttribute("height","10"),o.setAttribute("viewBox","0 0 10 10"),o.setAttribute("aria-hidden","true")
var d=document.createElementNS("http://www.w3.org/2000/svg","path")
d.setAttribute("d","M2 3.5 5 6.5 8 3.5"),d.setAttribute("fill","none"),d.setAttribute("stroke","currentColor"),d.setAttribute("stroke-width","1.6"),d.setAttribute("stroke-linecap","round"),d.setAttribute("stroke-linejoin","round"),o.appendChild(d),n.appendChild(o),e.appendChild(n)
var l=document.createElement("span")
l.className="gtip-detail-wrap",l.setAttribute("aria-hidden","true")
var c=document.createElement("span")
c.className="gtip-detail"
var s=document.createElement("span")
s.className="gtip-papyrus",function(e,t){for(var r,i=String(t||""),n=/<\/?em\s*>/gi,a=0,o=[e];r=n.exec(i);){if(o[o.length-1].appendChild(document.createTextNode(i.slice(a,r.index))),/^<\s*\/em/i.test(r[0]))o.length>1&&o.pop()
else{var d=document.createElement("em")
o[o.length-1].appendChild(d),o.push(d)}a=n.lastIndex}o[o.length-1].appendChild(document.createTextNode(i.slice(a)))}(s,r),c.appendChild(s),l.appendChild(c),e.appendChild(l)}}})()
