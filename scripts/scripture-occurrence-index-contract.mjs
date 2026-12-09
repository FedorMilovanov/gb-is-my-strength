#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import {
  ROOT,
  OUTPUT_FILE,
  buildScriptureOccurrenceIndex,
  contextAroundVisible,
  nearestExplicitAnchor,
  projectVisibleSource,
  serializeScriptureOccurrenceIndex,
} from './build-scripture-occurrence-index.mjs';
import {
  loadBibleCorpus,
  loadBibleRegistry,
  normalizeVerseKey,
  parseBibleReference,
  parseBibleReferenceSpan,
  resolveBibleReference,
} from '../src/lib/bible-reference-core.mjs';
import { createPublicSynodalResolver } from '../src/lib/public-synodal-reference.mjs';

const require = createRequire(import.meta.url);
const { loadRouteRecords } = require('./lib/route-source-contract.js');
const { getKartyHubInventory } = require('../src/lib/karty-hub-inventory.cjs');
const SAFE_ANCHOR = /^[A-Za-zА-Яа-яЁё0-9][A-Za-zА-Яа-яЁё0-9_:.-]{0,127}$/u;
const DIST_ARGUMENT = process.argv.find((argument) => argument.startsWith('--dist='));
const DIST_ROOT = DIST_ARGUMENT ? path.resolve(ROOT, DIST_ARGUMENT.slice('--dist='.length)) : null;
const HOST_AUDIT = process.argv.includes('--audit-hosts');
const HOST_ENFORCE = process.argv.includes('--enforce-hosts');
const HOST_REPORT_ARGUMENT = process.argv.find((argument) => argument.startsWith('--host-report='));
const HOST_REPORT_PATH = HOST_REPORT_ARGUMENT ? path.resolve(ROOT, HOST_REPORT_ARGUMENT.slice('--host-report='.length)) : null;
const HOST_AUDIT_ENABLED = HOST_AUDIT || HOST_ENFORCE || Boolean(HOST_REPORT_PATH);
const errors = [];

