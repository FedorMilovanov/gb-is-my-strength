(() => {
  'use strict';

  const READER_ACTIONS_VERSION = 2;
  const PRINT_ENGINE_VERSION = 2.1;
  if (window.GBReaderActions?.version === READER_ACTIONS_VERSION && window.GBPrintEngine?.version === PRINT_ENGINE_VERSION) {
    document.documentElement.dataset.gbReaderActionsReady = '1';
    return;
  }

  let report = null;
  let preparationCount = 0;
  let printing = false;

  function copyReport(value) {
    return value ? JSON.parse(JSON.stringify(value)) : null;
  }

  function errorMessage(error) {
    return error instanceof Error ? error.message : String(error || 'unknown error');
  }

  function preparePagination() {
    const pagination = window.GBPrintPagination;
    if (!pagination || typeof pagination.prepare !== 'function') {
      return { status: 'unavailable' };
    }
    try {
      return { status: 'prepared', report: pagination.prepare() || null };
    } catch (error) {
      console.error('[GBReaderActions] print pagination preparation failed', error);
      return { status: 'failed', error: errorMessage(error) };
    }
  }

  function resetPagination() {
    const pagination = window.GBPrintPagination;
    if (!pagination || typeof pagination.reset !== 'function') return;
    try {
      pagination.reset();
    } catch (error) {
      console.error('[GBReaderActions] print pagination reset failed', error);
    }
  }

  function preparePrint(source = 'api') {
    if (report?.prepared) return copyReport(report);

    preparationCount += 1;
    const pagination = preparePagination();
    report = {
      version: PRINT_ENGINE_VERSION,
      prepared: true,
      source: String(source || 'api'),
      preparationCount,
      pagination,
    };
    document.documentElement.dataset.gbPrintPrepared = '1';
    return copyReport(report);
  }

  function resetPrint() {
    resetPagination();
    printing = false;
    report = null;
    document.documentElement.removeAttribute('data-gb-print-prepared');
  }

  function print(source = 'api') {
    if (printing) return copyReport(report);
    // A reader overlay can hold body{position:fixed} while printing. Use the
    // canonical named-owner transaction before pagination; unknown owners
    // fail closed instead of silently producing a truncated one-page PDF.
    const prepareLocks = window.SiteUtils?.suspendScrollForPrint;
    const lockState = typeof prepareLocks === 'function'
      ? prepareLocks()
      : document.documentElement.getAttribute('data-scroll-locked') === '1'
        ? { ok: false, reason: 'scroll-owner-unavailable' }
        : { ok: true };
    if (!lockState.ok) {
      report = {
        version: PRINT_ENGINE_VERSION,
        prepared: false,
        source: String(source || 'api'),
        status: 'blocked',
        reason: lockState.reason,
      };
      notify('Закройте открытое меню перед печатью', false);
      console.error('[GBReaderActions] print blocked by active scroll owner:', lockState.reason);
      return copyReport(report);
    }
    printing = true;
    preparePrint(source);
    try {
      window.print();
      return copyReport(report);
    } catch (error) {
      window.SiteUtils?.resumeScrollAfterPrint?.();
      resetPrint();
      notify('Не удалось подготовить печать', false);
      console.error('[GBReaderActions] native print failed', error);
      return { version: PRINT_ENGINE_VERSION, status: 'failed', reason: errorMessage(error) };
    }
  }

  function getSharePayload() {
    const config = window.SITE_CONFIG || {};
    const feature = config.features?.share || {};
    return {
      title: String(feature.title || config.page?.title || document.title || ''),
      text: String(feature.text || ''),
      url: location.href,
    };
  }

  async function copyText(value) {
    if (window.SiteUtils?.copyText) {
      const delegated = await window.SiteUtils.copyText(value);
      return delegated !== false;
    }
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
    const area = document.createElement('textarea');
    area.value = value;
    area.setAttribute('readonly', '');
    area.style.cssText = 'position:fixed;inset:0 auto auto 0;opacity:0;pointer-events:none';
    document.body.appendChild(area);
    try {
      area.select();
      // SYS-READER-SHARE-COPY-OUTCOME-CONTRACT: return the real copy result;
      // a refusal or exception must never be reported as a successful copy.
      return document.execCommand('copy');
    } finally {
      // Even if selection or execCommand throws, the temporary node must not
      // survive in the reader DOM. The caller owns the failed-share status.
      area.remove();
    }
  }

  let toastTimer = 0;

  // B15: visible feedback for share/copy. Reuses the .gb-fc-toast surface
  // contract (same markup the engine's getToast() creates), so whichever
  // module shows first owns the element and the other reuses it.
  function notify(message, showCheck) {
    let toast = document.querySelector('.gb-fc-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.className = 'gb-fc-toast';
      toast.setAttribute('aria-live', 'polite');
      toast.setAttribute('aria-atomic', 'true');
      toast.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg><span></span>';
      document.body.appendChild(toast);
    }
    const label = toast.querySelector('span');
    if (label) label.textContent = message;
    const icon = toast.querySelector('svg');
    if (icon) icon.style.display = showCheck ? '' : 'none';
    toast.classList.add('is-open');
    // Same shared token as the engine's showToast() — a stale timeout must
    // not hide the other module's fresh message.
    window.clearTimeout(toastTimer);
    window.__gbFcToastToken = (window.__gbFcToastToken || 0) + 1;
    const shownToken = window.__gbFcToastToken;
    toastTimer = window.setTimeout(function () {
      if (window.__gbFcToastToken === shownToken) toast.classList.remove('is-open');
    }, 2200);
  }

  async function share(trigger) {
    const payload = getSharePayload();
    try {
      if (navigator.share) {
        await navigator.share(payload);
        trigger.dataset.shareStatus = 'shared';
      } else {
        const copied = await copyText(payload.url);
        if (copied) {
          trigger.dataset.shareStatus = 'copied';
          notify('Ссылка скопирована', true);
        } else {
          trigger.dataset.shareStatus = 'failed';
          notify('Не удалось скопировать ссылку', false);
        }
      }
    } catch (error) {
      if (error?.name !== 'AbortError') {
        trigger.dataset.shareStatus = 'failed';
        notify('Не удалось поделиться', false);
        console.error('[GBReaderActions] share failed', error);
      }
    }
  }

  function goBack(trigger) {
    const fallback = trigger.getAttribute('data-home-href') || '/';
    let sameOriginReferrer = false;
    try {
      sameOriginReferrer = Boolean(document.referrer)
        && new URL(document.referrer, location.href).origin === location.origin;
    } catch {}
    if (sameOriginReferrer && history.length > 1) history.back();
    else location.assign(fallback);
  }

  function claimAction(event) {
    event.preventDefault();
    event.stopImmediatePropagation();
    event.stopPropagation();
  }

  // Only build-validated metadata can activate a direct PDF download.
  function readPdfArtifact() {
    const selector = 'meta[name="gb-reader-pdf"]';
    const meta = document.querySelector(selector);
    if (!meta || document.querySelectorAll(selector).length !== 1) return null;
    const url = meta.getAttribute('content') || '';
    const match = /^\/reader-pdf\/[a-f0-9]{64}\/([a-z0-9][a-z0-9-]*\.pdf)$/.exec(url);
    const route = meta.getAttribute('data-route') || '';
    const revision = meta.getAttribute('data-revision') || '';
    const bytes = meta.getAttribute('data-bytes') || '';
    if (!match || !/^\/(?:[a-z0-9-]+\/)+$/.test(route) || route !== window.location.pathname ||
        !/^[a-f0-9]{40}$/.test(revision) || !/^[1-9][0-9]*$/.test(bytes) ||
        !Number.isSafeInteger(Number(bytes)) || Number(bytes) <= 4) return null;
    return { url, filename: match[1], route, revision, bytes: Number(bytes) };
  }
  const initialPdfArtifact = readPdfArtifact();
  let exportMenu = null;
  let exportOpener = null;
  let exportLayer = null;
  let exportParentOwner = null;
  const exportIcons = {
    download: '<path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/>',
    print: '<path d="M6 9V3h12v6M6 17H4a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2M6 14h12v7H6zM17 12h2"/>',
  };
  const exportCommands = Object.freeze([
    Object.freeze({ id: 'download', label: 'Скачать PDF', description: initialPdfArtifact ? 'Скачать готовый документ' : 'Файл пока не опубликован', available: Boolean(initialPdfArtifact) }),
    Object.freeze({ id: 'print', label: 'Распечатать', description: 'Открыть настройки печати', available: true }),
  ]);
  function closeExport(restoreFocus = false) {
    if (!exportMenu || exportMenu.hidden) return;
    const opener = exportOpener;
    exportOpener = null;
    exportParentOwner = null;
    if (exportLayer?.isOpen()) exportLayer.close("export-close", { restoreFocus: false });
    exportLayer?.destroy();
    exportLayer = null;
    exportMenu.hidden = true;
    exportMenu.remove();
    exportMenu = null;
    opener?.setAttribute('aria-expanded', 'false');
    opener?.removeAttribute('aria-controls');
    if (restoreFocus && opener?.isConnected && opener.getClientRects().length) opener.focus({ preventScroll: true });
  }
  function invokeExport(id, source = 'export-menu') {
    if (id === 'print') return print(source);
    if (id !== 'download') return { status: 'unavailable', reason: 'unknown-command' };
    const artifact = readPdfArtifact();
    if (!initialPdfArtifact || !artifact || JSON.stringify(artifact) !== JSON.stringify(initialPdfArtifact)) {
      return { status: 'unavailable', reason: 'pdf-not-published' };
    }
    const link = document.createElement('a');
    link.href = artifact.url;
    link.download = artifact.filename;
    link.hidden = true;
    document.body.appendChild(link);
    try {
      link.click();
      return { status: 'requested', filename: artifact.filename };
    } finally { link.remove(); }
  }
  function makeExportOption(command, onInvoke) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'reader-export-option';
    button.dataset.readerExportCommand = command.id;
    button.setAttribute('role', 'menuitem');
    button.setAttribute('aria-disabled', String(!command.available));
    button.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + exportIcons[command.id] + '</svg><span><strong></strong><small></small></span>';
    button.querySelector('strong').textContent = command.label;
    button.querySelector('small').textContent = command.description;
    button.addEventListener('click', () => { if (command.available) onInvoke(command.id); });
    return button;
  }
  function positionExport() {
    if (!exportOpener || !exportMenu || exportMenu.hidden) return;
    if (!exportOpener.getClientRects().length) { closeExport(); return; }
    // Stay inside the current visual viewport, including short mobile screens.
    const viewport = window.visualViewport;
    const left = viewport?.offsetLeft || 0, top = viewport?.offsetTop || 0;
    const width = viewport?.width || innerWidth, height = viewport?.height || innerHeight;
    const anchor = exportOpener.getBoundingClientRect();
    const box = exportMenu.getBoundingClientRect();
    const clamp = (n, lo, hi) => Math.max(lo, Math.min(n, hi));
    const roomRight = left + width - anchor.right;
    const roomLeft = anchor.left - left;
    let x, y;
    if (roomRight >= box.width + 12 || roomLeft >= box.width + 12) {
      x = roomRight >= box.width + 12 ? anchor.right + 8 : anchor.left - box.width - 8;
      y = anchor.bottom - box.height;
    } else {
      x = anchor.right - box.width;
      y = anchor.top - box.height - 8 >= top + 8 ? anchor.top - box.height - 8 : anchor.bottom + 8;
    }
    exportMenu.style.left = clamp(x, left + 8, left + width - box.width - 8) + 'px';
    exportMenu.style.top = clamp(y, top + 8, top + height - box.height - 8) + 'px';
  }
  function initializeExportTriggers() {
    document.querySelectorAll('[data-action="print"]').forEach(trigger => {
      trigger.setAttribute('aria-label', 'Скачать или распечатать');
      trigger.setAttribute('aria-haspopup', 'menu');
      if (trigger !== exportOpener) {
        trigger.removeAttribute('aria-controls');
        trigger.setAttribute('aria-expanded', 'false');
      }
      trigger.setAttribute('title', 'Скачать или распечатать');
    });
  }
  function openExport(trigger) {
    if (exportOpener === trigger) { closeExport(true); return; }
    closeExport();
    exportOpener = trigger;
    if (!exportMenu) {
      exportMenu = document.createElement('div');
      exportMenu.id = 'gbReaderExportMenu';
      exportMenu.className = 'reader-export-menu';
      exportMenu.setAttribute('role', 'menu');
      exportMenu.setAttribute('aria-label', 'Скачать или распечатать');
      exportMenu.dataset.printPolicy = 'exclude';
      for (const command of exportCommands) exportMenu.append(makeExportOption(command, id => {
        closeExport(true);
        invokeExport(id);
      }));
      exportMenu.addEventListener('keydown', event => {
        const buttons = [...exportMenu.querySelectorAll('button')];
        const index = buttons.indexOf(document.activeElement);
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeExport(true); }
        else if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Home' || event.key === 'End') {
          event.preventDefault();
          const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1
            : (index + (event.key === 'ArrowDown' ? 1 : buttons.length - 1)) % buttons.length;
          buttons[next]?.focus();
        } else if (event.key === 'Tab') { closeExport(true); }
      });
    }
    // Keep inline commands inside the parent sheet. A nested owner handles
    // dismissal priority without taking another scroll lock or focus trap.
    const sheet = trigger.closest('[role="dialog"],[aria-modal="true"]');
    exportMenu.classList.toggle('reader-export-menu--inline', Boolean(sheet));
    (sheet || document.body).append(exportMenu);
    exportMenu.hidden = false;
    trigger.setAttribute('aria-controls', exportMenu.id);
    trigger.setAttribute('aria-expanded', 'true');
    if (!sheet) positionExport();
    const parent = window.OverlayRuntime?.topLayer?.();
    if (sheet && parent?.element?.contains(exportMenu)) {
      exportParentOwner = parent.ownerId;
      exportLayer = window.OverlayRuntime.register('reader-export-menu', {
        element: exportMenu, opener: trigger, closeOnEscape: true,
        trapFocus: false, restoreFocus: false, lockScroll: false, tabExitToParent: true,
        onRequestClose: () => { closeExport(true); return true; },
      });
      exportLayer.open({ reason: 'reader-export-open' });
    }
    exportMenu.querySelector('[data-reader-export-command="print"]')?.focus({ preventScroll: false });
  }
  document.addEventListener('gb:overlay-close', event => {
    if (!exportOpener || !exportLayer) return;
    const owner = event.detail?.ownerId;
    if (owner === 'reader-export-menu' || owner === exportParentOwner) closeExport(false);
  });
  const exportApi = Object.freeze({ commands: exportCommands, invoke: invokeExport, makeOption: makeExportOption, close: closeExport });
  document.addEventListener('pointerdown', event => {
    if (exportOpener && !exportOpener.contains(event.target) && !exportMenu?.contains(event.target)) closeExport();
  }, true);
  document.addEventListener('focusin', event => {
    if (exportOpener && !exportOpener.contains(event.target) && !exportMenu?.contains(event.target)) closeExport();
  });
  const closeExportOnResize = () => closeExport(Boolean(exportMenu?.contains(document.activeElement)));
  window.addEventListener('resize', closeExportOnResize);
  window.addEventListener('pagehide', () => closeExport());
  window.addEventListener('beforeprint', closeExportOnResize);
  window.visualViewport?.addEventListener('resize', closeExportOnResize);

  function onClick(event) {
    const trigger = event.target instanceof Element
      ? event.target.closest('[data-action="print"],[data-action="share"],[data-home-href]')
      : null;
    if (!trigger) return;

    if (trigger.matches('[data-action="print"]')) {
      claimAction(event);
      openExport(trigger);
      return;
    }
    if (trigger.matches('[data-action="share"]')) {
      claimAction(event);
      void share(trigger);
      return;
    }
    if (trigger.matches('[data-home-href]')) {
      claimAction(event);
      goBack(trigger);
    }
  }

  const printEngine = Object.freeze({
    version: PRINT_ENGINE_VERSION,
    prepare: preparePrint,
    print,
    reset: resetPrint,
    getReport: () => copyReport(report),
  });

  window.GBPrintEngine = printEngine;
  window.GBReaderActions = Object.freeze({
    version: READER_ACTIONS_VERSION,
    print: printEngine,
    export: exportApi,
    share,
    goBack,
  });

  initializeExportTriggers();
  document.addEventListener('astro:page-load', initializeExportTriggers);
  document.addEventListener('click', onClick, true);
  window.addEventListener('beforeprint', () => preparePrint('native'));
  window.addEventListener('afterprint', resetPrint);
  document.documentElement.dataset.gbReaderActionsReady = '1';
  window.dispatchEvent(new CustomEvent('gb:reader-actions-ready', {
    detail: { version: READER_ACTIONS_VERSION, printVersion: PRINT_ENGINE_VERSION },
  }));
})();
