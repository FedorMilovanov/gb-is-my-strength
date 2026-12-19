/** Regression oracle for the composed G05 importer + curated data.
 * Independent expected identity cases; do not generate these from importer mappings.
 * Uses disposable directories; never writes the repository's research or data.
 */
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DATA = 'data/genealogy/v2';
const SCRIPT = 'scripts/genealogy-build/apply-etymology-research.mjs';

// Reviewed subjects from W12 and A04 (selected biblical anchors, not all existing mappings).
export const IDENTITY_CASES = [
  ['kings-of-judah.json', 'Abijah', 'Abijah@1Ki.14.31'], // Judah's king
  ['kings-of-judah.json', 'Jehoram', 'Jehoram@1Ki.22.50'], // Jehoshaphat's son
  ['kings-of-judah.json', 'Uzziah', 'Uzziah@2Ki.14.21'], // Amaziah's son
  ['david-court.json', 'Jonathan', 'Jonathan@1Sa.13.2'], // Saul's son
  ['david-court.json', 'Nathan', 'Nathan@2Sa.7.2'], // prophet
  ['major-prophets.json', 'Jeremiah', 'Jeremiah@2Ch.35.25'], // prophet
  ['major-prophets.json', 'Hilkiah', 'Hilkiah@2Ki.22.4'], // Josiah's high priest
  ['major-prophets.json', 'Baruch', 'Baruch@Jer.32.12'], // Jeremiah's scribe
  ['major-prophets.json', 'Daniel', 'Daniel@Ezk.14.14'], // corpus key for prophet; identification debate remains editorial
  ['major-prophets.json', 'Hananiah', 'Hananiah@Dan.1.6'], // Shadrach
  ['major-prophets.json', 'Mishael', 'Mishael@Dan.1.6'], // Meshach
  ['major-prophets.json', 'Azariah', 'Azariah@Dan.1.6'], // Abednego
  ['bosheth-elisha.json', 'Naaman', 'Naaman@2Ki.5.1'], // Syrian commander
  ['bosheth-elisha.json', 'Jair', 'Jair@Jdg.10.3'], // judge
  ['bosheth-elisha.json', 'Tola', 'Tola@Jdg.10.1'], // judge
  ['ruth-circle.json', 'Zerah', 'Zerah@Gen.38.30'], // Perez's twin
  ['antediluvian.json', 'Enoch', 'Enoch@Gen.5.18'], // Sethite line
  ['judges-conquest.json', 'Deborah', 'Deborah@Jdg.4.4'], // judge, not nurse
];

const read = file => JSON.parse(readFileSync(file, 'utf8'));
const write = (file, value) => writeFileSync(file, JSON.stringify(value, null, 1) + '\n');

function fixture(root, action) {
  const box = mkdtempSync(path.join(os.tmpdir(), 'gb-etymology-contract-'));
  try {
    const data = path.join(box, DATA);
    mkdirSync(path.dirname(path.join(box, SCRIPT)), { recursive: true });
    mkdirSync(data, { recursive: true });
    cpSync(path.join(root, SCRIPT), path.join(box, SCRIPT));
    for (const file of ['persons.json', 'name-etymology.json', 'research/etymology']) {
      mkdirSync(path.dirname(path.join(data, file)), { recursive: true });
      cpSync(path.join(root, DATA, file), path.join(data, file), { recursive: true });
    }
    const target = path.join(data, 'name-etymology.json');
    const batch = file => path.join(data, 'research/etymology', file);
    const run = () => {
      const before = readFileSync(target);
      const mtime = statSync(target).mtimeMs;
      const result = spawnSync(process.execPath, [path.join(box, SCRIPT)], {
        cwd: os.tmpdir(), encoding: 'utf8', timeout: 30000,
      });
      if (result.error) throw result.error;
      assert.equal(result.signal, null, 'importer must exit normally');
      const after = readFileSync(target);
      assert.deepEqual(readdirSync(data).filter(name => name.startsWith('.name-etymology.json.')), [], 'orphan temporary files');
      return { result, before, after, mtimeUnchanged: statSync(target).mtimeMs === mtime };
    };
    return action({ data, target, batch, run });
  } finally { rmSync(box, { recursive: true, force: true }); }
}
function unchanged(witness, status, reason) {
  assert.equal(witness.result.status, status, witness.result.stderr || witness.result.stdout);
  assert.ok(witness.before.equals(witness.after), 'output bytes changed');
  assert.ok(witness.mtimeUnchanged, 'output mtime changed');
  if (reason) assert.match(witness.result.stderr, reason);
}

function removeExpected(target, key) {
  const doc = read(target);
  assert.equal(doc.entries.filter(e => e.key === key).length, 1, 'precondition: exact curated record exists');
  doc.entries = doc.entries.filter(e => e.key !== key);
  write(target, doc);
}

function researchEntry(batchPath, en) {
  const entries = read(batchPath).entries.filter(e => e.en === en);
  assert.equal(entries.length, 1, 'precondition: exact research subject exists');
  return entries[0];
}

