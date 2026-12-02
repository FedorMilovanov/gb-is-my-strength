#!/usr/bin/env node
'use strict';
// Regression controls: source and dist must be distinguishable, and a
// deliberately withheld draft must not mask empty or missing publication.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'gb-map-publication-'));
const script = path.join(root, 'scripts', 'check-map-publication-status.js');
const url = 'https://gospod-bog.ru/karty/fixture/';
let count = 0;
function write(tree, bad) {
  const p = path.join(tree, 'karty', 'fixture');
  fs.mkdirSync(p, { recursive: true });
  fs.writeFileSync(path.join(p, 'route.json'), JSON.stringify({ publication: { status: 'ready' } }));
  fs.writeFileSync(path.join(p, 'index.html'), bad
    ? '<meta name="robots" content="noindex">' : '<meta name="robots" content="index,follow">');
  fs.writeFileSync(path.join(tree, 'sitemap.xml'), '<urlset><url><loc>' + url + '</loc></url></urlset>');
}
function run(label, args, expected, message = '') {
  const result = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
  assert.equal(result.status, expected, label + ': ' + result.stdout + result.stderr);
  assert.ok(result.stdout.includes(message), label + ': missing diagnostic ' + message);
  count += 1;
  console.log('PASS ' + label);
}
try {
  fs.mkdirSync(path.dirname(script), { recursive: true });
  fs.copyFileSync(path.join(__dirname, 'check-map-publication-status.js'), script);
  const dist = path.join(root, 'dist');
  for (const [sourceBad, distBad] of [[false, true], [true, false]]) {
    write(root, sourceBad);
    write(dist, distBad);
    for (const args of [[], ['--dist'], ['--root', 'dist']]) {
      run(JSON.stringify({ sourceBad, distBad, args }), args, Number(args.length ? distBad : sourceBad));
    }
  }
  write(dist, false);
  const draft = path.join(dist, 'karty', 'draft');
  fs.mkdirSync(draft);
  fs.writeFileSync(path.join(draft, 'route.json'), '{"publication":{"status":"draft"}}');
  run('withheld draft accepted', ['--dist'], 0, 'routes=2 checked=1 withheld=1');
  fs.unlinkSync(path.join(dist, 'karty', 'fixture', 'index.html'));
  run('missing published HTML rejected', ['--dist'], 1, 'map-html-missing');
  fs.rmSync(path.join(dist, 'karty', 'fixture'), { recursive: true, force: true });
  run('draft-only tree rejected', ['--dist'], 1, 'empty-map-coverage');
  assert.equal(count, 9);
  console.log('Map publication status regression: 9/9 PASS');
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
