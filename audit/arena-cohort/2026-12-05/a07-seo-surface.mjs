#!/usr/bin/env node
/**
 * a07-seo-surface.mjs — round 72, second half.
 *
 * The link graph is clean (see a07-link-integrity.mjs), so this measures the
 * head of every shipped page and its agreement with the sitemap:
 *   - title / description presence, length, uniqueness
 *   - canonical present, absolute, equal to the page's own route
 *   - og:url agreement with canonical
 *   - one <h1> per page
 *   - robots noindex vs sitemap membership (a contradiction: noindex page listed)
 *   - sitemap ⇄ files both directions
 *
 * Usage: node a07-seo-surface.mjs --dist=/tmp/dist72/dist [--json]
 */
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';

const args = process.argv.slice(2);
const flag = (name, fallback = null) => {
  const hit = args.find(a => a === `--${name}` || a.startsWith(`--${name}=`));
  if (!hit) return fallback;
  const eq = hit.indexOf('=');
  return eq === -1 ? true : hit.slice(eq + 1);
};
const dist = flag('dist', '/tmp/dist72/dist');
const asJson = flag('json', false) === true;
const ORIGIN = 'https://gospod-bog.ru';

const walk = (dir, filter, out = []) => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const abs = join(dir, entry.name);
    if (entry.isDirectory()) walk(abs, filter, out);
    else if (!filter || filter(abs)) out.push(abs);
  }
  return out;
};

const pages = walk(dist, abs => abs.endsWith('.html'));
const decode = s => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ');

// Attribute order is not stable in this codebase: the legacy Gill heads emit
// `<link href="…" rel="canonical">` and `<meta content="…" name="description">`,
// the Astro pages emit the usual order. So parse tags into attribute maps
// instead of matching attribute sequences — otherwise the audit invents 404s
// in the head that are not there.
const attrs = tag => {
  const out = {};
  for (const m of tag.matchAll(/([a-zA-Z-:]+)\s*=\s*"([^"]*)"/g)) out[m[1].toLowerCase()] = decode(m[2]).trim();
  return out;
};
const metaByName = (html, name) => {
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    const a = attrs(m[0]);
    if ((a.name || '').toLowerCase() === name) return a.content ?? null;
  }
  return null;
};
const metaByProp = (html, prop) => {
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    const a = attrs(m[0]);
    if ((a.property || '').toLowerCase() === prop) return a.content ?? null;
  }
  return null;
};
const linkRel = (html, rel) => {
  for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
    const a = attrs(m[0]);
    if ((a.rel || '').toLowerCase() === rel) return a.href ?? null;
  }
  return null;
};

const rows = pages.map(abs => {
  const html = readFileSync(abs, 'utf8');
  const rel = relative(dist, abs).split('\\').join('/');
  const route = '/' + rel.replace(/index\.html$/, '');
  const titleM = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleM ? decode(titleM[1]).trim() : null;
  const description = metaByName(html, 'description');
  const canonical = linkRel(html, 'canonical');
  const ogUrl = metaByProp(html, 'og:url');
  const robots = metaByName(html, 'robots');
  const h1s = [...html.matchAll(/<h1\b/gi)].length;
  return { rel, route, title, description, canonical, ogUrl, robots, h1: h1s };
});

