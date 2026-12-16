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

  /* ---------- isolated preview settings; production uses GBReaderPreferences ---------- */
  var ui = window.GBMusicPreview;
  var prefs = ui.preferences();
  var articleId = 'music/history/iustin';
  var saved = ui.getBookmark(articleId);
  function applyTheme(theme, persist) {
    prefs.theme = theme;
    doc.classList.toggle('dark', theme === 'dark');
    doc.setAttribute('data-music-theme', theme);
    document.querySelectorAll('[data-theme-set]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-theme-set') === theme));
    });
    var t = document.querySelector('.gb-theme-toggle');
    if (t) t.setAttribute('aria-pressed', String(theme === 'dark'));
    if (persist) ui.setPreferences({theme:theme});
  }
  function applySize(scale, persist) {
    prefs.fontScale = scale;
    doc.style.setProperty('--read-scale', String(scale));
    var out = document.getElementById('rdsSizeOut');
    if (out) out.textContent = Math.round(scale * 100) + '%';
    if (persist) ui.setPreferences({fontScale:scale});
    measureTrack(); onScroll();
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
  function openLayer(el, backdrop, initial, trigger) {
    ui.openDialog(el, {backdrop:backdrop,initial:initial,trigger:trigger});
  }
  function closeLayer(el, backdrop) { ui.closeDialog(el); }

  var menu = document.getElementById('hMobileNav');
  var backdrop = document.getElementById('hMobileBackdrop');
  document.querySelectorAll('[data-open-menu]').forEach(function (b) {
    b.addEventListener('click', function () { openMenu(false, b); });
  });
  function openMenu(focusFilter, trigger) {
    openLayer(menu, backdrop, focusFilter ? '#gbSiteMenuFilter' : '[data-menu-close]', trigger);
  }
  if (menu) {
    menu.addEventListener('click', function (e) {
      if (e.target.closest('a, [data-menu-close]')) closeLayer(menu, backdrop);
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
    b.addEventListener('click', function () { openLayer(sheet, backdrop, '.gbs2-sheet-close', b); });
  });
  document.querySelectorAll('[data-open-settings]').forEach(function (b) {
    b.addEventListener('click', function () { openLayer(rdsSheet, backdrop, '.gbs2-sheet-close', b); });
  });
  [sheet, rdsSheet].forEach(function (sh) {
    if (!sh) return;
    sh.addEventListener('click', function (e) {
      if (e.target.closest('.gbs2-sheet-close')) closeLayer(sh, backdrop);
      else {
        var link = e.target.closest('a[href^="#"]');
        if (link) {
          var target = document.getElementById(link.getAttribute('href').slice(1));
          ui.closeDialog(sh, false);
          if (target) { target.setAttribute('tabindex','-1'); target.focus({preventScroll:true}); }
        }
      }
    });
    if (sh === rdsSheet) {
      sh.querySelectorAll('[data-theme-set]').forEach(function (b) {
        b.addEventListener('click', function () { applyTheme(b.getAttribute('data-theme-set'), true); });
      });
      sh.querySelectorAll('[data-size-set]').forEach(function (b) {
        b.addEventListener('click', function () {
          var d = b.getAttribute('data-size-set') === '+' ? 1 : -1;
          applySize(Math.max(.8, Math.min(1.6, Math.round((prefs.fontScale + d * .1) * 100) / 100)), true);
        });
      });
    }
  });

  // Escape, focus and scroll lock are owned by the shared preview UI.

  /* ---------- рейл: назад / свернуть / оглавление части ---------- */
  var back = document.getElementById('gbsBack');
  if (back) back.addEventListener('click', function () {
    if (history.length > 1) history.back();
    else location.href = back.getAttribute('data-home-href') || '../index.html';
  });

  var rail = document.getElementById('gbsRail');
  // Preview state never mutates production Reader keys.
  function setFolded(folded, persist) {
    if (!rail) return;
    rail.classList.toggle('is-folded', folded);
    doc.classList.toggle('is-rail-folded', folded);
    if (persist) { try { sessionStorage.setItem('gb:arena:music:rail:folded', folded ? '1' : '0'); } catch (_) {} }
    document.querySelectorAll('.gbs-rail-fold, .gbs-corner-fold').forEach(function (b) {
      b.setAttribute('aria-expanded', String(!folded));
      b.setAttribute('aria-label', folded ? 'Развернуть панель оглавления' : 'Свернуть панель оглавления');
    });
    if (persist) { measureTrack(); onScroll(); }
  }
  document.querySelectorAll('.gbs-rail-fold, .gbs-corner-fold').forEach(function (b) {
    b.addEventListener('click', function () { if (rail) setFolded(!rail.classList.contains('is-folded'), true); });
  });
  if (rail) {
    var folded = false;
    try { folded = sessionStorage.getItem('gb:arena:music:rail:folded') === '1'; } catch (_) {}
    setFolded(folded, false);
  }

  /* ---------- ЖИВОЙ УГОЛ: правая кромка (W57 #npURightEdgeRail) ---------- */
  var edge = document.getElementById('gbsEdge');
  var edgeToggle = document.getElementById('gbsEdgeToggle');
  function setEdgeFolded(folded, persist) {
    document.body.classList.toggle('gbs-edge-folded', folded);
    if (edge) {
      edge.setAttribute('aria-hidden', String(folded));
      if (folded) edge.setAttribute('inert',''); else edge.removeAttribute('inert');
    }
    if (edgeToggle) {
      edgeToggle.setAttribute('aria-expanded', String(!folded));
      edgeToggle.setAttribute('aria-label', folded ? 'Развернуть панель «Живой угол»' : 'Свернуть панель «Живой угол»');
    }
    if (persist) { try { sessionStorage.setItem('gb:arena:music:edge:folded', folded ? '1' : '0'); } catch (e) { /* noop */ } }
  }
  if (edge || edgeToggle) {
    var edgeFolded = true;
    try { edgeFolded = sessionStorage.getItem('gb:arena:music:edge:folded') !== '0'; } catch (e) { /* noop */ }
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
    try { collapsed = sessionStorage.getItem('gb:arena:music:toc:collapsed') === '1'; } catch (e) { /* noop */ }
    if (collapsed) { current.classList.add('toc-collapsed'); tocToggle.setAttribute('aria-expanded', 'false'); tocToggle.setAttribute('aria-label','Развернуть оглавление'); }
    tocToggle.addEventListener('click', function () {
      var c = current.classList.toggle('toc-collapsed');
      tocToggle.setAttribute('aria-expanded', String(!c));
      tocToggle.setAttribute('aria-label', c ? 'Развернуть оглавление' : 'Свернуть оглавление');
      measureTrack(); onScroll();
      try { sessionStorage.setItem('gb:arena:music:toc:collapsed', c ? '1' : '0'); } catch (e) { /* noop */ }
    });
  }

  /* ---------- кластер: тема / поиск / PLAY / закладка / наверх ---------- */
  var themeBtn = document.querySelector('.gb-theme-toggle');
  if (themeBtn) themeBtn.addEventListener('click', function () {
    applyTheme(prefs.theme === 'dark' ? 'light' : 'dark', true);
  });
  var searchBtn = document.querySelector('[data-fc-action="search"]');
  if (searchBtn) searchBtn.addEventListener('click', function () { openMenu(true, searchBtn); });

  var playBtn = document.getElementById('gbsPlay');
  if (playBtn) playBtn.addEventListener('click', function () {
    var on = playBtn.getAttribute('data-state') !== 'playing';
    playBtn.setAttribute('data-state', on ? 'playing' : 'idle');
    playBtn.setAttribute('aria-label', on ? 'Остановить демо озвучки' : 'Демо озвучки без звука');
    playBtn.setAttribute('aria-pressed', String(on));
    toast(on ? 'Озвучка · демонстрационная заглушка (1×)' : 'Озвучка остановлена');
  });

  var saveBtn = document.getElementById('gbsSave');
  function paintSaved(bump) {
    if (!saveBtn) return;
    saveBtn.classList.toggle('is-saved', saved);
    saveBtn.setAttribute('aria-pressed', String(saved));
    if (bump) {
      saveBtn.classList.remove('is-bump');
      void saveBtn.offsetWidth;
      saveBtn.classList.add('is-bump');
    }
  }
  if (saveBtn) {
    paintSaved(false);
    saveBtn.addEventListener('click', function () {
      saved = !saved;
      ui.setBookmark(articleId, saved);
      paintSaved(true);
      toast(saved ? 'Сохранено в закладки' : 'Убрано из закладок');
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
      function copy() {
        if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(location.href).then(function () { toast('Ссылка скопирована'); }).catch(function () { toast('Не удалось скопировать ссылку'); });
        toast('Скопируйте адрес из строки браузера');
      }
      if (navigator.share) navigator.share(d).catch(function (err) { if (!err || err.name !== 'AbortError') return copy(); });
      else copy();
    });
  });

  /* ---------- прогресс: кольцо + кривая части + трек оглавления ---------- */
  var ringF = document.getElementById('gbs2Ring');
  var ringPct = document.getElementById('gbs2Pct');
  var tocCount = document.querySelector('.gbs2-count');
  var edgeSection = document.getElementById('gbsEdgeSection');
  var edgeProgress = document.getElementById('gbsEdgeProgress');
  var curbar = document.getElementById('gbs2Curbar');
  var article = document.querySelector('.rd-body');
  var tocLinks = [].slice.call(document.querySelectorAll('.gbs2-toc a[href^="#"], .gbs2-sheet-toclink[href^="#"]'));
  var mainToc = [].slice.call(document.querySelectorAll('.gbs2-toc a[href^="#"]'));
  var headings = mainToc.map(function (a) { return document.getElementById(a.getAttribute('href').slice(1)); }).filter(Boolean);
  var track = document.querySelector('.gbs2-track');
  var trackFill = track ? track.querySelector('i') : null;
  var topClusterBtn = topBtn;
  var kinetic = document.querySelector('.gbs2-kinetic');
  var ticking = false;

  function measureTrack() {
    if (!track || !mainToc.length || !track.getClientRects().length) return;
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
      var on = !!mainToc[active] && a.getAttribute('href') === mainToc[active].getAttribute('href');
      a.classList.toggle('gbs2-active', on);
      if (on) a.setAttribute('aria-current','location'); else a.removeAttribute('aria-current');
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
    var scroll = window.scrollY || 0, p = 0;
    if (article) {
      var bounds = article.getBoundingClientRect();
      var start = scroll + bounds.top - 150;
      var end = scroll + bounds.bottom - window.innerHeight;
      p = Math.max(0, Math.min(1, (scroll - start) / Math.max(1, end - start)));
    }
    if (ringF) ringF.style.strokeDashoffset = String(113 * (1 - p));
    if (ringPct) ringPct.textContent = Math.round(p * 100) + '%';
    if (tocCount) tocCount.textContent = Math.max(0, active + 1) + ' / ' + mainToc.length;
    if (edgeSection && mainToc[active]) edgeSection.textContent = mainToc[active].textContent.trim();
    if (edgeProgress) edgeProgress.textContent = 'Прочитано ' + Math.round(p * 100) + '%';
    if (curbar) curbar.style.width = (p * 100).toFixed(1) + '%';
    if (topClusterBtn) topClusterBtn.setAttribute('data-shown', String((window.scrollY || 0) > 600));
    // Кинетическая метка; статичная иллюстрация не участвует в scroll loop.
    if (!reduce && kinetic) kinetic.style.setProperty('--gbs2-kin-y', ((window.scrollY || 0) * 0.04).toFixed(1) + 'px');
  }
  function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(update); } }
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', function () { measureTrack(); onScroll(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { measureTrack(); update(); });
  measureTrack();
  update();

  /* ---------- мобильная нижняя панель ---------- */
  var mToc = document.getElementById('mToc');
  if (mToc) mToc.addEventListener('click', function () { openLayer(sheet, backdrop, '.gbs2-sheet-close', mToc); });
  var mAa = document.getElementById('mAa');
  if (mAa) mAa.addEventListener('click', function () { openLayer(rdsSheet, backdrop, '.gbs2-sheet-close', mAa); });
  var mMenu = document.getElementById('mMenu');
  if (mMenu) mMenu.addEventListener('click', function () { openMenu(false, mMenu); });
  var mTop = document.getElementById('mTop');
  if (mTop) mTop.addEventListener('click', function () {
    scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
  });

  /* ---------- инициализация ---------- */
  applyTheme(prefs.theme, false);
  applySize(prefs.fontScale, false);
  doc.setAttribute('data-music-reader-ready','');
})();
