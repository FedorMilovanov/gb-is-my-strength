#!/usr/bin/env node
// e13 — §15 «Эталон листа», вторая статическая проверка: вехи (правило 5–6), фото-счёт.
// REPORT-ONLY, продуктовые файлы не изменяются.
// Модель вех воспроизводит scripts/lib/sheet-engine.js:569–575 и :709–714:
//   первое место этапа (не asRegion, не noRoute) получает римскую цифру;
//   позиция = p + (mileDx||0, mileDy||0); без override: текст на x-6.5k/ end,
//   y+10.5k при наличии глифа, иначе y-5k. k не значим для проверки коллизий.
import { readFileSync } from 'node:fs';

const ROUTE = 'karty/avraam/route.json';
const ASTRO = 'src/components/karty/avraam/AvraamMap.astro';
const r = JSON.parse(readFileSync(ROUTE, 'utf8'));

const out = [];

// A. Правило 5: глиф-треугольник горы только у type mountain (в avraam гор нет — тривиальный PASS)
const mtnGlyphs = r.places.filter(p => p.glyph === 'mountain');
out.push(['mountain-glyph only on type mountain (§15.5)', mtnGlyphs.length === 0 ? 'PASS (no mountain places)' : 'FLAG', `n=${mtnGlyphs.length}`]);

// B. Правило 6: симуляция вех — первое место этапа, дубликаты позиций не допускаются
const seen = new Map(), stones = [];
for (const p of r.places) {
  if (p.asRegion || p.noRoute) continue;
  if (typeof p.stage === 'number' && !seen.has(p.stage)) {
    seen.set(p.stage, p.id);
    const dx = p.mileDx || 0, dy = p.mileDy || 0;
    const fix = p.mileDx != null || p.mileDy != null;
    stones.push({ stage: p.stage, id: p.id, x: p.x + dx, y: p.y + dy, g: !!p.glyph, fix });
  }
}
stones.sort((a, b) => a.stage - b.stage);
const POS = new Map();
for (const s of stones) { const key = `${s.x},${s.y}`; POS.set(key, [...(POS.get(key) || []), s.stage]); }
const dups = [...POS.entries()].filter(([, v]) => v.length > 1);
out.push(['milestone positions unique', dups.length === 0 ? 'PASS' : 'FLAG', JSON.stringify(stones.map(s => ({ stage: s.stage, at: s.id, dx: s.x, dy: s.y, glyph: s.g, fix: s.fix }))) + (dups.length ? ` | DUPLICATED: ${JSON.stringify(dups)}` : '')]);

// C. Правило 6: вехи этапов — только у маршрутных мест (not cand/ctx in milestoneIds; движок допускает cand как показ свидетельством)
const nonRoute = stones.filter(s => { const p = r.places.find(pp => pp.id === s.id); return p.type === 'region' || p.type === 'ctx'; });
out.push(['milestones on route places only', nonRoute.length === 0 ? 'PASS' : 'FLAG', `offenders=[${nonRoute.map(s => s.id)}]`]);

// D. Счётчиков вех = 8 (по одной на этап)
out.push(['exactly one milestone per stage (8)', stones.length === r.stages.length ? 'PASS' : 'FLAG', `milestones=${stones.length} stages=${r.stages.length}`]);

// E. Фото-счёт данных против текста no-JS в AvraamMap.astro
let photoTotal = 0;
const perPlace = [];
for (const p of r.places) { const v = p.photos || p.photo || null; if (v) { photoTotal += Array.isArray(v) ? v.length : 1; perPlace.push([p.id, Array.isArray(v) ? v.length : 1]); } }
const astro = readFileSync(ASTRO, 'utf8');
const m = astro.match(/(\d+)\s*фотографи/);
const astroCount = m ? Number(m[1]) : null;
out.push(['photo count: data vs astro text', astroCount === photoTotal ? 'PASS' : 'FLAG', `data=${photoTotal} places=${perPlace.length} astro-claim=${astroCount}`]);

// F. Семантическая согласованность типа cand (кандидаты визуально отличаются от main) — информация
const candMile = stones.filter(s => { const p = r.places.find(pp => pp.id === s.id); return p && p.type === 'cand'; });
out.push(['milestones on candidate points (informational)', 'INFO', `candidates-as-milestone=[${candMile.map(s => `${s.id}@stage ${s.stage}`).join(', ') || 'none'}]`]);

// G. Тонкие этапы (по одному месту) — информация
const perStage = new Map();
for (const p of r.places) if (p.stage != null) perStage.set(p.stage, (perStage.get(p.stage) || 0) + 1);
const thin = [...perStage.entries()].filter(([, n]) => n === 1).map(([i, n]) => `${i}`);
out.push(['thin stages (1 place)', 'INFO', `stages=[${thin.join(', ')}]`]);

for (const [rule, status, detail] of out) console.log(`${status.padEnd(5)} | ${rule} :: ${detail}`);
console.log('---');
console.log('UNVERIFIED: пиксели, скрины, golden set, hit-targets, движковый рендер, «ДА» владельца.');
