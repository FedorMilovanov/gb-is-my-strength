#!/usr/bin/env node
/**
 * apply-etymology-research.mjs — вливание исследовательских батчей этимологий
 * (data/genealogy/v2/research/etymology/*.json) в name-etymology.json.
 *
 * Правила:
 *  - ключ записи = persons.json key (En@Ref); уникальное en→key резолвится по persons,
 *    неоднозначные имена требуют явного KEY_OVERRIDES; отсутствующие ключи блокируются;
 *    исключение — явно перечисленные неперсональные исследовательские сущности;
 *  - идемпотентно: существующие key не перезатираются (ядро 70 — курируемый
 *    слой, победа за ним);
 *  - детерминизм: без Date.now()/Math.random(); сортировка стабильная.
 *
 * Pure Node, без зависимостей.
 */
import { readFile, readdir, open, rename, unlink } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const V2 = path.resolve(HERE, '..', '..', 'data', 'genealogy', 'v2');
const RES = path.join(V2, 'research', 'etymology');

// Inherited, explicitly batch-scoped mappings; no global alias or non-person fallback.
const BATCH_LEGACY_OVERRIDES = new Map([
  ["postdiluvian.json:Arphaxad", {"key":"Arpachshad@Gen.10.22","expectedEn":"Arpachshad"}],
  ["kings-of-judah.json:Jeconiah", {"key":"Jehoiachin@2Ki.24.6","expectedEn":"Jehoiachin"}],
  ["kings-of-judah.json:Abijah", {"key":"Abijah@1Ki.14.31","expectedEn":"Abijah"}],
  ["kings-of-judah.json:Jehoram", {"key":"Jehoram@1Ki.22.50","expectedEn":"Jehoram"}],
  ["kings-of-judah.json:Uzziah", {"key":"Uzziah@2Ki.14.21","expectedEn":"Uzziah"}],
  ["northern-kings.json:Jehoash", {"key":"Joash@2Ki.13.9","expectedEn":"Joash"}],
  ["apostles-12.json:James son of Alphaeus", {"key":"James@Mat.10.3","expectedEn":"James"}],
  ["apostles-12.json:Thaddaeus", {"key":"Judas@Mat.10.3","expectedEn":"Judas"}],
  ["apostles-12.json:Judas Iscariot", {"key":"Judas@Mat.10.4","expectedEn":"Judas"}],
  ["apostles-12.json:Simon the Zealot", {"key":"Simon@Mat.10.4","expectedEn":"Simon"}],
  ["david-court.json:Jonathan", {"key":"Jonathan@1Sa.13.2","expectedEn":"Jonathan"}],
  ["david-court.json:Nathan", {"key":"Nathan@2Sa.7.2","expectedEn":"Nathan"}],
  ["major-prophets.json:Jeremiah", {"key":"Jeremiah@2Ch.35.25","expectedEn":"Jeremiah"}],
  ["major-prophets.json:Hilkiah", {"key":"Hilkiah@2Ki.22.4","expectedEn":"Hilkiah"}],
  ["major-prophets.json:Baruch", {"key":"Baruch@Jer.32.12","expectedEn":"Baruch"}],
  ["major-prophets.json:Daniel", {"key":"Daniel@Ezk.14.14","expectedEn":"Daniel"}],
  ["major-prophets.json:Hananiah", {"key":"Hananiah@Dan.1.6","expectedEn":"Hananiah"}],
  ["major-prophets.json:Mishael", {"key":"Mishael@Dan.1.6","expectedEn":"Mishael"}],
  ["major-prophets.json:Azariah", {"key":"Azariah@Dan.1.6","expectedEn":"Azariah"}],
  ["nt-circle.json:Mary Magdalene", {"key":"Mary_Magdalene@Mat.27.56","expectedEn":"Mary_Magdalene"}],
  ["bosheth-elisha.json:Naaman", {"key":"Naaman@2Ki.5.1","expectedEn":"Naaman"}],
  ["bosheth-elisha.json:Ben-Hadad", {"key":"Ben-hadad@1Ki.15.18","expectedEn":"Ben-hadad"}],
  ["bosheth-elisha.json:Jair", {"key":"Jair@Jdg.10.3","expectedEn":"Jair"}],
  ["bosheth-elisha.json:Tola", {"key":"Tola@Jdg.10.1","expectedEn":"Tola"}],
  ["ruth-circle.json:Zerah", {"key":"Zerah@Gen.38.30","expectedEn":"Zerah"}],
  ["edom-nations.json:Edom", {"key":"Edom@Gen.25.30","expectedEn":null,"reason":"Existing curated research-only entity, not a TIPNR person"}],
  ["edom-nations.json:Bozrah", {"key":"Bozrah@Gen.36.33","expectedEn":null,"reason":"Existing curated research-only entity, not a TIPNR person"}],
  ["edom-nations.json:Molech", {"key":"Molech@Lev.18.21","expectedEn":null,"reason":"Existing curated research-only entity, not a TIPNR person"}],
]);

