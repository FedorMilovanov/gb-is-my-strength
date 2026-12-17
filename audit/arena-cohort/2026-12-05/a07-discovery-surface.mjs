#!/usr/bin/env node
/**
 * a07-discovery-surface.mjs — round 75.
 *
 * Every machine-readable surface the site publishes, checked against the files
 * that actually exist in `dist`:
 *   - sitemap.xml / sitemap-pastor-series.xml: every <loc> resolves, no duplicates
 *   - feed.xml / feed-pastor-series.xml: every item link resolves, guids unique,
 *     pubDates parse
 *   - robots.txt: declared sitemaps exist
 *   - manifest.json: start_url and every icon resolve
 *   - llms.txt: every site URL resolves
 *   - sw.js: every PRECACHE_ASSETS entry resolves AND carries the same ?v= hash
 *     that the built HTML actually requests (a stale hash means the worker
 *     caches a URL nobody asks for and the real asset stays uncached)
 *
 * Usage: node a07-discovery-surface.mjs --dist=/tmp/dist73/dist [--json]
 */
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, extname, relative } from 'node:path';

const args = process.argv.slice(2);
const flag = (name, fallback = null) => {
  const hit = args.find(a => a === `--${name}` || a.startsWith(`--${name}=`));
  if (!hit) return fallback;
  const eq = hit.indexOf('=');
  return eq === -1 ? true : hit.slice(eq + 1);
};
const dist = flag('dist', '/tmp/dist73/dist');
const asJson = flag('json', false) === true;
const ORIGIN = 'https://gospod-bog.ru';

const read = rel => readFileSync(join(dist, rel), 'utf8');

const resolvePath = urlPath => {
  const clean = urlPath.split('#')[0].split('?')[0];
  if (!clean || clean === '/') return '/index.html';
  const wantsDir = clean.endsWith('/');
  const parts = [];
  for (const seg of clean.split('/')) {
    if (seg === '..') parts.pop();
    else if (seg && seg !== '.') parts.push(seg);
  }
  const p = '/' + parts.join('/');
  if (wantsDir) return p + '/index.html';
  if (existsSync(join(dist, p))) return p;
  if (!extname(p)) {
    if (existsSync(join(dist, p + '/index.html'))) return p + '/index.html';
    if (existsSync(join(dist, p + '.html'))) return p + '.html';
  }
  return p;
};
const existsAt = urlPath => existsSync(join(dist, resolvePath(urlPath)));
const strip = url => url.replace(/^https?:\/\/[^/]+/, '').replace(ORIGIN, '') || '/';

const report = {};

// ---- sitemaps -------------------------------------------------------------
const sitemaps = ['sitemap.xml', 'sitemap-pastor-series.xml'].filter(f => existsSync(join(dist, f)));
report.sitemaps = sitemaps.map(file => {
  const xml = read(file);
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1].trim());
  const paths = locs.map(strip);
  const dupes = paths.filter((p, i) => paths.indexOf(p) !== i);
  const missing = paths.filter(p => !existsAt(p));
  const offOrigin = locs.filter(u => !u.startsWith(ORIGIN));
  const lastmods = [...xml.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].map(m => m[1].trim());
  const badDates = lastmods.filter(d => Number.isNaN(Date.parse(d)));
  return { file, urls: locs.length, duplicates: dupes.length, missing, offOrigin: offOrigin.length, lastmods: lastmods.length, badDates: badDates.length };
});

// ---- feeds ----------------------------------------------------------------
report.feeds = ['feed.xml', 'feed-pastor-series.xml'].filter(f => existsSync(join(dist, f))).map(file => {
  const xml = read(file);
  const items = [...xml.matchAll(/<item\b[\s\S]*?<\/item>/g)].map(m => m[0]);
  const links = items.map(i => (i.match(/<link>([^<]+)<\/link>/) || [])[1]).filter(Boolean).map(strip);
  const guids = items.map(i => (i.match(/<guid[^>]*>([^<]+)<\/guid>/) || [])[1]).filter(Boolean).map(strip);
  const dates = items.map(i => (i.match(/<pubDate>([^<]+)<\/pubDate>/) || [])[1]).filter(Boolean);
  const badDates = dates.filter(d => Number.isNaN(Date.parse(d)));
  const missing = [...new Set([...links, ...guids])].filter(p => !existsAt(p));
  const dupGuids = guids.filter((g, i) => guids.indexOf(g) !== i);
  return { file, items: items.length, links: links.length, missing, badDates: badDates.length, duplicateGuids: dupGuids.length };
});

// ---- robots ---------------------------------------------------------------
if (existsSync(join(dist, 'robots.txt'))) {
  const txt = read('robots.txt');
  const declared = [...txt.matchAll(/^Sitemap:\s*(\S+)/gim)].map(m => m[1].trim()).map(strip);
  report.robots = {
    userAgents: (txt.match(/^User-agent:/gim) || []).length,
    sitemaps: declared,
    missingSitemaps: declared.filter(p => !existsAt(p)),
    disallowBareSlash: /^\s*Disallow:\s*\/\s*$/im.test(txt),
  };
}

