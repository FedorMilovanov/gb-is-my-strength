#!/usr/bin/env node
/**
 * atlas-promote-places.js — промоут draft-реестра в канонический (KA-2c).
 *
 * Вход:  data/atlas/places-draft.json      (extract + enrich)
 *        data/atlas/review-decisions.json  (экспертные решения выверки)
 *        .cache/openbible/*.jsonl          (для обогащения записей-сплитов)
 * Выход: data/atlas/places/<id>.json       (по файлу на место; _extract удаляется)
 *        + сводка в stdout
 *
 * Применяет: mergeInto (влить дубль), splits (разделить ВЗ/НЗ Иерихон),
 * типизацию (OpenBible types → enum схемы, поверх — typeOverrides),
 * parentOverrides, снятие needsReview по правилу autoConfirmRule + confirmedMerges.
 *
 * Конвейер: extract → enrich → promote.
 * Режимы:
 *   node scripts/atlas-promote-places.js                — полный промоут (fail-closed при потере данных, W127–129)
 *   node scripts/atlas-promote-places.js --recover-only — восстановление прерванной single-writer транзакции и выход
 *   node scripts/atlas-promote-places.js --sync-index   — пересборка только data/atlas/places/_index.json из коммиченных карточек
 *
 * Граница надёжности: публикация использует sibling-каталог `.places-tx-<id>` с журналом фаз
 * `tx.json` и двумя последовательными `renameSync` — это даёт детерминированное single-writer
 * восстановление после падения/SIGKILL и rollback при ошибке переименования, но НЕ является
 * lock-free атомарностью для параллельных читателей.
 */
'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const KARTY = path.join(ROOT, 'karty');
const DRAFT = path.join(ROOT, 'data', 'atlas', 'places-draft.json');
const REVIEW = path.join(ROOT, 'data', 'atlas', 'review-decisions.json');
const OUT_DIR = path.join(ROOT, 'data', 'atlas', 'places');
const CACHE = path.join(ROOT, '.cache', 'openbible');
const GREEK_SCRIPT_RX = /[\u0370-\u03FF\u1F00-\u1FFF]/;
const CANONICAL_ID_RX = /^[a-z0-9][a-z0-9-]*$/;
const SHA256_HEX_RX = /^[a-f0-9]{64}$/;
const TX_PREFIX = '.places-tx-';
const LEGACY_STAGE_PREFIX = '.places-stage-';
const LEGACY_BACKUP_PREFIX = '.places-backup-';
const INDEX_COMMENT = 'Генерируется atlas-promote-places.js — не править руками. Атрибуция: identifications/geo частично из OpenBible.info Bible Geocoding Data (CC BY 4.0, snapshot 2021-11).';

// OpenBible types → enum place.schema.json
const TYPE_MAP = {
  'settlement': 'city',
  'region': 'region',
  'mountain': 'mountain',
  'hill': 'mountain',
  'mountain range': 'mountain',
  'river': 'river',
  'wadi': 'river',
  'body of water': 'sea',
  'pool': 'spring',
  'spring': 'spring',
  'well': 'spring',
  'valley': 'valley',
  'campsite': 'camp',
  'island': 'island',
  'road': 'road',
  'garden': 'garden',
  'structure': 'structure',
  'gate': 'structure',
  'natural area': 'region',
  'desert': 'desert',
};

function loadJsonl(file) {
  if (!fs.existsSync(file)) {
    console.error(`❌ promote: отсутствует кэш OpenBible ${path.relative(ROOT, file)} — каталог ${path.relative(ROOT, OUT_DIR)} не изменён.`);
    process.exit(1);
  }
  return fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
}

