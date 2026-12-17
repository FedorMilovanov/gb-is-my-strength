'use strict';

// Local filesystem, single cooperating writer per slug. Atomic directory lock
// is portable; a crash leaves it fail-closed. Remove only the lock directory
// after independently confirming all exporters for this slug have stopped.
// Never remove the journal or staging directory to clear a stale lock.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

function beginExport(outDir, slug) {
  if (typeof slug !== 'string' || !/^[a-z0-9][a-z0-9-]*$/.test(slug)) throw new Error('Invalid export slug');
  const root = path.resolve(outDir);
  const names = [`${slug}.svg`, `${slug}-preview.png`, `${slug}-hires.png`];
  const lock = path.join(root, `.lock-${slug}`);
  const stage = path.join(root, `.stage-${slug}`);
  const journal = path.join(root, `.promote-${slug}.json`);
  const tempJournal = `${journal}.tmp`;
  const target = name => path.join(root, name);
  const staged = name => path.join(stage, name);
  const backup = name => path.join(stage, `old-${name}`);
  const restore = name => path.join(stage, `restore-${name}`);
  const digest = file => {
    let stat;
    try { stat = fs.lstatSync(file); }
    catch (error) { if (error.code === 'ENOENT') return null; throw error; }
    if (!stat.isFile()) throw new Error(`Not a regular export file: ${file}`);
    return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  };
  const requireDigest = (file, expected) => {
    if (digest(file) !== expected) throw new Error(`Export generation mismatch: ${file}`);
  };
  const verify = (record, field) => record.targets.forEach(item => requireDigest(target(item.name), item[field]));
  const readRecord = () => {
    if (digest(journal) === null) return null;
    const record = JSON.parse(fs.readFileSync(journal, 'utf8'));
    const hash = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
    if (!record || record.version !== 1 || record.slug !== slug ||
        !['prepared', 'committed', 'rolledBack'].includes(record.phase) ||
        !Array.isArray(record.targets) || record.targets.length !== names.length ||
        record.targets.some((item, i) => !item || item.name !== names[i] ||
          !(item.old === null || hash(item.old)) || !hash(item.new))) {
      throw new Error(`Invalid export journal: ${journal}`);
    }
    return record;
  };
  const recordPhase = (record, phase) => {
    // Same-directory rename publishes a complete phase record. This covers
    // process interruption, not filesystem/power-loss durability.
    fs.rmSync(tempJournal, { force: true });
    fs.writeFileSync(tempJournal, JSON.stringify({ ...record, phase }) + '\n', { flag: 'wx' });
    fs.renameSync(tempJournal, journal);
  };
  const cleanup = () => {
    fs.rmSync(stage, { recursive: true, force: true });
    fs.rmSync(tempJournal, { force: true });
    fs.rmSync(journal, { force: true });
  };
  const recover = () => {
    const record = readRecord();
    if (!record) { cleanup(); return; }
    if (record.phase === 'prepared') {
      // Do not touch the public generation until every required backup checks out.
      for (const item of record.targets) if (item.old !== null) requireDigest(backup(item.name), item.old);
      for (const item of record.targets) {
        if (item.old === null) fs.rmSync(target(item.name), { force: true });
        else {
          fs.rmSync(restore(item.name), { force: true });
          fs.copyFileSync(backup(item.name), restore(item.name), fs.constants.COPYFILE_EXCL);
          fs.renameSync(restore(item.name), target(item.name));
        }
      }
      verify(record, 'old');
      recordPhase(record, 'rolledBack');
    } else verify(record, record.phase === 'committed' ? 'new' : 'old');
    // In completed phases backups are no longer needed. Journal is deleted last.
    cleanup();
  };

  try { fs.mkdirSync(lock); }
  catch (error) {
    if (error.code === 'EEXIST') throw new Error(`Export lock exists: ${lock}. Do not remove unless all writers for ${slug} are confirmed stopped; retain stage and journal.`);
    throw error;
  }
  let closed = false;
  const release = () => { fs.rmSync(lock, { recursive: true }); closed = true; };
  try {
    fs.writeFileSync(path.join(lock, 'owner.json'), JSON.stringify({ pid: process.pid, started: new Date().toISOString() }) + '\n', { flag: 'wx' });
    recover();
    fs.mkdirSync(stage);
  } catch (error) { release(); throw error; }
  const assertOpen = () => { if (closed) throw new Error('Export transaction already closed'); };
  return {
    stage,
    promote() {
      assertOpen();
      if (readRecord()) throw new Error('Export journal already exists');
      const record = { version: 1, slug, phase: 'prepared', targets: [] };
      for (const name of names) {
        const previous = digest(target(name));
        const next = digest(staged(name));
        if (next === null) throw new Error(`Missing staged export: ${name}`);
        if (previous !== null) {
          fs.copyFileSync(target(name), backup(name), fs.constants.COPYFILE_EXCL);
          requireDigest(backup(name), previous);
        }
        record.targets.push({ name, old: previous, new: next });
      }
      verify(record, 'old');
      recordPhase(record, 'prepared');
      for (const name of names) fs.renameSync(staged(name), target(name));
      verify(record, 'new');
      recordPhase(record, 'committed');
      cleanup();
    },
    close() {
      if (closed) return;
      // Recovery itself may fail. Preserve all remaining evidence in that case.
      try { recover(); } finally { release(); }
    }
  };
}

module.exports = { beginExport };
