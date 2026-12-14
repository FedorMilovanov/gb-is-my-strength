/* ============================================================
   GBS ENGINE — клиентская механика серийного ридера GB (канон
   GillSeriesRail / floating-cluster-controller): кольцо прогресса
   (r=18, dasharray 113), «Сейчас читаете» — полоса части, трек
   оглавления с точками и проходом, сворачивание оглавления
   (gb:rail:toc-collapsed), сворачивание рейла (gb:rail:folded),
   тема день/ночь, поиск → меню разделов, PLAY-заглушка со
   скоростью 1×, закладка с пружиной, наверх, bottom-sheet на мобиле.
   ============================================================ */
(function () {
  'use strict';
  var doc = document.documentElement;
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- предпочтения (единый ключ канона) ---------- */
  var PREFS = 'gb-reader-prefs';
  var steps = [0.88, 1, 1.12, 1.25];
  var prefs = { theme: 'light', size: 1, saved: false };
  try {
    var s = JSON.parse(localStorage.getItem(PREFS) || '{}');
    if (s && typeof s === 'object') {
      if (s.theme === 'dark' || s.theme === 'light') prefs.theme = s.theme;
      if ([0, 1, 2, 3].indexOf(s.size) >= 0) prefs.size = s.size;
      prefs.saved = !!s.saved;
    }
  } catch (e) { /* noop */ }
  function save() { try { localStorage.setItem(PREFS, JSON.stringify(prefs)); } catch (e) { /* noop */ } }

  function applyTheme(theme) {
    prefs.theme = theme;
    doc.classList.toggle('dark', theme === 'dark');
    document.querySelectorAll('[data-theme-set]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-theme-set') === theme));
    });
    var t = document.querySelector('.gb-theme-toggle');
    if (t) t.setAttribute('aria-pressed', String(theme === 'dark'));
    save();
  }
  function applySize(i) {
    prefs.size = i;
    doc.style.setProperty('--read-scale', String(steps[i]));
    var out = document.getElementById('rdsSizeOut');
    if (out) out.textContent = Math.round(steps[i] * 100) + '%';
    save();
  }

  /* ---------- toast ---------- */
  var toastEl = document.getElementById('rdToast');
  var toastTimer = 0;
  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('is-on'); }, 2200);
  }

  /* ---------- оверлеи (меню разделов / bottom-sheet) ---------- */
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
    setTimeout(function () {
      if (!el.classList.contains('is-open')) el.hidden = true;
      if (backdrop && !document.querySelector('.h-mobile-nav.is-open, .gbs2-sheet-panel.is-open')) backdrop.hidden = true;
    }, reduce ? 0 : 300);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  var menu = document.getElementById('hMobileNav');
  var backdrop = document.getElementById('hMobileBackdrop');
  document.querySelectorAll('[data-open-menu]').forEach(function (b) {
    b.addEventListener('click', function () { openMenu(false); });
  });
  function openMenu(focusFilter) {
    openLayer(menu, backdrop);
    if (focusFilter) {
      var f = document.getElementById('gbSiteMenuFilter');
      if (f) setTimeout(function () { f.focus(); }, 60);
    }
  }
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
        var g = h.getAttribute('data-gb-menu-group-title');
        var any = menu.querySelectorAll('a[data-gb-menu-group="' + g + '"]:not([style*="display: none"])').length;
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
  if (backdrop) backdrop.addEventListener('click', function () {
    closeLayer(menu, backdrop);
    closeLayer(document.getElementById('gbsSheet'), backdrop);
    closeLayer(document.getElementById('rdsSheet'), backdrop);
  });

  /* ---------- bottom-sheet: оглавление / настройки ---------- */
  var sheet = document.getElementById('gbsSheet');
  var rdsSheet = document.getElementById('rdsSheet');
  document.querySelectorAll('[data-open-sheet]').forEach(function (b) {
    b.addEventListener('click', function () { openLayer(sheet, backdrop); });
  });
  document.querySelectorAll('[data-open-settings]').forEach(function (b) {
    b.addEventListener('click', function () { openLayer(rdsSheet, backdrop); });
  });
  [sheet, rdsSheet].forEach(function (sh) {
    if (!sh) return;
    sh.addEventListener('click', function (e) {
      if (e.target.closest('.gbs2-sheet-close') || e.target.closest('a[href^="#"]')) closeLayer(sh, backdrop);
    });
    if (sh === rdsSheet) {
      sh.querySelectorAll('[data-theme-set]').forEach(function (b) {
        b.addEventListener('click', function () { applyTheme(b.getAttribute('data-theme-set')); });
      });
      sh.querySelectorAll('[data-size-set]').forEach(function (b) {
        b.addEventListener('click', function () {
          var d = b.getAttribute('data-size-set') === '+' ? 1 : -1;
          applySize(Math.max(0, Math.min(steps.length - 1, prefs.size + d)));
        });
      });
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    closeLayer(menu, backdrop);
    closeLayer(sheet, backdrop);
    closeLayer(rdsSheet, backdrop);
  });

  /* ---------- рейл: назад / свернуть / оглавление части ---------- */
  var back = document.getElementById('gbsBack');
  if (back) back.addEventListener('click', function () {
    if (history.length > 1) history.back();
    else location.href = back.getAttribute('data-home-href') || '../index.html';
  });

  var rail = document.getElementById('gbsRail');
  // канон: компактность рейла живёт в sessionStorage (gb:reader-integrated-rail:compact)
  try { localStorage.removeItem('gb:rail:folded'); localStorage.removeItem('gb:rail:toc-collapsed'); } catch (e) { /* noop */ }
  function toggleFold() {
    if (!rail) return;
    var folded = rail.classList.toggle('is-folded');
    document.documentElement.classList.toggle('is-rail-folded', folded);
    try { sessionStorage.setItem('gb:rail:folded', folded ? '1' : '0'); } catch (e) { /* noop */ }
    document.querySelectorAll('.gbs-rail-fold, .gbs-corner-fold').forEach(function (b) {
      b.setAttribute('aria-expanded', String(!folded));
    });
  }
  document.querySelectorAll('.gbs-rail-fold, .gbs-corner-fold').forEach(function (b) {
    b.addEventListener('click', toggleFold);
  });
  if (rail) {
    var folded = false;
    try { folded = sessionStorage.getItem('gb:rail:folded') === '1'; } catch (e) { /* noop */ }
    if (folded) {
      rail.classList.add('is-folded');
      document.documentElement.classList.add('is-rail-folded');
    }
  }

  /* ---------- ЖИВОЙ УГОЛ: правая кромка (W57 #npURightEdgeRail) ---------- */
  var edge = document.getElementById('gbsEdge');
  var edgeToggle = document.getElementById('gbsEdgeToggle');
  function setEdgeFolded(folded, persist) {
    document.body.classList.toggle('gbs-edge-folded', folded);
    if (edgeToggle) {
      edgeToggle.setAttribute('aria-expanded', String(!folded));
      edgeToggle.setAttribute('aria-label', folded ? 'Развернуть панель «Живой угол»' : 'Свернуть панель «Живой угол»');
    }
    if (persist) { try { sessionStorage.setItem('gb:edge:folded', folded ? '1' : '0'); } catch (e) { /* noop */ } }
  }
  if (edge || edgeToggle) {
    var edgeFolded = false;
    try { edgeFolded = sessionStorage.getItem('gb:edge:folded') === '1'; } catch (e) { /* noop */ }
    setEdgeFolded(edgeFolded, false);
    if (edgeToggle) edgeToggle.addEventListener('click', function () {
      setEdgeFolded(!document.body.classList.contains('gbs-edge-folded'), true);
    });
    var edgeClose = edge && edge.querySelector('.gbs-edge__close');
    if (edgeClose) edgeClose.addEventListener('click', function () { setEdgeFolded(true, true); });
  }

  var tocToggle = document.getElementById('gbsTocToggle');
  var current = document.querySelector('.gbs2-current');
  if (tocToggle && current) {
    var collapsed = false;
    try { collapsed = sessionStorage.getItem('gb:rail:toc-collapsed') === '1'; } catch (e) { /* noop */ }
    if (collapsed) { current.classList.add('toc-collapsed'); tocToggle.setAttribute('aria-expanded', 'false'); }
    tocToggle.addEventListener('click', function () {
      var c = current.classList.toggle('toc-collapsed');
      tocToggle.setAttribute('aria-expanded', String(!c));
      try { sessionStorage.setItem('gb:rail:toc-collapsed', c ? '1' : '0'); } catch (e) { /* noop */ }
    });
  }

  /* ---------- кластер: тема / поиск / PLAY / закладка / наверх ---------- */
  var themeBtn = document.querySelector('.gb-theme-toggle');
  if (themeBtn) themeBtn.addEventListener('click', function () {
    applyTheme(prefs.theme === 'dark' ? 'light' : 'dark');
  });
  var searchBtn = document.querySelector('[data-fc-action="search"]');
  if (searchBtn) searchBtn.addEventListener('click', function () { openMenu(true); });

  var playBtn = document.getElementById('gbsPlay');
  if (playBtn) playBtn.addEventListener('click', function () {
    var on = playBtn.getAttribute('data-state') !== 'playing';
    playBtn.setAttribute('data-state', on ? 'playing' : 'idle');
    playBtn.setAttribute('aria-label', on ? 'Пауза' : 'Озвучка');
    toast(on ? 'Озвучка · демонстрационная заглушка (1×)' : 'Озвучка остановлена');
  });

  var saveBtn = document.getElementById('gbsSave');
  function paintSaved(bump) {
    if (!saveBtn) return;
    saveBtn.classList.toggle('is-saved', prefs.saved);
    saveBtn.setAttribute('aria-pressed', String(prefs.saved));
    if (bump) {
      saveBtn.classList.remove('is-bump');
      void saveBtn.offsetWidth;
      saveBtn.classList.add('is-bump');
    }
  }
  if (saveBtn) {
    paintSaved(false);
    saveBtn.addEventListener('click', function () {
      prefs.saved = !prefs.saved;
      save();
      paintSaved(true);
      toast(prefs.saved ? 'Сохранено в закладки' : 'Убрано из закладок');
    });
  }

  var topBtn = document.querySelector('[data-fc-action="scroll-top"]');
  if (topBtn) topBtn.addEventListener('click', function () {
    scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
  });

  /* ---------- печать / поделиться ---------- */
  document.querySelectorAll('[data-action="print"]').forEach(function (b) {
    b.addEventListener('click', function () { window.print(); });
  });
  document.querySelectorAll('[data-action="share"]').forEach(function (b) {
    b.addEventListener('click', function () {
      var d = { title: document.title, url: location.href };
      if (navigator.share) navigator.share(d).catch(function () { /* отменено */ });
      else if (navigator.clipboard) navigator.clipboard.writeText(location.href).then(function () { toast('Ссылка скопирована'); });
      else toast(location.href);
    });
  });

  /* ---------- прогресс: кольцо + кривая части + трек оглавления ---------- */
  var ringF = document.getElementById('gbs2Ring');
  var ringPct = document.getElementById('gbs2Pct');
  var curbar = document.getElementById('gbs2Curbar');
  var article = document.querySelector('.rd-body');
  var tocLinks = [].slice.call(document.querySelectorAll('.gbs2-toc a[href^="#"], .gbs2-sheet-toclink[href^="#"]'));
  var mainToc = [].slice.call(document.querySelectorAll('.gbs2-toc a[href^="#"]'));
  var headings = mainToc.map(function (a) { return document.getElementById(a.getAttribute('href').slice(1)); }).filter(Boolean);
  var track = document.querySelector('.gbs2-track');
  var trackFill = track ? track.querySelector('i') : null;
  var topClusterBtn = topBtn;
  var heroImg = document.querySelector('.gbs2-hero img');
  var kinetic = document.querySelector('.gbs2-kinetic');
  var ticking = false;

  function measureTrack() {
    if (!track || !mainToc.length) return;
    var ul = track.closest('ul'); // .gbs2-toc (слот — display:contents, у него нет бокса)
    var first = mainToc[0].querySelector('.gbs2-dot');
    var lastLi = mainToc[mainToc.length - 1];
    var last = lastLi.querySelector('.gbs2-dot');
    if (!first || !last) return;
    var ulTop = ul.getBoundingClientRect().top;
    var top = first.getBoundingClientRect().top + first.offsetHeight / 2 - ulTop;
    var bottom = last.getBoundingClientRect().top + last.offsetHeight / 2 - ulTop;
    track.style.setProperty('--gbs2-track-top', top + 'px');
    track.style.setProperty('--gbs2-track-height', Math.max(0, bottom - top) + 'px');
  }

  function update() {
    ticking = false;
    var y = (window.scrollY || 0) + 150;
    var active = -1;
    headings.forEach(function (h, i) {
      if (h.getBoundingClientRect().top + window.scrollY <= y) active = i;
    });
    /* канон: над первой главой активен первый пункт (не пусто) */
    if (active === -1 && headings.length) active = 0;
    mainToc.forEach(function (a, i) {
      var li = a.closest('li');
      if (!li) return;
      var on = i === active, passed = i < active;
      a.classList.toggle('gbs2-active', on);
      a.classList.toggle('gbs2-passed', passed);
      if (on) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current');
    });
    document.querySelectorAll('.gbs2-sheet-toclink[href^="#"]').forEach(function (a) {
      a.classList.toggle('gbs2-active', mainToc[active] && a.getAttribute('href') === mainToc[active].getAttribute('href'));
    });
    // трек: заполнение до активной точки
    if (track && trackFill && mainToc.length) {
      var li = active >= 0 ? mainToc[active].closest('li') : null;
      if (li) {
        var dot = li.querySelector('.gbs2-dot');
        var h = track.offsetHeight;
        var top = parseFloat(track.style.getPropertyValue('--gbs2-track-top')) || 0;
        if (dot) {
          var ulEl = track.closest('ul');
          var center = dot.getBoundingClientRect().top + dot.offsetHeight / 2
            - (ulEl ? ulEl.getBoundingClientRect().top : 0) - top;
          trackFill.style.height = Math.max(0, Math.min(h, center + 4)) + 'px';
        }
      } else {
        trackFill.style.height = '0px';
      }
    }
    // прогресс чтения
    var span = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    var p = Math.max(0, Math.min(1, (window.scrollY || 0) / span));
    if (ringF) ringF.style.strokeDashoffset = String(113 * (1 - p));
    if (ringPct) ringPct.textContent = Math.round(p * 100) + '%';
    if (curbar) curbar.style.width = (p * 100).toFixed(1) + '%';
    if (topClusterBtn) topClusterBtn.setAttribute('data-shown', String((window.scrollY || 0) > 600));
    // параллакс hero и кинетическая метка (канон gbs2-par / gbs2-kin-y)
    if (!reduce) {
      if (heroImg) {
        var hr = heroImg.parentElement.getBoundingClientRect();
        if (hr.bottom > 0 && hr.top < window.innerHeight) {
          heroImg.style.setProperty('--gbs2-par', Math.max(-40, Math.min(40, -hr.top * 0.06)).toFixed(1));
        }
      }
      if (kinetic) kinetic.style.setProperty('--gbs2-kin-y', ((window.scrollY || 0) * 0.04).toFixed(1) + 'px');
    }
  }
  function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(update); } }
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', function () { measureTrack(); onScroll(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { measureTrack(); update(); });
  measureTrack();
  update();

  /* ---------- мобильная нижняя панель ---------- */
  var mToc = document.getElementById('mToc');
  if (mToc) mToc.addEventListener('click', function () { openLayer(sheet, backdrop); });
  var mAa = document.getElementById('mAa');
  if (mAa) mAa.addEventListener('click', function () { openLayer(rdsSheet, backdrop); });
  var mMenu = document.getElementById('mMenu');
  if (mMenu) mMenu.addEventListener('click', function () { openMenu(false); });
  var mTop = document.getElementById('mTop');
  if (mTop) mTop.addEventListener('click', function () {
    scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
  });

  /* ---------- инициализация ---------- */
  applyTheme(prefs.theme);
  applySize(prefs.size);
})();