// Source-qualified homonyms: never apply these outside the original batch.
const BATCH_OVERRIDES = new Map([
  ['antediluvian.json:Enoch', 'Enoch@Gen.5.18'],
  ['judges-conquest.json:Deborah', 'Deborah@Jdg.4.4'],
  ['major-prophets.json:Shaphan', 'Shaphan@2Ki.22.3'],
  ['major-prophets.json:Gedaliah', 'Gedaliah@2Ki.25.22'],
  ['postdiluvian.json:Nahor', 'Nahor@Gen.11.22'],
  ['postexilic-nt.json:Ezra', 'Ezra@Ezr.7.1'],
  ['postexilic-nt.json:Nehemiah', 'Nehemiah@Neh.1.1'],
  ['postexilic-nt.json:Mordecai', 'Mordecai@Est.2.5'],
  ['postexilic-nt.json:John', 'John@Mat.3.1'],
  ['postexilic-nt.json:Lazarus', 'Lazarus@Jhn.11.1'],
  ['ruth-circle.json:Ram', 'Ram@Rut.4.19'],
  ['ruth-circle.json:Amminadab', 'Amminadab@Exo.6.23'],
  ['ruth-circle.json:Mahlah', 'Mahlah@Num.26.33'],
  ['women-ot-2.json:Miriam', 'Miriam@Exo.15.20'],
  // Subject-specific research notes, not global aliases for homonyms.
  ['antediluvian.json:Mahalalel', 'Mahalalel@Gen.5.12'],
  ['antediluvian.json:Lamech', 'Lamech@Gen.5.25'],
  ['apostles-12.json:James', 'James@Mat.4.21'],
  ['apostles-12.json:Philip', 'Philip@Mat.10.3'],
  ['bosheth-elisha.json:Mephibosheth', 'Mephibosheth@2Sa.4.4'],
  ['bosheth-elisha.json:Eliakim', 'Eliakim@2Ki.18.18'],
  ['david-court.json:Joab', 'Joab@1Sa.26.6'],
  ['david-court.json:Adonijah', 'Adonijah@2Sa.3.4'],
  ['david-court.json:Uriah', 'Uriah@2Sa.11.3'],
  ['edom-nations.json:Eliphaz', 'Eliphaz@Gen.36.4'],
  ['exodus-circle.json:Bezalel', 'Bezalel@Exo.31.2'],
  ['exodus-circle.json:Hur', 'Hur@Exo.17.10'],
  ['judges-conquest.json:Joshua', 'Joshua@Exo.17.9'],
  ['judges-conquest.json:Caleb', 'Caleb@Num.13.6'],
  ['judges-conquest.json:Ehud', 'Ehud@Jdg.3.15'],
  ['judges-conquest.json:Hezron', 'Hezron@Gen.46.12'],
  ['kings-of-judah.json:Asa', 'Asa@1Ki.15.8'],
  ['kings-of-judah.json:Jehoshaphat', 'Jehoshaphat@1Ki.15.24'],
  ['kings-of-judah.json:Jotham', 'Jotham@2Ki.15.5'],
  ['kings-of-judah.json:Ahaz', 'Ahaz@2Ki.15.38'],
  ['kings-of-judah.json:Hezekiah', 'Hezekiah@2Ki.16.20'],
  ['kings-of-judah.json:Manasseh', 'Manasseh@2Ki.20.21'],
  ['kings-of-judah.json:Josiah', 'Josiah@1Ki.13.2'],
  ['levites-priests.json:Amram', 'Amram@Exo.6.18'],
  ['levites-priests.json:Phinehas', 'Phinehas@Exo.6.25'],
  ['levites-priests.json:Eleazar', 'Eleazar@Exo.6.23'],
  ['levites-priests.json:Zadok', 'Zadok@2Sa.8.17'],
  ['levites-priests.json:Korah', 'Korah@Exo.6.21'],
  // Source notes identify these particular prophets, rulers and family members.
  ['minor-prophets.json:Joel', 'Joel@Jol.1.1'],
  ['minor-prophets.json:Amos', 'Amos@Amo.1.1'],
  ['minor-prophets.json:Micah', 'Micah@Jer.26.18'],
  ['minor-prophets.json:Nahum', 'Nahum@Nam.1.1'],
  ['minor-prophets.json:Zephaniah', 'Zephaniah@Zep.1.1'],
  ['minor-prophets.json:Zechariah', 'Zechariah@Ezr.5.1'],
  ['northern-kings.json:Omri', 'Omri@1Ki.16.16'],
  ['northern-kings.json:Ahab', 'Ahab@1Ki.16.28'],
  ['northern-kings.json:Jehu', 'Jehu@1Ki.19.16'],
  ['northern-kings.json:Elijah', 'Elijah@1Ki.17.1'],
  ['northern-kings.json:Hoshea', 'Hoshea@2Ki.15.30'],
  ['postdiluvian.json:Shelah', 'Shelah@Gen.10.24'],
  ['postdiluvian.json:Eber', 'Eber@Gen.10.21'],
  ['matriarchs-women.json:Tamar', 'Tamar@Gen.38.6'],
  ['matriarchs-women.json:Mary', 'Mary@Mat.1.16'],
  ['women-ot-2.json:Abigail', 'Abigail@1Sa.25.3'],
  ['women-ot-2.json:Athaliah', 'Athaliah@2Ki.8.26'],
  ['nt-circle.json:Mary', 'Mary@Mat.1.16'],
]);

