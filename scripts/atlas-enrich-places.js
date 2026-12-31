#!/usr/bin/env node
/**
 * atlas-enrich-places.js — обогащение draft-реестра мест данными OpenBible (KA-2b).
 *
 * Вход:
 *   data/atlas/places-draft.json      — черновой реестр (atlas-extract-places.js)
 *   data/atlas/openbible-mapping.json — курируемый мэппинг id → url_slug (+noMatch)
 *   .cache/openbible/{ancient,modern}.jsonl — снапшот OpenBible Bible Geocoding Data
 *     (github.com/openbibleinfo/Bible-Geocoding-Data, CC BY 4.0, snapshot 2021-11).
 *     Если кэша нет — скрипт сообщает команду для скачивания (сеть намеренно
 *     не используется автоматически: build должен быть детерминирован).
 *
 * Что добавляет каждому заматченному месту:
 *   geo{lat,lng}          — координата лучшей современной идентификации (max score)
 *   identifications[]     — ВСЕ кандидаты OpenBible со статусами по словарю ATLAS-CONTRACT §3
 *                           (score→status: ≥900 consensus, ≥500 primary, ≥250 candidate,
 *                            ≥100 alternative, <100 minor) + тип области или оценка точности для точек
 *   sameAs.openbible      — url_slug; sameAs.wikidata — Q-id из linked_data (если есть)
 *   bibleRefs             — до 5 ключевых ссылок Писания
 *
 * Никакие route.json и рантайм не затрагиваются. Все записи остаются needsReview.
 * Выход: data/atlas/places-draft.json (in place) + reports/atlas-enrich.md (локальный).
 */
'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { isDeepStrictEqual } = require('node:util');

const ROOT = path.resolve(__dirname, '..');
const DRAFT = path.join(ROOT, 'data', 'atlas', 'places-draft.json');
const MAPPING = path.join(ROOT, 'data', 'atlas', 'openbible-mapping.json');
const CACHE = path.join(ROOT, '.cache', 'openbible');
const OUT_MD = path.join(ROOT, 'reports', 'atlas-enrich.md');

const OPENBIBLE_RAW = 'https://raw.githubusercontent.com/openbibleinfo/Bible-Geocoding-Data/main/data';
const ENRICH_COMMENT_MARKER = 'Обогащено atlas-enrich-places.js';
const ENRICH_COMMENT_SUFFIX =
  'Обогащено atlas-enrich-places.js из OpenBible Bible Geocoding Data (CC BY 4.0, snapshot 2021-11) — атрибуция обязательна: openbible.info.';

