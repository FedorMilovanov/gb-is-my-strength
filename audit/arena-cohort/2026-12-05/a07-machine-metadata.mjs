#!/usr/bin/env node
/*
 * A07 round 76 — machine-metadata agreement on the built site.
 *
 * Scope: the metadata layer that search engines, feed readers and assistive
 * tech consume, checked against the files that actually exist in `dist`.
 * This is not a page-copy audit.
 *
 *   1. JSON-LD integrity   — parse, @context, per-node @type, duplicate @id,
 *                            dangling internal @id references, every internal
 *                            URL resolves to a file, date ordering.
 *   2. Carrier agreement   — for each page the same fact is asserted in several
 *                            places: <link rel=canonical>, og:url, JSON-LD `url`,
 *                            JSON-LD Article url; and for dates: JSON-LD
 *                            datePublished/dateModified, meta article:*_time,
 *                            <time datetime> and the <time> text the reader sees.
 *   3. Identity            — duplicate DOM ids per page, <img> without alt,
 *                            <html lang>.
 *
 * Usage: node a07-machine-metadata.mjs --dist=/path/to/dist --json[=out.json]
 */
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (name, dflt = null) => {
  const hit = args.find((a) => a === `--${name}` || a.startsWith(`--${name}=`));
  if (!hit) return dflt;
  if (hit === `--${name}`) return true;
  return hit.slice(name.length + 3);
};
const DIST = opt('dist');
if (!DIST || !fs.existsSync(DIST)) {
  console.error('usage: node a07-machine-metadata.mjs --dist=/path/to/dist [--json=out.json]');
  process.exit(2);
}
const ORIGIN = 'https://gospod-bog.ru';
const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name.endsWith('.html')) out.push(p);
  }
  return out;
}

const files = walk(DIST).sort();
const rel = (p) => path.relative(DIST, p).split(path.sep).join('/');

