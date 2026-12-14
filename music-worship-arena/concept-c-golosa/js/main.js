/* VOICES — рантайл журнала: parallax-хиро, меню, лента эпох, появление блоков. */
(function () {
  'use strict';

  document.documentElement.classList.add('js');

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // --- Мобильное меню ---
  var burger = document.getElementById('burger');
  var panel = document.getElementById('mobilePanel');
  if (burger && panel) {
    burger.addEventListener('click', function () {
      var open = panel.classList.toggle('is-open');
      burger.setAttribute('aria-expanded', open ? 'true' : 'false');
      burger.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
    });
    panel.addEventListener('click', function (e) {
      if (e.target.closest('a')) {
        panel.classList.remove('is-open');
        burger.setAttribute('aria-expanded', 'false');
      }
    });
  }

  // --- Parallax фона hero (отключается при reduce-motion) ---
  var heroBg = document.getElementById('heroBg');
  if (heroBg && !reduceMotion) {
    var ticking = false;
    var applyParallax = function () {
      var y = window.scrollY;
      if (y < window.innerHeight * 1.2) {
        heroBg.style.transform = 'translateY(' + y * 0.22 + 'px)';
      }
      ticking = false;
    };
    window.addEventListener('scroll', function () {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(applyParallax);
      }
    }, { passive: true });
    applyParallax();
  }

  // --- Лента эпох: перетаскивание мышью (drag-to-scroll) ---
  document.querySelectorAll('.epochs-rail').forEach(function (rail) {
    var isDown = false;
    var startX = 0;
    var startScroll = 0;
    rail.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'mouse') return;
      isDown = true;
      startX = e.clientX;
      startScroll = rail.scrollLeft;
      rail.style.cursor = 'grabbing';
    });
    window.addEventListener('pointermove', function (e) {
      if (!isDown) return;
      rail.scrollLeft = startScroll - (e.clientX - startX);
    });
    window.addEventListener('pointerup', function () {
      isDown = false;
      rail.style.cursor = '';
    });
  });

  // --- Лента эпох: панель управления, прогресс, клавиатура ---
  document.querySelectorAll('.epochs-rail').forEach(function (rail) {
    var panel = document.createElement('div');
    panel.className = 'rail-panel';
    panel.innerHTML =
      '<button class="rail-btn" type="button" data-dir="-1" aria-label="Предыдущие эпохи">' +
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="15 18 9 12 15 6"/></svg></button>' +
      '<div class="rail-track" aria-hidden="true"><div class="rail-bar"></div></div>' +
      '<button class="rail-btn" type="button" data-dir="1" aria-label="Следующие эпохи">' +
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="9 18 15 12 9 6"/></svg></button>';
    rail.parentNode.insertBefore(panel, rail.nextSibling);
    var bar = panel.querySelector('.rail-bar');

    var sync = function () {
      var max = rail.scrollWidth - rail.clientWidth;
      var frac = max > 0 ? rail.scrollLeft / max : 1;
      bar.style.width = (10 + frac * 90) + '%';
    };
    rail.addEventListener('scroll', sync, { passive: true });
    window.addEventListener('resize', sync);
    sync();

    panel.querySelectorAll('.rail-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var dir = Number(btn.dataset.dir);
        rail.scrollBy({ left: dir * Math.min(rail.clientWidth * 0.8, 640),
                        behavior: reduceMotion ? 'auto' : 'smooth' });
      });
    });

    rail.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') { e.preventDefault(); rail.scrollBy({ left: 320, behavior: reduceMotion ? 'auto' : 'smooth' }); }
      if (e.key === 'ArrowLeft')  { e.preventDefault(); rail.scrollBy({ left: -320, behavior: reduceMotion ? 'auto' : 'smooth' }); }
      if (e.key === 'Home') { e.preventDefault(); rail.scrollTo({ left: 0, behavior: reduceMotion ? 'auto' : 'smooth' }); }
      if (e.key === 'End')  { e.preventDefault(); rail.scrollTo({ left: rail.scrollWidth, behavior: reduceMotion ? 'auto' : 'smooth' }); }
    });
  });

  // --- Счётчики фактов (по появлению) ---
  var counters = document.querySelectorAll('.n[data-count]');
  if (counters.length && !reduceMotion && 'IntersectionObserver' in window) {
    var cio = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        cio.unobserve(en.target);
        var el = en.target;
        var target = Number(el.dataset.count);
        var t0 = null;
        var dur = 900;
        var step = function (ts) {
          if (!t0) t0 = ts;
          var k = Math.min((ts - t0) / dur, 1);
          var eased = 1 - Math.pow(1 - k, 3);
          el.textContent = String(Math.round(target * eased));
          if (k < 1) requestAnimationFrame(step);
          else el.textContent = String(target);
        };
        requestAnimationFrame(step);
      });
    }, { threshold: 0.4 });
    counters.forEach(function (el) { cio.observe(el); });
  }

  // --- Прогресс чтения (статья) ---
  var bar2 = document.getElementById('readProgress');
  if (bar2) {
    var tick2 = false;
    var update2 = function () {
      var h = document.documentElement.scrollHeight - window.innerHeight;
      bar2.style.width = (h > 0 ? (window.scrollY / h) * 100 : 0) + '%';
      tick2 = false;
    };
    window.addEventListener('scroll', function () {
      if (!tick2) { tick2 = true; requestAnimationFrame(update2); }
    }, { passive: true });
    update2();
  }

  // --- Появление блоков ---
  var reveals = document.querySelectorAll('.reveal');
  if (!reduceMotion && 'IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          en.target.classList.add('is-in');
          io.unobserve(en.target);
        }
      });
    }, { threshold: 0.1, rootMargin: '0px 0px -40px 0px' });
    reveals.forEach(function (el) { io.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add('is-in'); });
  }
  // --- Лайтбокс изображений ---
  var lbImgs = document.querySelectorAll('.dos .frame img, figure.shot img, figure.art img');
  if (lbImgs.length && 'querySelector' in document) {
    var lb = document.createElement('div');
    lb.className = 'lb';
    lb.setAttribute('role', 'dialog');
    lb.setAttribute('aria-modal', 'true');
    lb.setAttribute('aria-label', 'Просмотр изображения');
    lb.innerHTML = '<button class="lb-close" type="button" aria-label="\u0417\u0430\u043a\u0440\u044b\u0442\u044c">\u00d7</button><figure><img alt=""><figcaption></figcaption></figure>';
    document.body.appendChild(lb);
    var lbImg = lb.querySelector('img');
    var lbCap = lb.querySelector('figcaption');
    var lbClose = lb.querySelector('.lb-close');
    var lbLast = null;

    function lbOpen(img) {
      lbLast = document.activeElement;
      lbImg.src = img.currentSrc || img.src;
      lbImg.alt = img.alt || '';
      var fig = img.closest('figure');
      var cap = (fig && fig.querySelector('figcaption') ? fig.querySelector('figcaption').textContent : '') || img.alt || '';
      lbCap.textContent = cap;
      lb.classList.add('is-open');
      document.body.style.overflow = 'hidden';
      lbClose.focus();
    }
    function lbShut() {
      lb.classList.remove('is-open');
      document.body.style.overflow = '';
      if (lbLast && lbLast.focus) lbLast.focus();
    }

    lbImgs.forEach(function (img) {
      img.setAttribute('tabindex', '0');
      img.setAttribute('role', 'button');
      img.setAttribute('aria-label', (img.alt || 'Изображение') + ' — увеличить');
      img.style.cursor = 'zoom-in';
      img.addEventListener('click', function () { lbOpen(img); });
      img.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); lbOpen(img); }
      });
    });
    lbClose.addEventListener('click', lbShut);
    lb.addEventListener('click', function (e) { if (e.target === lb || e.target.tagName === 'FIGURE') lbShut(); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && lb.classList.contains('is-open')) lbShut();
    });
  }

  // --- Раскрывающиеся карточки (фрагменты/персоны) ---
  document.addEventListener('click', function (e) {
    var btn = e.target.closest('.x-more');
    if (!btn) return;
    var box = btn.nextElementSibling;
    if (!box || !box.classList.contains('x-extra')) return;
    var open = box.hasAttribute('hidden');
    if (open) box.removeAttribute('hidden'); else box.setAttribute('hidden', '');
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  });

  // --- Демо-плеер: сборка контролов в строках плейлиста ---
  document.querySelectorAll('.pl').forEach(function (row) {
    if (row.querySelector('.play--demo')) return;
    var host = row.querySelector('h3') ? row.querySelector('h3').parentNode : row;
    var wrap = document.createElement('div');
    wrap.className = 'demo-row';
    wrap.innerHTML =
      '<button class="play play--demo" type="button" aria-pressed="false" aria-label="Демо-визуализация без звука">' +
      '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg></button>' +
      '<div class="demo-bar" aria-hidden="true"></div>';
    host.appendChild(wrap);
  });

  // --- Демо-плеер: волна и прогресс без звука (честная визуальная демонстрация) ---
  document.querySelectorAll('.play--demo').forEach(function (btn) {
    var card = btn.closest('.stub') || btn.closest('.pl');
    if (!card) return;
    btn.addEventListener('click', function () {
      var playing = card.classList.toggle('is-playing');
      btn.setAttribute('aria-pressed', playing ? 'true' : 'false');
      btn.setAttribute('aria-label', playing ? 'Остановить демо-визуализацию' : 'Демо-визуализация без звука');
    });
    var bar = card.querySelector('.demo-bar');
    if (bar) bar.addEventListener('animationend', function () {
      card.classList.remove('is-playing');
      btn.setAttribute('aria-pressed', 'false');
      btn.setAttribute('aria-label', 'Демо-визуализация без звука');
    });
  });

  // --- Кнопка «наверх» ---
  var toTop = document.createElement('button');
  toTop.className = 'to-top';
  toTop.type = 'button';
  toTop.setAttribute('aria-label', 'Наверх');
  toTop.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="18 15 12 9 6 15"/></svg>';
  document.body.appendChild(toTop);
  var topTick = false;
  var topSync = function () {
    toTop.classList.toggle('is-shown', window.scrollY > 640);
    topTick = false;
  };
  window.addEventListener('scroll', function () {
    if (!topTick) { topTick = true; requestAnimationFrame(topSync); }
  }, { passive: true });
  topSync();
  toTop.addEventListener('click', function () {
    var rm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: rm ? 'auto' : 'smooth' });
  });

})();
