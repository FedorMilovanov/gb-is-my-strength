// From the repository root:
// node scripts/astro-cli.mjs build --config scripts/reformation/astro.config.mjs
// Serve only the printed site directory, on 127.0.0.1. Never serve the source tree.
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';
import { parse } from 'parse5';
import desktop from '../lib/reader-desktop-dist.js';

const source = fileURLToPath(new URL('./', import.meta.url));
const root = resolve(source, '../..');
// Astro resolves external dependencies from the prerender directory.
// Keep it below the project root and outside every public output.
const scratch = join(root, '.astro');
mkdirSync(scratch, { recursive: true });
const workspace = mkdtempSync(join(scratch, 'gb-reformation-'));
const output = join(workspace, 'site');

// Serve the book alone on localhost. The reader's site-wide navigation
// still points to the public site, without a Referer. Never install its
// production service worker on the preview origin.
function checkPage(file, pathname) {
  let html = readFileSync(file, 'utf8');
  const nodes = [parse(html, { sourceCodeLocationInfo: true, scriptingEnabled: false })];
  const edits = [];
  let titles = 0, engines = 0, witnesses = 0;
  const notes = new Map(), returns = new Map();
  let originals = 0;
  const record = (map, key, value) => {
    if (!key || !value || map.has(key)) throw new Error('Проверьте сноски на ' + pathname);
    map.set(key, value);
  };
  const local = new URL(pathname, 'https://gospod-bog.ru');
  const leaf = local.pathname !== '/reformation/';
  while (nodes.length) {
    const node = nodes.pop();
    if (node.childNodes) nodes.push(...node.childNodes);
    if (!node.tagName) continue;
    const attr = (name) => node.attrs.find((a) => a.name === name)?.value;
    if (node.tagName === 'h1') titles++;
    if (attr('data-reader-engine') === 'series') engines++;
    const classes = new Set(attr('class')?.split(/\s+/));
    if (classes.has('rf-sources')) witnesses++;
    if (classes.has('rf-original')) {
      if (!attr('href')?.startsWith('https://')) throw new Error('Проверьте адрес документа на ' + pathname);
      originals++;
    }
    if (classes.has('rf-marker') || classes.has('rf-return')) {
      const parent = node.parentNode?.attrs?.find((a) => a.name === 'id')?.value;
      const to = attr('href')?.match(/^#([a-z0-9-]+)$/)?.[1];
      if (classes.has('rf-marker')) record(notes, to, parent);
      else record(returns, parent, to);
    }
    if (node.tagName === 'script' && attr('src')?.split('?')[0] === '/js/sw-register.js') {
      edits.push({ ...node.sourceCodeLocation, replacement: '' });
    }
    const href = attr('href');
    if (node.tagName === 'a' && href && /^(?:\/|\.\.\/)/.test(href)) {
      const url = new URL(href, local);
      if (url.origin === local.origin && !url.pathname.startsWith('/reformation/')) {
        edits.push({ ...node.sourceCodeLocation.attrs.href, replacement: 'href="' + url.href.replaceAll('&', '&amp;') + '"' });
      }
    }
  }
  if (titles !== 1 || engines !== Number(leaf) || witnesses !== Number(leaf)) {
    throw new Error('Проверьте заголовок, оболочку и указатели к источникам на ' + pathname);
  }
  if (leaf && (!notes.size || originals !== notes.size || returns.size !== notes.size ||
      [...notes].some(([id, paragraph]) => returns.get(id) !== paragraph))) {
    throw new Error('Сноска должна возвращать к своему абзацу на ' + pathname);
  }
  for (const { startOffset, endOffset, replacement } of edits.sort((a,b) => b.startOffset - a.startOffset)) {
    html = html.slice(0, startOffset) + replacement + html.slice(endOffset);
  }
  if (html.includes('/js/sw-register.js')) throw new Error('Изолируйте просмотр от офлайн-кеша сайта.');
  writeFileSync(file, html);
}

export default defineConfig({
  srcDir: source,
  outDir: output,
  publicDir: join(workspace, 'empty'),
  cacheDir: join(workspace, 'cache'),
  output: 'static',
  trailingSlash: 'always',
  vite: {
    cacheDir: join(workspace, 'vite'),
    resolve: { alias: { '@': join(root, 'src') } },
  },
  integrations: [{
    name: 'reformation-local-proof',
    hooks: {
      'astro:config:setup': ({ command, config }) => {
        if (command !== 'build' || resolve(fileURLToPath(config.outDir)) !== output) {
          throw new Error('Возможна только отдельная локальная сборка рукописи во временный каталог.');
        }
      },
      'astro:build:done': ({ dir, pages }) => {
        const destination = fileURLToPath(dir);
        if (pages.length !== 15 || pages.some(({ pathname }) => !/^\/?reformation\/(?:[a-z0-9-]+\/)?$/.test(pathname))) {
          throw new Error('В просмотр должны войти только оглавление и 14 частей книги.');
        }
        for (const { pathname } of pages) {
          checkPage(join(destination, pathname, 'index.html'), pathname);
        }
        // The GB build normally projects these asset directories from the root.
        // Do not run its publication stage, sitemap, search or analytics here.
        for (const name of ['css', 'fonts', 'icons', 'js', 'data/glossary.json', 'data/glossary-policy.json']) {
          cpSync(join(root, name), join(destination, name), { recursive: true });
        }
        cpSync(join(source, 'plates'), join(destination, 'reformation/plates'), { recursive: true });
        // Project the unmodified desktop Reader only onto reading pages.
        // This local contract never registers routes on the public site.
        const pilot = join(root, 'research/reader-w57-pilot');
        const { files } = JSON.parse(readFileSync(join(pilot, 'MANIFEST.json'), 'utf8'));
        const routes = pages.map(({ pathname }) => '/' + pathname.replace(/^\//, ''))
          .filter(route => route !== '/reformation/');
        if (new Set(routes).size !== 14) throw Error('Проверьте 14 адресов Reader.');
        desktop.projectDesktopDist({
          distDir: destination, sourceDir: join(pilot, 'assets'),
          contract: { routes, styles: files.filter(a => a.name.endsWith('.css')),
            scripts: files.filter(a => a.name.endsWith('.js')) }
        });
        console.log('REFORMATION_PREVIEW=' + output);
      },
    },
  }],
});
