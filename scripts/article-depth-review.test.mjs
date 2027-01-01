import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inventory, checklist, missing } from './article-depth-review.mjs';

const fixture = '<nav><a href="/skip">x</a></nav><article id="i">До заголовка<h2>Спор</h2>' +
  '<p>1 Ин. <b>2:1–2</b> <a href="/a">A</a></p><h3>Довод</h3>' +
  '<ol><li>Первый<ul><li>Другой</li></ul></li></ol><table><tr><td>Лк.</td><td>2:1</td></tr></table>' +
  '<details><summary>Примечание</summary><p><a href="/a">A</a></p></details>' +
  '<figure><figcaption>Подпись</figcaption></figure></article><article>Эпилог</article>';
const pages = [inventory('one.html', Buffer.from(fixture))];
function filled() {
  const result = checklist(pages);
  for (const u of result.pages[0].units) {
    u.review = { kind: 'support', purpose: u.id, basis: 'b', limit: 'l', where: 'w' };
    for (const b of u.blocks) b.review = 'unit';
    for (const ref of [...u.links, ...u.passages]) ref.review = { locator: 'a', use: 'b', depth: 'direct' };
  }
  return result;
}
const study = { kind: 'argument', depth: 'medium', whyDepth: 'inference', claim: 'x', context: 'c', reason: 'r', where: 'w',
  limit: 'l', objection: 'o', reply: 'a', readings: [{ work: 'x', locator: 'y', argument: 'z' }] };

test('multiple articles, prose before headings, nested lists, notes and inline Bible references', () => {
  const u = checklist(pages).pages[0].units;
  assert.deepEqual(u.map(x => x.heading), ['', 'Спор', 'Довод', '']);
  assert.deepEqual(u[2].blocks.map(x => x.excerpt), ['Довод', 'Первый', 'Другой', 'Лк. 2:1', 'Примечание', 'A', 'Подпись']);
  assert.deepEqual(u.flatMap(x => x.passages.map(y => y.text)), ['1 Ин. 2:1–2', 'Лк. 2:1']);
  assert.deepEqual(u.flatMap(x => x.links.map(y => y.href)), ['/a','/a']);
});
test('a blank scan or deleting a subordinate heading, block or repeat reference fails', () => {
  assert.ok(missing(pages, checklist(pages)).length);
  for (const key of ['blocks', 'links', 'passages', 'units']) {
    const notes = filled();
    const u = notes.pages[0].units;
    (key === 'units' ? u : u[2][key]).splice(key === 'units' ? 2 : 0, 1);
    assert.ok(missing(pages, notes).length);
  }
});
test('ten bibliographic entries cannot stand in for reasoning or a reply', () => {
  const n = filled();
  const r = n.pages[0].units[2].review = { ...study, reason: ' ', reply: null, readings: Array(10).fill(study.readings[0]) };
  assert.equal(missing(pages, n).length, 2);
  Object.assign(r, study);
  assert.deepEqual(missing(pages, n), []);
  n.pages[0].units[1].review = r;
  assert.match(missing(pages,n).join(), /duplicated/);
});
test('several arguments in one paragraph can each be required and checked', () => {
  const n = filled();
  const b = n.pages[0].units[2].blocks[2];
  b.review = [study, { ...study, claim: 'second', limit: '' }];
  assert.equal(missing(pages, n).length, 1);
  b.review[1].limit = 'boundary';
  assert.deepEqual(missing(pages, n), []);
});
test('stale reviews, empty bodies, repeated files, changed locators and missing targets', () => {
  assert.ok(missing([inventory('one.html', fixture.replace('Другой','Друг'))], filled()).length);
  assert.throws(() => inventory('x','<article><h2>x</h2></article>'));
  assert.throws(() => inventory('x','<div>x</div>'));
  assert.throws(() => checklist([...pages,...pages]));
  const n = filled();
  n.pages[0].units[2].links[0].href = '/b';
  n.pages[0].units[2].passages[0].review.locator = '';
  assert.equal(missing(pages,n).length, 2);
  const empty = [inventory('x','<div id="article-content"><a href="">A</a></div>')];
  assert.match(missing(empty,checklist(empty)).join(),/empty target/);
});
test('CLI separates review gaps from bad input and detects path aliases', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'gb-depth-'));
  t.after(() => rmSync(cwd, { force: true, recursive: true }));
  const cli = fileURLToPath(new URL('./article-depth-review.mjs', import.meta.url));
  const run = (...args) => spawnSync(process.execPath, [cli, ...args], { cwd, encoding:'utf8' });
  writeFileSync(join(cwd, 'one.html'), fixture);
  const scan = run('scan','one.html');
  assert.equal(scan.status,0);
  writeFileSync(join(cwd,'notes'), scan.stdout);
  assert.equal(run('check','notes','one.html').status,1);
  writeFileSync(join(cwd,'notes'), JSON.stringify(filled()));
  assert.equal(run('check','notes','one.html').status,0);
  assert.equal(run('scan','one.html','./one.html').status,2);
  assert.equal(run('check','one.html','one.html').status,2);
});

