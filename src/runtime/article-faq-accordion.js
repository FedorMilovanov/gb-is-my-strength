const OWNER = 'native-v1';
let fragmentListenerBound = false;

function resolveBody(button) {
  const id = button.getAttribute('aria-controls');
  if (id) {
    const target = document.getElementById(id);
    if (target) return target;
  }
  const sibling = button.nextElementSibling;
  return sibling?.classList?.contains('faq-accordion__body') ? sibling : null;
}

// site.css animates a grid track. A separate pixel cap clips open answers
// after font changes, and delayed close writes can undo a newer open.
const gridRows = typeof CSS !== 'undefined' && CSS.supports('grid-template-rows', '0fr');

/* SYS-FAQ-COLLAPSED-FOCUS-EXPOSURE: a closed answer is clipped with
   max-height:0/overflow only — its links stayed focusable and exposed to AT.
   Mirror the visual state with inert so collapsed content leaves the tab
   order and the accessibility tree; opening lifts it again. */
function setInert(body, on) {
  if (!body) return;
  try { body.inert = on; } catch (_) { /* very old engines: attribute only */ }
  if (on) body.setAttribute('inert', '');
  else body.removeAttribute('inert');
}

function setOpen(button, item, body, open) {
  button.setAttribute('aria-expanded', String(open));
  item.classList.toggle('is-open', open);
  item.classList.toggle('open', open);
  setInert(body, !open);
  // Only the non-grid fallback needs an explicit collapsed height.
  body.style.maxHeight = open || gridRows ? 'none' : '0px';
}

// Exact Scripture search and ordinary fragment links can target an answer
// (or a descendant). Reveal it before relying on native fragment geometry.
function revealFragmentAnswer() {
  const hash = window.location.hash;
  if (!hash || hash === '#') return;
  let id;
  try { id = decodeURIComponent(hash.slice(1)); } catch (_) { return; }
  const target = document.getElementById(id);
  if (!target) return;
  const item = target.closest('.faq-accordion__item');
  const button = item?.querySelector('.faq-accordion__q[data-gb-faq-owner="native-v1"]');
  const body = button && resolveBody(button);
  if (!body || !body.contains(target) || button.getAttribute('aria-expanded') === 'true') return;
  setOpen(button, item, body, true);
  // The SSR-open answer may already have been scrolled to before hydration
  // collapsed earlier answers. Re-align this exact target once, without
  // changing focus, URL or the state of unrelated accordions.
  requestAnimationFrame(() => {
    if (window.location.hash === hash && target.isConnected &&
        button.getAttribute('aria-expanded') === 'true') {
      target.scrollIntoView({ block: 'start', inline: 'nearest', behavior: 'instant' });
    }
  });
}

// An inline-flex Scripture button can break away from its punctuation.
// Keep single references together, retaining the original button and any
// generated tooltip. Leave groups of references and existing wrappers alone.
function groupSingleReferences(body) {
  const selector = '.faq-accordion__body-inner';
  for (const ref of body.querySelectorAll(selector + ' > button.bref, ' + selector + ' > p > button.bref')) {
    const left = ref.previousSibling;
    const next = ref.nextSibling;
    const right = next?.matches?.('[data-generated-scripture-tip]') ? next.nextSibling : next;
    if (left?.nodeType !== Node.TEXT_NODE || right?.nodeType !== Node.TEXT_NODE) continue;
    const prefix = left.data.match(/\((?:ср\.\s+)?$/iu);
    const suffix = right.data.match(/^\)[.,;:!?]?/u);
    if (!prefix || !suffix) continue;
    const range = document.createRange();
    range.setStart(left, prefix.index);
    range.setEnd(right, suffix[0].length);
    const group = document.createElement('span');
    group.className = 'faq-accordion__reference';
    range.surroundContents(group);
  }
}

export function installArticleFaqAccordions() {
  const buttons = [...document.querySelectorAll('.faq-accordion__q')];
  if (!buttons.length) return Object.freeze({ enabled: false, buttons: 0 });

  let owned = 0;
  for (const button of buttons) {
    const item = button.closest('.faq-accordion__item');
    const body = resolveBody(button);
    if (!item || !body || !item.contains(body)) {
      button.dataset.gbFaqInvalid = 'missing-body';
      continue;
    }

    groupSingleReferences(body);
    button.dataset.gbFaqOwner = OWNER;
    item.dataset.gbFaqOwner = OWNER;
    // SSR answers remain readable until the native owner enables the control.
    const staticFallback = button.hasAttribute('data-gb-faq-static') && button.disabled;
    const initiallyOpen = !staticFallback && (item.classList.contains('is-open') ||
      item.classList.contains('open') || button.getAttribute('aria-expanded') === 'true');
    setOpen(button, item, body, initiallyOpen);

    if (button.dataset.gbFaqBound !== OWNER) {
      button.dataset.gbFaqBound = OWNER;
      button.addEventListener('click', () => {
        const open = button.getAttribute('aria-expanded') !== 'true';
        setOpen(button, item, body, open);
      });
    }
    if (staticFallback) button.disabled = false;
    owned += 1;
  }

  if (!fragmentListenerBound) {
    fragmentListenerBound = true;
    window.addEventListener('hashchange', revealFragmentAnswer);
    revealFragmentAnswer();
  }

  document.querySelectorAll('.faq-accordion').forEach((root) => { root.dataset.gbFaqEnhanced = OWNER; });
  document.documentElement.dataset.gbArticleFaqReady = owned === buttons.length ? '1' : 'invalid';
  return Object.freeze({ enabled: true, buttons: buttons.length, owned });
}
