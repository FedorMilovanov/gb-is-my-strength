#!/usr/bin/env node
// Companion to article:qa. Inventory and review coverage only, never a truth score.
// No networking, no execution of document code. See docs/ARTICLE-DEPTH-REVIEW.md.
import { createHash } from 'node:crypto';
import { readFileSync, realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parse } from 'parse5';

const normalized = s => s.replace(/\s+/gu, ' ').trim();
const attr = (n, key) => n.attrs?.find(x => x.name === key)?.value;
const ignored = new Set(['nav', 'script', 'style', 'template', 'noscript']);
const heading = /^h[1-6]$/;
const block = /^(p|li|dt|dd|tr|caption|figcaption|blockquote|aside|summary|details|section|div|footer|header|ul|ol|table|figure|dl|pre|address)$/;
const hash = data => createHash('sha256').update(data).digest('hex');
const present = v => typeof v === 'string' && v.trim().length > 0;
const children = n => n.childNodes || [];

function roots(n, result = []) {
  if (ignored.has(n.tagName)) return result;
  if (n.tagName === 'article' || attr(n, 'id') === 'article-content' ||
      (attr(n, 'class') || '').split(/\s+/).includes('article-body')) {
    result.push(n);
  } else {
    for (const c of children(n)) roots(c, result);
  }
  return result;
}

// A verse range is a lead for the reviewer, not a canonical Bible parser.
// Unnumbered quotations, shortened references and prose still belong to the unit.
const possibleVerse = /(?<![\p{L}\d])(?:[1-4]\s*)?[А-ЯЁ][а-яё]{0,20}\.?\s*\d{1,3}\s*:\s*\d{1,3}(?:\s*[-–—]\s*(?:\d{1,3}:)?\d{1,3})?(?!\d)/gu;
// Keep each continuation independent. "Ин. 6:37, 39–40; 10:28" has three uses.
// Bare numbers after a semicolon may be chapter numbers, so do not infer a verse.
const nextVerse = /^\s*(?:,\s*|;\s*(?=\d{1,3}\s*:))(?![1-4]\s*[А-ЯЁ][а-яё]*\.?\s*\d+\s*:)((?:\d{1,3}\s*:\s*)?\d{1,3}(?:\s*[-–—]\s*(?:\d{1,3}:)?\d{1,3})?)(?!\d)/u;
function verseLeads(text, block) {
  const found = [];
  for (const match of text.matchAll(possibleVerse)) {
    const source = match[0];
    found.push({ block, text: source });
    let offset = match.index + source.length;
    for (;;) {
      const tail = nextVerse.exec(text.slice(offset));
      if (!tail) break;
      found.push({ block, text: tail[1], follows: source });
      offset += tail[0].length;
    }
  }
  return found;
}
function visibleLabel(n) {
  if (ignored.has(n.tagName) || (attr(n, 'class') || '').split(/\s+/).includes('tooltip')) return '';
  if (n.nodeName === '#text') return n.value;
  if (n.tagName === 'br') return ' ';
  if (n.tagName === 'img') return attr(n, 'alt') || '';
  return children(n).map(visibleLabel).join('');
}


function collect(root, ordinal) {
  const units = [];
  let unit;
  let next = 0;
  function start(name, level) {
    unit = { id: ordinal + '.' + (++next), level, heading: name, blocks: [], links: [], passages: [] };
    units.push(unit);
  }
  start('', 0);
  let buffer = '';
  let links = [];
  let line;
  function flush() {
    const text = normalized(buffer);
    if (text || links.length) {
      const index = unit.blocks.push({ line, text });
      for (const link of links) unit.links.push({ block: index, ...link });
      unit.passages.push(...verseLeads(text, index));
    }
    buffer = '';
    links = [];
    line = undefined;
  }
  function visit(n) {
    const tag = n.tagName;
    if (ignored.has(tag)) return;
    if (n.nodeName === '#text') {
      if (n.value.trim()) line ??= n.sourceCodeLocation?.startLine;
      buffer += n.value;
      return;
    }
    const head = heading.test(tag);
    const boundary = head || block.test(tag);
    if (boundary) flush();
    if (head) start('', Number(tag[1]));
    if (tag === 'td' || tag === 'th' || tag === 'br') buffer += ' ';
    if (tag === 'img' && attr(n, 'alt')) buffer += ' ' + attr(n, 'alt') + ' ';
    const classes = (attr(n, 'class') || '').split(/\s+/);
    const note = classes.includes('tooltip') || classes.includes('fn-marker');
    if (note) flush();
    for (const key of ['data-ref', 'data-note-id', 'data-tip']) {
      const target = attr(n, key);
      if (target === undefined) continue;
      line ??= n.sourceCodeLocation?.startLine;
      const label = normalized(children(n).map(visibleLabel).join(''));
      links.push({ kind: key, label, href: target, line: n.sourceCodeLocation?.startLine });
    }
    if (tag === 'a') {
      line ??= n.sourceCodeLocation?.startLine;
      links.push({ label: normalized(visibleLabel(n)), href: attr(n, 'href') ?? '', line: n.sourceCodeLocation?.startLine });
    }
    for (const c of children(n)) visit(c);
    if (note) flush();
    if (boundary) {
      flush();
      if (head) unit.heading = unit.blocks.map(x => x.text).join(' ');
    }
  }
  visit(root);
  flush();
  if (!units[0].blocks.length) units.shift();
  if (!units.some(u => u.blocks.slice(u.level ? 1 : 0).some(b => b.text))) {
    throw Error('Empty article body #' + ordinal);
  }
  return { article: ordinal, anchor: attr(root, 'id') || '', units };
}

