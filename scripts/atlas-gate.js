#!/usr/bin/env node
/**
 * atlas-gate.js <slug> — сводный гейт сдачи карты (KA-5, G1–G8 автоматом).
 *
 * Прогоняет по карте (read-only, без побочных записей в reports/):
 *   G1  route.json валиден (MapEngine.validateRoute)
 *   G2  label-audit карты (auditGeometry): 0 коллизий подписей, наездов, обрезки и safe-area
 *   G4  placeId-миграция: двусторонняя связность карта ↔ реестр без дублей и висячих ссылок
 *   G6  инвентарь-паритет (счётчики ≥ базовой линии) — общий скрипт
 *   G7  данные реестра валидны (atlas-data-check) — общий скрипт
 *   G8  publication-статусы консистентны (maps:validate часть 2 — отдельно)
 * G3 (мобильный контракт), G5 (3-секундный тест) и G9 (owner review) —
 * визуальные/владельческие: закрываются скрин-пакетом в AuditRepo, здесь
 * печатается напоминание-чеклист.
 *
 * Запуск: node scripts/atlas-gate.js ishod
 * Выход: exit 1 при любом красном автогейте, exit 2 при неверных аргументах/отсутствующей карте.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const vm = require('vm');
const { auditGeometry } = require('./atlas-label-audit.js');

const ROOT = path.resolve(__dirname, '..');
const CANONICAL_SLUG_RX = /^[a-z0-9][a-z0-9-]*$/;

function evaluateG2(route, slug) {
  const result = auditGeometry(route, slug);
  const summary =
    `${slug}: invalid=${result.invalid.length}, labels=${result.pairs.length}, label→marker=${result.markerHits.length}, ` +
    `marker↔marker=${result.markerPairs.length}, clipped=${result.clippedLabels.length}, safe=${result.safeAreaHits.length}`;
  return {
    ok: result.issueCount === 0,
    detail: summary,
    result,
  };
}

function evaluateG4(route, slug, placesDir) {
  const reg = new Map();
  const duplicateClaims = [];
  const invalidFiles = [];
  const files = fs.readdirSync(placesDir)
    .filter((f) => f.endsWith('.json') && f !== '_index.json')
    .sort((a, b) => a.localeCompare(b));

  for (const f of files) {
    let p;
    try {
      p = JSON.parse(fs.readFileSync(path.join(placesDir, f), 'utf8'));
    } catch (err) {
      invalidFiles.push(`${f}: ${err.message}`);
      continue;
    }
    if (!p || typeof p !== 'object' || typeof p.id !== 'string' || !p.id) {
      invalidFiles.push(`${f}: missing id`);
      continue;
    }
    for (const m of p.maps || []) {
      if (!m || m.slug !== slug) continue;
      if (typeof m.localId !== 'string' || !m.localId) {
        invalidFiles.push(`${f}: missing localId for ${slug}`);
        continue;
      }
      if (reg.has(m.localId)) {
        duplicateClaims.push(`${m.localId}(${reg.get(m.localId)},${p.id})`);
      } else {
        reg.set(m.localId, p.id);
      }
    }
  }

  const routePlaces = Array.isArray(route && route.places) ? route.places : [];
  const routeIds = new Set(routePlaces.map((pl) => pl && pl.id).filter(Boolean));
  const missing = routePlaces.filter((pl) => !pl || !pl.placeId);
  const dangling = routePlaces.filter((pl) => pl && pl.placeId && reg.get(pl.id) !== pl.placeId);
  const orphans = [...reg.entries()]
    .filter(([localId]) => !routeIds.has(localId))
    .map(([localId, placeId]) => `${localId}→${placeId}`)
    .sort((a, b) => a.localeCompare(b));

  const ok =
    missing.length === 0 &&
    dangling.length === 0 &&
    orphans.length === 0 &&
    duplicateClaims.length === 0 &&
    invalidFiles.length === 0;

  const detail =
    `${routePlaces.length - missing.length}/${routePlaces.length} связано` +
    (missing.length ? `; без placeId: ${missing.map((m) => (m && m.id) || '?').join(',')}` : '') +
    (dangling.length ? `; расхождение: ${dangling.map((m) => m.id).join(',')}` : '') +
    (orphans.length ? `; лишние в реестре: ${orphans.join(',')}` : '') +
    (duplicateClaims.length ? `; дубли localId: ${duplicateClaims.join(',')}` : '') +
    (invalidFiles.length ? `; битые файлы: ${invalidFiles.join('; ')}` : '');

  return { ok, detail, missing, dangling, orphans, duplicateClaims, invalidFiles };
}

function main(argv = process.argv.slice(2)) {
  const slug = argv[0];
  if (!slug || argv.length > 1) {
    console.error('usage: node scripts/atlas-gate.js <slug>');
    process.exit(2);
  }
  if (!CANONICAL_SLUG_RX.test(slug)) {
    console.error(`некорректный slug карты: ${JSON.stringify(slug)}`);
    process.exit(2);
  }

  const routePath = path.join(ROOT, 'karty', slug, 'route.json');
  if (!fs.existsSync(routePath)) {
    console.error(`нет карты: ${routePath}`);
    process.exit(2);
  }

  let fails = 0;
  const gate = (name, ok, detail) => {
    console.log(`${ok ? '✅' : '❌'} ${name}${detail ? ' — ' + detail : ''}`);
    if (!ok) fails++;
  };

  let route = null;
  try {
    route = JSON.parse(fs.readFileSync(routePath, 'utf8'));
  } catch (err) {
    gate('G1 route.json валиден (MapEngine.validateRoute)', false, `invalid JSON: ${err.message}`);
  }

  // G1: route валиден движковым валидатором (движок исполняем в vm, DOM не нужен)
  if (route !== null) {
    const engineSrc = fs.readFileSync(path.join(ROOT, 'karty', '_engine', 'map-engine.js'), 'utf8');
    const sandbox = { window: {}, document: undefined, console };
    vm.createContext(sandbox);
    try { vm.runInContext(engineSrc, sandbox); } catch { /* DOM-часть падает после экспорта API — ок */ }
    const ME = sandbox.window.MapEngine || {};
    if (ME.validateRoute) {
      const v = ME.validateRoute(route);
      gate('G1 route.json валиден (MapEngine.validateRoute)', !!v.ok, v.ok ? `${(route.places || []).length} мест` : JSON.stringify(v.errors).slice(0, 200));
    } else {
      gate('G1 route.json валиден', false, 'MapEngine.validateRoute недоступен в vm');
    }
  }

  // G2: структурный label-audit конкретной карты (без записи reports/atlas-label-audit.md)
  if (route !== null) {
    try {
      const g2 = evaluateG2(route, slug);
      gate('G2 подписи карты: 0 коллизий', g2.ok, g2.detail);
    } catch (e) {
      gate('G2 подписи карты', false, 'label-audit упал: ' + String(e.message).slice(0, 120));
    }
  } else {
    gate('G2 подписи карты: 0 коллизий', false, 'route.json не разобран');
  }

  // G4: двусторонняя placeId-связность карта↔реестр
  if (route !== null) {
    try {
      const g4 = evaluateG4(route, slug, path.join(ROOT, 'data', 'atlas', 'places'));
      gate('G4 placeId-миграция мест', g4.ok, g4.detail);
    } catch (e) {
      gate('G4 placeId-миграция мест', false, String(e.message).slice(0, 120));
    }
  } else {
    gate('G4 placeId-миграция мест', false, 'route.json не разобран');
  }

  // G6 + G7: общие скрипты.
  // Контракты из этой лейны доказывают, что решение гейта принимается по
  // структурному аудиту, а не по подстрокам человекочитаемого вывода.
  // Важно: scripts/atlas-gate.js — ручной инструмент сдачи карты, он не
  // подключён к workflows; чтобы правка не вернулась молча, контракт должен
  // быть добавлен в CI отдельным шагом (владелец workflows, не эта лейна).
  for (const [name, script, args] of [
    ['G6 инвентарь-паритет', 'atlas-inventory.js', ['--check']],
    // Эталон G6 нельзя перезаписать случайной командой: без --write прогон
    // только читает, иначе гейт «лечится» сам собой.
    ['G6-контракт записи', 'atlas-inventory-write-guard-contract.mjs', []],
    ['G7 реестры валидны', 'atlas-data-check.js', []],
    // G5a: route.json и канонический реестр — два владельца одной координаты.
    // atlas-data-check проверяет членство/покрытие, но НЕ равенство значений.
    ['G5a координаты route↔реестр', 'atlas-placement-consistency.js', ['--check']],
    ['G5a-инвариант деривации', 'atlas-placement-invariant-contract.mjs', []],
    ['G2-контракт решения', 'atlas-gate-g2-contract.mjs', []],
    ['G2-контракт модели', 'atlas-label-audit-model-contract.mjs', []],
    // Куча маркеров: осознанная (подписи разведены anchor+leader + cycle-tap)
    // против неосознанной, где подписи действительно наложатся.
    ['G2 куча маркеров', 'atlas-marker-pile-audit.mjs', ['--check']],
    ['G2-контракт кучи', 'atlas-marker-pile-contract.mjs', []],
  ]) {
    try {
      const out = execFileSync(process.execPath, [path.join(ROOT, 'scripts', script), ...args], { encoding: 'utf8' });
      gate(name, out.includes('✅'), out.trim().split('\n').pop().slice(0, 140));
    } catch (e) {
      gate(name, false, String(e.stdout || e.message).slice(0, 140));
    }
  }

  console.log('');
  console.log('Чек-лист вне автогейта (закрывается скрин-пакетом в AuditRepo verification/atlas/' + slug + '/):');
  console.log('  G3 мобильный контракт (390×844: полноэкран, таргеты ≥44px)');
  console.log('  G5 3-секундный тест истории с обзора (1280×900)');
  console.log('  G9 owner review — пометка «awaiting G9»');

  if (fails) { console.error(`\n❌ atlas:gate:${slug} — красных: ${fails}`); process.exit(1); }
  console.log(`\n✅ atlas:gate:${slug} — все автогейты зелёные`);
}

if (require.main === module) {
  main();
} else {
  module.exports = {
    CANONICAL_SLUG_RX,
    evaluateG2,
    evaluateG4,
  };
}
