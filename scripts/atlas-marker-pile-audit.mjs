#!/usr/bin/env node
/**
 * atlas-marker-pile-audit.mjs — различает ОСОЗНАННУЮ и НЕОЗНАЧЕННУЮ кучу маркеров.
 *
 * ПРОБЛЕМА. `atlas-label-audit.js` считает пару дефектом, если маркеры ближе
 * 2*MARKER_R. Но у движка есть легитимный сценарий «несколько мест в одной
 * точке»: `resolveTapTarget` (map-engine.js:2279) собирает кучу в радиусе
 * `MARKER_TAP_RADIUS` и циклически переключает её по повторному тапу в течение
 * 4 секунд. То есть куча — не обязательно дефект: если автор карты развёл
 * ПОДПИСИ (labelAnchor + leader), все места остаются и кликабельны, и читаемы.
 *
 * ПРИМЕР (yeshua). `jerusalem_temple`, `jerusalem_passion`, `golgotha`, `tomb`
 * стоят в (623,800) и (622,799) — фактически одна точка, — но у них ЧЕТЫРЕ
 * разных `labelAnchor` (w / sw / nw / n) и четыре разных `leader`
 * (0,-4 / -14,16 / -8,-14 / 0,-32). Это осознанная декластеризация подписей.
 * Аудит видит 2 пары с distance 0 и не может отличить её от случайного
 * наложения, где подписи тоже свалятся в кучу.
 *
 * ПРАВИЛО.
 *   НЕОЗНАЧЕННАЯ куча — хотя бы у двух мест в куче совпадают и `labelAnchor`,
 *   и `leader`. Тогда подписи действительно накладываются друг на друга.
 *   ОСОЗНАННАЯ — все места в куче имеют различимые подписи (разный anchor или
 *   разный leader), и пользователь доберётся до каждого через cycle-tap.
 *
 * Это НЕ ослабление гейта: количество находок не уменьшается, а делится на два
 * класса, и «неознaware» остаётся красным. Смысл в том, что осознанную кучу
 * нельзя требовать «развести» — это уничтожит историческую точность (Голгофа и
 * Гробница стоят рядом по тексту, а не по ошибке).
 *
 * Запуск:
 *   node scripts/atlas-marker-pile-audit.mjs           — отчёт по всем картам
 *   node scripts/atlas-marker-pile-audit.mjs --check   — exit 1 при НЕОЗНАЧЕННОЙ куче
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(new URL('.', import.meta.url)));
const KARTY = path.join(ROOT, 'karty');
const CHECK = process.argv.includes('--check');

// Совпадает с моделью аудита: 2 * MARKER_R (радиус бейджа этапа).
const MARKER_R = 8;
const PILE_RADIUS = MARKER_R * 2;

const slugOf = (p) => `${p.labelAnchor ?? ''}|${p.leader ? `${p.leader.dx},${p.leader.dy}` : ''}|${p.side ?? ''}`;

function audit(route, slug) {
  const places = (route.places || []).filter((p) => typeof p.x === 'number' && typeof p.y === 'number');
  // ВАЖНО: только ПРЯМЫЕ пары. Транзитивное замыкание («связные компоненты»)
  // склеивает цепочки: Вифлеем оказывался в одной «куче» с Гробницей через
  // промежуточные точки, хотя между ними ~30 units. Аудит тоже судит по парам,
  // поэтому гранулярность обязана совпадать.
  const piles = [];
  for (let i = 0; i < places.length; i += 1) {
    for (let j = i + 1; j < places.length; j += 1) {
      const distance = Math.hypot(places[i].x - places[j].x, places[i].y - places[j].y);
      if (distance >= PILE_RADIUS) continue;
      const a = places[i];
      const b = places[j];
      const intentional = slugOf(a) !== slugOf(b);
      piles.push({
        slug,
        at: `${a.x},${a.y}`,
        distance: Math.round(distance * 10) / 10,
        places: [a.id, b.id],
        anchors: [a.labelAnchor ?? '-', b.labelAnchor ?? '-'],
        leaders: [a.leader ? `${a.leader.dx},${a.leader.dy}` : '-', b.leader ? `${b.leader.dx},${b.leader.dy}` : '-'],
        verdict: intentional ? 'INTENTIONAL' : 'UNINTENTIONAL',
      });
    }
  }
  return piles;
}

export { audit as auditPiles, slugOf };

const isCli = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
const slugs = isCli ? fs.readdirSync(KARTY)
  .filter((d) => !d.startsWith('_') && fs.existsSync(path.join(KARTY, d, 'route.json')))
  .sort() : [];

let intentional = 0;
if (isCli) {
let unintentional = 0;
console.log('[atlas-marker-pile] куча = >=2 мест ближе ' + PILE_RADIUS + ' units\n');
for (const slug of slugs) {
  const route = JSON.parse(fs.readFileSync(path.join(KARTY, slug, 'route.json'), 'utf8'));
  const piles = audit(route, slug);
  const bad = piles.filter((p) => p.verdict === 'UNINTENTIONAL');
  intentional += piles.length - bad.length;
  unintentional += bad.length;
  if (!piles.length) continue;
  console.log(`${slug}: пар ${piles.length} (осознанных ${piles.length - bad.length}, неосознанных ${bad.length})`);
  for (const p of piles) {
    const mark = p.verdict === 'INTENTIONAL' ? '✔' : '❌';
    console.log(`  ${mark} @${p.at} d=${p.distance} [${p.verdict}] ${p.places.join(' × ')}`);
    console.log(`      anchors=${p.anchors.join('/')}  leaders=${p.leaders.join(' / ')}`);
  }
}
console.log(`\nВСЕГО: осознанных ${intentional}, неосознанных ${unintentional}`);

if (CHECK && unintentional) {
  console.error(`\n❌ ATLAS MARKER PILE: ${unintentional} неосознанных куч — подписи наложатся`);
  process.exit(1);
}
if (CHECK) console.log(`\n✅ ATLAS MARKER PILE: неосознанных куч нет (${intentional} осознанных)`);
}
