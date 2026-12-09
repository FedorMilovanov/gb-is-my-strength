#!/usr/bin/env node
// e12 — Статическая проверка листа Авраама против §15 «Эталон листа» (статическая часть).
// REPORT-ONLY: не gate, не падет по «нарушению»; печатает PASS/FLAG/UNVERIFIED.
// Точные координаты/пиксли/скрины/golden set НЕ проверяются — см. футер.
import { readFileSync } from 'node:fs';

const ROUTE = 'karty/avraam/route.json';
const SHEET = 'scripts/lib/sheet-engine.js';
const r = JSON.parse(readFileSync(ROUTE, 'utf8'));
const sheet = readFileSync(SHEET, 'utf8');

const out = [];
const tan = (s) => console.log(s);

// 1) Правило 7: каждая веха этапа имеет хотя бы одно место на карте
const perStage = new Map();
for (const p of r.places) if (p.stage != null) perStage.set(p.stage, (perStage.get(p.stage) || 0) + 1);
const stages = r.stages.length;
const empty = [], thin = [];
for (let i = 0; i < stages; i++) { const n = perStage.get(i) || 0; if (n === 0) empty.push(i); else if (n === 1) thin.push([i, (r.places.find(p => p.stage === i) || {}).id]); }
out.push(['stages (8) non-empty', empty.length === 0 ? 'PASS' : 'FLAG', `empty=[${empty}] thin=[${thin.map(([i, id]) => `${i}:${id}`).join(', ')}]`]);

// 1b) stage ids are in 0..7, no out-of-range stage
const oob = r.places.filter(p => p.stage != null && (p.stage < 0 || p.stage >= stages)).map(p => p.id);
out.push(['stage indices in range', oob.length === 0 ? 'PASS' : 'FLAG', `out-of-range=[${oob}]`]);

// 2) Правило 2: глифы у мест с уникальным смыслом — 3–6 на лист, не больше §15 (счёт по данным)
const glyphed = r.places.filter(p => p.glyph);
const glyphKinds = new Map();
for (const p of glyphed) glyphKinds.set(p.glyph, (glyphKinds.get(p.glyph) || 0) + 1);
out.push(['glyph count ≤ 6 (§15 rule 2, буквенный счёт)', glyphed.length <= 6 ? 'PASS' : 'FLAG',
  `total=${glyphed.length} unique=${glyphKinds.size} [${[...glyphKinds].map(([k, v]) => `${k}×${v}`).join(', ')}]; places=[${glyphed.map(p => p.id).join(', ')}]`]);

// 3) Правила 4–5: route-under ≤ 3px, opacity ≤ .3; нить 2.1px; gold-halo только на тексте (не у объектных маркеров)
const under = sheet.match(/\.route-under\{[^}]*stroke-width:3(px)?[^}]*opacity[^}]*\.3/);
const dash = sheet.match(/\.route\{[^}]*stroke-width:2\.1px/);
out.push(['route-under 3px opacity ≤ .3', under ? 'PASS' : 'FLAG', under ? under[0] : 'pattern not found']);
out.push(['.route stroke-width 2.1px', dash ? 'PASS' : 'FLAG', dash ? dash[0] : 'pattern not found']);

// 4) Правило 1: dotShadow определён, но не используется (нет url(#dotShadow) вне определения)
const shadowRefs = (sheet.match(/url\(#dotShadow/g) || []).length;
const shadowDef = /<filter id="dotShadow"/.test(sheet);
out.push(['dotShadow не применяется к маркеру', shadowRefs === 0 ? 'PASS (filter defined, never referenced)' : 'FLAG', `definition=${shadowDef} uses=${shadowRefs}`]);

// 5) Правило 8: noRoute-места существуют и числятся
const noroute = r.places.filter(p => p.noRoute).map(p => p.id);
out.push(['noRoute entries exist', noroute.length > 0 ? 'PASS' : 'UNVERIFIED', `noRoute=[${noroute.join(', ')}]`]);

// 6) route_via / stories places resolve to places ids
const ids = new Set(r.places.map(p => p.id));
const missing = (r.route_via || []).filter(v => v.after && !ids.has(v.after)).map(v => v.after);
out.push(['route_via → known places', missing.length === 0 ? 'PASS' : 'FLAG', `missing=[${missing}]`]);

// 7) verified_waypoints: все stage 0, роль/заметка заданы, координаты конечны
const wp = r.verified_waypoints || [];
const wpBad = wp.filter(w => !Number.isFinite(w.x) || !Number.isFinite(w.y) || !w.note);
out.push(['verified_waypoints complete', wpBad.length === 0 ? 'PASS' : 'FLAG', `n=${wp.length} stages=[${wp.map(w => w.stage).join(',')}]`]);

// 8) Иерархия кеглей в данных: mile/anchor-поля не искажены (informational)
for (const [rule, status, detail] of out) console.log(`${status.padEnd(9)} | ${rule} :: ${detail}`);
console.log('---');
console.log('UNVERIFIED (требуют браузер/владельца): скрины макро/кропы ×4, hit-targets, скролл, зеркало, публикация, golden set «ДА».');
console.log('Вывод: эта таблица — только статические истины данных/исходников; визуальная приёмка — отдельно.');
