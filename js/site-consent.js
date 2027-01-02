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
      style.textContent = '.gb-consent[hidden],.gb-consent__manage[hidden]{display:none!important}.gb-consent{position:relative;z-index:auto;width:min(620px,calc(100% - 24px));max-height:none;overflow:visible;box-sizing:border-box;margin:72px auto 12px}.gb-consent__card{width:100%;box-sizing:border-box;padding:clamp(16px,3vw,24px);border:1px solid var(--color-border,#d9d5ce);border-radius:16px;background:var(--color-surface,#fff);color:var(--color-text,#1a1a1a);box-shadow:0 8px 32px rgba(0,0,0,.18);font:16px/1.5 system-ui,sans-serif}.gb-consent__card h2{margin:0 0 6px;font-size:1.2rem}.gb-consent__card p{margin:0 0 10px}.gb-consent__status:empty{min-height:0;margin:0!important}.gb-consent__status{min-height:1.4em;margin:8px 0 0!important;color:var(--color-text-muted,#5b554e);font-size:.9em}.gb-consent__option{display:flex;align-items:center;gap:10px;min-height:42px}.gb-consent__option input{width:20px;height:20px;accent-color:var(--color-accent,#7a2e2e)}.gb-consent__actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}.gb-consent__actions button,.gb-consent__manage{font:600 15px/1.2 system-ui,sans-serif;border:1px solid var(--color-border-strong,#bbb);border-radius:8px;padding:11px 14px;min-height:44px;background:var(--color-surface,#fff);color:var(--color-text,#1a1a1a);cursor:pointer}.gb-consent__actions button:focus-visible,.gb-consent__manage:focus-visible{outline:3px solid #a66b2b;outline-offset:2px}.gb-consent__manage{display:block;position:static;margin:72px auto 12px;box-shadow:0 2px 10px rgba(0,0,0,.12)}';
      style.textContent += '@media(max-width:520px){' +
        '.gb-consent{width:calc(100% - 20px)}' +
        '.gb-consent__card{padding:10px}' +
        '.gb-consent__card h2{font-size:1.05rem;margin-bottom:2px}' +
        '.gb-consent__card>p{font-size:15px;line-height:1.35;margin-bottom:4px}' +
        '.gb-consent__option{min-height:44px;font-size:15px;gap:6px}' +
        '.gb-consent__actions{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;margin-top:6px}' +
        '.gb-consent__actions button{min-width:0;padding:6px 2px;font-size:14px;white-space:normal;overflow-wrap:anywhere}' +
        '}' +
        '@media(max-width:319px){.gb-consent__actions{grid-template-columns:1fr}}' +
        '@media print{.gb-consent,.gb-consent__manage{display:none!important}}';
      if (document.querySelector('.atlas-app')) {
        document.body.classList.add('gb-consent-atlas-shell');
        style.textContent += 'body.gb-consent-atlas-shell .atlas-workspace{height:max(0px,calc(100dvh - var(--atlas-topbar) - var(--gb-consent-page-inset,0px)))}@media(max-width:520px){body.gb-consent-atlas-shell .gb-consent{margin:8px auto}body.gb-consent-atlas-shell .gb-consent__card{padding:10px}body.gb-consent-atlas-shell .gb-consent__card h2{font-size:1rem;margin-bottom:2px}body.gb-consent-atlas-shell .gb-consent__card>p:not(.gb-consent__status){font-size:13px;line-height:1.35;margin-bottom:5px}body.gb-consent-atlas-shell .gb-consent__option{min-height:34px;font-size:14px}body.gb-consent-atlas-shell .gb-consent__actions{gap:4px;margin-top:6px}body.gb-consent-atlas-shell .gb-consent__status{min-height:1.2em;margin:4px 0 0!important}}';
        // The compact Atlas drawer anchors itself under the topbar at the
        // viewport top (position:fixed; top:var(--atlas-topbar)) while the
        // topbar stays in normal flow. An in-flow manage chip would push that
        // topbar down over the drawer's close target, so on the compact shell
        // the chip floats instead of stacking document flow above the app.
        style.textContent += '@media(max-width:680px){body.gb-consent-atlas-shell .gb-consent__manage{position:fixed;z-index:41;left:50%;bottom:max(6px,env(safe-area-inset-bottom,0px));transform:translateX(-50%);margin:0}}';
      }
      if (document.querySelector('#appframe')) {
        document.body.classList.add('gb-consent-app-shell');
        style.textContent += 'body.gb-consent-app-shell .gb-consent{position:fixed;z-index:40;left:50%;bottom:max(6px,env(safe-area-inset-bottom,0px));transform:translateX(-50%);width:min(620px,calc(100% - 12px));max-height:calc(100dvh - 12px);overflow:auto;margin:0}body.gb-consent-app-shell .gb-consent__manage{position:fixed;z-index:40;left:50%;bottom:max(6px,env(safe-area-inset-bottom,0px));transform:translateX(-50%);margin:0}body.gb-consent-app-shell .gb-consent__card{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:8px;row-gap:2px;padding:8px;box-shadow:none}body.gb-consent-app-shell .gb-consent__card h2,body.gb-consent-app-shell .gb-consent__card>p:not(.gb-consent__status),body.gb-consent-app-shell .gb-consent__actions,body.gb-consent-app-shell .gb-consent__status{grid-column:1/-1}body.gb-consent-app-shell .gb-consent__card h2{font-size:1rem;margin:0}body.gb-consent-app-shell .gb-consent__card>p:not(.gb-consent__status){font-size:12px;line-height:1.3;margin:0 0 2px}body.gb-consent-app-shell .gb-consent__option{gap:4px;min-height:34px;font-size:12px;line-height:1.2}body.gb-consent-app-shell .gb-consent__option input{width:16px;height:16px;flex:none}body.gb-consent-app-shell .gb-consent__actions{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;margin-top:4px}body.gb-consent-app-shell .gb-consent__actions button{font-size:12px;line-height:1.15;padding:5px 3px;min-height:38px}body.gb-consent-app-shell .gb-consent__status{min-height:0;margin:2px 0 0!important;font-size:11px}';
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
  if (document.body && document.currentScript?.hasAttribute('data-gb-first-flow')) render();
  else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', render, { once: true });
  else render();
  window.addEventListener('online', function () { if (state.analytics && !sdkReady) load(); });
  window.addEventListener('popstate', trackPageview);
  window.addEventListener('hashchange', trackPageview);
  document.addEventListener('astro:page-load', trackPageview);
  window.GBConsent = Object.freeze({ open: open, set: setConsent, get: function () { return { analytics: state.analytics, webvisor: state.webvisor }; } });
})();
