#!/usr/bin/env node
// Run on a local static build. Pass reader routes in editorial order, optionally
// prefixed by --landing=/book/. This is a diagnostic, never publication approval.
import { createHash } from 'node:crypto';
import { readFileSync, realpathSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse } from 'parse5';
import desktop from './lib/reader-desktop-delivery.js';

// Compare the build to the checkout being reviewed. Route admission belongs
// to reader-desktop-contract.js, this diagnostic never registers a route.
const { files } = JSON.parse(readFileSync(new URL('../research/reader-w57-pilot/MANIFEST.json', import.meta.url)));
const styles = files.filter(a => a.name.endsWith('.css'));
const scripts = files.filter(a => a.name.endsWith('.js'));

const attr = (node, key) => node?.attrs?.find(a => a.name === key)?.value;
const classes = node => (attr(node, 'class') ?? '').split(/\s+/);
const tidy = s => s.normalize('NFC').replace(/\s+/gu, ' ').trim();
const hash = data => createHash('sha256').update(data).digest('hex');
const excluded = new Set(['nav', 'aside', 'header', 'footer', 'table', 'figure', 'blockquote',
  'button', 'script', 'style', 'template', 'pre', 'sup', 'form', 'dialog']);

function* walk(node) {
  yield node;
  for (const child of node.childNodes ?? []) yield* walk(child);
}

function ignored(node) {
  return excluded.has(node.tagName) || attr(node, 'hidden') !== undefined ||
    attr(node, 'aria-hidden') === 'true' || ['doc-noteref', 'doc-endnotes'].includes(attr(node, 'role')) ||
    attr(node, 'data-reader-exclude') !== undefined ||
    classes(node).some(c => /^(?:quiz|footnotes|sources|article-quiz|author-card|article-summary)(?:$|__|-)/.test(c));
}

function prose(root) {
  const blocks = [];
  function visit(node, inParagraph = false) {
    if (ignored(node)) return;
    if (node.tagName === 'p') blocks.push('');
    if (inParagraph && node.nodeName === '#text') blocks[blocks.length - 1] += node.value;
    for (const child of node.childNodes ?? []) visit(child, inParagraph || node.tagName === 'p');
  }
  visit(root);
  return blocks.map(tidy).filter(Boolean);
}

function localFile(root, url) {
  if (url.origin !== 'https://edition.invalid') throw Error('expected local file: ' + url);
  const name = decodeURIComponent(url.pathname);
  const file = realpathSync(resolve(root, '.' + name, ...(name.endsWith('/') ? ['index.html'] : [])));
  if (!file.startsWith(root + sep)) throw Error('outside build: ' + name);
  return readFileSync(file);
}

function raster(data) {
  return data.subarray(0, 3).equals(Buffer.from([255, 216, 255])) ||
    data.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) ||
    (data.toString('latin1', 0, 4) === 'RIFF' && data.toString('latin1', 8, 12) === 'WEBP') ||
    /^ftypavi[fs]$/.test(data.toString('latin1', 4, 12));
}

function checkHead(nodes, plan) {
  const links = nodes.filter(n => attr(n, 'data-gb-reader-desktop-css') !== undefined);
  const loaders = nodes.filter(n => attr(n, 'data-gb-reader-desktop-bootstrap') !== undefined);
  const valid = links.length === plan.links.length && links.every((link, i) =>
    link.parentNode?.tagName === 'head' && link.tagName === 'link' && attr(link, 'rel') === 'stylesheet' &&
    attr(link, 'href') === plan.links[i].href && attr(link, 'media') === plan.links[i].media);
  if (!valid) return 'missing, reordered or different Reader styles';
  const [loader] = loaders;
  if (loaders.length !== 1 || loader.parentNode?.tagName !== 'head' || loader.tagName !== 'script' ||
      attr(loader, 'src') !== plan.bootstrap.href || nodes.indexOf(loader) < nodes.indexOf(links.at(-1)))
    return 'missing, duplicate or different Reader bootstrap';
  return '';
}

