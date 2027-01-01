/* Central, fail-closed analytics consent boundary for all emitted site shells. */
(function () {
  'use strict';
  // Consent has one document-level owner. Nested same-origin app shells inherit
  // the top-level decision and must not render duplicate UI or start another SDK.
  try { if (window.top !== window.self) return; } catch (_) { return; }
  // Only the canonical HTTPS origin participates in consent or measurement.
  // Never reuse a stored grant on local builds, previews or the historical Pages host.
  if (location.origin !== 'https://gospod-bog.ru') return;
  var KEY = 'gb.analytics-consent.v1';
  var COUNTER = 108779157;
  var state = { analytics: false, webvisor: false };
  var hasDecision = false;
  var sdkReady = false;
  var activeProvider = null;
  var queued = [];
  var lastPageview = '';
  var loadGeneration = 0;
  var revokeChannel = null;
  var menu;
  var manageButton;
  var pageRoot;
  var atlasViewportSyncBound = false;
  var settingsOpener = null;

  function read() {
    hasDecision = false;
    state.analytics = false;
    state.webvisor = false;
    try {
      var value = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (value && value.version === 1 && typeof value.analytics === 'boolean') {
        hasDecision = true;
        state.analytics = value.analytics;
        state.webvisor = value.analytics && value.webvisor === true;
      }
    } catch (_) { /* Storage is unavailable: remain fail-closed. */ }
  }
  function clearStoredDecision() {
    try {
      localStorage.removeItem(KEY);
      if (localStorage.getItem(KEY) === null) { hasDecision = false; return true; }
    } catch (_) {}
    hasDecision = false;
    return false;
  }
  function persist() {
    var expected = { version: 1, analytics: state.analytics, webvisor: state.analytics && state.webvisor };
    try {
      localStorage.setItem(KEY, JSON.stringify(expected));
      var actual = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (!actual || actual.version !== expected.version || actual.analytics !== expected.analytics || actual.webvisor !== expected.webvisor) {
        if (!state.analytics) clearStoredDecision();
        return false;
      }
      hasDecision = true;
      return true;
    } catch (_) {
      if (!state.analytics) clearStoredDecision();
      return false;
    }
  }
  function installShim() {
    var prior = window.ym;
    window.ym = function () {
      var args = Array.prototype.slice.call(arguments);
      if (!state.analytics || args[0] !== COUNTER) return;
      if (sdkReady && prior && prior !== window.ym) { try { prior.apply(window, args); } catch (_) {} }
      else queued.push(args);
    };
  }
  function load() {
    if (!state.analytics || sdkReady || document.querySelector('script[data-gb-metrika]')) return;
    // Match the provider's queue contract, but only create it after consent.
    var bootstrap = function () { if (state.analytics) (bootstrap.a = bootstrap.a || []).push(arguments); };
    bootstrap.a = [];
    bootstrap.l = Date.now();
    window.ym = bootstrap;
    bootstrap(COUNTER, 'init', { ssr: false, defer: true, webvisor: state.webvisor, clickmap: true, accurateTrackBounce: true, trackLinks: true });
    queued.splice(0).forEach(function (args) { if (state.analytics && args[0] === COUNTER) bootstrap.apply(window, args); });
    var generation = ++loadGeneration;
    var script = document.createElement('script');
    script.async = true;
    script.dataset.gbMetrika = 'true';
    script.src = 'https://mc.yandex.ru/metrika/tag.js?id=' + COUNTER;
    script.onload = function () {
      if (!state.analytics || generation !== loadGeneration || !script.isConnected) { script.remove(); return; }
      var provider = window.ym;
      activeProvider = typeof provider === 'function' ? provider : null;
      sdkReady = true;
      window.ym = function () {
        var args = Array.prototype.slice.call(arguments);
        if (state.analytics && args[0] === COUNTER && typeof provider === 'function') {
          try { provider.apply(window, args); } catch (_) {}
        }
      };
      trackPageview();
    };
    script.onerror = function () { if (generation === loadGeneration) sdkReady = false; script.remove(); };
    document.head.appendChild(script);
  }
  function trackPageview() {
    if (!state.analytics || !sdkReady) return;
    var key = location.pathname + location.search + location.hash;
    if (key === lastPageview) return;
    lastPageview = key;
    try { window.ym(COUNTER, 'hit', location.href, { title: document.title }); } catch (_) {}
  }
  function clearProviderCookies() {
    try {
      document.cookie.split(';').forEach(function (part) {
        var name = part.split('=')[0].trim();
        if (!/^_ym/i.test(name)) return;
        document.cookie = name + '=; Max-Age=0; path=/; SameSite=Lax';
        document.cookie = name + '=; Max-Age=0; path=/; domain=' + location.hostname + '; SameSite=Lax';
        document.cookie = name + '=; Max-Age=0; path=/; domain=.' + location.hostname + '; SameSite=Lax';
      });
    } catch (_) {}
  }
  function stopAnalytics() {
    loadGeneration += 1;
    state.analytics = false;
    state.webvisor = false;
    var provider = activeProvider;
    activeProvider = null;
    try { if (sdkReady && provider) provider.call(window, COUNTER, 'destruct'); } catch (_) {}
    queued.length = 0;
    lastPageview = '';
    document.querySelectorAll('script[data-gb-metrika]').forEach(function (node) { node.remove(); });
    sdkReady = false;
    clearProviderCookies();
  }
  function restartAnalytics() {
    loadGeneration += 1;
    var wasEnabled = state.analytics;
    state.analytics = false;
    var provider = activeProvider;
    activeProvider = null;
    try { if (sdkReady && provider) provider.call(window, COUNTER, 'destruct'); } catch (_) {}
    document.querySelectorAll('script[data-gb-metrika]').forEach(function (node) { node.remove(); });
    sdkReady = false;
    queued.length = 0;
    state.analytics = wasEnabled;
    load();
  }
  function denyLocally() {
    stopAnalytics();
    state.analytics = false;
    state.webvisor = false;
    hasDecision = false;
    render();
  }
  function denyAndBroadcast() {
    denyLocally();
    try { revokeChannel && revokeChannel.postMessage({ type: 'revoke' }); } catch (_) {}
  }
  function setConsent(analytics, webvisor) {
    var nextAnalytics = !!analytics;
    var nextWebvisor = nextAnalytics && !!webvisor;
    var webvisorChanged = state.analytics && nextAnalytics && state.webvisor !== nextWebvisor;
    if (!nextAnalytics) stopAnalytics();
    state.analytics = nextAnalytics;
    state.webvisor = nextWebvisor;
    var saved = persist();
    if (!saved && nextAnalytics) {
      stopAnalytics();
      state.analytics = false;
      state.webvisor = false;
      hasDecision = false;
    }
    if (state.analytics) {
      if (webvisorChanged) restartAnalytics();
      else load();
    } else if (!saved) {
      hasDecision = false;
      try { localStorage.removeItem(KEY); } catch (_) {}
      try { revokeChannel && revokeChannel.postMessage({ type: 'revoke' }); } catch (_) {}
    }
    render();
    return saved;
  }
  function isLocalStorage(storage) {
    try { return storage === window.localStorage; } catch (_) { return false; }
  }
  function observeSameTabRevocation() {
    try {
      var prototype = Storage.prototype;
      if (prototype.__gbConsentRevocationObserved) return;
      var remove = prototype.removeItem;
      var clear = prototype.clear;
      Object.defineProperty(prototype, '__gbConsentRevocationObserved', { value: true });
      prototype.removeItem = function (key) {
        var local = isLocalStorage(this);
        var result = remove.apply(this, arguments);
        if (local && String(key) === KEY) denyAndBroadcast();
        return result;
      };
      prototype.clear = function () {
        var local = isLocalStorage(this);
        var result = clear.apply(this, arguments);
        if (local) denyAndBroadcast();
        return result;
      };
    } catch (_) { /* Cross-origin or restricted Storage prototype: storage events still fail closed in peer tabs. */ }
  }
  function connectRevokeChannel() {
    if (revokeChannel || typeof BroadcastChannel !== 'function') return;
    try {
      revokeChannel = new BroadcastChannel('gb.analytics-consent.v1');
      revokeChannel.addEventListener('message', function (event) {
        if (event.data && event.data.type === 'revoke') denyLocally();
      });
    } catch (_) { revokeChannel = null; }
  }
  function el(tag, attrs, text) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (key) { node.setAttribute(key, attrs[key]); });
    if (text) node.textContent = text;
    return node;
  }
  function syncAtlasViewport() {
    var atlas = document.querySelector('.atlas-app');
    if (!atlas || pageRoot !== atlas || pageRoot.parentNode !== document.body) return;
    // The consent region is in normal flow before the full-viewport Atlas.
    // Reserve that exact prelude out of the workspace height so controls near
    // the bottom remain inside the visual viewport instead of below the fold.
    var pageInset = Math.max(0, pageRoot.getBoundingClientRect().top + window.scrollY);
    atlas.style.setProperty('--gb-consent-page-inset', pageInset + 'px');
    if (!atlasViewportSyncBound) {
      window.addEventListener('resize', syncAtlasViewport);
      atlasViewportSyncBound = true;
    }
  }
  function render() {
    if (!menu) {
      var style = el('style');
      // Keep choices equally prominent. The page reserves a 44px slot for
      // the returning visitor's control before this runtime is mounted.
      style.textContent = `
        .gb-consent[hidden],.gb-consent__manage[hidden]{display:none!important}
        .gb-consent,.gb-consent__manage{
          --gb-paper:var(--color-surface,var(--app-surface-solid,#fffcf6));
          --gb-ink:var(--color-text,var(--app-ink,#272323));
          --gb-mark:var(--color-accent,var(--app-accent,#794132));
          --gb-edge:color-mix(in srgb,var(--gb-ink) 18%,var(--gb-paper));
          --gb-soft:color-mix(in srgb,var(--gb-mark) 5%,var(--gb-paper));
          --gb-type:var(--f-ui,system-ui,sans-serif);
          --gb-gutter:30px;
          margin:72px auto 12px;
        }
        @supports not (color:color-mix(in srgb,black,white)){
          .gb-consent,.gb-consent__manage{
            --gb-edge:var(--color-border-strong,#909090);
            --gb-soft:var(--gb-paper);
          }
        }
        .gb-consent-atlas-shell :is(.gb-consent,.gb-consent__manage){
          --gb-paper:var(--atlas-panel,#0d1521);
          --gb-ink:var(--atlas-text,#f0eadf);
          --gb-mark:var(--atlas-gold,#e7c77a);
        }
        .gb-consent-app-shell :is(.gb-consent,.gb-consent__manage){
          --gb-paper:var(--panel,#12121b);
          --gb-ink:var(--txt,#e9e4d6);
          --gb-mark:#edc578;
        }
        .gb-consent{position:relative;z-index:auto;width:min(648px,calc(100% - 24px));box-sizing:border-box}
        /* Atlas has no fixed site masthead and locks page scrolling. */
        .gb-consent-atlas-shell .gb-consent{
          z-index:1;margin:clamp(8px,2vh,16px) auto;
          max-height:calc(100dvh - 32px);overflow:auto;overscroll-behavior:contain;
        }
        .gb-consent-atlas-shell .gb-consent__manage{margin:10px auto}
        .gb-consent__card,.gb-consent__manage{
          box-sizing:border-box;border:1px solid var(--gb-edge);
          background:var(--gb-paper);color:var(--gb-ink);
        }
        .gb-consent__card{
          width:100%;padding:20px 24px;border-radius:18px;text-align:left;
          font:400 15px/1.45 var(--gb-type);
          box-shadow:0 12px 30px -20px #23160630,0 2px 6px #23160608;
        }
        .gb-consent__card h2{
          display:flex;align-items:center;gap:calc(var(--gb-gutter) - 20px);color:inherit;margin:0;text-wrap:balance;
          font:600 1.375rem/1.22 Lora,Georgia,serif;letter-spacing:-.02em;
        }
        .gb-consent__card h2::before,.gb-consent__manage::before{
          content:"";flex:none;width:1em;height:1.12em;background:var(--gb-mark);
          --gb-shield:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 26'%3E%3Cpath d='M12 2C8 4 5 5 2.8 5.5V12C2.8 17.5 6.7 21.3 12 24C17.3 21.3 21.2 17.5 21.2 12V5.5C19 5 16 4 12 2Z' stroke='black' stroke-width='1.8' fill='none' stroke-linejoin='round'/%3E%3Cpath d='M12 12v4' stroke='black' stroke-width='2' stroke-linecap='round'/%3E%3Ccircle cx='12' cy='11' r='2'/%3E%3C/svg%3E");
          -webkit-mask:var(--gb-shield) center/contain no-repeat;
          mask:var(--gb-shield) center/contain no-repeat;
        }
        .gb-consent__card h2::before{width:20px;height:23px}
        .gb-consent__card>p{
          margin:5px 0 8px;text-wrap:pretty;color:color-mix(in srgb,var(--gb-ink) 77%,var(--gb-paper));
          font:400 14px/1.4 var(--gb-type);text-align:left;
        }
        .gb-consent__card>#gb-consent-description{margin-inline-start:var(--gb-gutter);text-wrap:balance}
        .gb-consent__card>p.gb-consent__status:empty{min-height:0;margin:0!important}
        .gb-consent__card>.gb-consent__status:not(:empty){
          margin:10px 0 0;padding:9px 12px;background:var(--gb-soft);
          border-radius:3px 9px 9px 3px;border-inline-start:2px solid var(--gb-mark);color:inherit;
        }
        .gb-consent__option{
          display:flex;position:relative;align-items:center;gap:calc(var(--gb-gutter) - 20px);
          box-sizing:border-box;min-width:0;min-height:44px;overflow-wrap:anywhere;
          color:inherit;cursor:pointer;line-height:1.35;
        }
        .gb-consent__option+.gb-consent__option::before{
          content:"";position:absolute;inset:0 0 auto var(--gb-gutter);height:1px;
          background:var(--gb-edge);opacity:.65;pointer-events:none;
        }
        .gb-consent__option input{
          box-sizing:border-box;flex:none;margin:0;width:20px;height:20px;
          accent-color:var(--gb-mark);cursor:pointer;
        }
        @media(forced-colors:none){
          .gb-consent__option input{
            appearance:none;display:grid;place-items:center;
            border:1px solid var(--gb-mark);border-color:color-mix(in srgb,var(--gb-ink) 50%,var(--gb-paper));
            border-radius:5px;background:var(--gb-paper);
          }
          .gb-consent__option input:checked{background:var(--gb-mark);border-color:var(--gb-mark)}
          .gb-consent__option input:checked::after{
            content:"";width:9px;height:5px;box-sizing:content-box;
            border:solid var(--gb-paper);border-width:0 0 2px 2px;
            transform:translateY(-1px) rotate(-45deg);
          }
        }
        @media(forced-colors:active){
          .gb-consent__manage::before,.gb-consent__card h2::before{display:none}
          .gb-consent__card>#gb-consent-description{margin-inline-start:0}
          .gb-consent__actions button,.gb-consent__manage{border-color:ButtonText}
        }
        .gb-consent__actions{
          display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:12px;
        }
        .gb-consent__actions button,.gb-consent__manage{
          min-width:0;min-height:44px;box-sizing:border-box;
          border:1px solid var(--gb-edge);color:var(--gb-ink);cursor:pointer;
          font:600 14px/1.3 var(--gb-type);white-space:normal;
        }
        .gb-consent__actions button{
          padding:8px 6px;background:var(--gb-soft);border-radius:11px;
          text-wrap:balance;overflow-wrap:anywhere;
        }
        .gb-consent__manage{
          display:flex;position:static;align-items:center;justify-content:center;gap:8px;
          width:max-content;max-width:calc(100% - 24px);padding:6px 16px;
          border-radius:24px;box-shadow:0 2px 5px #23160607;
        }
        .gb-consent__manage::before{font-size:16px}
        @media(hover:hover){
          .gb-consent__option:hover input,.gb-consent__actions button:hover,.gb-consent__manage:hover{border-color:var(--gb-mark)}
          .gb-consent__actions button:hover,.gb-consent__manage:hover{background:color-mix(in srgb,var(--gb-mark) 10%,var(--gb-paper))}
        }
        .gb-consent__actions button:active,.gb-consent__manage:active{border-color:var(--gb-mark)}
        .gb-consent__option input:focus-visible,.gb-consent__actions button:focus-visible,.gb-consent__manage:focus-visible{
          outline:2px solid var(--gb-mark);outline-offset:3px;
        }
        @supports selector(label:has(input:focus-visible)){
          .gb-consent__option:has(input:focus-visible)::after{
            content:"";position:absolute;inset:0 -7px;pointer-events:none;
            border:2px solid var(--gb-mark);border-radius:8px;
          }
          .gb-consent__option input:focus-visible{outline:none}
          .gb-consent__option:has(input:focus-visible)::before,
          .gb-consent__option:has(input:focus-visible)+.gb-consent__option::before{display:none}
        }
        @media(prefers-reduced-motion:no-preference){
          .gb-consent__actions button,.gb-consent__manage{transition:background-color .15s,border-color .15s}
        }
        @media(max-width:520px){
          .gb-consent{width:calc(100% - 20px)}
          .gb-consent__card{padding:14px;font-size:14px;border-radius:15px}
          .gb-consent__card h2{font-size:1.2rem}
          .gb-consent__card>p{margin:5px 0;font-size:13px}
          .gb-consent__option{gap:9px}
          .gb-consent__actions{margin-top:7px;gap:6px}
          .gb-consent__actions button{padding:6px 2px;font-size:13px;border-radius:9px}
        }
        @media(max-width:359px){
          .gb-consent__card{padding:12px}
          .gb-consent__actions button{font-size:12px}
        }
        @media(max-width:319px){.gb-consent__actions{grid-template-columns:1fr}}
        /* Keep the actions within reach in landscape without shrinking their targets. */
        @media(max-height:480px) and (min-width:480px){
          body:is(.gb-consent-atlas-shell,.gb-consent-app-shell) .gb-consent .gb-consent__card{
            display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-items:center;
            column-gap:16px;row-gap:4px;padding:10px 12px;
          }
          body:is(.gb-consent-atlas-shell,.gb-consent-app-shell) .gb-consent .gb-consent__card h2{
            grid-column:1;grid-row:1;font-size:1.05rem;
          }
          body:is(.gb-consent-atlas-shell,.gb-consent-app-shell) .gb-consent .gb-consent__card>#gb-consent-description{
            grid-column:2;grid-row:1;font-size:13px;line-height:1.3;margin:0;
          }
          body:is(.gb-consent-atlas-shell,.gb-consent-app-shell) .gb-consent .gb-consent__option{font-size:14px}
          body:is(.gb-consent-atlas-shell,.gb-consent-app-shell) .gb-consent .gb-consent__option+.gb-consent__option::before{display:none}
          body:is(.gb-consent-atlas-shell,.gb-consent-app-shell) .gb-consent .gb-consent__actions{
            grid-column:1/-1;margin:0;gap:6px;
          }
          body:is(.gb-consent-atlas-shell,.gb-consent-app-shell) .gb-consent .gb-consent__actions button{
            padding:4px;font-size:13px;
          }
          .gb-consent-atlas-shell .gb-consent__status{grid-column:1/-1}
        }
        @media print{.gb-consent,.gb-consent__manage{display:none!important}}
      `;
      if (document.querySelector('.atlas-app')) {
        document.body.classList.add('gb-consent-atlas-shell');
        style.textContent += 'body.gb-consent-atlas-shell .atlas-workspace{height:max(0px,calc(100dvh - var(--atlas-topbar) - var(--gb-consent-page-inset,0px)))}@media(max-width:520px){body.gb-consent-atlas-shell .gb-consent__card{padding:10px}body.gb-consent-atlas-shell .gb-consent__card h2{font-size:1rem;margin-bottom:2px}body.gb-consent-atlas-shell .gb-consent__card>p:not(.gb-consent__status){font-size:13px;line-height:1.35;margin-bottom:5px}body.gb-consent-atlas-shell .gb-consent__option{min-height:44px;font-size:14px}body.gb-consent-atlas-shell .gb-consent__actions{gap:4px;margin-top:6px}body.gb-consent-atlas-shell .gb-consent__status{min-height:1.2em;margin:4px 0 0!important}}';
        // The compact Atlas drawer anchors itself under the topbar at the
        // viewport top (position:fixed; top:var(--atlas-topbar)) while the
        // topbar stays in normal flow. An in-flow manage chip would push that
        // topbar down over the drawer's close target, so on the compact shell
        // the chip floats instead of stacking document flow above the app.
        style.textContent += '@media(max-width:680px){body.gb-consent-atlas-shell .gb-consent__manage{position:fixed;z-index:41;left:50%;bottom:max(6px,env(safe-area-inset-bottom,0px));transform:translateX(-50%);margin:0}}';
      }
      if (document.querySelector('#appframe')) {
        document.body.classList.add('gb-consent-app-shell');
        style.textContent += 'body.gb-consent-app-shell .gb-consent{position:fixed;z-index:40;left:50%;bottom:max(6px,env(safe-area-inset-bottom,0px));transform:translateX(-50%);width:min(620px,calc(100% - 12px));max-height:calc(100dvh - max(6px,env(safe-area-inset-bottom,0px)) - max(6px,env(safe-area-inset-top,0px)));overflow:auto;margin:0}body.gb-consent-app-shell .gb-consent__manage{position:fixed;z-index:40;left:50%;bottom:max(6px,env(safe-area-inset-bottom,0px));transform:translateX(-50%);margin:0}';
        style.textContent += `
          .gb-consent-app-shell .gb-consent__card{
            display:grid;grid-template-columns:repeat(2,minmax(0,1fr));
            column-gap:16px;row-gap:2px;padding:14px;box-shadow:none;
          }
          .gb-consent-app-shell .gb-consent__card>:not(.gb-consent__option){grid-column:1/-1}
          .gb-consent-app-shell .gb-consent__card h2{font-size:1.125rem}
          .gb-consent-app-shell .gb-consent__card>#gb-consent-description{font-size:13px;margin-block:1px 5px}
          .gb-consent-app-shell .gb-consent__option{font-size:14px;line-height:1.3}
          .gb-consent-app-shell .gb-consent__actions{margin-top:6px;gap:6px}
          .gb-consent-app-shell .gb-consent__actions button{font-size:13px;padding:5px 3px}
          @media(min-width:560px){
            .gb-consent-app-shell .gb-consent__option+.gb-consent__option::before{display:none}
          }
          @media(max-width:559px){
            .gb-consent-app-shell .gb-consent__card{grid-template-columns:minmax(0,1fr);padding:12px}
          }
          @media(max-width:359px){
            .gb-consent-app-shell .gb-consent__actions button{font-size:12px}
          }
        `;
      }
      document.head.appendChild(style);
      menu = el('section', { class: 'gb-consent', role: 'region', 'aria-labelledby': 'gb-consent-title', 'aria-describedby': 'gb-consent-description', hidden: '' });
      var card = el('div', { class: 'gb-consent__card' });
      card.appendChild(el('h2', { id: 'gb-consent-title', 'data-gb-no-heading-anchor': '' }, 'Настройки аналитики'));
      card.appendChild(el('p', { id: 'gb-consent-description' }, 'Без вашего согласия аналитика отключена.'));
      var options = el('label', { class: 'gb-consent__option' });
      var analytics = el('input', { type: 'checkbox', id: 'gb-consent-analytics' });
      options.appendChild(analytics); options.appendChild(document.createTextNode(' Разрешить Яндекс Метрику'));
      card.appendChild(options);
      var webvisor = el('label', { class: 'gb-consent__option' });
      var recording = el('input', { type: 'checkbox', id: 'gb-consent-webvisor' });
      webvisor.appendChild(recording); webvisor.appendChild(document.createTextNode(' Отдельно разрешить Webvisor'));
      card.appendChild(webvisor);
      var buttons = el('div', { class: 'gb-consent__actions' });
      var reject = el('button', { type: 'button' }, 'Отклонить');
      var save = el('button', { type: 'button' }, 'Сохранить выбор');
      var accept = el('button', { type: 'button' }, 'Разрешить аналитику');
      var consentStatus = el('p', { class: 'gb-consent__status', role: 'status', 'aria-live': 'polite' });
      function commitChoice(analyticsAllowed, webvisorAllowed) {
        consentStatus.textContent = '';
        if (setConsent(analyticsAllowed, webvisorAllowed)) close();
        else {
          analytics.checked = state.analytics;
          recording.checked = state.webvisor;
          consentStatus.textContent = analyticsAllowed
            ? 'Не удалось надёжно сохранить согласие. Аналитика выключена.'
            : 'Отказ действует в этой вкладке, но не сохранён; другие вкладки могут оставаться активны. Повторите попытку или закройте страницу.';
        }
      }
      reject.addEventListener('click', function () { commitChoice(false, false); });
      save.addEventListener('click', function () { commitChoice(analytics.checked, recording.checked); });
      accept.addEventListener('click', function () { analytics.checked = true; commitChoice(true, recording.checked); });
      buttons.append(reject, save, accept); card.appendChild(buttons); card.appendChild(consentStatus);
      menu.appendChild(card);
      var main = document.querySelector('main, article') || document.body.firstElementChild;
      // Consent is a normal-flow page-level region, never a child of the
      // content element's layout container. A route such as /map/ places main
      // inside a CSS Grid workspace; inserting beside it would create an
      // implicit grid track and collapse the actual application canvas.
      pageRoot = main;
      while (pageRoot && pageRoot.parentNode && pageRoot.parentNode !== document.body) {
        pageRoot = pageRoot.parentNode;
      }
      var host = document.body;
      if (pageRoot && pageRoot.parentNode === host) host.insertBefore(menu, pageRoot);
      else host.appendChild(menu);
      menu.hidden = hasDecision;
      manageButton = el('button', { type: 'button', class: 'gb-consent__manage' }, 'Настройки приватности');
      manageButton.hidden = !hasDecision;
      manageButton.addEventListener('click', open);
      if (pageRoot && pageRoot.parentNode === host) host.insertBefore(manageButton, pageRoot);
      else host.appendChild(manageButton);
      // The postbuild head tag reserved this chip's exact flow block from the
      // first painted frame (decided visitors only). Release it in the same
      // task the chip enters the flow so the layout the browser paints next
      // is identical to the previous frame — no painted box moves, no shift.
      // gb-consent-flow (margin containment for the body box) stays for the
      // life of the document; it also keeps the body still for a visitor who
      // decides mid-page and gets the chip inserted without a reservation.
      if (hasDecision) {
        document.documentElement.classList.add('gb-consent-flow');
        document.documentElement.classList.remove('gb-consent-decided');
      }
      document.addEventListener('keydown', function (event) {
        if (event.key !== 'Escape' || event.defaultPrevented || !menu || menu.hidden) return;
        if (!menu.contains(event.target)) return;
        close();
      });
    }
    menu.hidden = hasDecision;
    manageButton.hidden = !hasDecision;
    menu.querySelector('#gb-consent-analytics').checked = state.analytics;
    menu.querySelector('#gb-consent-webvisor').checked = state.webvisor;
    syncAtlasViewport();
  }
  function open() {
    render();
    settingsOpener = document.activeElement;
    menu.hidden = false;
    manageButton.hidden = true;
    syncAtlasViewport();
    menu.querySelector('#gb-consent-analytics').focus();
  }
  function close() {
    if (menu) menu.hidden = true;
    if (manageButton) manageButton.hidden = false;
    var target = settingsOpener && settingsOpener.isConnected && settingsOpener.getClientRects().length
      ? settingsOpener : (manageButton && manageButton.isConnected && manageButton.getClientRects().length ? manageButton : null);
    settingsOpener = null;
    syncAtlasViewport();
    if (target) target.focus();
  }
  window.addEventListener('storage', function (event) {
    if (!isLocalStorage(event.storageArea)) return;
    if (event.key !== KEY && event.key !== null) return;
    if (event.key === null || event.newValue === null) { denyLocally(); return; }
    var wasEnabled = state.analytics;
    var previousWebvisor = state.webvisor;
    read();
    if (state.analytics) {
      if (wasEnabled && previousWebvisor !== state.webvisor) restartAnalytics();
      else load();
    } else if (wasEnabled) stopAnalytics();
    render();
  });
  connectRevokeChannel();
  window.addEventListener('pagehide', function () {
    if (revokeChannel) { revokeChannel.close(); revokeChannel = null; }
  });
  window.addEventListener('pageshow', connectRevokeChannel);
  observeSameTabRevocation();
  installShim();
  read();
  if (state.analytics) load();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', render, { once: true }); else render();
  window.addEventListener('online', function () { if (state.analytics && !sdkReady) load(); });
  window.addEventListener('popstate', trackPageview);
  window.addEventListener('hashchange', trackPageview);
  document.addEventListener('astro:page-load', trackPageview);
  window.GBConsent = Object.freeze({ open: open, set: setConsent, get: function () { return { analytics: state.analytics, webvisor: state.webvisor }; } });
})();
