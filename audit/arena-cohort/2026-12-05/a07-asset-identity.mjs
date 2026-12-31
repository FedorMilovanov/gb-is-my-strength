#!/usr/bin/env node
/*
 * A07 round 77 — cache identity and asset graph of the built site.
 *
 * The build's own contract (`scripts/astro-cache-bust-postbuild.js`) says the
 * `?v=` token of a governed asset is the first 8 hex of the md5 of that asset's
 * file. This checker does not trust that pass: it recomputes the digest from the
 * shipped bytes and compares.
 *
 *   1. token      — every `?v=TOKEN` reference resolves to a file whose md5-8
 *                   equals TOKEN.
 *   2. coverage   — every referenced asset path exists in dist.
 *   3. skew       — the same path is referenced with more than one token.
 *   4. orphans    — a shipped asset file is named nowhere in the built corpus.
 *   5. registry   — a tokenised reference points at a file that the governed
 *                   registry does not own (its token can only be stale).
 *   6. payload    — per page: bytes of blocking CSS and of blocking JS.
 *
 * Usage: node a07-asset-identity.mjs --dist=/path/dist [--repo=/path/repo] [--json=out.json]
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';

const args = process.argv.slice(2);
const opt = (name, dflt = null) => {
  const hit = args.find((a) => a === `--${name}` || a.startsWith(`--${name}=`));
  if (!hit) return dflt;
  if (hit === `--${name}`) return true;
  return hit.slice(name.length + 3);
};
const DIST = opt('dist');
const REPO = opt('repo', null);
if (!DIST || !fs.existsSync(DIST)) {
  console.error('usage: node a07-asset-identity.mjs --dist=/path/dist [--repo=/path/repo] [--json=out.json]');
  process.exit(2);
}

const digest = (abs) => {
  const buf = fs.readFileSync(abs);
  return {
    md5_8: crypto.createHash('md5').update(buf).digest('hex').slice(0, 8),
    sha256: crypto.createHash('sha256').update(buf).digest('hex'),
  };
};
const TEXT_EXT = new Set(['.html', '.css', '.js', '.mjs', '.xml', '.txt', '.json', '.webmanifest', '.svg']);

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}
const allFiles = walk(DIST);
const rel = (p) => path.relative(DIST, p).split(path.sep).join('/');
const textFiles = allFiles.filter((f) => TEXT_EXT.has(path.extname(f).toLowerCase()));
const corpus = new Map(textFiles.map((f) => [rel(f), fs.readFileSync(f, 'utf8')]));

/* ---------- governed registry ---------- */
let registry = null;
if (REPO) {
  const mod = path.join(REPO, 'scripts/cache-bust-assets.js');
  if (fs.existsSync(mod)) {
    const require_ = createRequire(import.meta.url);
    registry = new Set(require_(mod).ASSETS || []);
  }
}