function stableJson(value) {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  if (value && typeof value === 'object') {
    const keys = Object.keys(value).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${stableJson(value[k])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

function hasOwn(obj, key) {
  return !!(obj && typeof obj === 'object' && Object.prototype.hasOwnProperty.call(obj, key));
}

function resolveFinalId(id, mergeInto, idRenames) {
  let cur = id;
  const visited = new Set([cur]);
  while (hasOwn(mergeInto, cur) || hasOwn(idRenames, cur)) {
    const next = hasOwn(mergeInto, cur) ? mergeInto[cur] : idRenames[cur];
    if (visited.has(next)) break;
    visited.add(next);
    cur = next;
  }
  return cur;
}

function lookupReviewEntry(obj, preId, finalId, sectionName) {
  if (!obj || typeof obj !== 'object') return { matched: false, value: undefined };
  const hasPre = typeof preId === 'string' && !preId.startsWith('$') && hasOwn(obj, preId);
  const hasFinal = typeof finalId === 'string' && finalId !== preId && !finalId.startsWith('$') && hasOwn(obj, finalId);
  if (hasPre && hasFinal) {
    throw new Error(`${sectionName}: конфликтующие ключи для "${preId}" и "${finalId}"`);
  }
  if (hasFinal) return { matched: true, key: finalId, value: obj[finalId] };
  if (hasPre) return { matched: true, key: preId, value: obj[preId] };
  return { matched: false, value: undefined };
}

function validateReviewStatusKeys(places, review) {
  const renames = (review && review.idRenames) || {};
  const validIds = new Set();
  const pairs = [];
  for (const p of places) {
    if (!p || typeof p.id !== 'string') continue;
    const preId = p.id;
    const finalId = resolveFinalId(preId, {}, renames);
    validIds.add(preId);
    validIds.add(finalId);
    if (finalId !== preId) pairs.push([preId, finalId]);
  }
  const errors = [];
  const checkObjectKeys = (sectionName, obj) => {
    if (!obj || typeof obj !== 'object') return;
    for (const k of Object.keys(obj).sort()) {
      if (k.startsWith('$')) continue;
      if (!validIds.has(k)) errors.push(`${sectionName}: неизвестный id "${k}"`);
    }
    for (const [preId, finalId] of pairs) {
      if (hasOwn(obj, preId) && hasOwn(obj, finalId)) {
        errors.push(`${sectionName}: дублирующие ключи "${preId}" и "${finalId}"`);
      }
    }
  };
  const cc = (review && review.curatedConfirm) || {};
  checkObjectKeys('confirmedMerges', review && review.confirmedMerges);
  checkObjectKeys('curatedConfirm.exceptions', cc.exceptions);
  checkObjectKeys('dossierConfirmed', review && review.dossierConfirmed);
  if (Array.isArray(cc.noMatchConfirmedTypes)) {
    const seen = new Set();
    for (const k of cc.noMatchConfirmedTypes) {
      if (typeof k !== 'string' || !validIds.has(k)) {
        errors.push(`curatedConfirm.noMatchConfirmedTypes: неизвестный id ${JSON.stringify(k)}`);
      }
      seen.add(k);
    }
    for (const [preId, finalId] of pairs) {
      if (seen.has(preId) && seen.has(finalId)) {
        errors.push(`curatedConfirm.noMatchConfirmedTypes: дублирующие ключи "${preId}" и "${finalId}"`);
      }
    }
  }
  return errors;
}

function applyReviewStatus(p, review, mapping) {
  const renames = (review && review.idRenames) || {};
  const preId = p.id;
  const finalId = resolveFinalId(preId, {}, renames);
  const confirmedMap = (review && review.confirmedMerges) || {};
  const cc = (review && review.curatedConfirm) || {};
  const dossierMap = (review && review.dossierConfirmed) || {};

  const singleMap = Array.isArray(p.maps) && p.maps.length === 1;
  // autoMatched и mapping.overrides индексированы по pre-rename draft ID, а решения
  // review-decisions (в т. ч. curatedConfirm.exceptions) могут ссылаться на pre-rename
  // или финальный post-idRenames ID (напр. salem-moriah, mount-sinai).
  const autoMatched = !!(p.sameAs && p.sameAs.openbible === preId);
  const isCurated = !!(mapping && mapping.overrides && hasOwn(mapping.overrides, preId));
  const confirmedHit = lookupReviewEntry(confirmedMap, preId, finalId, 'confirmedMerges');
  const exceptionHit = lookupReviewEntry(cc.exceptions, preId, finalId, 'curatedConfirm.exceptions');
  const isException = exceptionHit.matched;

  const noMatchList = Array.isArray(cc.noMatchConfirmedTypes) ? cc.noMatchConfirmedTypes : [];
  const hasNoMatchPre = noMatchList.includes(preId);
  const hasNoMatchFinal = finalId !== preId && noMatchList.includes(finalId);
  if (hasNoMatchPre && hasNoMatchFinal) {
    throw new Error(`curatedConfirm.noMatchConfirmedTypes: конфликтующие ключи для "${preId}" и "${finalId}"`);
  }
  const isNoMatchConfirmed = hasNoMatchPre || hasNoMatchFinal;
  const dossierHit = lookupReviewEntry(dossierMap, preId, finalId, 'dossierConfirmed');

  if (confirmedHit.matched || (singleMap && autoMatched && !isException)) p.needsReview = false;
  if (isCurated && singleMap && p.geo && !isException) p.needsReview = false;
  if (isException) p.notes = [p.notes, `review-hold: ${exceptionHit.value}`].filter(Boolean).join(' | ');
  if (isNoMatchConfirmed) {
    p.needsReview = false;
    p.notes = [p.notes, cc.noMatchConfirmedNote].filter(Boolean).join(' | ');
  }
  if (dossierHit.matched && typeof dossierHit.value === 'string') {
    p.needsReview = false;
    p.notes = [p.notes, `review: досье — ${dossierHit.value}`].filter(Boolean).join(' | ');
  }
  if (confirmedHit.matched) {
    p.notes = [p.notes, `review: ${confirmedHit.value}`].filter(Boolean).join(' | ');
  }
  return { preId, finalId, isCurated, isException, isNoMatchConfirmed, confirmed: confirmedHit.matched };
}

function collectRouteOccurrences(kartyDir) {
  const occs = new Set();
  const invalidRoutes = [];
  if (!fs.existsSync(kartyDir)) return { occs, invalidRoutes };
  const entries = fs.readdirSync(kartyDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith('_'))
    .sort((a, b) => a.name.localeCompare(b.name));
  for (const dir of entries) {
    const routeFile = path.join(kartyDir, dir.name, 'route.json');
    if (!fs.existsSync(routeFile)) continue;
    try {
      const route = JSON.parse(fs.readFileSync(routeFile, 'utf8'));
      for (const pl of route.places || []) {
        if (pl && pl.id) occs.add(`${dir.name}:${pl.id}`);
      }
    } catch (err) {
      invalidRoutes.push(`${dir.name}/route.json: ${err.message}`);
    }
  }
  return { occs, invalidRoutes };
}

function assertNoDestructiveLoss(places, seen, review) {
  const buckets = {
    invalidIds: [],
    duplicateIds: [],
    invalidRoutes: [],
    missingRouteOccs: [],
    phantomRouteOccs: [],
    greekInHe: [],
    invalidExisting: [],
    missingIds: [],
    namesRuChanged: [],
    namesGrChanged: [],
    namesHeChanged: [],
    typeChanged: [],
    openbibleChanged: [],
    wikidataChanged: [],
    pleiadesChanged: [],
    rankChanged: [],
    geoChanged: [],
    bibleRefsLost: [],
    mapsLost: [],
    placementsChanged: [],
    identificationsChanged: [],
    needsReviewChanged: [],
    notesChanged: [],
  };

  // 0. Валидность и уникальность финальных ID (защита от коллизий idRenames/splits с непересекающимися maps).
  const idCounts = new Map();
  for (const p of places) {
    const id = p && typeof p.id === 'string' ? p.id : '';
    if (!CANONICAL_ID_RX.test(id)) {
      buckets.invalidIds.push(JSON.stringify(p && p.id));
      continue;
    }
    idCounts.set(id, (idCounts.get(id) || 0) + 1);
  }
  const duplicateIdSet = new Set();
  for (const [id, count] of [...idCounts.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    if (count > 1) {
      duplicateIdSet.add(id);
      buckets.duplicateIds.push(`${id} (x${count})`);
    }
  }

  // 1. Полнота относительно karty/*/route.json (срабатывает и при пустом OUT_DIR).
  const { occs: routeOccs, invalidRoutes } = collectRouteOccurrences(KARTY);
  buckets.invalidRoutes.push(...invalidRoutes);
  for (const k of [...routeOccs].sort()) {
    if (!seen.has(k)) buckets.missingRouteOccs.push(k);
  }
  for (const k of [...seen].sort()) {
    if (!routeOccs.has(k)) buckets.phantomRouteOccs.push(k);
  }

  // 2. Чистота скрипта имён: греческий топоним не должен возвращаться в names.he.
  for (const p of [...places].sort((a, b) => String((a && a.id) || '').localeCompare(String((b && b.id) || '')))) {
    const he = p.names && typeof p.names.he === 'string' ? p.names.he : '';
    if (he && GREEK_SCRIPT_RX.test(he)) buckets.greekInHe.push(`${p.id}: ${he}`);
  }

  // 3. Защита уже закоммиченного OUT_DIR от тихой потери карточек и выверенных полей.
  if (pathExistsNoFollow(OUT_DIR) && !isRealDir(OUT_DIR)) {
    buckets.invalidExisting.push(`${path.basename(OUT_DIR)}: expected regular directory`);
  } else if (isRealDir(OUT_DIR)) {
    const promotedById = new Map();
    for (const p of places) {
      if (p && typeof p.id === 'string' && CANONICAL_ID_RX.test(p.id) && !duplicateIdSet.has(p.id)) {
        promotedById.set(p.id, p);
      }
    }
    const mergeInto = review.mergeInto || {};
    const idRenames = review.idRenames || {};
    const splitMovedAway = new Set();
    for (const sp of review.splits || []) {
      const fromFinal = resolveFinalId(sp.from, mergeInto, idRenames);
      const toFinal = resolveFinalId(sp.newId, mergeInto, idRenames);
      if (promotedById.has(toFinal)) {
        for (const m of sp.moveMaps || []) splitMovedAway.add(`${fromFinal}|${m.slug}:${m.localId}`);
      }
    }

    const files = fs.readdirSync(OUT_DIR)
      .filter((f) => f.endsWith('.json') && f !== '_index.json')
      .sort();
    for (const file of files) {
      const stem = file.replace(/\.json$/, '');
      let cur;
      try {
        cur = JSON.parse(fs.readFileSync(path.join(OUT_DIR, file), 'utf8'));
      } catch (err) {
        buckets.invalidExisting.push(`${file}: ${err.message}`);
        continue;
      }
      if (!cur || typeof cur.id !== 'string' || cur.id !== stem) {
        buckets.invalidExisting.push(`${file}: id mismatch (${cur && cur.id})`);
        continue;
      }
      const curId = cur.id;
      if (duplicateIdSet.has(curId)) continue;
      const next = promotedById.get(curId);
      if (!next) {
        const resolved = resolveFinalId(curId, mergeInto, idRenames);
        if (resolved !== curId && promotedById.has(resolved)) continue;
        buckets.missingIds.push(curId);
        continue;
      }

      const curNames = cur.names || {};
      const nextNames = next.names || {};
      if (curNames.ru && nextNames.ru !== curNames.ru) {
        buckets.namesRuChanged.push(`${curId}: ${curNames.ru} -> ${nextNames.ru || 'missing'}`);
      }
      if (curNames.gr && nextNames.gr !== curNames.gr) {
        buckets.namesGrChanged.push(`${curId}: ${curNames.gr} -> ${nextNames.gr || 'missing'}`);
      }
      if (curNames.he && nextNames.he !== curNames.he) {
        buckets.namesHeChanged.push(`${curId}: ${curNames.he} -> ${nextNames.he || 'missing'}`);
      }
      if (cur.type && cur.type !== 'other' && next.type !== cur.type) {
        buckets.typeChanged.push(`${curId}: ${cur.type} -> ${next.type || 'missing'}`);
      }

      const curSame = cur.sameAs || {};
      const nextSame = next.sameAs || {};
      if (curSame.openbible && nextSame.openbible !== curSame.openbible) {
        buckets.openbibleChanged.push(`${curId}: ${curSame.openbible} -> ${nextSame.openbible || 'missing'}`);
      }
      if (curSame.wikidata && nextSame.wikidata !== curSame.wikidata) {
        buckets.wikidataChanged.push(`${curId}: ${curSame.wikidata} -> ${nextSame.wikidata || 'missing'}`);
      }
      if (curSame.pleiades && nextSame.pleiades !== curSame.pleiades) {
        buckets.pleiadesChanged.push(`${curId}: ${curSame.pleiades} -> ${nextSame.pleiades || 'missing'}`);
      }

      if (cur.rank !== undefined && next.rank !== cur.rank) {
        buckets.rankChanged.push(`${curId}: ${cur.rank} -> ${next.rank === undefined ? 'missing' : next.rank}`);
      }
      if (cur.geo && stableJson(next.geo || null) !== stableJson(cur.geo)) {
        buckets.geoChanged.push(curId);
      }

      const nextRefs = new Set(Array.isArray(next.bibleRefs) ? next.bibleRefs : []);
      const lostRefs = (Array.isArray(cur.bibleRefs) ? cur.bibleRefs : []).filter((r) => !nextRefs.has(r));
      if (lostRefs.length) buckets.bibleRefsLost.push(`${curId} [${lostRefs.join(', ')}]`);

      const nextMaps = new Set((next.maps || []).map((m) => `${m.slug}:${m.localId}`));
      const lostMaps = (cur.maps || [])
        .map((m) => `${m.slug}:${m.localId}`)
        .filter((k) => !nextMaps.has(k) && !splitMovedAway.has(`${curId}|${k}`));
      if (lostMaps.length) buckets.mapsLost.push(`${curId} [${lostMaps.join(', ')}]`);

      const curPl = cur.placements || {};
      const nextPl = next.placements || {};
      for (const fam of Object.keys(curPl).sort()) {
        if (!(fam in nextPl) || stableJson(nextPl[fam]) !== stableJson(curPl[fam])) {
          buckets.placementsChanged.push(`${curId}.${fam}`);
        }
      }

      const curIdents = Array.isArray(cur.identifications) ? cur.identifications : [];
      const nextIdents = Array.isArray(next.identifications) ? next.identifications : [];
      if (curIdents.length > 0 && stableJson(nextIdents) !== stableJson(curIdents)) {
        buckets.identificationsChanged.push(curId);
      }

      if (typeof cur.needsReview === 'boolean' && next.needsReview !== cur.needsReview) {
        buckets.needsReviewChanged.push(`${curId}: ${cur.needsReview} -> ${next.needsReview}`);
      }

      if (cur.notes && next.notes !== cur.notes) {
        buckets.notesChanged.push(curId);
      }
    }
  }

  const nonEmpty = Object.entries(buckets).filter(([, list]) => list.length > 0);
  if (!nonEmpty.length) return;

  console.error('❌ atlas-promote-places: заблокировано ДО удаления data/atlas/places/ (W127–129 source-authority boundary; файлы на диске не изменены).');
  console.error('   Перенесите отсутствующие записи и выверенные поля в канонические входы (places-draft.json через atlas-extract-places.js / #2448 + atlas-enrich-places.js и review-decisions.json) перед повторным запуском:');
  const MAX_SHOW = 25;
  for (const [name, list] of nonEmpty) {
    const shown = list.length <= MAX_SHOW ? list.join(', ') : `${list.slice(0, 12).join(', ')} ... (+${list.length - 12})`;
    console.error(`   - ${name} (${list.length}): ${shown}`);
  }
  process.exit(1);
}

function pathExistsNoFollow(target, fsImpl = fs) {
  try {
    fsImpl.lstatSync(target);
    return true;
  } catch (err) {
    if (err && err.code === 'ENOENT') return false;
    throw err;
  }
}

function isRealDir(target, fsImpl = fs) {
  try {
    return fsImpl.lstatSync(target).isDirectory();
  } catch (err) {
    if (err && err.code === 'ENOENT') return false;
    throw err;
  }
}

function sha256Buffer(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function writeFileAtomically(filePath, content, fsImpl = fs) {
  const tmpPath = `${filePath}.tmp-${process.pid}-${crypto.randomBytes(6).toString('hex')}`;
  try {
    fsImpl.writeFileSync(tmpPath, content);
    fsImpl.renameSync(tmpPath, filePath);
  } catch (err) {
    try { fsImpl.rmSync(tmpPath, { force: true }); } catch {}
    throw err;
  }
}

function removeTxDirOrdered(txDir, fsImpl = fs) {
  // Удаляем prev/ и stage/ ДО tx.json, чтобы SIGKILL посередине очистки
  // никогда не оставил осиротевший prev/ без журнала фаз tx.json.
  const prevDir = path.join(txDir, 'prev');
  const stageDir = path.join(txDir, 'stage');
  const txFile = path.join(txDir, 'tx.json');
  if (pathExistsNoFollow(prevDir, fsImpl)) fsImpl.rmSync(prevDir, { recursive: true, force: true });
  if (pathExistsNoFollow(stageDir, fsImpl)) fsImpl.rmSync(stageDir, { recursive: true, force: true });
  if (pathExistsNoFollow(txFile, fsImpl)) fsImpl.rmSync(txFile, { force: true });
  if (pathExistsNoFollow(txDir, fsImpl)) fsImpl.rmSync(txDir, { recursive: true, force: true });
}

function computeRawDirDigest(dir, fsImpl = fs) {
  if (!isRealDir(dir, fsImpl)) return { ok: false, reason: 'not a directory' };
  const entries = fsImpl.readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name));
  const hash = crypto.createHash('sha256');
  for (const entry of entries) {
    if (!entry.isFile()) return { ok: false, reason: `non-regular entry: ${entry.name}` };
    const buf = fsImpl.readFileSync(path.join(dir, entry.name));
    hash.update(`${entry.name}:${sha256Buffer(buf)}\n`);
  }
  return { ok: true, digest: hash.digest('hex'), fileCount: entries.length };
}

function computeCatalogDigest(dir, fsImpl = fs) {
  if (!isRealDir(dir, fsImpl)) return { ok: false, reason: 'not a directory' };
  const entries = fsImpl.readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name));
  const placeIds = [];
  let indexRaw = null;
  const hash = crypto.createHash('sha256');
  for (const entry of entries) {
    if (!entry.isFile()) return { ok: false, reason: `non-regular entry: ${entry.name}` };
    if (!entry.name.endsWith('.json')) return { ok: false, reason: `unexpected file: ${entry.name}` };
    const buf = fsImpl.readFileSync(path.join(dir, entry.name));
    hash.update(`${entry.name}:${sha256Buffer(buf)}\n`);
    if (entry.name === '_index.json') {
      indexRaw = buf.toString('utf8');
      continue;
    }
    const stem = entry.name.slice(0, -'.json'.length);
    if (!CANONICAL_ID_RX.test(stem)) return { ok: false, reason: `invalid filename id: ${entry.name}` };
    let parsed;
    try {
      parsed = JSON.parse(buf.toString('utf8'));
    } catch (err) {
      return { ok: false, reason: `invalid json in ${entry.name}: ${err.message}` };
    }
    if (!parsed || typeof parsed !== 'object' || parsed.id !== stem) {
      return { ok: false, reason: `id mismatch in ${entry.name}` };
    }
    placeIds.push(stem);
  }
  if (indexRaw === null) return { ok: false, reason: 'missing _index.json' };
  let idx;
  try {
    idx = JSON.parse(indexRaw);
  } catch (err) {
    return { ok: false, reason: `invalid _index.json: ${err.message}` };
  }
  placeIds.sort((a, b) => a.localeCompare(b));
  if (
    !idx || typeof idx !== 'object' ||
    idx.count !== placeIds.length ||
    !Number.isInteger(idx.reviewed) || !Number.isInteger(idx.needsReview) ||
    idx.reviewed < 0 || idx.needsReview < 0 ||
    idx.reviewed + idx.needsReview !== idx.count ||
    !Array.isArray(idx.ids) ||
    idx.ids.length !== placeIds.length ||
    new Set(idx.ids).size !== placeIds.length ||
    idx.ids.some((id, i) => id !== placeIds[i])
  ) {
    return { ok: false, reason: '_index.json count/ids/reviewed invariant failed' };
  }
  return { ok: true, digest: hash.digest('hex'), count: placeIds.length };
}

function buildIndex(places) {
  const sorted = [...places].sort((a, b) => a.id.localeCompare(b.id));
  let reviewed = 0;
  const rawByType = {};
  for (const p of sorted) {
    if (!p.needsReview) reviewed++;
    const t = p.type || 'other';
    rawByType[t] = (rawByType[t] || 0) + 1;
  }
  const byType = {};
  for (const k of Object.keys(rawByType).sort((a, b) => a.localeCompare(b))) {
    byType[k] = rawByType[k];
  }
  return {
    $comment: INDEX_COMMENT,
    count: sorted.length,
    reviewed,
    needsReview: sorted.length - reviewed,
    byType,
    ids: sorted.map((p) => p.id),
  };
}

function parseTxJournal(txFile, fsImpl = fs) {
  let tx;
  try {
    tx = JSON.parse(fsImpl.readFileSync(txFile, 'utf8'));
  } catch (err) {
    throw new Error(`corrupt transaction journal ${path.basename(path.dirname(txFile))}/tx.json: ${err.message}`);
  }
  const validPhase = tx && (tx.phase === 'staging' || tx.phase === 'swapping' || tx.phase === 'committed');
  if (
    !tx || typeof tx !== 'object' ||
    tx.schemaVersion !== 1 ||
    typeof tx.txId !== 'string' || !tx.txId ||
    !validPhase ||
    typeof tx.hadExisting !== 'boolean'
  ) {
    throw new Error(`invalid transaction journal schema in ${path.basename(path.dirname(txFile))}/tx.json`);
  }
  if (tx.phase !== 'staging') {
    if (typeof tx.stageDigest !== 'string' || !SHA256_HEX_RX.test(tx.stageDigest)) {
      throw new Error(`missing/invalid stageDigest in ${path.basename(path.dirname(txFile))}/tx.json`);
    }
    if (tx.hadExisting && (typeof tx.prevDigest !== 'string' || !SHA256_HEX_RX.test(tx.prevDigest))) {
      throw new Error(`missing/invalid prevDigest in ${path.basename(path.dirname(txFile))}/tx.json`);
    }
  }
  return tx;
}

/**
 * Детерминированное single-writer восстановление после прерванной публикации (SIGKILL/сбой).
 * Не использует эвристику по mtime; при >1 активной транзакции/backup или расхождении SHA-256
 * завершается fail-closed без изменения файлов на диске.
 */
function recoverInterruptedPromotion(outDir, opts = {}) {
  const fsImpl = opts.fs || fs;
  const parentDir = path.dirname(outDir);
  if (!isRealDir(parentDir, fsImpl)) return { status: 'clean', actions: [] };

  const outExistsAny = pathExistsNoFollow(outDir, fsImpl);
  if (outExistsAny && !isRealDir(outDir, fsImpl)) {
    throw new Error(`target ${outDir} exists and is not a regular directory`);
  }
  const outExists = outExistsAny;

  const siblings = fsImpl.readdirSync(parentDir).sort((a, b) => a.localeCompare(b));
  const txNames = siblings.filter((n) => n.startsWith(TX_PREFIX));
  const legacyBackupNames = siblings.filter((n) => n.startsWith(LEGACY_BACKUP_PREFIX));
  const legacyStageNames = siblings.filter((n) => n.startsWith(LEGACY_STAGE_PREFIX));
  const actions = [];

  if (txNames.length + legacyBackupNames.length > 1) {
    const all = [...txNames, ...legacyBackupNames].join(', ');
    throw new Error(`ambiguous multiple interrupted promotion directories (${all}); manual resolution required`);
  }

  const cleanLegacyStages = () => {
    for (const name of legacyStageNames) {
      const stagePath = path.join(parentDir, name);
      if (!isRealDir(stagePath, fsImpl)) {
        throw new Error(`unexpected non-directory legacy stage entry: ${name}`);
      }
      fsImpl.rmSync(stagePath, { recursive: true, force: true });
      actions.push(`removed orphaned legacy stage ${name}`);
    }
  };

  if (txNames.length === 0 && legacyBackupNames.length === 0) {
    if (legacyStageNames.length > 0) {
      if (!outExists) {
        throw new Error(`target ${path.basename(outDir)} missing alongside orphaned ${legacyStageNames.join(', ')} without backup`);
      }
      cleanLegacyStages();
    }
    return { status: actions.length ? 'recovered' : 'clean', actions };
  }

  if (legacyBackupNames.length === 1) {
    const backupName = legacyBackupNames[0];
    const backupHolder = path.join(parentDir, backupName);
    if (!isRealDir(backupHolder, fsImpl)) {
      throw new Error(`unexpected non-directory legacy backup entry: ${backupName}`);
    }
    const prevDir = path.join(backupHolder, 'prev');
    const hasPrev = pathExistsNoFollow(prevDir, fsImpl);
    if (!hasPrev) {
      const contents = fsImpl.readdirSync(backupHolder);
      if (outExists && contents.length === 0) {
        fsImpl.rmSync(backupHolder, { recursive: true, force: true });
        actions.push(`removed empty legacy backup holder ${backupName}`);
        cleanLegacyStages();
        return { status: 'recovered', actions };
      }
      throw new Error(`unexpected legacy backup state in ${backupName} without prev/`);
    }
    if (!isRealDir(prevDir, fsImpl)) {
      throw new Error(`legacy backup ${backupName}/prev is not a regular directory`);
    }
    if (outExists) {
      throw new Error(`both ${path.basename(outDir)} and unjournaled legacy backup ${backupName}/prev exist; manual verification required`);
    }
    fsImpl.renameSync(prevDir, outDir);
    fsImpl.rmSync(backupHolder, { recursive: true, force: true });
    actions.push(`restored ${path.basename(outDir)} from legacy backup ${backupName}/prev`);
    cleanLegacyStages();
    return { status: 'recovered', actions };
  }

  // Единственный .places-tx-<id>.
  const txName = txNames[0];
  const txDir = path.join(parentDir, txName);
  if (!isRealDir(txDir, fsImpl)) {
    throw new Error(`unexpected non-directory transaction entry: ${txName}`);
  }
  const txFile = path.join(txDir, 'tx.json');
  const prevDir = path.join(txDir, 'prev');
  const stageDir = path.join(txDir, 'stage');
  const hasTx = pathExistsNoFollow(txFile, fsImpl);
  const hasPrev = pathExistsNoFollow(prevDir, fsImpl);
  const hasStage = pathExistsNoFollow(stageDir, fsImpl);

  if (!hasTx) {
    const entries = fsImpl.readdirSync(txDir);
    const onlyPreCommitFiles = entries.every((n) => n === 'stage' || n.startsWith('tx.json.tmp-'));
    if (outExists && !hasPrev && onlyPreCommitFiles) {
      removeTxDirOrdered(txDir, fsImpl);
      actions.push(`removed incomplete pre-journal transaction ${txName}`);
      cleanLegacyStages();
      return { status: 'recovered', actions };
    }
    throw new Error(`missing tx.json in ${txName} with non-trivial state (outExists=${outExists}, hasPrev=${hasPrev})`);
  }

  const tx = parseTxJournal(txFile, fsImpl);

  if (tx.phase === 'staging') {
    if (!hasPrev && (outExists || !tx.hadExisting)) {
      removeTxDirOrdered(txDir, fsImpl);
      actions.push(`discarded interrupted staging transaction ${txName}`);
      if (outExists) cleanLegacyStages();
      return { status: 'recovered', actions };
    }
    throw new Error(`inconsistent staging state in ${txName} (outExists=${outExists}, hasPrev=${hasPrev}, hadExisting=${tx.hadExisting})`);
  }

  if (tx.phase === 'swapping') {
    if (tx.hadExisting) {
      if (outExists && !hasPrev && hasStage) {
        const cur = computeRawDirDigest(outDir, fsImpl);
        if (!cur.ok || cur.digest !== tx.prevDigest) {
          throw new Error(`pre-swap digest mismatch for ${path.basename(outDir)} in ${txName}`);
        }
        removeTxDirOrdered(txDir, fsImpl);
        actions.push(`discarded pre-swap transaction ${txName} (previous catalog intact)`);
        cleanLegacyStages();
        return { status: 'recovered', actions };
      }
      if (!outExists && hasPrev) {
        const prev = computeRawDirDigest(prevDir, fsImpl);
        if (!prev.ok || prev.digest !== tx.prevDigest) {
          throw new Error(`backup digest mismatch in ${txName}/prev (${prev.reason || 'hash differs'}); backup preserved`);
        }
        fsImpl.renameSync(prevDir, outDir);
        removeTxDirOrdered(txDir, fsImpl);
        actions.push(`restored ${path.basename(outDir)} byte-for-byte from ${txName}/prev`);
        cleanLegacyStages();
        return { status: 'recovered', actions };
      }
      if (outExists && hasPrev && !hasStage) {
        const cur = computeCatalogDigest(outDir, fsImpl);
        if (!cur.ok || cur.digest !== tx.stageDigest) {
          throw new Error(`post-swap digest mismatch for ${path.basename(outDir)} in ${txName} (${cur.reason || 'hash differs'}); backup preserved`);
        }
        removeTxDirOrdered(txDir, fsImpl);
        actions.push(`finalized committed transaction ${txName} (stageDigest verified)`);
        cleanLegacyStages();
        return { status: 'recovered', actions };
      }
      if (outExists && !hasPrev && !hasStage) {
        // Повторное падение (double-SIGKILL) внутри removeTxDirOrdered после уже выполненного
        // rollback (prev->outDir, stage удалён) либо post-swap финализации (prev удалён),
        // до удаления tx.json. Принимаем только при точном совпадении stageDigest или prevDigest.
        const asStage = computeCatalogDigest(outDir, fsImpl);
        if (asStage.ok && asStage.digest === tx.stageDigest) {
          removeTxDirOrdered(txDir, fsImpl);
          actions.push(`cleaned post-swap transaction journal ${txName} (stageDigest verified)`);
          cleanLegacyStages();
          return { status: 'recovered', actions };
        }
        const asPrev = computeRawDirDigest(outDir, fsImpl);
        if (asPrev.ok && asPrev.digest === tx.prevDigest) {
          removeTxDirOrdered(txDir, fsImpl);
          actions.push(`cleaned post-rollback transaction journal ${txName} (prevDigest verified)`);
          cleanLegacyStages();
          return { status: 'recovered', actions };
        }
        throw new Error(`post-cleanup digest mismatch for ${path.basename(outDir)} in ${txName} (matches neither stageDigest nor prevDigest)`);
      }
      throw new Error(`ambiguous swapping state in ${txName} (outExists=${outExists}, hasPrev=${hasPrev}, hasStage=${hasStage})`);
    }

    // hadExisting === false (первичное создание outDir):
    // при (!outExists && !hasPrev && !hasStage) намеренно fail-closed — без предыдущего
    // каталога нельзя отличить прерванную pre-swap очистку от внешнего удаления outDir.
    if (!outExists && !hasPrev && hasStage) {
      removeTxDirOrdered(txDir, fsImpl);
      actions.push(`discarded interrupted initial-create transaction ${txName}`);
      return { status: 'recovered', actions };
    }
    if (outExists && !hasPrev && !hasStage) {
      const cur = computeCatalogDigest(outDir, fsImpl);
      if (!cur.ok || cur.digest !== tx.stageDigest) {
        throw new Error(`initial-create digest mismatch for ${path.basename(outDir)} in ${txName}`);
      }
      removeTxDirOrdered(txDir, fsImpl);
      actions.push(`finalized initial-create transaction ${txName} (stageDigest verified)`);
      cleanLegacyStages();
      return { status: 'recovered', actions };
    }
    throw new Error(`ambiguous initial-create swapping state in ${txName} (outExists=${outExists}, hasPrev=${hasPrev}, hasStage=${hasStage})`);
  }

  // tx.phase === 'committed'
  if (outExists && !hasStage) {
    const cur = computeCatalogDigest(outDir, fsImpl);
    if (!cur.ok || cur.digest !== tx.stageDigest) {
      throw new Error(`committed transaction ${txName} digest mismatch (${cur.reason || 'hash differs'}); backup preserved`);
    }
    removeTxDirOrdered(txDir, fsImpl);
    actions.push(`cleaned completed transaction ${txName}`);
    cleanLegacyStages();
    return { status: 'recovered', actions };
  }
  throw new Error(`inconsistent committed state in ${txName} (outExists=${outExists}, hasStage=${hasStage}); backup preserved`);
}

function publishCatalogAtomically(outDir, places, index, opts = {}) {
  const fsImpl = opts.fs || fs;
  const parentDir = path.dirname(outDir);
  fsImpl.mkdirSync(parentDir, { recursive: true });
  if (pathExistsNoFollow(outDir, fsImpl) && !isRealDir(outDir, fsImpl)) {
    throw new Error(`target ${outDir} exists and is not a regular directory`);
  }
  const hadExisting = isRealDir(outDir, fsImpl);
  const txDir = fsImpl.mkdtempSync(path.join(parentDir, TX_PREFIX));
  const txId = path.basename(txDir).slice(TX_PREFIX.length);
  const stageDir = path.join(txDir, 'stage');
  const prevDir = path.join(txDir, 'prev');
  const txFile = path.join(txDir, 'tx.json');
  let movedExisting = false;
  let swappedStage = false;
  try {
    fsImpl.mkdirSync(stageDir);
    writeFileAtomically(txFile, JSON.stringify({
      schemaVersion: 1,
      txId,
      phase: 'staging',
      hadExisting,
      outCount: places.length,
      stageDigest: null,
      prevDigest: null,
      createdAt: new Date().toISOString(),
    }, null, 2) + '\n', fsImpl);

    for (const p of places) {
      fsImpl.writeFileSync(path.join(stageDir, `${p.id}.json`), JSON.stringify(p, null, 2) + '\n');
    }
    fsImpl.writeFileSync(path.join(stageDir, '_index.json'), JSON.stringify(index, null, 2) + '\n');

    // Проверка полноты и байтового дайджеста staging-каталога до подмены outDir.
    const stagedNames = fsImpl.readdirSync(stageDir).sort();
    const expectedNames = [...places.map((p) => `${p.id}.json`), '_index.json'].sort();
    if (stagedNames.length !== expectedNames.length || stagedNames.some((n, i) => n !== expectedNames[i])) {
      throw new Error(`staging mismatch: got ${stagedNames.length} entries, expected ${expectedNames.length}`);
    }
    const stageCheck = computeCatalogDigest(stageDir, fsImpl);
    if (!stageCheck.ok || stageCheck.count !== places.length) {
      throw new Error(`staging integrity failed: ${stageCheck.reason || 'count mismatch'}`);
    }

    let prevDigest = null;
    if (hadExisting) {
      const prevCheck = computeRawDirDigest(outDir, fsImpl);
      if (!prevCheck.ok) {
        throw new Error(`existing catalog unreadable before swap: ${prevCheck.reason}`);
      }
      prevDigest = prevCheck.digest;
    }

    const baseJournal = {
      schemaVersion: 1,
      txId,
      hadExisting,
      outCount: places.length,
      stageDigest: stageCheck.digest,
      prevDigest,
      createdAt: new Date().toISOString(),
    };
    writeFileAtomically(txFile, JSON.stringify({ ...baseJournal, phase: 'swapping' }, null, 2) + '\n', fsImpl);
    if (typeof opts.onBeforeBackupRename === 'function') opts.onBeforeBackupRename({ txDir, stageDir, prevDir, outDir });

    if (hadExisting) {
      fsImpl.renameSync(outDir, prevDir);
      movedExisting = true;
      if (typeof opts.onAfterBackupRename === 'function') opts.onAfterBackupRename({ txDir, stageDir, prevDir, outDir });
      try {
        fsImpl.renameSync(stageDir, outDir);
        swappedStage = true;
      } catch (swapErr) {
        try {
          fsImpl.renameSync(prevDir, outDir);
          movedExisting = false;
        } catch (rollbackErr) {
          throw new Error(`swap failed (${swapErr.message}) AND rollback failed (${rollbackErr.message}); backup preserved at ${prevDir}`);
        }
        throw swapErr;
      }
    } else {
      fsImpl.renameSync(stageDir, outDir);
      swappedStage = true;
    }

    if (typeof opts.onAfterStageRename === 'function') opts.onAfterStageRename({ txDir, stageDir, prevDir, outDir });
    writeFileAtomically(txFile, JSON.stringify({ ...baseJournal, phase: 'committed' }, null, 2) + '\n', fsImpl);
    if (typeof opts.onAfterCommitted === 'function') opts.onAfterCommitted({ txDir, stageDir, prevDir, outDir });
    removeTxDirOrdered(txDir, fsImpl);
    movedExisting = false;
  } catch (err) {
    if (!movedExisting && !swappedStage) {
      try { removeTxDirOrdered(txDir, fsImpl); } catch {}
    }
    const stateNote = movedExisting && !swappedStage
      ? `требуется восстановление из ${prevDir} (или повторный запуск --recover-only)`
      : (swappedStage ? `новый каталог подменён; завершите очистку ${txDir} через --recover-only` : 'прежний каталог сохранён');
    const wrapped = new Error(`${err.message}; ${stateNote}`);
    wrapped.cause = err;
    if (opts.throwOnError) throw wrapped;
    console.error(`❌ atlas-promote-places: ошибка публикации (${wrapped.message}).`);
    process.exit(1);
  }
}

function syncIndexOnly(outDir, opts = {}) {
  const fsImpl = opts.fs || fs;
  const recovery = recoverInterruptedPromotion(outDir, { fs: fsImpl });
  if (!isRealDir(outDir, fsImpl)) {
    throw new Error(`catalog directory not found: ${outDir}`);
  }
  const entries = fsImpl.readdirSync(outDir, { withFileTypes: true })
    .filter((e) => e.name.endsWith('.json') && e.name !== '_index.json')
    .sort((a, b) => a.name.localeCompare(b.name));
  if (entries.length === 0) {
    throw new Error(`no canonical place JSON files found in ${outDir}`);
  }
  const places = [];
  const seenIds = new Set();
  for (const entry of entries) {
    if (!entry.isFile()) throw new Error(`non-regular entry in catalog: ${entry.name}`);
    const stem = entry.name.slice(0, -'.json'.length);
    if (!CANONICAL_ID_RX.test(stem)) throw new Error(`invalid canonical place filename: ${entry.name}`);
    const parsed = JSON.parse(fsImpl.readFileSync(path.join(outDir, entry.name), 'utf8'));
    if (!parsed || typeof parsed !== 'object' || parsed.id !== stem) {
      throw new Error(`id mismatch in ${entry.name} (got ${JSON.stringify(parsed && parsed.id)})`);
    }
    if (typeof parsed.type !== 'string' || !parsed.type) {
      throw new Error(`missing type in ${entry.name}`);
    }
    if (seenIds.has(stem)) throw new Error(`duplicate place id: ${stem}`);
    seenIds.add(stem);
    places.push(parsed);
  }
  const index = buildIndex(places);
  writeFileAtomically(path.join(outDir, '_index.json'), JSON.stringify(index, null, 2) + '\n', fsImpl);
  return { recovery, index };
}

function scoreToStatus(score) {
  if (score < 0) return 'rejected';
  if (score >= 900) return 'consensus';
  if (score >= 500) return 'primary';
  if (score >= 250) return 'candidate';
  if (score >= 100) return 'alternative';
  return 'minor';
}

function parseLonlat(s) {
  if (!s) return null;
  const [lng, lat] = String(s).split(',').map(Number);
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
}

function enrichFromOpenBible(entry, slug, ancBySlug, modById) {
  const a = ancBySlug.get(slug);
  if (!a) return;
  entry.sameAs = entry.sameAs || {};
  entry.sameAs.openbible = slug;
  for (const v of Object.values(a.linked_data || {})) {
    if (v && typeof v.id === 'string' && /^Q\d+$/.test(v.id)) { entry.sameAs.wikidata = v.id; break; }
  }
  const idents = [];
  for (const [mid, assoc] of Object.entries(a.modern_associations || {})) {
    const m = modById.get(mid);
    const ll = m ? parseLonlat(m.lonlat) : null;
    idents.push({
      status: scoreToStatus(assoc.score || 0),
      label: assoc.name || mid,
      ...(ll || {}),
      score: assoc.score || 0,
      sources: [{ ref: `OpenBible.info geo: ${slug} → ${assoc.url_slug || mid}`, level: 'B' }],
    });
  }
  idents.sort((x, y) => (y.score || 0) - (x.score || 0));
  if (idents.length) {
    entry.identifications = idents;
    const best = idents[0];
    if (Number.isFinite(best.lat)) entry.geo = { lat: best.lat, lng: best.lng };
  }
  const refs = (a.verses || []).slice(0, 5).map((v) => v.readable).filter(Boolean);
  if (refs.length) entry.bibleRefs = refs;
}

function deriveType(entry, ancBySlug, overrides) {
  if (overrides[entry.id]) return overrides[entry.id];
  const slug = entry.sameAs && entry.sameAs.openbible;
  const a = slug ? ancBySlug.get(slug) : null;
  if (a) {
    for (const t of a.types || []) {
      if (TYPE_MAP[t]) return TYPE_MAP[t];
    }
  }
  return entry.type && entry.type !== 'other' ? entry.type : 'other';
}

function runRecoveryOrExit(outDir) {
  let result;
  try {
    result = recoverInterruptedPromotion(outDir);
  } catch (err) {
    console.error(`❌ atlas-promote-places: fail-closed при восстановлении прерванной публикации (${err.message}); файлы не изменены.`);
    process.exit(1);
  }
  if (result.status === 'recovered') {
    for (const action of result.actions) {
      console.log(`[atlas-promote] recovery: ${action}`);
    }
  }
  return result;
}

function main(argv = process.argv.slice(2)) {
  const knownFlags = new Set(['--recover-only', '--sync-index']);
  const unknown = argv.filter((a) => !knownFlags.has(a));
  if (unknown.length > 0 || argv.length > 1) {
    console.error('usage: node scripts/atlas-promote-places.js [--recover-only | --sync-index]');
    process.exit(2);
  }

  if (argv[0] === '--recover-only') {
    const rec = runRecoveryOrExit(OUT_DIR);
    if (rec.status === 'clean') console.log('[atlas-promote] recovery: clean (прерванных транзакций нет)');
    return;
  }

  if (argv[0] === '--sync-index') {
    let out;
    try {
      out = syncIndexOnly(OUT_DIR);
    } catch (err) {
      console.error(`❌ atlas-promote-places --sync-index: ${err.message}`);
      process.exit(1);
    }
    if (out.recovery.status === 'recovered') {
      for (const action of out.recovery.actions) {
        console.log(`[atlas-promote] recovery: ${action}`);
      }
    }
    console.log(`[atlas-promote] _index.json синхронизирован: ${out.index.count} мест (reviewed: ${out.index.reviewed}, needsReview: ${out.index.needsReview})`);
    console.log('  типы:', JSON.stringify(out.index.byType));
    return;
  }

  // Восстановление прерванной single-writer транзакции выполняется ДО чтения кэша/draft
  // и ДО assertNoDestructiveLoss, чтобы даже при последующей ошибке старый каталог был
  // восстановлен побайтово и не возник обход W127–129 из-за отсутствующего OUT_DIR.
  runRecoveryOrExit(OUT_DIR);

  const draft = JSON.parse(fs.readFileSync(DRAFT, 'utf8'));
  const review = JSON.parse(fs.readFileSync(REVIEW, 'utf8'));
  const mapping = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'atlas', 'openbible-mapping.json'), 'utf8'));
  const ancient = loadJsonl(path.join(CACHE, 'ancient.jsonl'));
  const modern = loadJsonl(path.join(CACHE, 'modern.jsonl'));
  const ancBySlug = new Map(ancient.map((a) => [a.url_slug, a]));
  const modById = new Map(modern.map((m) => [m.id, m]));

  let places = draft.places.map((p) => JSON.parse(JSON.stringify(p)));
  const byId = new Map(places.map((p) => [p.id, p]));

  // 1. mergeInto: влить дубли.
  for (const [dupId, targetId] of Object.entries(review.mergeInto || {})) {
    const dup = byId.get(dupId);
    const target = byId.get(targetId);
    if (!dup || !target) { console.error(`❌ mergeInto: ${dupId} → ${targetId} — запись не найдена`); process.exit(1); }
    target.maps.push(...dup.maps);
    if (dup.names && dup.names.ru && target.names) {
      target.names.variants = [...new Set([...(target.names.variants || []), dup.names.ru])];
    }
    byId.delete(dupId);
    places = places.filter((p) => p.id !== dupId);
  }

  // 2. splits.
  for (const sp of review.splits || []) {
    const src = byId.get(sp.from);
    if (!src) { console.error(`❌ split: "${sp.from}" не найден`); process.exit(1); }
    const moveKeys = new Set(sp.moveMaps.map((m) => `${m.slug}:${m.localId}`));
    const moved = src.maps.filter((m) => moveKeys.has(`${m.slug}:${m.localId}`));
    if (moved.length !== sp.moveMaps.length) { console.error(`❌ split "${sp.from}": не все вхождения найдены`); process.exit(1); }
    src.maps = src.maps.filter((m) => !moveKeys.has(`${m.slug}:${m.localId}`));
    const fresh = {
      id: sp.newId,
      names: { ru: sp.nameRu },
      type: src.type,
      placements: JSON.parse(JSON.stringify(src.placements)),
      maps: moved,
      notes: sp.note,
      needsReview: false,
    };
    enrichFromOpenBible(fresh, sp.sameAsOpenbible, ancBySlug, modById);
    if (sp.note) src.notes = [src.notes, `split: ${sp.newId} — ${sp.note}`].filter(Boolean).join(' | ');
    places.push(fresh);
    byId.set(sp.newId, fresh);
  }

  // 3. Типизация, parent, needsReview, чистка служебных полей.
  const reviewKeyErrors = validateReviewStatusKeys(places, review);
  if (reviewKeyErrors.length) {
    for (const msg of reviewKeyErrors) console.error(`❌ review-decisions: ${msg}`);
    process.exit(1);
  }
  for (const p of places) {
    p.type = deriveType(p, ancBySlug, review.typeOverrides || {});
    if ((review.parentOverrides || {})[p.id]) p.parentId = review.parentOverrides[p.id];
    applyReviewStatus(p, review, mapping);
    delete p._extract;
  }

  // 3b. Канонические переименования id (латиница по схеме).
  const renames = review.idRenames || {};
  for (const p of places) {
    if (renames[p.id]) p.id = renames[p.id];
    if (p.parentId && renames[p.parentId]) p.parentId = renames[p.parentId];
  }

  // 3b2. Ручные координаты для мест вне OpenBible (review-decisions.manualGeo).
  const mg = review.manualGeo || {};
  for (const p of places) {
    const g = mg[p.id];
    if (g && !p.geo) {
      p.geo = { lat: g.lat, lng: g.lng };
      if (g.note) p.notes = [p.notes, `geo: ${g.note} (manualGeo, уровень B)`].filter(Boolean).join(' | ');
    }
  }

  // 3c. Висячие и самоссылочные parentId (экстрактор предлагал родителя, которого нет
  // как отдельной записи, либо idRenames свёл место к имени родителя) — убрать.
  const allIds = new Set(places.map((p) => p.id));
  for (const p of places) {
    if (p.parentId && p.parentId === p.id) {
      p.notes = [p.notes, 'self-parent removed (место самостоятельное)'].filter(Boolean).join(' | ');
      delete p.parentId;
    } else if (p.parentId && !allIds.has(p.parentId)) {
      p.notes = [p.notes, `parent-candidate: ${p.parentId} (записи нет — место самостоятельное)`].filter(Boolean).join(' | ');
      delete p.parentId;
    }
  }

  // 4. Валидация ссылочной целостности вхождений (ни одно не потеряно, нет дублей).
  const seen = new Set();
  for (const p of places) for (const m of p.maps) {
    const k = `${m.slug}:${m.localId}`;
    if (seen.has(k)) { console.error(`❌ promote: вхождение ${k} у двух мест`); process.exit(1); }
    seen.add(k);
  }
  if (seen.size !== draft.stats.occurrences) {
    console.error(`❌ promote: вхождений ${seen.size}, в draft было ${draft.stats.occurrences}`);
    process.exit(1);
  }

  // 4b. Fail-closed защита от деструктивной перезаписи (W127–129, #2448 / #2458):
  // не удалять и не перезаписывать OUT_DIR, если канонические входы теряют карточки,
  // вхождения karty/*/route.json или выверенные поля (включая names.gr и чистоту names.he).
  assertNoDestructiveLoss(places, seen, review);

  // 5. Журналируемая публикация через sibling `.places-tx-<id>` (single-writer rollback + crash recovery).
  places.sort((a, b) => a.id.localeCompare(b.id));
  const index = buildIndex(places);
  publishCatalogAtomically(OUT_DIR, places, index);
  console.log(`[atlas-promote] мест: ${index.count} (reviewed: ${index.reviewed}, needsReview: ${index.needsReview})`);
  console.log('  типы:', JSON.stringify(index.byType));
}

if (require.main === module) {
  main();
} else {
  module.exports = {
    CANONICAL_ID_RX,
    TX_PREFIX,
    LEGACY_STAGE_PREFIX,
    LEGACY_BACKUP_PREFIX,
    stableJson,
    resolveFinalId,
    lookupReviewEntry,
    validateReviewStatusKeys,
    applyReviewStatus,
    buildIndex,
    computeRawDirDigest,
    computeCatalogDigest,
    recoverInterruptedPromotion,
    publishCatalogAtomically,
    syncIndexOnly,
  };
}