function fail(message) {
  errors.push(message);
  if (errors.length <= 80) console.error(`SCRIPTURE OCCURRENCE CONTRACT FAILED: ${message}`);
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function normalizeRoute(value) {
  const [withoutHash] = String(value || '').split('#', 1);
  let route = withoutHash || '/';
  if (!route.startsWith('/')) route = `/${route}`;
  if (!path.posix.extname(route) && !route.endsWith('/')) route += '/';
  return route;
}

function stableSorted(values) {
  return [...values].sort((a, b) => String(a).localeCompare(String(b), 'ru'));
}

function sameArray(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function parseIndexReference(reference, registry) {
  if (reference.kind === 'chapter-range') {
    const match = String(reference.key).match(/^(\d+)–(\d+)$/);
    if (!match) return null;
    const book = registry.books[reference.bookId];
    const alias = book?.aliases?.[0];
    if (!alias) return null;
    const start = parseBibleReference(`${alias} ${match[1]}`, registry);
    const end = parseBibleReference(`${alias} ${match[2]}`, registry);
    if (!start.ok || !end.ok || start.bookId !== reference.bookId || end.bookId !== reference.bookId) return null;
    return { parsed: start, endChapter: end.chapter };
  }
  if (reference.kind === 'cross-chapter') {
    const parsed = parseBibleReferenceSpan(reference.label, registry);
    if (!parsed.ok || parsed.kind !== 'cross-chapter'
        || parsed.bookId !== reference.bookId || parsed.key !== reference.key) return null;
    return { parsed, endChapter: parsed.endChapter };
  }
  const parsed = parseBibleReference(reference.label, registry);
  if (!parsed.ok || parsed.bookId !== reference.bookId || parsed.key !== reference.key) return null;
  return { parsed, endChapter: null };
}

function decodeEntities(value) {
  const named = new Map([
    ['nbsp', ' '], ['amp', '&'], ['lt', '<'], ['gt', '>'], ['quot', '"'], ['apos', "'"],
    ['laquo', '«'], ['raquo', '»'], ['ndash', '–'], ['mdash', '—'],
  ]);
  return String(value || '')
    .replace(/&#(\d+);/g, (_m, number) => String.fromCodePoint(Number(number)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, number) => String.fromCodePoint(Number.parseInt(number, 16)))
    .replace(/&([a-z]+);/gi, (match, name) => named.get(name.toLowerCase()) ?? match);
}

function normalizeWitnessText(value) {
  return decodeEntities(value)
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[.]/g, '')
    .replace(/[‐‑‒–—−-]/g, '–')
    .replace(/\s*([:–])\s*/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function routeDistFile(route) {
  const clean = route.replace(/^\/+/, '');
  if (!clean) return path.join(DIST_ROOT, 'index.html');
  if (path.posix.extname(clean)) return path.join(DIST_ROOT, clean);
  return path.join(DIST_ROOT, clean, 'index.html');
}

function literalIdFromTag(tag) {
  let index = 1;
  while (index < tag.length && !/[\s/>]/u.test(tag[index])) index += 1;
  while (index < tag.length) {
    while (index < tag.length && /\s/u.test(tag[index])) index += 1;
    if (index >= tag.length || tag[index] === '>' || (tag[index] === '/' && tag[index + 1] === '>')) break;

    const attributeStart = index;
    const nameStart = index;
    while (index < tag.length && !/[\s=/>]/u.test(tag[index])) index += 1;
    const name = tag.slice(nameStart, index).toLowerCase();
    while (index < tag.length && /\s/u.test(tag[index])) index += 1;

    let value = null;
    if (tag[index] === '=') {
      index += 1;
      while (index < tag.length && /\s/u.test(tag[index])) index += 1;
      const quote = tag[index];
      if (quote === '"' || quote === "'") {
        index += 1;
        const valueStart = index;
        while (index < tag.length && tag[index] !== quote) index += 1;
        value = tag.slice(valueStart, index);
        if (index < tag.length) index += 1;
      } else {
        const valueStart = index;
        while (index < tag.length && !/[\s>]/u.test(tag[index])) index += 1;
        value = tag.slice(valueStart, index);
      }
    }

    if (name === 'id' && value !== null) return value;
    if (index <= attributeStart) index += 1;
  }
  return null;
}

function literalIdsInHtml(html) {
  const ids = new Set();
  const tags = String(html || '').match(/<[A-Za-z][^<>]*>/gu) || [];
  for (const tag of tags) {
    const id = literalIdFromTag(tag);
    if (id !== null) ids.add(id);
  }
  return ids;
}

function htmlHasLiteralId(html, expected) {
  return literalIdsInHtml(html).has(expected);
}

// Destination host audit (A07-O5).
// Existence of an id is not the same as a destination a reader can reach: an anchor can resolve to
// the document root, to a control, to an inline fragment, or to an accordion answer that the shipped
// CSS collapses to zero height (css/site.css: `.faq-accordion__item:not(.open) .faq-accordion__body`).
// Audit mode classifies every anchored destination by its host element; --enforce-hosts turns the
// classification into a hard failure once the index has been re-anchored.
const TEXT_SECTION_TAGS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'section']);
const HOST_KIND = {
  section: new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'section', 'figure']),
  root: new Set(['main', 'body', 'html']),
  control: new Set(['button', 'input', 'select', 'textarea']),
  inline: new Set(['span', 'p', 'li', 'figcaption', 'caption', 'strong', 'em', 'a', 'small', 'time', 'code', 'abbr', 'cite', 'q', 'b', 'i']),
};
// A destination is acceptable when fragment navigation lands on a section, or on a container that
// names itself (`aria-label` / `aria-labelledby`, i.e. a real landmark such as a titled region).
// An unnamed container has no product criterion behind it: it is a wrapper, not a section, so it is
// a defect like any other non-section host. Duplicate ids are a defect of their own: `#id`
// navigation always resolves to the FIRST element carrying that id, so a later, better-looking host
// must never mask what the reader actually reaches.
const HOST_DEFECT_KINDS = new Set([
  'document-root', 'closed-accordion-body', 'control', 'inline',
  'closed-details', 'hidden-ancestor', 'container', 'ambiguous-duplicate',
]);

function elementClass(element) {
  const attribute = (element.attrs || []).find((entry) => entry.name === 'class');
  return String(attribute?.value || '');
}

// A `<figure>` is an acceptable destination only when it names itself. Without a name it is a
// media wrapper: navigation lands on an image (or an empty frame) while the card promises
// «Переход к разделу». Owner criterion (issue #2510): name = aria-label / aria-labelledby body or
// a `<figcaption>` child — the same test the named-container rule already uses.
function figureHasName(node) {
  const labelled = (node.attrs || []).some((attribute) => (
    (attribute.name === 'aria-label' || attribute.name === 'aria-labelledby')
    && String(attribute.value || '').trim()
  ));
  if (labelled) return true;
  let found = false;
  const walk = (element) => {
    if (found) return;
    if (String(element.nodeName || '').toLowerCase() === 'figcaption') { found = true; return; }
    for (const child of element.childNodes || []) walk(child);
  };
  walk(node);
  return found;
}