/* ---------- collect references ---------- */
const refs = []; // {from, raw, path, token}
const pushRef = (from, raw) => {
  if (!raw || /^(data:|mailto:|tel:|javascript:|about:|blob:|#)/i.test(raw) || /^https?:/i.test(raw)) return;
  if (raw.includes('${') || raw.includes('%23')) return; /* template literals and encoded fragments are not assets */
  const [p, q] = raw.split('#')[0].split('?');
  if (!p) return;
  const token = q && /(^|&)v=([^&]+)/.test(q) ? q.match(/(?:^|&)v=([^&]+)/)[1] : null;
  refs.push({ from, raw, path: p, token });
};

for (const [name, body] of corpus) {
  const ext = path.extname(name).toLowerCase();
  if (ext === '.html') {
    for (const m of body.matchAll(/(?:src|href)\s*=\s*["']([^"']+)["']/gi)) pushRef(name, m[1]);
    for (const m of body.matchAll(/<link\b[^>]*\bhref=["']([^"']+)["']/gi)) pushRef(name, m[1]);
    for (const m of body.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/gi)) pushRef(name, m[1]);
    for (const m of body.matchAll(/\bsrcset\s*=\s*["']([^"']+)["']/gi)) {
      for (const candidate of m[1].split(',')) {
        const url = candidate.trim().split(/\s+/)[0];
        if (url) pushRef(name, url);
      }
    }
    for (const m of body.matchAll(/\bposter\s*=\s*["']([^"']+)["']/gi)) pushRef(name, m[1]);
  } else if (ext === '.css') {
    for (const m of body.matchAll(/url\(\s*["']?([^"')]+?)["']?\s*\)/gi)) pushRef(name, m[1]);
    for (const m of body.matchAll(/@import\s+(?:url\()?["']([^"']+)["']/gi)) pushRef(name, m[1]);
  } else if (ext === '.js' || ext === '.mjs') {
    for (const m of body.matchAll(/["'`]((?:\.{0,2}\/)?(?:css|js|fonts|icons|images|_astro)\/[^"'`?#]+\.(?:css|js|mjs|woff2?|png|jpe?g|webp|svg|gif|ico))["'`]/gi)) {
      pushRef(name, m[1]);
    }
  } else if (ext === '.xml' || ext === '.txt' || ext === '.webmanifest') {
    for (const m of body.matchAll(/["'(\s](https:\/\/gospod-bog\.ru\/[^"')\s]+)/gi)) pushRef(name, m[1].replace('https://gospod-bog.ru', ''));
  }
}

const resolveAny = (from, p) => {
  if (p.startsWith('/')) return [path.join(DIST, p.slice(1))];
  /* a bare path inside CSS is relative to the stylesheet; inside a JS bundle it is
   * usually rooted at the site. Try both and accept the first that exists. */
  const candidates = [path.join(DIST, path.dirname(from), p), path.join(DIST, p)];
  return candidates;
};
const resolveRef = (from, p) => {
  const candidates = resolveAny(from, p);
  return candidates.find((c) => fs.existsSync(c)) || candidates[0];
};

/* ---------- 1–3, 5: token correctness, existence, skew, registry ---------- */
const tokenChecks = new Map(); // path -> {tokens:Set, computed, exists, governed, refs}
const missing = [];
const missingSeen = new Set();
for (const r of refs) {
  const abs = resolveRef(r.from, r.path);
  const key = rel(abs);
  if (!tokenChecks.has(key)) {
    tokenChecks.set(key, {
      path: key,
      exists: fs.existsSync(abs),
      computed: fs.existsSync(abs) && /\.(css|js|mjs|woff2?|png|jpe?g|webp|svg|gif|ico)$/i.test(key) ? digest(abs) : null,
      governed: registry ? registry.has(key) : null,
      tokens: new Set(),
      refs: [],
    });
  }
  const rec = tokenChecks.get(key);
  if (r.token) rec.tokens.add(r.token);
  rec.refs.push(r.from);
  if (!rec.exists) {
    const id = `${r.from}\u0000${key}`;
    if (!missingSeen.has(id)) {
      missingSeen.add(id);
      missing.push({ from: r.from, ref: r.raw, path: key });
    }
  }
}

const tokenMismatch = [];
const tokenSkew = [];
const ungovernedTokens = [];
for (const rec of tokenChecks.values()) {
  if (!rec.exists) continue;
  if (rec.tokens.size > 1) tokenSkew.push({ path: rec.path, tokens: [...rec.tokens] });
  if (!rec.tokens.size) continue;
  for (const t of rec.tokens) {
    if (rec.computed === null) continue;
    if (t === rec.computed.md5_8 || t === rec.computed.sha256) continue;
    tokenMismatch.push({
      path: rec.path,
      token: t,
      md5_8: rec.computed.md5_8,
      sha256: rec.computed.sha256,
      referencedFrom: [...new Set(rec.refs)].slice(0, 3),
    });
  }
  if (rec.governed === false) {
    const kinds = [...rec.tokens].map((t) =>
      rec.computed && t === rec.computed.md5_8 ? 'md5-8' : rec.computed && t === rec.computed.sha256 ? 'sha256' : 'unknown',
    );
    ungovernedTokens.push({ path: rec.path, tokens: [...rec.tokens], tokenKind: [...new Set(kinds)], md5_8: rec.computed?.md5_8 ?? null });
  }
}

/* ---------- 4: orphans ---------- */
const ASSET_DIRS = ['css', 'js', 'fonts', 'icons', 'images', '_astro', 'karty/_engine', 'karty/_shared'];
const assetFiles = allFiles.filter((f) => ASSET_DIRS.some((d) => rel(f) === d || rel(f).startsWith(`${d}/`)));
const orphans = [];
let orphanBytes = 0;
for (const f of assetFiles) {
  const name = rel(f);
  const base = path.basename(name);
  let named = false;
  for (const [other, body] of corpus) {
    if (other === name) continue;
    if (body.includes(name) || body.includes(base)) {
      named = true;
      break;
    }
  }
  if (!named) {
    const bytes = fs.statSync(f).size;
    orphans.push({ path: name, bytes });
    orphanBytes += bytes;
  }
}

/* ---------- 6: per-page blocking payload ---------- */
const pages = [];
for (const [name, body] of corpus) {
  if (!name.endsWith('.html')) continue;
  let css = 0;
  let js = 0;
  const seenCss = new Set();
  const seenJs = new Set();
  for (const m of body.matchAll(/<link\b[^>]*>/gi)) {
    const tag = m[0];
    if (!/rel=["']stylesheet["']/i.test(tag)) continue;
    const href = (tag.match(/href=["']([^"']+)["']/i) || [])[1];
    if (!href || seenCss.has(href)) continue;
    seenCss.add(href);
    const abs = resolveRef(name, href.split('?')[0]);
    if (fs.existsSync(abs)) css += fs.statSync(abs).size;
  }
  for (const m of body.matchAll(/<script\b[^>]*>/gi)) {
    const tag = m[0];
    const src = (tag.match(/src=["']([^"']+)["']/i) || [])[1];
    if (!src) continue;
    const blocking = !/\b(defer|async)\b/i.test(tag) && !/type=["']module["']/i.test(tag);
    if (!blocking || seenJs.has(src)) continue;
    seenJs.add(src);
    const abs = resolveRef(name, src.split('?')[0]);
    if (fs.existsSync(abs)) js += fs.statSync(abs).size;
  }
  pages.push({ page: name, blockingCssBytes: css, blockingJsBytes: js, blockingTotal: css + js, stylesheets: seenCss.size, blockingScripts: seenJs.size });
}
pages.sort((a, b) => b.blockingTotal - a.blockingTotal);

const out = {
  generatedAt: new Date().toISOString(),
  dist: DIST,
  registryLoaded: Boolean(registry),
  registrySize: registry ? registry.size : 0,
  filesScanned: allFiles.length,
  textFilesScanned: textFiles.length,
  references: refs.length,
  referencedPaths: tokenChecks.size,
  tokenisedPaths: [...tokenChecks.values()].filter((r) => r.tokens.size).length,
  summary: {
    missingRefs: missing.length,
    tokenMismatches: tokenMismatch.length,
    tokenSkew: tokenSkew.length,
    ungovernedTokenised: ungovernedTokens.length,
    orphanFiles: orphans.length,
    orphanBytes,
    pages: pages.length,
  },
  missing,
  tokenMismatch,
  tokenSkew,
  ungovernedTokens,
  orphans: orphans.sort((a, b) => b.bytes - a.bytes),
  pages: pages.slice(0, 15),
};

const jsonOut = opt('json');
if (jsonOut) {
  const target = jsonOut === true ? 'a07-asset-identity.json' : jsonOut;
  fs.writeFileSync(target, JSON.stringify(out, null, 1));
  console.error(`wrote ${target}`);
}

console.log('== A07 asset identity (dist) ==');
console.log(`files ${out.filesScanned}, text ${out.textFilesScanned}, references ${out.references}, referenced paths ${out.referencedPaths}, tokenised ${out.tokenisedPaths}`);
console.log(`registry ${registry ? `${out.registrySize} governed assets` : 'not loaded (pass --repo)'}`);
for (const [k, v] of Object.entries(out.summary)) console.log(`${k.padEnd(24)} ${v}`);

const show = (title, list, n = 10) => {
  if (!list.length) return;
  console.log(`\n-- ${title} (${list.length}) --`);
  for (const x of list.slice(0, n)) console.log(JSON.stringify(x));
};
show('missing references', missing);
show('token mismatches', tokenMismatch, 20);
show('token skew', tokenSkew);
show('ungoverned tokenised assets', ungovernedTokens, 20);
show('orphan assets', out.orphans, 15);
if (pages.length) {
  console.log('\n-- heaviest blocking payloads --');
  for (const p of pages.slice(0, 8)) console.log(`${String(p.blockingTotal).padStart(8)}  css ${String(p.blockingCssBytes).padStart(6)}  js ${String(p.blockingJsBytes).padStart(6)}  ${p.page}`);
}
process.exit(0);
