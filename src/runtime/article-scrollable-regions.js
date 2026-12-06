const OWNER = 'native-v1';
const CANDIDATE_SELECTOR = 'article table, main table, main .overflow-x-auto, #canonTimeline .ctw-body';

function inferLabel(element) {
  const caption = element.querySelector('caption')?.textContent?.replace(/\s+/g, ' ').trim();
  if (caption) return caption;
  return element.querySelector('table') || element.tagName === 'TABLE'
    ? 'Прокручиваемая таблица'
    : 'Прокручиваемая область';
}

function syncElement(element) {
  if (!(element instanceof HTMLElement)) return;
  if (element.clientWidth <= 0) return;

  const overflowX = getComputedStyle(element).overflowX;
  const canScrollX = overflowX === 'auto' || overflowX === 'scroll';
  const overflows = element.scrollWidth > element.clientWidth + 1;

  if (canScrollX && overflows) {
    if (!element.hasAttribute('tabindex') && element.dataset.gbScrollRegion !== '1') {
      element.setAttribute('tabindex', '0');
      element.dataset.gbScrollRegion = '1';
      element.dataset.gbScrollRegionOwner = OWNER;
    }
    if (
      element.dataset.gbScrollRegion === '1' &&
      element.tagName !== 'TABLE' &&
      !element.hasAttribute('role')
    ) {
      element.setAttribute('role', 'region');
      if (!element.hasAttribute('aria-label') && !element.hasAttribute('aria-labelledby')) {
        element.setAttribute('aria-label', inferLabel(element));
      }
      element.dataset.gbScrollRegionAria = '1';
    }
    return;
  }

  if (element.dataset.gbScrollRegion === '1') {
    element.removeAttribute('tabindex');
    delete element.dataset.gbScrollRegion;
    delete element.dataset.gbScrollRegionOwner;
    if (element.dataset.gbScrollRegionAria === '1') {
      element.removeAttribute('role');
      element.removeAttribute('aria-label');
      delete element.dataset.gbScrollRegionAria;
    }
  }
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
