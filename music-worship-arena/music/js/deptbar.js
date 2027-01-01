/* Бургер панели навигации отдела (для страниц со своей темой, напр. PSALMVS). */
(function () {
  'use strict';
  var burger = document.getElementById('dBurger');
  var panel = document.getElementById('dPanel');
  if (!burger || !panel) return;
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
})();
