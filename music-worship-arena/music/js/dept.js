/* Общий рантайл отдела: меню, появление блоков, кнопка «наверх». */
(function () {
  'use strict';
  document.documentElement.classList.add('js');

  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Навигацией владеет preview-ui.js.

  // Появление блоков
  var reveals = document.querySelectorAll('.d-reveal');
  if (!reduceMotion && 'IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          en.target.classList.add('is-in');
          io.unobserve(en.target);
        }
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -36px 0px' });
    reveals.forEach(function (el) { io.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add('is-in'); });
  }

  // Кнопка «наверх»
  var toTop = document.createElement('button');
  toTop.className = 'to-top';
  toTop.type = 'button';
  toTop.setAttribute('aria-label', 'Наверх');
  toTop.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="18 15 12 9 6 15"/></svg>';
  document.body.appendChild(toTop);
  var tick = false;
  var sync = function () {
    var shown = window.scrollY > 640;
    toTop.classList.toggle('is-shown', shown);
    toTop.tabIndex = shown ? 0 : -1;
    toTop.setAttribute('aria-hidden', String(!shown));
    tick = false;
  };
  window.addEventListener('scroll', function () {
    if (!tick) { tick = true; requestAnimationFrame(sync); }
  }, { passive: true });
  sync();
  toTop.addEventListener('click', function () {
    window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
  });
})();
