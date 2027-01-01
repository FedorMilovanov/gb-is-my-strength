/* Arena preview only. Production must use GB Reader/platform owners. */
(function () {
  'use strict';
  var root = document.documentElement;
  // One canonical owner for theme and reading preferences.
  var editionTheme = document.getElementById('editionTheme');
  var owner = window.GBReaderPreferences;
  if (editionTheme && owner) {
    function sync(prefs) { editionTheme.value = prefs.theme; }
    sync(owner.get());
    owner.subscribe(sync);
    editionTheme.addEventListener('change', function () {
      owner.setTheme(editionTheme.value, {source:'music-edition'});
    });
    window.addEventListener('pageshow', function () { sync(owner.get()); });
  }

  // The same disclosure controller owns both navigation bars, without competing listeners.
  var disclosures = [];
  function disclosure(buttonId, panelId, ready, breakpoint) {
    var button = document.getElementById(buttonId), panel = document.getElementById(panelId);
    if (!button || !panel) return;
    var menuName = buttonId === 'dBurger' ? 'меню отдела' : 'меню проекта';
    function set(open, restore) {
      panel.classList.toggle('is-open', open);
      button.setAttribute('aria-expanded', String(open));
      button.setAttribute('aria-label', (open ? 'Закрыть ' : 'Открыть ') + menuName);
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
  window.GBMusicPreview = {openDialog:openDialog,closeDialog:closeDialog};
  root.setAttribute('data-music-preview-ready','');
})();
