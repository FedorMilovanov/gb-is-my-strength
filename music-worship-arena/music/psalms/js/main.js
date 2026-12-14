/* PSALMVS — рантайл издания: тема, меню, псалмовые тоны, появление блоков. */
(function () {
  'use strict';

  document.documentElement.classList.add('js');

  // --- Тема: «бумага» / «ночная служба» ---
  var themeBtn = document.getElementById('themeBtn');
  var themeLabel = document.getElementById('themeLabel');
  var stored = null;
  try { stored = localStorage.getItem('psalmvs-theme'); } catch (e) { /* noop */ }
  var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  var theme = stored || (prefersDark ? 'dark' : 'light');

  function applyTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    if (themeLabel) themeLabel.textContent = t === 'dark' ? 'Бумага' : 'Ночная служба';
    if (themeBtn) themeBtn.setAttribute('aria-label', t === 'dark' ? 'Переключить на светлую тему (бумага)' : 'Переключить на тёмную тему (ночная служба)');
  }
  applyTheme(theme);
  if (themeBtn) {
    themeBtn.addEventListener('click', function () {
      theme = theme === 'dark' ? 'light' : 'dark';
      applyTheme(theme);
      try { localStorage.setItem('psalmvs-theme', theme); } catch (e) { /* noop */ }
    });
  }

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

  // --- Псалмовые тоны ---
  var TONES = {
    1: {
      title: 'Тон I — «Первый»',
      text: 'Один из самых употребительных тонов западного псалмопения: спокойная речитация и светлый каденс. Формула служила «мелодией фона» — текст псалма оставался главным.',
      formula: 'tenor: ре · mediatio: ре → фа · terminatio: ля ↓ ре',
      tenor: 70, mediant: 50, term: 70,
    },
    2: {
      title: 'Тон II — «Второй»',
      text: 'Низкий, созерцательный тон: каденс опускается вниз. В средневековых уставах им часто пели псалмы вечерних часов.',
      formula: 'tenor: до · mediatio: до → ми · terminatio: ре ↓ до',
      tenor: 90, mediant: 70, term: 90,
    },
    3: {
      title: 'Тон III — «Третий»',
      text: 'Тон с напряжённым подъёмом: в каденсе мелодия вздымается, а затем возвращается к тону речитации. Традиционно — тон покаянных песнопений.',
      formula: 'tenor: ми♭ · mediatio: ми♭ → ля · terminatio: соль ↓ ми♭',
      tenor: 70, mediant: 30, term: 70,
    },
    4: {
      title: 'Тон IV — «Четвёртый»',
      text: 'Самый низкий по тенору тон, с мягким нисходящим каденсом. В схеме осмогласия ему соответствует «тетартос».',
      formula: 'tenor: фа · mediatio: фа → соль · terminatio: ми ↓ фа',
      tenor: 90, mediant: 70, term: 90,
    },
    5: {
      title: 'Тон V — «Пятый»',
      text: 'Светлый, «триумфальный» тон: простая речитация и каденс вверх. Им часто пели псалмы хвалы.',
      formula: 'tenor: соль · mediatio: соль → си♭ · terminatio: до ↓ соль',
      tenor: 50, mediant: 30, term: 50,
    },
    6: {
      title: 'Тон VI — «Шестой»',
      text: 'Гибкий тон со средним регистром; в трактатах о музыке его называют тоном «сладкого звучания».',
      formula: 'tenor: фа · mediatio: фа → ля · terminatio: соль ↓ фа',
      tenor: 70, mediant: 50, term: 70,
    },
    7: {
      title: 'Тон VII — «Седьмой»',
      text: 'Тон с длинным восходящим каденсом — «близнец» восьмого в схеме осмогласия. Известен как тон торжественных антифонов.',
      formula: 'tenor: соль · mediatio: соль → до · terminatio: си♭ ↓ соль',
      tenor: 50, mediant: 30, term: 50,
    },
    8: {
      title: 'Тон VIII — «Восьмой»',
      text: 'Завершающий тон системы: устойчивый, с ясным каденсом вниз. Восьмой тон «закрывает» цикл и возвращает к началу.',
      formula: 'tenor: соль · mediatio: соль → си♭ · terminatio: ля ↓ соль',
      tenor: 50, mediant: 70, term: 50,
    },
  };

  var toneBtns = document.querySelectorAll('.tone-btn');
  var toneTitle = document.getElementById('toneTitle');
  var toneText = document.getElementById('toneText');
  var toneFormula = document.getElementById('toneFormula');
  var mediantDot = document.getElementById('mediantDot');
  var termDot = document.getElementById('termDot');
  var tenorDots = document.getElementById('tenorDots');
  var contour = document.getElementById('toneContour');
  var toneMotion = !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  function drawTenor(y) {
    if (!tenorDots) return;
    var s = '';
    for (var x = 40; x <= 170; x += 26) {
      s += '<circle cx="' + x + '" cy="' + y + '" r="3.2"/>';
    }
    tenorDots.innerHTML = s;
  }

  function drawContour(t) {
    if (!contour) return;
    var pts = [
      [40, t.tenor], [170, t.tenor], [196, t.mediant], [230, t.tenor],
      [392, t.term], [432, t.term]
    ].map(function (p) { return p[0] + ',' + p[1]; }).join(' ');
    contour.setAttribute('points', pts);
    if (toneMotion) {
      contour.style.transition = 'none';
      contour.style.strokeDasharray = '900';
      contour.style.strokeDashoffset = '900';
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          contour.style.transition = 'stroke-dashoffset .8s ease';
          contour.style.strokeDashoffset = '0';
        });
      });
    } else {
      contour.style.strokeDasharray = 'none';
      contour.style.strokeDashoffset = '0';
    }
  }

  function selectTone(n) {
    var t = TONES[n];
    if (!t) return;
    toneBtns.forEach(function (b) {
      b.setAttribute('aria-pressed', b.dataset.tone === String(n) ? 'true' : 'false');
    });
    if (toneTitle) toneTitle.textContent = t.title;
    if (toneText) toneText.textContent = t.text;
    if (toneFormula) toneFormula.textContent = t.formula;
    drawTenor(t.tenor);
    if (mediantDot) mediantDot.setAttribute('cy', String(t.mediant));
    if (termDot) termDot.setAttribute('cy', String(t.term));
    drawContour(t);
  }

  toneBtns.forEach(function (b) {
    b.addEventListener('click', function () {
      selectTone(Number(b.dataset.tone));
    });
  });
  if (toneBtns.length) selectTone(1);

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
