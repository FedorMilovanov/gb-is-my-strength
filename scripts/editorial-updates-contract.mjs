#!/usr/bin/env node
/**
 * Ensure the public update ledger is truthful and synchronized with articles.
 * Runs as part of editorial lint; never infers substantive edits from Git.
 */
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { assertPublishedEditorialUpdate, hasExplicitUpdateDate } from '../src/lib/editorial-update-admission.mjs';

// Permanent negative controls for the same admission function used by Astro.
for (const date of ['2026-02-30T12:30:00+03:00', '2026-04-31T12:30:00Z', '1900-02-29T12:30:00Z', '2026-12-10T24:00:00Z', '2026-11-13T12:60:00Z', '2026-11-13T12:30:00+24:00']) {
  assert.equal(hasExplicitUpdateDate(date), false, 'Invalid civil timestamp: ' + date);
}
for (const date of ['2000-02-29T12:30:00Z', '2024-02-29T12:30:00Z', '2026-11-13T12:30:00+03:00', '2026-11-13T12:30:00+0300', '2026-11-13T09:30:00.000Z', '2026-11-13T09:30Z']) {
  assert.equal(hasExplicitUpdateDate(date), true, 'Valid explicit timestamp: ' + date);
}
const fixtureEntry = { id: 'admission-fixture', articleUrl: '/articles/fixture/', date: '2026-01-02T00:00:00Z' };
const fixtureArticle = { type: 'article', url: fixtureEntry.articleUrl, publishedTime: '2026-01-01T00:00:00Z', modifiedTime: '2026-01-03T00:00:00Z' };
const fixtureOwner = { status: 'production-dist' };
const admit = (entry = fixtureEntry, item = fixtureArticle, owner = fixtureOwner) => assertPublishedEditorialUpdate(entry, item, owner);
assert.doesNotThrow(() => admit());
assert.doesNotThrow(() => admit({ ...fixtureEntry, date: '2026-01-02T03:00:00+03:00' }));
for (const date of ['2025-12-31T23:59:59Z', '2026-01-03T00:00:01Z', '2026-01-02T00:00:00', '2026-01-02', 'invalid']) {
  assert.throws(() => admit({ ...fixtureEntry, date }), /outside publication interval/);
}
for (const field of ['status', 'publicationStatus', 'publicationGate']) {
  assert.throws(() => admit(fixtureEntry, { ...fixtureArticle, [field]: 'PUBLICATION_HOLD' }), /not admitted/);
  assert.throws(() => admit(fixtureEntry, fixtureArticle, { ...fixtureOwner, [field]: 'PUBLICATION_HOLD' }), /not admitted/);
}
assert.throws(() => admit(fixtureEntry, null), /not admitted/);
assert.throws(() => admit(fixtureEntry, fixtureArticle, null), /not admitted/);
assert.throws(() => admit(fixtureEntry, fixtureArticle, { status: 'legacy-shadow' }), /not admitted/);
assert.throws(() => admit(fixtureEntry, { ...fixtureArticle, url: '/articles/other/' }), /not admitted/);
assert.throws(() => admit(fixtureEntry, { ...fixtureArticle, type: 'series' }), /not admitted/);
for (const field of ['publishedTime', 'modifiedTime']) {
  assert.throws(() => admit(fixtureEntry, { ...fixtureArticle, [field]: '' }), /outside publication interval/);
}

const cwd = process.cwd();
const read = (p) => readFileSync(path.join(cwd, p), 'utf8');
const ledger = JSON.parse(read('data/editorial-updates.json'));
const manifest = JSON.parse(read('data/search-manifest.json'));
const articles = new Map(manifest.items.filter(x => x.type === 'article').map(x => [x.url, x]));
const routes = JSON.parse(read('migration/page-ownership.json')).routes;
const ids = new Set();
const allowed = new Set(['new-evidence', 'correction', 'expanded', 'revised-conclusion']);
let published = 0;

for (const e of ledger.entries) {
  if (ids.has(e.id)) throw Error('Duplicate editorial update id: ' + e.id);
  ids.add(e.id);
  if (!['draft', 'published'].includes(e.status)) throw Error('Unknown update status ' + e.id);
  if (!allowed.has(e.kind)) throw Error('Unknown update kind ' + e.id);
  if (!e.headline?.trim() || !e.summary?.trim()) throw Error('Missing editorial summary ' + e.id);
  if (!/^archive-(?:0[1-9]|10)\.webp$/.test(e.artwork) ||
      !existsSync(path.join(cwd, 'public', 'images', 'editorial', e.artwork))) {
    throw Error('Missing or unapproved editorial artwork ' + e.id);
  }
  if (!hasExplicitUpdateDate(e.date)) throw Error('Update without explicit offset ' + e.id);
  if (!Array.isArray(e.sourceUrls) || !e.sourceUrls.length || e.sourceUrls.some(u => !/^https:\/\//.test(u))) {
    throw Error('Update sources missing or not HTTPS ' + e.id);
  }
  if (e.status !== 'published') continue;
  published++;
  const item = articles.get(e.articleUrl);
  assertPublishedEditorialUpdate(e, item, routes[e.articleUrl]);
  const slug = e.articleUrl.split('/').filter(Boolean).pop();
  const p = path.join('src', 'content', 'articles', slug + '.mdx');
  if (!existsSync(path.join(cwd,p))) throw Error('Content source missing: ' + p);
  const article = read(p);
  const anchor = 'id="' + e.anchor + '"';
  if (!article.includes(anchor)) throw Error('Update anchor missing from content: ' + e.id);
  if (!article.includes('updatedAt:')) throw Error('Article has no updatedAt: ' + e.id);
}
console.log('EDITORIAL UPDATES CONTRACT: PASS — ' + published + ' published meaningful updates, ' + ledger.entries.length + ' ledger entries.');