export function inventory(file, bytes) {
  const doc = parse(bytes.toString('utf8'), { sourceCodeLocationInfo: true });
  const found = roots(doc);
  if (!found.length) throw Error('No article body in ' + file);
  const articles = found.map((r, i) => collect(r, i + 1));
  return { file, sha256: hash(bytes), articles };
}

export function checklist(pages) {
  if (!pages.length || new Set(pages.map(p => p.file)).size !== pages.length) {
    throw Error('Define each input file exactly once');
  }
  return { version: 2, pages: pages.map(({ file, sha256, articles }) => ({
    file, sha256,
    units: articles.flatMap(a => a.units.map(u => ({
      id: u.id, heading: u.heading, line: u.blocks[0]?.line,
      review: null,
      blocks: u.blocks.map(({ line, text }, i) => ({
        index: i + 1, line, excerpt: text.slice(0, 100), review: null,
      })),
      links: u.links.map(x => ({ ...x, review: null })),
      passages: u.passages.map(x => ({ ...x, review: null })),
    }))),
  })) };
}

// Rebuild the expected list from current HTML. Never trust a list supplied as proof of itself.
export function missing(pages, notes) {
  const problems = [];
  const expected = checklist(pages);
  if (notes?.version !== expected.version) return ['Review schema changed. Run scan again and reconcile prior notes.'];
  if (!Array.isArray(notes.pages)) return ['Invalid review file'];
  const seen = new Set();
  function requireFields(item, fields, path) {
    for (const name of fields) if (!present(item?.[name])) problems.push(path + ' missing ' + name);
  }
  function match(a, b, path, keys) {
    if (keys.some(key => a[key] !== b?.[key])) {
      problems.push(path + ' absent, reordered or changed');
      return false;
    }
    return true;
  }
  if (notes.pages.length !== expected.pages.length) problems.push('Page count changed');
  expected.pages.forEach((p, i) => {
    const current = notes.pages[i];
    if (!match(p, current, p.file, ['file', 'sha256'])) return;
    if (!Array.isArray(current.units) || p.units.length !== current.units.length) {
      problems.push(p.file + ' unit count changed');
      return;
    }
    p.units.forEach((unit, j) => {
      const path = p.file + ' ' + unit.id;
      const item = current.units[j];
      if (!match(unit, item, path, ['id', 'heading', 'line'])) return;
      function evaluate(r, path) {
        if (r?.kind === 'argument') {
          if (!['medium', 'hard'].includes(r.depth)) problems.push(path + ' missing argument depth');
          requireFields(r, ['whyDepth'], path);
          if (r.depth === 'hard') {
            requireFields(r, ['alternative', 'decisive', 'remaining', 'study'], path);
            if (r.corpus === 'limited') {
              requireFields(r, ['searched', 'gap', 'narrowed'], path);
            } else if (r.corpus !== 'extensive') problems.push(path + ' missing corpus scope');
            const works = new Set(), titles = new Set(), argumentsSeen = new Set();
            const identity = value => normalized(value.normalize('NFKC').replace(/[\u00ad\u200b\u2060\ufeff]/gu, '')).toLowerCase();
            if (Array.isArray(r.readings)) for (const item of r.readings) {
              requireFields(item, ['workId', 'position'], path);
              if (present(item?.workId) && identity(item.workId)) works.add(identity(item.workId));
              if (present(item?.work) && identity(item.work)) titles.add(identity(item.work));
              if (present(item?.argument) && identity(item.argument)) argumentsSeen.add(identity(item.argument));
            }
            if (r.corpus === 'extensive' && works.size < 10) problems.push(path + ' fewer than 10 distinct work IDs');
            if (r.corpus === 'extensive' && titles.size < 10) problems.push(path + ' fewer than 10 distinct work labels');
            if (r.corpus === 'extensive' && argumentsSeen.size === 1) problems.push(path + ' identical reading notes for all works');
          }
          requireFields(r, ['claim', 'context', 'reason', 'limit', 'objection', 'reply', 'where'], path);
          if (!Array.isArray(r.readings) || !r.readings.length) problems.push(path + ' no readings');
          else for (const reading of r.readings) requireFields(reading, ['work', 'locator', 'argument'], path);
        } else if (r?.kind === 'application' || r?.kind === 'support') {
          requireFields(r, ['purpose', 'basis', 'limit', 'where'], path);
        } else problems.push(path + ' unresolved unit');
        if (r?.kind) {
          const signature = JSON.stringify([r.kind, r.claim, r.reason, r.purpose, r.basis, r.where]);
          if (seen.has(signature)) problems.push(path + ' duplicated rationale');
          seen.add(signature);
        }
      }
      evaluate(item.review, path);
      for (const key of ['blocks', 'links', 'passages']) {
        const list = item[key];
        if (!Array.isArray(list) || list.length !== unit[key].length) {
          problems.push(path + ' ' + key + ' count changed');
          continue;
        }
        unit[key].forEach((source, k) => {
          const ref = list[k];
          const which = path + ' ' + key + ' ' + (k + 1);
          if (!match(source, ref, which, Object.keys(source).filter(k => k !== 'review'))) return;
          if (key === 'blocks') {
            if (ref.review === 'unit') return;
            if (Array.isArray(ref.review) && ref.review.length) {
              ref.review.forEach((r, index) => evaluate(r, which + '.' + (index + 1)));
            } else evaluate(ref.review, which);
            return;
          }
          if (key === 'links' && !present(source.href)) problems.push(which + ' empty target');
          requireFields(ref?.review, ['locator', 'use'], which);
          if (key === 'passages') {
            const depth = ref.review?.depth;
            if (!['direct', 'medium', 'hard', 'false-positive'].includes(depth)) {
              problems.push(which + ' missing passage depth');
            } else if (depth === 'medium' || depth === 'hard') {
              // Explicit block assessments supersede the section default.
              const block = item.blocks?.[source.block - 1]?.review;
              const resolved = block === 'unit' ? item.review : block;
              const candidates = Array.isArray(resolved) ? resolved : [resolved];
              if (!candidates.some(r => r?.kind === 'argument' &&
                  (r.depth === depth || r.depth === 'hard') &&
                  present(r.where) && r.where === ref.review?.argumentWhere)) {
                problems.push(which + ' no matching argument in block');
              }
            }
          }
        });
      }
    });
  });
  return problems;
}

