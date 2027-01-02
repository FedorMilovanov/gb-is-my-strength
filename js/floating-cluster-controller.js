/**
 * floating-cluster-controller.js
 * GB Floating Cluster v16 — контроллер для standalone и series кластеров.
 *
 * Точная реализация логики из gb-floating-cluster-probe-v16.html.
 * CSS живёт в Astro-компонентах (site.css), НЕ инжектируется здесь.
 *
 * Принципы:
 * - Использует window.SiteUtils если доступен
 * - Делегирует save в canonical window.GBFavoriteStore
 * - НЕ создаёт второй search/theme/bookmark
 * - НЕ генерирует UI строками
 * - НЕ инжектирует CSS
 */
(function () {
  'use strict';

  /* SSR-значение подписи «Сейчас читаете» (#gbs2MobSec) из серии-конфига:
     «Часть II. Учёный», «Двустороннее зеркало» и т.д. Снимаем его на этапе
     разбора скрипта — раньше, чем любая прокрутка или соседний скрипт успеют
     перезаписать текст. Нужно как честный фолбэк: до первого заголовка
     подпись не должна подменяться литералом «Введение» на каждой странице. */
  var MOB_SEC_INITIAL = (function () {
    var el = document.getElementById('gbs2MobSec');
    return el ? el.textContent.replace(/\s+/g, ' ').trim() : '';
  })();

  var THEME_KEY = 'theme';
  var toastTimer = null;
  /* True on devices with a real hover pointer (desktop/trackpad). Drives the
     hover-to-open Play speed pill; touch devices fall back to tap. */
  var HOVER_CAPABLE = !!(window.matchMedia &&
    window.matchMedia('(hover: hover) and (pointer: fine)').matches);

  /* =====================================================
     ЖИЗНЕННЫЙ ЦИКЛ И ОЧИСТКА СОБЫТИЙ (BUG-001 fix)
     ===================================================== */
  if (window._fcCleanupListeners && typeof window._fcCleanupListeners === 'function') {
    try { window._fcCleanupListeners(); } catch (_) {}
  }
  var _registeredListeners = [];
  var abortCtrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  window._fcAbortController = abortCtrl;

  function addCleanListener(target, type, fn, options) {
    if (!target || !target.addEventListener) return;
    var opts = options;
    if (abortCtrl) {
      if (typeof options === 'boolean') {
        opts = { capture: options, signal: abortCtrl.signal };
      } else if (typeof options === 'object' && options !== null) {
        opts = Object.assign({}, options, { signal: abortCtrl.signal });
      } else {
        opts = { signal: abortCtrl.signal };
      }
    }
    target.addEventListener(type, fn, opts);
    _registeredListeners.push({ target: target, type: type, fn: fn, opts: options });
  }

  window._fcCleanupListeners = window.removeFloatingClusterListeners = function() {
    if (window._fcAbortController && typeof window._fcAbortController.abort === 'function') {
      try { window._fcAbortController.abort(); } catch (_) {}
      window._fcAbortController = null;
    }
    for (var i = 0; i < _registeredListeners.length; i++) {
      var item = _registeredListeners[i];
      if (item.target && item.target.removeEventListener) {
        try { item.target.removeEventListener(item.type, item.fn, item.opts); } catch (_) {}
      }
    }
    _registeredListeners = [];
  };

  /* =====================================================
     УТИЛИТЫ
     ===================================================== */
  function ready(fn) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', fn, { once: true });
    } else {
      fn();
    }
  }

  function qs(sel, root) { return (root || document).querySelector(sel); }
  function qsa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  /* =====================================================
     ИНИЦИАЛИЗАЦИЯ EMBER (SVG ring injection для SSR-совместимости)
     Если SSR уже вставил SVG — повторно не вставляем.
     ===================================================== */
  var EMBER_TPL =
    '<svg class="gb-ember__ring-svg" viewBox="0 0 100 100" aria-hidden="true">' +
      '<circle class="gb-ember__ring-track" cx="50" cy="50" r="45"/>' +
      '<circle class="gb-ember__ring-progress" cx="50" cy="50" r="45"/>' +
    '</svg>' +
    '<svg class="gb-ember__glyph" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.8v14.4L18.5 12 7 4.8z"/></svg>' +
    '<svg class="gb-ember__pause" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6v12M15 6v12"/></svg>' +
    '<svg class="gb-ember__check" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.2 4.1L19 7"/></svg>';

  function initEmbers() {
    qsa('.gb-ember').forEach(function (btn) {
      if (!btn.querySelector('.gb-ember__ring-svg')) {
        btn.insertAdjacentHTML('beforeend', EMBER_TPL);
      }
    });
  }

  /* =====================================================
     THEME
     Использует html.dark + localStorage.theme (контракт сайта)
     ===================================================== */
  function isDark() {
    return document.documentElement.classList.contains('dark');
  }

  function setTheme(dark) {
    var theme = dark ? 'dark' : 'light';
    if (window.GBReaderPreferences && typeof window.GBReaderPreferences.setTheme === 'function') {
      window.GBReaderPreferences.setTheme(theme, { source: 'floating-cluster' });
    } else {
      document.documentElement.classList.toggle('dark', !!dark);
      document.documentElement.setAttribute('data-reader-theme', theme);
      try { localStorage.setItem(THEME_KEY, theme); } catch (_) {}
    }
    syncThemeButtons();
  }

  function toggleTheme() {
    setTheme(!isDark());
  }

  function syncThemeButtons() {
    var dark = isDark();
    qsa('.gb-theme-toggle, [data-fc-action="theme"]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', dark ? 'true' : 'false');
    });
  }

  /* =====================================================
     SEARCH
     Делегирует на существующий command palette сайта.
     НЕ создаёт второй поиск.
     ===================================================== */
  // Audit 2026-09-15: the search palette paints above open Gill/gbs2 sheets
  // (their z-context is trapped inside .gbs2-world{z-index:1}), which left two
  // stacked modals on screen. Close any open sheet before opening search.
  function closeOpenSheetsForSearch() {
    qsa('.toc-overlay.is-open, .gill-settings-overlay.is-open, .gbs2-open').forEach(function (ov) {
      var closer = ov.querySelector('[data-overlay-close], [data-gbs2-close]');
      if (closer) closer.click();
      else {
        ov.classList.remove('is-open', 'gbs2-open');
        ov.setAttribute('aria-hidden', 'true');
      }
    });
  }

  function openSearch(sourceBtn) {
    closeOpenSheetsForSearch();
    // Active selectors: data-gbs2-search (GBS2 rail buttons), #gbSearchBtn (search.js injects)
    // Removed dead selectors: [data-search-open], #searchToggle, #searchButton,
    //   #hCpBtnNav (renamed to #gbSearchBtn by search.js), #hSearchBtn, [data-open-search]
    var selectors = [
      '[data-gbs2-search]',
      '#gbSearchBtn'
    ];

    for (var i = 0; i < selectors.length; i++) {
      var el = qs(selectors[i]);
      if (el && el !== sourceBtn && !el.closest('[data-fc-root]')) {
        el.click();
        return;
      }
    }

    // Fallback: dispatch custom event
    document.dispatchEvent(new CustomEvent('gb:openSearch', { bubbles: true }));
  }

  /* =====================================================
     FAVORITES
     GBFavoriteStore is the sole metadata/persistence/event owner. This
     controller keeps only the existing control click and toast surface.
     ===================================================== */
  function favoriteStore() {
    return window.GBFavoriteStore || null;
  }

  async function saveCurrent(btn) {
    var store = favoriteStore();
    if (!store || typeof store.toggle !== 'function') {
      showToast('Избранное пока недоступно', false);
      return;
    }
    if (saveCurrent.busy) return;
    saveCurrent.busy = true;
    var result;
    try { result = await store.toggle({ path: location.pathname }, { source: 'floating-cluster' }); }
    catch (_) { result = { error: 'storage-write-failed' }; }
    finally { saveCurrent.busy = false; }
    if (typeof store.syncButtons === 'function') store.syncButtons();
    if (result && result.error) {
      // GBS-FAVORITES-WRITE-FAILURE-IGNORED: отказ записи (напр. QuotaExceededError)
      // не является ни «Добавлено», ни «Убрано». syncButtons уже вернул aria-pressed
      // из фактического хранилища, поэтому здесь достаточно честного сообщения.
      showToast('Избранное: не удалось записать — хранилище браузера переполнено или недоступно', false);
      return;
    }
    showToast(result && result.saved ? 'Добавлено в Избранное' : 'Убрано из Избранного', !!(result && result.saved));
  }



  // Backward-compatible public facade. Persistence, metadata and events
  // remain exclusively owned by GBFavoriteStore; this adapter only maps
  // the historical Boolean API to canonical mutations.
  async function setSaved(saved) {
    var store = favoriteStore();
    if (!store) return null;
    var path = location.pathname;
    var options = { source: 'floating-cluster-api' };
    var result = await (saved
      ? (typeof store.add === 'function' ? store.add({ path: path }, options) : null)
      : (typeof store.remove === 'function' ? store.remove(path, options) : null));
    if (typeof store.syncButtons === 'function') store.syncButtons();
    return result;
  }

  /* =====================================================
     PLAY EMBER
     Управляет data-state и --p переменной.
     В пилоте audioState="none" → idle, кнопка видима но subdued.
     ===================================================== */
  function setEmberState(state, progress) {
    qsa('.gb-ember').forEach(function (btn) {
      btn.dataset.state = state;
      if (typeof progress !== 'undefined') {
        btn.style.setProperty('--p', String(progress));
      }
    });
    updateEmberAriaLabel(state);
    // B4: DEAD broadcast — no listener for 'gb:tts-state' exists in src/js
    // or dist (verified same-turn); SpeedBloom mirroring never landed.
    // v2 emits 'gb:reader-tts-state' instead.
    try {
      window.dispatchEvent(new CustomEvent('gb:tts-state', {
        detail: { state: state, progress: progress },
      }));
    } catch (_) {}
  }

  function updateEmberAriaLabel(state) {
    qsa('.gb-ember').forEach(function (btn) {
      var label =
        state === 'playing'  ? 'Пауза' :
        state === 'paused'   ? 'Продолжить озвучку' :
        state === 'loading'  ? 'Подключение озвучки' :
        state === 'complete' ? 'Прослушано' :
                               'Озвучка';
      btn.setAttribute('aria-label', label);
    });
  }

  /* =====================================================
     TTS — Vosk TTS (нейросеть, js/vosk-tts-engine.js) с автооткатом на Web Speech API
     Per PremiumControls contract (AuditRepo §3): handlePlayClick
     должен запускать реальную озвучку через speechSynthesis,
     применяя сохранённую скорость из localStorage gb:audio:rate (fallback gbx-tts-rate).

     Vosk грузится и кэшируется лениво (только по первому клику «Слушать»,
     js/vosk-tts-engine.js). Пока модель не готова — используем Web Speech
     без задержки; когда Vosk уже прогрет (кэш IndexedDB с прошлого визита),
     он используется сразу. ttsState.engine хранит, какой движок обслуживает
     текущую сессию воспроизведения ('vosk' | 'webspeech').
     ===================================================== */
  // Vosk model's 5 speakers (config.json speaker_id_map): 0=female_0,
  // 1=female_1, 2=female_2, 3=male_0, 4=male_1. male_0 chosen after a
  // real-audio A/B listen (see AuditRepo tts-quality-audit-2026-07-07).
  var VOSK_SPEAKER_ID = 3;
  var ttsState = {
    utterance: null,
    text: '',
    chunks: [],
    chunkIdx: 0,
    totalChars: 0,
    spokenChars: 0,
    paused: false,
    voice: null,
    runId: 0,
    suppressEnd: false,
    engine: null,
    nativePlaybackStarted: false,
    nativePlaybackError: null,
    voskPlaybackStarted: false,
  };

  function speechAvailability() {
    if (!('speechSynthesis' in window) || typeof window.SpeechSynthesisUtterance !== 'function') {
      return 'unavailable';
    }
    try {
      var voices = window.speechSynthesis.getVoices() || [];
      if (voices.length > 0 && !pickRuVoice()) return 'no-voice';
    } catch (_) {}
    return 'available';
  }

  function syncLegacyPlaybackTruth() {
    if (window.GBReaderTTS && typeof window.GBReaderTTS.getState === 'function') return;
    var snapshot = {
      engine: ttsState.engine,
      phase: ttsState.paused ? 'paused' : (ttsState.utterance || ttsState.chunks.length ? 'playing' : 'idle'),
      nativePlaybackStarted: !!ttsState.nativePlaybackStarted,
      nativePlaybackError: ttsState.nativePlaybackError,
      voskPlaybackStarted: !!ttsState.voskPlaybackStarted,
      speechAvailability: speechAvailability(),
    };
    window.__gbFallbackTtsTruth = snapshot;
    try { window.dispatchEvent(new CustomEvent('gb:tts-playback-truth', { detail: snapshot })); } catch (_) {}
  }

  // Не зависит от того, успел ли уже подгрузиться js/vosk-tts-engine.js
  // (он лениво подключается только внутри resolveTtsEngine()) — просто проверяет,
  // есть ли хоть какой-то движок, которым можно озвучить текст.
  function ttsAvailable() {
    return ('speechSynthesis' in window) ||
           !!(window.indexedDB && window.WebAssembly && window.fetch);
  }

  // Vosk load/playback failures were previously silent (console.warn only) —
  // the alphacephei.com CORS outage went unnoticed in production for days
  // until a user manually checked DevTools. Same ym() reachGoal pattern as
  // js/enhancements.js's quiz tracking.
  // B4: legacy-only reporters — callers are the pre-module legacy chain
  // (this one + reportTtsOutcome below); live sessions are reported by
  // v2's mirror in reader-tts.js (same counter/goal names).
  function reportTtsIssue(reason) {
    var category = /warmup/i.test(String(reason)) ? 'warmup' : /chunk_playback/i.test(String(reason)) ? 'playback' : /synth_stall/i.test(String(reason)) ? 'stall' : 'other';
    try {
      window.ym && window.ym(108779157, 'reachGoal', 'vosk_tts_failed', { category: category });
    } catch (_) {}
  }

  // Success-side counterpart to reportTtsIssue: which engine actually started
  // playing this session ('vosk' | 'webspeech'). Without it we could only see
  // failures, never the Vosk-vs-Web-Speech split — which is exactly why the CSP
  // outage stayed invisible for days (a broken Vosk just silently fell back and
  // nothing was logged). See AuditRepo TTS-OUTCOME-TELEMETRY. Fire-and-forget.
  function reportTtsOutcome(engine) {
    try {
      window.ym && window.ym(108779157, 'reachGoal', 'tts_engine_selected', { engine: engine });
    } catch (_) {}
  }

  function cancelActiveEngine() {
    if (ttsState.engine === 'vosk' && window.VoskTTSEngine) {
      window.VoskTTSEngine.cancel(ttsState.utterance);
    } else if ('speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch (_) {}
    }
  }

  var _voskEngineScriptPromise = null;
  var VOSK_ENGINE_SRC = '/js/vosk-tts-engine.js?v=868168e5';
  var TTS_NOTICE_CSS_SRC = '/css/tts-download-notice.css?v=a72ba924';
  var fallbackTtsNoticeTimer = null;

  function ensureFallbackTtsNoticeStyles() {
    if (document.querySelector('link[data-gb-tts-download-notice]')) return;
    var link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = TTS_NOTICE_CSS_SRC;
    link.setAttribute('data-gb-tts-download-notice', 'true');
    document.head.appendChild(link);
  }

  function getFallbackTtsNotice() {
    var el = qs('.gb-tts-download-notice');
    if (!el) {
      el = document.createElement('div');
      el.className = 'gb-tts-download-notice';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      el.setAttribute('aria-atomic', 'true');
      el.innerHTML =
        '<span class="gb-tts-download-notice__icon" aria-hidden="true"></span>' +
        '<span class="gb-tts-download-notice__copy">' +
          '<strong class="gb-tts-download-notice__title"></strong>' +
          '<span class="gb-tts-download-notice__meta"></span>' +
        '</span>' +
        '<button class="gb-tts-download-notice__action" type="button" hidden></button>';
      document.body.appendChild(el);
    }
    var dismiss = el.querySelector('.gb-tts-download-notice__dismiss');
    if (!dismiss) {
      dismiss = document.createElement('button');
      dismiss.className = 'gb-tts-download-notice__dismiss';
      dismiss.type = 'button';
      dismiss.setAttribute('aria-label', 'Закрыть уведомление');
      dismiss.textContent = '×';
      el.appendChild(dismiss);
    }
    if (dismiss.dataset.gbDismissBound !== '1') {
      dismiss.dataset.gbDismissBound = '1';
      dismiss.addEventListener('click', function () {
        clearTimeout(fallbackTtsNoticeTimer);
        el.classList.remove('is-visible');
      });
    }
    var action = el.querySelector('.gb-tts-download-notice__action');
    if (action && action.getAttribute('data-gb-tts-action-bound') !== 'true') {
      action.setAttribute('data-gb-tts-action-bound', 'true');
      action.addEventListener('click', function () {
        var mode = action.getAttribute('data-action') || '';
        if (mode === 'cancel' && window.VoskTTSEngine) {
          window.VoskTTSEngine.cancelLoading({ persist: true });
        } else if (mode === 'switch') {
          window.dispatchEvent(new CustomEvent('gb:vosk-switch-request', { detail: { handled: false } }));
        } else if (mode === 'retry' || mode === 'enable' || mode === 'manual') {
          window.dispatchEvent(new CustomEvent('gb:vosk-retry-request', { detail: { mode: mode, handled: false } }));
        }
      });
    }
    return el;
  }

  function resolveFallbackPlaybackTruth() {
    var readerState = null;
    try {
      if (window.GBReaderTTS && typeof window.GBReaderTTS.getState === 'function') {
        readerState = window.GBReaderTTS.getState();
      }
    } catch (_) {}
    var activeReader = readerState || {
      engine: ttsState.engine,
      phase: ttsState.paused ? 'paused' : (ttsState.utterance || ttsState.chunks.length ? 'playing' : 'idle'),
      nativePlaybackStarted: !!ttsState.nativePlaybackStarted,
      nativePlaybackError: ttsState.nativePlaybackError,
      voskPlaybackStarted: !!ttsState.voskPlaybackStarted,
      speechAvailability: speechAvailability(),
    };
    var voskStarted = Boolean(
      activeReader && activeReader.voskPlaybackStarted === true && activeReader.engine === 'vosk' &&
      (activeReader.phase === 'playing' || activeReader.phase === 'paused')
    );
    var nativeStarted = Boolean(
      activeReader && activeReader.nativePlaybackStarted === true && activeReader.engine === 'webspeech' &&
      (activeReader.phase === 'playing' || activeReader.phase === 'starting' || activeReader.phase === 'paused')
    );
    var nativeError = activeReader && activeReader.nativePlaybackError ? String(activeReader.nativePlaybackError) : null;
    var availability = activeReader && activeReader.speechAvailability ? activeReader.speechAvailability : speechAvailability();
    return {
      nativeStarted: nativeStarted,
      nativeError: nativeError,
      voskStarted: voskStarted,
      speechAvailability: availability,
      nativeState: nativeStarted ? 'active' : nativeError ? 'error' : availability !== 'available' ? availability : 'unstarted',
    };
  }

  function showFallbackTtsStatus(stateName, options) {
    options = options || {};
    ensureFallbackTtsNoticeStyles();
    clearTimeout(fallbackTtsNoticeTimer);
    var el = getFallbackTtsNotice();
    var truth = resolveFallbackPlaybackTruth();
    var title = el.querySelector('.gb-tts-download-notice__title');
    var meta = el.querySelector('.gb-tts-download-notice__meta');
    var action = el.querySelector('.gb-tts-download-notice__action');
    var resolvedState = stateName;
    var row;
    if (stateName === 'browser') {
      if (truth.nativeStarted) {
        row = ['Сейчас системный голос', 'Улучшенный голос проверяется в фоне', null, ''];
      } else if (truth.nativeError) {
        resolvedState = 'error';
        row = ['Системный голос не запустился', 'Пробуем подготовить улучшенный голос', null, ''];
      } else if (truth.speechAvailability !== 'available') {
        row = ['Системный голос недоступен', 'Пробуем подготовить улучшенный голос', null, ''];
      } else {
        row = ['Запускаем системный голос', 'Улучшенный голос проверяется в фоне', null, ''];
      }
    } else if (stateName === 'preparing') {
      row = [
        'Проверяем улучшенный голос',
        truth.nativeStarted
          ? 'Системный голос уже работает'
          : truth.nativeError
          ? 'Системный голос не запустился'
          : truth.speechAvailability !== 'available'
          ? 'В браузере нет доступного русского голоса'
          : 'Подготовка локального голоса',
        null,
        ''
      ];
    } else if (stateName === 'disabled') {
      row = [
        'Улучшенный голос отключён',
        truth.nativeStarted
          ? 'Сейчас используется системный голос'
          : truth.nativeError
          ? 'Системный голос не запустился'
          : truth.speechAvailability !== 'available'
          ? 'Загрузка отключена · системный голос недоступен'
          : 'Автозагрузка локальной модели отключена',
        'enable',
        'Включить'
      ];
    } else if (stateName === 'save-data') {
      row = [
        'Включена экономия трафика',
        truth.nativeStarted
          ? 'Системный голос работает · модель около 280 МБ'
          : truth.nativeError
          ? 'Системный голос не запустился · модель около 280 МБ'
          : truth.speechAvailability !== 'available'
          ? 'Системный голос недоступен · модель около 280 МБ'
          : 'Автозагрузка отложена · модель около 280 МБ',
        'manual',
        'Загрузить'
      ];
    } else if (stateName === 'selected') {
      if (truth.voskStarted) {
        row = ['Работает улучшенный голос', 'Локальная модель · текст никуда не отправляется', null, ''];
      } else {
        resolvedState = 'ready';
        row = ['Улучшенный голос выбран', 'Начнёт говорить с текущего фрагмента', null, ''];
      }
    } else if (stateName === 'ready') {
      row = ['Улучшенный голос готов', 'Можно включить его сейчас или позже через PLAY', 'switch', 'Включить сейчас'];
    } else {
      resolvedState = 'error';
      row = [
        'Улучшенный голос не запустился',
        truth.nativeStarted
          ? 'Системный голос продолжает работать'
          : truth.nativeError
          ? 'Системный голос также завершился ошибкой'
          : truth.speechAvailability !== 'available'
          ? 'В этом браузере нет доступного запасного голоса'
          : 'Локальный голос не удалось запустить',
        'retry',
        'Повторить'
      ];
    }
    el.setAttribute('data-state', resolvedState);
    el.setAttribute('data-native-state', truth.nativeState);
    if (title) title.textContent = options.title || row[0];
    if (meta) meta.textContent = options.meta || row[1];
    if (action) {
      var actionMode = options.actionMode !== undefined ? options.actionMode : row[2];
      var actionLabel = options.actionLabel !== undefined ? options.actionLabel : row[3];
      action.hidden = !actionMode;
      action.setAttribute('data-action', actionMode || '');
      action.textContent = actionLabel || '';
      action.setAttribute('aria-label', options.actionAria || actionLabel || '');
    }
    // The first status must be paintable in the current rendering opportunity.
    // WebKit may defer requestAnimationFrame while the page is settling; queuing
    // visibility there lets later states overwrite the still-hidden browser notice.
    el.classList.add('is-visible');
    var autoHide = options.autoHide || (resolvedState === 'ready' ? 8500
      : (resolvedState === 'error' || resolvedState === 'disabled' || resolvedState === 'save-data') ? 9000 : 0);
    if (autoHide) {
      fallbackTtsNoticeTimer = setTimeout(function hideFallbackNotice() {
        if (el.matches(':hover') || el.contains(document.activeElement)) {
          fallbackTtsNoticeTimer = setTimeout(hideFallbackNotice, 1600);
          return;
        }
        el.classList.remove('is-visible');
      }, autoHide);
    }
    return el;
  }

  function showVoskStatus(stateName, options) {
    if (window.VoskTTSEngine && typeof window.VoskTTSEngine.showStatus === 'function') {
      return window.VoskTTSEngine.showStatus(stateName, options || {});
    }
    return showFallbackTtsStatus(stateName, options || {});
  }

  function findVoskEngineScript() {
    return Array.prototype.slice.call(document.scripts).find(function (script) {
      return /vosk-tts-engine\.js/i.test(script.src || '');
    }) || null;
  }

  function loadVoskEngineScript() {
    if (window.VoskTTSEngine) return Promise.resolve();
    if (_voskEngineScriptPromise) return _voskEngineScriptPromise;

    var s = findVoskEngineScript();
    if (s && s.dataset.gbVoskEngineState !== 'loading') {
      if (s.parentNode) s.parentNode.removeChild(s);
      s = null;
    }
    var created = !s;
    if (!s) {
      s = document.createElement('script');
      s.src = VOSK_ENGINE_SRC;
      s.defer = true;
      s.dataset.gbVoskEngineState = 'loading';
    }

    _voskEngineScriptPromise = new Promise(function (resolve, reject) {
      function fail(message) {
        s.dataset.gbVoskEngineState = 'failed';
        _voskEngineScriptPromise = null;
        reject(new Error(message));
      }
      function done() {
        if (window.VoskTTSEngine) {
          s.dataset.gbVoskEngineState = 'ready';
          resolve();
          return;
        }
        fail('vosk-tts-engine.js did not initialize');
      }
      s.addEventListener('load', done, { once: true });
      s.addEventListener('error', function () { fail('vosk-tts-engine.js load failed'); }, { once: true });
      if (created) document.head.appendChild(s);
    });
    return _voskEngineScriptPromise;
  }

  // Прогревает Vosk (скрипт движка + скачивание/разбор модели) в фоне, никогда
  // не блокируя текущее воспроизведение — пока модель не готова, play уже идёт
  // через Web Speech (см. resolveTtsEngine ниже); следующий клик «Слушать»
  // подхватит Vosk сам, если прогрев успел завершиться. Ошибка сети/модели —
  // тихая, просто остаёмся на Web Speech.
  // Пользователь на тарифе с экономией трафика (браузерный сигнал Save-Data)
  // либо явно отказавшийся раньше (localStorage) — не тянем ~280 МБ модель в
  // фоне, честно остаёмся на мгновенном системном голосе. Save-Data — только
  // подсказка (ограниченная поддержка), поэтому это НЕ запрет улучшенного
  // голоса, а лишь отказ от автоматической тяжёлой загрузки без спроса.
  var VOSK_WARMUP_OPTOUT_KEY = 'gbx-vosk-warmup';
  function voskWarmupBlockReason() {
    try { if (localStorage.getItem(VOSK_WARMUP_OPTOUT_KEY) === 'off') return 'disabled'; } catch (_) {}
    try {
      var c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
      if (c && c.saveData === true) return 'save-data';
    } catch (_) {}
    return null;
  }

  var _voskWarmupPromise = null;

  function warmVoskInBackground(options) {
    options = options || {};
    var manual = options.manual === true;
    var retry = options.retry === true;
    var preserveBrowserStatus = options.preserveBrowserStatus === true;
    var blockReason = voskWarmupBlockReason();

    if (!manual && blockReason) {
      showVoskStatus(blockReason);
      return Promise.resolve(null);
    }
    if (_voskWarmupPromise && !retry) return _voskWarmupPromise;

    if (!preserveBrowserStatus) showVoskStatus('preparing');
    _voskWarmupPromise = loadVoskEngineScript().then(function () {
      if (!(window.VoskTTSEngine && window.VoskTTSEngine.isSupported())) {
        throw new Error('enhanced voice is not supported by this browser');
      }
      if (window.VoskTTSEngine.isReady()) {
        showVoskStatus(ttsState.engine === 'webspeech' ? 'ready' : 'selected');
        return 'vosk';
      }
      if ((manual || retry) && typeof window.VoskTTSEngine.retryLoading === 'function') {
        return window.VoskTTSEngine.retryLoading({ clearOptOut: true }).then(function () { return 'vosk'; });
      }
      return window.VoskTTSEngine.ensureLoaded().then(function () { return 'vosk'; });
    }).then(function (result) {
      _voskWarmupPromise = null;
      return result;
    }, function (err) {
      _voskWarmupPromise = null;
      if (err && err.userCancelled) {
        if (voskWarmupBlockReason() === 'disabled') showVoskStatus('disabled');
        return null;
      }
      console.warn('[gbx-tts] background Vosk warm-up failed, staying on Web Speech:', err);
      showVoskStatus('error', { reason: (err && err.message) || String(err) });
      reportTtsIssue('background_warmup: ' + ((err && err.message) || err));
      return null;
    });
    return _voskWarmupPromise;
  }

  function switchCurrentSessionToVosk() {
    if (!(window.VoskTTSEngine && window.VoskTTSEngine.isReady())) {
      warmVoskInBackground({ manual: true, retry: true });
      return;
    }
    if (ttsState.engine === 'webspeech' && ttsState.chunks.length) {
      ttsState.runId += 1;
      ttsState.suppressEnd = true;
      cancelActiveEngine();
      ttsState.utterance = null;
      ttsState.nativePlaybackStarted = false;
      ttsState.voskPlaybackStarted = false;
      ttsState.engine = 'vosk';
      ttsState.suppressEnd = false;
      syncLegacyPlaybackTruth();
      reportTtsOutcome('vosk');
      showVoskStatus('selected', { autoHide: 1800 });
      if (!ttsState.paused && ttsState.chunkIdx < ttsState.chunks.length) {
        setEmberState('playing');
        speakNextChunk();
      }
      return;
    }
    ttsState.nativePlaybackStarted = false;
    syncLegacyPlaybackTruth();
    showVoskStatus('selected', { autoHide: 1800 });
  }

  addCleanListener(window, 'gb:vosk-retry-request', function (event) {
    if (event && event.detail) event.detail.handled = true;
    warmVoskInBackground({ manual: true, retry: true });
  });
  addCleanListener(window, 'gb:vosk-switch-request', function (event) {
    if (event && event.detail) event.detail.handled = true;
    switchCurrentSessionToVosk();
  });

  // Решает, каким движком озвучивать текущую сессию. Воспроизведение обязано
  // начинаться мгновенно (PremiumControls contract — data-state/speak не ждут
  // сеть): если Vosk уже прогрет (модель скачана и разобрана раньше, из кэша
  // IndexedDB) — используем сразу; иначе играем Web Speech без всякой задержки
  // и прогреваем Vosk в фоне для следующего раза. Ждём загрузку Vosk синхронно
  // только если Web Speech в браузере вообще отсутствует (иначе играть нечем).
  function resolveTtsEngine() {
    if (window.VoskTTSEngine && window.VoskTTSEngine.isReady()) {
      showVoskStatus('selected', { autoHide: 1800 });
      return Promise.resolve('vosk');
    }
    if ('speechSynthesis' in window && typeof window.SpeechSynthesisUtterance === 'function') {
      showVoskStatus('browser');
      warmVoskInBackground({ preserveBrowserStatus: true });
      return Promise.resolve('webspeech');
    }
    showVoskStatus('preparing');
    return warmVoskInBackground({ manual: true }).then(function (engine) {
      if (engine === 'vosk' && window.VoskTTSEngine && window.VoskTTSEngine.isReady()) return 'vosk';
      showVoskStatus('error', { meta: 'В этом браузере нет доступного запасного голоса' });
      return null;
    });
  }

  /* Russian voice picker — без него браузер берёт дефолтный (часто английский)
     голос, даже если u.lang='ru-RU'. */
  function pickRuVoice() {
    if (!('speechSynthesis' in window)) return null;
    var voices = [];
    try { voices = window.speechSynthesis.getVoices() || []; } catch (_) { return null; }
    if (!voices.length) return null;
    var ru = voices.filter(function (v) {
      return /^ru(?:[-_]|$)/i.test(v.lang || '') ||
             /рус|russian/i.test(((v.name || '') + ' ' + (v.lang || '')));
    });
    return ru.find(function (v) { return /google/i.test(v.name || ''); }) ||
           ru.find(function (v) { return v.localService === false; }) ||
           ru[0] || null;
  }
  if ('speechSynthesis' in window) {
    ttsState.voice = pickRuVoice();
    try { addCleanListener(window.speechSynthesis, 'voiceschanged', function () { ttsState.voice = pickRuVoice(); }); } catch (_) {}
  }

  // Вставки, которые русский голос не должен читать, будучи вкраплёнными
  // прямо в русский абзац (иначе textContent склеивает их с прозой):
  //   [lang="en"]     — англоязычные оригиналы цитат, названия трудов, термины;
  //   .gtip           — определения глоссария (всплывающая подсказка у .gterm);
  //   .fn-marker/.tooltip — маркеры сносок и их подсказки.
  // Латынь (lang="la") намеренно НЕ трогаем — короткие формулы читаются приемлемо.
  var TTS_STRIP_INLINE = '[lang="en"], [lang^="en-"], .gtip, .fn-marker, .tooltip';

  function readableRuText(el) {
    if (!el.querySelector(TTS_STRIP_INLINE)) {
      return (el.textContent || '').trim();
    }
    // Клонируем узел и вырезаем нечитаемые вставки, затем берём чистый текст.
    var clone = el.cloneNode(true);
    var marked = clone.querySelectorAll(TTS_STRIP_INLINE);
    Array.prototype.forEach.call(marked, function (n) {
      if (n.parentNode) n.parentNode.removeChild(n);
    });
    // Схлопнём осевшие двойные пробелы/пробелы перед пунктуацией после выреза.
    return (clone.textContent || '')
      .replace(/\s{2,}/g, ' ')
      .replace(/\s+([,.;:!?»])/g, '$1')
      .replace(/([«])\s+/g, '$1')
      .trim();
  }

  function collectArticleBlocks() {
    // Соберём читательский текст: только параграфы внутри <article>.
    // Возвращаем ПАРЫ {el, text} — тот же текст озвучки, но с DOM-узлами,
    // чтобы follow-скролл (см. READING FOLLOW ниже) мог вести читателя
    // по странице синхронно с озвучкой.
    var article = qs('article.article-body') ||
                  qs('article') ||
                  qs('main[data-pagefind-body]') ||
                  qs('main');
    if (!article) return [];
    var blocks = article.querySelectorAll('p, h2, h3, li');
    var out = [];
    Array.prototype.forEach.call(blocks, function (el) {
      // Пропускаем: метаданные, сноски, tooltips, notice (copyright/source),
      // и целые англоязычные блоки (оригиналы цитат/карточек, [lang="en"]).
      if (el.closest('.summary-card, .gtip, .fn-marker, .tooltip, .notice, ' +
                     '.original-author-card, .author-card, .gb-accuracy-block, ' +
                     '.note-box, .footnote, aside, .sources-block, ' +
                     '.reading-list-section, [hidden], [data-pagefind-ignore], ' +
                     '[lang="en"], [lang^="en-"]')) return;
      var t = readableRuText(el);
      if (t.length > 0) out.push({ el: el, text: t });
    });
    return out;
  }

  function getArticleText() {
    return collectArticleBlocks().map(function (b) { return b.text; }).join('. ');
  }

  /* =====================================================
     READING FOLLOW — плавный автоскролл за озвучкой.
     Просьба владельца: «скроллится вниз текст потихоньку от нажатия PLAY».
     Блоки статьи получают символьные диапазоны в общем TTS-тексте
     (join('. ') → +2 символа между блоками); на каждом продвижении озвучки
     ищем текущий блок и мягко центрируем его. Ручной скролл читателя
     (wheel/touch/клавиши — НЕ наш собственный smooth-scroll) приостанавливает
     follow на 20 секунд, потом ведение возобновляется само.
     ===================================================== */
  var followState = { map: [], lastEl: null, suspendUntil: 0, active: false, bound: false };

  function buildFollowMap() {
    var blocks = collectArticleBlocks();
    var map = [];
    var offset = 0;
    for (var i = 0; i < blocks.length; i++) {
      var len = blocks[i].text.length;
      map.push({ el: blocks[i].el, start: offset, end: offset + len });
      offset += len + 2; // '. ' между блоками
    }
    followState.map = map;
    followState.lastEl = null;
  }

  function suspendFollow() { followState.suspendUntil = Date.now() + 20000; }

  function bindFollowSuspend() {
    if (followState.bound) return;
    followState.bound = true;
    // Только реальные жесты пользователя: наш scrollIntoView их не порождает.
    addCleanListener(window, 'wheel', suspendFollow, { passive: true });
    addCleanListener(window, 'touchmove', suspendFollow, { passive: true });
    addCleanListener(window, 'keydown', function (e) {
      var k = e.key;
      if (k === 'ArrowUp' || k === 'ArrowDown' || k === 'PageUp' ||
          k === 'PageDown' || k === 'Home' || k === 'End' || k === ' ') suspendFollow();
    });
  }

  function followReading(charOffset) {
    if (!followState.active || !followState.map.length) return;
    if (Date.now() < followState.suspendUntil) return;
    var cur = null;
    for (var i = 0; i < followState.map.length; i++) {
      if (charOffset < followState.map[i].end) { cur = followState.map[i]; break; }
    }
    if (!cur || cur.el === followState.lastEl) return;
    followState.lastEl = cur.el;
    var reduce = false;
    try { reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (_) {}
    try {
      cur.el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
    } catch (_) { cur.el.scrollIntoView(); }
  }

  function splitTtsChunks(text) {
    // speechSynthesis в Chrome падает на utterances длиннее ~32000 chars.
    // Делим на ~350-символьные куски по границам предложений (было 180 —
    // поднято, т.к. Vosk синтезирует каждый chunk независимо без общего
    // контекста, и граница chunk'а слышна как сброс интонации; более
    // длинные chunk'и = реже такие сбросы, за счёт чуть более долгой
    // паузы перед стартом каждого chunk'а).
    // Без lookbehind (?<=...) — Safari <16.4 его не поддерживает (SyntaxError).
    var parts = text.split(/([.!?]+\s+)/);
    var chunks = [];
    var buf = '';
    for (var i = 0; i < parts.length; i++) {
      buf += parts[i];
      if (buf.length >= 350 && i % 2 === 1) {
        var trimmed = buf.trim();
        if (trimmed) chunks.push(trimmed);
        buf = '';
      }
    }
    var last = buf.trim();
    if (last) chunks.push(last);
    if (!chunks.length && text.trim()) chunks.push(text.trim());
    return chunks;
  }

  function getStoredRate() {
    var r = 1;
    try { r = parseFloat(localStorage.getItem('gb:audio:rate') || localStorage.getItem('gbx-tts-rate')) || 1; } catch (_) {}
    if (isNaN(r) || r < 0.5 || r > 3) r = 1;
    return r;
  }

  function updateProgress() {
    if (!ttsState.totalChars) return;
    var pct = Math.min(1, ttsState.spokenChars / ttsState.totalChars);
    qsa('.gb-ember').forEach(function (btn) {
      btn.style.setProperty('--p', String(pct));
    });
    if (pct >= 0.99) setEmberState('complete');
  }

  // B4: legacy-only chain link — callers are the dead rate-change handler
  // (guarded by ttsState.utterance, always null post-facade) and startTts.
  function speakNextChunk() {
    var runId = ttsState.runId;
    if (ttsState.chunkIdx >= ttsState.chunks.length) {
      ttsState.utterance = null;
      followState.active = false;
      mediaSessionSet('none');
      setEmberState('complete');
      return;
    }
    var chunk = ttsState.chunks[ttsState.chunkIdx];
    followReading(ttsState.spokenChars);

    function onChunkEnd() {
      // cancel() may still fire a synthetic end. Ignore that,
      // otherwise pause/rate-change can skip chunks or start duplicate utterances.
      if (runId !== ttsState.runId) return;
      if (ttsState.suppressEnd) { ttsState.suppressEnd = false; return; }
      ttsState.spokenChars += chunk.length;
      ttsState.chunkIdx += 1;
      updateProgress();
      if (!ttsState.paused) speakNextChunk();
    }
    function onChunkError(e) {
      if (runId !== ttsState.runId || ttsState.suppressEnd) {
        ttsState.suppressEnd = false;
        return;
      }
      // Если ошибка — стопаем чисто, без infinite loop
      console.warn('[gbx-tts] chunk error:', (e && e.error) || e);
      if (ttsState.engine === 'vosk') {
        ttsState.voskPlaybackStarted = false;
        reportTtsIssue('chunk_playback: ' + ((e && (e.error || e.message)) || e));
      } else {
        ttsState.nativePlaybackStarted = false;
        ttsState.nativePlaybackError = String((e && (e.error || e.message)) || e || 'speech-error');
      }
      syncLegacyPlaybackTruth();
      ttsState.utterance = null;
      setEmberState('idle');
    }

    if (ttsState.engine === 'vosk' && window.VoskTTSEngine) {
      ttsState.utterance = window.VoskTTSEngine.speak(chunk, getStoredRate(), VOSK_SPEAKER_ID, onChunkEnd, onChunkError);
      return;
    }

    var u = new SpeechSynthesisUtterance(chunk);
    u.rate = getStoredRate();
    u.lang = 'ru-RU';
    if (!ttsState.voice) ttsState.voice = pickRuVoice();
    if (ttsState.voice) u.voice = ttsState.voice;
    u.onstart = function () {
      if (runId !== ttsState.runId) return;
      ttsState.nativePlaybackStarted = true;
      ttsState.nativePlaybackError = null;
      syncLegacyPlaybackTruth();
    };
    u.onboundary = function (ev) {
      // Continuous ring: without this the ring only advanced on chunk ends
      // (~every 200 chars), which on a long article reads as "no progress".
      // Vosk plays pre-rendered <audio>, so this only applies to Web Speech.
      if (runId !== ttsState.runId || ttsState.paused) return;
      if (ev && typeof ev.charIndex === 'number' && ttsState.totalChars) {
        var done = ttsState.spokenChars + Math.min(ev.charIndex, chunk.length);
        var pctNow = Math.min(1, done / ttsState.totalChars);
        qsa('.gb-ember').forEach(function (btn) { btn.style.setProperty('--p', String(pctNow)); });
        followReading(done);
      }
    };
    u.onend = onChunkEnd;
    u.onerror = onChunkError;
    ttsState.utterance = u;
    window.speechSynthesis.speak(u);
  }

  // B4: legacy-only — sole caller is handlePlayClick's pre-module fallback
  // (the speed-chip path that used to speak through here now delegates to v2).
  function startTts() {
    if (!ttsAvailable()) {
      showToast('Браузер не поддерживает озвучку', false);
      return;
    }
    var text = getArticleText();
    if (!text || text.length < 20) {
      showToast('Текст статьи не найден', false);
      return;
    }
    ttsState.runId += 1;
    var myRun = ttsState.runId;
    ttsState.suppressEnd = false;
    cancelActiveEngine();
    ttsState.text = text;
    ttsState.chunks = splitTtsChunks(text);
    ttsState.chunkIdx = 0;
    ttsState.totalChars = text.length;
    ttsState.spokenChars = 0;
    ttsState.paused = false;
    ttsState.utterance = null;
    ttsState.engine = null;
    ttsState.nativePlaybackStarted = false;
    ttsState.nativePlaybackError = null;
    ttsState.voskPlaybackStarted = false;
    syncLegacyPlaybackTruth();
    resolveTtsEngine().then(function (engine) {
      if (myRun !== ttsState.runId) return; // stopped/replayed/navigated while we waited
      if (!engine) { showToast('Не удалось запустить озвучку', false); setEmberState('idle'); return; }
      ttsState.engine = engine;
      reportTtsOutcome(engine);
      // Пауза, нажатая пока мы ждали загрузку движка, не бампает runId (иначе
      // resumeTts() не смог бы отличить "продолжить с текущего chunk" от
      // "это устаревший запуск"), поэтому проверяем paused отдельно: инженю
      // фиксируем, но воспроизведение не стартуем — resumeTts() подхватит.
      if (ttsState.paused) return;
      setEmberState('playing');
      buildFollowMap();
      bindFollowSuspend();
      followState.active = true;
      followState.suspendUntil = 0;
      mediaSessionMeta();
      mediaSessionSet('playing');
      speakNextChunk();
    });
  }

  // B1 FACADE: pause through v2 (owns playback) and return — the legacy
  // body below would cancel v2's shared speechSynthesis voice and fork
  // ember state. Live via MediaSession on the 3 layouts where this script
  // installs handlers after the v2 module (kod-da-vinchi, lot, hermenevtika).
  function pauseTts() {
    if (window.GBReaderTTS && typeof window.GBReaderTTS.pause === 'function') {
      try { window.GBReaderTTS.pause(); } catch (_) {}
      return;
    }
    if (!ttsAvailable()) return;
    // Cancel-based pause (no real pause/resume in either engine).
    // Mark paused/suppress BEFORE cancel: some engines synchronously fire onend.
    ttsState.paused = true;
    ttsState.suppressEnd = true;
    cancelActiveEngine();
    ttsState.utterance = null;
    followState.active = false;
    mediaSessionSet('paused');
    setEmberState('paused');
  }

  // B4: legacy-only — sole caller is handlePlayClick's pre-module fallback.
  function resumeTts() {
    if (!ttsAvailable()) return;
    ttsState.paused = false;
    ttsState.suppressEnd = false;
    ttsState.runId += 1;
    followState.active = true;
    followState.suspendUntil = 0;
    mediaSessionSet('playing');
    setEmberState('playing');
    // Restart from saved chunk position (neither engine supports real resume)
    speakNextChunk();
  }

  // B1: double-ownership RESOLVED by the facade inside — stop routes through
  // v2 first (owns playback/ember/MediaSession); the legacy reset after it
  // writes the same idle values and stays as the pre-module fallback.
  // Pause/seek siblings (pauseTts/skipChunk) delegate the same way.
  function stopTts() {
    // B1 FACADE: stop through v2 first — it owns playback, ember state and
    // MediaSession. The legacy reset below stays as belt-and-braces (same
    // idle values v2 writes) and as the only path pre-module.
    if (window.GBReaderTTS && typeof window.GBReaderTTS.stop === 'function') {
      try { window.GBReaderTTS.stop(); } catch (_) {}
    }
    if (!ttsAvailable()) return;
    ttsState.runId += 1;
    ttsState.suppressEnd = true;
    cancelActiveEngine();
    ttsState.paused = false;
    ttsState.utterance = null;
    ttsState.chunkIdx = 0;
    ttsState.spokenChars = 0;
    ttsState.engine = null;
    ttsState.nativePlaybackStarted = false;
    ttsState.nativePlaybackError = null;
    ttsState.voskPlaybackStarted = false;
    syncLegacyPlaybackTruth();
    followState.active = false;
    mediaSessionSet('none');
    setEmberState('idle');
    qsa('.gb-ember').forEach(function (btn) { btn.style.setProperty('--p', '0'); });
  }

  /* =====================================================
     MEDIA SESSION — фоновая озвучка с системными контролами.
     Просьба владельца: PLAY должен жить при свёрнутой вкладке/выключенном
     экране, с красивой обложкой в шторке/на локскрине.

     Как это работает:
     - Web Speech в фоновой вкладке троттлится браузером; чтобы вкладка
       считалась «звучащей» (и не засыпала), на время озвучки играет
       ЯКОРЬ — крошечный зацикленный WAV чистой цифровой тишины
       (blob:, т.к. CSP страниц разрешает media-src 'self' blob:).
       Он же даёт браузеру право показать медиа-уведомление.
     - navigator.mediaSession получает метаданные страницы (заголовок,
       серия, обложка og:image + фирменный SVG /images/tts-artwork.svg)
       и обработчики: play/pause/stop + перемотка по chunk'ам (±).
     - Vosk-ветка играет реальные <audio> — якорь ей не мешает
       (тишина), а метаданные/обработчики те же.
     Закрытая вкладка озвучку не переживает — это предел веб-платформы
     (нужен бы серверный аудиофайл + SW; текст синтезируется на клиенте).
     ===================================================== */
  var msAnchor = null;

  function silentWavUrl() {
    // 0.4с тишины, mono 8kHz 16bit — 6.4KB нулей; собирается на лету.
    var samples = 3200, data = 44 + samples * 2;
    var buf = new ArrayBuffer(data), v = new DataView(buf);
    function str(off, s) { for (var i = 0; i < s.length; i++) v.setUint8(off + i, s.charCodeAt(i)); }
    str(0, 'RIFF'); v.setUint32(4, data - 8, true); str(8, 'WAVE');
    str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true);
    v.setUint16(22, 1, true); v.setUint32(24, 8000, true);
    v.setUint32(28, 16000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    str(36, 'data'); v.setUint32(40, samples * 2, true);
    return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
  }

  function ensureAnchor() {
    if (msAnchor) return msAnchor;
    try {
      msAnchor = document.createElement('audio');
      msAnchor.src = silentWavUrl();
      msAnchor.loop = true;
      msAnchor.volume = 0.01; // не muted: muted-аудио не удерживает вкладку «звучащей»
      msAnchor.setAttribute('playsinline', '');
      msAnchor.style.display = 'none';
      document.body.appendChild(msAnchor);
    } catch (_) { msAnchor = null; }
    return msAnchor;
  }

  // B1 FACADE: seek through v2. NOT dead: on the 3 layouts where this
  // script's tag follows the v2 module tag (kod-da-vinchi, lot,
  // hermenevtika article), the engine installs MediaSession handlers last
  // and these seek actions are live. Early return keeps legacy chunk state
  // from forking; legacy body stays as the pre-module fallback.
  function skipChunk(delta) {
    if (window.GBReaderTTS && typeof window.GBReaderTTS.skip === 'function') {
      try { window.GBReaderTTS.skip(delta); } catch (_) {}
      return;
    }
    if (!ttsState.chunks.length) return;
    var next = Math.max(0, Math.min(ttsState.chunks.length - 1, ttsState.chunkIdx + delta));
    ttsState.runId += 1;
    ttsState.suppressEnd = true;
    cancelActiveEngine();
    ttsState.utterance = null;
    ttsState.chunkIdx = next;
    var spoken = 0;
    for (var i = 0; i < next; i++) spoken += ttsState.chunks[i].length;
    ttsState.spokenChars = spoken;
    updateProgress();
    if (!ttsState.paused) { ttsState.suppressEnd = false; speakNextChunk(); }
  }

  function mediaSessionMeta() {
    if (!('mediaSession' in navigator)) return;
    try {
      var h1 = qs('article h1, main h1, h1');
      var title = (h1 && h1.textContent.trim()) || document.title;
      var seriesLab = qs('.gbs-rail .gbs-series-title, .toc-head-txt .lab');
      var album = (seriesLab && seriesLab.textContent.trim()) || 'Господь Бог — Сила Моя';
      var art = [{ src: '/images/tts-artwork.svg', sizes: 'any', type: 'image/svg+xml' }];
      var og = qs('meta[property="og:image"]');
      if (og && og.content) {
        // og:image задан абсолютным прод-адресом; для MediaSession нужен этот же файл
        // с текущего хоста, иначе CSP img-src блокирует загрузку обложки.
        var ogSrc = og.content;
        try {
          var ogUrl = new URL(ogSrc, location.href);
          if (ogUrl.origin !== location.origin) ogSrc = ogUrl.pathname + ogUrl.search;
        } catch (e) { /* оставляем как есть */ }
        art.unshift({ src: ogSrc, sizes: '1200x630', type: 'image/webp' });
      }
      navigator.mediaSession.metadata = new MediaMetadata({
        title: title, artist: 'Господь Бог — Сила Моя', album: album, artwork: art,
      });
      navigator.mediaSession.setActionHandler('play', function () { handlePlayClick(null); });
      navigator.mediaSession.setActionHandler('pause', function () { pauseTts(); mediaSessionSet('paused'); });
      navigator.mediaSession.setActionHandler('stop', function () { stopTts(); });
      navigator.mediaSession.setActionHandler('seekbackward', function () { skipChunk(-1); });
      navigator.mediaSession.setActionHandler('seekforward', function () { skipChunk(1); });
    } catch (_) {}
  }

  function mediaSessionSet(state) {
    var a = state === 'playing' ? ensureAnchor() : msAnchor;
    if (a) {
      if (state === 'playing') { try { a.play().catch(function () {}); } catch (_) {} }
      else { try { a.pause(); } catch (_) {} }
    }
    if ('mediaSession' in navigator) {
      try { navigator.mediaSession.playbackState = state === 'none' ? 'none' : state; } catch (_) {}
    }
  }

  // Применяем новую скорость на лету при выборе из Speed panel
  addCleanListener(window, 'gb:tts-rate-change', function (ev) {
    if (!ttsAvailable()) return;
    if (!ttsState.utterance || ttsState.chunkIdx >= ttsState.chunks.length) return;
    // Останавливаем текущий chunk и перестартуем с того же места.
    // Guard against cancel() firing onend and double-advancing the queue.
    ttsState.runId += 1;
    ttsState.suppressEnd = true;
    cancelActiveEngine();
    ttsState.utterance = null;
    if (!ttsState.paused) {
      ttsState.suppressEnd = false;
      speakNextChunk();
    }
  });

  function currentTtsUiState(clickedEmber) {
    // ttsState is the single source of truth. The clicked ember is only a
    // fallback for external engines / initial SSR state; never read an arbitrary
    // first `.gb-ember`, because Gill v16 renders desktop + mobile embers.
    if (ttsState.paused) return 'paused';
    if (ttsState.utterance) return 'playing';
    if (clickedEmber && clickedEmber.dataset && clickedEmber.dataset.state === 'complete') return 'complete';
    return clickedEmber && clickedEmber.dataset ? (clickedEmber.dataset.state || 'idle') : 'idle';
  }

  function handlePlayClick(clickedEmber) {
    // B1 FACADE: TTS v2 (reader-tts) owns all playback on engine pages —
    // ember clicks already reach it via capture, and this direct-call path
    // (speed chips, MediaSession) must not drive the legacy state machine.
    // GBAudio priority is preserved inside v2's toggle(). The legacy branch
    // below runs only when the v2 module hasn't executed yet.
    if (window.GBReaderTTS && typeof window.GBReaderTTS.toggle === 'function') {
      try { window.GBReaderTTS.toggle(); } catch (_) {}
      return;
    }
    var state = currentTtsUiState(clickedEmber);
    // Vosk TTS (нейросеть) с автооткатом на Web Speech API
    if (ttsAvailable()) {
      if (state === 'playing')      { pauseTts();  return; }
      if (state === 'paused')       { resumeTts(); return; }
      if (state === 'complete')     { stopTts(); startTts(); return; }
      /* idle/none */                 startTts();
      return;
    }

    // Нет TTS вообще
    showToast('Браузер не поддерживает озвучку', false);
  }

  /* =====================================================
     TOAST
     gb-fc-toast — отдельный элемент, не конфликтует с bookmark toast
     ===================================================== */
  function getToast() {
    var el = qs('.gb-fc-toast');
    if (el) return el;

    el = document.createElement('div');
    el.className = 'gb-fc-toast';
    el.setAttribute('aria-live', 'polite');
    el.setAttribute('aria-atomic', 'true');
    el.innerHTML =
      '<svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>' +
      '<span></span>';
    document.body.appendChild(el);
    return el;
  }

  function showToast(message, showCheck) {
    var toast = getToast();
    var svg = toast.querySelector('svg');
    var span = toast.querySelector('span');
    if (span) span.textContent = message;
    if (svg) svg.style.display = showCheck ? '' : 'none';
    toast.classList.add('is-open');
    // Shared ownership token: reader-actions.js notify() shows on the same
    // element with its own timer — a stale timeout must not hide a fresh
    // message from the other module.
    clearTimeout(toastTimer);
    window.__gbFcToastToken = (window.__gbFcToastToken || 0) + 1;
    var shownToken = window.__gbFcToastToken;
    toastTimer = setTimeout(function () {
      if (window.__gbFcToastToken === shownToken) toast.classList.remove('is-open');
    }, 2200);
  }

  /* =====================================================
     SCROLL TO TOP
     Делегирует на SiteUtils если доступен.
     ===================================================== */
  function scrollTop() {
    var utils = window.SiteUtils;
    if (utils && typeof utils.scrollToTop === 'function') {
      utils.scrollToTop();
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  /* =====================================================
     FONT SIZE
     ===================================================== */
  var FONT_SCALE_KEY = 'gb:font-scale';
  var fontScale = (function() {
    try {
      var prefs = window.GBReaderPreferences && window.GBReaderPreferences.get();
      var s = prefs ? parseFloat(prefs.fontScale) : parseFloat(localStorage.getItem(FONT_SCALE_KEY));
      return (!isNaN(s) && s >= 0.85 && s <= 1.25) ? s : 1;
    } catch (_) { return 1; }
  })();
  function applyFontScale() {
    var article = qs('article.article-body') || qs('.article-main') || qs('main');
    if (article) article.style.fontSize = fontScale === 1 ? '' : (fontScale * 100) + '%';
  }
  function changeFontSize(direction) {
    fontScale = Math.max(0.85, Math.min(1.25, Math.round((fontScale + direction * 0.05) * 100) / 100));
    if (window.GBReaderPreferences && typeof window.GBReaderPreferences.set === 'function') {
      window.GBReaderPreferences.set({ fontScale: fontScale }, { source: 'floating-cluster' });
    } else {
      try { localStorage.setItem(FONT_SCALE_KEY, String(fontScale)); } catch (_) {}
    }
    applyFontScale();
  }

  /* =====================================================
     KEYBOARD SHORTCUTS (аналог референса)
     Opt-in: активируется только если на <body> или любом [data-fc-root]
     есть data-fc-shortcuts="true" (или data-gb-shortcuts="true" — legacy alias).
     Без opt-in — глобальные D/S/T/B НЕ перехватываются.
     ===================================================== */
  function shortcutsEnabled() {
    if (document.body && (document.body.getAttribute('data-fc-shortcuts') === 'true' ||
                          document.body.getAttribute('data-gb-shortcuts') === 'true')) {
      return true;
    }
    var roots = qsa('[data-fc-root]');
    for (var i = 0; i < roots.length; i++) {
      var r = roots[i];
      if (r.getAttribute('data-fc-shortcuts') === 'true' ||
          r.getAttribute('data-gb-shortcuts') === 'true') {
        return true;
      }
    }
    return false;
  }

  function initKeyboard() {
    if (!shortcutsEnabled()) return;
    addCleanListener(document, 'keydown', function (e) {
      var isInput = e.target.matches('input, textarea, select, [contenteditable]');
      if (isInput) return;

      if (e.key === 'd' || e.key === 'D') { e.preventDefault(); toggleTheme(); }
      if (e.key === 's' || e.key === 'S') { e.preventDefault(); saveCurrent(); }
      if (e.key === 't' || e.key === 'T') { e.preventDefault(); handlePlayClick(); }
      if (e.key === 'b' || e.key === 'B') { e.preventDefault(); scrollTop(); }
    });
  }

  /* =====================================================
     BODY CLASS — gb-cluster-single-active для скрытия дублей
     ===================================================== */
  function activateSinglePilot() {
    document.body.classList.add('gb-cluster-single-active');
  }

  function activateSeriesPilot() {
    document.body.classList.add('gb-cluster-series-active');
  }

  /* =====================================================
     CLICK DELEGATION
     Один обработчик на весь кластер.
     ===================================================== */
  function dispatchClusterAction(action, btn) {
    if (action === 'theme')     { toggleTheme(); }
    else if (action === 'search')    { openSearch(btn); }
    else if (action === 'play')      { handlePlayClick(btn); }
    else if (action === 'stop')      { stopTts(); }
    else if (action === 'save')      { saveCurrent(btn); }
    else if (action === 'scroll-top'){ scrollTop(); }
    else if (action === 'font-up')   { changeFontSize(1); }
    else if (action === 'font-down') { changeFontSize(-1); }
  }

  function initCluster(root) {
    if (root._gbClusterInit) return; // P1-8: prevent double init
    root._gbClusterInit = true;
    addCleanListener(root, 'click', function (e) {
      // A reparented canonical control subtree can live inside another
      // data-fc-root (Grok focus rail). A click belongs to its NEAREST root,
      // not every ancestor root. Preserve normal document bubbling so other
      // owners can dismiss outside-click popovers without stopPropagation.
      var nearestRoot = e.target && e.target.closest && e.target.closest('[data-fc-root]');
      if (nearestRoot && nearestRoot !== root) return;
      // Также обрабатываем GBS2-style theme buttons (data-gbs2-theme)
      if (e.target.closest('[data-gbs2-theme]')) { toggleTheme(); return; }
      if (e.target.closest('[data-gbs2-search]')) { openSearch(e.target.closest('[data-gbs2-search]')); return; }
      var btn = e.target.closest('[data-fc-action]');
      if (!btn) return;
      dispatchClusterAction(btn.getAttribute('data-fc-action'), btn);
    });
  }

  /* =====================================================
     GILL RAIL CONTROLS
     Инициализирует floating-cluster controls в gbs2-rail
     ===================================================== */
  function initGillRail() {
    // FIX (PremiumControls clickability): Gill pages render TWO
    // [data-fc-controls="gill-rail"] containers (desktop rail + mobile bottom
    // bar). Previous qs() grabbed only the first (the hidden one), so the
    // VISIBLE desktop rail theme/search buttons stayed unwired and did not
    // respond to clicks. Per rollout-plan runtime contract #1 ("init every
    // root"), iterate ALL gill-rail containers.
    var railControlsAll = qsa('[data-fc-controls="gill-rail"]');
    if (!railControlsAll.length) return;
    railControlsAll.forEach(function (rail) { initCluster(rail); });
    // Wire gbs2 theme/search buttons that exist outside fc-controls scope
    var gbs2ThemeBtns = qsa('[data-gbs2-theme]');
    gbs2ThemeBtns.forEach(function(btn) {
      addCleanListener(btn, 'click', toggleTheme);
    });
    var gbs2SearchBtns = qsa('[data-gbs2-search]');
    gbs2SearchBtns.forEach(function(btn) {
      addCleanListener(btn, 'click', function() { openSearch(btn); });
    });
    // Expose public API for pages that use gill-rail without data-fc-root
    if (!window.__gbCluster) {
      window.__gbCluster = {
        setTheme: setTheme, toggleTheme: toggleTheme,
        setSaved: setSaved, setEmberState: setEmberState,
        showToast: showToast, openSearch: openSearch,
      };
    }
  }

  /* =====================================================
     SCALABLE SERIES-RAIL (Gill) — TOC-disclosure / demand-scroll
     Desktop-only chrome (rail is display:none <64em). Additive: wires the
     controls on GillSeriesRail.astro. No new framework, uses the same
     qs/qsa/addCleanListener helpers as the rest of the file.
       #gbsTocToggle    → toggle .toc-collapsed on .gbs2-current
                          (persist gb:rail:toc-collapsed)
       .gbs2-rmid       → .is-scrolling while scrolling (fade the scrollbar)
                        + auto-centre the current-part card on load
     (The narrow-spine rail-collapse mode — .rail-narrow, #gbsRailCollapse,
     .gbs-rail-spine — was removed per owner: unclear purpose, not worth
     the complexity.) */
  function initGillRailScalable() {
    var world = qs('.gbs2-world[data-gill-v16]');
    if (!world) return;
    var rail = qs('.gbs-rail', world);
    if (!rail) return;

    var TOC_KEY = 'gb:rail:toc-collapsed';

    var tocToggle = qs('#gbsTocToggle');
    var current = qs('.gbs2-current', rail);
    var rmid = qs('.gbs2-rmid', rail);

    function readFlag(key) {
      try { return localStorage.getItem(key) === '1'; } catch (_) { return false; }
    }
    function writeFlag(key, on) {
      try { localStorage.setItem(key, on ? '1' : '0'); } catch (_) {}
    }

    function applyTocCollapsed(on) {
      if (current) current.classList.toggle('toc-collapsed', on);
      var tocRegion = qs('.gbs2-tocscroll', current || rail);
      if (tocRegion) {
        if (window.gbSetFolded) window.gbSetFolded(tocRegion, on, tocToggle);
        else if (on) tocRegion.setAttribute('inert', '');
        else tocRegion.removeAttribute('inert');
      }
      if (tocToggle) {
        tocToggle.setAttribute('aria-expanded', on ? 'false' : 'true');
        tocToggle.setAttribute('aria-label', on ? 'Развернуть оглавление части' : 'Свернуть оглавление части');
      }
    }

    // Apply persisted state with transitions suppressed for one frame (no
    // height-jump animation on first paint), then release the guard.
    var tocCollapsed = readFlag(TOC_KEY);
    world.classList.add('no-anim');
    applyTocCollapsed(tocCollapsed);
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { world.classList.remove('no-anim'); });
    });

    if (tocToggle) {
      addCleanListener(tocToggle, 'click', function () {
        tocCollapsed = !tocCollapsed;
        applyTocCollapsed(tocCollapsed);
        writeFlag(TOC_KEY, tocCollapsed);
      });
    }

    if (rmid) {
      // The desktop rail may first be hidden. Measure again once its real
      // dimensions are known. Only the rail scrolls, never the document.
      if (current) {
        var frame = 0, positioned = false, manual = false, sizes;
        function stopPositioning() {
          manual = true;
          if (frame) cancelAnimationFrame(frame);
          if (sizes) sizes.disconnect();
        }
        function positionCurrent() {
          if (manual || frame) return;
          frame = requestAnimationFrame(function () {
            frame = 0;
            if (manual || !rmid.clientHeight || rmid.scrollHeight <= rmid.clientHeight + 4) return;
            var bounds = rmid.getBoundingClientRect();
            var card = current.getBoundingClientRect();
            var target = tocToggle ? tocToggle.getBoundingClientRect() : card;
            if (!target.height || !target.width) return;
            if (positioned && target.top >= bounds.top && target.bottom <= bounds.bottom) return;
            // Keep the title above the toggle if the whole card cannot fit.
            var top = card.height <= bounds.height
              ? card.top - (bounds.height - card.height) / 2
              : Math.max(card.top, target.bottom - bounds.height);
            rmid.scrollTop += top - bounds.top;
            positioned = true;
          });
        }
        // A wheel, a touch, a scrollbar drag or keyboard navigation hands
        // control to the reader, even if a font or the panel finishes late.
        ['wheel', 'pointerdown', 'keydown'].forEach(function (type) {
          addCleanListener(rmid, type, stopPositioning, { passive: true });
        });
        if (abortCtrl) abortCtrl.signal.addEventListener('abort', stopPositioning, { once: true });
        if (window.ResizeObserver) {
          sizes = new ResizeObserver(positionCurrent);
          sizes.observe(rmid);
          sizes.observe(current);
        }
        addCleanListener(rail, 'gb:reader-rail-ready', positionCurrent);
        if (document.fonts) addCleanListener(document.fonts, 'loadingdone', positionCurrent);
        positionCurrent();
      }

      // Fade the premium scrollbar in while scrolling, out shortly after.
      var scrollTimer = null;
      addCleanListener(rmid, 'scroll', function () {
        rmid.classList.add('is-scrolling');
        if (scrollTimer) clearTimeout(scrollTimer);
        scrollTimer = setTimeout(function () { rmid.classList.remove('is-scrolling'); }, 900);
      }, { passive: true });
    }
  }

  /* =====================================================
     SYNC SAVE STATE
     The canonical store owns migration, persistence and all-surface labels.
     ===================================================== */
  function syncSaveState() {
    var store = favoriteStore();
    if (store && typeof store.syncButtons === 'function') {
      store.syncButtons();
      return;
    }
    window.addEventListener('gb:favorite-store-ready', function () {
      var readyStore = favoriteStore();
      if (readyStore && typeof readyStore.syncButtons === 'function') readyStore.syncButtons();
    }, { once: true });
  }


  /* =====================================================
     MOBILE FALLBACK CONTROLS
     Some series-rich/GBS2 families keep their canonical controls in the
     desktop rail (`.gbs2-rail` / nagornaya sidebar). On mobile that rail is
     display:none, so the existing Play/Save DOM is correctly scoped but becomes
     0×0 and untappable. Create one mobile-only clone before PlayEmber wrapping
     so initPlayExpand/initCluster wire it like a normal PremiumControls root.
     ===================================================== */
  function hasVisibleEmber() {
    return qsa('.gb-ember').some(function (el) {
      var rect = el.getBoundingClientRect();
      return rect.width >= 30 && rect.height >= 30 &&
             window.getComputedStyle(el).visibility !== 'hidden' &&
             window.getComputedStyle(el).display !== 'none';
    });
  }

  function stripIds(root) {
    qsa('[id]', root).forEach(function (el) { el.removeAttribute('id'); });
  }

  function ensureMobileFallbackControls() {
    if (!window.matchMedia || !window.matchMedia('(max-width: 899px)').matches) return;
    if (qs('.gb-mobile-fallback-controls')) return;
    if (hasVisibleEmber()) return;

    var source = qs('[data-fc-root] .gb-ember') || qs('[data-fc-controls] .gb-ember');
    if (!source) return;
    var sourceRoot = source.closest('[data-fc-root], [data-fc-controls]');
    if (!sourceRoot) return;

    var clone = sourceRoot.cloneNode(true);
    stripIds(clone);
    clone.classList.add('gb-mobile-fallback-controls');
    clone.setAttribute('data-fc-mobile-fallback', 'true');
    clone.setAttribute('role', 'region');
    clone.setAttribute('aria-label', 'Быстрые действия чтения');
    document.body.appendChild(clone);
    document.dispatchEvent(new Event('gb:mobile-fallback-ready'));
  }

  /* =====================================================
     MAIN INIT
     ===================================================== */
  ready(function () {
    // 0. Global delegated listeners for GBS2-style controls (works regardless of DOM hierarchy)
    addCleanListener(document, 'click', function(e) {
      if (e.target.closest('[data-gbs2-theme]')) { e.stopPropagation(); toggleTheme(); }
      if (e.target.closest('[data-gbs2-search]')) { e.stopPropagation(); openSearch(e.target.closest('[data-gbs2-search]')); }

      // Gill TOC overlays are siblings of .mobile-bottom-bar, so their
      // data-fc-action buttons are outside every [data-fc-root]/[data-fc-controls]
      // delegated cluster. Keep the canonical action semantics for those
      // out-of-cluster buttons without double-handling in normal clusters.
      var fcBtn = e.target.closest('[data-fc-action]');
      if (fcBtn && !fcBtn.closest('[data-fc-root], [data-fc-controls]')) {
        dispatchClusterAction(fcBtn.getAttribute('data-fc-action'), fcBtn);
      }
    }, true);  // capture phase — fires before any stopPropagation

    // 1. Inject SVG в ember кнопки (если SSR не вставил)
    initEmbers();
    initTocPopups();
    initActionHandlers();
    ensureMobileFallbackControls();
    initPlayExpand();
    initCustomSlotLongPressStop();
    initGillInlineSpeedRail();

    // 2. Gill rail / non-root cluster controls (работают без data-fc-root)
    initGillRail();
    initGillRailScalable();

    // 2b. GBS2 controls — Баптисты России series UI
    initGbs2Controls();

    // 3. Sync + keyboard + ARIA — run ALWAYS, even on pages without data-fc-root
    //    (Fix R6: early return at line 582 skipped these on gill-rail-only pages)
    syncThemeButtons();
    syncSaveState();
    if (fontScale !== 1) applyFontScale(); // restore persisted font scale
    initKeyboard();

    // Audit 2026-09-15: also cover direct gb:openSearch dispatches (fallback
    // path in openSearch and any external callers) with the same closer.
    window.addEventListener('gb:openSearch', closeOpenSheetsForSearch);

    // Ember ARIA labels
    qsa('.gb-ember').forEach(function (ember) {
      var state = ember.dataset.state || 'idle';
      updateEmberAriaLabel(state);
    });

    // 4. Инициализировать корни с data-fc-root (pilot activation)
    var roots = qsa('[data-fc-root]');
    roots.forEach(function(root) {
      var mode = root.getAttribute('data-fc-mode') || 'single';
      if (mode === 'single') activateSinglePilot();
      if (mode === 'series-lite') activateSeriesPilot();
      if (mode === 'nagornaya') activateSinglePilot();
      if (mode === 'series-rich') activateSeriesPilot();
      initCluster(root);
    });

    // 9. Публичный API (для отладки и интеграций)
    window.__gbCluster = {
      setTheme: setTheme,
      toggleTheme: toggleTheme,
      setSaved: setSaved,
      setEmberState: setEmberState,
      showToast: showToast,
      openSearch: openSearch,
    };
  });


  /* =====================================================
     v16 TOC POPUPS — Series & Part sheets
     ===================================================== */
  function enhanceGillMobileBarMarkup() {
    var bar = qs('.mobile-bottom-bar[data-fc-variant="gill"]');
    if (!bar) return;

    // This is a legacy shim: it upgrades the OLD one-level static root bar
    //   (button#mobTocBtn + div#gbs2MobSec + progress + pct + icon row)
    // to an intermediate structure. The v4 reference bar (GillSeriesMobileBar
    // .astro) already ships the final structure — a section button with
    // .mobile-btoc-section__label ("Сейчас читаете") + __main — and must NOT
    // be touched, or the shim grafts an extra unstyled "Оглавление части"
    // __sub line onto it (real regression caught 2026-07-08). Detect the new
    // markup by its label span and bail; the shim only exists for un-resynced
    // legacy root HTML, which never has that span.
    if (qs('.mobile-btoc-section__label')) return;

    bar.setAttribute('data-gill-mobile-bar', '');

    var tocBtn = qs('#mobTocBtn');
    if (tocBtn) {
      tocBtn.setAttribute('type', 'button');
      tocBtn.setAttribute('aria-label', 'Содержание серии');
      if (!tocBtn.querySelector('.mobile-toc-btn__label')) {
        var tocLabel = document.createElement('span');
        tocLabel.className = 'mobile-toc-btn__label';
        tocLabel.textContent = 'Серия';
        tocBtn.appendChild(tocLabel);
      }
    }

    var partBtn = qs('#mobPartTocBtn');
    var oldSection = qs('#gbs2MobSec');
    if (!partBtn && oldSection) {
      partBtn = document.createElement('button');
      partBtn.type = 'button';
      partBtn.className = 'mobile-btoc-section';
      partBtn.id = 'mobPartTocBtn';
      var sectionText = (oldSection.textContent || 'Оглавление части').replace(/\s+/g, ' ').trim();
      // a11y D-3b (browser audit 2026-10-13): no static aria-label here — the visible
      // «{section}» + «Оглавление части» pair below is the authoritative label, and a
      // hand-written name cannot satisfy WCAG 2.5.3 once the section text changes.

      var main = document.createElement('span');
      main.className = 'mobile-btoc-section__main';
      main.id = 'gbs2MobSec';
      main.textContent = sectionText;

      var sub = document.createElement('span');
      sub.className = 'mobile-btoc-section__sub';
      sub.textContent = 'Оглавление части';

      partBtn.appendChild(main);
      partBtn.appendChild(sub);
      oldSection.parentNode.replaceChild(partBtn, oldSection);
    } else if (partBtn) {
      partBtn.setAttribute('type', 'button');
      if (!partBtn.querySelector('.mobile-btoc-section__sub')) {
        var partSub = document.createElement('span');
        partSub.className = 'mobile-btoc-section__sub';
        partSub.textContent = 'Оглавление части';
        partBtn.appendChild(partSub);
      }
    }

    var iconRow = bar.querySelector('.mobile-icon-row');
    var meter = bar.querySelector('.mobile-btoc-meter');
    if (!meter) {
      var track = bar.querySelector('.mobile-btoc-progress-track');
      var pct = bar.querySelector('#gbs2MobPct');
      if (track && pct) {
        meter = document.createElement('div');
        meter.className = 'mobile-btoc-meter';
        meter.setAttribute('aria-hidden', 'true');
        bar.insertBefore(meter, iconRow || null);
        meter.appendChild(track);
        meter.appendChild(pct);
      }
    }
  }

  function initTocPopups() {
    enhanceGillMobileBarMarkup();
    var seriesToc = qs('#seriesTocOverlay');
    var partToc = qs('#partTocOverlay');
    var mobTocBtn = qs('#mobTocBtn');
    var mobPartTocBtn = qs('#mobPartTocBtn');
    var topResearchBtns = qsa('[data-gill-marginalia-open]');
    var backToSeries = qs('#backToSeries');

    [seriesToc, partToc].forEach(function(overlay) {
      if (!overlay) return; // ← guard added
      if (!overlay.classList.contains('is-open')) overlay.setAttribute('aria-hidden', 'true');
      var dialog = overlay.querySelector('.toc-sheet');
      if (dialog) dialog.setAttribute('aria-modal', 'true');
    });

    var GILL_OVERLAY_OWNERS = {
      seriesTocOverlay: 'gill-series-toc',
      partTocOverlay: 'gill-part-toc',
      gillSettingsOverlay: 'gill-settings'
    };

    function getOverlayRuntime() {
      return window.OverlayRuntime || null;
    }

    function gillOverlayOwner(el) {
      if (!el) return 'gill-overlay';
      return GILL_OVERLAY_OWNERS[el.id] || ('gill-overlay-' + (el.id || 'sheet'));
    }

    function syncGillOverlayClass() {
      var open = qs('.toc-overlay.is-open, .gill-settings-overlay.is-open');
      document.documentElement.classList.toggle('gb-gill-toc-open', Boolean(open));
    }

    function openOverlay(el, opener, options) {
      if (!el) return;
      options = options || {};
      el.classList.add('is-open');
      el.setAttribute('aria-hidden', 'false');
      syncGillOverlayClass();
      var owner = gillOverlayOwner(el);
      var runtime = getOverlayRuntime();
      if (runtime && typeof runtime.open === 'function') {
        runtime.open(owner, {
          element: el,
          opener: opener || document.activeElement,
          focusTarget: options.focusTarget || null,
          onRequestClose: options.onRequestClose || function(reason) { closeOverlay(el, reason, true); },
          closeOnEscape: true,
          trapFocus: options.trapFocus !== false,
          lockScroll: true
        });
      } else {
        var utils = window.SiteUtils;
        if (utils && typeof utils.lockScroll === 'function') utils.lockScroll(owner);
      }
      try { document.dispatchEvent(new CustomEvent('gb:gill-sheet-open')); } catch (_) {}
    }

    function closeOverlay(el, reason, restoreFocus) {
      if (!el) return;
      el.classList.remove('is-open');
      el.setAttribute('aria-hidden', 'true');
      var owner = gillOverlayOwner(el);
      var runtime = getOverlayRuntime();
      if (runtime && typeof runtime.close === 'function') {
        runtime.close(owner, reason || 'programmatic', { restoreFocus: restoreFocus !== false });
      } else {
        var utils = window.SiteUtils;
        if (utils && typeof utils.unlockScroll === 'function') utils.unlockScroll(owner);
      }
      syncGillOverlayClass();
    }

    // Mobile TOC button opens series
    if (mobTocBtn && seriesToc) {
      addCleanListener(mobTocBtn, 'click', function(e) { e.preventDefault(); closeOverlay(partToc, 'switch', false); openOverlay(seriesToc, e.currentTarget); });
    }

    // Explicit mobile Part TOC button opens the current article/part submenu.
    if (mobPartTocBtn && partToc) {
      addCleanListener(mobPartTocBtn, 'click', function(e) {
        e.preventDefault();
        e.stopPropagation();
        closeOverlay(seriesToc, 'switch', false);
        openOverlay(partToc, e.currentTarget);
        partToc.dispatchEvent(new CustomEvent('gb:gill-select-part-panel', { detail:{ panel:'toc' } }));
      });
    }
    // Top research uses the exact same modal owner as lower TOC: one sheet.
    topResearchBtns.forEach(function (btn) {
      if (!partToc) return;
      addCleanListener(btn, 'click', function (e) {
        e.preventDefault();
        closeOverlay(seriesToc, 'switch', false);
        openOverlay(partToc, e.currentTarget, {
          focusTarget: partToc.querySelector('[data-gbr-tab="research"]')
        });
        btn.setAttribute('aria-expanded','true');
        partToc.dispatchEvent(new CustomEvent('gb:gill-select-part-panel', { detail:{ panel:'research' } }));
      });
    });

    // Hardening against a stuck-open sheet rendering with the WRONG (mobile
    // vs desktop) chrome after a viewport crossing (window resize/rotate
    // while a sheet is open, or devtools panel toggling layout): close every
    // Gill sheet on breakpoint cross. Cheap and universal — protects every
    // series (Gill/Сердце/Баптисты/pastor) and every future one, not just
    // the two overlays audited today.
    // Native Gill chrome switches at 85em (not the earlier 64em
    // typography/rail-detail breakpoint). Keep the subscription in the
    // controller's cleanup registry so a re-init cannot retain old owners.
    var deskMq = window.matchMedia && window.matchMedia('(min-width:85em)');
    if (deskMq && deskMq.addEventListener) {
      addCleanListener(deskMq, 'change', function () {
        var active = document.activeElement;
        var opened = [seriesToc, partToc, settingsOverlay].filter(function (ov) {
          return ov && ov.classList.contains('is-open');
        });
        var lostFocus = !active || active === document.body || active === document.documentElement;
        var focusOwner = opened.find(function (ov) { return active && ov.contains(active); });
        // A browser may already have dropped focus when the old opener
        // becomes display:none. Recover only for an unambiguous open sheet.
        if (!focusOwner && lostFocus && opened.length === 1) focusOwner = opened[0];
        opened.forEach(function (ov) {
          if (ov === settingsOverlay) closeGillSheet(ov, false, 'breakpoint');
          else closeOverlay(ov, 'breakpoint', false);
        });
        if (!focusOwner) return;
        var runtime = getOverlayRuntime();
        if (runtime && runtime.topLayer && runtime.topLayer()) return;
        var current = document.activeElement;
        if (current && current !== document.body && current !== document.documentElement &&
            !focusOwner.contains(current)) return;
        var target = focusOwner === settingsOverlay
          ? qs(deskMq.matches ? '#railSettingsBtn' : '#mobSettingsBtn')
          : (deskMq.matches ? qs('#gbsTocToggle') : (mobPartTocBtn || mobTocBtn));
        if (target && target.isConnected && target.getClientRects().length &&
            !target.disabled && !target.closest('[inert],[hidden],[aria-hidden="true"]') &&
            getComputedStyle(target).visibility === 'visible' && target.focus) {
          try { target.focus({ preventScroll: true }); } catch (_) {}
        }
      });
    }

    // Back button in Part TOC → Series TOC
    if (backToSeries && seriesToc && partToc) {
      addCleanListener(backToSeries, 'click', function() {
        closeOverlay(partToc, 'switch', false);
        openOverlay(seriesToc, mobTocBtn || mobPartTocBtn);
      });
    }

    // Click on current series item → open Part TOC; non-current items navigate.
    if (seriesToc) {
      addCleanListener(seriesToc, 'click', function(e) {
        var item = e.target.closest('.toc-item');
        if (!item) return;
        if (item.classList.contains('is-current') && partToc) {
          e.preventDefault();
          e.stopPropagation();
          closeOverlay(seriesToc, 'switch', false);
          openOverlay(partToc, mobTocBtn || mobPartTocBtn);
          return;
        }
        // Non-current items are regular links — let them navigate
      });
    }

    // Close overlay on backdrop click
    [seriesToc, partToc].forEach(function(overlay) {
      if (!overlay) return;
      addCleanListener(overlay, 'click', function(e) {
        if (e.target === overlay) closeOverlay(overlay, 'backdrop', true);
      });
      // Close on handle tap/click (simple version)
      var handle = overlay.querySelector('.toc-sheet__handle');
      if (handle) {
        addCleanListener(handle, 'click', function() { closeOverlay(overlay, 'handle', true); });
      }
    });

    // OverlayRuntime owns Escape globally; fallback keeps legacy pages usable.
    addCleanListener(document, 'keydown', function(e) {
      if (getOverlayRuntime() || e.key !== 'Escape') return;
      if (partToc && partToc.classList.contains('is-open')) closeOverlay(partToc, 'escape', true);
      else if (seriesToc && seriesToc.classList.contains('is-open')) closeOverlay(seriesToc, 'escape', true);
    });

    // Gill v16 mobile bottom-bar dual-progress ring (article % + series %)
    // is driven centrally by updateScrollProgress() below — no separate
    // listener needed here (avoids two writers racing on the same nodes).

    // Single Settings sheet; research/study live only in native Analytics.
    var settingsOverlay = qs('#gillSettingsOverlay');
    // Settings sheet can now have TWO triggers (mobile bottom-bar gear +
    // desktop rail-foot gear) — both carry [data-gill-settings-open], so we
    // bind every match instead of a single #mobSettingsBtn id. Opening/closing
    // syncs aria-expanded on ALL triggers at once (only one is visible at a
    // given viewport width, but keeping both in sync is free and correct).
    var settingsBtns = qsa('[data-gill-settings-open]');
    var settingsOpener = null;
    var settingsFocusGeneration = 0;
    var extraOverlays = [settingsOverlay].filter(function(el) { return !!el; });

    extraOverlays.forEach(function(overlay) {
      if (!overlay.classList.contains('is-open')) overlay.setAttribute('aria-hidden', 'true');
      var dialog = overlay.querySelector('.toc-sheet');
      if (dialog) dialog.setAttribute('aria-modal', 'true');
    });

    function triggersFor(overlay) {
      if (overlay === settingsOverlay) return settingsBtns;
      return [];
    }
    function openGillSheet(overlay, triggers, opener) {
      if (!overlay) return;
      var generation = ++settingsFocusGeneration;
      var focusable = overlay.querySelector('input, button:not([data-overlay-close]):not(.toc-sheet__handle)');
      openOverlay(overlay, opener || (triggers && triggers[0]), {
        focusTarget: focusable,
        onRequestClose: function(reason) { closeGillSheet(overlay, true, reason); }
      });
      (triggers || []).forEach(function(t) { t.setAttribute('aria-expanded', 'true'); });
      if (!getOverlayRuntime() && focusable) setTimeout(function() {
        // A delayed legacy focus task must not target a dismissed sheet.
        if (generation !== settingsFocusGeneration || getOverlayRuntime() ||
            !overlay.classList.contains('is-open') || settingsOpener !== opener) return;
        // Focus may already have been deliberately moved inside this sheet.
        if (overlay.contains(document.activeElement)) return;
        try { focusable.focus({ preventScroll: true }); } catch(_) {}
      }, 20);
    }
    function closeGillSheet(overlay, restoreFocus, reason) {
      if (!overlay) return;
      ++settingsFocusGeneration;
      var triggers = triggersFor(overlay);
      closeOverlay(overlay, reason || 'programmatic', restoreFocus !== false);
      triggers.forEach(function(t) { t.setAttribute('aria-expanded', 'false'); });
      var actualOpener = settingsOpener;
      settingsOpener = null;
      // OverlayRuntime already restores its own opener. The legacy fallback
      // must use the same real initiating button, never the first DOM match.
      if (!getOverlayRuntime() && restoreFocus && actualOpener &&
          actualOpener.isConnected && actualOpener.getClientRects().length &&
          !actualOpener.closest('[inert],[hidden],[aria-hidden="true"]') &&
          getComputedStyle(actualOpener).visibility !== 'hidden' && actualOpener.focus) {
        try { actualOpener.focus({ preventScroll: true }); } catch(_) {}
      }
    }

    if (settingsBtns.length && settingsOverlay) {
      settingsBtns.forEach(function(btn) {
        addCleanListener(btn, 'click', function(e) {
          e.preventDefault();
          settingsOpener = e.currentTarget;
          openGillSheet(settingsOverlay, settingsBtns, settingsOpener);
        });
      });
    }

    extraOverlays.forEach(function(overlay) {
      addCleanListener(overlay, 'click', function(e) {
        // Only a direct hit on the backdrop closes — clicks inside the
        // sheet must never bubble-close it (owner: A-/A+ etc. stay open).
        if (e.target === overlay) closeGillSheet(overlay, true, 'backdrop');
      });
      var handle = overlay.querySelector('.toc-sheet__handle');
      if (handle) addCleanListener(handle, 'click', function() { closeGillSheet(overlay, true, 'handle'); });
      overlay.querySelectorAll('[data-overlay-close]').forEach(function(btn) {
        if (btn === handle) return; // The handle already has its own close listener.
        addCleanListener(btn, 'click', function() { closeGillSheet(overlay, true, 'button'); });
      });
      // Focus trap while this sheet is open.
      addCleanListener(overlay, 'keydown', function(e) {
        if (getOverlayRuntime() || e.key !== 'Tab' || !overlay.classList.contains('is-open')) return;
        var focusable = Array.prototype.slice.call(
          overlay.querySelectorAll('button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])')
        ).filter(function(el) { return el.offsetParent !== null; });
        if (!focusable.length) return;
        var first = focusable[0], last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      });
    });

    if (extraOverlays.length) {
      addCleanListener(document, 'keydown', function(e) {
        if (getOverlayRuntime() || e.key !== 'Escape') return;
        if (settingsOverlay && settingsOverlay.classList.contains('is-open')) closeGillSheet(settingsOverlay, true, 'escape');
      });
    }
  }

  /* v16 action handlers (non-inline) */
  function initActionHandlers() {
    // Rail back button
    var back = qs('.gbs-rail-back');
    if (back) {
      var href = back.closest('[data-home-href]');
      addCleanListener(back, 'click', function() {
        location.href = href ? href.getAttribute('data-home-href') : '../../biografii/';
      });
    }
    // Share button
    // B14: DEAD on all engine pages — reader-actions.js capture-intercepts
    // [data-action="share"] (Web Share + clipboard fallback + toast) with
    // stopImmediatePropagation before this bubble listener runs. Kept for
    // documentation; extend share() in reader-actions.js, not here.
    qsa('[data-action="share"]').forEach(function(btn) {
      addCleanListener(btn, 'click', function() {
        if (navigator.share) navigator.share({ title: document.title, url: location.href });
      });
    });
    // B14: DEAD — same capture shadow as share above; the print engine lives
    // in reader-actions.js (preparePrint/print). Extend there, not here.
    // Print button
    qsa('[data-action="print"]').forEach(function(btn) {
      addCleanListener(btn, 'click', function() { window.print(); });
    });
  }

  /* =====================================================
     PLAY EMBER — Speed Expand Panel
     Click ember → expand speed selector beside it.
     Pick speed → close panel smoothly.
     ===================================================== */
  function initPlayExpand() {
    qsa('.gb-ember').forEach(function(ember) {
      // Speed panel works for embers inside ANY cluster container:
      //   [data-fc-root]      — single / series-lite (hermenevtika, kod-da-vinchi, ...)
      //   [data-fc-controls]  — gill-rail (gill part1/2/3/spravochnik)
      // Previously only [data-fc-root] was accepted, so Gill part1/2/3/spravochnik
      // embers (which live in .gbs-rail-foot under [data-fc-controls="gill-rail"])
      // never received a speed panel — clicking play did nothing there.
      if (!ember.closest('[data-fc-root], [data-fc-controls]')) return;
      if (ember.parentNode.querySelector('.gb-ember-expand')) return;
      if (ember.parentNode.classList && ember.parentNode.classList.contains('gb-ember-wrap')) return;
      // Gill rail topbar owns its own slot-swap speed rail (search icon fades
      // out, speed chips fade into the same slot — mobile reference pattern),
      // not the bloom-pill this function builds. Skip it so there is only
      // ONE speed panel per ember, not two competing ones.
      if (ember.closest('[data-gb-speed-custom]')) return;
      // Gill mobile v5 top bar: no free edge for the bloom-pill (Play sits
      // mid-row between Home and Save), so the "Обучение" trigger slot-swaps
      // to a horizontal .mobile-speedrail instead — see initGillInlineSpeedRail().
      if (ember.closest('[data-fc-speed-mode="inline"]')) return;

      var speeds = [0.75, 1, 1.25, 1.5, 1.75, 2];
      var currentRate = 1;
      try { currentRate = parseFloat(localStorage.getItem('gb:audio:rate') || localStorage.getItem('gbx-tts-rate')) || 1; } catch(_){}
      if (currentRate === 0.8) currentRate = 0.75;
      var pressTimer = null;
      var suppressNextEmberClick = false;

      // Persistent selected-speed echo next to Play (Gill rail only — see
      // .gbs-rail-spdbadge in floating-cluster.css). Optional: most embers
      // don't have this sibling, so it's just a no-op elsewhere.
      var spdBadge = ember.parentNode && ember.parentNode.querySelector('.gbs-rail-spdbadge');
      if (spdBadge) spdBadge.textContent = currentRate + '×';

      var panel = document.createElement('div');
      var emberUid = 'gb-ember-speed-' + Math.random().toString(36).slice(2,9);
      panel.id = emberUid;
      ember.setAttribute('aria-controls', emberUid);
      ember.setAttribute('aria-haspopup', 'true');
      panel.className = 'gb-ember-expand';
      panel.setAttribute('role', 'radiogroup');
      panel.setAttribute('aria-label', 'Скорость воспроизведения');
      panel.innerHTML = speeds.map(function(s) {
        var active = s === currentRate ? ' is-active' : '';
        return '<button class="gb-ember-expand__btn' + active + '" type="button" role="radio" data-speed="' + s + '" aria-label="Скорость ' + s + '\u00d7" aria-checked="' + (s === currentRate ? 'true' : 'false') + '">' + s + '\u00d7</button>';
      }).join('') + '<button class="gb-ember-expand__btn gb-ember-expand__stop" type="button" data-fc-action="stop" aria-label="Остановить озвучку">■</button>';

      // Wrap ember in a positioned span so the popover anchors exactly to the
      // play circle. Direction is set by CSS, not by JS:
      //   • desktop (article/series-lite/gill-rail) → morph LEFT (gb-ember-expand: right:0)
      //   • mobile bars                              → morph DOWN (see [data-gill-mobile-bar] override)
      // Gill's rail used to force morph-UP here (owner spec, when the ember
      // lived in the old bottom-of-rail footer); it now lives in the fixed
      // top-right corner cluster with open space to its left, so it uses the
      // same left-bloom as everywhere else instead of a bespoke direction.
      // See PremiumControls canonical contract in AuditRepo (PremiumControls/README.md §3.2)
      var parent = ember.parentNode;
      var wrap = document.createElement('span');
      wrap.className = 'gb-ember-wrap';
      parent.insertBefore(wrap, ember);
      wrap.appendChild(ember);
      wrap.appendChild(panel);
      // The chosen rate should be legible on every shared PlayEmber,
      // not just on Gill's bespoke rail. Reuse an authored badge if present.
      if (!spdBadge) {
        spdBadge = document.createElement('span');
        spdBadge.className = 'gb-ember-speed-echo';
        spdBadge.setAttribute('aria-hidden', 'true');
        wrap.appendChild(spdBadge);
      }
      spdBadge.textContent = currentRate + '\u00d7';

      /* SYS-READER-SPEED-KEYBOARD-MODEL: a collapsed speed panel must leave
         Tab/AX (opacity-zero controls are not a focus contract); unfolding
         reversibly restores authored semantics, and a close that swallowed
         live focus returns it to the ember opener via the shared primitive. */
      var foldEvacuationAt = 0;
      function speedPanelFold(folded) {
        var willEvacuate = folded && panel.contains(document.activeElement);
        // Stamp BEFORE folding: gbSetFolded evacuates focus synchronously, and
        // the ember's focus listener must already see the suppression window.
        if (willEvacuate) foldEvacuationAt = Date.now();
        if (window.gbSetFolded) window.gbSetFolded(panel, folded, ember);
        else if (folded) panel.setAttribute('inert', '');
        else panel.removeAttribute('inert');
      }

      // Restore the November-08 historical pointer bridge, generalized to
      // the original vertical gb-ember-expand. Geometry derives exclusively
      // from real Play and menu rects: no route-specific x/y magic numbers.
      function updateHoverBridge() {
        var e=ember.getBoundingClientRect(), p=panel.getBoundingClientRect();
        if (!e.width || !p.width) return;
        var left, right;
        if (p.right <= e.left) {
          left=p.right-2; right=e.left+2;
        } else if (p.left >= e.right) {
          left=e.right-2; right=p.left+2;
        } else {
          left=0;right=0;
        }
        var top=Math.min(e.top,p.top)-2;
        var bottom=Math.max(e.bottom,p.bottom)+2;
        wrap.style.setProperty('--gb-speed-bridge-x', Math.round(left)+'px');
        wrap.style.setProperty('--gb-speed-bridge-y', Math.round(top)+'px');
        wrap.style.setProperty('--gb-speed-bridge-w', Math.round(Math.max(0,right-left))+'px');
        wrap.style.setProperty('--gb-speed-bridge-h', Math.round(Math.max(0,bottom-top))+'px');
      }
      // Selecting a rate and leaving the panel have separate delays. Neither
      // may close a newly opened menu when the reader immediately returns.
      var selectionTimer = null;
      function openPanel() {
        clearTimeout(selectionTimer);
        // For a relocated Grok focus rail, anchor the SAME speed panel to the
        // live Play control rather than to a hard-coded viewport position.
        // This survives viewport resize and a scrolled 68px utility rail.
        if (ember.closest('#grokCompactTools')) {
          var anchor = ember.getBoundingClientRect();
          var centerY = anchor.top + anchor.height / 2;
          var panelHeight = panel.getBoundingClientRect().height;
          var safeTop = panelHeight / 2 + 8;
          var safeBottom = window.innerHeight - panelHeight / 2 - 8;
          // Keep the panel inside short viewports without shifting Play.
          var safeCenterY = safeBottom >= safeTop
            ? Math.max(safeTop, Math.min(centerY, safeBottom))
            : window.innerHeight / 2;
          var anchorY = safeCenterY.toFixed(1) + 'px';
          // Place the existing speed rail beside the measured Play instead
          // of a stale fixed x=73px that misaligns compact controls.
          var compactRail = ember.closest('.hrail--grok');
          var railRight = compactRail ? compactRail.getBoundingClientRect().right : anchor.right;
          wrap.style.setProperty('--gb-grok-speed-panel-left', Math.round(Math.max(anchor.right + 10, railRight + 8)) + 'px');
          panel.style.setProperty('--gb-ember-anchor-y', anchorY);
          // The open-state hover corridor shares this true button geometry.
          // It prevents a mouseleave in the gap before reaching the speed chips.
          wrap.style.setProperty('--gb-ember-bridge-right', anchor.right.toFixed(1) + 'px');
          wrap.style.setProperty('--gb-ember-bridge-y', centerY.toFixed(1) + 'px');
        } else {
          panel.style.removeProperty('--gb-ember-anchor-y');
        }
        panel.classList.add('is-open');
        ember.setAttribute('aria-expanded', 'true');
        speedPanelFold(false);
        // Allow the historical clip-path to open, then bridge the live gap.
        requestAnimationFrame(function() { requestAnimationFrame(updateHoverBridge); });
        // Runtime viewport guard: после reflow проверяем,
        // не вылез ли pill за край экрана. Если да — сдвигаем
        // через translate. Дополнительная страховка к CSS max-width.
        requestAnimationFrame(function() {
          try {
            var rect = panel.getBoundingClientRect();
            var vw = window.innerWidth;
            var pad = 8;
            var shift = 0;
            if (rect.right > vw - pad) shift = (vw - pad) - rect.right;
            else if (rect.left < pad)  shift = pad - rect.left;
            if (shift) {
              // CSS owns the base transform (left-bloom, Gill-up, mobile-up).
              // Only feed a small viewport correction through a custom property;
              // never overwrite transform inline or the pill loses its anchor.
              panel.style.setProperty('--gb-ember-shift', shift + 'px');
            }
          } catch (_) {}
        });
      }
      function closePanel() {
        clearTimeout(selectionTimer);
        clearTimeout(leaveTimer);
        panel.classList.remove('is-open');
        ember.setAttribute('aria-expanded', 'false');
        panel.style.removeProperty('--gb-ember-shift');
        speedPanelFold(true);
      }

      speedPanelFold(true);
      new MutationObserver(function() {
        if (ember.dataset.state === 'playing' || ember.dataset.state === 'complete') {
          ember.removeAttribute('data-speed-confirm');
        }
      }).observe(ember, { attributes: true, attributeFilter: ['data-state'] });

      // Custom mobile rails and other controls share the same TTS rate.
      // Keep this badge and radiogroup synchronized when they select it.
      addCleanListener(window, 'gb:tts-rate-change', function(event) {
        var rate = Number(event && event.detail && event.detail.rate);
        if (!Number.isFinite(rate) || rate <= 0) return;
        currentRate = rate;
        if (spdBadge) spdBadge.textContent = rate + '\u00d7';
        panel.querySelectorAll('.gb-ember-expand__btn[data-speed]').forEach(function(chip) {
          var selected = Number(chip.getAttribute('data-speed')) === rate;
          chip.classList.toggle('is-active', selected);
          chip.setAttribute('aria-checked', selected ? 'true' : 'false');
        });
      });

      addCleanListener(ember, 'pointerdown', function() {
        clearTimeout(pressTimer);
        pressTimer = setTimeout(function() {
          suppressNextEmberClick = true;
          stopTts();
          closePanel();
        }, 600);
      });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach(function(type) {
        addCleanListener(ember, type, function() { clearTimeout(pressTimer); });
      });

      addCleanListener(ember, 'click', function(e) {
        e.preventDefault();
        e.stopPropagation();
        if (suppressNextEmberClick) {
          suppressNextEmberClick = false;
          return;
        }
        // Grok's 68px focus rail has no independent speed control in its
        // closed state. An idle click first opens THIS existing six-rate
        // bloom panel; choosing a rate saves it without auto-starting playback.
        // While playing or paused, the same button still means pause/resume.
        // Other Reader, Gill and mobile embers keep their original behavior.
        if (ember.closest('#grokCompactTools') &&
            (currentTtsUiState(ember) === 'idle' || currentTtsUiState(ember) === 'complete') &&
            !ember.hasAttribute('data-speed-confirm')) {
          openPanel();
          return;
        }
        handlePlayClick(ember);
      });
      // On touch devices (no hover) reveal the pill once playback actually
      // starts. startTts() resolves its engine via a Promise before calling
      // setEmberState('playing'), so reading ember.dataset.state right after
      // handlePlayClick() above (synchronously, in the same tick) always saw
      // the PREVIOUS state and left the pill permanently unreachable on
      // touch — the click handler fired before the async flip happened.
      // Watching the attribute directly sidesteps the race regardless of
      // how long engine resolution takes.
      if (!HOVER_CAPABLE) {
        new MutationObserver(function() {
          var st = ember.dataset.state || 'idle';
          if (st === 'playing') openPanel(); else closePanel();
        }).observe(ember, { attributes: true, attributeFilter: ['data-state'] });
      }

      addCleanListener(panel, 'click', function(e) {
        var btn = e.target.closest('[data-speed]');
        if (btn) {
          e.stopPropagation();
          var speed = parseFloat(btn.getAttribute('data-speed'));
          try { localStorage.setItem('gb:audio:rate', speed); try{localStorage.setItem('gbx-tts-rate', speed)}catch(_){}; } catch(_){}
          if (spdBadge) {
            spdBadge.textContent = speed + '×';
            spdBadge.classList.remove('is-bump');
            void spdBadge.offsetWidth;
            spdBadge.classList.add('is-bump');
          }
          panel.querySelectorAll('.gb-ember-expand__btn').forEach(function(b) {
            var isThis = parseFloat(b.getAttribute('data-speed')) === speed;
            b.classList.toggle('is-active', isThis);
            b.setAttribute('aria-checked', isThis ? 'true' : 'false');
          });
          // C3: live speed change is immediate while reading; never pause or
          // require Play to confirm it. Only idle/paused selection waits for Play.
          var activeRateChange = currentTtsUiState(ember) === 'playing' || currentTtsUiState(ember) === 'starting';
          if (activeRateChange) ember.removeAttribute('data-speed-confirm');
          else ember.setAttribute('data-speed-confirm', 'true');
          try {
            window.dispatchEvent(new CustomEvent('gb:tts-rate-change', {
              detail: { rate: speed }
            }));
          } catch(_) {}
          // Blur the clicked chip: it just received focus from the click,
          // and :focus-within (the keyboard-a11y keep-open rule) would
          // otherwise hold the panel open indefinitely even after the
          // pointer leaves — reading as a stray leftover mark next to Play
          // instead of a closed pill (owner: "выбрал — и ушли они"). The
          // existing mouseleave timer (below) closes it once the pointer
          // actually leaves; on touch there's no hover, so force-close here.
          try { btn.blur(); } catch (_) {}
          clearTimeout(selectionTimer);
          selectionTimer = setTimeout(closePanel, HOVER_CAPABLE ? 160 : 220);
          return;
        }
      });

      // ── Premium open/close ───────────────────────────────────────────────
      // Desktop (hover-capable): the speed pill blooms OUT of the Play circle
      // on hover — smooth, rubbery, deep. Click stays = play/pause.
      // Touch: pill is revealed via the play tap (above) / tap toggle (below).
      var leaveTimer = null;
      if (HOVER_CAPABLE) {
        addCleanListener(wrap, 'mouseenter', function() {
          clearTimeout(leaveTimer);
          openPanel();
        });
        addCleanListener(wrap, 'mouseleave', function() {
          clearTimeout(leaveTimer);
          leaveTimer = setTimeout(closePanel, 260);
        });
        // Keyboard a11y: focusing the ember opens the pill; blur (out of wrap) closes.
        addCleanListener(ember, 'focus', function() {
          // An Escape-driven close evacuates focus onto the ember; that
          // restore must not immediately re-open the panel it just closed.
          if (Date.now() - foldEvacuationAt < 400) { foldEvacuationAt = 0; return; }
          openPanel();
        });
        addCleanListener(wrap, 'focusout', function(e) {
          if (!wrap.contains(e.relatedTarget)) {
            clearTimeout(leaveTimer);
            leaveTimer = setTimeout(closePanel, 120);
          }
        });
        // Focus re-entry cancels a pending close: a transient blur during
        // speed selection (relatedTarget momentarily null) must not fold a
        // pill that immediately regains focus.
        addCleanListener(wrap, 'focusin', function() {
          clearTimeout(leaveTimer);
          clearTimeout(selectionTimer);
        });
      }
      addCleanListener(document, 'click', function(e) {
        if (!wrap.contains(e.target)) closePanel();
      });
      addCleanListener(document, 'keydown', function(e) {
        if (e.key === 'Escape') closePanel();
        // Arrow ←/→ navigation between speed buttons when panel is open
        if (!panel.classList.contains('is-open')) return;
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault();
          // Radios only: the stop chip is an action, not a speed — arrows must
          // never land on it (it stays reachable by Tab as the last stop).
          var btns = Array.prototype.slice.call(panel.querySelectorAll('.gb-ember-expand__btn[data-speed]'));
          if (!btns.length) return;
          var cur = btns.findIndex(function(b) { return b.classList.contains('is-active'); });
          var next = e.key === 'ArrowRight' ? Math.min(cur + 1, btns.length - 1) : Math.max(cur - 1, 0);
          btns[next].focus();
          btns[next].click();
          // The click may start playback from idle and fold the panel; if it
          // stayed open, keep focus on the newly selected radio.
          if (panel.classList.contains('is-open') && !panel.hasAttribute('inert')) btns[next].focus();
        }
        // Non-modal radiogroup: Tab/Shift+Tab leave the panel naturally in
        // both directions (the focusout owner closes it afterwards); arrows
        // keep roving between speeds. No wrap, no trap.
      });
    });
  }

  /* =====================================================
     LONG-PRESS-TO-STOP for custom speed-slot embers
     -----------------------------------------------------
     initPlayExpand() skips [data-gb-speed-custom] embers (Gill desktop
     rail topbar, Gill v4 mobile bar, Hermenevtika mobile bar) because they
     run their own slot-swap speed UI, so the bloom-pill's long-press-stop
     never got wired on them — the v4 mobile Play lost the "hold = stop"
     gesture the old bottom-bar ember had. Restore it here as a small
     dedicated handler (owner: "дополняем на максимум удобный" — better than
     the reference, which has play/pause only). Touch-gated: a mouse hold on
     desktop does NOT stop (avoids accidental stops on click-hold); the
     gesture is a deliberate touch affordance. Click that immediately
     follows a fired long-press is suppressed so it doesn't re-trigger play.
     ===================================================== */
  function initCustomSlotLongPressStop() {
    // Gill mobile v5 top bar (data-fc-speed-mode="inline") also opts its
    // ember out of the bloom-pill (see initPlayExpand()), so it needs this
    // same restored gesture — same selector family as [data-gb-speed-custom].
    qsa('[data-gb-speed-custom] .gb-ember, [data-fc-speed-mode="inline"] .gb-ember').forEach(function (ember) {
      var pressTimer;
      var suppressClick = false;
      addCleanListener(ember, 'pointerdown', function (e) {
        // touch (and pen) only — never a desktop mouse hold
        if (e.pointerType && e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
        clearTimeout(pressTimer);
        pressTimer = setTimeout(function () {
          var st = ember.dataset.state || 'idle';
          if (st === 'playing' || st === 'paused') {
            suppressClick = true;
            stopTts();
          }
        }, 600);
      });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (type) {
        addCleanListener(ember, type, function () { clearTimeout(pressTimer); });
      });
      // Ember click normally bubbles to the [data-fc-root] delegated handler
      // (→ handlePlayClick). When a long-press-stop just fired, eat the
      // trailing click here (ember is deeper than the root, so its bubble
      // listener runs first) so playback is not immediately restarted.
      addCleanListener(ember, 'click', function (e) {
        if (suppressClick) {
          suppressClick = false;
          e.preventDefault();
          e.stopPropagation();
        }
      });
    });
  }

  /* =====================================================
     SHARED SERIES MOBILE v6 — responsive speed picker
     -----------------------------------------------------
     The Gill mobile top bar has no free edge for the bloom-pill (Play sits
     mid-row between Home and Save), so instead of .gb-ember-expand it
     slot-swaps the "Обучение" trigger for a horizontal .mobile-speedrail in
     the same .mobile-top-slot (data-fc-speed-mode="inline", opted out of
     initPlayExpand() above — see there). Storage stays gb:audio:rate, the
     same key the canonical bloom-pill and the TTS engine already read/write,
     so switching between desktop and mobile mid-session keeps the same rate.
     ===================================================== */
  function initGillInlineSpeedRail() {
    var root = qs('[data-fc-speed-mode="inline"]');
    if (!root) return;
    var slot = root.querySelector('.mobile-top-slot');
    var learningBtn = root.querySelector('.mobile-learning-trigger');
    var rail = root.querySelector('.mobile-speedrail');
    var badge = root.querySelector('.mobile-spdbadge');
    var ember = root.querySelector('.mobile-playwrap .gb-ember');
    if (!slot || !rail || !ember) return;

    var currentRate = 1;
    try { currentRate = parseFloat(localStorage.getItem('gb:audio:rate') || localStorage.getItem('gbx-tts-rate')) || 1; } catch(_){}
    // Retire the older Gill-only 0.8× rate when loading a saved preference.
    if (currentRate === 0.8) currentRate = 0.75;
    var speedButtons = Array.prototype.slice.call(rail.querySelectorAll('[data-speed]'));

    function syncButtons() {
      speedButtons.forEach(function(btn) {
        var isThis = parseFloat(btn.getAttribute('data-speed')) === currentRate;
        btn.setAttribute('aria-checked', isThis ? 'true' : 'false');
      });
      if (badge) {
        var label = currentRate + '×';
        var speedFace = badge.querySelector('.reader-mobile-speed-chip') || badge;
        speedFace.textContent = label;
        badge.setAttribute('aria-label', 'Скорость озвучки ' + label);
      }
    }
    syncButtons();

    var open = false;
    var offeredOnce = false;
    var closeTimer = null;
    var foldTimer = null;
    // The inline rail temporarily replaces the leading navigation in the
    // same 44px-high top bar; never leave faded controls keyboard-focusable.
    var leadingControls = Array.prototype.slice.call(
      root.querySelectorAll('#mobBackBtn, #mobHomeBtn')
    );
    function setOpen(next) {
      clearTimeout(foldTimer);
      if (!next && rail.contains(document.activeElement) && badge) badge.focus({ preventScroll: true });
      open = next;
      if (open) {
        rail.hidden = false;
        rail.inert = false;
        rail.setAttribute('aria-hidden', 'false');
        // Commit the hidden starting geometry before translating into place.
        void rail.offsetWidth;
      } else {
        rail.inert = true;
      }
      root.classList.toggle('speed-open', open);
      leadingControls.forEach(function(control) { control.inert = open; });
      if (!open) {
        foldTimer = setTimeout(function() {
          if (open) return;
          rail.setAttribute('aria-hidden', 'true');
          rail.hidden = true;
        }, 380);
      }
      if (badge) badge.setAttribute('aria-expanded', open ? 'true' : 'false');
      speedButtons.forEach(function(btn) { btn.tabIndex = open ? 0 : -1; });
      if (open) { try { document.dispatchEvent(new CustomEvent('gb:gill-sheet-open')); } catch(_) {} }
    }
    setOpen(false);
    // Cross-file hook: GillSeriesMobileBar.astro's auto-hide logic and other
    // sheet triggers can force-close the rail without reaching into this
    // closure directly.
    window.__gillCloseSpeedRail = function() { clearTimeout(closeTimer); setOpen(false); };

    if (badge) {
      addCleanListener(badge, 'click', function(e) {
        e.stopPropagation();
        clearTimeout(closeTimer);
        setOpen(!open);
      });
    }
    addCleanListener(rail, 'click', function(e) {
      var btn = e.target.closest('[data-speed]');
      if (!btn) return;
      currentRate = parseFloat(btn.getAttribute('data-speed'));
      try { localStorage.setItem('gb:audio:rate', currentRate); try{localStorage.setItem('gbx-tts-rate', currentRate)}catch(_){}; } catch(_){}
      syncButtons();
      // C3: an active reader adopts a new rate immediately without pausing;
      // paused/idle/complete readers retain their state until Play is pressed.
      var activeRateChange = currentTtsUiState(ember) === 'playing' || currentTtsUiState(ember) === 'starting';
      if (activeRateChange) ember.removeAttribute('data-speed-confirm');
      else ember.setAttribute('data-speed-confirm', 'true');
      try { window.dispatchEvent(new CustomEvent('gb:tts-rate-change', { detail: { rate: currentRate } })); } catch(_) {}
      clearTimeout(closeTimer);
      closeTimer = setTimeout(function() { setOpen(false); }, 150);
    });
    addCleanListener(document, 'click', function(e) {
      if (open && !rail.contains(e.target) && !(badge && badge.contains(e.target))) setOpen(false);
    });
    addCleanListener(window, 'gb:tts-rate-change', function(event) {
      var rate = Number(event && event.detail && event.detail.rate);
      if (!Number.isFinite(rate) || rate <= 0) return;
      currentRate = rate;
      syncButtons();
    });
    new MutationObserver(function() {
      if (ember.dataset.state === 'playing') ember.removeAttribute('data-speed-confirm');
    }).observe(ember, { attributes: true, attributeFilter: ['data-state'] });
    addCleanListener(document, 'keydown', function(e) {
      if (!open) return;
      if (e.key === 'Escape') { setOpen(false); if (badge) badge.focus(); return; }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        var idx = speedButtons.indexOf(document.activeElement);
        var next = e.key === 'ArrowRight' ? Math.min(idx + 1, speedButtons.length - 1) : Math.max(idx - 1, 0);
        if (idx === -1) next = 0;
        speedButtons[next].focus();
      }
    });

    // First play from idle: reveal the rail once, briefly, so the reader
    // discovers it exists — never again after that (owner spec, mirrors the
    // mobile reference's one-time speedOffered auto-close pattern).
    new MutationObserver(function() {
      var st = ember.dataset.state || 'idle';
      if (st === 'playing' && !offeredOnce) {
        offeredOnce = true;
        clearTimeout(closeTimer);
        setOpen(true);
        closeTimer = setTimeout(function() { setOpen(false); }, 4500);
      }
    }).observe(ember, { attributes: true, attributeFilter: ['data-state'] });
  }

  /* =====================================================
     GBS2 CONTROLS — Баптисты России series UI wiring
     Handles: TOC population, sheet open/close, tabs,
     font controls, share, progress tracking, bottom bar.
     ===================================================== */
  function initGbs2Controls() {
    var sheet = qs('#gbs2Sheet');
    var bbar = qs('#gbs2Bbar');
    // Gill v16 pages ship neither #gbs2Sheet nor #gbs2Bbar, but their pre-v16
    // desktop submenu scrollspy lives in updateScrollProgress() below — the
    // old gate left the restored submenu permanently frozen at its SSR state
    // (active row 1, counter "1 / N") on every Gill route.  [spec §6.3/§9]
    if (!sheet && !bbar && !qs('[data-gill-v16]')) return; // Not a GBS2/Gill-v16 page

    // --- TOC Population ---
    function populateToc() {
      var article = qs('article.article-body') || qs('#main-content article') || qs('main');
      if (!article) return;
      var headings = qsa('h2[id], h3[id]', article);
      if (!headings.length) return;

      // Sidebar TOC (#gbs2Toc)
      // v16 pages ship a static roman-numeral part-TOC (.toc-part-item) inside
      // #gbs2Toc — never overwrite it with auto-generated legacy <li> items.
      var isV16Page = !!qs('[data-gill-v16]');
      var sidebarToc = qs('#gbs2Toc');
      if (!isV16Page && sidebarToc && !sidebarToc.querySelector('li')) {
        headings.forEach(function(h, idx) {
          var li = document.createElement('li');
          if (h.tagName === 'H3') li.classList.add('gbs2-sub');
          var a = document.createElement('a');
          a.href = '#' + h.id;
          a.textContent = h.textContent.trim();
          addCleanListener(a, 'click', function(e) {
            e.preventDefault();
            var target = document.getElementById(h.id);
            if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
          });
          li.appendChild(a);
          sidebarToc.appendChild(li);
        });
      }

      // Sheet TOC pane
      var sheetTocPane = qs('[data-gbs2-pane="toc"]');
      if (sheetTocPane && !sheetTocPane.querySelector('a')) {
        var h2Count = 0;
        headings.forEach(function(h) {
          var a = document.createElement('a');
          a.className = 'gbs2-sheet-toclink' + (h.tagName === 'H3' ? ' gbs2-sheet-sub' : '');
          a.href = '#' + h.id;
          var span = document.createElement('span');
          if (h.tagName === 'H2') {
            h2Count++;
            span.textContent = String(h2Count).padStart(2, '0');
          }
          a.appendChild(span);
          var textNode = document.createTextNode(h.textContent.trim());
          a.appendChild(textNode);
          addCleanListener(a, 'click', function(e) {
            e.preventDefault();
            closeSheet('navigate', false);
            var target = document.getElementById(h.id);
            if (target) setTimeout(function() {
              target.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }, 200);
          });
          sheetTocPane.appendChild(a);
        });
      }

      // Update count — only for the legacy (non-v16) sidebar TOC. On Gill v16
      // the historical submenu owns its own "N / TOTAL" counter and sets it
      // itself in updateScrollProgress(); overwriting it here would flash the
      // wrong value (e.g. total heading count instead of 1 / 15).  [spec §9.1]
      var countEl = qs('#gbs2Count');
      if (!isV16Page && countEl) countEl.textContent = headings.length;
    }

    // --- Sheet Open/Close ---
    var GBS2_OVERLAY_OWNER = 'gbs2-sheet';
    function openSheet(opener) {
      if (!sheet || sheet.classList.contains('gbs2-open')) return;
      sheet.setAttribute('aria-hidden', 'false');
      sheet.removeAttribute('inert');
      if (bbar) bbar.setAttribute('aria-expanded', 'true');
      sheet.style.display = 'block';
      sheet.classList.add('gbs2-open');
      var runtime = window.OverlayRuntime;
      if (runtime && typeof runtime.open === 'function') {
        runtime.open(GBS2_OVERLAY_OWNER, {
          element: sheet,
          opener: opener || document.activeElement,
          focusTarget: sheet.querySelector('button[data-gbs2-close]') || sheet.querySelector('[data-gbs2-tab], a[href], button'),
          onRequestClose: function(reason) { closeSheet(reason, true); },
          closeOnEscape: true,
          trapFocus: true,
          lockScroll: true
        });
      } else {
        var utils = window.SiteUtils;
        if (utils && typeof utils.lockScroll === 'function') utils.lockScroll(GBS2_OVERLAY_OWNER);
      }
    }
    function closeSheet(reason, restoreFocus) {
      if (!sheet) return;
      if (bbar) bbar.setAttribute('aria-expanded', 'false');
      var runtime = window.OverlayRuntime;
      if (runtime && typeof runtime.close === 'function') {
        runtime.close(GBS2_OVERLAY_OWNER, reason || 'programmatic', { restoreFocus: restoreFocus !== false });
      } else {
        var utils = window.SiteUtils;
        if (utils && typeof utils.unlockScroll === 'function') utils.unlockScroll(GBS2_OVERLAY_OWNER);
        if (restoreFocus !== false && bbar && sheet.contains(document.activeElement)) bbar.focus({ preventScroll: true });
      }
      sheet.setAttribute('aria-hidden', 'true');
      sheet.setAttribute('inert', '');
      sheet.classList.remove('gbs2-open');
      sheet.style.display = '';
    }

    // Bottom bar opens sheet
    if (bbar && sheet) {
      addCleanListener(bbar, 'click', function(e) { openSheet(e.currentTarget); });
    }

    // Close buttons
    qsa('[data-gbs2-close]').forEach(function(el) {
      addCleanListener(el, 'click', function(e) {
        e.stopPropagation();
        closeSheet('button', true);
      });
    });

    // OverlayRuntime owns Escape globally; fallback keeps legacy pages usable.
    addCleanListener(document, 'keydown', function(e) {
      if (!window.OverlayRuntime && e.key === 'Escape' && sheet && sheet.classList.contains('gbs2-open')) {
        closeSheet('escape', true);
      }
    });

    // --- Tab Switching ---
    var tabs = qsa('[data-gbs2-tab]');
    tabs.forEach(function(tab) {
      addCleanListener(tab, 'click', function() {
        var pane = tab.getAttribute('data-gbs2-tab');
        tabs.forEach(function(t) { t.classList.toggle('gbs2-on', t === tab); });
        qsa('[data-gbs2-pane]').forEach(function(p) {
          p.classList.toggle('gbs2-on', p.getAttribute('data-gbs2-pane') === pane);
        });
      });
    });

    // --- Font Controls ---
    qsa('[data-gbs2-font]').forEach(function(btn) {
      addCleanListener(btn, 'click', function(e) {
        e.stopPropagation();
        var dir = btn.getAttribute('data-gbs2-font') === 'up' ? 1 : -1;
        changeFontSize(dir);
      });
    });

    // --- Share ---
    // Single live carrier: baptisty-rossii index (the only [data-gbs2-share]
    // button in dist). This target-phase listener + stopPropagation shadows
    // the delegated legacy copy in enhancements.js — behaviour is equivalent
    // (Web Share + clipboard fallback), so the winner doesn't matter.
    /* Honest copy outcome: clipboard API failure degrades to the legacy
       execCommand path, and the toast reports what actually happened. */
    function shareCopyFallback(url) {
      function legacyCopy(value) {
        var area = document.createElement('textarea');
        area.value = value;
        area.setAttribute('readonly', '');
        area.style.cssText = 'position:fixed;inset:0 auto auto 0;opacity:0;pointer-events:none';
        document.body.appendChild(area);
        area.select();
        var ok = false;
        try { ok = document.execCommand('copy'); } catch(_) { ok = false; }
        area.remove();
        return ok;
      }
      function report(ok) {
        showToast(ok ? 'Ссылка скопирована' : 'Не удалось скопировать ссылку', ok);
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(function () { report(true); },
          function () { report(legacyCopy(url)); });
      } else {
        report(legacyCopy(url));
      }
    }

    qsa('[data-gbs2-share]').forEach(function(btn) {
      addCleanListener(btn, 'click', function(e) {
        e.stopPropagation();
        if (navigator.share) {
          navigator.share({ title: document.title, url: location.href }).catch(function (err) {
            // SYS-READER-SHARE-COPY-OUTCOME-CONTRACT: a refused share is not
            // silence — only the user's own cancel stays quiet.
            if (err && err.name === 'AbortError') return;
            shareCopyFallback(location.href);
          });
        } else {
          shareCopyFallback(location.href);
        }
      });
    });

    // --- Gill rail "metro line" geometry (collapsible sub-groups) ---
    // Restored from the pre-v16 enhancements.js geo()/follow(): the track spans
    // the first→last VISIBLE dot (dots inside a collapsed sub-group are skipped)
    // and the fill interpolates continuously between the active dot and the next
    // visible one by scroll progress. railKick() drives a short rAF loop so the
    // spine + fill follow the expand/collapse animation frame-by-frame.
    var _gbs2ActiveGrp = null, _railKickUntil = 0, _railKicking = false;
    // Signed distances from the same reading line that selects the current row.
    // Reuse during the fold animation instead of remeasuring article headings.
    var railDistances = new Map();
    function _nowMs() { return (window.performance && performance.now) ? performance.now() : Date.now(); }

    /* SYS-GILL-NAV-COLLAPSED-FOCUS-EXPOSURE: folded regions must leave Tab/AX.
       The shared primitive lives in site-utils.js (loaded later in document
       order); until it exists we degrade to the plain inert toggle — focus
       evacuation only matters at interaction time, when it is always loaded. */
    function gbs2Fold(region, folded, controller) {
      if (!region) return;
      if (window.gbSetFolded) { window.gbSetFolded(region, folded, controller); return; }
      if (folded) region.setAttribute('inert', '');
      else region.removeAttribute('inert');
    }

    /* Stable parent for a folded scrollspy subgroup: the level-2 anchor that
       introduces the group (fallback: first TOC anchor). */
    function gbs2GroupHeader(li) {
      var el = li ? li.previousElementSibling : null;
      while (el) {
        if (el.tagName === 'LI' && !el.classList.contains('gbs2-sub')) {
          var a = el.querySelector('a');
          if (a) return a;
        }
        el = el.previousElementSibling;
      }
      var toc = li ? li.closest('.gbs2-toc') : null;
      return toc ? toc.querySelector('a') : null;
    }
    function computeRailFill() {
      var toc = qs('.gbs2-toc'), track = qs('.gbs2-track');
      var fill = track && qs('i', track);
      if (!toc || !track || !fill) return;
      var links = qsa('.gbs2-toc a[href^="#"]');
      if (!links.length) return;
      var dots = links.map(function (a) { return qs('.gbs2-dot', a); });
      var vis = links.map(function (a) { return !a.closest('li.gbs2-collapsed'); });
      var base = toc.getBoundingClientRect();
      var f = -1, l = -1, i;
      for (i = 0; i < dots.length; i++) { if (vis[i] && dots[i]) { if (f < 0) f = i; l = i; } }
      if (f < 0) return;
      var fr = dots[f].getBoundingClientRect(), lr = dots[l].getBoundingClientRect();
      var top = fr.top + fr.height / 2 - base.top;
      var h = Math.max(0, lr.top + lr.height / 2 - base.top - top);
      track.style.setProperty('--gbs2-track-top', top + 'px');
      track.style.setProperty('--gbs2-track-height', h + 'px');
      var ai = -1;
      for (i = 0; i < links.length; i++) { if (links[i].classList.contains('gbs2-active')) { ai = i; break; } }
      if (ai < 0 || !vis[ai]) ai = f;
      var center = function (idx) {
        var d = dots[idx]; if (!d) return 0;
        var r = d.getBoundingClientRect();
        return Math.max(0, Math.min(h, r.top + r.height / 2 - base.top - top));
      };
      var curH = center(ai);
      var ni = ai + 1; while (ni < dots.length && !vis[ni]) ni++;
      var tgt = function (idx) { var id = (links[idx].getAttribute('href') || '').slice(1); return id ? document.getElementById(id) : null; };
      var ta = tgt(ai), tn = ni < dots.length ? tgt(ni) : null;
      if (ta && tn) {
        var secStart = railDistances.get(ta), secEnd = railDistances.get(tn);
        var secProg = secEnd > secStart ? Math.max(0, Math.min(1, -secStart / (secEnd - secStart))) : 0;
        fill.style.height = (curH + (center(ni) - curH) * secProg) + 'px';
      } else {
        fill.style.height = curH + 'px';
      }
    }
    function railKick(ms) {
      _railKickUntil = _nowMs() + (ms || 500);
      if (_railKicking) return;
      _railKicking = true;
      // Historical kick(): drop the fill transition for the whole follow loop so
      // the line tracks the expand/collapse animation frame-by-frame, then hand
      // back to the stylesheet's near-instant `.08s linear` (witness follow()).
      var fillEl = qs('.gbs2-track i');
      if (fillEl) fillEl.style.transition = 'none';
      (function tick() {
        computeRailFill();
        if (_nowMs() < _railKickUntil) { requestAnimationFrame(tick); return; }
        _railKicking = false;
        var f = qs('.gbs2-track i');
        if (f) f.style.transition = '';
      })();
    }

    // --- ReaderState R6: one progress/section/resume owner ---
    // The shared ReaderState service owns geometry, persistence and legacy-key
    // migration. This controller only renders series/book chrome from snapshots.
    var readerState = window.GBReaderState || window.ReaderState || null;

    function maybeOfferResume() {
      if (!readerState || !qs('[data-gill-v16]')) return;
      var saved = readerState.getSaved && readerState.getSaved();
      if (!saved || !(saved.scrollY > 1200) || !(saved.progress >= 8) || saved.progress > 92 || saved.completed) return;
      if ((window.scrollY || 0) > 200) return;
      if (saved.dismissedAt && Date.now() - saved.dismissedAt < 86400000) return;
      if (readerState.isResumeAcknowledged && readerState.isResumeAcknowledged()) return;

      var toast = document.createElement('div');
      toast.className = 'gbs2-resume';
      toast.setAttribute('role', 'status');
      toast.innerHTML = '<span><small>Вы здесь были</small>Вы остановились на ' + Math.round(saved.progress) + '%</span>' +
        '<button type="button" class="gbs2-resume-go">Продолжить</button>' +
        '<button type="button" class="gbs2-resume-x" aria-label="Скрыть">×</button>';
      // On a phone the previous 6.5s fixed prompt covered the opening
      // paragraph. Place the resume choice in normal article flow instead:
      // it stays available until acted upon, without a timed layout shift.
      // Tablets and desktop retain their existing floating prompt behavior.
      var inlineArticle = window.matchMedia && window.matchMedia('(max-width:767px)').matches
        ? qs('[data-gill-v16] article.article-body') : null;
      var inlineResume = !!(inlineArticle && inlineArticle.parentNode);
      if (inlineResume) {
        toast.classList.add('gbs2-resume-inline');
        // Compact 320px copy: never let a long label overlap its action.
        var resumeProgress = Math.round(saved.progress);
        toast.querySelector('span').lastChild.textContent =
          (window.matchMedia('(max-width:360px)').matches ? 'На ' : 'Место: ') + resumeProgress + '%';
        toast.querySelector('span').setAttribute('aria-label',
          'Вы остановились на ' + resumeProgress + '% статьи');
        inlineArticle.parentNode.insertBefore(toast, inlineArticle);
      } else {
        document.body.appendChild(toast);
      }
      // B13: acknowledge on SHOW, not only in hide() — BookmarkEngine's
      // #bookmarkToast (900ms delay) shares this flag; whoever shows first
      // must win, or both prompts can appear on one page.
      if (readerState.markResumeAcknowledged) readerState.markResumeAcknowledged();
      var hideT = null;
      function hide(mute) {
        toast.classList.remove('gbs2-on');
        clearTimeout(hideT);
        if (readerState.markResumeAcknowledged) readerState.markResumeAcknowledged();
        if (mute && readerState.dismissResumeForDay) readerState.dismissResumeForDay();
        setTimeout(function () { if (toast.parentNode) toast.parentNode.removeChild(toast); }, 400);
      }
      toast.querySelector('.gbs2-resume-go').addEventListener('click', function () {
        if (readerState.restoreSnapshot) readerState.restoreSnapshot(saved);
        hide(false);
      });
      toast.querySelector('.gbs2-resume-x').addEventListener('click', function () { hide(true); });
      if (inlineResume) {
        toast.classList.add('gbs2-on');
      } else {
        setTimeout(function () { toast.classList.add('gbs2-on'); }, 900);
        hideT = setTimeout(function () { hide(false); }, 6500);
      }
    }

    // A scroll inside the outline belongs to the reader until the next
    // section. Invalidate delayed corrections from the previous selection.
    var followedLink = null, followRevision = 0, followHeight = 0;
    var outlineScroll = qs('.gbs2-tocscroll');
    ['wheel', 'pointerdown', 'keydown'].forEach(function (type) {
      addCleanListener(outlineScroll, type, function () { followRevision++; }, { passive: true });
    });

    function renderReaderState(reader) {
      if (!reader) return;
      var pct = Math.max(0, Math.min(100, Math.round(Number(reader.progress) || 0)));
      var phase = reader.phase || 'before-content';

      var doneMin = Number(document.body.getAttribute('data-gbs2-done-min') || 0);
      var partMin = Number(document.body.getAttribute('data-gbs2-part-min') || 0);
      var totalMin = Number(document.body.getAttribute('data-gbs2-total-min') || 0);
      var seriesPc = totalMin > 0
        ? Math.round(((doneMin + (pct * partMin / 100)) / totalMin) * 100)
        : pct;
      var pctSidebar = qs('#gbs2Pct');
      if (pctSidebar) pctSidebar.textContent = seriesPc + '%';
      var curbar = qs('#gbs2Curbar');
      if (curbar) curbar.style.width = pct + '%';
      var ring = qs('#gbs2Ring');
      if (ring) {
        var circ = 2 * Math.PI * 18;
        ring.style.strokeDashoffset = circ - (circ * seriesPc / 100);
      }
      var mobPctEl = qs('#gbs2MobPct');
      if (mobPctEl) mobPctEl.textContent = pct + '%';
      // Project the article percentage, not the section ordinal or series progress.
      var tocProgress = qs('#partTocOverlay [data-reader-toc-progress]');
      if (tocProgress) {
        var progressBar = tocProgress.querySelector('[role="progressbar"]');
        if (progressBar && progressBar.getAttribute('aria-valuenow') !== String(pct)) {
          progressBar.setAttribute('aria-valuenow', String(pct));
          var progressFill = progressBar.querySelector('i');
          var progressValue = tocProgress.querySelector('[data-reader-toc-pct]');
          if (progressFill) progressFill.style.width = pct + '%';
          if (progressValue) progressValue.textContent = pct + '%';
        }
      }
      var mobArticleRing = qs('#gbs2MobArticleRing');
      if (mobArticleRing) {
        // An explicit unit keeps WebKit's CSSOM value stable at the exact 0px
        // endpoint (100%); otherwise the ring can retain its SVG presentation value.
        var articleCirc = 2 * Math.PI * 12.5;
        mobArticleRing.style.strokeDashoffset = String(articleCirc - (articleCirc * pct / 100)) + 'px';
      }
      var mobSeriesRing = qs('#gbs2MobSeriesRing');
      if (mobSeriesRing) {
        var mobSeriesCirc = 2 * Math.PI * 16;
        mobSeriesRing.style.strokeDashoffset = String(mobSeriesCirc - (mobSeriesCirc * seriesPc / 100)) + 'px';
      }
      var mobDualBtn = qs('#gbs2DualProgress');
      if (mobDualBtn) mobDualBtn.setAttribute('aria-label', 'Статья ' + pct + '%, серия ' + seriesPc + '%');
      var mobSec = qs('#gbs2MobSec');
      if (mobSec) {
        /* js/reader-state.js отдаёт title «Введение» как заглушку для фазы
           before-content (и для «активного раздела нет»), а не как имя части.
           Раньше эта заглушка уходила прямо в подпись, и на каждой странице
           серии нижняя панель писала «Сейчас читаете: Введение» — в том числе
           на «Части II. Учёный» и на не-гилловских сериях. Пока активного
           раздела нет, держим собственную часть статьи из SSR. */
        var hasActiveSection = Number(reader.sectionIndex) >= 0 && !!reader.sectionTitle;
        var label = hasActiveSection ? reader.sectionTitle : (MOB_SEC_INITIAL || 'Начало части');
        if (phase === 'after-content') label = 'Завершено';
        mobSec.textContent = label;
      }

      // Cover media now uses intrinsic image geometry across reader series.
      // Only the decorative numeral remains kinetic; moving the image could
      // expose a colored frame on long reads and distort archival compositions.
      var scrollY = Number(reader.scrollY) || 0;
      var kineticEl = qs('.gbs2-kinetic');
      if (kineticEl) kineticEl.style.setProperty('--gbs2-kin-y', Math.round(scrollY * -0.018) + 'px');

      var represented = qsa('.gbs2-toc a[href^="#"]').map(function (a) {
        var id = (a.getAttribute('href') || '').slice(1);
        var target = id ? document.getElementById(id) : null;
        return target ? { a: a, target: target, id: id } : null;
      }).filter(Boolean);
      represented.sort(function (x, y) {
        if (x.target === y.target) return 0;
        return (x.target.compareDocumentPosition(y.target) & Node.DOCUMENT_POSITION_FOLLOWING) ? -1 : 1;
      });

      if (represented.length) {
        // ReaderState remains the sole scroll/rAF owner, but its global heading
        // selector is intentionally broader than the historical Gill rail: the
        // rail is a curated subset and may target a paragraph. Derive the rail
        // index from its own real targets and the shared scroll snapshot instead
        // of requiring reader.sectionId to be one of the represented rows.
        // W57 chapter context and the visible series rail must use the same
        // ReaderState snapshot. Keep the native fragment offset as a floor.
        var readingLine = document.body.classList.contains('np-u-native-series-rail')
          ? Number(reader.readingLine) || 140 : 140;
        var scrollRoot = document.scrollingElement || document.documentElement;
        var scrollPadding = parseFloat(getComputedStyle(scrollRoot).scrollPaddingTop) || 0;
        var activeIdx = phase === 'after-content' ? represented.length - 1 : 0;
        railDistances.clear();
        if (phase !== 'before-content' && phase !== 'after-content') {
          for (var ri = 0; ri < represented.length; ri++) {
            var targetTop = represented[ri].target.getBoundingClientRect().top + (window.scrollY || 0);
            var scrollMargin = parseFloat(getComputedStyle(represented[ri].target).scrollMarginTop) || 0;
            var railLine = scrollY + Math.max(readingLine, scrollPadding + scrollMargin);
            railDistances.set(represented[ri].target, targetTop - (railLine + 2));
            if (targetTop <= railLine + 2) activeIdx = ri;
          }
        }
        represented.forEach(function (row, idx) {
          var isActive = idx === activeIdx;
          var isPassed = idx < activeIdx;
          row.a.classList.toggle('gbs2-active', isActive);
          row.a.classList.toggle('gbs2-passed', isPassed);
          if (isActive) row.a.setAttribute('aria-current', 'location');
          else row.a.removeAttribute('aria-current');
        });

        var holdA = null;
        if (activeIdx >= 0) {
          var activeSubLi = represented[activeIdx].a.closest('li.gbs2-sub');
          if (activeSubLi) {
            var holdGrp = activeSubLi.getAttribute('data-gbs2-grp');
            var h2Li = qsa('.gbs2-toc > li:not(.gbs2-sub)').filter(function (li) {
              return li.getAttribute('data-gbs2-grp') === holdGrp;
            })[0];
            holdA = h2Li ? qs('a', h2Li) : null;
          }
        }
        qsa('.gbs2-toc a.gbs2-hold').forEach(function (a) { if (a !== holdA) a.classList.remove('gbs2-hold'); });
        if (holdA && !holdA.classList.contains('gbs2-active')) holdA.classList.add('gbs2-hold');

        var activeLi = activeIdx >= 0 ? represented[activeIdx].a.closest('li') : null;
        var activeGrp = activeLi ? activeLi.getAttribute('data-gbs2-grp') : null;
        var activeGroupChanged = activeGrp !== _gbs2ActiveGrp;
        if (activeGroupChanged) {
          _gbs2ActiveGrp = activeGrp;
          qsa('.gbs2-toc li.gbs2-sub').forEach(function (li) {
            var open = !!activeGrp && li.getAttribute('data-gbs2-grp') === activeGrp;
            var collapsed = li.classList.contains('gbs2-collapsed');
            if (open && collapsed) {
              li.classList.remove('gbs2-collapsed');
              li.style.maxHeight = '240px';
              gbs2Fold(li, false, null);
            } else if (!open && !collapsed) {
              li.style.maxHeight = li.getBoundingClientRect().height + 'px';
              void li.offsetHeight;
              li.classList.add('gbs2-collapsed');
              li.style.maxHeight = '0px';
              gbs2Fold(li, true, gbs2GroupHeader(li));
            }
          });
          railKick(560);
        }

        var countEl = qs('#gbs2Count');
        if (countEl) countEl.textContent = (activeIdx + 1) + ' / ' + represented.length;

        var railFill = qs('.gbs2-track i');
        if (phase === 'before-content' && railFill) railFill.style.height = '0px';
        else if (phase === 'after-content' && railFill) railFill.style.height = 'var(--gbs2-track-height)';
        else computeRailFill();

        var activeRow = activeIdx >= 0 ? represented[activeIdx] : null;
        var scroller = qs('.gbs2-tocscroll');
        var integrated = document.body.classList.contains('np-u-native-series-rail');
        var revision = followRevision;
        function railFollowTarget() {
          // .gbs2-tocscroll is the scroll container, .gbs2-toc is the offsetParent of a
          // row: offsetTop is therefore measured from the list box, i.e. 2px padding of
          // the scroller are not part of it. Compensate so the target really centres the
          // row inside the visible box instead of leaving it on the edge.
          var box = scroller.getBoundingClientRect();
          var list = activeRow.a.offsetParent && scroller.contains(activeRow.a.offsetParent)
            ? activeRow.a.offsetParent.getBoundingClientRect() : null;
          var listOffset = list ? (list.top - box.top + scroller.scrollTop) : 0;
          return Math.max(0, listOffset + activeRow.a.offsetTop
            - scroller.clientHeight / 2 + activeRow.a.offsetHeight / 2);
        }
        function keepActiveRowVisible(behavior) {
          if (!activeRow || !scroller) return;
          var ar = activeRow.a.getBoundingClientRect();
          var sr = scroller.getBoundingClientRect();
          if (ar.top < sr.top + 18 || ar.bottom > sr.bottom - 18) {
            scroller.scrollTo({ top: railFollowTarget(), behavior: behavior || 'auto' });
            // Анимация smooth может не доехать: прерывание, пере-скролл другим
            // обработчиком или голодание rAF под нагрузкой. Тогда активная строка
            // залипает наполовину скрытой за кромкой скроллера — читатель теряет
            // место в оглавлении. Доводим позицию детерминированно, если строка
            // всё ещё вне видимой области.
            window.setTimeout(function () {
              if (revision !== followRevision && document.body.classList.contains('np-u-native-series-rail')) return;
              if (!activeRow.a.classList.contains('gbs2-active')) return;
              var ar2 = activeRow.a.getBoundingClientRect();
              var sr2 = scroller.getBoundingClientRect();
              if (ar2.top < sr2.top || ar2.bottom > sr2.bottom) {
                scroller.scrollTo({ top: railFollowTarget(), behavior: 'auto' });
              }
            }, 420);
          }
        }
        if (activeRow && scroller && (!integrated || activeRow.a !== followedLink ||
            scroller.clientHeight !== followHeight)) {
          followedLink = integrated ? activeRow.a : null;
          followHeight = scroller.clientHeight;
          revision = ++followRevision;
          var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
          keepActiveRowVisible(reduced ? 'instant' : 'smooth');
          // Expanding the new sub-group and collapsing the previous one can
          // move the active row after the immediate scroll has completed.
          // Re-check once the 560ms rail follow loop has settled, but only
          // if this row is still the canonical active row.
          if (activeGroupChanged) window.setTimeout(function () {
            if (revision !== followRevision && document.body.classList.contains('np-u-native-series-rail')) return;
            if (activeRow.a.classList.contains('gbs2-active')) keepActiveRowVisible('auto');
          }, 620);
        }

        if (!qs('#gbs2PartToc[data-gill-parts-nav]')) {
          qsa('.toc-part-item').forEach(function (el, idx) {
            var isActive = idx === activeIdx;
            var isPassed = idx < activeIdx;
            el.classList.toggle('is-active', isActive);
            el.classList.toggle('is-done', isPassed);
            if (isActive) el.setAttribute('aria-current', 'location');
            else el.removeAttribute('aria-current');
          });
        }
      }

    }

    if (readerState && readerState.configure && readerState.subscribe) {
      var seriesRoot = qs('[data-gill-v16]');
      readerState.configure({
        surface: 'series',
        seriesId: (document.body && document.body.getAttribute('data-gbs2-series')) || '',
        pageId: seriesRoot ? seriesRoot.getAttribute('data-gill-v16') || '' : '',
        headingSelector: 'h2[id], h3[id]'
      }).init();
      readerState.subscribe(renderReaderState);
    }

    // Initial population
    populateToc();
    if (readerState) setTimeout(maybeOfferResume, 0);
  }

})();

