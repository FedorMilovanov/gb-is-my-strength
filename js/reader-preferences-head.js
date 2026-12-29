/* GB Reader Preferences — synchronous first-paint bootstrap. */
/* The measure token is part of the shared first-paint contract and is regression-tested before hydration. */
(function (w, d) {
  'use strict';
  if (!w || !d || !d.documentElement) return;
  var root = d.documentElement;
  var KEY = 'gb:reader-preferences:v1';
  var themes = ['light', 'dark', 'sepia'];
  var lines = ['compact', 'normal', 'relaxed'];
  var measures = ['narrow', 'normal', 'wide'];
  var fontFamilies = ['lora', 'cormorant'];
  var lineValues = { compact: '1.45', normal: '1.6', relaxed: '1.85' };

  function get(key) {
    try { return w.localStorage && w.localStorage.getItem(key); }
    catch (_) { return null; }
  }
  function one(value, list, fallback) { return list.indexOf(value) !== -1 ? value : fallback; }
  function systemTheme() {
    try { return w.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'; }
    catch (_) { return 'light'; }
  }
  function font(value) {
    var parsed = Number(value);
    if (!Number.isFinite(parsed)) parsed = 1;
    parsed = Math.min(1.25, Math.max(.85, parsed));
    return Math.round(parsed * 20) / 20;
  }
  function legacy(keys, values, fallback) {
    for (var i = 0; i < keys.length; i += 1) {
      var value = get(keys[i]);
      if (values.indexOf(value) !== -1) return value;
    }
    return fallback;
  }

  var stored = null;
  try { stored = JSON.parse(get(KEY) || 'null'); } catch (_) {}
  var legacyTheme = legacy(
    ['gb:gill-reader-theme:v1', 'gb:hm-reader-theme:v1', 'theme'],
    themes,
    systemTheme()
  );
  var state = stored && typeof stored === 'object' ? stored : {
    theme: legacyTheme,
    fontScale: get('gb:font-scale') || 1,
    fontFamily: 'lora',
    lineHeight: legacy(['gb:gill-line-height:v1', 'gb:hm-line-height:v1'], lines, 'normal'),
    measure: legacy(['gb:gill-measure:v1', 'gb:hm-measure:v1'], measures, 'normal'),
    textMode: get('gb:reader-text-mode:v1') || 'rich',
    motion: get('gb:reader-motion:v1') || 'system'
  };

  state = {
    version: 1,
    theme: one(state.theme, themes, legacyTheme),
    fontScale: font(state.fontScale),
    fontFamily: one(state.fontFamily, fontFamilies, 'lora'),
    lineHeight: one(state.lineHeight, lines, 'normal'),
    measure: one(state.measure, measures, 'normal'),
    textMode: state.textMode === 'plain' ? 'plain' : 'rich',
    motion: state.motion === 'reduced' ? 'reduced' : 'system'
  };

  root.setAttribute('data-reader-theme', state.theme);
  root.setAttribute('data-reader-text-mode', state.textMode);
  root.setAttribute('data-reader-motion', state.motion);
  root.setAttribute('data-reader-measure', state.measure);
  root.setAttribute('data-reader-font-family', state.fontFamily);
  root.classList.toggle('dark', state.theme === 'dark');
  root.style.setProperty('--gb-reader-font-scale', String(state.fontScale));
  root.style.setProperty('--gb-reader-line-height', lineValues[state.lineHeight]);
  root.style.setProperty('--gb-reader-theme-ready', '1');
  w.__GB_READER_PREFS_BOOTSTRAP__ = state;

  // Site-wide first-paint guard for exactly titled "Коротко" cards.
  // The deferred reader-preferences runtime normally folds them at
  // DOMContentLoaded; under a slow connection their entire body used to
  // flash visibly for hundreds of milliseconds. Observe the parser before
  // first paint, mark ONLY matching cards, and let the shared runtime own
  // final disclosure. No JavaScript => no marker => the full content remains.
  // If the deferred script fails, unhide on DOMContentLoaded (fails open).
  if (!w.__gbSummaryFirstPaintGuard && w.MutationObserver) {
    w.__gbSummaryFirstPaintGuard = true;
    var pending = [];
    function markSummary(card) {
      if (!card || card.dataset.gbSummaryOwner === '1' ||
          card.dataset.gbSummaryPending === '1') return;
      var heading = card.querySelector(':scope > .summary-card__head');
      var body = card.querySelector(':scope > .summary-card__body');
      if (!heading || !body || !['коротко', 'краткое содержание'].includes(heading.textContent.trim().toLocaleLowerCase('ru'))) return;
      card.dataset.gbSummaryPending = '1';
      pending.push(card);
    }
    function scanNode(node, checkDescendants) {
      if (!node || node.nodeType !== 1) return;
      var card = node.matches('.summary-card') ? node : node.closest('.summary-card');
      if (card) markSummary(card);
      if (checkDescendants && node.querySelectorAll) {
        var nested = node.querySelectorAll('.summary-card');
        for (var i = 0; i < nested.length; i++) markSummary(nested[i]);
      }
    }
    var observer = new w.MutationObserver(function (records) {
      for (var i = 0; i < records.length; i++) {
        scanNode(records[i].target, false);
        var added = records[i].addedNodes;
        for (var j = 0; j < added.length; j++) scanNode(added[j], true);
      }
    });
    observer.observe(root, { childList: true, subtree: true });
    d.addEventListener('DOMContentLoaded', function () {
      observer.disconnect();
      for (var i = 0; i < pending.length; i++)
        if (pending[i].dataset.gbSummaryOwner !== '1') delete pending[i].dataset.gbSummaryPending;
    }, { once: true });
  }
})(window, document);

/**
 * GB Print Pagination v1
 *
 * Shared semantic pagination for every reader surface. The runtime classifies
 * components by role and measured paper height; it never keys behaviour to a
 * route, article title or author. Small modules remain atomic, oversized
 * modules retain safe internal break points, headings/labels stay with the
 * following block, and compact closing marks are grouped with the preceding
 * semantic module in a reversible print-only wrapper.
 */
(function () {
  'use strict';

  if (window.GBPrintPagination && window.GBPrintPagination.version === 1) return;

  var VERSION = 1;
  var GENERATED = 'data-gb-print-generated';
  var ROOT_SELECTORS = [
    '[data-reader-range]',
    '[data-reader-root] article.article-body',
    '[data-gill-v16] article.article-body',
    'article.article-body[data-pagefind-body]',
    'article.article-body',
    'article[data-pagefind-body]',
    '#main-content article',
    'main article',
    'article'
  ];
  // GB_PRINT_REVERSIBLE_CARD_ROOTS_V1
  var CANDIDATE_SELECTOR = [
    '[data-print-keep]',
    'table',
    'figure',
    'blockquote',
    'pre',
    'details',
    '.table-scroll',
    '.timeline-entry',
    '.timeline-card',
    '.biography-timeline',
    '.chronology-item',
    '.milestone',
    '.event-item',
    '.history-item',
    '.manuscript-quote',
    '.flip-card',
    '.heart-flip-card',
    '.error-flip-card',
    '.ancient-epigraph',
    '.note-box',
    '.info-box',
    '.warn-box',
    '.quote-box',
    '.summary-card',
    '.callout',
    '.fact-card',
    '.source-card',
    '.context-links > a[href]',
    '.context-links > .gill-linked-card',
    '.series-card',
    '.author-card',
    '.original-author-card',
    '.gb-accuracy-block',
    '.gbs2-timeline',
    '.series-map',
    '.series-roadmap',
    '.series-overview',
    '.overview-grid',
    '.diagram',
    '.diagram-card',
    '.article-end-block',
    '.article-end-sdg-wrap',
    '.article-end-sdg',
    '.closing-mark',
    '.devotional-tail',
    '.epilogue'
  ].join(',');
  var ROLE_CLASS_RE = /(?:^|[\s_-])(timeline|chronology|milestone|roadmap|series-map|series-overview|diagram|callout|flip-card|note-box|info-box|warn-box|quote-box|summary-card|fact-card|source-card|author-card|accuracy-block|closing-mark|devotional-tail|epilogue)(?:$|[\s_-])/i;
  var CHROME_SELECTOR = '.gbs-rail,.gbs-theme-corner,.mobile-top-bar,.mobile-bottom-bar,.toc-overlay,.gb-floater,.hrail,.gbs2-next,.gbs2-vignette,[aria-hidden="true"],[data-print-policy="exclude"],#npUniversalDemo';
  var TAIL_SELECTOR = '[data-print-tail],.article-end-block,.article-end-sdg-wrap,.article-end-sdg,.closing-mark,.devotional-tail,.epilogue,.astro-author-card,.author-card';
  var STYLE_ID = 'gb-print-pagination-contract';
  var closingGroups = [];
  var printDisclosures = new Map();
  var EDITORIAL_DISCLOSURES = 'details.shelf-about,details[data-print-disclosure="editorial"]';
  var report = null;

  // Only admitted authorial disclosures may be expanded. Preserve the
  // original attribute, including its exact value, across repeated prepare
  // calls and restore after native cancellation / media exit.
  function expandEditorialDisclosures(root) {
    if (!root) return;
    var nodes = root.querySelectorAll(EDITORIAL_DISCLOSURES);
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      if (node.closest(CHROME_SELECTOR) || node.closest('[data-print-disclosure="ui"]')) continue;
      // Named details are mutually exclusive; never mutate the group owner.
      if (node.hasAttribute('name')) continue;
      if (!printDisclosures.has(node)) printDisclosures.set(node, node.getAttribute('open'));
      if (!node.open) node.open = true;
    }
  }
  function restoreEditorialDisclosures() {
    printDisclosures.forEach(function (value, node) {
      if (value === null) node.removeAttribute('open');
      else node.setAttribute('open', value);
    });
    printDisclosures.clear();
  }

  function installStyle() {
    if (document.getElementById(STYLE_ID)) return;
    var style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = [
      '@media print {',
      '  @page { size: auto; margin: 14mm; }',
      '  html body { orphans: 3; widows: 3; }',
      '  html body [data-print-flow="atomic"],',
      '  html body .gb-print-closing-group { break-inside: avoid-page !important; page-break-inside: avoid !important; }',
      // A reversible card is never splittable: `splittable` is only applied to
      // overflowing tables, and it exists to LIFT atomicity. Cards are not
      // tables; letting it win tore a 660px face across two sheets.
      '  html body [data-print-flow="splittable"]:not(.flip-card):not(.error-flip-card):not(.heart-flip-card) { break-inside: auto !important; page-break-inside: auto !important; }',
      '  html body [data-print-keep-next] { break-after: avoid-page !important; page-break-after: avoid !important; }',
      '  html body [data-print-row] { break-inside: avoid-page !important; page-break-inside: avoid !important; }',
      // Headings must not break across pages. Measured on
      // /hard-texts/mozhno-li-doveryat-1-enohu-kanonicheskiy-audit/: the second
      // line of «Послание Еноха: человеческая вина и нравственная серьёзность»
      // started the next sheet, so a printed reader met a bare continuation line.
      // Wide rule (h1-h4), not a per-route exception: any heading that fits on a
      // page may not be sliced, and a heading taller than a page is rare enough
      // that the normal flow is still the right fallback.
      '  html body h1, html body h2, html body h3, html body h4 { break-inside: avoid-page !important; page-break-inside: avoid !important; }',
      '  html body table thead { display: table-header-group !important; }',
      '  html body table tfoot { display: table-footer-group !important; }',
      '  html body [data-print-flow="atomic"].table-scroll { overflow: visible !important; max-height: none !important; }',
      '  html body .gb-print-closing-group { display: block !important; width: auto !important; min-width: 0 !important; margin: 0 !important; padding: 0 !important; border: 0 !important; }',
      // The trailing signature reserves no air of its own. Its 3mm top padding
      // used to be charged on top of the block margin and could tip an already
      // full sheet into an extra one that carried nothing but the colophon
      // (measured on /dzhon-gill-chast-3-nasledie/: 3.9pt of room left on the
      // last text page). The colophon never opens a sheet on its own either:
      // break-before:avoid keeps it with whatever it closes, which is the whole
      // point of a signature. Pages are allowed to end a line short for that.
      '  html body [data-print-tail] { display: block !important; min-height: 0 !important; height: auto !important; margin: 3mm 0 0 !important; padding: 0 !important; break-before: avoid !important; page-break-before: avoid !important; break-after: auto !important; page-break-after: auto !important; }',
      '  html body [data-print-tail] > .article-end-sdg,',
      '  html body [data-print-tail].article-end-sdg { min-height: 0 !important; height: auto !important; margin: 0 !important; padding: 0 !important; break-before: auto !important; page-break-before: auto !important; break-after: auto !important; page-break-after: auto !important; }',
      '  /* GB_PRINT_TERMINAL_SEAL_V2_CSS */',
      '  html[data-print-terminal-root], html[data-print-terminal-root] body { min-height: 0 !important; height: auto !important; padding-bottom: 0 !important; margin-bottom: 0 !important; overflow: visible !important; break-after: auto !important; page-break-after: auto !important; }',
      '  html body [data-print-terminal-flow] { min-height: 0 !important; height: auto !important; padding-bottom: 0 !important; margin-bottom: 0 !important; overflow: visible !important; break-before: auto !important; page-break-before: auto !important; break-after: auto !important; page-break-after: auto !important; }',
      '  html[data-print-terminal-root]::before, html[data-print-terminal-root]::after, html[data-print-terminal-root] body::before, html[data-print-terminal-root] body::after, html body [data-print-terminal-flow]::before, html body [data-print-terminal-flow]::after { break-before: auto !important; page-break-before: auto !important; break-after: auto !important; page-break-after: auto !important; }',
      '  html body [data-print-terminal-follower] { display: none !important; }',
      '  html body [data-print-flow] { box-shadow: none; }',
      '  html body article:last-child,',
      '  html body .article-body:last-child,',
      '  html body [data-reader-range]:last-child,',
      '  html body [data-print-tail]:last-child,',
      '  html body .gb-print-closing-group:last-child { break-after: auto !important; page-break-after: auto !important; }',
      '}'
    ].join('\n');
    document.head.appendChild(style);
  }

  // GB_PRINT_READER_ROOT_DOMINANCE_V1
  // The reader range is the container the print terminal seal measures. Generic
  // selectors (`main article`, `article`) also match *cards*: on the app landing
  // page the first `<article>` is one step of a four-step list, and on the
  // journal / genesis-6 / rodosloviye pages they are content cards. Sealing from
  // a card hides everything the reader still has to read after it (measured:
  // /app/ lost 3 of 4 steps, /hard-texts/genesis-6/ lost 4 245 characters).
  // A generic match may only serve as the reader range when it is the only one
  // and it actually holds the page's text.
  var AMBIGUOUS_ROOT_SELECTORS = ['#main-content article', 'main article', 'article'];

  function isDominantReaderRoot(node, selector) {
    if (AMBIGUOUS_ROOT_SELECTORS.indexOf(selector) === -1) return true;
    var matches = [];
    try { matches = document.querySelectorAll(selector); } catch (_) { return false; }
    if (matches.length !== 1) return false;
    var reference = document.querySelector('main') || document.body;
    if (!reference) return false;
    var own = String(node.textContent || '').replace(/\s+/g, ' ').trim().length;
    var page = String(reference.textContent || '').replace(/\s+/g, ' ').trim().length;
    if (!page) return false;
    return own / page >= 0.5;
  }

  function resolveRoot() {
    for (var i = 0; i < ROOT_SELECTORS.length; i++) {
      try {
        var node = document.querySelector(ROOT_SELECTORS[i]);
        if (node && isDominantReaderRoot(node, ROOT_SELECTORS[i])) return node;
      } catch (_) {}
    }
    return null;
  }

  function isVisible(node) {
    if (!node || !node.getBoundingClientRect) return false;
    if (node.closest && node.closest(CHROME_SELECTOR)) return false;
    var style;
    try { style = window.getComputedStyle(node); } catch (_) { return false; }
    if (!style || style.display === 'none' || style.visibility === 'hidden') return false;
    var rect = node.getBoundingClientRect();
    return rect.width > 8 && rect.height > 4;
  }

  function measureMm(mm) {
    var probe = document.createElement('div');
    probe.style.cssText = 'position:absolute;left:-10000px;top:0;width:1px;height:' + mm + 'mm;visibility:hidden;pointer-events:none;';
    document.body.appendChild(probe);
    var value = probe.getBoundingClientRect().height;
    probe.remove();
    return value || (mm * 96 / 25.4);
  }

  // Paper size is observable only while print media is active. Preserve the
  // existing A4 preflight when the browser does not expose a supported size.
  function resolvePaperGeometry() {
    var fallback = { heightMm: 297, contentMm: 269, source: 'a4-fallback' };
    if (!isPrintMedia()) return fallback;
    try {
      var matches = function (mm) {
        return window.matchMedia('(min-height: ' + mm + 'mm)').matches;
      };
      if (!matches(50) || matches(1000)) return fallback;
      var lo = 50, hi = 1000;
      while (hi - lo > 0.05) {
        var mid = (lo + hi) / 2;
        if (matches(mid)) lo = mid;
        else hi = mid;
      }
      // Snap the four supported physical paper heights, avoiding fractional
      // Chromium paper rounding and not interpreting arbitrary viewport sizes.
      var supported = [297, 279.4, 210, 215.9];
      for (var i = 0; i < supported.length; i++) {
        if (Math.abs(lo - supported[i]) <= 0.75) {
          return { heightMm: supported[i], contentMm: supported[i] - 28,
            source: 'print-media-14mm-css-margins' };
        }
      }
    } catch (_) {}
    return fallback;
  }

  function depth(node) {
    var value = 0;
    while (node && node.parentElement) { value += 1; node = node.parentElement; }
    return value;
  }

  function mark(node, name, value) {
    if (!node || !node.setAttribute) return;
    node.setAttribute(name, value || '1');
    node.setAttribute(GENERATED, '1');
  }

  function restoreClosingGroups() {
    for (var i = closingGroups.length - 1; i >= 0; i--) {
      var record = closingGroups[i];
      try {
        if (record.previousAnchor.parentNode) {
          record.previousAnchor.parentNode.insertBefore(record.previous, record.previousAnchor.nextSibling);
          record.previousAnchor.remove();
        }
        if (record.tailAnchor.parentNode) {
          record.tailAnchor.parentNode.insertBefore(record.tail, record.tailAnchor.nextSibling);
          record.tailAnchor.remove();
        }
        if (record.group.parentNode) record.group.remove();
      } catch (_) {}
    }
    closingGroups = [];
  }

  function clearGenerated() {
    restoreClosingGroups();
    var nodes = document.querySelectorAll('[' + GENERATED + ']');
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].removeAttribute('data-print-flow');
      nodes[i].removeAttribute('data-print-keep-next');
      nodes[i].removeAttribute('data-print-row');
      nodes[i].removeAttribute('data-print-tail');
      nodes[i].removeAttribute('data-print-closing-group');
      nodes[i].removeAttribute('data-print-terminal-flow');
      nodes[i].removeAttribute('data-print-terminal-follower');
      nodes[i].removeAttribute('data-print-terminal-root');
      nodes[i].removeAttribute(GENERATED);
    }
  }

  function closestAtomic(node) {
    return node && node.parentElement && node.parentElement.closest
      ? node.parentElement.closest('[data-print-flow="atomic"]')
      : null;
  }

  function collectCandidates(root) {
    var scope = root && root.parentElement ? root.parentElement : document;
    var nodes = [];
    try { nodes = Array.prototype.slice.call(scope.querySelectorAll(CANDIDATE_SELECTOR)); } catch (_) {}
    var classNodes = [];
    try { classNodes = Array.prototype.slice.call(scope.querySelectorAll('[class]')); } catch (_) {}
    for (var i = 0; i < classNodes.length; i++) {
      var className = typeof classNodes[i].className === 'string' ? classNodes[i].className : '';
      if (ROLE_CLASS_RE.test(className) && nodes.indexOf(classNodes[i]) < 0) nodes.push(classNodes[i]);
    }
    return nodes.filter(isVisible).sort(function (a, b) { return depth(a) - depth(b); });
  }

  function markTable(node, pageHeight, stats) {
    var wrapper = node.matches && node.matches('.table-scroll') ? node : (node.closest ? node.closest('.table-scroll') : null);
    var target = wrapper && isVisible(wrapper) ? wrapper : node;
    var rect = target.getBoundingClientRect();
    if (rect.height <= pageHeight * 0.84) {
      mark(target, 'data-print-flow', 'atomic');
      stats.atomic += 1;
    } else {
      mark(target, 'data-print-flow', 'splittable');
      var rows = target.querySelectorAll('tr');
      for (var i = 0; i < rows.length; i++) mark(rows[i], 'data-print-row', '1');
      stats.splittable += 1;
      stats.rows += rows.length;
    }
  }

  function collectOutermostTails(scope) {
    var tails = [];
    try { tails = Array.prototype.slice.call(scope.querySelectorAll(TAIL_SELECTOR)); } catch (_) {}
    return tails.filter(function (tail) {
      if (!isVisible(tail)) return false;
      var ancestor = tail.parentElement && tail.parentElement.closest ? tail.parentElement.closest(TAIL_SELECTOR) : null;
      return !ancestor;
    });
  }

  function precedes(node, reference) {
    if (!node || !reference || node === reference || node.contains(reference) || reference.contains(node)) return false;
    try { return !!(node.compareDocumentPosition(reference) & Node.DOCUMENT_POSITION_FOLLOWING); } catch (_) { return false; }
  }

  // A "keep-with-next" marker (kicker, section label, eyebrow, editorial
  // dateline) is a label, not the content it introduces. Pairing a closing tail
  // with one produced a group inside the label's own header — on the Gill atlas
  // the Soli Deo Gloria block was re-parented into <header class="atlas-head">
  // and printed above "Карта серии". Only a real flow block may be paired, and
  // it must not live inside a heading/header wrapper: re-parenting it there
  // would tear the wrapper apart.
  var LABEL_ONLY_RE = /(?:^|[\s_-])(kicker|label|eyebrow|overline|dateline)(?:$|[\s_-])/i;

  // The atlas header is itself the printable unit: <span class="atlas-kicker">
  // labels <p class="atlas-title"> and <p class="atlas-intro"> inside one
  // <header class="atlas-head">. It is a complete block, so the tail may be
  // paired with the header as a whole, but never with a piece of it.
  function isSelfContainedHeader(node) {
    return !!node && node.tagName === 'HEADER' && /(?:^|\s)atlas-head(?:\s|$)/.test(
      typeof node.className === 'string' ? node.className : ''
    );
  }

  function isPairingBlock(node) {
    if (!node || node.getAttribute('data-print-keep-next') === '1') return false;
    var style = getComputedStyle(node);
    var display = style.display;
    if (!(display === 'block' || display === 'list-item' || display === 'flow-root' ||
          display === 'flex' || display === 'grid' || display === 'table')) return false;
    if (isSelfContainedHeader(node)) return true;
    if (node.tagName === 'SPAN' || node.tagName === 'A' || node.tagName === 'LABEL' || node.tagName === 'STRONG' || node.tagName === 'B' || node.tagName === 'EM') return false;
    var className = typeof node.className === 'string' ? node.className : '';
    if (LABEL_ONLY_RE.test(className)) return false;
    if (node.closest('header,figcaption,summary,h1,h2,h3,h4,h5,h6')) return false;
    return true;
  }

  // A closing tail may only be paired with the block that DIRECTLY precedes it
  // in the document flow. createClosingGroup MOVES the tail into a new group, so
  // any content standing between the pair is silently reordered: measured before
  // this guard, /articles/novoe-serdce/ teleported Soli Deo Gloria up to the hero
  // figure, and the Gill routes re-parented it into <header class="atlas-head">
  // above "Карта серии". When anything printable separates the two, skipping the
  // group is the safe answer: the authored order already prints correctly.
  function hasContentBetween(previous, tail, scope) {
    var nodes = [];
    try { nodes = Array.prototype.slice.call((scope || document).querySelectorAll('*')); } catch (_) { return true; }
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      if (!precedes(previous, node) || !precedes(node, tail)) continue;
      // The pairing block's own content is not "between" the pair: an atlas
      // header carries its kicker, title and intro, and moving the whole
      // header keeps that order intact.
      if (node === previous || previous.contains(node)) continue;
      // Related reading is screen-visible during beforeprint but display:none in
      // @media print. It is not printable content between the feedback card and SDG.
      if (node.closest && node.closest('.related-articles')) continue;
      if (!isVisible(node)) continue;
      var text = String(node.textContent || '').replace(/\s+/g, ' ').trim();
      if (text.length > 0 || (node.matches && node.matches('img,svg,canvas,video,table,figure'))) return true;
    }
    return false;
  }

  function previousSemanticFlow(tail, scope) {
    var nodes = [];
    try { nodes = Array.prototype.slice.call(scope.querySelectorAll('[data-print-flow],[data-print-keep-next]')); } catch (_) {}
    var previous = null;
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      // `precedes` already rejects ancestors and descendants, so a label that
      // lives inside the tail's own wrapper can never be paired.
      if (!isVisible(node) || !precedes(node, tail)) continue;
      if (!isPairingBlock(node)) continue;
      previous = node;
    }
    if (previous && hasContentBetween(previous, tail, scope)) return null;
    return previous;
  }

  function createClosingGroup(previous, tail) {
    if (!previous || !tail || !previous.parentNode || !tail.parentNode) return null;
    var previousAnchor = document.createComment('gb-print-previous');
    var tailAnchor = document.createComment('gb-print-tail');
    previous.parentNode.insertBefore(previousAnchor, previous);
    tail.parentNode.insertBefore(tailAnchor, tail);

    var group = document.createElement('div');
    group.className = 'gb-print-closing-group';
    group.setAttribute('data-print-closing-group', '1');
    group.setAttribute('data-print-flow', 'atomic');
    group.setAttribute(GENERATED, '1');
    previousAnchor.parentNode.insertBefore(group, previousAnchor.nextSibling);
    group.appendChild(previous);
    group.appendChild(tail);

    closingGroups.push({
      group: group,
      previous: previous,
      tail: tail,
      previousAnchor: previousAnchor,
      tailAnchor: tailAnchor
    });
    return group;
  }

  function hasMeaningfulFollowingContent(anchor, scope) {
    var nodes = [];
    // A later visible closing div (for example SDG after the author card)
    // is meaningful even without a paragraph or section child. Otherwise
    // both tails get paired and the second group nests inside the first.
    try { nodes = Array.prototype.slice.call((scope || document).querySelectorAll('p,li,dt,dd,h1,h2,h3,h4,h5,h6,table,figure,blockquote,pre,section,article,[data-pagefind-body],' + TAIL_SELECTOR)); } catch (_) {}
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      if (!precedes(anchor, node) || !isVisible(node)) continue;
      var text = String(node.innerText || node.textContent || '').replace(/\s+/g, ' ').trim();
      if (text.length > 0) return true;
      if (node.matches && node.matches('img,svg,canvas,video,table,figure')) return true;
    }
    return false;
  }

  function isMeaningfulPrintBlock(node) {
    if (!isVisible(node)) return false;
    var text = String(node.innerText || node.textContent || '').replace(/\s+/g, ' ').trim();
    if (text.length > 0) return true;
    return !!(node.matches && node.matches('img,svg,canvas,video,table,figure'));
  }

  function findTerminalAnchor(root, scope) {
    var selector = 'p,li,dt,dd,h1,h2,h3,h4,h5,h6,table,figure,blockquote,pre,.timeline-entry,.timeline-card,.chronology-item,.milestone,.event-item,.history-item,.note-box,.info-box,.warn-box,.quote-box,.summary-card,.callout,.fact-card,.source-card,.author-card,.series-map,.series-roadmap,.series-overview,.overview-grid,.diagram,.diagram-card,.gb-accuracy-block,[data-print-tail]';
    var nodes = [];
    try { nodes = Array.prototype.slice.call((root || scope || document).querySelectorAll(selector)); } catch (_) {}
    var last = null;
    for (var i = 0; i < nodes.length; i++) {
      if (isMeaningfulPrintBlock(nodes[i])) last = nodes[i];
    }
    return last || root || null;
  }

  function markTerminalRegion(anchor, scope) {
    var result = { flow: 0, followers: 0 };
    if (!anchor) return result;
    mark(document.documentElement, 'data-print-terminal-root', '1');
    mark(document.body, 'data-print-terminal-root', '1');
    var nodes = [];
    try { nodes = Array.prototype.slice.call((scope || document).querySelectorAll('*')); } catch (_) {}
    for (var i = 0; i < nodes.length; i++) {
      if (!precedes(anchor, nodes[i])) continue;
      // GB_PRINT_POLICY_OPT_IN_WINS_V1
      // An explicit print-policy opt-in outranks the generic follower mask: the
      // publication endnotes (`.gb-note-endnotes`, `data-print-policy="include"`)
      // live after the article on purpose, and note-registry.css already declares
      // that they must stay printable. Masking them here lost the whole
      // «Примечания» section on paper (measured: /articles/kod-da-vinchi/ hid
      // 5 007 characters of endnotes, everything a reader cannot look up offline).
      if (nodes[i].closest && nodes[i].closest('[data-print-policy="include"]')) continue;
      // GB_PRINT_PUBLICATION_TRAILING_STAYS_VISIBLE_V1
      // The follower mask must only seal generic DOM chrome after the authored
      // article; publication trailing blocks are reader content on paper too.
      // The terminal closing group anchors before them (they sit between the
      // last flow node and the SDG tail), so without this skip the mask hid,
      // measured at b92a455: `.gb-accuracy-block` + `section.related-articles`
      // on 35+ routes, the /about/ epigraph `cite` «Аввакум 3:19» and its
      // `nav.breadcrumb` — a real PDF witness (2/2 Light/Dark, refresh §4 of
      // the 2026-10-29 alternative-media receipt) showed those texts absent
      // from the paper. Share/print actions, site footers, research-atlas
      // panels and scripts intentionally stay behind the mask — no print
      // preservation evidence exists for them, and printing «Поделиться
      // статьёй» buttons is noise.
      if (nodes[i].closest && nodes[i].closest(
        '[data-print-policy="include"],.gb-accuracy-block,section.related-articles,cite,nav.breadcrumb'
      )) continue;
      mark(nodes[i], 'data-print-terminal-flow', '1');
      mark(nodes[i], 'data-print-terminal-follower', '1');
      result.flow += 1;
      result.followers += 1;
    }
    var terminal = anchor.parentElement;
    while (terminal && terminal !== document.body && terminal !== document.documentElement) {
      mark(terminal, 'data-print-terminal-flow', '1');
      result.flow += 1;
      terminal = terminal.parentElement;
    }
    return result;
  }

  function classifyCandidates(root, pageHeight, printing) {
    var candidates = collectCandidates(root);
    var stats = { candidates: candidates.length, atomic: 0, splittable: 0, rows: 0, keepNext: 0, tailPairs: 0, closingGroups: 0, terminalFlow: 0, terminalFollowers: 0, terminalAnchors: 0, nonTerminalTails: 0, tails: 0 };
    var atomicLimit = pageHeight * 0.84;

    for (var i = 0; i < candidates.length; i++) {
      var node = candidates[i];
      if (closestAtomic(node)) continue;
      if (node.matches && node.matches(EDITORIAL_DISCLOSURES) && node.querySelector('table')) {
        mark(node, 'data-print-flow', 'splittable');
        stats.splittable += 1;
        continue;
      }
      var table = node.matches && node.matches('table,.table-scroll');
      if (table) {
        markTable(node, pageHeight, stats);
        continue;
      }
      var rect = node.getBoundingClientRect();
      if (rect.height <= atomicLimit || node.hasAttribute('data-print-keep')) {
        mark(node, 'data-print-flow', 'atomic');
        stats.atomic += 1;
      } else {
        mark(node, 'data-print-flow', 'splittable');
        stats.splittable += 1;
        var entries = node.querySelectorAll('.timeline-entry,.timeline-card,.chronology-item,.milestone,.event-item,.history-item');
        for (var e = 0; e < entries.length; e++) {
          if (isVisible(entries[e]) && entries[e].getBoundingClientRect().height <= atomicLimit) {
            mark(entries[e], 'data-print-flow', 'atomic');
            stats.atomic += 1;
          }
        }
      }
    }

    var keepers = root.querySelectorAll('h1,h2,h3,h4,h5,h6,details.shelf-about > summary,details[data-print-disclosure="editorial"] > summary,.section-label,.eyebrow,.overline,.editorial-dateline,[class*="__kicker"],[class*="-kicker"],[class*="__label"]');
    for (var k = 0; k < keepers.length; k++) {
      var keeper = keepers[k];
      if (!isVisible(keeper) || closestAtomic(keeper)) continue;
      var next = keeper.nextElementSibling;
      while (next && !isVisible(next)) next = next.nextElementSibling;
      if (!next) continue;
      mark(keeper, 'data-print-keep-next', '1');
      stats.keepNext += 1;
    }

    var scope = root && root.parentElement ? root.parentElement : document;
    var tails = collectOutermostTails(scope);
    var lastTerminalTail = null;
    stats.tails = tails.length;
    for (var t = 0; t < tails.length; t++) {
      var tail = tails[t];
      if (hasMeaningfulFollowingContent(tail, scope)) {
        stats.nonTerminalTails += 1;
        continue;
      }
      mark(tail, 'data-print-flow', 'atomic');
      mark(tail, 'data-print-tail', '1');
      lastTerminalTail = tail;
      var previous = previousSemanticFlow(tail, scope);
      if (!previous) continue;
      var combined = previous.getBoundingClientRect().height + tail.getBoundingClientRect().height + measureMm(8);
      if (printing && combined <= pageHeight * 0.94) {
        var group = createClosingGroup(previous, tail);
        if (group) {
          stats.tailPairs += 1;
          stats.closingGroups += 1;
          stats.atomic += 1;
        }
      }
    }
    // findTerminalAnchor only searches inside `root` (article.article-body), but the
    // authored closing blocks — Soli Deo Gloria and, on some routes, the author card —
    // live in <main> AFTER that article: 87 of 87 SDG blocks sit outside <article>.
    // Without print media the closing-group branch never runs, so the fallback anchor
    // landed on the article's own last block and markTerminalRegion then hid everything
    // after it, i.e. the closing block itself. Prefer the tail already proven terminal.
    var terminalAnchor = closingGroups.length ? closingGroups[closingGroups.length - 1].group
      : (lastTerminalTail || findTerminalAnchor(root, scope));
    if (terminalAnchor) {
      var terminalRegion = markTerminalRegion(terminalAnchor, scope);
      stats.terminalFlow += terminalRegion.flow;
      stats.terminalFollowers += terminalRegion.followers;
      stats.terminalAnchors += 1;
    }
    return stats;
  }

  function prepare(event) {
    installStyle();
    clearGenerated();
    var root = resolveRoot();
    if (!root) {
      report = { version: VERSION, prepared: false, reason: 'reader root not found' };
      return report;
    }
    // A native beforeprint callback can precede the print media query.
    // Do not expand during the engine's ordinary screen preflight.
    // `prepare()` is also called without an event (reader-actions re-runs it
    // from inside beforeprint). Treat any of the three print signals as print,
    // otherwise that call silently flipped this off and dropped the closing
    // group that keeps the final inscription on the same page as its section.
    var printing = isPrintMedia() || nativePrintInProgress || !!(event && event.type === 'beforeprint');
    if (printing) expandEditorialDisclosures(root);
    var paperGeometry = resolvePaperGeometry();
    var pageHeight = measureMm(paperGeometry.contentMm);
    var stats = classifyCandidates(root, pageHeight, printing);
    report = {
      version: VERSION,
      prepared: true,
      route: location.pathname,
      pageContentHeight: Math.round(pageHeight),
      atomicLimitPx: pageHeight * 0.84,
      paperGeometry: paperGeometry,
      stats: stats
    };
    document.documentElement.setAttribute('data-gb-print-pagination', 'ready');
    return report;
  }

  function reset() {
    clearGenerated();
    restoreEditorialDisclosures();
    document.documentElement.removeAttribute('data-gb-print-pagination');
  }

  function isPrintMedia() {
    try { return window.matchMedia && window.matchMedia('print').matches; } catch (_) { return false; }
  }

  window.GBPrintPagination = {
    version: VERSION,
    prepare: prepare,
    reset: reset,
    getReport: function () { return report ? JSON.parse(JSON.stringify(report)) : null; }
  };

  // Chromium can dispatch the media change after it has counted print pages.
  // Reclassifying at that point can silently cut off the end of long PDFs.
  // A native print run is owned by beforeprint -> afterprint: beforeprint has
  // already opened disclosures and prepared, and the matchMedia('print') change
  // that Blink fires inside the same run arrives AFTER it fixed the page count.
  // Re-entering prepare() there re-measures the live layout and truncates the
  // tail (measured: antisovetov lost 728 words, gill-2 lost SOLI DEO GLORIA,
  // kod lost its closing ©). So the media change is only honoured for
  // emulated/CSS-driven print, never while a native run is in progress.
  var nativePrintInProgress = false;
  window.addEventListener('beforeprint', function (event) {
    nativePrintInProgress = true;
    prepare(event);
  });
  window.addEventListener('afterprint', function () {
    reset();
    nativePrintInProgress = false;
  });
  try {
    var media = window.matchMedia('print');
    var onChange = function (event) {
      if (nativePrintInProgress) return;
      if (event.matches) prepare(); else reset();
    };
    if (media.addEventListener) media.addEventListener('change', onChange);
    else if (media.addListener) media.addListener(onChange);
  } catch (_) {}

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { if (isPrintMedia()) prepare(); }, { once: true });
  } else if (isPrintMedia()) prepare();

})();
