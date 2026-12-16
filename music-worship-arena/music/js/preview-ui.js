/* Arena preview only. Production must use GB Reader/platform owners. */
(function () {
  'use strict';
  var root = document.documentElement;
  var PREFS = 'gb:arena:music:preferences:v1';
  function read(key) {
    try { var v = JSON.parse(localStorage.getItem(key) || '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
    catch (_) { return {}; }
  }
  function validTheme(v) { return ['light','sepia','dark'].indexOf(v) !== -1; }
  function validScale(v) { return typeof v === 'number' && Number.isFinite(v) && v >= .8 && v <= 1.6; }
  function preferences() {
    var local = read(PREFS), canonical = read('gb:reader-preferences:v1');
    var dark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    return {
      theme: validTheme(local.theme) ? local.theme : validTheme(canonical.theme) ? canonical.theme : dark ? 'dark' : 'light',
      fontScale: validScale(local.fontScale) ? local.fontScale : validScale(canonical.fontScale) ? canonical.fontScale : 1
    };
  }
  function setPreferences(patch) {
    var next = read(PREFS);
    if (validTheme(patch.theme)) next.theme = patch.theme;
    if (validScale(patch.fontScale)) next.fontScale = patch.fontScale;
    try { localStorage.setItem(PREFS, JSON.stringify(next)); } catch (_) {}
    return preferences();
  }
  function bookmarkKey(id) { return 'gb:arena:music:bookmark:v1:' + encodeURIComponent(id); }
  function getBookmark(id) {
    try { return localStorage.getItem(bookmarkKey(id)) === '1'; } catch (_) { return false; }
  }
  function setBookmark(id, value) {
    try { localStorage.setItem(bookmarkKey(id), value ? '1' : '0'); } catch (_) {}
  }

  // Editorial pages share the same preference store as the article reader.
  var editionTheme = document.getElementById('editionTheme');
  if (editionTheme) {
    function applyEditionTheme(theme) {
      root.setAttribute('data-theme', theme);
      editionTheme.value = theme;
    }
    applyEditionTheme(preferences().theme);
    editionTheme.addEventListener('change', function () {
      if (!validTheme(editionTheme.value)) return;
      var theme = editionTheme.value;
      setPreferences({theme:theme});
      applyEditionTheme(theme);
    });
  }

  // The same disclosure controller owns both navigation bars, without competing listeners.
  var disclosures = [];
  function disclosure(buttonId, panelId, ready, breakpoint) {
    var button = document.getElementById(buttonId), panel = document.getElementById(panelId);
    if (!button || !panel) return;
    function set(open, restore) {
      panel.classList.toggle('is-open', open);
      button.setAttribute('aria-expanded', String(open));
      button.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
      if (restore) button.focus();
    }
    function close(restore) { if (panel.classList.contains('is-open')) set(false, restore); }
    disclosures.push(close);
    button.addEventListener('click', function () {
      var open = !panel.classList.contains('is-open');
      if (open) disclosures.forEach(function (other) { if (other !== close) other(false); });
      set(open, false);
    });
    panel.addEventListener('click', function (e) { if (e.target.closest('a')) close(false); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !e.defaultPrevented && !active && panel.classList.contains('is-open')) { e.preventDefault(); close(true); }
    });
    if (window.matchMedia) {
      var media = window.matchMedia('(min-width: ' + breakpoint + 'px)');
      var reset = function (e) { if (e.matches) close(false); };
      if (media.addEventListener) media.addEventListener('change', reset);
      else if (media.addListener) media.addListener(reset);
    }
    root.setAttribute(ready, '');
  }
  disclosure('dBurger','dPanel','data-music-nav-ready',901);
  disclosure('burger','mobilePanel','data-psalm-nav-ready',721);

  // The canonical platform owns focus, inert claims, Escape and scroll locks.
  var active = null;
  var runtime = window.OverlayRuntime;
  var ownerId = 'music-preview-dialog';
  function finishDialog(state) {
    if (active !== state) return;
    active = null;
    if (state.trigger && state.trigger.hasAttribute('aria-controls')) state.trigger.setAttribute('aria-expanded','false');
    state.el.classList.remove('is-open');
    state.el.hidden = true;
    if (state.backdrop) { state.backdrop.classList.remove('is-open'); state.backdrop.hidden = true; }
  }
  function closeDialog(el, restore) {
    if (!active || (el && active.el !== el)) return false;
    var state = active;
    runtime.close(ownerId, 'music-close', {restoreFocus:restore !== false});
    finishDialog(state);
    return true;
  }
  function openDialog(el, opts) {
    if (!el || !runtime) return false;
    opts = opts || {};
    if (active && active.el === el) return true;
    var trigger = opts.trigger || document.activeElement;
    if (active) { trigger = active.trigger; closeDialog(null, false); }
    var state = {el:el, backdrop:opts.backdrop || null, trigger:trigger};
    var inertTargets = [];
    var node = el;
    while (node && node !== document.body) {
      var parent = node.parentElement;
      if (!parent) break;
      Array.prototype.forEach.call(parent.children,function (n) {
        if (n !== node && n !== state.backdrop && !n.hasAttribute('inert')) inertTargets.push(n);
      });
      node = parent;
    }
    active = state;
    if (trigger && trigger.hasAttribute('aria-controls')) trigger.setAttribute('aria-expanded','true');
    el.hidden = false;
    el.classList.add('is-open');
    if (state.backdrop) { state.backdrop.hidden = false; state.backdrop.classList.add('is-open'); }
    var initial = opts.initial && el.querySelector(opts.initial);
    runtime.open(ownerId, {element:el, opener:trigger, focusTarget:initial || null,
      inertTargets:inertTargets, onRequestClose:function () { closeDialog(el); return false; },
      closeOnEscape:true, trapFocus:true, lockScroll:true, restoreFocus:true});
    return true;
  }
  document.addEventListener('gb:overlay-close', function () {
    if (active && !runtime.isOpen(ownerId)) finishDialog(active);
  });
  window.GBMusicPreview = {preferences:preferences,setPreferences:setPreferences,getBookmark:getBookmark,setBookmark:setBookmark,openDialog:openDialog,closeDialog:closeDialog};
  root.setAttribute('data-music-preview-ready','');
})();