export function review(dir, routes) {
  const root = realpathSync(dir);
  const images = new Map(), texts = new Map(), rows = [], errors = [];
  if (!routes.some(r => !r.startsWith('--landing='))) throw Error('reader routes required');
  const pages = routes.filter(r => !r.startsWith('--landing='));
  const delivery = desktop.createDesktopDelivery({ routes: pages, styles, scripts });
  const expected = [...files, { name: 'bootstrap.js', sha256: delivery.headFor(pages[0]).bootstrap.sha256 }];
  for (const asset of expected) {
    const path = desktop.PREFIX + asset.name;
    try {
      if (hash(localFile(root, new URL(path, 'https://edition.invalid'))) !== asset.sha256)
        errors.push(path + ': Reader file differs from checkout');
    } catch { errors.push(path + ': missing or unreadable Reader file'); }
  }
  for (const arg of routes) {
    const landing = arg.startsWith('--landing=');
    const route = landing ? arg.slice('--landing='.length) : arg;
    const row = { route, characters: null, theme: '', cover: '' };
    rows.push(row);
    const fail = msg => errors.push(route + ': ' + msg);
    try {
      if (!/^\/(?!\/)/.test(route)) throw Error('expected /route/ or /route/index.html');
      const url = new URL(route, 'https://edition.invalid');
      const nodes = [...walk(parse(localFile(root, url).toString('utf8')))];
      const engines = nodes.filter(n => attr(n, 'data-reader-engine') === 'series');
      const [engine] = engines;
      const body = nodes.find(n => n.tagName === 'body');
      row.theme = attr(engine, 'data-series-theme') ?? attr(body, 'data-series-theme') ?? '';
      if (!landing) {
        const message = checkHead(nodes, delivery.headFor(route));
        if (message) fail(message);
        const series = pages.length > 1 || routes.length > pages.length || engine || attr(body, 'data-reader-chrome') === 'series' || attr(body, 'data-gbs2-series');
        if (series && engines.length !== 1) fail('expected one series reader');
        if (engine && attr(engine, 'data-series-theme') !== attr(body, 'data-series-theme'))
          fail('series theme differs on body and reader');
        if (series && !row.theme.trim())
          fail('missing series theme');
        const articles = nodes.filter(n => n.tagName === 'article');
        const article = nodes.find(n => attr(n, 'id') === 'article-content') ??
          nodes.find(n => classes(n).includes('article-body')) ?? (articles.length === 1 && articles[0]);
        if (!article) fail('cannot identify article body');
        else {
          const paragraphs = prose(article);
          const text = paragraphs.join(' ');
          row.characters = [...text].length;
          if (!text) fail('no prose');
          if (paragraphs.some(p => /^(?:TODO\b|TBD\b|Lorem ipsum\b|заглушка|текст (?:будет|готовится)|материал готовится|дописать)(?:[\s.:…!]|$)/iu.test(p)))
            fail('possible placeholder');
          const digest = hash(text);
          if (text && texts.has(digest)) fail('identical prose to ' + texts.get(digest));
          else texts.set(digest, route);
        }
      }
      const marked = nodes.filter(n => attr(n, 'data-reader-cover-fit') !== undefined);
      const heroes = marked.length ? marked : nodes.filter(n => (landing || n !== body) &&
        classes(n).some(c => /^(?:[\w-]+-)?(?:hero|cover)$/.test(c) && !c.includes('current-cover')));
      const candidates = new Set(heroes.flatMap(h => [...walk(h)].filter(n => n.tagName === 'img')));
      if (candidates.size !== 1) throw Error('expected one identifiable cover image, found ' + candidates.size);
      const [img] = candidates;
      row.cover = attr(img, 'src') ?? '';
      if (!attr(img, 'alt')?.trim()) fail('missing informative cover alt');
      if (!row.cover.trim()) throw Error('missing cover src');
      const data = localFile(root, new URL(row.cover, url));
      if (!raster(data)) fail('cover must be a raster image (check file signature)');
      const digest = hash(data);
      if (images.has(digest)) fail('identical cover bytes to ' + images.get(digest));
      else images.set(digest, route);
    } catch (e) {
      fail(e.message);
    }
  }
  return { rows, errors };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , dir, ...routes] = process.argv;
  if (!dir || !routes.some(r => !r.startsWith('--landing='))) {
    console.error('Usage: node scripts/editorial-edition-review.mjs dist [--landing=/book/] /book/01/ ...');
    process.exitCode = 2;
  } else {
    const { rows, errors } = review(dir, routes);
    console.table(rows);
    for (const message of errors) console.error(message);
    console.log(rows.length + ' pages, ' + errors.length + ' findings. Manual editorial and visual review required.');
    if (errors.length) process.exitCode = 1;
  }
}