function resolveInternal(u) {
  if (typeof u !== 'string') return 'not-a-url';
  if (/^(mailto:|tel:|data:)/.test(u)) return 'ok-nonhttp';
  if (u.startsWith('#')) return 'ok-fragment';
  if (/^https?:\/\//.test(u)) {
    if (!u.startsWith(ORIGIN)) return 'off-origin';
    let p = u.slice(ORIGIN.length).split('#')[0].split('?')[0];
    if (p === '' || p === '/') p = '/index.html';
    if (p.endsWith('/')) p += 'index.html';
    return fs.existsSync(path.join(DIST, p)) ? 'ok' : `missing:${p}`;
  }
  // relative
  const base = u.split('#')[0].split('?')[0];
  if (!base) return 'ok-fragment';
  return fs.existsSync(path.join(DIST, path.dirname('') , base.replace(/^\//, ''))) ? 'ok' : `missing:${base}`;
}

/* Moscow-time calendar day, because the site renders Russian dates in MSK. */
function mskParts(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const m = new Date(d.getTime() + 3 * 3600e3);
  return { y: m.getUTCFullYear(), mo: m.getUTCMonth(), d: m.getUTCDate() };
}
function mskDayText(iso) {
  const p = mskParts(iso);
  return p ? `${p.d} ${MONTHS_GEN[p.mo]} ${p.y}` : null;
}
/* How precise is an ISO-ish value: date | month | year | instant */
function precision(iso) {
  if (!iso) return 'none';
  if (/^\d{4}$/.test(iso)) return 'year';
  if (/^\d{4}-\d{2}$/.test(iso)) return 'month';
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return 'day';
  return 'instant';
}
const normSpace = (s) => s.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
const stripSuffix = (s) => normSpace(s).replace(/\s*г\.$/u, '').trim();

/* pass 1 — every @id declared anywhere in the build, so a cross-document
 * reference such as Article.editor -> /about/#person is not a dangling node */
const declaredIds = new Set();
for (const abs of files) {
  const html = fs.readFileSync(abs, 'utf8');
  for (const b of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    let parsed;
    try { parsed = JSON.parse(b[1].trim()); } catch { continue; }
    const scan = (o) => {
      if (Array.isArray(o)) return o.forEach(scan);
      if (!o || typeof o !== 'object') return;
      if (typeof o['@id'] === 'string' && o['@type']) declaredIds.add(o['@id']);
      for (const v of Object.values(o)) scan(v);
    };
    scan(parsed);
  }
}

const report = {
  generatedAt: new Date().toISOString(),
  origin: ORIGIN,
  pages: files.length,
  jsonld: { externalUrls: new Set(), blocks: 0, nodes: 0, parseErrors: [], missingContext: [], nodesWithoutType: [], duplicateIds: [], danglingRefs: [], urlProblems: [], dateOrderErrors: [], dateUnparsable: [], types: {} },
  carriers: { canonicalMismatch: [], ogUrlMismatch: [], articleUrlMismatch: [], dateCarrierDisagreement: [], descriptionDisagreement: [] },
  dateline: { timeElements: 0, agreed: 0, coarsePrecision: 0, disagreements: [] },
  identity: { duplicateIdPages: [], duplicateIds: 0, imgTotal: 0, imgNoAlt: [], htmlWithoutLang: [] },
  pagesWithoutJsonLd: [],
};

const PURCHASE = new Set(['Article', 'NewsArticle', 'BlogPosting', 'ScholarlyArticle', 'TechArticle', 'Report']);

for (const abs of files) {
  const f = rel(abs);
  const html = fs.readFileSync(abs, 'utf8');

  /* ---------- identity ---------- */
  const idAttr = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  const idCount = new Map();
  for (const id of idAttr) idCount.set(id, (idCount.get(id) || 0) + 1);
  const dup = [...idCount].filter(([, n]) => n > 1);
  if (dup.length) {
    report.identity.duplicateIdPages.push({ page: f, ids: dup.map(([k, n]) => `${k}×${n}`) });
    report.identity.duplicateIds += dup.length;
  }
  const imgs = [...html.matchAll(/<img\b[^>]*>/g)].map((m) => m[0]);
  for (const tag of imgs) {
    report.identity.imgTotal += 1;
    if (!/\salt=/i.test(tag)) report.identity.imgNoAlt.push({ page: f, tag: tag.slice(0, 160) });
  }
  if (!/<html\b[^>]*\blang=/i.test(html)) report.identity.htmlWithoutLang.push(f);

  /* ---------- canonical / og:url ---------- */
  const canonical = (html.match(/<link\s+rel=["']canonical["'][^>]*href=["']([^"']+)["']/i) || [])[1] || null;
  const ogUrl = (html.match(/<meta\s+property=["']og:url["'][^>]*content=["']([^"']+)["']/i) || [])[1] || null;
  const metaDesc = (html.match(/<meta\s+name=["']description["'][^>]*content=["']([^"']*)["']/i) || [])[1] || null;

  /* ---------- JSON-LD ---------- */
  const blocks = [...html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  if (!blocks.length) report.pagesWithoutJsonLd.push(f);
  const pageIds = new Set();
  const pageNodes = [];
  let articleNode = null;

  for (const b of blocks) {
    report.jsonld.blocks += 1;
    let parsed;
    try {
      parsed = JSON.parse(b[1].trim());
    } catch (e) {
      report.jsonld.parseErrors.push({ page: f, message: e.message.slice(0, 160) });
      continue;
    }
    if (parsed['@context'] !== 'https://schema.org' && parsed['@context'] !== 'https://schema.org/') {
      report.jsonld.missingContext.push({ page: f, context: parsed['@context'] ?? null });
    }
    const nodes = parsed['@graph'] || [parsed];
    for (const n of nodes) {
      pageNodes.push(n);
      report.jsonld.nodes += 1;
      const types = [].concat(n['@type'] || []).filter(Boolean);
      if (!types.length) report.jsonld.nodesWithoutType.push({ page: f, id: n['@id'] || null });
      for (const t of types) report.jsonld.types[t] = (report.jsonld.types[t] || 0) + 1;
      if (n['@id']) {
        if (pageIds.has(n['@id'])) report.jsonld.duplicateIds.push({ page: f, id: n['@id'] });
        pageIds.add(n['@id']);
      }
      if (types.some((t) => PURCHASE.has(t))) {
        articleNode = articleNode ? [articleNode, n] : n;
      }
    }
  }
  report.carriers.articleUrlMismatch.push(...[]); // initialised below

  /* URLs inside JSON-LD */
  const seenUrl = new Set();
  const visit = (o, key = null) => {
    if (Array.isArray(o)) return o.forEach((x) => visit(x, key));
    if (!o || typeof o !== 'object') return;
    for (const [k, v] of Object.entries(o)) {
      if ((k === 'url' || k === 'contentUrl' || k === 'item' || k === '@id') && typeof v === 'string') {
        seenUrl.add(v);
      }
      visit(v, k);
    }
  };
  visit(pageNodes);
  for (const u of seenUrl) {
    const r = resolveInternal(u);
    if (r !== 'ok' && r !== 'ok-nonhttp' && r !== 'ok-fragment' && r !== 'off-origin') {
      report.jsonld.urlProblems.push({ page: f, url: u, result: r });
    }
    if (r === 'off-origin') {
      report.jsonld.externalUrls.add(u.replace(/^(https?:\/\/)?([^/]+).*$/, '$2'));
    }
  }
  /* dangling @id references: an object that is only {"@id": X} where X is not declared here */
  const walkRefs = (o) => {
    if (Array.isArray(o)) return o.forEach(walkRefs);
    if (!o || typeof o !== 'object') return;
    const keys = Object.keys(o);
    if (keys.length === 1 && keys[0] === '@id' && typeof o['@id'] === 'string' && o['@id'].startsWith(ORIGIN)) {
      if (!pageIds.has(o['@id']) && !declaredIds.has(o['@id'])) report.jsonld.danglingRefs.push({ page: f, ref: o['@id'] });
    }
    for (const v of Object.values(o)) walkRefs(v);
  };
  walkRefs(pageNodes);

  /* date ordering inside JSON-LD */
  for (const n of pageNodes) {
    const { datePublished: p, dateModified: m } = n;
    for (const [k, v] of [['datePublished', p], ['dateModified', m]]) {
      if (v && Number.isNaN(new Date(v).getTime())) report.jsonld.dateUnparsable.push({ page: f, field: k, value: v });
    }
    if (p && m) {
      const dp = new Date(p), dm = new Date(m);
      if (!Number.isNaN(dp) && !Number.isNaN(dm) && dm < dp) {
        report.jsonld.dateOrderErrors.push({ page: f, datePublished: p, dateModified: m });
      }
    }
  }

  /* ---------- carrier agreement ---------- */
  const art = Array.isArray(articleNode) ? articleNode[0] : articleNode;
  if (canonical && ogUrl && canonical !== ogUrl) {
    report.carriers.ogUrlMismatch.push({ page: f, canonical, ogUrl });
  }
  if (art && canonical) {
    const ju = art.url || (art.mainEntityOfPage && art.mainEntityOfPage['@id']);
    if (ju && ju !== canonical) report.carriers.articleUrlMismatch.push({ page: f, canonical, jsonld: ju });
    if (metaDesc && art.description && normSpace(metaDesc) !== normSpace(art.description)) {
      report.carriers.descriptionDisagreement.push({ page: f, meta: metaDesc, jsonld: art.description });
    }
  }

  const metaPub = (html.match(/<meta\s+property=["']article:published_time["'][^>]*content=["']([^"']+)["']/i) || [])[1] || null;
  const metaMod = (html.match(/<meta\s+property=["']article:modified_time["'][^>]*content=["']([^"']+)["']/i) || [])[1] || null;
  const jldPub = art?.datePublished || null;
  const jldMod = art?.dateModified || null;
  const instant = (v) => (v ? new Date(v).getTime() : null);
  if (instant(metaPub) !== null && instant(jldPub) !== null && instant(metaPub) !== instant(jldPub)) {
    report.carriers.dateCarrierDisagreement.push({ page: f, field: 'published', meta: metaPub, jsonld: jldPub });
  }
  if (instant(metaMod) !== null && instant(jldMod) !== null && instant(metaMod) !== instant(jldMod)) {
    report.carriers.dateCarrierDisagreement.push({ page: f, field: 'modified', meta: metaMod, jsonld: jldMod });
  }

  /* ---------- <time> text vs datetime ---------- */
  for (const m of html.matchAll(/<time\b([^>]*)>([^<]*)<\/time>/gi)) {
    const dt = (m[1].match(/datetime=["']([^"']*)["']/i) || [])[1];
    if (!dt) continue;
    report.dateline.timeElements += 1;
    const text = stripSuffix(m[2]);
    const prec = precision(dt);
    if (prec === 'year') {
      if (text === dt) report.dateline.coarsePrecision += 1;
      else report.dateline.disagreements.push({ page: f, datetime: dt, text, kind: 'year-precision' });
      continue;
    }
    if (prec === 'month') {
      const p = mskParts(`${dt}-01T00:00:00Z`);
      const monthOnly = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'][p.mo];
      const alt = MONTHS_GEN[p.mo];
      const okMonth = new RegExp(`^(${alt}|${alt.slice(0, 3)}\\.?)\\s+${p.y}$`, 'u').test(text);
      if (okMonth) report.dateline.coarsePrecision += 1;
      else report.dateline.disagreements.push({ page: f, datetime: dt, text, kind: 'month-precision' });
      continue;
    }
    const want = mskDayText(dt);
    if (text === want) {
      report.dateline.agreed += 1;
      continue;
    }
    report.dateline.disagreements.push({
      page: f,
      datetime: dt,
      text,
      kind: 'day',
      expectedText: want,
      slot: (m[1].match(/data-editorial-slot=["']([^"']+)["']/i) || [])[1] || null,
    });
  }
}

/* remove the placeholder push above if it ever fires */
report.carriers.articleUrlMismatch = report.carriers.articleUrlMismatch.filter(Boolean);

const out = {
  ...report,
  jsonld: { ...report.jsonld, externalUrls: [...report.jsonld.externalUrls].sort() },
  summary: {
    pages: report.pages,
    jsonldBlocks: report.jsonld.blocks,
    jsonldNodes: report.jsonld.nodes,
    jsonldParseErrors: report.jsonld.parseErrors.length,
    jsonldMissingContext: report.jsonld.missingContext.length,
    jsonldNodesWithoutType: report.jsonld.nodesWithoutType.length,
    jsonldDuplicateIds: report.jsonld.duplicateIds.length,
    jsonldDanglingRefs: report.jsonld.danglingRefs.length,
    jsonldUrlProblems: report.jsonld.urlProblems.length,
    jsonldDateOrderErrors: report.jsonld.dateOrderErrors.length,
    jsonldDateUnparsable: report.jsonld.dateUnparsable.length,
    canonicalVsOgUrl: report.carriers.ogUrlMismatch.length,
    canonicalVsJsonLdUrl: report.carriers.articleUrlMismatch.length,
    descriptionDisagreement: report.carriers.descriptionDisagreement.length,
    dateCarrierDisagreement: report.carriers.dateCarrierDisagreement.length,
    timeElements: report.dateline.timeElements,
    timeAgreed: report.dateline.agreed,
    timeCoarse: report.dateline.coarsePrecision,
    timeDisagreements: report.dateline.disagreements.length,
    timeDayDisagreements: report.dateline.disagreements.filter((d) => d.kind === 'day').length,
    duplicateIdPages: report.identity.duplicateIdPages.length,
    imgTotal: report.identity.imgTotal,
    imgNoAlt: report.identity.imgNoAlt.length,
    htmlWithoutLang: report.identity.htmlWithoutLang.length,
    pagesWithoutJsonLd: report.pagesWithoutJsonLd.length,
  },
};

const jsonOut = opt('json');
if (jsonOut) {
  const target = jsonOut === true ? 'a07-machine-metadata.json' : jsonOut;
  fs.writeFileSync(target, JSON.stringify(out, null, 1));
  console.error(`wrote ${target}`);
}

const s = out.summary;
console.log('== A07 machine metadata (dist) ==');
for (const [k, v] of Object.entries(s)) console.log(`${k.padEnd(28)} ${v}`);

const show = (title, list, n = 8) => {
  if (!list.length) return;
  console.log(`\n-- ${title} (${list.length}) --`);
  for (const x of list.slice(0, n)) console.log(JSON.stringify(x));
};
show('JSON-LD parse errors', out.jsonld.parseErrors);
show('missing @context', out.jsonld.missingContext);
show('nodes without @type', out.jsonld.nodesWithoutType);
show('duplicate @id', out.jsonld.duplicateIds);
show('dangling @id refs', out.jsonld.danglingRefs);
show('URL problems', out.jsonld.urlProblems);
show('date order', out.jsonld.dateOrderErrors);
show('canonical vs og:url', out.carriers.ogUrlMismatch);
show('canonical vs JSON-LD url', out.carriers.articleUrlMismatch);
show('description meta vs JSON-LD', out.carriers.descriptionDisagreement);
show('date carriers (meta vs JSON-LD)', out.carriers.dateCarrierDisagreement);
show('time datetime vs text', out.dateline.disagreements, 40);
show('pages without JSON-LD', out.pagesWithoutJsonLd);

const day = out.dateline.disagreements.filter((d) => d.kind === 'day');
if (day.length) {
  console.log(`\n== day-level <time> disagreements: ${day.length} elements on ${new Set(day.map((d) => d.page)).size} pages ==`);
  for (const d of day) console.log(`${d.page}  ${d.datetime}  text="${d.text}"  expected="${d.expectedText}"  slot=${d.slot}`);
}
process.exit(0);