// Multi-subject notes are represented by curated lexical records, never one arbitrary person.
const BATCH_LEXEMES = new Map([
  ['edom-nations.json:Dedan', 'H1719'],
  ['edom-nations.json:Uz', 'H5780'],
  ['exodus-circle.json:Abimelech', 'H40'],
  ['minor-prophets.json:Obadiah', 'H5662'],
  ['northern-kings.json:Jeroboam', 'H3379'],
]);

function strongRoot(value) {
  const match = /^([HG])0*(\d+)[A-Z]*$/u.exec(String(value ?? ''));
  return match ? match[1] + String(Number(match[2])) : null;
}

// Explicit research-only entities; never silently treat them as TIPNR persons.
const NON_PERSON_KEYS = new Set(['Edom@Gen.25.30', 'Bozrah@Gen.36.33', 'Molech@Lev.18.21']);

function resolveResearchKey(en, enToKeys, personKeys, personByKey, nonPersonKeys, batchFile) {
  const scoped = BATCH_OVERRIDES.get(`${batchFile}:${en}`);
  if (scoped !== undefined) {
    return personKeys.has(scoped) && enToKeys.get(en)?.has(scoped)
      ? { key: scoped }
      : { reason: `invalid scoped override ${scoped}` };
  }
  const inherited = BATCH_LEGACY_OVERRIDES.get(batchFile + ":" + en);
  if (inherited !== undefined) {
    const { key, expectedEn, reason } = inherited;
    const valid = expectedEn === null
      ? nonPersonKeys.has(key) && typeof reason === "string" && reason.length > 0
      : personKeys.has(key) && personByKey.get(key)?.en === expectedEn
        && (expectedEn !== en || enToKeys.get(en)?.has(key));
    return valid ? { key } : { reason: "invalid source-qualified override " + key };
  }
  const candidates = [...(enToKeys.get(en) ?? [])].sort();
  if (candidates.length === 1) return { key: candidates[0] };
  return { reason: candidates.length
    ? `ambiguous name (${candidates.join(', ')})`
    : 'no matching person' };
}

