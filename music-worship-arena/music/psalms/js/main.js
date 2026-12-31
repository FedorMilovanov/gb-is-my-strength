/* PSALMVS — рантайл издания: меню, появление блоков и просмотр изображений. */
(function () {
  'use strict';

  document.documentElement.classList.add('js');

  // --- Общие предпочтения изолированного preview ---
  var ui = window.GBMusicPreview;
  // --- Появление блоков ---
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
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

  // --- Прогресс чтения (статья) ---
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
  // --- Лайтбокс изображений ---
  var lbImgs = document.querySelectorAll('.plate img, .song-card img, .medallion img');
  if (lbImgs.length && 'querySelector' in document) {
    var lb = document.createElement('div');
    lb.className = 'lb';
    lb.hidden = true;
    lb.setAttribute('inert','');
    lb.setAttribute('aria-hidden','true');
    lb.setAttribute('role', 'dialog');
    lb.setAttribute('aria-modal', 'true');
    lb.setAttribute('aria-label', 'Просмотр изображения');
    lb.innerHTML = '<button class="lb-close" type="button" aria-label="\u0417\u0430\u043a\u0440\u044b\u0442\u044c">\u00d7</button><figure><img alt=""><figcaption><span class="lb-credit"></span> <a class="lb-source" tabindex="0" hidden></a></figcaption></figure>';
    document.body.appendChild(lb);
    var lbImg = lb.querySelector('img');
    var lbCap = lb.querySelector('.lb-credit');
    var lbSource = lb.querySelector('.lb-source');
    var lbClose = lb.querySelector('.lb-close');

    function lbOpen(img) {
      lbImg.src = img.currentSrc || img.src;
      lbImg.alt = img.alt || '';
      var fig = img.closest('figure');
      var cap = (fig && fig.querySelector('figcaption') ? fig.querySelector('figcaption').textContent : '') || img.alt || '';
      // Preserve the institutional credit and canonical source of a real scan.
      // Illustrations must not inherit the previous scan's attribution.
      var entry = img.closest('.plate--facsimile') && img.closest('.entry');
      var credit = entry && entry.querySelector('.imprint');
      var source = entry && entry.querySelector('.archive-links a[data-archive-source]');
      lbCap.textContent = credit ? credit.textContent.trim() : cap;
      lbSource.hidden = !source;
      lbSource.removeAttribute('href');
      lbSource.textContent = '';
      if (source) {
        lbSource.href = source.href;
        lbSource.textContent = '\u041e\u0440\u0438\u0433\u0438\u043d\u0430\u043b (' + source.getAttribute('data-archive-source') + ')';
      }
      ui.openDialog(lb, {trigger:img,initial:'.lb-close'});
    }
    function lbShut() {
      ui.closeDialog(lb);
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

  }

  // --- Кнопка «наверх» ---
  var toTop = document.createElement('button');
  toTop.className = 'to-top';
  toTop.type = 'button';
  toTop.setAttribute('aria-label', 'Наверх');
  toTop.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="18 15 12 9 6 15"/></svg>';
  document.body.appendChild(toTop);
  var topTick = false;
  var topSync = function () {
    var shown = window.scrollY > 640;
    toTop.classList.toggle('is-shown', shown);
    toTop.tabIndex = shown ? 0 : -1;
    toTop.setAttribute('aria-hidden', String(!shown));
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
