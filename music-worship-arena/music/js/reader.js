/* ============================================================
   READER ENGINE — единый движок чтения GB (прототип отдела):
   оглавление со скроллспаем и метро-треком прогресса, меню
   разделов с фильтром, настройки (тема/кегль), окно источника,
   поделиться/печать, мобильные выдвижные панели.
   Одна инициализация на DOM, без внешних зависимостей.
   ============================================================ */
(function () {
  'use strict';
  var doc = document.documentElement;
  var reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- предпочтения чтения (единый ключ) ---------- */
  var PREFS_KEY = 'gb-reader-prefs';
  var steps = [0.88, 1, 1.12, 1.25];
  var prefs = { theme: 'day', size: 1 };
  try {
    var saved = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
    if (saved && typeof saved === 'object') {
      if (['day', 'sepia', 'night'].indexOf(saved.theme) >= 0) prefs.theme = saved.theme;
      if ([0, 1, 2, 3].indexOf(saved.size) >= 0) prefs.size = saved.size;
    }
  } catch (e) { /* noop */ }

  function savePrefs() {
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch (e) { /* noop */ }
  }
  function applyTheme(theme) {
    prefs.theme = theme;
    doc.setAttribute('data-theme', theme);
    document.querySelectorAll('[data-theme-set]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-theme-set') === theme));
    });
    savePrefs();
  }
  function applySize(idx) {
    prefs.size = idx;
    doc.style.setProperty('--read-scale', String(steps[idx]));
    var out = document.getElementById('rdsSizeOut');
    if (out) out.textContent = Math.round(steps[idx] * 100) + '%';
    savePrefs();
  }

  /* ---------- утилиты оверлеев ---------- */
  var lastFocus = null;
  function openLayer(el, backdrop) {
    if (!el) return;
    lastFocus = document.activeElement;
    el.hidden = false;
    if (backdrop) backdrop.hidden = false;
    requestAnimationFrame(function () {
      el.classList.add('is-open');
      if (backdrop) backdrop.classList.add('is-open');
      el.setAttribute('aria-hidden', 'false');
      el.removeAttribute('inert');
    });
  }
  function closeLayer(el, backdrop) {
    if (!el || el.hidden) return;
    el.classList.remove('is-open');
    el.setAttribute('aria-hidden', 'true');
    el.setAttribute('inert', '');
    if (backdrop) backdrop.classList.remove('is-open');
    var delay = reduceMotion ? 0 : 260;
    setTimeout(function () {
      if (!el.classList.contains('is-open')) el.hidden = true;
      /* backdrop гасим только когда не осталось открытых слоёв
         (гонка: меню закрыто, настройки открыты в тот же момент) */
      if (backdrop && !anyLayerOpen()) backdrop.hidden = true;
    }, delay);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  function anyLayerOpen() {
    return ['hMobileNav', 'rdsSheet', 'hrail'].some(function (id) {
      var el = document.getElementById(id);
      return el && el.classList.contains('is-open');
    });
  }

  /* ---------- меню разделов + фильтр ---------- */
  var menu = document.getElementById('hMobileNav');
  var backdrop = document.getElementById('hMobileBackdrop');
  document.querySelectorAll('[data-open-menu]').forEach(function (btn) {
    btn.addEventListener('click', function () { openLayer(menu, backdrop); });
  });
  if (menu) {
    menu.addEventListener('click', function (e) {
      if (e.target.closest('a')) closeLayer(menu, backdrop);
    });
    var filter = document.getElementById('gbSiteMenuFilter');
    var status = document.getElementById('gbSiteMenuFilterStatus');
    var clearBtn = document.querySelector('[data-gb-menu-clear]');
    function applyFilter() {
      var q = (filter.value || '').trim().toLowerCase();
      var shown = 0, total = 0;
      menu.querySelectorAll('a[data-gb-menu-section]').forEach(function (a) {
        total += 1;
        var hit = !q || a.textContent.toLowerCase().indexOf(q) >= 0;
        a.style.display = hit ? '' : 'none';
        if (hit) shown += 1;
      });
      menu.querySelectorAll('[data-gb-menu-group-title]').forEach(function (h) {
        var group = h.getAttribute('data-gb-menu-group-title');
        var any = menu.querySelectorAll('a[data-gb-menu-group="' + group + '"]:not([style*="display: none"])').length;
        h.style.display = !q || any ? '' : 'none';
      });
      if (status) status.textContent = q ? ('Найдено: ' + shown + ' из ' + total) : ('Всего разделов: ' + total);
      if (clearBtn) clearBtn.hidden = !q;
    }
    if (filter) {
      filter.addEventListener('input', applyFilter);
      filter.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { filter.value = ''; applyFilter(); }
      });
    }
    if (clearBtn) clearBtn.addEventListener('click', function () {
      filter.value = ''; applyFilter(); filter.focus();
    });
  }
  if (backdrop) {
    backdrop.addEventListener('click', function () {
      closeLayer(menu, backdrop);
      closeLayer(document.getElementById('rdsSheet'), backdrop);
      closeDrawer();
    });
  }

  /* ---------- настройки чтения ---------- */
  var sheet = document.getElementById('rdsSheet');
  document.querySelectorAll('[data-open-settings]').forEach(function (btn) {
    btn.addEventListener('click', function () { openLayer(sheet, backdrop); });
  });
  if (sheet) {
    sheet.querySelectorAll('.rds-close').forEach(function (b) {
      b.addEventListener('click', function () { closeLayer(sheet, backdrop); });
    });
    sheet.querySelectorAll('[data-theme-set]').forEach(function (b) {
      b.addEventListener('click', function () { applyTheme(b.getAttribute('data-theme-set')); });
    });
    sheet.querySelectorAll('[data-size-set]').forEach(function (b) {
      b.addEventListener('click', function () {
        var d = b.getAttribute('data-size-set') === '+' ? 1 : -1;
        applySize(Math.max(0, Math.min(steps.length - 1, prefs.size + d)));
      });
    });
  }

  /* ---------- правая панель: переключение отрывков ---------- */
  document.querySelectorAll('.rp-chip[data-passage]').forEach(function (chip) {
    chip.addEventListener('click', function () {
      var id = chip.getAttribute('data-passage');
      document.querySelectorAll('.rp-chip[data-passage]').forEach(function (c) {
        c.classList.toggle('is-on', c === chip);
      });
      document.querySelectorAll('.rp-passage[data-passage]').forEach(function (p) {
        p.classList.toggle('is-on', p.getAttribute('data-passage') === id);
      });
    });
  });

  /* ---------- действия рейла: назад / поделиться / печать ---------- */
  var back = document.getElementById('hrailBack');
  if (back) back.addEventListener('click', function () {
    if (history.length > 1) history.back();
    else location.href = back.getAttribute('data-home-href') || '../index.html';
  });

  var toastEl = document.getElementById('rdToast');
  var toastTimer = 0;
  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('is-on'); }, 2200);
  }

  var shareBtn = document.getElementById('hrailShare');
  if (shareBtn) shareBtn.addEventListener('click', function () {
    var data = { title: document.title, url: location.href };
    if (navigator.share) {
      navigator.share(data).catch(function () { /* отменено */ });
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(location.href).then(function () { toast('Ссылка скопирована'); });
    } else {
      toast(location.href);
    }
  });
  document.querySelectorAll('[data-action="print"]').forEach(function (b) {
    b.addEventListener('click', function () { window.print(); });
  });

  /* ---------- мобильные панели ---------- */
  var rail = document.getElementById('hrail');
  function openDrawer() {
    if (rail) {
      rail.classList.add('is-open');
      if (backdrop) { backdrop.hidden = false; requestAnimationFrame(function () { backdrop.classList.add('is-open'); }); }
    }
  }
  function closeDrawer() {
    if (rail && rail.classList.contains('is-open')) {
      rail.classList.remove('is-open');
      if (backdrop) backdrop.classList.remove('is-open');
      setTimeout(function () {
        if (backdrop && !anyLayerOpen()) backdrop.hidden = true;
      }, reduceMotion ? 0 : 260);
    }
  }
  var mMenu = document.getElementById('mMenu');
  if (mMenu) mMenu.addEventListener('click', function () { openLayer(menu, backdrop); });
  var mToc = document.getElementById('mToc');
  if (mToc) mToc.addEventListener('click', openDrawer);
  var mAa = document.getElementById('mAa');
  if (mAa) mAa.addEventListener('click', function () { openLayer(sheet, backdrop); });
  var mTop = document.getElementById('mTop');
  if (mTop) mTop.addEventListener('click', function () {
    scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
  });

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    closeLayer(menu, backdrop);
    closeLayer(sheet, backdrop);
    closeDrawer();
  });

  /* ---------- скроллспай + прогресс ---------- */
  var tocLinks = [].slice.call(document.querySelectorAll('#hrailToc a[href^="#"]'));
  var tocItems = tocLinks.map(function (a) {
    return { a: a, li: a.closest('li'), id: a.getAttribute('href').slice(1) };
  });
  var headings = tocItems.map(function (it) {
    return document.getElementById(it.id);
  }).filter(Boolean);
  var trackFill = document.querySelector('.hrail-track i');
  var progressBar = document.getElementById('readProgress');
  var toTop = document.getElementById('toTop');
  var article = document.querySelector('.rd-article');
  var ticking = false;

  function update() {
    ticking = false;
    var y = (window.scrollY || 0) + 150;
    var active = -1;
    headings.forEach(function (h, i) {
      if (h.getBoundingClientRect().top + window.scrollY <= y) active = i;
    });
    tocItems.forEach(function (it, i) {
      if (!it.li) return;
      it.li.classList.toggle('hrail-act', i === active);
      it.li.classList.toggle('hrail-passed', i < active);
      if (i === active) it.a.setAttribute('aria-current', 'location');
      else it.a.removeAttribute('aria-current');
    });
    if (article) {
      var span = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      var p = Math.max(0, Math.min(1, (window.scrollY || 0) / span));
      if (trackFill) trackFill.style.setProperty('--track-progress', p);
      if (progressBar) progressBar.style.width = (p * 100).toFixed(1) + '%';
    }
    if (toTop) toTop.classList.toggle('is-shown', (window.scrollY || 0) > 600);
  }
  function onScroll() {
    if (!ticking) { ticking = true; requestAnimationFrame(update); }
  }
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);
  update();

  /* ---------- наверх ---------- */
  if (toTop) toTop.addEventListener('click', function () {
    scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
  });

  /* ---------- закрытие выдвижного рейла по клику якоря (моб.) ---------- */
  if (rail) rail.addEventListener('click', function (e) {
    if (e.target.closest('#hrailToc a') && rail.classList.contains('is-open')) closeDrawer();
  });

  /* ---------- инициализация предпочтений ---------- */
  applyTheme(prefs.theme);
  applySize(prefs.size);
})();
