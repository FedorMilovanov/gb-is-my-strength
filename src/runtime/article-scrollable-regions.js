const OWNER = 'native-v1';
const CANDIDATE_SELECTOR = 'article table, main table, main .overflow-x-auto, #canonTimeline .ctw-body';

function inferLabel(element) {
  const caption = element.querySelector('caption')?.textContent?.replace(/\s+/g, ' ').trim();
  if (caption) return caption;
  return element.querySelector('table') || element.tagName === 'TABLE'
    ? 'Прокручиваемая таблица'
    : 'Прокручиваемая область';
}

function releaseStaleOwnership(element) {
  if (
    element.dataset.gbScrollRegionTabindex !== undefined &&
    element.getAttribute('tabindex') !== element.dataset.gbScrollRegionTabindex
  ) {
    delete element.dataset.gbScrollRegionTabindex;
  }
  if (
    element.dataset.gbScrollRegionRole !== undefined &&
    element.getAttribute('role') !== element.dataset.gbScrollRegionRole
  ) {
    delete element.dataset.gbScrollRegionRole;
  }
  if (
    element.dataset.gbScrollRegionLabel !== undefined &&
    element.getAttribute('aria-label') !== element.dataset.gbScrollRegionLabel
  ) {
    delete element.dataset.gbScrollRegionLabel;
  }
}

function syncOwnershipMarkers(element) {
  const hasOwnedAttr =
    element.dataset.gbScrollRegionTabindex !== undefined ||
    element.dataset.gbScrollRegionRole !== undefined ||
    element.dataset.gbScrollRegionLabel !== undefined;
  if (hasOwnedAttr) {
    element.dataset.gbScrollRegion = '1';
    element.dataset.gbScrollRegionOwner = OWNER;
  } else {
    delete element.dataset.gbScrollRegion;
    delete element.dataset.gbScrollRegionOwner;
  }
  if (
    element.dataset.gbScrollRegionRole !== undefined ||
    element.dataset.gbScrollRegionLabel !== undefined
  ) {
    element.dataset.gbScrollRegionAria = '1';
  } else {
    delete element.dataset.gbScrollRegionAria;
  }
}

export function syncElement(element) {
  if (!(element instanceof HTMLElement)) return;
  if (element.clientWidth <= 0) return;

  releaseStaleOwnership(element);

  const overflowX = getComputedStyle(element).overflowX;
  const canScrollX = overflowX === 'auto' || overflowX === 'scroll';
  const overflows = element.scrollWidth > element.clientWidth + 1;

  if (canScrollX && overflows) {
    if (!element.hasAttribute('tabindex')) {
      element.setAttribute('tabindex', '0');
      element.dataset.gbScrollRegionTabindex = '0';
    }
    if (element.dataset.gbScrollRegionTabindex === '0' && element.tagName !== 'TABLE') {
      if (!element.hasAttribute('role')) {
        element.setAttribute('role', 'region');
        element.dataset.gbScrollRegionRole = 'region';
      }
      if (
        (element.dataset.gbScrollRegionRole === 'region' ||
          element.getAttribute('role') === 'region') &&
        !element.hasAttribute('aria-label') &&
        !element.hasAttribute('aria-labelledby')
      ) {
        const label = inferLabel(element);
        element.setAttribute('aria-label', label);
        element.dataset.gbScrollRegionLabel = label;
      }
    }
    syncOwnershipMarkers(element);
    return;
  }

  if (element.dataset.gbScrollRegionTabindex !== undefined) {
    if (element.getAttribute('tabindex') === element.dataset.gbScrollRegionTabindex) {
      element.removeAttribute('tabindex');
    }
    delete element.dataset.gbScrollRegionTabindex;
  }
  if (element.dataset.gbScrollRegionRole !== undefined) {
    if (element.getAttribute('role') === element.dataset.gbScrollRegionRole) {
      element.removeAttribute('role');
    }
    delete element.dataset.gbScrollRegionRole;
  }
  if (element.dataset.gbScrollRegionLabel !== undefined) {
    if (element.getAttribute('aria-label') === element.dataset.gbScrollRegionLabel) {
      element.removeAttribute('aria-label');
    }
    delete element.dataset.gbScrollRegionLabel;
  }
  syncOwnershipMarkers(element);
}

export function installArticleScrollableRegions() {
  const syncAll = () => {
    document.querySelectorAll(CANDIDATE_SELECTOR).forEach(syncElement);
  };

  syncAll();

  if (!window.__gbScrollableRegionsInstalled) {
    window.__gbScrollableRegionsInstalled = true;
    let rafId = 0;
    const scheduleSync = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        syncAll();
      });
    };
    window.addEventListener('resize', scheduleSync, { passive: true });
    window.addEventListener('load', syncAll, { once: true });
    if (document.fonts?.ready && typeof document.fonts.ready.then === 'function') {
      document.fonts.ready.then(syncAll).catch(() => {});
    }
  }

  return Object.freeze({ owner: OWNER, sync: syncAll });
}
