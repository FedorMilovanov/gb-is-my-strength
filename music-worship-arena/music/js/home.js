/* Главная отдела: превью-кадр указателя направлений. */
(function () {
  'use strict';
  var img = document.getElementById('hPreviewImg');
  var cap = document.getElementById('hPreviewCap');
  if (!img || !cap) return;

  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var current = img.getAttribute('src');
  var timer = null, generation = 0;
  function swap(src, text) {
    if (!src) return;
    generation += 1;
    var token = generation;
    if (timer !== null) { window.clearTimeout(timer); timer = null; }
    if (reduceMotion || src === current) {
      if (src !== current) img.setAttribute('src', src);
      current = src;
      cap.textContent = text;
      img.classList.remove('is-swap');
      return;
    }
    img.classList.add('is-swap');
    timer = window.setTimeout(function () {
      if (token !== generation) return;
      current = src;
      img.setAttribute('src', src);
      cap.textContent = text;
      img.classList.remove('is-swap');
      timer = null;
    }, 180);
  }

  document.querySelectorAll('a.h-row__link[data-img]').forEach(function (row) {
    var apply = function () {
      var n = row.querySelector('.h-row__n');
      var t = row.querySelector('.h-row__t');
      swap(row.dataset.img, (n ? n.textContent + ' · ' : '') + (t ? t.textContent : ''));
    };
    row.addEventListener('mouseenter', apply);
    row.addEventListener('focus', apply);
  });
})();