function classifyDestinationHost(node, ancestors) {
  const tag = String(node.nodeName || '').toLowerCase();
  const chain = [...ancestors, node];

  const hidingAncestor = chain.find((element) => {
    const attrs = element.attrs || [];
    const tagName = String(element.nodeName || '').toLowerCase();
    if (attrs.some((attribute) => attribute.name === 'hidden' || attribute.name === 'inert')) return true;
    if (attrs.some((attribute) => attribute.name === 'aria-hidden' && attribute.value === 'true')) return true;
    return tagName === 'details' && !attrs.some((attribute) => attribute.name === 'open');
  });
  if (hidingAncestor) {
    const tagName = String(hidingAncestor.nodeName || '').toLowerCase();
    return tagName === 'details'
      ? { tag, kind: 'closed-details', reason: 'anchor sits inside a closed <details>' }
      : { tag, kind: 'hidden-ancestor', reason: 'anchor sits inside hidden/inert content' };
  }

  const faqBodyIndex = chain.findIndex((element) => /(?:^|\s)faq-accordion__body(?:\s|$)/u.test(elementClass(element)));
  if (faqBodyIndex >= 0) {
    const item = [...chain.slice(0, faqBodyIndex)]
      .reverse()
      .find((element) => /(?:^|\s)faq-accordion__item(?:\s|$)/u.test(elementClass(element)));
    const open = item ? /(?:^|\s)(?:is-open|open)(?:\s|$)/u.test(elementClass(item)) : false;
    if (!open) {
      return { tag, kind: 'closed-accordion-body', reason: 'anchor sits in a collapsed accordion answer (zero height, inert)' };
    }
  }

  if (HOST_KIND.root.has(tag)) return { tag, kind: 'document-root', reason: 'anchor resolves to the page root, not a section' };
  if (HOST_KIND.control.has(tag)) return { tag, kind: 'control', reason: 'anchor resolves to an interactive control' };
  if (HOST_KIND.inline.has(tag)) return { tag, kind: 'inline', reason: 'anchor resolves to an inline fragment, not a section' };
  if (HOST_KIND.section.has(tag)) {
    if (tag === 'figure' && !figureHasName(node)) {
      return { tag, kind: 'container', reason: 'anchor resolves to an unnamed <figure> (no aria-label, aria-labelledby or <figcaption>)' };
    }
    return { tag, kind: 'section' };
  }
  const attrs = node.attrs || [];
  const named = attrs.some((attribute) => (
    (attribute.name === 'aria-label' && String(attribute.value || '').trim())
    || (attribute.name === 'aria-labelledby' && String(attribute.value || '').trim())
  ));
  if (named) return { tag, kind: 'container-named', reason: 'container names itself as a landmark' };
  return { tag, kind: 'container', reason: 'anchor resolves to an unnamed container, not a section' };
}

async function buildDestinationHostIndex(html) {
  const parse5 = await import('parse5');
  const document = parse5.parse(String(html || ''));
  // Document order matters: `#id` navigation reaches the first element with that id, so the first
  // occurrence is the host the reader actually gets, and every later duplicate makes the address
  // ambiguous even when it looks like a section.
  const first = new Map();
  const counts = new Map();
  // Section-like elements that carry an id are the only addresses a reader can land on, so they are
  // also the candidate targets when the current anchor points at a page root, an inline fragment,
  // a control, a collapsed answer or an unnamed container.
  const sections = [];
  let order = 0;
  const walk = (node, ancestors) => {
    order += 1;
    const tag = String(node.nodeName || '').toLowerCase();
    const idAttribute = (node.attrs || []).find((attribute) => attribute.name === 'id');
    if (idAttribute) {
      const id = idAttribute.value;
      const seen = counts.get(id) || 0;
      counts.set(id, seen + 1);
      if (seen === 0) first.set(id, { ...classifyDestinationHost(node, ancestors), order });
      if (HOST_KIND.section.has(tag)) sections.push({ id, tag, order });
    }
    const nextAncestors = [...ancestors, node];
    for (const child of node.childNodes || []) walk(child, nextAncestors);
  };
  walk(document, []);
  // Advisory only: re-anchoring is a product decision (data/scripture-search-index.json, #2445).
  // The rule is deliberately mechanical — an anchor on a page root suggests the first section that
  // follows it, every other defect suggests the nearest section that precedes it — so that nobody
  // mistakes the suggestion for a judgement about the content.
  const suggestFor = (host) => {
    if (host.kind === 'ambiguous-duplicate') return { rule: 'deduplicate', anchor: null, tag: null };
    // A `<figure>` is a media block, not a section: it stays an accepted *destination* (so the
    // inventory is unchanged), but it must never be the recommended destination while a real text
    // section (`h1`–`h6`, `section`) exists on the page — otherwise a mechanical re-anchor would
    // trade a page-root target for a hero image and still promise «Переход к разделу».
    const textSections = sections.filter((section) => TEXT_SECTION_TAGS.has(section.tag));
    const pool = textSections.length ? textSections : sections;
    const target = host.kind === 'document-root'
      ? pool.find((section) => section.order > host.order)
      : [...pool].reverse().find((section) => section.order < host.order)
        || pool.find((section) => section.order > host.order);
    if (!target) return { rule: 'none', anchor: null, tag: null };
    return {
      rule: host.kind === 'document-root' ? 'following-section' : 'preceding-section',
      anchor: target.id,
      tag: target.tag,
    };
  };
  const hosts = new Map();
  for (const [id, host] of first) {
    const duplicates = counts.get(id) || 1;
    hosts.set(id, duplicates > 1
      ? {
        ...host,
        kind: 'ambiguous-duplicate',
        firstKind: host.kind,
        duplicates,
        reason: `#${id} appears ${duplicates} times; navigation reaches the first host (${host.kind})`,
      }
      : host);
    if (HOST_DEFECT_KINDS.has(hosts.get(id).kind)) hosts.get(id).suggestion = suggestFor(hosts.get(id));
  }
  return hosts;
}