export function run([mode, ...args]) {
  if (!['scan', 'check'].includes(mode) || args.length < (mode === 'check' ? 2 : 1)) {
    throw Error('Usage: node scripts/article-depth-review.mjs scan page.html [...] | check review.json page.html [...]');
  }
  const notes = mode === 'check' ? JSON.parse(readFileSync(args.shift(), 'utf8')) : null;
  if (new Set(args.map(f => realpathSync(f))).size !== args.length) throw Error('Repeated input file');
  const pages = args.map(f => inventory(f, readFileSync(f)));
  const units = pages.flatMap(p => p.articles.flatMap(a => a.units));
  console.error(pages.length + ' files, ' + units.length + ' units, ' +
    units.reduce((s, u) => s + u.links.length, 0) + ' links, ' +
    units.reduce((s, u) => s + u.passages.length, 0) + ' possible passage references.');
  if (mode === 'scan') {
    console.log(JSON.stringify(checklist(pages), null, 2));
    console.error('Unreviewed inventory. Check the original text, including references missed by the pattern.');
    return 0;
  }
  const problems = missing(pages, notes);
  for (const message of problems.slice(0, 40)) console.error(message);
  console.error(problems.length + ' review record problems. Coverage only. No editorial or publication approval.');
  return problems.length ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { process.exitCode = run(process.argv.slice(2)); }
  catch (error) { console.error(error.message); process.exitCode = 2; }
}
