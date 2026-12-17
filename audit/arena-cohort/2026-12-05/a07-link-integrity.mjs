#!/usr/bin/env node
/**
 * a07-link-integrity.mjs — round 72 measurement.
 *
 * Question: every internal href/src printed into the built site — does the
 * file behind it exist in `dist`? Earlier rounds checked anchor arrival for the
 * scripture index (622 pairs) and for `karty`; this one crawls the whole
 * shipped HTML, resolves every internal reference against the filesystem and
 * reports what a reader would get as 404.
 *
 * Usage: node a07-link-integrity.mjs --dist=/tmp/dist72/dist [--check-hash] [--json]
 */
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join, relative, dirname, extname } from 'node:path';

const args = process.argv.slice(2);
const flag = (name, fallback = null) => {
  const hit = args.find(a => a === `--${name}` || a.startsWith(`--${name}=`));
  if (!hit) return fallback;
  const eq = hit.indexOf('=');
  return eq === -1 ? true : hit.slice(eq + 1);
};
const dist = flag('dist', '/tmp/dist72/dist');
const asJson = flag('json', false) === true;
const checkHash = flag('check-hash', false) === true;

const walk = (dir, filter, out = []) => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const abs = join(dir, entry.name);
    if (entry.isDirectory()) walk(abs, filter, out);
    else if (!filter || filter(abs)) out.push(abs);
  }
  return out;
};

const pages = walk(dist, abs => abs.endsWith('.html'));
const SKIP = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i;
const ATTRS = [
  ['a', /<a\b[^>]*\bhref\s*=\s*"([^"]*)"/gi],
  ['link', /<link\b[^>]*\bhref\s*=\s*"([^"]*)"/gi],
  ['script', /<script\b[^>]*\bsrc\s*=\s*"([^"]*)"/gi],
  ['img', /<img\b[^>]*\bsrc\s*=\s*"([^"]*)"/gi],
  ['source', /<source\b[^>]*\bsrc\s*=\s*"([^"]*)"/gi],
];
const IMAGE_EXT = /\.(png|jpe?g|webp|gif|svg|ico|avif)$/i;

const resolveTo = (fromPage, url) => {
  const clean = url.split('#')[0].split('?')[0];
  if (!clean) return null;
  const wantsDir = clean.endsWith('/');
  let path = clean.startsWith('/') ? clean : '/' + relative(dist, join(dirname(fromPage), clean));
  // collapse ./ and ../ that relative() may leave
  const parts = [];
  for (const seg of path.split('/')) {
    if (seg === '..') parts.pop();
    else if (seg && seg !== '.') parts.push(seg);
  }
  path = '/' + parts.join('/');
  // A trailing slash must survive the collapse: '/a/' is the directory route
  // and its document is '/a/index.html'. Dropping the slash made the checker
  // accept the bare directory as a "hit" and skip the fragment check.
  if (wantsDir) return [path + '/index.html'];
  const candidates = [path];
  if (!extname(path)) { candidates.push(path + '/index.html', path + '.html'); }
  return candidates;
};

const broken = [];
const stats = { pages: pages.length, refs: 0, external: 0, internal: 0, resolved: 0, broken: 0 };
const byKind = {};
const hashMisses = [];

