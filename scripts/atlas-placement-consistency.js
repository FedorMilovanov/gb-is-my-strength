#!/usr/bin/env node
/**
 * atlas-placement-consistency.js — сверка двух владельцев одной координаты.
 *
 * ПРОБЛЕМА. Координата места живёт в двух файлах:
 *   1. karty/<slug>/route.json            — places[].x, places[].y  (рисует интерактивный лист)
 *   2. data/atlas/places/<id>.json        — placements.<family>.x, placements.<family>.y
 *                                           (читают печатный лист, подписи, экспорт)
 * `scripts/atlas-data-check.js` проверяет ЧЛЕНСТВО и ПОКРЫТИЕ, но не равенство
 * значений, поэтому оба владельца могут разъехаться молча.
 *
 * ОТКУДА БЕРЁТСЯ ИНВАРИАНТ (а не догадка). Конвейер реестра —
 * `scripts/atlas-extract-places.js` → `atlas-enrich-places.js` → `atlas-promote-places.js`.
 * Экстрактор копирует координату ВЕРБАТИМ:
 *     occ.push({ ..., x: p.x, y: p.y, ... })          (atlas-extract-places.js)
 * а placements собираются как «первое вхождение внутри семейства задаёт координату»
 *     if (!placements[fam]) placements[fam] = { x: o.x, y: o.y }
 * Значит для места, встречающегося в ОДНОЙ карте, `placements[family]` обязан
 * быть буквальной копией `route.places[i].x/y`. Любое расхождение — не «разные
 * мнения о географии», а дрейф промоушена: карту правили после промоута, не
 * пересобрав реестр.
 *
 * Это НЕ то же самое, что «реестр всегда прав». Для места в НЕСКОЛЬКИХ картах
 * placement законно равен координате одной из них (первой), а другие карты могут
 * расходиться осмысленно — это прямо задокументировано в
 * `data/atlas/review-decisions.json` → confirmedMerges.bethel («у Авраама точка
 * стоит восточнее города — это стан „между Вефилем и Гаем“»). Поэтому
 * multi-map места проверяются мягче: placement обязан совпасть хотя бы с одной
 * из своих карт.
 *
 * Запуск:
 *   node scripts/atlas-placement-consistency.js           — отчёт (exit 0)
 *   node scripts/atlas-placement-consistency.js --check   — exit 1 при дрейфе или неполной проверке
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const KARTY = path.join(ROOT, 'karty');
const PLACES_DIR = path.join(ROOT, 'data', 'atlas', 'places');
const SPACES = path.join(ROOT, 'data', 'atlas', 'coordinate-spaces.json');
const CHECK = process.argv.includes('--check');

function main() {
  if (!fs.existsSync(PLACES_DIR)) {
    console.error('[placement-consistency] каталога data/atlas/places нет');
    process.exit(1);
  }
  const spaces = JSON.parse(fs.readFileSync(SPACES, 'utf8')).spaces;
  const familyOf = {};
  for (const [fam, sp] of Object.entries(spaces)) for (const slug of sp.maps || []) familyOf[slug] = fam;

  // route.json: (slug:localId) -> {x,y}
  const occ = new Map();
  const mapSlugs = fs.readdirSync(KARTY)
    .filter((d) => !d.startsWith('_') && fs.existsSync(path.join(KARTY, d, 'route.json')));
  for (const slug of mapSlugs) {
    const route = JSON.parse(fs.readFileSync(path.join(KARTY, slug, 'route.json'), 'utf8'));
    for (const p of route.places || []) {
      if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
      occ.set(`${slug}:${p.id}`, { x: p.x, y: p.y, slug, id: p.id });
    }
  }

  const places = fs.readdirSync(PLACES_DIR)
    .filter((f) => f.endsWith('.json') && !f.startsWith('_'))
    .map((f) => JSON.parse(fs.readFileSync(path.join(PLACES_DIR, f), 'utf8')));

  const drift = [];
  const unverifiable = [];
  let checked = 0;

  for (const place of places) {
    for (const [fam, placement] of Object.entries(place.placements || {})) {
      if (!placement || !Number.isFinite(placement.x) || !Number.isFinite(placement.y)) {
        unverifiable.push({ id: place.id, family: fam, why: 'placements содержат невалидные координаты' });
        continue;
      }
      const mine = (place.maps || []).filter((m) => familyOf[m.slug] === fam);
      if (!mine.length) {
        unverifiable.push({ id: place.id, family: fam, why: 'нет ссылки на карту этого семейства' });
        continue;
      }
      const missing = mine.filter((m) => !occ.has(`${m.slug}:${m.localId}`));
      if (missing.length) {
        unverifiable.push({ id: place.id, family: fam, why: `нет валидных координат маршрута: ${missing.map((m) => `${m.slug}:${m.localId}`).join(', ')}` });
        continue;
      }
      checked++;
      const matches = mine.filter((m) => {
        const o = occ.get(`${m.slug}:${m.localId}`);
        return o.x === placement.x && o.y === placement.y;
      });
      if (matches.length) continue;

      // Расхождение. Классифицируем: single-map => инвариант нарушен жёстко.
      const single = mine.length === 1;
      const target = mine[0];
      const o = occ.get(`${target.slug}:${target.localId}`);
      drift.push({
        id: place.id,
        family: fam,
        severity: single ? 'HARD' : 'SOFT',
        maps: mine.map((m) => `${m.slug}:${m.localId}`).join(', '),
        placement: `${placement.x},${placement.y}`,
        route: `${o.x},${o.y}`,
        deltaUnits: Math.round(Math.hypot(placement.x - o.x, placement.y - o.y) * 10) / 10,
      });
    }
  }

  drift.sort((a, b) => (a.severity === b.severity ? b.deltaUnits - a.deltaUnits : a.severity === 'HARD' ? -1 : 1));

  const hard = drift.filter((d) => d.severity === 'HARD');

  console.log(`[placement-consistency] мест: ${places.length}; проверено размещений: ${checked}`);
  console.log(`  дрейф route↔placements: ${hard.length} HARD + ${drift.length - hard.length} SOFT`);
  for (const d of drift) {
    console.log(`  ${d.severity === 'HARD' ? '❌' : '⚠️ '} ${d.id} [${d.family}] ${d.maps}`);
    console.log(`       route=${d.route}  placement=${d.placement}  Δ=${d.deltaUnits} units`);
  }
  if (unverifiable.length) {
    console.log(`  не проверено: ${unverifiable.length}`);
    for (const u of unverifiable.slice(0, 10)) console.log(`       ${u.id} [${u.family}] — ${u.why}`);
  }

  if (hard.length) {
    console.log('');
    console.log('  HARD = место встречается в ОДНОЙ карте, значит placements обязан быть');
    console.log('  буквальной копией route.places[].x/y (atlas-extract-places.js копирует');
    console.log('  вербатим). Источники расходятся; причину и авторитетное значение нужно выяснить.');
    console.log('  Перед пересборкой проверьте входы конвейера и сохранность выверенных данных;');
    console.log('  не запускайте promotion вслепую. Любую правку согласуйте с владельцем данных.');
    console.log('  У multi-map координаты маршрутов могут различаться, но placement обязан');
    console.log('  совпасть хотя бы с одним из них — см. review-decisions.bethel.');
  }

  if (CHECK && (drift.length || unverifiable.length || checked === 0)) {
    console.error(`\n❌ ATLAS PLACEMENT CONSISTENCY: ${hard.length} HARD + ${drift.length - hard.length} SOFT расхождений; не проверено: ${unverifiable.length}; проверено: ${checked}`);
    process.exit(1);
  }
  if (CHECK) console.log(`\n✅ ATLAS PLACEMENT CONSISTENCY: дрейфа нет (${checked} размещений)`);
}

if (require.main === module) main();
module.exports = { main };
