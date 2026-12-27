'use strict';

// Test-only geometry witness. It mirrors Home's protected-content selectors
// for diagnosis, but never changes the real control's hidden/class/focus state.
function installHomeScrollTopDiagnostic() {
  window.__captureHomeScrollTopDiagnostic = function () {
    const button = document.getElementById('hScrollTop');
    if (!button) return { missing: true, scrollY: Math.round(window.scrollY) };
    const buttonStyle = getComputedStyle(button);
    let target = button;
    let probe = null;
    if (button.hidden || button.getBoundingClientRect().width === 0) {
      probe = document.createElement('div');
      probe.className = button.className;
      probe.setAttribute('aria-hidden', 'true');
      probe.style.visibility = 'hidden';
      probe.style.pointerEvents = 'none';
      document.body.appendChild(probe);
      target = probe;
    }
    const rect = target.getBoundingClientRect();
    const intersects = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    const solid = 'a[href],button:not(#hScrollTop),input:not([type="hidden"]),select,textarea,summary,[role="button"],[tabindex]:not([tabindex="-1"]),img,video,canvas,iframe';
    const readable = 'h1,h2,h3,h4,h5,h6,p,li,blockquote,figcaption,.h-article-meta,.h-meta-tag,.h-article-kicker';
    const compactPath = (node) => {
      if (node.id) return `#${node.id}`;
      const parts = [];
      for (let current = node; current && current !== document.body && parts.length < 5; current = current.parentElement) {
        let segment = current.tagName.toLowerCase();
        if (current.classList.length) segment += '.' + [...current.classList].slice(0, 3).join('.');
        parts.unshift(segment);
      }
      return 'body > ' + parts.join(' > ');
    };
    const candidates = [];
    const range = document.createRange();
    for (const node of document.querySelectorAll(`${solid},${readable}`)) {
      if (node === button || node.closest('[hidden]') || !intersects(rect, node.getBoundingClientRect())) continue;
      const style = getComputedStyle(node);
      const checkVisibility = typeof node.checkVisibility === 'function'
        ? node.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) : null;
      const textRects = [];
      if (node.matches(readable)) {
        const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
          const textNode = walker.currentNode;
          if (!textNode.textContent.trim() || textNode.parentElement.closest(solid)) continue;
          range.selectNodeContents(textNode);
          for (const textRect of range.getClientRects()) if (intersects(rect, textRect)) {
            textRects.push({ x: textRect.x, y: textRect.y, width: textRect.width, height: textRect.height });
          }
        }
      }
      const layoutVisible = style.display !== 'none' && style.visibility !== 'hidden'
        && style.visibility !== 'collapse';
      const visiblyRendered = layoutVisible && Number(style.opacity) > 0 && checkVisibility !== false;
      const solidTarget = node.matches(solid);
      const inert = Boolean(node.closest('[inert]'));
      const ariaHidden = Boolean(node.closest('[aria-hidden="true"]'));
      const disabled = node.matches(':disabled');
      const pointerEvents = style.pointerEvents;
      // A box fading in is not a stable clear position: its opacity can change
      // after the scan, so active solid targets block based on layout/visibility
      // rather than current opacity. Inactive controls do not block; readable
      // text fragments remain protected independently of accessibility state.
      const blocksClearPosition = layoutVisible
        && ((solidTarget && !inert && !ariaHidden && !disabled && pointerEvents !== 'none')
          || textRects.length > 0);
      candidates.push({
        path: compactPath(node), tag: node.tagName, className: String(node.className || '').slice(0, 120),
        text: (node.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 100),
        rect: { x: node.getBoundingClientRect().x, y: node.getBoundingClientRect().y, width: node.getBoundingClientRect().width, height: node.getBoundingClientRect().height },
        solidTarget, ariaHidden, inert, disabled, pointerEvents, visibility: style.visibility,
        display: style.display, opacity: style.opacity, checkVisibility, layoutVisible, visiblyRendered, textRects, blocksClearPosition,
      });
    }
    const points = [
      ['center', .5, .5], ['top-left', .15, .15], ['top-right', .85, .15],
      ['bottom-left', .15, .85], ['bottom-right', .85, .85],
    ].map(([name, fx, fy]) => {
      const x = rect.left + rect.width * fx, y = rect.top + rect.height * fy;
      const hit = document.elementFromPoint(x, y);
      return { name, x, y, hit: hit ? compactPath(hit) : null, tag: hit?.tagName || null, className: String(hit?.className || '').slice(0, 100) };
    });
    const evidence = {
      timestamp: performance.now(), scrollY: Math.round(window.scrollY), viewport: { width: innerWidth, height: innerHeight },
      activeElement: document.activeElement ? compactPath(document.activeElement) : null,
      button: { hidden: button.hidden, visibleClass: button.classList.contains('visible'), className: button.className, rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
        visibility: buttonStyle.visibility, display: buttonStyle.display, opacity: buttonStyle.opacity,
        pointerEvents: buttonStyle.pointerEvents },
      candidates, hitTests: points,
    };
    probe?.remove();
    return evidence;
  };
}

module.exports = { installHomeScrollTopDiagnostic };
