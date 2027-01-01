import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { review } from './editorial-edition-review.mjs';
import projector from './lib/reader-desktop-dist.js';

const pilot = new URL('../research/reader-w57-pilot/', import.meta.url);
const { files } = JSON.parse(readFileSync(new URL('MANIFEST.json', pilot)));
const routes = ['/first/', '/second/'];
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
const second = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64');

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'gb-edition-'));
  t.after(() => rmSync(root, { force: true, recursive: true }));
  for (const [i, route] of routes.entries()) {
    mkdirSync(join(root, route));
    writeFileSync(join(root, route, 'index.html'), `<html><head></head><body data-series-theme="ink">
      <main data-reader-engine="series" data-series-theme="ink">
        <figure class="gbs2-hero"><img src="image.png?v=1" alt="Море"></figure>
        <article class="article-body"><p>Текст   <em>${i}</em><sup>1</sup></p>
        <aside><p>Источник</p></aside><p hidden>Скрыто</p><blockquote><p>Цитата</p></blockquote></article>
      </main></body></html>`);
    writeFileSync(join(root, route, 'image.png'), i ? second : png);
  }
  projector.projectDesktopDist({ distDir: root, sourceDir: fileURLToPath(new URL('assets/', pilot)),
    contract: { routes, styles: files.filter(a => a.name.endsWith('.css')), scripts: files.filter(a => a.name.endsWith('.js')) } });
  const first = join(root, 'first/index.html');
  return { root, run: () => review(root, routes),
    edit: f => writeFileSync(first, f(readFileSync(first, 'utf8'))) };
}

test('canonical projection, distinct art and normalized paragraph count', t => {
  const { run } = fixture(t);
  const { rows, errors } = run();
  assert.deepEqual(errors, []);
  assert.deepEqual(rows.map(x => x.characters), [7, 7]);
});

test('a series shell alone cannot stand in for Desktop Reader', t => {
  const { run, edit } = fixture(t);
  edit(s => s.replace(/<head>.*?<\/head>/s, '<head></head>'));
  assert.match(run().errors.join('\n'), /Reader styles/);
});

test('detect changed bootstrap bytes, a renamed script and an extra loader', t => {
  const { root, run, edit } = fixture(t);
  writeFileSync(join(root, 'reader-desktop/bootstrap.js'), 'fake');
  rmSync(join(root, 'reader-desktop', files.at(-1).name));
  edit(s => s.replace('</head>', '<script data-gb-reader-desktop-bootstrap></script></head>'));
  const all = run().errors.join('\n');
  for (const r of [/differs from checkout/, /missing or unreadable/, /duplicate/]) assert.match(all, r);
});

test('renaming identical images or duplicating prose cannot hide repetition', t => {
  const { root, run, edit } = fixture(t);
  writeFileSync(join(root, 'second/image.png'), png);
  edit(s => s.replace('<em>0', '<em>1'));
  const all = run().errors.join('\n');
  assert.match(all, /identical cover bytes/);
  assert.match(all, /identical prose/);
});

test('a textless SVG renamed PNG, empty alt, missing theme and stub are flagged', t => {
  const { root, run, edit } = fixture(t);
  writeFileSync(join(root, 'first/image.png'), '<svg><path d="M0 0"/></svg>');
  edit(s => s.replaceAll('data-series-theme="ink"', '').replace('Море', '').replace('Текст', 'Заглушка'));
  const all = run().errors.join('\n');
  for (const r of [/raster/, /alt/, /theme/, /placeholder/]) assert.match(all, r);
});

test('landing participates in art comparison without claiming reader status', t => {
  const { root } = fixture(t);
  writeFileSync(join(root, 'index.html'), '<figure class="hero"><img alt="Море" src="/first/image.png"></figure>');
  const { errors } = review(root, ['--landing=/', ...routes]);
  assert.deepEqual(errors, ['/first/: identical cover bytes to /']);
});
