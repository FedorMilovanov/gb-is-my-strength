#!/usr/bin/env node
// Влить верифицированную (веб + консерв. библеистика/ассириология) разметку народов
// в table-of-nations.json: confidence, spravka, sources, mythWatch; ident ← identRu.
// Структура дерева (кто чей сын) НЕ трогается — она из Быт 10 и достоверна.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
const RES = fileURLToPath(new URL('../../data/genealogy/v2/research/nations/', import.meta.url));
const OUT = fileURLToPath(new URL('../../data/genealogy/v2/table-of-nations.json', import.meta.url));

const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const key = (en, ref) => norm(en) + '|' + norm(ref);

const map = new Map();
for (const f of ['japheth.json', 'ham.json', 'shem.json']) {
  const arr = JSON.parse(await readFile(join(RES, f), 'utf8'));
  for (const e of arr) {
    const k = key(e.en, e.ref);
    if (!e.en || !e.ref || map.has(k)) throw new Error(`Missing or duplicate nation research identity: ${f}: ${k}`);
    if (!['certain', 'probable', 'disputed', 'obscure'].includes(e.confidence) || !Array.isArray(e.sources) || !e.sources.length) throw new Error(`Invalid research evidence fields: ${f}: ${k}`);
    map.set(k, e);
  }
}
console.log('research entries:', map.size);

const doc = JSON.parse(await readFile(OUT, 'utf8'));
let hit = 0; const miss = []; const seen = new Set();
(function walk(list) {
  for (const n of list ?? []) {
    if (n.en && n.ref) {
      const k = key(n.en, n.ref);
      if (seen.has(k)) throw new Error(`Duplicate table identity: ${k}`);
      seen.add(k);
      const r = map.get(k);
      if (r) {
        n.confidence = r.confidence;
        n.spravka = r.spravkaRu;
        n.sources = r.sources;
        n.mythWatch = r.mythWatch ?? null;
        if (r.identRu) n.ident = r.identRu;          // верифицированное отождествление
        map.delete(key(n.en, n.ref));
        hit++;
      } else if (n.kind !== undefined || n.children?.length >= 0) {
        // узел-народ без совпадения (кроме ветвей/корня) — на контроль
        if (!['Japheth', 'Ham', 'Shem'].includes(n.en)) miss.push(`${n.ru} (${n.en}, ${n.ref})`);
      }
    }
    walk(n.children);
  }
})(doc.branches);

if (miss.length || map.size) throw new Error(`Nation research join incomplete: missing=${miss.join('; ')} extra=${[...map.keys()].join('; ')}`);
// Importing the research batch does not independently certify its evidence.

doc._meta.confidenceLegend = { certain: 'широкий консенсус', probable: 'хорошо обосновано, не бесспорно', disputed: 'мнения расходятся', obscure: 'данных мало' };
doc._meta.mythWatchNote = 'mythWatch отмечает популярные, но НЕнаучные отождествления, которые не следует распространять (напр. Магог=Россия, Фарсис=Британия, «проклятие Хама» как оправдание расизма, Фалек=раскол континентов).';

await writeFile(OUT, JSON.stringify(doc, null, 1) + '\n');
console.log(`влито в узлы: ${hit}`);
console.log('не сопоставлены (research, лишние ключи):', [...map.keys()]);
console.log('узлы-народы без разметки:', miss.length ? miss : '—');