function writeFileAtomically(filePath, content) {
  try {
    const st = fs.lstatSync(filePath);
    if (!st.isFile()) {
      throw new Error(`target is not a regular file: ${filePath}`);
    }
  } catch (err) {
    if (!err || err.code !== 'ENOENT') throw err;
  }
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.tmp-${process.pid}-${crypto.randomBytes(6).toString('hex')}`;
  try {
    fs.writeFileSync(tmpPath, content);
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    try { fs.rmSync(tmpPath, { force: true }); } catch {}
    throw err;
  }
}

function appendUniqueNoteSegment(notes, segment) {
  const parts = typeof notes === 'string' && notes.length > 0
    ? notes.split(' | ').filter(Boolean)
    : [];
  if (!parts.includes(segment)) parts.push(segment);
  return parts.join(' | ');
}

function appendEnrichComment(existing) {
  const base = typeof existing === 'string' ? existing.trim() : '';
  if (!base) return ENRICH_COMMENT_SUFFIX;
  if (base.includes(ENRICH_COMMENT_MARKER)) return base;
  return `${base.replace(/\.$/, '')}. ${ENRICH_COMMENT_SUFFIX}`;
}

function loadJsonl(file) {
  return fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
}

function scoreToStatus(score) {
  if (score < 0) return 'rejected';
  if (score >= 900) return 'consensus';
  if (score >= 500) return 'primary';
  if (score >= 250) return 'candidate';
  if (score >= 100) return 'alternative';
  return 'minor';
}

function precisionFields(precision) {
  // Research #689. A regional point carries no measured error radius.
  // Keep the existing point/terrain estimates separate from this category.
  if (precision?.type === 'region') return { precisionType: 'region' };
  const estimates = { exact: 100, close: 1000, terrain: 5000 };
  return Object.prototype.hasOwnProperty.call(estimates, precision?.type)
    ? { accuracyMeters: estimates[precision.type] } : {};
}

function extractWikidata(linked) {
  for (const v of Object.values(linked || {})) {
    if (v && typeof v.id === 'string' && /^Q\d+$/.test(v.id)) return v.id;
  }
  return null;
}

function parseLonlat(s) {
  if (!s) return null;
  const pair = String(s).split(',');
  if (pair.length !== 2 || pair.some(part => !part.trim())) return null;
  const [lng, lat] = pair.map(Number);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat, lng };
}

// Only the winning candidate can supply the summary. A lower-ranked point
// must not silently win when the preferred identification has no coordinates.
function projectedGeo(best) {
  if (!Number.isFinite(best?.lat) || !Number.isFinite(best?.lng)) return undefined;
  const geo = { lat: best.lat, lng: best.lng };
  if (best.precisionType) geo.precisionType = best.precisionType;
  if (best.accuracyMeters) geo.accuracyMeters = best.accuracyMeters;
  return geo;
}

// Check ownership against the PREVIOUS slug and candidates, before changing
// sameAs. A bare geo, an editor's correction or extra metadata is not ours.
function refreshProjection(place, idents) {
  const prior = place.identifications;
  if (prior?.length) {
    const slug = place.sameAs?.openbible;
    const prefix = `OpenBible.info geo: ${slug} → `;
    if (!slug || !prior.every(i => i.sources?.length === 1 &&
        i.sources[0].level === 'B' && i.sources[0].ref?.startsWith(prefix))) {
      throw new Error(`atlas-enrich: ${place.id} — проверьте ручные идентификации до обновления черновика`);
    }
  }
  const ownsGeo = !Object.hasOwn(place, 'geo') ||
    isDeepStrictEqual(place.geo, projectedGeo(prior?.[0]));
  if (idents.length) place.identifications = idents;
  else delete place.identifications;
  if (ownsGeo) {
    const geo = projectedGeo(idents[0]);
    if (geo) place.geo = geo;
    else delete place.geo;
  }
}

function main() {
  for (const f of ['ancient.jsonl', 'modern.jsonl']) {
    if (!fs.existsSync(path.join(CACHE, f))) {
      console.error(`[atlas-enrich] нет кэша ${path.join('.cache/openbible', f)}.`);
      console.error(`Скачай снапшот:\n  mkdir -p .cache/openbible && curl -sSL -o .cache/openbible/${f} ${OPENBIBLE_RAW}/${f}`);
      process.exit(1);
    }
  }

  const ancient = loadJsonl(path.join(CACHE, 'ancient.jsonl'));
  const modern = loadJsonl(path.join(CACHE, 'modern.jsonl'));
  const ancBySlug = new Map(ancient.map((a) => [a.url_slug, a]));
  const modById = new Map(modern.map((m) => [m.id, m]));

  const mapping = JSON.parse(fs.readFileSync(MAPPING, 'utf8'));
  const draft = JSON.parse(fs.readFileSync(DRAFT, 'utf8'));

  // Валидация мэппинга и уникальности draft: каждый override/noMatch указывает на существующее
  // место draft, override и noMatch не пересекаются, а в draft.places нет дубликатов id.
  if (!draft || typeof draft !== 'object' || !Array.isArray(draft.places)) {
    console.error('❌ draft: ожидается объект с массивом places');
    process.exit(1);
  }
  const draftIds = new Set();
  const duplicateDraftIds = [];
  for (const p of draft.places) {
    if (!p || typeof p.id !== 'string' || !p.id) {
      console.error('❌ draft: обнаружена запись без строкового id');
      process.exit(1);
    }
    if (draftIds.has(p.id)) duplicateDraftIds.push(p.id);
    draftIds.add(p.id);
  }
  const overrides = mapping.overrides || {};
  const noMatch = mapping.noMatch || {};
  let fail = false;
  for (const dup of [...new Set(duplicateDraftIds)].sort()) {
    console.error(`❌ draft: дублирующийся id "${dup}"`);
    fail = true;
  }
  for (const [pid, slug] of Object.entries(overrides)) {
    if (!draftIds.has(pid)) { console.error(`❌ mapping: "${pid}" нет в draft-реестре`); fail = true; }
    if (!ancBySlug.has(slug)) { console.error(`❌ mapping: slug "${slug}" (для "${pid}") нет в OpenBible`); fail = true; }
    if (Object.prototype.hasOwnProperty.call(noMatch, pid)) {
      console.error(`❌ mapping: "${pid}" указан одновременно в overrides и noMatch`);
      fail = true;
    }
  }
  for (const pid of Object.keys(noMatch)) {
    if (!draftIds.has(pid)) { console.error(`❌ mapping.noMatch: "${pid}" нет в draft-реестре`); fail = true; }
  }
  if (fail) process.exit(1);

  const stats = { auto: 0, curated: 0, noMatch: 0, unmapped: [], enriched: 0, withWikidata: 0 };
  for (const p of draft.places) {
    let slug = null;
    let how = null;
    if (overrides[p.id]) { slug = overrides[p.id]; how = 'curated'; }
    else if (Object.prototype.hasOwnProperty.call(noMatch, p.id)) { how = 'noMatch'; }
    else if (ancBySlug.has(p.id)) { slug = p.id; how = 'auto'; }

    if (how === 'auto') stats.auto++;
    else if (how === 'curated') stats.curated++;
    else if (how === 'noMatch') {
      stats.noMatch++;
      refreshProjection(p, []);
      if (p.sameAs) delete p.sameAs.openbible;
      p.notes = appendUniqueNoteSegment(p.notes, `no-match: ${noMatch[p.id]}`);
      continue;
    } else { stats.unmapped.push(p.id); continue; }

    const a = ancBySlug.get(slug);

    p.sameAs = p.sameAs || {};
    // identifications из modern_associations
    const idents = [];
    for (const [mid, assoc] of Object.entries(a.modern_associations || {})) {
      const m = modById.get(mid);
      const ll = m ? parseLonlat(m.lonlat) : null;
      idents.push({
        status: scoreToStatus(assoc.score || 0),
        label: assoc.name || (m && m.friendly_id) || mid,
        ...(ll || {}),
        ...precisionFields(m?.precision),
        score: assoc.score || 0,
        sources: [{ ref: `OpenBible.info geo: ${slug} → ${assoc.url_slug || mid}`, level: 'B' }],
      });
    }
    idents.sort((x, y) => (y.score || 0) - (x.score || 0));
    refreshProjection(p, idents);

    // sameAs
    p.sameAs.openbible = slug;
    const q = extractWikidata(a.linked_data);
    if (q) { p.sameAs.wikidata = q; stats.withWikidata++; }

    // bibleRefs — до 5 ключевых ссылок
    const refs = (a.verses || []).slice(0, 5).map((v) => v.readable).filter(Boolean);
    if (refs.length && !p.bibleRefs) p.bibleRefs = refs;
  }

  // Count what is actually written, including preserved editorial coordinates.
  stats.enriched = draft.places.filter(p =>
    Number.isFinite(p.geo?.lat) && Number.isFinite(p.geo?.lng)).length;
  draft.$comment = appendEnrichComment(draft.$comment);
  draft.attribution = 'Place identifications, confidence scores and coordinates partially derived from OpenBible.info Bible Geocoding Data (https://github.com/openbibleinfo/Bible-Geocoding-Data), CC BY 4.0, snapshot 2021-11.';
  draft.stats = draft.stats || {};
  draft.stats.enrichment = {
    matchedAuto: stats.auto,
    matchedCurated: stats.curated,
    noMatchDocumented: stats.noMatch,
    unmapped: stats.unmapped.length,
    withGeo: stats.enriched,
    withWikidata: stats.withWikidata,
  };

  const lines = [];
  lines.push('# Atlas enrich — обогащение реестра из OpenBible (KA-2b)');
  lines.push('');
  lines.push(`| метрика | значение |`);
  lines.push(`|---|---|`);
  lines.push(`| авто-мэппинг (id == url_slug) | ${stats.auto} |`);
  lines.push(`| курируемый мэппинг | ${stats.curated} |`);
  lines.push(`| документированный no-match | ${stats.noMatch} |`);
  lines.push(`| БЕЗ мэппинга (требует решения!) | ${stats.unmapped.length} |`);
  lines.push(`| мест с координатами (geo) | ${stats.enriched} |`);
  lines.push(`| мест с Wikidata Q-id | ${stats.withWikidata} |`);
  lines.push('');
  if (stats.unmapped.length) {
    lines.push('## Без мэппинга (добавить в openbible-mapping.json overrides или noMatch):');
    for (const id of stats.unmapped) lines.push(`- ${id}`);
    lines.push('');
  }
  try {
    writeFileAtomically(OUT_MD, lines.join('\n') + '\n');
  } catch (err) {
    console.error(`❌ atlas-enrich: не удалось записать ${path.relative(ROOT, OUT_MD)}: ${err.message}`);
    process.exit(1);
  }

  console.log(`[atlas-enrich] auto=${stats.auto} curated=${stats.curated} noMatch=${stats.noMatch} unmapped=${stats.unmapped.length} withGeo=${stats.enriched} wikidata=${stats.withWikidata}`);
  if (stats.unmapped.length) {
    console.error(`❌ есть места без мэппинга — ${path.relative(ROOT, DRAFT)} не изменён; дополни data/atlas/openbible-mapping.json:`);
    for (const id of stats.unmapped) console.error('   - ' + id);
    process.exit(1);
  }

  // Атомарная перезапись places-draft.json только после полного мэппинга всех записей.
  try {
    writeFileAtomically(DRAFT, JSON.stringify(draft, null, 2) + '\n');
  } catch (err) {
    console.error(`❌ atlas-enrich: не удалось записать ${path.relative(ROOT, DRAFT)}: ${err.message}`);
    process.exit(1);
  }
  console.log('✅ все места реестра либо обогащены, либо документированно no-match');
}

if (require.main === module) {
  main();
} else {
  module.exports = {
    appendUniqueNoteSegment,
    appendEnrichComment,
    writeFileAtomically,
  };
}