async function runDestinationHostOracleFixtures() {
  const fixtures = [
    // Suggestion coverage: every defect must point somewhere mechanical, or say there is nowhere.
    ['<main id="article-root"><p>Рим. 8:28</p></main>', 'article-root', 'document-root', null, null, 'none', null],
    ['<section id="chunk-a"><h2>Тема</h2></section><span id="late">Рим. 8:28</span>', 'late', 'inline', null, null, 'preceding-section', 'chunk-a'],
    ['<main id="root"><h2 id="first-section">Тема</h2><p>Рим. 8:28</p></main>', 'root', 'document-root', null, null, 'following-section', 'first-section'],
    ['<h2 id="before">Тема</h2><div id="wrapper"><p>Рим. 8:28</p></div>', 'wrapper', 'container', null, null, 'preceding-section', 'before'],
    // duplicate ids: whatever the later element looks like, navigation reaches the first one
    ['<button id="target">A+</button><h2 id="target">Тема</h2>', 'target', 'ambiguous-duplicate', 'control', 2, 'deduplicate', null],
    ['<h2 id="target">Тема</h2><button id="target">A+</button>', 'target', 'ambiguous-duplicate', 'section', 2, 'deduplicate', null],
    ['<div role="region" aria-label="Тематика" id="named-container">Рим. 8:28</div>', 'named-container', 'container-named'],
    ['<div id="plain-container">Рим. 8:28</div>', 'plain-container', 'container', null, null, 'none', null],
    ['<button id="font-inc" class="nag-fontsize-btn">A+</button>', 'font-inc', 'control'],
    ['<figure><figcaption id="caption">Рим. 8:28</figcaption></figure>', 'caption', 'inline'],
    ['<div class="faq-accordion__item"><button class="faq-accordion__q" aria-expanded="false">?</button><div class="faq-accordion__body" id="faq-a1"><div class="faq-accordion__body-inner">Рим. 8:28</div></div></div>', 'faq-a1', 'closed-accordion-body'],
    ['<div class="faq-accordion__item is-open"><div class="faq-accordion__body" id="faq-open"><div class="faq-accordion__body-inner">Рим. 8:28</div></div></div>', 'faq-open', 'container'],
    ['<h2 id="section-title">Тема</h2>', 'section-title', 'section'],
    ['<section id="chunk"><h2>Тема</h2></section>', 'chunk', 'section'],
    ['<details><summary>Скрыто</summary><p id="inside-details">Рим. 8:28</p></details>', 'inside-details', 'closed-details'],
    ['<div hidden><p id="inside-hidden">Рим. 8:28</p></div>', 'inside-hidden', 'hidden-ancestor'],
    // `figure` as a destination: allowed only when named (aria-label / aria-labelledby / figcaption).
    ['<main id="m1"><figure id="hero-named"><figcaption>Серия · Глава III</figcaption></figure><h2 id="s1">Тема</h2></main>', 'hero-named', 'section'],
    ['<main id="m2"><figure id="hero-labelled" aria-label="Карта путешествия"><img src="x"></figure><h2 id="s2">Тема</h2></main>', 'hero-labelled', 'section'],
    ['<main id="m3"><h2 id="s0">Вступление</h2><figure id="hero-bare"><img src="x"></figure><h2 id="s3">Тема</h2><p>Рим. 8:28</p></main>', 'hero-bare', 'container', null, null, 'preceding-section', 's0'],
    // …and a named figure must never be *suggested* while a text section exists.
    ['<main id="m4"><figure id="hero-skip"><figcaption>Серия</figcaption></figure><h2 id="t1">Тема</h2></main>', 'm4', 'document-root', null, null, 'following-section', 't1'],
  ];
  for (const [html, id, expected, expectedFirstKind, expectedDuplicates, expectedRule, expectedAnchor] of fixtures) {
    const hosts = await buildDestinationHostIndex(html);
    const host = hosts.get(id);
    const actual = host?.kind;
    if (actual !== expected) {
      fail(`destination host fixture: #${id} classified as ${actual}, expected ${expected}`);
      continue;
    }
    if (expectedFirstKind && host.firstKind !== expectedFirstKind) {
      fail(`destination host fixture: #${id} first host is ${host.firstKind}, expected ${expectedFirstKind}`);
    }
    if (expectedDuplicates && host.duplicates !== expectedDuplicates) {
      fail(`destination host fixture: #${id} counted ${host.duplicates} duplicates, expected ${expectedDuplicates}`);
    }
    if (expectedRule && (host.suggestion?.rule ?? 'missing') !== expectedRule) {
      fail(`destination host fixture: #${id} suggested ${host.suggestion?.rule ?? 'missing'}, expected ${expectedRule}`);
    }
    if (expectedAnchor !== undefined && (host.suggestion?.anchor ?? null) !== expectedAnchor) {
      fail(`destination host fixture: #${id} suggested target ${host.suggestion?.anchor ?? 'none'}, expected ${expectedAnchor ?? 'none'}`);
    }
  }
}

