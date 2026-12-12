/* Central, fail-closed analytics consent boundary for all emitted site shells. */
(function () {
  'use strict';
  var KEY = 'gb.analytics-consent.v1';
  var COUNTER = 108779157;
  var state = { analytics: false, webvisor: false };
  var hasDecision = false;
  var sdkReady = false;
  var queued = [];
  var lastPageview = '';
  var menu;

  function read() {
    try {
      var value = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (value && value.version === 1 && typeof value.analytics === 'boolean') {
        hasDecision = true;
        state.analytics = value.analytics;
        state.webvisor = value.analytics && value.webvisor === true;
      }
    } catch (_) { state.analytics = false; state.webvisor = false; }
  }
  function persist() {
    try {
      localStorage.setItem(KEY, JSON.stringify({ version: 1, analytics: state.analytics, webvisor: state.analytics && state.webvisor }));
      hasDecision = true;
      return true;
    } catch (_) { return false; }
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
    var script = document.createElement('script');
    script.async = true;
    script.dataset.gbMetrika = 'true';
    script.src = 'https://mc.yandex.ru/metrika/tag.js?id=' + COUNTER;
    script.onload = function () {
      if (!state.analytics) { script.remove(); return; }
      var provider = window.ym;
      sdkReady = true;
      window.ym = function () {
        var args = Array.prototype.slice.call(arguments);
        if (state.analytics && args[0] === COUNTER && typeof provider === 'function') {
          try { provider.apply(window, args); } catch (_) {}
        }
      };
      trackPageview();
    };
    script.onerror = function () { sdkReady = false; script.remove(); };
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
    try { if (sdkReady && window.ym) window.ym(COUNTER, 'destruct'); } catch (_) {}
    state.analytics = false;
    state.webvisor = false;
    queued.length = 0;
    document.querySelectorAll('script[data-gb-metrika]').forEach(function (node) { node.remove(); });
    sdkReady = false;
    clearProviderCookies();
  }
  function setConsent(analytics, webvisor) {
    if (!analytics) stopAnalytics();
    state.analytics = !!analytics;
    state.webvisor = state.analytics && !!webvisor;
    var saved = persist();
    if (state.analytics) load();
    render();
    return saved;
  }
  function el(tag, attrs, text) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (key) { node.setAttribute(key, attrs[key]); });
    if (text) node.textContent = text;
    return node;
  }
  function render() {
    if (!menu) {
      var style = el('style');
      style.textContent = '.gb-consent[hidden]{display:none}.gb-consent{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:end center;background:rgba(12,14,18,.42);padding:clamp(12px,4vw,32px);box-sizing:border-box}.gb-consent__card{width:min(100%,620px);box-sizing:border-box;padding:clamp(20px,4vw,30px);border:1px solid var(--color-border,#d9d5ce);border-radius:18px;background:var(--color-surface,#fff);color:var(--color-text,#1a1a1a);box-shadow:0 18px 60px rgba(0,0,0,.24);font:16px/1.55 system-ui,sans-serif}.gb-consent__card h2{margin:0 0 8px;font-size:1.35rem}.gb-consent__card p{margin:0 0 16px}.gb-consent__option{display:flex;align-items:center;gap:10px;min-height:44px}.gb-consent__option input{width:20px;height:20px;accent-color:var(--color-accent,#7a2e2e)}.gb-consent__actions{display:flex;flex-wrap:wrap;gap:10px;margin-top:18px}.gb-consent__actions button,.gb-consent__manage{font:600 15px/1.2 system-ui,sans-serif;border:1px solid var(--color-border-strong,#bbb);border-radius:9px;padding:12px 16px;min-height:44px;background:var(--color-surface,#fff);color:var(--color-text,#1a1a1a);cursor:pointer}.gb-consent__actions button:focus-visible,.gb-consent__manage:focus-visible{outline:3px solid #a66b2b;outline-offset:2px}.gb-consent__manage{position:fixed;z-index:2147482000;right:12px;bottom:12px;box-shadow:0 2px 10px rgba(0,0,0,.12)}@media(max-width:520px){.gb-consent{align-items:end;padding:10px}.gb-consent__actions{display:grid;grid-template-columns:1fr}.gb-consent__actions button{width:100%}}';
      document.head.appendChild(style);
      menu = el('section', { class: 'gb-consent', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'gb-consent-title', 'aria-describedby': 'gb-consent-description', hidden: '' });
      var card = el('div', { class: 'gb-consent__card' });
      card.appendChild(el('h2', { id: 'gb-consent-title' }, 'Настройки аналитики'));
      card.appendChild(el('p', { id: 'gb-consent-description' }, 'Аналитика отключена, пока вы сами её не разрешите. Отказ доступен так же просто, как согласие.'));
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
      reject.addEventListener('click', function () { setConsent(false, false); menu.hidden = true; });
      save.addEventListener('click', function () { setConsent(analytics.checked, webvisor.checked); menu.hidden = true; });
      accept.addEventListener('click', function () { analytics.checked = true; setConsent(true, webvisor.checked); menu.hidden = true; });
      buttons.append(reject, save, accept); card.appendChild(buttons);
      menu.appendChild(card); document.body.appendChild(menu);
      menu.hidden = hasDecision;
      var manage = el('button', { type: 'button', class: 'gb-consent__manage' }, 'Настройки приватности');
      manage.addEventListener('click', open); document.body.appendChild(manage);
      if (!hasDecision) reject.focus();
      document.addEventListener('keydown', function (event) {
        if (!menu || menu.hidden) return;
        if (event.key === 'Escape') { menu.hidden = true; manage.focus(); return; }
        if (event.key !== 'Tab') return;
        var focusable = Array.prototype.slice.call(menu.querySelectorAll('button,input')).filter(function (node) { return !node.disabled; });
        var first = focusable[0], last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      });
    }
    menu.querySelector('#gb-consent-analytics').checked = state.analytics;
    menu.querySelector('#gb-consent-webvisor').checked = state.webvisor;
  }
  function open() { render(); menu.hidden = false; menu.querySelector('#gb-consent-analytics').focus(); }
  window.addEventListener('storage', function (event) { if (event.key === KEY) { var wasEnabled = state.analytics; read(); if (state.analytics) load(); else if (wasEnabled) stopAnalytics(); render(); } });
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