// Exported for independent mutation tests; canonical run uses all cases.
export function verifyIdentityCase(root, [file, en, key]) {
  fixture(root, ({ data, target, batch, run }) => {
    const persons = read(path.join(data, 'persons.json')).filter(p => p.en === en);
    assert.ok(persons.length > 1, 'precondition: multiple namesakes');
    assert.ok(persons.some(p => p.key === key), 'precondition: expected person exists');
    const entry = researchEntry(batch(file), en);
    removeExpected(target, key);
    const before = read(target);
    const result = run();
    assert.equal(result.result.status, 0, result.result.stderr);
    const after = read(target);
    const restored = after.entries.filter(e => e.key === key);
    assert.equal(restored.length, 1, 'expected key was not restored: ' + key);
    assert.deepEqual(restored[0].note, entry.note, 'research note assigned to wrong person');
    assert.deepEqual(restored[0].sources, entry.sources, 'research sources differ');
    assert.deepEqual(after.entries.filter(e => e.key !== key), before.entries, 'unrelated identities changed');
    assert.deepEqual(after.lexemes, before.lexemes, 'curated lexical data changed');
    assert.deepEqual({ ...after, entries: before.entries }, before, 'unrelated top-level data changed');
    unchanged(run(), 0);
  });
}

export function runEtymologyImportTests() {
  let checks = 0;
  const pass = label => { checks++; console.log('[etymology-import] ok:', label); };
  fixture(ROOT, ({ run }) => {
    unchanged(run(), 0);
    unchanged(run(), 0);
  });
  pass('full real corpus replay twice without changing bytes or mtime');

  for (const specimen of IDENTITY_CASES) {
    const [file, en, key] = specimen;
    verifyIdentityCase(ROOT, specimen);
    pass('restore only ' + key);
    fixture(ROOT, ({ batch, run }) => {
      write(batch('zzz-regression-foreign-batch.json'), { entries: [researchEntry(batch(file), en)] });
      unchanged(run(), 1, /ambiguous name/);
    });
    pass('reject foreign-batch namesake ' + en);
  }

  for (const [label, change] of [
    ['missing', e => delete e.sources], ['empty', e => { e.sources = []; }],
    ['wrong type', e => { e.sources = 'BDB'; }], ['blank', e => { e.sources = [' ']; }],
    ['non-string', e => { e.sources = [42]; }],
  ]) {
    fixture(ROOT, ({ target, batch, run }) => {
      removeExpected(target, 'Enoch@Gen.5.18');
      const f = batch('antediluvian.json'), doc = read(f);
      change(doc.entries.find(e => e.en === 'Enoch'));
      write(f, doc);
      unchanged(run(), 1, /Invalid research sources/);
    });
    pass('reject malformed sources: ' + label);
  }

  fixture(ROOT, ({ data, target, batch, run }) => {
    removeExpected(target, 'Enoch@Gen.5.18');
    const persons = read(path.join(data, 'persons.json'));
    const counts = new Map(), keys = new Set(read(target).entries.map(e => e.key));
    for (const p of persons) counts.set(p.en, (counts.get(p.en) || 0) + 1);
    const fresh = persons.find(p => p.en && !p.en.startsWith('Unnamed') && counts.get(p.en) === 1 && !keys.has(p.key));
    assert.ok(fresh, 'precondition: unique fresh person available');
    write(batch('zzz-regression-invalid-sources.json'), { entries: [{ en: fresh.en, meaningRu: 'test fixture', sources: [] }] });
    unchanged(run(), 1, /Invalid research sources/);
  });
  pass('late bad sources cannot persist earlier valid restoration');

  fixture(ROOT, ({ batch, run }) => {
    const f = batch('edom-nations.json'), doc = read(f);
    delete doc.entries.find(e => e.en === 'Dedan').sources;
    write(f, doc);
    unchanged(run(), 1, /Invalid research sources/);
  });
  pass('validate research sources before lexical shortcut');

  fixture(ROOT, ({ target, batch, run }) => {
    removeExpected(target, 'Enoch@Gen.5.18');
    write(batch('zzz-regression-unknown-person.json'), { entries: [{ en: 'GB_TEST_NO_PERSON_981341', sources: ['synthetic test'], meaningRu: 'test fixture' }] });
    unchanged(run(), 1, /no matching person/);
  });
  pass('late unknown person cannot persist earlier valid restoration');

  fixture(ROOT, ({ target, batch, run }) => {
    removeExpected(target, 'Enoch@Gen.5.18');
    writeFileSync(batch('zzz-regression-malformed-json.json'), '{');
    unchanged(run(), 1);
  });
  pass('late malformed JSON cannot persist earlier valid restoration');

  fixture(ROOT, ({ target, run }) => {
    removeExpected(target, 'Enoch@Gen.5.18');
    const doc = read(target);
    assert.equal(doc.lexemes.filter(e => e.id === 'H1719').length, 1);
    doc.lexemes = doc.lexemes.filter(e => e.id !== 'H1719');
    write(target, doc);
    unchanged(run(), 1, /missing curated lexical record H1719/);
  });
  pass('missing composed lexical requirement cannot persist earlier restoration');
  console.log('[etymology-import] checks:', checks);
  return checks;
}
