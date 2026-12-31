// From the repository root:
// node scripts/astro-cli.mjs build --config scripts/reformation/astro.config.mjs
// Serve only the printed site directory, on 127.0.0.1. Never serve the source tree.
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'astro/config';
import { parse } from 'parse5';

const source = fileURLToPath(new URL('./', import.meta.url));
const root = resolve(source, '../..');
const workspace = mkdtempSync(join(tmpdir(), 'gb-reformation-'));
const output = join(workspace, 'site');

// The shared chrome mounts the production offline cache. A manuscript proof
// must never register a worker or put reading pages in that cache. Remove only
// the registration tag, preserving the rest of the generated document verbatim.
function omitOfflineRegistration(file) {
  const html = readFileSync(file, 'utf8');
  const document = parse(html, { sourceCodeLocationInfo: true });
  const nodes = [document];
  while (nodes.length) {
    const node = nodes.pop();
    if (node.childNodes) nodes.push(...node.childNodes);
    if (node.tagName !== 'script') continue;
    const src = node.attrs.find((attr) => attr.name === 'src')?.value;
    if (src?.split('?')[0] !== '/js/sw-register.js') continue;
    const { startOffset, endOffset } = node.sourceCodeLocation;
    writeFileSync(file, html.slice(0, startOffset) + html.slice(endOffset));
    return;
  }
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
          omitOfflineRegistration(join(destination, pathname, 'index.html'));
        }
        // The GB build normally projects these asset directories from the root.
        // Do not run its publication stage, sitemap, search or analytics here.
        for (const name of ['css', 'fonts', 'icons', 'js']) {
          cpSync(join(root, name), join(destination, name), { recursive: true });
        }
        console.log('REFORMATION_PREVIEW=' + output);
      },
    },
  }],
});
