(() => {
  'use strict';

  const VERSION = 1;
  if (window.GBReaderProjection?.version === VERSION) return;

  const ROOT_SELECTOR = [
    '[data-reader-range]',
    '[data-reader-root] article.article-body',
    '[data-gill-v16] article.article-body',
    'article.article-body',
    'article[data-pagefind-body]',
    'main[data-pagefind-body]',
    'main article',
    'article',
  ].join(',');
  const BLOCK_SELECTOR = 'h1,h2,h3,h4,p,li,blockquote,figcaption,dt,dd';
  const NON_FOLD_EXCLUSIONS = [
    'nav', 'aside', 'footer', '[hidden]',
    '[data-pagefind-ignore]', '[data-reader-exclude]', '[data-no-speech]',
    '.breadcrumb', '.article-byline', '.footnote', '.footnotes', '.sources-block',
    '.reading-list-section', '.series-navigation', '.gb-tts-download-notice', '.gb-fc-toast',
  ].join(',');
  const EXCLUDE_SELECTOR = NON_FOLD_EXCLUSIONS + ',[aria-hidden="true"]';
  const INLINE_STRIP_SELECTOR = [
    'script', 'style', 'noscript', 'button', 'svg', 'audio', 'video',
    '[lang="en"]', '[lang^="en-"]', '.gtip', '.fn-marker', '.tooltip',
    '.footnote-popup', '[aria-hidden="true"]', '[data-reader-exclude]', '[data-no-speech]',
  ].join(',');
  const NOTE_SELECTOR = '.footnote,.footnotes,.fn-marker,.tooltip,.footnote-popup,[data-reader-note-policy="exclude"]';
  // Speech-only exclusion. The journal imprint line (.msjline: «MSJ 27/2
  // (Fall 2016) 113–139») is visible and printable bibliographic metadata, but
  // a Russian TTS voice must not read the English citation as body prose.
  // Authoring can also opt a block out explicitly with data-tts-policy="exclude";
  // neither marker affects search, print or speakable projections.
  const TTS_EXCLUDE_SELECTOR = '.msjline, [data-tts-policy="exclude"]';
  const PROJECTABLE_ADDITION_SELECTOR = [
    BLOCK_SELECTOR,
    '.article-lead',
    '.summary-card',
    '[data-reader-summary]',
    '[data-reader-include]',
    '[data-reader-section]',
    '[data-search-policy]',
    '[data-speakable]',
    '[data-speakable-policy]',
    '[data-print-policy]',
  ].join(',');
  const NON_PROJECTABLE_UI_SELECTOR = [
    '.fn-marker', '.tooltip', '.footnote-popup', '.footnote', '.footnotes',
    '.gterm .gtip', '.btip', '[data-generated-scripture-tip]',
    '[data-reader-exclude]', '[data-no-speech]',
    '[data-pagefind-ignore]', '[hidden]', '[aria-hidden="true"]',
  ].join(',');
  const SPEAKABLE_SELECTORS = Object.freeze(['h1', '.article-lead', '.summary-card', '[data-speakable]']);
  let observer = null;
  let observedRoot = null;
  let initializedRoot = null;
  let refreshQueued = false;
  let queuedReason = null;

  function normalizeText(value) {
    return String(value || '')
      .replace(/\s+/g, ' ')
      .replace(/\s+([,.;:!?»])/g, '$1')
      .replace(/([«])\s+/g, '$1')
      .trim();
  }

  function readerRoot(scope = document) {
    if (scope instanceof Element && scope.matches(ROOT_SELECTOR)) return scope;
    return scope.querySelector?.(ROOT_SELECTOR) || null;
  }

  function projectionOwner(root) {
    return root?.closest('[data-reader-root],[data-gill-v16],main') || root;
  }

  // Only the canonical disclosure's own motion panel represents a screen fold,
  // not a publication exclusion. Never admit nested/other hidden ancestors.
  function canonicalSummaryToggle(element, panel) {
    const list = element.closest('.summary-card__body');
    if (!list?.id || list.parentElement !== panel || !panel?.matches('div.gb-summary-motion')) return null;
    const card = panel.parentElement;
    if (!card?.matches('.summary-card[data-gb-summary-owner="1"][data-reader-summary="include"]')) return null;
    const button = card.querySelector(':scope > .summary-card__head > button.gb-summary-toggle');
    return button?.getAttribute('aria-controls') === list.id ? button : null;
  }

  function isFoldOnlyExclusion(ancestor, element, policy) {
    if (policy !== 'print' && policy !== 'search') return false;
    if (!ancestor.matches('.gb-summary-motion[aria-hidden="true"][inert]') ||
        ancestor.matches(NON_FOLD_EXCLUSIONS) || ancestor.parentElement?.dataset.gbSummaryOpen !== 'false') return false;
    return canonicalSummaryToggle(element, ancestor)?.getAttribute('aria-expanded') === 'false';
  }

  function inSummary(element) {
    const panel = element.closest('.summary-card__body')?.parentElement;
    return Boolean(panel && canonicalSummaryToggle(element, panel));
  }

  function isExcluded(element, policy = 'reader') {
    if (!(element instanceof Element)) return true;
    if (policy === 'print') {
      // site.css already removes the interactive quiz wrapper from paper.
      // Hard paper exclusions and hidden/UI ancestors are never overridden.
      // An authored nav/footer can be publication content (e.g. a reading
      // folio). Like other soft exclusions, each such landmark needs its own
      // explicit paper opt-in; its descendants cannot opt it in for themselves.
      if (element.closest('[data-print-policy="exclude"],[hidden],aside,.quiz-wrapper')) return true;
      // Each excluded ancestor needs its own authored paper opt-in. The
      // generated article-root default cannot re-admit arbitrary descendants.
      const root = readerRoot(document);
      for (let excluded = element.closest(EXCLUDE_SELECTOR); excluded;
        excluded = excluded.parentElement?.closest(EXCLUDE_SELECTOR)) {
        if (isFoldOnlyExclusion(excluded, element, policy)) continue;
        if (excluded.matches('[aria-hidden="true"]') ||
            excluded === root || excluded.getAttribute('data-print-policy') !== 'include') return true;
      }
      return false;
    }
    for (let excluded = element.closest(EXCLUDE_SELECTOR); excluded;
      excluded = excluded.parentElement?.closest(EXCLUDE_SELECTOR)) {
      if (!isFoldOnlyExclusion(excluded, element, policy)) return true;
    }
    if (policy === 'search' && (element.closest('[data-search-policy="exclude"]') ||
        (element.closest('.quiz-wrapper') && inSummary(element)))) return true;
    if (policy === 'speakable' && element.closest('[data-speakable-policy="exclude"]')) return true;
    return false;
  }

  // Speech-only exclusions must drop their text, not only their own node, or
  // an opted-out imprint, citation or decorative mark is still read aloud.
  // A removed node leaves a space behind: removing it outright glues the words
  // on either side together («2013Евангелие и миссия»).
  function stripText(clone, policy, source) {
    let selector = policy === 'reader'
      ? `${INLINE_STRIP_SELECTOR},${TTS_EXCLUDE_SELECTOR}`
      : INLINE_STRIP_SELECTOR;
    // Keep nested inline publication exclusions inside the editorial list.
    // Do not change text extraction on unrelated readers or for speech.
    if ((policy === 'print' || policy === 'search') && inSummary(source)) {
      selector += ',[hidden],.quiz-wrapper';
      selector += policy === 'print' ? ',[data-print-policy="exclude"],aside'
        : ',[data-search-policy="exclude"],[data-pagefind-ignore]';
    }
    clone.querySelectorAll(selector).forEach((node) => node.replaceWith(' '));
    return clone;
  }

  function readableText(element, policy = 'reader') {
    return normalizeText(flattenText(stripText(element.cloneNode(true), policy, element)));
  }

  // The text an element contributes on its own: everything it holds except the
  // text of the blocks nested inside it. A whole card read this way is empty,
  // and a card whose own label sits outside its nested prose keeps that label
  // exactly once — the nested blocks are separate blocks in their own right.
  function ownReadableText(element, policy = 'reader') {
    const clone = stripText(element.cloneNode(true), policy, element);
    clone.querySelectorAll(BLOCK_SELECTOR).forEach((node) => node.replaceWith(' '));
    return normalizeText(flattenText(clone));
  }

  // Adjacent elements carry no whitespace of their own: <time>2013</time><span>
  // reads as «2013Евангелие». Join text nodes with a separator; normalizeText
  // then collapses it and drops it before punctuation.
  function flattenText(root) {
    const parts = [];
    const walk = (node) => {
      Array.from(node.childNodes).forEach((child) => {
        if (child.nodeType === 3) parts.push(child.data);
        else if (child.nodeType === 1) walk(child);
      });
    };
    walk(root);
    return parts.join(' ');
  }

  function containsBlocks(element) {
    return Boolean(element.querySelector(BLOCK_SELECTOR));
  }

  // The spoken or projected text of one block. A list item that wraps its own
  // cards is a container: it contributes only the text that is not already
  // covered by the blocks nested in it.
  function blockText(element, policy = 'reader') {
    if (element.matches('li') && containsBlocks(element)) return ownReadableText(element, policy);
    return readableText(element, policy);
  }

  function sectionFor(element, root) {
    const direct = element.closest('[data-reader-section]');
    if (direct && direct !== root) {
      return {
        id: direct.getAttribute('data-reader-section') || direct.id || null,
        label: direct.getAttribute('data-reader-section-label') || null,
      };
    }
    let cursor = element;
    while (cursor && cursor !== root) {
      let previous = cursor.previousElementSibling;
      while (previous) {
        const heading = previous.matches?.('h1,h2,h3,h4')
          ? previous
          : Array.from(previous.querySelectorAll?.('h1,h2,h3,h4') || []).at(-1);
        if (heading) {
          return {
            id: heading.getAttribute('data-reader-section') || heading.id || null,
            label: normalizeText(heading.textContent),
          };
        }
        previous = previous.previousElementSibling;
      }
      cursor = cursor.parentElement;
    }
    const heading = root.querySelector('h1');
    return {
      id: heading?.getAttribute('data-reader-section') || heading?.id || 'article',
      label: normalizeText(heading?.textContent) || 'Статья',
    };
  }

  function blockKind(element) {
    if (element.matches('h1,h2,h3,h4')) return 'heading';
    if (element.matches('li')) return 'list-item';
    if (element.matches('blockquote')) return 'quote';
    if (element.matches('figcaption')) return 'caption';
    if (element.matches('dt,dd')) return 'definition';
    return 'paragraph';
  }

  function blockElements(root, policy = 'reader') {
    if (!root) return [];
    return Array.from(root.querySelectorAll(BLOCK_SELECTOR)).filter((element) => {
      if (isExcluded(element, policy)) return false;
      // A list item that only wraps nested blocks contributes no text of its
      // own; keeping it spoke every G3 card twice. Direct-child inspection
      // missed cards whose prose sits one wrapper deep (<li><div><p>).
      if (element.matches('li') && containsBlocks(element) && !ownReadableText(element, policy)) return false;
      if (element.matches('blockquote') && element.querySelector(':scope > p')) return false;
      return Boolean(ownReadableText(element, policy) || blockText(element, policy));
    });
  }

  function getTtsSegments(scope = document) {
    const root = readerRoot(scope);
    if (!root) return [];
    return blockElements(root, 'reader')
      .filter((element) => !element.closest(TTS_EXCLUDE_SELECTOR))
      .map((element, index) => {
        const section = sectionFor(element, root);
        return {
          index,
          text: blockText(element, 'reader'),
          element,
          kind: blockKind(element),
          sectionId: section.id,
          sectionLabel: section.label,
        };
      });
  }

  function getSearchText(scope = document) {
    const root = readerRoot(scope);
    return root ? normalizeText(blockElements(root, 'search').map((element) => blockText(element, 'search')).join(' ')) : '';
  }

  function getPrintNodes(scope = document) {
    const root = readerRoot(scope);
    return root ? blockElements(root, 'print') : [];
  }

  function speakableNodeAllowed(node, root) {
    if (!(node instanceof Element) || !root) return false;
    const owner = projectionOwner(root);
    const isPageLead = node.matches('h1,.article-lead');
    // NoteRegistry projects canonical publication endnotes immediately after
    // </article> inside the projection owner as the explicit speakable/TTS
    // endnote surface while inline markers inside the article stay excluded.
    const isNoteEndnotes = node.matches('[data-note-registry-endnotes]');
    if (!root.contains(node) && !isPageLead && !(isNoteEndnotes && owner && owner.contains(node))) return false;
    return !isExcluded(node, 'speakable');
  }

  // Authored-first speakable authority (SYS-READER-PROJECTION-SPEAKABLE-
  // AUTHORITY-OVERWRITE). The route-authored SpeakableSpecification is the
  // schema owner's intent: the runtime must never blanket-replace it with
  // the global default list. A route delegates to the defaults by authoring
  // the canonical list verbatim; any other authored list is preserved, and
  // every candidate selector (including the generic defaults) is pruned unless
  // it matches at least one node in the document and every global match is
  // inside the projection owner and allowed by speakable policy, guaranteeing
  // bidirectional equality with getSpeakableNodes(). The pre-sync authored
  // list is stamped on the script element, so later refreshes keep
  // validating the original intent instead of their own output.
  function authoredSpeakableSelectors() {
    let found = null;
    document.querySelectorAll('script[type="application/ld+json"]').forEach((script) => {
      if (found) return;
      let list = null;
      try {
        const stamped = script.getAttribute('data-gb-authored-speakable');
        if (stamped) list = JSON.parse(stamped);
      } catch { list = null; }
      if (!Array.isArray(list)) {
        let payload;
        try { payload = JSON.parse(script.textContent || 'null'); } catch { return; }
        const visit = (value) => {
          if (list || !value || typeof value !== 'object') return;
          if (value.speakable && typeof value.speakable === 'object' && value.speakable.cssSelector != null) {
            const raw = value.speakable.cssSelector;
            list = (Array.isArray(raw) ? raw : [raw]).filter((item) => typeof item === 'string' && item.trim());
            return;
          }
          Object.values(value).forEach(visit);
        };
        visit(payload);
        if (Array.isArray(list) && list.length) {
          try { script.setAttribute('data-gb-authored-speakable', JSON.stringify(list)); } catch {}
        }
      }
      if (Array.isArray(list) && list.length) found = list;
    });
    return found;
  }

  function effectiveSpeakableSelectors(scope = document) {
    const root = readerRoot(scope);
    const authored = authoredSpeakableSelectors();
    const candidates = authored ? [...authored] : [...SPEAKABLE_SELECTORS];
    if (!root) return candidates;
    const owner = projectionOwner(root);
    const queryDoc = scope instanceof Element
      ? (scope.ownerDocument || document)
      : (scope && typeof scope.querySelectorAll === 'function' ? scope : document);
    return candidates.filter((selector) => {
      let matches;
      try { matches = queryDoc.querySelectorAll(selector); } catch { return false; }
      return matches.length > 0 && Array.from(matches).every((node) => owner.contains(node) && speakableNodeAllowed(node, root));
    });
  }

  function getSpeakableNodes(scope = document) {
    const root = readerRoot(scope);
    if (!root) return [];
    const owner = projectionOwner(root);
    const seen = new Set();
    const nodes = [];
    for (const selector of effectiveSpeakableSelectors(scope)) {
      owner.querySelectorAll(selector).forEach((node) => {
        if (!speakableNodeAllowed(node, root) || seen.has(node)) return;
        seen.add(node);
        nodes.push(node);
      });
    }
    return nodes;
  }

  function getCurrentSection(target = document.activeElement, scope = document) {
    const root = readerRoot(scope);
    if (!root) return null;
    const element = target instanceof Element && root.contains(target) ? target : root.querySelector(BLOCK_SELECTOR);
    return element ? sectionFor(element, root) : null;
  }

  function setMarker(element, name, value) {
    if (!(element instanceof Element)) return;
    if (element.getAttribute(name) !== value) element.setAttribute(name, value);
  }

  function markPolicy(root) {
    if (!root) return null;
    const owner = projectionOwner(root);
    setMarker(root, 'data-reader-projection', String(VERSION));
    setMarker(root, 'data-reader-include', 'article');
    if (!root.hasAttribute('data-search-policy')) setMarker(root, 'data-search-policy', 'include');
    if (!root.hasAttribute('data-speakable-policy')) setMarker(root, 'data-speakable-policy', 'include');
    if (!root.hasAttribute('data-print-policy')) setMarker(root, 'data-print-policy', 'include');
    if (!root.hasAttribute('data-reader-note-policy')) setMarker(root, 'data-reader-note-policy', 'exclude');

    owner.querySelectorAll('h1,.article-lead').forEach((node) => {
      if (!isExcluded(node, 'speakable') && !node.hasAttribute('data-speakable-policy')) {
        setMarker(node, 'data-speakable-policy', 'include');
      }
    });

    root.querySelectorAll('.summary-card,[data-reader-summary]').forEach((summary) => {
      setMarker(summary, 'data-reader-summary', summary.getAttribute('data-reader-summary') || 'include');
      if (!summary.hasAttribute('data-reader-include')) setMarker(summary, 'data-reader-include', 'summary');
      if (!summary.hasAttribute('data-search-policy')) setMarker(summary, 'data-search-policy', 'include');
      if (!summary.hasAttribute('data-speakable-policy')) setMarker(summary, 'data-speakable-policy', 'include');
    });

    root.querySelectorAll('h1,h2,h3,h4').forEach((heading, index) => {
      const id = heading.id || `reader-section-${index + 1}`;
      setMarker(heading, 'data-reader-section', id);
      setMarker(heading, 'data-reader-section-label', normalizeText(heading.textContent));
    });

    root.querySelectorAll(NOTE_SELECTOR).forEach((note) => {
      setMarker(note, 'data-reader-note-policy', 'exclude');
      if (!note.hasAttribute('data-reader-include')) setMarker(note, 'data-reader-exclude', 'note');
      setMarker(note, 'data-no-speech', '');
    });
    root.querySelectorAll('[data-reader-exclude],[data-speakable-policy="exclude"]').forEach((node) => {
      setMarker(node, 'data-no-speech', '');
    });
    return root;
  }

  function synchronizeSpeakableJsonLd() {
    // No reader root — no projection authority on this page; the authored
    // schema is left exactly as published.
    const root = readerRoot(document);
    if (!root) return 0;
    const effective = effectiveSpeakableSelectors(document);
    let updated = 0;
    document.querySelectorAll('script[type="application/ld+json"]').forEach((script) => {
      let payload;
      try { payload = JSON.parse(script.textContent || 'null'); } catch { return; }
      let changed = false;
      const visit = (value) => {
        if (!value || typeof value !== 'object') return;
        if (value.speakable && typeof value.speakable === 'object') {
          if (!effective.length) {
            delete value.speakable;
            changed = true;
            return;
          }
          const current = value.speakable.cssSelector;
          const normalized = (Array.isArray(current) ? current : [current])
            .filter((item) => typeof item === 'string' && item.trim());
          // Preserve the authored list whenever it already equals the
          // validated effective list; never substitute the global defaults
          // for a route-specific list that resolves in scope.
          if (JSON.stringify(normalized) !== JSON.stringify(effective)) {
            value.speakable.cssSelector = [...effective];
            changed = true;
          }
        }
        Object.values(value).forEach(visit);
      };
      visit(payload);
      if (changed) {
        script.textContent = JSON.stringify(payload);
        updated += 1;
      }
    });
    return updated;
  }

  function ledger(scope = document) {
    const root = readerRoot(scope);
    if (!root) return { version: VERSION, root: false, tts: 0, speakable: 0, print: 0, searchChars: 0, sections: 0 };
    return {
      version: VERSION,
      root: true,
      tts: getTtsSegments(root).length,
      speakable: getSpeakableNodes(root).length,
      print: getPrintNodes(root).length,
      searchChars: getSearchText(root).length,
      sections: root.querySelectorAll('[data-reader-section]').length,
      summary: root.querySelectorAll('[data-reader-summary="include"]').length,
    };
  }

  function isProjectableElement(element) {
    if (!(element instanceof Element)) return false;
    if (element.matches(NON_PROJECTABLE_UI_SELECTOR) || element.closest(NON_PROJECTABLE_UI_SELECTOR)) return false;
    return element.matches(PROJECTABLE_ADDITION_SELECTOR);
  }

  function hasProjectableAddition(mutation) {
    if (mutation.type !== 'childList') return false;
    return Array.from(mutation.addedNodes).some((node) => {
      if (!(node instanceof Element) && !(node instanceof DocumentFragment)) return false;
      if (node instanceof Element && node.matches?.(PROJECTABLE_ADDITION_SELECTOR) && isProjectableElement(node)) return true;
      return Array.from(node.querySelectorAll?.(PROJECTABLE_ADDITION_SELECTOR) || []).some(isProjectableElement);
    });
  }

  function observe(root) {
    if (!root) return;
    if (!observer) {
      observer = new MutationObserver((mutations) => {
        if (!mutations.some(hasProjectableAddition)) return;
        queueRefresh('semantic-mutation');
      });
    }
    if (observedRoot === root) return;
    observer.disconnect();
    observedRoot = root;
    observer.observe(root, { childList: true, subtree: true });
  }

  function disconnectObserver() {
    if (observer) observer.disconnect();
    observedRoot = null;
  }

  function refresh(scope = document, reason = 'manual') {
    refreshQueued = false;
    queuedReason = null;
    const resolvedRoot = readerRoot(scope);
    const root = markPolicy(resolvedRoot);
    if (root) {
      initializedRoot = root;
      observe(root);
    } else {
      initializedRoot = null;
      disconnectObserver();
    }
    const jsonLdUpdates = synchronizeSpeakableJsonLd();
    const report = { ...ledger(root || scope), jsonLdUpdates, reason };
    document.documentElement.setAttribute('data-gb-reader-projection-ready', String(VERSION));
    try { window.dispatchEvent(new CustomEvent('gb:reader-projection-ready', { detail: report })); } catch {}
    return report;
  }

  function queueRefresh(reason = 'semantic-mutation') {
    if (reason instanceof Event) reason = reason.type;
    if (!queuedReason) queuedReason = String(reason || 'semantic-mutation');
    if (refreshQueued) return;
    refreshQueued = true;
    queueMicrotask(() => requestAnimationFrame(() => {
      const nextReason = queuedReason || 'semantic-mutation';
      queuedReason = null;
      refresh(document, nextReason);
    }));
  }

  function init(reason = 'init', force = false) {
    const root = readerRoot(document);
    if (!force && root && initializedRoot === root) return ledger(root);
    if (!force && !root && initializedRoot === null && document.documentElement.hasAttribute('data-gb-reader-projection-ready')) {
      return ledger(document);
    }
    return refresh(root || document, reason);
  }

  document.addEventListener('click', (event) => {
    if (event.target instanceof Element && event.target.closest('[data-fc-action="play"]')) refresh(document, 'play');
  }, true);
  document.addEventListener('gb:quiz-rendered', queueRefresh);
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => init('dom-content-loaded'), { once: true });
  } else init('module-ready');
  document.addEventListener('astro:page-load', () => init('astro-page-load'));
  window.addEventListener('pageshow', (event) => init(event.persisted ? 'pageshow-persisted' : 'pageshow', event.persisted));

  window.GBReaderProjection = Object.freeze({
    version: VERSION,
    policy: Object.freeze({
      rootSelector: ROOT_SELECTOR,
      blockSelector: BLOCK_SELECTOR,
      excludeSelector: EXCLUDE_SELECTOR,
      inlineStripSelector: INLINE_STRIP_SELECTOR,
      speakableSelectors: SPEAKABLE_SELECTORS,
    }),
    refresh,
    getRoot: readerRoot,
    getTtsSegments,
    getSpeakableSelectors: () => [...SPEAKABLE_SELECTORS],
    getEffectiveSpeakableSelectors: (scope = document) => effectiveSpeakableSelectors(scope),
    getSpeakableNodes,
    getSearchText,
    getPrintNodes,
    getCurrentSection,
    getLedger: ledger,
  });
})();