async function main() {
  const outputPath = path.join(V2, 'name-etymology.json');
  const original = await readFile(outputPath, 'utf8');
  const main = JSON.parse(original);
  const persons = JSON.parse(await readFile(path.join(V2, 'persons.json'), 'utf8'));
  const parr = Array.isArray(persons) ? persons : (persons.persons || Object.values(persons));
  const enToKeys = new Map();
  const personKeys = new Set();
  for (const p of parr) {
    if (!p.en || !p.key) continue;
    personKeys.add(p.key);
    if (!enToKeys.has(p.en)) enToKeys.set(p.en, new Set());
    enToKeys.get(p.en).add(p.key);
  }
  const haveKey = new Set(main.entries.map(e => e.key));
  const personByKey = new Map(parr.map(p => [p.key, p]));

  const files = (await readdir(RES)).filter(f => f.endsWith('.json')).sort();
  const byKey = new Map(main.entries.map(e => [e.key, e]));
  let added = 0, skipped = 0, enriched = 0, lexical = 0; const noKey = [];
  for (const f of files) {
    const batch = JSON.parse(await readFile(path.join(RES, f), 'utf8'));
    if (!Array.isArray(batch.entries)) throw new Error(`Invalid entries array: ${f}`);
    for (const e of batch.entries) {
      if (!e || typeof e.en !== 'string' || !e.en.trim()) throw new Error(`Invalid research entry: ${f}`);
      if (!Array.isArray(e.sources) || e.sources.length === 0 ||
          e.sources.some(source => typeof source !== 'string' || !source.trim())) {
        throw new Error(`Invalid research sources: ${f}: ${e.en}`);
      }
      const lexicalId = BATCH_LEXEMES.get(`${f}:${e.en}`);
      if (lexicalId !== undefined) {
        const records = (main.lexemes ?? []).filter(record => record.id === lexicalId);
        if (!records.length) { noKey.push(`${f}: ${e.en} — missing curated lexical record ${lexicalId}`); continue; }
        const candidates = [...(enToKeys.get(e.en) ?? [])];
        const record = records[0];
        if (records.length !== 1 || 'key' in record || !Array.isArray(record.strongs) ||
            !record.strongs.includes(lexicalId) || !Array.isArray(record.sources) || !record.sources.length ||
            candidates.length < 2 || !candidates.every(k => {
              const primary = personByKey.get(k)?.names?.[0];
              return primary?.en === e.en && strongRoot(primary.strong) === lexicalId;
            })) throw new Error(`Invalid lexical subject: ${f}: ${e.en} → ${lexicalId}`);
        lexical++; continue;
      }
      const { key, reason } = resolveResearchKey(e.en, enToKeys, personKeys, personByKey, NON_PERSON_KEYS, f);
      if (!key) { noKey.push(`${f}: ${e.en} — ${reason}`); continue; }
      if (haveKey.has(key)) {
        // существующую запись не перезатираем (ядро побеждает), но
        // пустые поля дозаполняем из батча — например, отображаемое ru
        const cur = byKey.get(key);
        if (cur && !cur.ru && e.ru) { cur.ru = e.ru; enriched++; }
        skipped++; continue;
      }
      const rec = { key, heb: e.heb ?? null, translit: e.translit ?? null,
        meaningRu: e.meaningRu ?? null, note: e.note ?? null,
        sources: e.sources, confidence: e.confidence ?? 'probable', elements: [] };
      if (e.ru) rec.ru = e.ru;
      main.entries.push(rec);
      byKey.set(key, rec); haveKey.add(key); added++;
    }
  }
  if (noKey.length) throw new Error('Unresolved research inputs: ' + noKey.join('; '));
  const serialized = JSON.stringify(main, null, 1) + '\n';
  if (serialized !== original) {
    const temp = path.join(V2, '.name-etymology.json.' + randomUUID() + '.tmp');
    let owned = false;
    try {
      const file = await open(temp, 'wx');
      owned = true;
      try { await file.writeFile(serialized, 'utf8'); }
      finally { await file.close(); }
      await rename(temp, outputPath);
      owned = false;
    } finally {
      if (owned) await unlink(temp).catch(error => { if (error.code !== 'ENOENT') throw error; });
    }
  }
  console.log(`[apply-etymology] батчей ${files.length} · добавлено ${added} · уже были ${skipped} · дозаполнено ru ${enriched} · лексических ${lexical} · всего ${main.entries.length}`);
}

main().catch(e => { console.error(e); process.exit(1); });
