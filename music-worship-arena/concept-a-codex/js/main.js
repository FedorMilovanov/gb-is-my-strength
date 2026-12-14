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
})();