// Machine-readable inventory of every anchored destination, for the lane that will re-anchor the
// index (data/scripture-search-index.json, #2445). Sorted and timestamp-free so a diff is meaningful.
function writeDestinationHostReport(destinations) {
  const rows = [...destinations.values()]
    .map((record) => ({
      route: record.route,
      anchor: record.anchor,
      tag: record.tag,
      kind: record.kind,
      defect: HOST_DEFECT_KINDS.has(record.kind),
      occurrences: record.weight,
      ...(record.firstKind ? { firstKind: record.firstKind } : {}),
      ...(record.duplicates ? { duplicates: record.duplicates } : {}),
      reason: record.reason,
      ...(record.suggestion ? { suggestion: record.suggestion } : {}),
    }))
    .sort((left, right) => (left.route === right.route
      ? left.anchor.localeCompare(right.anchor)
      : left.route.localeCompare(right.route)));
  const defects = rows.filter((row) => row.defect);
  const byRoute = new Map();
  for (const row of defects) byRoute.set(row.route, (byRoute.get(row.route) || 0) + row.occurrences);
  const report = {
    generated_by: 'scripts/scripture-occurrence-index-contract.mjs --host-report',
    totals: {
      destinations: rows.length,
      occurrences: rows.reduce((sum, row) => sum + row.occurrences, 0),
      defect_destinations: defects.length,
      defect_occurrences: defects.reduce((sum, row) => sum + row.occurrences, 0),
      defect_routes: byRoute.size,
      defect_with_suggestion: defects.filter((row) => row.suggestion?.anchor).length,
      defect_without_suggestion: defects.filter((row) => !row.suggestion?.anchor).length,
    },
    defect_routes: [...byRoute.entries()]
      .map(([route, occurrences]) => ({ route, occurrences }))
      .sort((left, right) => right.occurrences - left.occurrences || left.route.localeCompare(right.route)),
    destinations: rows,
  };
  fs.mkdirSync(path.dirname(HOST_REPORT_PATH), { recursive: true });
  fs.writeFileSync(HOST_REPORT_PATH, `${JSON.stringify(report, null, 1)}\n`);
  console.log(`Scripture destination host report written: ${path.relative(ROOT, HOST_REPORT_PATH)} (${defects.length} defects / ${report.totals.defect_occurrences} occurrences across ${byRoute.size} routes)`);
}

function reportDestinationHostAudit(destinations) {
  const byKind = new Map();
  let totalWeight = 0;
  for (const record of destinations.values()) {
    totalWeight += record.weight;
    const bucket = byKind.get(record.kind) || { destinations: 0, weight: 0, examples: [] };
    bucket.destinations += 1;
    bucket.weight += record.weight;
    if (bucket.examples.length < 3) bucket.examples.push(`${record.route}#${record.anchor} (${record.tag})`);
    byKind.set(record.kind, bucket);
  }

  const order = ['section', 'container-named', 'container', 'ambiguous-duplicate', 'document-root', 'closed-accordion-body', 'control', 'inline', 'closed-details', 'hidden-ancestor'];
  console.log(`Scripture destination host audit (dist): ${destinations.size} anchored destinations / ${totalWeight} anchored occurrences`);
  for (const kind of order) {
    const bucket = byKind.get(kind);
    if (!bucket) continue;
    console.log(`  ${kind}: ${bucket.destinations} destinations / ${bucket.weight} occurrences — e.g. ${bucket.examples.join(', ')}`);
  }

  const defects = [...destinations.values()].filter((record) => HOST_DEFECT_KINDS.has(record.kind));
  const defectWeight = defects.reduce((sum, record) => sum + record.weight, 0);
  if (!defects.length) {
    console.log('  every anchored destination resolves to a rendered section or a self-named container');
    return;
  }
  console.log(`  not a section: ${defects.length} destinations / ${defectWeight} occurrences (${((defectWeight / totalWeight) * 100).toFixed(2)} % of anchored occurrences)`);
  for (const record of defects.slice(0, 40)) {
    console.log(`    ${record.route}#${record.anchor} <${record.tag}> ${record.kind}: ${record.reason}`);
  }
  if (defects.length > 40) console.log(`    ...and ${defects.length - 40} more`);
  if (HOST_ENFORCE) {
    fail(`destination host audit: ${defects.length} anchored destinations do not resolve to a rendered section or a self-named container (first: ${defects[0].route}#${defects[0].anchor})`);
  }
}


