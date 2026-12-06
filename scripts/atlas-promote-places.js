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
 * Конвейер: extract → enrich → promote. Повторный запуск полностью пересоздаёт
 * каталог places/ (генерируемые данные; ручные правки делать в review-decisions).
 */
'use strict';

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

function resolveFinalId(id, mergeInto, idRenames) {
  let cur = id;
  const visited = new Set([cur]);
  while (mergeInto[cur] || idRenames[cur]) {
    const next = mergeInto[cur] || idRenames[cur];
    if (visited.has(next)) break;
    visited.add(next);
    cur = next;
  }
  return cur;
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
  if (fs.existsSync(OUT_DIR)) {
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

function publishCatalogAtomically(outDir, places, index) {
  const parentDir = path.dirname(outDir);
  fs.mkdirSync(parentDir, { recursive: true });
  const stageDir = fs.mkdtempSync(path.join(parentDir, '.places-stage-'));
  let backupHolder = null;
  let movedExisting = false;
  try {
    for (const p of places) {
      fs.writeFileSync(path.join(stageDir, `${p.id}.json`), JSON.stringify(p, null, 2) + '\n');
    }
    fs.writeFileSync(path.join(stageDir, '_index.json'), JSON.stringify(index, null, 2) + '\n');

    // Проверка полноты staging-каталога до подмены outDir.
    const stagedNames = fs.readdirSync(stageDir).sort();
    const expectedNames = [...places.map((p) => `${p.id}.json`), '_index.json'].sort();
    if (stagedNames.length !== expectedNames.length || stagedNames.some((n, i) => n !== expectedNames[i])) {
      throw new Error(`staging mismatch: got ${stagedNames.length} entries, expected ${expectedNames.length}`);
    }
    const parsedIndex = JSON.parse(fs.readFileSync(path.join(stageDir, '_index.json'), 'utf8'));
    if (
      parsedIndex.count !== places.length ||
      !Array.isArray(parsedIndex.ids) ||
      parsedIndex.ids.length !== places.length ||
      new Set(parsedIndex.ids).size !== places.length ||
      parsedIndex.ids.some((id, i) => id !== places[i].id)
    ) {
      throw new Error('staging _index.json count/ids invariant failed');
    }

    if (fs.existsSync(outDir)) {
      backupHolder = fs.mkdtempSync(path.join(parentDir, '.places-backup-'));
      const backupDir = path.join(backupHolder, 'prev');
      fs.renameSync(outDir, backupDir);
      movedExisting = true;
      try {
        fs.renameSync(stageDir, outDir);
      } catch (swapErr) {
        try {
          fs.renameSync(backupDir, outDir);
          movedExisting = false;
        } catch (rollbackErr) {
          throw new Error(`swap failed (${swapErr.message}) AND rollback failed (${rollbackErr.message}); backup preserved at ${backupDir}`);
        }
        throw swapErr;
      }
      fs.rmSync(backupHolder, { recursive: true, force: true });
      backupHolder = null;
      movedExisting = false;
    } else {
      fs.renameSync(stageDir, outDir);
    }
  } catch (err) {
    try { fs.rmSync(stageDir, { recursive: true, force: true }); } catch {}
    if (backupHolder && !movedExisting) {
      try { fs.rmSync(backupHolder, { recursive: true, force: true }); } catch {}
    }
    const stateNote = movedExisting ? 'требуется ручное восстановление из backup-каталога' : 'прежний каталог сохранён';
    console.error(`❌ atlas-promote-places: ошибка транзакционной публикации (${err.message}); ${stateNote}.`);
    process.exit(1);
  }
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

function main() {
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
  const confirmed = new Set(Object.keys(review.confirmedMerges || {}));
  const stats = { total: 0, reviewed: 0, byType: {} };
  for (const p of places) {
    p.type = deriveType(p, ancBySlug, review.typeOverrides || {});
    if ((review.parentOverrides || {})[p.id]) p.parentId = review.parentOverrides[p.id];

    const singleMap = p.maps.length === 1;
    const autoMatched = p.sameAs && p.sameAs.openbible === p.id;
    if (confirmed.has(p.id) || (singleMap && autoMatched)) p.needsReview = false;

    // curatedConfirm: выверенные по стихам curated-мэппинги (KA-2b) с одной картой
    // и заполненным geo — reviewed, кроме содержательных исключений.
    const cc = review.curatedConfirm || {};
    const isCurated = !!(mapping.overrides && mapping.overrides[p.id]);
    const isException = !!(cc.exceptions && cc.exceptions[p.id]);
    if (isCurated && singleMap && p.geo && !isException) p.needsReview = false;
    if (isException) p.notes = [p.notes, `review-hold: ${cc.exceptions[p.id]}`].filter(Boolean).join(' | ');
    if ((cc.noMatchConfirmedTypes || []).includes(p.id)) {
      p.needsReview = false;
      p.notes = [p.notes, cc.noMatchConfirmedNote].filter(Boolean).join(' | ');
    }
    // dossierConfirmed: needsReview снят готовым GEO-DOSSIER Research, когда решение
    // досье НЕ меняет данные записи (та же точка/статус). Содержательные развилки,
    // где owner может изменить данные, остаются в curatedConfirm.exceptions.
    const dossier = (review.dossierConfirmed || {})[p.id];
    if (typeof dossier === 'string') {
      p.needsReview = false;
      p.notes = [p.notes, `review: досье — ${dossier}`].filter(Boolean).join(' | ');
    }
    if (confirmed.has(p.id)) {
      p.notes = [p.notes, `review: ${review.confirmedMerges[p.id]}`].filter(Boolean).join(' | ');
    }
    delete p._extract;
    stats.total++;
    if (!p.needsReview) stats.reviewed++;
    stats.byType[p.type] = (stats.byType[p.type] || 0) + 1;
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

  // 5. Транзакционная запись каталога через sibling staging-каталог с rollback.
  places.sort((a, b) => a.id.localeCompare(b.id));
  const index = {
    $comment: 'Генерируется atlas-promote-places.js — не править руками. Атрибуция: identifications/geo частично из OpenBible.info Bible Geocoding Data (CC BY 4.0, snapshot 2021-11).',
    count: places.length,
    reviewed: stats.reviewed,
    needsReview: stats.total - stats.reviewed,
    byType: stats.byType,
    ids: places.map((p) => p.id),
  };
  publishCatalogAtomically(OUT_DIR, places, index);
  console.log(`[atlas-promote] мест: ${places.length} (reviewed: ${stats.reviewed}, needsReview: ${stats.total - stats.reviewed})`);
  console.log('  типы:', JSON.stringify(stats.byType));
}

main();
