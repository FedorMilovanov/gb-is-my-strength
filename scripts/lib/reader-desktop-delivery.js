'use strict';

// The native Astro head consumes this presentation plan at its tail, after
// native styles. Route membership and asset bytes are owned by W157a's contract.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const PREFIX = '/reader-desktop/';
const MEDIA = '(min-width:1121px)';
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const assetUrl = asset => `${PREFIX}${asset.name}?v=${asset.sha256}`;

function createDesktopDelivery(contract) {
  const routes = new Set(contract.routes);
  const assets = [...contract.styles, ...contract.scripts];
  // Do not accept another manifest or a second route-admission rule here.
  if (contract.styles.length !== 6 || contract.scripts.length !== 6 ||
      new Set(assets.map(asset => asset.name)).size !== assets.length ||
      assets.some(asset => !/^reader_[a-z0-9_]+\.(css|js)$/.test(asset.name) ||
        !/^[a-f0-9]{64}$/.test(asset.sha256))) {
    throw new Error('Invalid canonical desktop delivery contract');
  }
  const links = contract.styles.map(asset => ({ href: assetUrl(asset), media: 'not all' }));
  const code = `(function(){
  'use strict';
  if (window.__gbReaderDesktopDelivery) return;
  window.__gbReaderDesktopDelivery = true;
  var links = document.querySelectorAll('link[data-gb-reader-desktop-css]');
  function nativeStyles() { links.forEach(function(link){ link.media = 'not all'; }); }
  var comparison = new URLSearchParams(window.location.search).getAll('reader-pilot');
  if (comparison.length === 1 && comparison[0] === '0') { nativeStyles(); return; }
  var desktop = window.matchMedia('${MEDIA}');
  // A width-only media change is not evidence of a screen resize: physical
  // print can change that query before beforeprint or restore it after
  // afterprint. Require a screen resize witness and matching live viewport.
  var printMedia = window.matchMedia('print');
  var screenMedia = window.matchMedia('screen');
  var screenDesktop = desktop.matches;
  var printActive = printMedia.matches;
  var resizeWitness = false;
  var reconcileFrame = 0;
  function inPrint() {
    return printActive || printMedia.matches || !screenMedia.matches ||
      document.documentElement.hasAttribute('data-gb-print-prepared');
  }
  function usableScreenViewport() {
    // Chromium can expose a transient 1x1 capture viewport (also zero during
    // teardown). No reader layout is usable there; do not reload the document.
    return window.innerWidth > 1 && window.innerHeight > 1;
  }
  function forgetResize() {
    resizeWitness = false;
    if (reconcileFrame) cancelAnimationFrame(reconcileFrame);
    reconcileFrame = 0;
  }
  function reconcileScreen() {
    if (!resizeWitness) return;
    if (reconcileFrame) cancelAnimationFrame(reconcileFrame);
    reconcileFrame = requestAnimationFrame(function(){
      reconcileFrame = 0;
      if (inPrint() || !usableScreenViewport()) { forgetResize(); return; }
      var viewportDesktop = window.innerWidth >= 1121;
      // A transient media/viewport mismatch is not a screen crossing.
      if (desktop.matches !== viewportDesktop) return;
      resizeWitness = false;
      if (viewportDesktop !== screenDesktop) window.location.reload();
    });
  }
  window.addEventListener('beforeprint',function(){ printActive = true; forgetResize(); });
  window.addEventListener('afterprint',function(){ printActive = false; forgetResize(); });
  printMedia.addEventListener('change',function(event){ if (event.matches) forgetResize(); });
  window.addEventListener('resize',function(){
    if (inPrint() || !usableScreenViewport()) { forgetResize(); return; }
    resizeWitness = true;
    reconcileScreen();
  });
  desktop.addEventListener('change',reconcileScreen);
  if (!desktop.matches) return;
  // The original links are inert until every required CSS resource is ready.
  // A failed script may already have reparented controls: only a fresh Classic
  // document is a safe rollback, not an attempt to undo another runtime's DOM.
  // Preserve cold FAQ, sources and chapter fragments through the desktop shell's one-time reflow.
  // Never compete with a reader who has already interacted with the document.
  var coldHash = window.location.hash;
  var fragmentIntent = new AbortController();
  var fragmentCancelled = false;
  function cancelFragment(event) {
    if (event && !event.isTrusted) return;
    fragmentCancelled = true;
    fragmentIntent.abort();
  }
  if (coldHash) {
    ['wheel','touchstart','pointerdown','keydown','hashchange','pagehide'].forEach(function(type){
      window.addEventListener(type,cancelFragment,{capture:true,passive:true,signal:fragmentIntent.signal});
    });
  }
  function settleColdFragment() {
    fragmentIntent.abort();
    if (fragmentCancelled || !coldHash || window.location.hash !== coldHash || inPrint()) return;
    var navigation = performance.getEntriesByType('navigation')[0];
    if (navigation && navigation.type !== 'navigate') return;
    var target;
    try { target = document.getElementById(decodeURIComponent(coldHash.slice(1))); } catch (_) { return; }
    if (!target || target.closest('[inert],[hidden]')) return;
    // The W57 series layout can move a previously visible bibliography
    // above the viewport. Recover its heading only on initial navigation.
    if (target.matches('section.sources-block')) {
      target = target.querySelector(':scope > h2');
      if (!target || target.closest('[inert],[hidden]')) return;
    } else if (!target.closest('.faq-accordion__body') &&
        !target.matches('main[data-reader-kind="series-chapter"] :is(h2,h3,figure)[id]')) return;
    var rect = target.getBoundingClientRect();
    if (rect.height > 0 && (rect.top < 0 || rect.top >= window.innerHeight - 24)) {
      target.scrollIntoView({block:'start',inline:'nearest',behavior:'instant'});
    }
  }

  var stopped = false, started = false, cssReady = false, domReady = document.readyState !== 'loading';
  var deadline = setTimeout(function(){ fallback('mount timeout'); }, 12000);
  var poll;
  function fallback(reason) {
    if (stopped) return;
    stopped = true;
    fragmentIntent.abort();
    clearTimeout(deadline);
    clearTimeout(poll);
    reveal();
    nativeStyles();
    console.error('Reader desktop: '+reason+'; restoring Classic');
    var next = new URL(window.location.href);
    next.searchParams.set('reader-pilot','0');
    window.location.replace(next.href);
  }
  function assetError(event) {
    if (event.filename && new URL(event.filename,window.location.href).pathname.startsWith('${PREFIX}')) {
      fallback('runtime error: '+event.filename);
    }
  }
  window.addEventListener('error',assetError);
  function ready() {
    if (stopped) return;
    if (document.body.classList.contains('np-w57-ready') &&
        window.__NP_UNIVERSAL_PREVIEW__?.ready && window.__NP_W57_ANNOTATIONS__?.ready) {
      stopped = true;
      clearTimeout(deadline);
      window.removeEventListener('error',assetError);
      if (coldHash) requestAnimationFrame(settleColdFragment);
      if (curtain) requestAnimationFrame(reveal);
      return;
    }
    poll = setTimeout(ready,50);
  }
  var scripts = ${JSON.stringify(contract.scripts.map(assetUrl))};
  // Start all transfers from the head. Execution remains ordered by onload.
  // Leave consent and skip links available during the column transition.
  var curtain;
  var revealTimer;
  function reveal() {
    if (!started) preparePaper();
    clearTimeout(revealTimer);
    if (curtain) { curtain.remove(); curtain = null; }
  }
  if (document.head) {
    curtain = document.createElement('style');
    curtain.media = 'screen and ${MEDIA}';
    curtain.textContent = 'body :is(main,.gbs2-world,.hrail,#npUniversalDemo,#gbFloatingControls){visibility:hidden}body :is(main,.gbs2-world,.hrail,#npUniversalDemo,#gbFloatingControls):focus-within{visibility:visible}';
    document.head.appendChild(curtain);
    revealTimer = setTimeout(reveal, 1400);
    document.addEventListener('focusin',reveal,{once:true});
    document.addEventListener('pointerdown',reveal,{once:true,passive:true});
    scripts.forEach(function(url) {
      var hint = document.createElement('link');
      hint.rel = 'preload';
      hint.as = 'script';
      hint.href = url;
      document.head.appendChild(hint);
    });
  }
  function load(index) {
    if (stopped) return;
    if (index === scripts.length) { ready(); return; }
    var script = document.createElement('script');
    script.src = scripts[index];
    // The onload chain is the sole ordering authority. Avoid the browser
    // ordered dynamic-script queue, which can stall in WebKit.
    script.async = true;
    script.onload = function(){ load(index+1); };
    script.onerror = function(){ fallback('required script failed: '+scripts[index]); };
    document.body.appendChild(script);
  }
  // Some pages have slow deferred native scripts. Waiting for DOMContentLoaded
  // can expose a different column after the fail-open timer has already fired.
  function preparePaper() {
    if (stopped || !desktop.matches || !document.body) return;
    // Resolve the final column with the actual Reader CSS before any slow
    // script transfer. No copied dimensions, second article or fake ready flag.
    var main = document.querySelector('main');
    if (main) {
      main.classList.add('np-u-reader-main');
      var article = main.querySelector('article');
      if (article) article.setAttribute('data-reader-projection','');
      var paper = new URLSearchParams(window.location.search).get('paper');
      document.body.classList.add('np-u-preview', 'np-u-argon-shell',
        paper === 'book' ? 'np-u-w40-book' : 'np-u-w40-space');
      if (document.querySelector('.gbs2-world > .gbs-rail[data-reader-integrated-rail="series"]')) {
        document.body.classList.add('np-u-native-series-rail');
      }
    }
  }
  function mount() {
    if (stopped || started || !desktop.matches || !cssReady || !domReady) return;
    started = true;
    var state = window.ReaderState;
    if (!state || typeof state.subscribe !== 'function' || typeof state.getSnapshot !== 'function') {
      fallback('canonical ReaderState unavailable');
      return;
    }
    preparePaper();
    load(0);
  }
  function stylesReady() {
    if (stopped || cssReady) return;
    if (Array.from(links).every(function(link){ return !!link.sheet; })) {
      cssReady = true;
      links.forEach(function(link){ link.media = '${MEDIA}'; });
      if (!domReady && document.readyState === 'interactive') preparePaper();
      mount();
    }
  }
  if (links.length !== ${contract.styles.length}) { fallback('required styles missing'); return; }
  links.forEach(function(link){
    link.addEventListener('load',stylesReady,{once:true});
    link.addEventListener('error',function(){ fallback('required stylesheet failed: '+link.href); },{once:true});
  });
  if (!domReady) document.addEventListener('DOMContentLoaded',function(){ domReady = true; mount(); },{once:true});
  if (!domReady) document.addEventListener('readystatechange',function(){
    if (document.readyState === 'interactive' && cssReady) preparePaper();
  },{once:true});
  stylesReady();
})();`;
  const bootstrap = { code, sha256: sha256(code) };
  bootstrap.href = `${PREFIX}bootstrap.js?v=${bootstrap.sha256}`;
  return {
    // A non-reading route emits neither styles nor bootstrap, even with ?reader-pilot=1.
    headFor(route) { return routes.has(route) ? { links, bootstrap } : null; },
    // The public build copies ONLY the admitted, verified asset bytes, not research/.
    materializeAssets(distDir, sourceDir) {
      const verified = assets.map(asset => {
        const bytes = fs.readFileSync(path.join(sourceDir, asset.name));
        if (bytes.length !== asset.bytes || sha256(bytes) !== asset.sha256) {
          throw new Error(`Desktop delivery asset drift: ${asset.name}`);
        }
        return { asset, bytes };
      });
      const target = path.join(distDir, PREFIX.slice(1));
      fs.mkdirSync(target, { recursive: true });
      for (const { asset, bytes } of verified) fs.writeFileSync(path.join(target, asset.name), bytes);
      fs.writeFileSync(path.join(target, 'bootstrap.js'), bootstrap.code, 'utf8');
      return verified.map(({ asset }) => assetUrl(asset));
    },
  };
}

module.exports = { createDesktopDelivery, PREFIX, MEDIA };