/* =====================================================
   GB round-2 (B12 + gestures): keyboard & sheet swipe-down.
   Article pages never load js/site.js, so T/D/B, arrows and
   swipe-to-close live here, next to the engine that owns these
   surfaces. Additive IIFE — the controller above is untouched.
   Letters use e.code (KeyT/KeyD/KeyB), so shortcuts work in both
   Latin and Cyrillic layouts. Нагорная btoc is covered too — its
   template contract (#btocOverlay.open/.btoc-panel/.btoc-close) is
   stable enough to hook without touching its renderer.
   ===================================================== */
(function () {
  'use strict';

  function inField() {
    var t = (document.activeElement || {}).tagName || '';
    if (t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT') return true;
    return Boolean(document.activeElement && document.activeElement.isContentEditable);
  }
  function isHorizontallyScrollableTarget(target) {
    var node = target && target.nodeType === 1 ? target : target && target.parentElement;
    while (node && node !== document.body) {
      var style = window.getComputedStyle(node);
      if ((style.overflowX === 'auto' || style.overflowX === 'scroll') &&
          node.scrollWidth > node.clientWidth + 1) return true;
      node = node.parentElement;
    }
    return false;
  }
  function modalsOpen() {
    return Boolean(document.querySelector('#share-dialog-overlay.is-open,.cp-backdrop.is-open,#gb-hl-backdrop.is-open'));
  }
  function sheetsOpen() {
    return Boolean(document.querySelector('.toc-overlay.is-open,.hmsheet.is-open,#btocOverlay.open,#toc-panel.open'));
  }
  function hint(key, label) {
    var el = document.querySelector('.kbd-hint-toast');
    if (!el) { el = document.createElement('div'); el.className = 'kbd-hint-toast'; document.body.appendChild(el); }
    el.innerHTML = '<kbd>' + key + '</kbd> ' + label;
    el.classList.add('visible');
    clearTimeout(hint._t);
    hint._t = setTimeout(function () { el.classList.remove('visible'); }, 1400);
  }

  /* --- prev/next resolution: a[rel] (Нагорная) or the Gill card pair
     (the card whose eyebrow says «Дальше» is next, the other is prev). --- */
  function resolveSeriesLink(dir) {
    var link = document.querySelector('a[rel="' + dir + '"]');
    if (link && link.getAttribute('href')) return link;
    var cards = Array.prototype.slice.call(document.querySelectorAll('.gbs2-next-card[href]'));
    var i, isNext;
    for (i = 0; i < cards.length; i++) {
      isNext = /дальше/i.test(cards[i].textContent || '');
      if ((dir === 'next') === isNext) return cards[i];
    }
    return null;
  }

  function toggleToc() {
    var gill = document.querySelector('.toc-overlay.is-open');
    if (gill) {
      var handle = gill.querySelector('[data-overlay-close], .toc-sheet__handle');
      if (handle) { handle.click(); return true; }
    }
    var hm = document.querySelector('.hmsheet.is-open');
    if (hm) {
      var hmClose = hm.querySelector('.hmsheet-close');
      if (hmClose) { hmClose.click(); return true; }
    }
    var btoc = document.getElementById('btocOverlay');
    if (btoc) {
      if (btoc.classList.contains('open')) {
        if (window.SiteBTOC) window.SiteBTOC.close();
        else { btoc.classList.remove('open'); if (window.SiteUtils) window.SiteUtils.unlockScroll('btoc'); }
      } else if (window.SiteBTOC) window.SiteBTOC.open();
      else { var barBtn = document.getElementById('barSectionBtn'); if (barBtn) barBtn.click(); }
      return true;
    }
    var panel = document.getElementById('toc-panel');
    if (panel) {
      if (panel.classList.contains('open')) { var tocClose = document.getElementById('toc-close'); if (tocClose) tocClose.click(); }
      else { var tocToggle = document.getElementById('toc-toggle'); if (tocToggle) tocToggle.click(); }
      return true;
    }
    var trigger = document.querySelector('#mobPartTocBtn, #hmSectionBtn, #hmBottomBtn, #barSectionBtn');
    if (trigger) { trigger.click(); return true; }
    return false;
  }

  // Pages that also load site.js (baptisty-rossii) get its own T/D/B
  // dispatcher, registered first with the same targets — see the guard below.
  var siteJsOwnsKeys = !!document.querySelector('script[src*="js/site.js"]');

  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey || inField()) return;
    var key = e.key || '';
    if ((key === 'ArrowLeft' || key === 'ArrowRight') && isHorizontallyScrollableTarget(e.target)) return;
    if (key === 'ArrowLeft' || key === 'ArrowRight') {
      if (e.shiftKey || modalsOpen() || sheetsOpen()) return;
      var dir = key === 'ArrowRight' ? 'next' : 'prev';
      var link = resolveSeriesLink(dir);
      if (!link) return;
      e.preventDefault();
      hint(key === 'ArrowRight' ? '→' : '←', dir === 'next' ? 'Дальше' : 'Назад');
      link.click();
      return;
    }
    var code = e.code || '';
    // Double-fire guard: site.js runs first on its pages and already toggles
    // the same T/D/B targets — a second toggle here would cancel it out
    // (dead T/D keys on baptisty-rossii). Yield; arrows stay ours.
    if ((code === 'KeyT' || code === 'KeyD' || code === 'KeyB') && siteJsOwnsKeys) return;
    if (code === 'KeyT') {
      if (modalsOpen()) return;
      e.preventDefault();
      if (toggleToc()) hint('T', 'Оглавление');
      return;
    }
    if (modalsOpen() || sheetsOpen()) return;
    if (code === 'KeyD') {
      var themeBtn = document.querySelector('.gb-theme-toggle, [data-fc-action="theme"], #themeToggle, #hThemeBtn, .gb-fc-theme');
      if (!themeBtn) return;
      e.preventDefault();
      hint('D', 'Тема');
      themeBtn.click();
      return;
    }
    if (code === 'KeyB') {
      e.preventDefault();
      hint('B', 'Наверх');
      try { window.scrollTo({ top: 0, behavior: 'smooth' }); }
      catch (_) { window.scrollTo(0, 0); }
    }
  });

  /* --- swipe-down-to-close for Gill (.toc-sheet), HM (.hmsheet-panel) and
     Нагорная (.btoc-panel). Port of the highlights-panel gesture: drag only
     when the inner list is at its top, close past 80px through the real
     close button (keeps focus-restore and scroll-unlock paths intact). --- */
  (function initSheetSwipe() {
    var SCROLL_SELS = '.toc-sheet__list, .toc-sheet__body, .hmsheet-list, .btoc-nav';
    var startX = 0, startY = 0, panel = null, active = false;

    function findPanel(target) {
      if (!target || !target.closest) return null;
      return target.closest('.toc-overlay.is-open .toc-sheet, .hmsheet.is-open .hmsheet-panel, #btocOverlay.open .btoc-panel');
    }
    function scrollerBlocked(p, target) {
      var sc = target.closest ? target.closest(SCROLL_SELS) : null;
      if (sc && p.contains(sc)) return sc.scrollTop > 0;
      var regions = p.querySelectorAll(SCROLL_SELS);
      for (var i = 0; i < regions.length; i++) {
        if (regions[i].scrollTop > 0) return true;
      }
      return false;
    }
    function reset() {
      if (panel) { panel.style.transform = ''; panel.style.transition = ''; }
      active = false; panel = null;
    }
    document.addEventListener('touchstart', function (e) {
      reset();
      if (!e.touches || e.touches.length !== 1) return;
      var p = findPanel(e.target);
      if (!p || scrollerBlocked(p, e.target)) return;
      panel = p; startX = e.touches[0].clientX; startY = e.touches[0].clientY; active = true;
    }, { passive: true });
    document.addEventListener('touchmove', function (e) {
      if (!active || !panel || !e.touches || e.touches.length !== 1) return;
      var dy = e.touches[0].clientY - startY;
      var dx = Math.abs(e.touches[0].clientX - startX);
      if (dx > 8 && dx >= Math.abs(dy)) { reset(); return; }
      if (dy < 8 || dy < dx * 1.4) return;
      if (dy <= 0) { panel.style.transform = ''; return; }
      e.preventDefault();
      panel.style.transition = 'none';
      panel.style.transform = 'translateY(' + dy + 'px)';
    }, { passive: false });
    document.addEventListener('touchend', function (e) {
      if (!active || !panel) return;
      var dy = (e.changedTouches && e.changedTouches[0].clientY - startY) || 0;
      var p = panel;
      reset();
      if (dy > 80 && dy > Math.abs(e.changedTouches[0].clientX - startX) * 1.4) {
        var closer = p.querySelector('[data-overlay-close], .toc-sheet__handle, .hmsheet-close, .btoc-close');
        if (closer) closer.click();
      }
    }, { passive: true });
    document.addEventListener('touchcancel', reset, { passive: true });
  })();

  /* --- swipe-to-navigate: a horizontal swipe on article content goes to the
     neighbouring series part (B5 resurrection). Deliberately NOT edge-based:
     screen edges belong to OS back/forward gestures — the root conflict that
     killed the legacy edge-swipe. A strict-angle article swipe can't fight
     the OS. Reuses the .gbs2-peek / .gbs2-swipetip CSS that was never deleted. --- */
  (function initSwipeNav() {
    if (!window.matchMedia || !window.matchMedia('(pointer: coarse)').matches) return;
    var TRIG = 90, COMMIT = 14, VMAX = 60, TMAX = 1200, TIP_KEY = 'gb:swipe-nav-tip-seen';
    var sx = 0, sy = 0, t0 = 0, dir = null, dirData = null, peek = null, dead = false;

    function linkData(link) {
      if (!link || !link.href) return null;
      var titleEl = link.querySelector('.gbs2-next-title');
      var coverEl = link.querySelector('.gbs2-next-cover');
      var img = '';
      if (coverEl && coverEl.style && coverEl.style.backgroundImage) {
        var m = /url\(["']?([^"')]+)["']?\)/.exec(coverEl.style.backgroundImage);
        if (m) img = m[1];
      }
      var title = titleEl ? titleEl.textContent : link.textContent;
      return { href: link.href, title: String(title || '').replace(/\s+/g, ' ').trim(), img: img };
    }
    function targets() {
      return { next: linkData(resolveSeriesLink('next')), prev: linkData(resolveSeriesLink('prev')) };
    }
    function inContent(target) {
      return Boolean(target && target.closest && target.closest('article, main, [data-pagefind-body]'));
    }
    function wantsHijack(target) {
      for (var el = target; el && el !== document.body; el = el.parentElement) {
        if (el.scrollWidth > el.clientWidth + 2 && /^(auto|scroll)$/.test(getComputedStyle(el).overflowX)) return true;
      }
      return false;
    }
    function killPeek() {
      if (!peek) return;
      var p = peek; peek = null;
      p.classList.remove('gbs2-on');
      setTimeout(function () { if (p.parentNode) p.parentNode.removeChild(p); }, 250);
    }
    function resetVisualState() { dir = null; dirData = null; killPeek(); }
    function reset() { dead = false; resetVisualState(); }
    function cancelGesture() { dead = true; resetVisualState(); }

    document.addEventListener('touchstart', function (e) {
      reset();
      if (!e.touches || e.touches.length !== 1 || e.target.closest('.shelf-track, button, a, input, textarea, select, summary, [contenteditable=true]')) { cancelGesture(); return; }
      if (inField() || modalsOpen() || sheetsOpen() || !inContent(e.target)) { dead = true; return; }
      sx = e.touches[0].clientX; sy = e.touches[0].clientY; t0 = Date.now();
    }, { passive: true });
    document.addEventListener('touchmove', function (e) {
      if (dead || !e.touches || e.touches.length !== 1) return;
      if (Date.now() - t0 > TMAX) { cancelGesture(); return; }
      var dx = e.touches[0].clientX - sx, dy = e.touches[0].clientY - sy;
      if (Math.abs(dy) > VMAX || (dir && Math.abs(dx) < Math.abs(dy) * 1.4)) { cancelGesture(); return; }
      if (!dir) { // vertical scroll wins
        if (Math.abs(dx) < COMMIT || Math.abs(dx) < Math.abs(dy) * 1.4) return; // angle gate
        var wantLeft = dx < 0;
        if (wantsHijack(e.target)) { dead = true; return; }
        var ds = targets();
        dirData = wantLeft ? ds.next : ds.prev;
        if (!dirData) { dead = true; return; }
        dir = wantLeft ? 'next' : 'prev';
        var el = document.createElement('aside');
        el.className = 'gbs2-peek gbs2-peek-' + dir;
        el.setAttribute('aria-hidden', 'true');
        el.innerHTML = '<span class="gbs2-peek-img"></span>' +
          '<span class="gbs2-peek-b"><small>' + (dir === 'next' ? 'Дальше' : 'Назад') + '</small><b></b><i>Отпустите для перехода</i></span>';
        if (dirData.img) el.firstElementChild.style.backgroundImage = 'url(' + JSON.stringify(dirData.img) + ')';
        el.querySelector('b').textContent = dirData.title;
        document.body.appendChild(el);
        peek = el;
      }
      e.preventDefault(); // committed: suppress link-click and scroll
      var amt = dir === 'next' ? Math.max(0, -dx) : Math.max(0, dx);
      peek.querySelector('i').textContent = amt > TRIG ? 'Отпустите для перехода' : 'Проведите дальше';
      peek.style.setProperty('--gbs2-peek', Math.min(210, amt) + 'px');
      peek.classList.add('gbs2-on');
    }, { passive: false });
    function finish(e) {
      if (e.touches && e.touches.length) { cancelGesture(); return; }
      if (dead || !dir || !dirData) { reset(); return; }
      var t = e.changedTouches && e.changedTouches[0];
      var dx = t ? t.clientX - sx : 0;
      var amt = dir === 'next' ? -dx : dx;
      var href = dirData.href;
      var slow = Date.now() - t0 > TMAX;
      reset();
      if (!slow && amt > TRIG && t && Math.abs(t.clientY - sy) <= VMAX && amt > Math.abs(t.clientY - sy) * 1.4 && href) {
        if (document.startViewTransition) {
          try { document.startViewTransition(function () { location.href = href; }); }
          catch (_) { location.href = href; }
        } else location.href = href;
      }
    }
    document.addEventListener('touchend', finish, { passive: true });
    document.addEventListener('touchcancel', cancelGesture, { passive: true });

    try {
      var ds0 = targets();
      if (!window.localStorage.getItem(TIP_KEY) && (ds0.next || ds0.prev)) {
        setTimeout(function () {
          if (sheetsOpen() || modalsOpen()) return;
          var tip = document.createElement('div');
          tip.className = 'gbs2-swipetip';
          tip.setAttribute('role', 'status');
          tip.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 7l-5 5 5 5"/></svg>Свайп по статье — соседняя часть серии';
          document.body.appendChild(tip);
          // W62: this is an article-only onboarding toast, not part of the
          // Analytics/TOC/Library sheet. Dismiss it immediately if a sheet
          // opens after the initial 2400ms gate; it must never cover a verse,
          // reading item or drawer action.
          var tipObserver = new MutationObserver(function () {
            if (!sheetsOpen() && !modalsOpen()) return;
            tipObserver.disconnect();
            clearTimeout(tipTimer);
            if (tip.parentNode) tip.parentNode.removeChild(tip);
          });
          tipObserver.observe(document.body, {
            subtree: true, attributes: true, attributeFilter: ['class']
          });
          var tipTimer = setTimeout(function () {
            tipObserver.disconnect();
            tip.classList.remove('gbs2-on');
            setTimeout(function () {
              if (tip.parentNode) tip.parentNode.removeChild(tip);
            }, 450);
          }, 5200);
          requestAnimationFrame(function () {
            if (!sheetsOpen() && !modalsOpen() && tip.isConnected) {
              tip.classList.add('gbs2-on');
            }
          });
          try { window.localStorage.setItem(TIP_KEY, '1'); } catch (_) {}
        }, 2400);
      }
    } catch (_) {}
  })();
})();