const norm = url => url && url.replace(/\?.*$/, '').replace(/#.*$/, '');

// ---- sitemap -------------------------------------------------------------
const sitemapPath = join(dist, 'sitemap.xml');
const sitemapUrls = existsSync(sitemapPath)
  ? [...readFileSync(sitemapPath, 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1].trim())
  : [];
const sitemapRoutes = new Set(sitemapUrls.map(u => norm(u).replace(ORIGIN, '')));
const pageRoutes = new Set(rows.map(r => r.route));

const inSitemapWithNoindex = rows.filter(r => r.robots && /noindex/i.test(r.robots) && sitemapRoutes.has(r.route));
const sitemapMissingFile = [...sitemapRoutes].filter(r => !pageRoutes.has(r));
const pageNotInSitemap = rows.filter(r => !sitemapRoutes.has(r.route)).map(r => r.route);

// ---- aggregation ---------------------------------------------------------
const dupTitles = Object.entries(rows.reduce((acc, r) => {
  if (!r.title) return acc;
  (acc[r.title] = acc[r.title] ?? []).push(r.route);
  return acc;
}, {})).filter(([, v]) => v.length > 1);

const dupDescriptions = Object.entries(rows.reduce((acc, r) => {
  if (!r.description) return acc;
  (acc[r.description] = acc[r.description] ?? []).push(r.route);
  return acc;
}, {})).filter(([, v]) => v.length > 1);

const problems = {
  noTitle: rows.filter(r => !r.title).map(r => r.route),
  duplicateTitles: dupTitles.map(([t, routes]) => ({ title: t.slice(0, 80), routes })),
  longTitles: rows.filter(r => r.title && r.title.length > 70).map(r => ({ route: r.route, len: r.title.length })),
  noDescription: rows.filter(r => !r.description).map(r => r.route),
  duplicateDescriptions: dupDescriptions.map(([d, routes]) => ({ description: d.slice(0, 80), routes })),
  longDescriptions: rows.filter(r => r.description && r.description.length > 200).map(r => ({ route: r.route, len: r.description.length })),
  noCanonical: rows.filter(r => !r.canonical).map(r => r.route),
  canonicalMismatch: rows.filter(r => r.canonical && norm(r.canonical) !== ORIGIN + r.route)
    .map(r => ({ route: r.route, canonical: r.canonical })),
  ogUrlMismatch: rows.filter(r => r.ogUrl && norm(r.ogUrl) !== norm(r.canonical ?? ''))
    .map(r => ({ route: r.route, ogUrl: r.ogUrl, canonical: r.canonical })),
  h1Count: Object.entries(rows.reduce((acc, r) => { acc[r.h1] = (acc[r.h1] ?? 0) + 1; return acc; }, {}))
    .map(([n, c]) => ({ h1Tags: +n, pages: c })),
  h1NotOne: rows.filter(r => r.h1 !== 1).map(r => ({ route: r.route, h1: r.h1 })),
  sitemap: {
    urls: sitemapUrls.length,
    routes: sitemapRoutes.size,
    listedButNoPage: sitemapMissingFile,
    pageMissingFromSitemap: pageNotInSitemap,
    listedAndNoindex: inSitemapWithNoindex.map(r => r.route),
  },
};

const report = { dist, pages: rows.length, problems };

if (asJson) {
  console.log(JSON.stringify(report, null, 2));
} else {
  const p = problems;
  console.log(`pages ${rows.length}; sitemap ${p.sitemap.urls} urls`);
  const line = (label, value) => console.log(`  ${label.padEnd(28)} ${Array.isArray(value) ? value.length : value}`);
  line('no <title>', p.noTitle);
  line('duplicate titles', p.duplicateTitles);
  line('title > 70 chars', p.longTitles);
  line('no description', p.noDescription);
  line('duplicate descriptions', p.duplicateDescriptions);
  line('description > 200 chars', p.longDescriptions);
  line('no canonical', p.noCanonical);
  line('canonical ≠ own route', p.canonicalMismatch);
  line('og:url ≠ canonical', p.ogUrlMismatch);
  line('h1 ≠ 1', p.h1NotOne);
  line('sitemap: listed, no page', p.sitemap.listedButNoPage);
  line('sitemap: page not listed', p.sitemap.pageMissingFromSitemap);
  line('sitemap: listed + noindex', p.sitemap.listedAndNoindex);
  console.log(`h1 distribution: ${p.h1Count.map(x => `${x.h1Tags}→${x.pages}`).join(', ')}`);
  if (p.canonicalMismatch.length) {
    console.log('\ncanonical mismatches:');
    for (const m of p.canonicalMismatch.slice(0, 15)) console.log(`  ${m.route}\n    → ${m.canonical}`);
  }
  if (p.ogUrlMismatch.length) {
    console.log('\nog:url mismatches:');
    for (const m of p.ogUrlMismatch.slice(0, 15)) console.log(`  ${m.route}\n    og:url ${m.ogUrl}\n    canon  ${m.canonical}`);
  }
  if (p.duplicateTitles.length) {
    console.log('\nduplicate titles:');
    for (const d of p.duplicateTitles.slice(0, 10)) console.log(`  "${d.title}" — ${d.routes.length}: ${d.routes.slice(0, 4).join(', ')}`);
  }
  if (p.sitemap.pageMissingFromSitemap.length) {
    console.log('\nnot in sitemap:');
    for (const r of p.sitemap.pageMissingFromSitemap.slice(0, 20)) console.log(`  ${r}`);
  }
  if (p.sitemap.listedButNoPage.length) {
    console.log('\nlisted in sitemap but no page:');
    for (const r of p.sitemap.listedButNoPage.slice(0, 20)) console.log(`  ${r}`);
  }
}