test('Bible buttons expose both the displayed reference and the actual target, with notes kept separate', () => {
  const x = inventory('x','<article><p><button data-ref="Псалом 79:9">Пс. 79:9, 16</button>' +
    '<span data-note-id="note" class="fn-marker">80<span class="tooltip">Ссылка в примечании</span></span>' +
    '<span data-tip="5"></span></p></article>');
  const u = x.articles[0].units[0];
  assert.deepEqual(u.links.map(y => y.href), ['Псалом 79:9','note','5']);
  assert.equal(u.links[0].label,'Пс. 79:9, 16');
  assert.equal(u.blocks[2].text, 'Ссылка в примечании');
  const a = checklist([x]);
  a.pages[0].units[0].links[0].label = 'исправлено';
  assert.match(missing([x], a).join(),/links 1 absent/);
});

test('verse lists and nested labels retain every local use without stealing the next book', () => {
  const x = inventory('x','<article><p><a href="/j"><i>Ин.</i> 6:37, 39–40; 10:28</a>, 1 Ин. 2:2, 4:10 ' +
    '<button data-ref="Псалом 79:9"><b>Пс.</b> 79:9, 16<span class="tooltip">контекст</span></button></p></article>');
  const u = x.articles[0].units[0];
  assert.deepEqual(u.passages.map(p => p.text), ['Ин. 6:37','39–40','10:28','1 Ин. 2:2','4:10','Пс. 79:9','16']);
  assert.equal(u.passages[2].follows, 'Ин. 6:37');
  assert.deepEqual(u.links.map(t => t.label), ['Ин. 6:37, 39–40; 10:28','Пс. 79:9, 16']);
});
const complex = () => ({ ...study, depth: 'hard', corpus: 'extensive', alternative: 'rival', decisive: 'syntax',
  remaining: 'open', study: 'research §2', readings: Array.from({length:10}, (_,i) =>
    ({ ...study.readings[0], workId: 'ref-' + i, work: 'book-' + i, argument: 'argument-' + i, position: i ? 'one' : 'two' })) });
test('an inference cannot hide in a caption or borrow an argument from a different block', () => {
  const n = filled(), u=n.pages[0].units[1], r=u.passages[0].review;
  delete r.depth;
  assert.match(missing(pages,n).join(),/missing passage depth/);
  r.depth='medium'; r.argumentWhere='w';
  assert.match(missing(pages,n).join(),/no matching/);
  u.review=study;
  assert.deepEqual(missing(pages,n),[]);
  r.depth='hard';
  assert.match(missing(pages,n).join(),/no matching/);
  u.blocks[1].review=[complex()];
  assert.match(missing(pages,n).join(),/duplicated/);
  u.blocks[1].review[0].where='other';
  assert.match(missing(pages,n).join(),/no matching/);
  r.argumentWhere='other';
  assert.deepEqual(missing(pages,n),[]);
});
test('a rich controversy needs independent IDs, rival reading, adjudication and limits', () => {
  const n=filled(), u=n.pages[0].units[1], r=u.review=complex();
  assert.deepEqual(missing(pages,n),[]);
  r.readings[1].workId='  REF-0 ';
  assert.match(missing(pages,n).join(),/fewer than 10/);
  r.readings[1].workId='ref-1';
  for(const key of ['alternative','decisive','remaining','study','whyDepth','corpus']){
    const v=r[key];delete r[key];assert.ok(missing(pages,n).length);r[key]=v;
  }
  r.readings[1].position=' ';
  assert.match(missing(pages,n).join(),/position/);
});
test('limited evidence requires a bounded claim, documented gaps and a search record', () => {
  const n=filled(), u=n.pages[0].units[1], r=u.review=complex();
  r.corpus='limited';r.readings.length=1;
  assert.equal(missing(pages,n).length,3);
  Object.assign(r,{searched:'catalogues',gap:'leaf unavailable',narrowed:'transcription only'});
  assert.deepEqual(missing(pages,n),[]);
  n.version=1;
  assert.match(missing(pages,n).join(),/scan again/);
});

test('renumbered extracts, hidden characters and repeated boilerplate do not document ten readings', () => {
  const n=filled(), r=n.pages[0].units[1].review=complex();
  r.readings[0].work='John   Owen';
  r.readings[1].work=' JOHN\u00a0Owe\u200bn ';
  assert.match(missing(pages,n).join(),/distinct work labels/);
  r.readings[1].work='Different work';
  r.readings[0].workId='a  b';
  r.readings[1].workId='A\u00ad B';
  assert.match(missing(pages,n).join(),/distinct work IDs/);
  r.readings[1].workId='other';
  for (const item of r.readings) item.argument='Repeated observation';
  assert.match(missing(pages,n).join(),/identical reading notes/);
  for (const item of r.readings) item.argument='Distinct observation '+item.work;
  assert.deepEqual(missing(pages,n),[]);
});