function contextHasSourceSyntax(value) {
  const context = String(value || '');
  return /<\/?[A-Za-z][^>]*>|\b(?:class|data-[\w-]+|aria-[\w-]+|href|src|id)\s*=\s*["'{]|!\[[^\]]*\]\(|\]\([^)]*\)|```|`|[{}]/iu.test(context);
}

function runRepresentationOracleFixtures() {
  const astro = '<section data-note-id="false-anchor"><h2 id="real-anchor">Тема</h2><p>До Рим. 8:28 после.</p></section>';
  const offset = astro.indexOf('Рим. 8:28');
  const end = offset + 'Рим. 8:28'.length;
  if (nearestExplicitAnchor(astro, offset, '.astro') !== 'real-anchor') {
    fail('producer fixture: real id attribute was not selected structurally');
  }

  const falseOnly = '<section data-note-id="false-anchor"><p>Рим. 8:28</p></section>';
  if (nearestExplicitAnchor(falseOnly, falseOnly.indexOf('Рим. 8:28'), '.astro') !== null) {
    fail('producer fixture: data-note-id was accepted as a real id attribute');
  }

  const projected = projectVisibleSource(astro, '.astro');
  const context = contextAroundVisible(projected, offset, end, '.astro');
  if (!context.includes('До Рим. 8:28 после.') || contextHasSourceSyntax(context) || context.includes('false-anchor')) {
    fail(`producer fixture: context is not visible-prose clean: ${context}`);
  }

  const mdx = '[Рим. 8:28](https://example.invalid/raw-source)\n\n![2 Кор. 5:17](https://example.invalid/image)';
  const projectedMdx = projectVisibleSource(mdx, '.mdx');
  if (!projectedMdx.includes('Рим. 8:28') || projectedMdx.includes('raw-source') || projectedMdx.includes('2 Кор. 5:17')) {
    fail('producer fixture: MDX projection did not keep visible link prose while masking non-visible destinations/image syntax');
  }

  if (htmlHasLiteralId('<div data-note-id="false-anchor"></div>', 'false-anchor')) {
    fail('independent dist fixture: data-note-id was accepted as a real id attribute');
  }
  if (!htmlHasLiteralId('<div data-note-id="false-anchor" id="real-anchor"></div>', 'real-anchor')) {
    fail('independent dist fixture: real id attribute was not recognized');
  }
}

runRepresentationOracleFixtures();

if (!fs.existsSync(OUTPUT_FILE)) {
  fail('data/scripture-search-index.json is missing');
} else {
  const source = fs.readFileSync(OUTPUT_FILE, 'utf8');
  const index = JSON.parse(source);
  const generated = buildScriptureOccurrenceIndex();
  const expected = serializeScriptureOccurrenceIndex(generated);
  if (source !== expected) fail('generated index is stale or nondeterministic');
  if ('generatedAt' in index || 'timestamp' in index) fail('volatile timestamp fields are forbidden');
  if (index.schemaVersion !== 1) fail(`unexpected schemaVersion: ${index.schemaVersion}`);
  if (index.contract !== 'SEARCH-P1-04-S1-source-owned-occurrence-index') fail('contract identifier drifted');

  const registry = loadBibleRegistry(ROOT);
  const { corpus } = loadBibleCorpus(registry, ROOT);
  const manifest = readJson(path.join(ROOT, 'data/search-manifest.json'));
  const routeData = loadRouteRecords();
  const routeRecords = new Map(routeData.records.map((record) => [record.route, record]));
  const kartyHubInventory = getKartyHubInventory(ROOT);
  const kartyHubOwners = new Map((kartyHubInventory.publishedRecords || []).map((record) => [`karty/${record.slug}/route.json`, record]));
  const manifestTitles = new Map();
  for (const item of manifest.items || []) {
    const route = normalizeRoute(item.url);
    const titles = manifestTitles.get(route) || new Set();
    titles.add(item.title);
    manifestTitles.set(route, titles);
  }

  if (!Array.isArray(index.references)) fail('references must be an array');
  const references = Array.isArray(index.references) ? index.references : [];
  // A source-facing boundary must survive the entire extraction pipeline.
  // These are actual MDX references, not artificial fixture strings.
  const teenSource = '/articles/podrostok-za-kadrom-dvoynaya-zhizn/';
  for (const [label, raw, expectedOccurrences] of [
    ['1 Иоанна 1:5–2:2', '1 Ин. 1:5–2:2', 2],
    ['1 Иоанна 1:7–2:2', '1 Ин. 1:7–2:2', 1],
  ]) {
    const reference = references.find(item => item.label === label);
    if (!reference || reference.kind !== 'cross-chapter') {
      fail('cross-chapter source reference missing or truncated: ' + label);
      continue;
    }
    const found = reference.occurrences.filter(occurrence =>
      occurrence.url === teenSource && occurrence.raw === raw);
    if (found.length !== expectedOccurrences) {
      fail('cross-chapter source provenance missing: ' + raw + ' (' + found.length + '/' + expectedOccurrences + ')');
    }
  }
  const publicSynodalResolver = createPublicSynodalResolver(
    registry, readJson(path.join(ROOT, 'data/bible/public-domain-russyn.json')),
  );
  for (const reference of references) {
    if (!publicSynodalResolver.resolve(reference.label)?.text &&
      !(reference.occurrences || []).some((o) => publicSynodalResolver.resolve(o.raw)?.text)) {
      fail(`non-canonical biblical reference indexed: ${reference.label}`);
    }
  }
  // These are legitimate phrases in their source pages, but not Scripture:
  // 1 Enoch Parables 37–71 and the "30 verses" counter on Nagornaya.
  for (const invalidId of ['pritchi:37–71', 'matfeya:30']) {
    if (references.some((reference) => reference.id === invalidId)) {
      fail(`non-biblical source phrase misclassified as Scripture: ${invalidId}`);
    }
  }
  if (references.length < 20) fail(`reference coverage unexpectedly small: ${references.length}`);
  if ((index.stats?.occurrences || 0) < 100) fail(`occurrence coverage unexpectedly small: ${index.stats?.occurrences || 0}`);
  if ((index.stats?.indexedRoutes || 0) < 20) fail(`route coverage unexpectedly small: ${index.stats?.indexedRoutes || 0}`);

  const ids = new Set();
  const occurrenceKeys = new Set();
  let occurrenceCount = 0;
  let kartyHubOccurrenceCount = 0;
  let canonicalTextCount = 0;
  const witnessedRoutes = new Map();
  const destinationHosts = new Map();

  if (HOST_AUDIT_ENABLED && !DIST_ROOT) {
    fail('--audit-hosts/--enforce-hosts/--host-report require --dist=<production-like dist root>');
  }
  // The classifier fixtures are pure (inline HTML, no dist) and they guard the oracle itself, so
  // they run on every invocation: audit mode is an extra report, not a precondition for the
  // protection. A regression in classifyDestinationHost must fail the default gate, not only the
  // opt-in one.
  await runDestinationHostOracleFixtures();

  for (const reference of references) {
    if (!reference || typeof reference !== 'object') {
      fail('reference entry must be an object');
      continue;
    }
    if (ids.has(reference.id)) fail(`duplicate reference id: ${reference.id}`);
    ids.add(reference.id);
    if (reference.id !== `${reference.bookId}:${reference.key}`) fail(`reference id/key mismatch: ${reference.id}`);
    if (!registry.books[reference.bookId]) fail(`unknown bookId: ${reference.bookId}`);
    if (normalizeVerseKey(reference.key) !== reference.key) fail(`noncanonical key: ${reference.id}`);
    const parsedIndex = parseIndexReference(reference, registry);
    if (!parsedIndex) fail(`reference label does not round-trip through canonical registry: ${reference.id}`);

    if (reference.canonicalText !== null) {
      canonicalTextCount += 1;
      if (typeof reference.canonicalText !== 'string' || !reference.canonicalText.trim()) fail(`empty canonicalText: ${reference.id}`);
      if (!reference.canonicalSource || typeof reference.canonicalSource !== 'object') fail(`missing canonicalSource: ${reference.id}`);
      if (reference.kind === 'chapter-range' || reference.kind === 'cross-chapter' || parsedIndex?.parsed?.wholeChapter) fail(`chapter reference must not invent canonicalText: ${reference.id}`);
      const record = parsedIndex ? resolveBibleReference(parsedIndex.parsed, corpus) : null;
      if (!record || record.text !== reference.canonicalText) fail(`canonicalText does not match curated corpus: ${reference.id}`);
    } else if (reference.canonicalSource !== null) {
      fail(`canonicalSource must be null when canonicalText is null: ${reference.id}`);
    }

    if (!Array.isArray(reference.occurrences) || !reference.occurrences.length) {
      fail(`reference has no occurrences: ${reference.id}`);
      continue;
    }

    for (const occurrence of reference.occurrences) {
      occurrenceCount += 1;
      const route = normalizeRoute(occurrence.url);
      const routeRecord = routeRecords.get(route);
      if (!routeRecord || routeRecord.owner?.status !== 'production-dist') fail(`occurrence route is not a published owner: ${reference.id} ${route}`);
      const allowedTitles = manifestTitles.get(route);
      if (!allowedTitles?.has(occurrence.title)) fail(`occurrence title is not manifest-owned: ${reference.id} ${route}`);
      if (!occurrence.context || typeof occurrence.context !== 'string') fail(`missing context: ${reference.id} ${route}`);
      if (!occurrence.raw || typeof occurrence.raw !== 'string') fail(`missing raw reference: ${reference.id} ${route}`);
      if (occurrence.sourceKind !== 'manifest-metadata' && contextHasSourceSyntax(occurrence.context)) {
        fail(`source syntax leaked into context: ${reference.id} ${route} ${occurrence.sourceOwner}`);
      }
      if (!Array.isArray(occurrence.topics) || !sameArray(occurrence.topics, stableSorted(new Set(occurrence.topics)))) {
        fail(`topics must be unique and sorted: ${reference.id} ${route}`);
      }
      if (occurrence.anchor !== null && !SAFE_ANCHOR.test(occurrence.anchor)) fail(`unsafe anchor: ${reference.id} ${route}#${occurrence.anchor}`);

      if (occurrence.sourceKind === 'manifest-metadata') {
        if (occurrence.sourceOwner !== 'data/search-manifest.json') fail(`manifest occurrence owner drift: ${reference.id} ${route}`);
      } else if (occurrence.sourceKind === 'karty-publication-metadata') {
        kartyHubOccurrenceCount += 1;
        if (route !== '/karty/') fail(`karty publication occurrence must belong to /karty/: ${reference.id} ${route}`);
        const owner = kartyHubOwners.get(occurrence.sourceOwner);
        if (!owner) {
          fail(`karty publication occurrence owner is not hub-published: ${reference.id} ${occurrence.sourceOwner}`);
        } else {
          const summary = String(owner.publication?.hub_summary || '');
          if (!summary.includes(occurrence.raw)) fail(`karty publication occurrence is absent from governed hub_summary: ${reference.id} ${occurrence.sourceOwner}`);
        }
        if (occurrence.anchor !== 'mapsTitle') fail(`karty publication occurrence anchor drift: ${reference.id} ${occurrence.anchor}`);
      } else {
        const sourceFiles = new Set(routeRecord?.inspection?.files || []);
        if (!sourceFiles.has(occurrence.sourceOwner)) fail(`source owner is outside route import graph: ${reference.id} ${route} ${occurrence.sourceOwner}`);
      }

      const occurrenceKey = [reference.id, route, occurrence.anchor || '', occurrence.sourceOwner, occurrence.raw, occurrence.context].join('\u0000');
      if (occurrenceKeys.has(occurrenceKey)) fail(`duplicate occurrence: ${reference.id} ${route}`);
      occurrenceKeys.add(occurrenceKey);

      if (DIST_ROOT) {
        const file = routeDistFile(route);
        if (!fs.existsSync(file)) {
          fail(`dist route missing: ${route}`);
          continue;
        }
        let witness = witnessedRoutes.get(route);
        if (!witness) {
          const html = fs.readFileSync(file, 'utf8');
          witness = { ids: literalIdsInHtml(html), text: normalizeWitnessText(html), hosts: null };
          if (HOST_AUDIT_ENABLED) witness.hosts = await buildDestinationHostIndex(html);
          witnessedRoutes.set(route, witness);
        }
        if (occurrence.anchor && !witness.ids.has(occurrence.anchor)) {
          fail(`dist anchor missing: ${reference.id} ${route}#${occurrence.anchor}`);
        }
        if (occurrence.anchor && HOST_AUDIT_ENABLED && witness.hosts) {
          const host = witness.hosts.get(occurrence.anchor);
          if (!host) {
            fail(`destination host audit: no parsed host for ${reference.id} ${route}#${occurrence.anchor}`);
          } else {
            const destinationKey = `${route}#${occurrence.anchor}`;
            const record = destinationHosts.get(destinationKey);
            if (record) {
              record.weight += 1;
            } else {
              destinationHosts.set(destinationKey, { ...host, route, anchor: occurrence.anchor, weight: 1 });
            }
          }
        }
        if (occurrence.sourceKind !== 'manifest-metadata') {
          const needle = normalizeWitnessText(occurrence.raw);
          if (needle && !witness.text.includes(needle)) fail(`source occurrence has no dist text witness: ${reference.id} ${route} raw=${occurrence.raw}`);
        }
      }
    }
  }

  if (occurrenceCount !== index.stats?.occurrences) fail(`occurrence stats mismatch: ${occurrenceCount} != ${index.stats?.occurrences}`);
  if (kartyHubOccurrenceCount !== index.stats?.kartyHubOccurrences) fail(`karty hub occurrence stats mismatch: ${kartyHubOccurrenceCount} != ${index.stats?.kartyHubOccurrences}`);
  if (references.length !== index.stats?.references) fail(`reference stats mismatch: ${references.length} != ${index.stats?.references}`);
  if (canonicalTextCount !== index.stats?.canonicalTextRecords) fail(`canonicalText stats mismatch: ${canonicalTextCount} != ${index.stats?.canonicalTextRecords}`);
  if (references.length - canonicalTextCount !== index.stats?.referencesWithoutCanonicalText) fail('missing-canonical stats mismatch');

  if (!errors.length) {
    if (HOST_AUDIT_ENABLED) reportDestinationHostAudit(destinationHosts);
    if (!errors.length && HOST_REPORT_PATH) writeDestinationHostReport(destinationHosts);
    if (!errors.length) {
      const suffix = DIST_ROOT ? `; dist witnessed ${witnessedRoutes.size} routes` : '';
      console.log(`Scripture occurrence index contract passed: ${references.length} references, ${occurrenceCount} occurrences, ${canonicalTextCount} curated text records${suffix}.`);
    }
  }
}

if (errors.length) {
  if (errors.length > 80) console.error(`...and ${errors.length - 80} more errors`);
  process.exit(1);
}