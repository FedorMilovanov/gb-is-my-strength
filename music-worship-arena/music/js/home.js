/* Главная отдела: превью-кадр указателя направлений. */
(function () {
  'use strict';
  var img = document.getElementById('hPreviewImg');
  var cap = document.getElementById('hPreviewCap');
  if (!img || !cap) return;

  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var current = img.getAttribute('src');

  function swap(src, text) {
    if (!src || src === current) {
      cap.textContent = text;
      return;
    }
    current = src;
    if (reduceMotion) {
      img.setAttribute('src', src);
      cap.textContent = text;
      return;
    }
    img.classList.add('is-swap');
    window.setTimeout(function () {
      img.setAttribute('src', src);
      cap.textContent = text;
      img.classList.remove('is-swap');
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
