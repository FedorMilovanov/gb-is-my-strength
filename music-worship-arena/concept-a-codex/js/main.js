/* CODEX CANTUS — лёгкий рантайл экспозиции: меню, появление блоков, прогресс ленты веков. */
(function () {
  'use strict';

  document.documentElement.classList.add('js');

  // Мобильное меню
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

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Плавное появление блоков (отключается при reduce-motion через CSS)
  var reveals = document.querySelectorAll('.reveal');
  if (!reduceMotion && 'IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          en.target.classList.add('is-in');
          io.unobserve(en.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    reveals.forEach(function (el) { io.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add('is-in'); });
  }

  // Каскадное появление: лёгкий сдвиг задержки внутри групп
  if (!reduceMotion) {
    document.querySelectorAll('.halls, .vitrines, .audio-stubs, .cards-4').forEach(function (group) {
      Array.prototype.forEach.call(group.children, function (child, i) {
        if (child.classList.contains('reveal')) {
          child.style.transitionDelay = Math.min(i * 70, 350) + 'ms';
        }
      });
    });
  }

  // Прогресс чтения (статья)
  var bar = document.getElementById('readProgress');
  if (bar) {
    var tick = false;
    var update = function () {
      var h = document.documentElement.scrollHeight - window.innerHeight;
      bar.style.width = (h > 0 ? (window.scrollY / h) * 100 : 0) + '%';
      tick = false;
    };
    window.addEventListener('scroll', function () {
      if (!tick) { tick = true; requestAnimationFrame(update); }
    }, { passive: true });
    update();
  }

  // Прогресс ленты веков
  var timeline = document.getElementById('timeline');
  var progress = document.getElementById('tlProgress');
  if (timeline && progress) {
    var items = timeline.querySelectorAll('.tl-item');
    var onScroll = function () {
      var rect = timeline.getBoundingClientRect();
      var vh = window.innerHeight;
      var total = rect.height;
      var passed = Math.min(Math.max(vh * 0.62 - rect.top, 0), total);
      progress.style.height = passed + 'px';
      items.forEach(function (item) {
        var r = item.getBoundingClientRect();
        item.classList.toggle('is-passed', r.top < vh * 0.62);
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }
  // --- Лайтбокс изображений ---
  var lbImgs = document.querySelectorAll('.vitrine img, figure.art img');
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