for (const page of pages) {
  const html = readFileSync(page, 'utf8');
  const route = '/' + relative(dist, page).split('\\').join('/').replace(/index\.html$/, '');
  for (const [kind, re] of ATTRS) {
    for (const m of html.matchAll(re)) {
      const raw = m[1].trim();
      if (!raw || raw === '/' && kind !== 'a') { /* keep root link */ }
      if (!raw || SKIP.test(raw)) { if (/^https?:|^\/\//i.test(raw)) stats.external++; continue; }
      if (/^(mailto:|tel:|javascript:|data:|blob:)/i.test(raw)) continue;
      stats.refs++;
      stats.internal++;
      // same-page fragment: target is the page itself
      if (raw.startsWith('#')) {
        stats.fragments = (stats.fragments ?? 0) + 1;
        const fragment = decodeURIComponent(raw.slice(1));
        if (fragment) {
          const idRe = new RegExp(`id="${fragment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`);
          if (!idRe.test(html)) hashMisses.push({ from: route, to: raw });
        }
        continue;
      }
      const candidates = resolveTo(page, raw);
      if (!candidates) continue;
      const hit = candidates.find(c => existsSync(join(dist, c)));
      if (hit) {
        stats.resolved++;
        if (checkHash && raw.includes('#')) {
          stats.fragments = (stats.fragments ?? 0) + 1;
          const fragment = decodeURIComponent(raw.split('#')[1] || '');
          let hitFile = hit;
          if (hitFile.endsWith('/')) hitFile += 'index.html';
          else if (!extname(hitFile) && existsSync(join(dist, hitFile + '/index.html'))) hitFile += '/index.html';
          const target = join(dist, hitFile);
          if (fragment && hitFile.endsWith('.html')) {
            const body = readFileSync(target, 'utf8');
            const idRe = new RegExp(`id="${fragment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`);
            if (!idRe.test(body)) hashMisses.push({ from: route, to: raw });
          }
        }
        continue;
      }
      stats.broken++;
      byKind[kind] = (byKind[kind] ?? 0) + 1;
      broken.push({ from: route, kind, href: raw, tried: candidates.slice(0, 2) });
    }
  }
}

// ---- URLs carried inside the consumed data files ---------------------------
// The eight files that the site actually fetches also contain site paths
// (article urls, cover images). A stale one is a 404 behind a click that the
// page never prints as an <a>.
const DATA_CONSUMERS = [
  'data/scripture-search-index.json', 'data/glossary.json', 'data/relations.compiled.json',
  'data/search-manifest.json', 'data/original-words.json', 'data/links-graph.json',
  'data/series.json', 'data/glossary-policy.json',
];
const PATHLIKE = /^\/[A-Za-z0-9][\w\-./%]*$/;
const dataRefs = [];
const dataBroken = [];
const collectPaths = (value, file, keyPath) => {
  if (typeof value === 'string') {
    if (!PATHLIKE.test(value)) return;
    if (!(value.endsWith('/') || extname(value.split('?')[0]))) return;
    if (value.startsWith('//')) return;
    dataRefs.push({ file, key: keyPath, url: value });
    const candidates = resolveTo(join(dist, 'index.html'), value);
    if (!candidates.some(c => existsSync(join(dist, c)))) dataBroken.push({ file, key: keyPath, url: value });
    return;
  }
  if (Array.isArray(value)) { value.forEach((v, i) => collectPaths(v, file, `${keyPath}[${i}]`)); return; }
  if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) collectPaths(v, file, keyPath ? `${keyPath}.${k}` : k);
  }
};
if (flag('data', true) !== false) {
  for (const rel of DATA_CONSUMERS) {
    const abs = join(dist, rel);
    if (!existsSync(abs)) continue;
    collectPaths(JSON.parse(readFileSync(abs, 'utf8')), rel, '');
  }
}

const group = list => {
  const map = new Map();
  for (const item of list) {
    const key = item.href;
    const cur = map.get(key) ?? { href: key, kind: item.kind, pages: 0, examples: [] };
    cur.pages++;
    if (cur.examples.length < 3) cur.examples.push(item.from);
    map.set(key, cur);
  }
  return [...map.values()].sort((a, b) => b.pages - a.pages);
};

const report = {
  dist,
  stats,
  brokenByKind: byKind,
  distinctBrokenTargets: group(broken),
  dataUrls: { refs: dataRefs.length, broken: dataBroken.length },
  dataBroken: dataBroken.slice(0, 40),
  hash: checkHash ? { checked: stats.fragments ?? 0, misses: hashMisses.length, sample: hashMisses.slice(0, 30) } : null,
};

if (asJson) {
  console.log(JSON.stringify(report, null, 2));
} else {
  const s = report.stats;
  console.log(`pages ${s.pages}; internal refs ${s.internal} (external ${s.external}); resolved ${s.resolved}; broken ${s.broken}`);
  if (s.broken) {
    console.log(`broken by element: ${Object.entries(byKind).map(([k, v]) => `${k} ${v}`).join(', ')}`);
    console.log('\ndistinct broken targets (by number of pages linking to them):');
    for (const t of report.distinctBrokenTargets.slice(0, 30)) {
      console.log(`  ${String(t.pages).padStart(4)}  ${t.kind.padEnd(6)} ${t.href}`);
      console.log(`        e.g. ${t.examples.join('  ')}`);
    }
  }
  console.log(`data urls: ${report.dataUrls.refs} checked, ${report.dataUrls.broken} missing`);
  for (const b of report.dataBroken.slice(0, 20)) console.log(`  ${b.url}  (${b.file} → ${b.key})`);
  if (checkHash) console.log(`hash targets missing: ${report.hash.misses} of ${report.hash.checked}`);
  for (const h of (report.hash?.sample ?? []).slice(0, 15)) console.log(`  #${h.to.slice(-40)}  from ${h.from}`);
}