// ---- manifest -------------------------------------------------------------
if (existsSync(join(dist, 'manifest.json'))) {
  const m = JSON.parse(read('manifest.json'));
  const icons = (m.icons || []).map(i => i.src);
  report.manifest = {
    startUrl: m.start_url ?? null,
    startUrlOk: m.start_url ? existsAt(m.start_url) : false,
    icons: icons.length,
    missingIcons: icons.filter(src => !existsAt(src)),
    missingFields: ['name', 'short_name', 'start_url', 'display', 'icons'].filter(f => !(f in m)),
  };
}

// ---- llms.txt -------------------------------------------------------------
if (existsSync(join(dist, 'llms.txt'))) {
  const txt = read('llms.txt');
  const urls = [...txt.matchAll(/\((https:\/\/gospod-bog\.ru[^)\s]*)\)/g)].map(m => m[1]).map(strip);
  const unique = [...new Set(urls)];
  report.llms = { links: urls.length, unique: unique.length, missing: unique.filter(p => !existsAt(p)) };
}

// ---- service worker precache ---------------------------------------------
if (existsSync(join(dist, 'sw.js'))) {
  const sw = read('sw.js');
  const block = sw.slice(sw.indexOf('const PRECACHE_ASSETS'), sw.indexOf('];', sw.indexOf('const PRECACHE_ASSETS')));
  const entries = [...block.matchAll(/'([^']+)'/g)].map(m => m[1]);
  const withoutQuery = entries.map(e => e.split('?')[0]);
  const missingFiles = withoutQuery.filter(p => !existsAt(p));
  const dupes = entries.filter((e, i) => entries.indexOf(e) !== i);

  // Which ?v= does the built HTML actually request for the same asset?
  const htmlFiles = [];
  const walk = dir => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const abs = join(dir, e.name);
      if (e.isDirectory()) walk(abs);
      else if (abs.endsWith('.html')) htmlFiles.push(abs);
    }
  };
  walk(dist);
  const requested = new Map(); // path -> Set(hash)
  for (const abs of htmlFiles) {
    const html = readFileSync(abs, 'utf8');
    for (const m of html.matchAll(/["'](\/[^"'?#]+\.(?:css|js))(?:\?v=([a-f0-9]+))?["']/g)) {
      const [, path, hash] = m;
      if (!requested.has(path)) requested.set(path, new Set());
      if (hash) requested.get(path).add(hash);
    }
  }
  const hashMismatch = [];
  const hashAbsentInHtml = [];
  for (const entry of entries) {
    const [path, query] = entry.split('?');
    const hash = (query || '').replace(/^v=/, '');
    if (!hash) continue;
    const seen = requested.get(path);
    if (!seen || seen.size === 0) { hashAbsentInHtml.push(entry); continue; }
    if (!seen.has(hash)) hashMismatch.push({ precache: entry, html: [...seen].map(h => `${path}?v=${h}`) });
  }
  report.serviceWorker = {
    cacheVersion: (sw.match(/const CACHE_VERSION = '([^']+)'/) || [])[1] ?? null,
    precacheEntries: entries.length,
    duplicateEntries: dupes.length,
    missingFiles,
    hashMismatch,
    hashAbsentInHtml,
    htmlPagesScanned: htmlFiles.length,
  };
}

if (asJson) console.log(JSON.stringify(report, null, 2));
else {
  for (const s of report.sitemaps) console.log(`sitemap ${s.file}: ${s.urls} urls, dup ${s.duplicates}, missing ${s.missing.length}, off-origin ${s.offOrigin}, bad lastmod ${s.badDates}`);
  for (const f of report.feeds) console.log(`feed ${f.file}: ${f.items} items, missing ${f.missing.length}, bad dates ${f.badDates}, dup guids ${f.duplicateGuids}`);
  if (report.robots) console.log(`robots: ${report.robots.userAgents} UA blocks, sitemaps ${report.robots.sitemaps.join(', ') || 'none'}, missing ${report.robots.missingSitemaps.length}`);
  if (report.manifest) console.log(`manifest: start_url ${report.manifest.startUrl} (${report.manifest.startUrlOk ? 'ok' : 'MISSING'}), icons ${report.manifest.icons}, missing icons ${report.manifest.missingIcons.length}`);
  if (report.llms) console.log(`llms.txt: ${report.llms.links} links (${report.llms.unique} unique), missing ${report.llms.missing.length}`);
  const sw = report.serviceWorker;
  if (sw) {
    console.log(`sw.js: cache ${sw.cacheVersion}, precache ${sw.precacheEntries} entries`);
    console.log(`  missing files        ${sw.missingFiles.length ? sw.missingFiles.join(', ') : 'none'}`);
    console.log(`  ?v= hash mismatch    ${sw.hashMismatch.length}`);
    for (const m of sw.hashMismatch.slice(0, 12)) console.log(`    ${m.precache}  ← html uses ${m.html.join(', ')}`);
    console.log(`  assets not in HTML   ${sw.hashAbsentInHtml.length ? sw.hashAbsentInHtml.join(', ') : 'none'}`);
  }
}
