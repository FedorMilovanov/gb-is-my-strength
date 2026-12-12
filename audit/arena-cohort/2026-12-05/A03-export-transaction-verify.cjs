#!/usr/bin/env node
'use strict';
// A03 independent verification of the transactional export patch (W244 acceptance).
// Each scenario runs on its own disposable copy of the patched snapshot:
//   1. success: a stale trio is replaced by a coherent staged trio, no staging/backup leftovers;
//   2. injected preview failure: the previously published trio stays byte-for-byte intact;
//   3. injected hires failure: same preservation;
//   4. injected promotion failure: backups are rolled back byte-for-byte;
//   5. injected failure between the trio renames: the artifact that was already promoted is
//      rolled back and all three previous files stay byte-for-byte intact;
//   6. SIGKILL between backups and promotion: the next run recovers the old trio
//      from `.bak-<pid>`, drops the killed run's staging and publishes normally;
//   7. SIGKILL after the trio was renamed into place but before the backups were
//      dropped: the next run prunes the dead `.bak-<pid>` copies, keeps the trio;
//   8. SIGKILL in the middle of the promotions: the journal makes the next run roll
//      the whole trio back to the previous generation, never a mixed one;
//   9. the same interruption on a first export (no previous trio): recovery removes
//      the partially published files instead of inventing a generation;
//  10. a partial promotion left by a pre-journal handoff (no journal, backups + staging):
//      recovery rolls the whole trio back instead of mixing generations;
//  11. a corrupt journal fails closed: nothing is deleted until a human looks;
//  12. a syntactically valid but empty `targets: []` journal is rejected by schema, not accepted;
//  13. a well-formed journal that names a backup which is gone fails closed before any mutation.
// Failure injection edits only the disposable copy, never the shipped patch.
//
// Usage:
//   GB_PLAYWRIGHT_CHROMIUM=/path/to/chromium node A03-export-transaction-verify.cjs \
//     <patched-snapshot> <evidence-dir>
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');

const [patchedArg, evidenceArg] = process.argv.slice(2);
const executablePath = process.env.GB_PLAYWRIGHT_CHROMIUM;
if (!patchedArg || !executablePath) {
  console.error('Usage: GB_PLAYWRIGHT_CHROMIUM=/path/to/chromium node A03-export-transaction-verify.cjs <patched-snapshot> <evidence-dir>');
  process.exit(2);
}
const SOURCE = path.resolve(patchedArg);
const EVIDENCE = evidenceArg && path.resolve(evidenceArg);
const FILES = ['ishod.svg', 'ishod-preview.png', 'ishod-hires.png'];
const TEMP = fs.mkdtempSync(path.join(os.tmpdir(), 'a03-tx-'));
const sha256 = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const pngSize = file => {
  const buf = fs.readFileSync(file);
  if (buf.length < 24 || buf.toString('ascii', 1, 4) !== 'PNG') return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
};
const hashIfExists = file => (fs.existsSync(file) ? sha256(file) : null);
const trioHashes = dir => Object.fromEntries(FILES.map(name => {
  const file = path.join(dir, name);
  return [name, fs.existsSync(file) ? sha256(file) : null];
}));
// Backups are named `<artifact>.bak-<pid>`, so a `^\.bak-` test would silently miss
// every one of them; count both staging directories and per-artifact backups.
const leftovers = dir => fs.readdirSync(dir)
  .filter(name => /^\.stage-/.test(name) || /\.bak-\d+$/.test(name) || /^\.promote-.+\.json$/.test(name));

const exec = (cwd, base) => new Promise((resolve, reject) => {
  const child = spawn(process.execPath, ['scripts/atlas-export-sheet.js', 'ishod'], {
    cwd, env: { ...process.env, AUDIT_BASE: base }, stdio: ['ignore', 'pipe', 'pipe']
  });
  let stdout = '', stderr = '';
  child.stdout.on('data', d => { stdout += d; });
  child.stderr.on('data', d => { stderr += d; });
  child.on('error', reject);
  child.on('close', (code, signal) => resolve({ code, signal, stdout, stderr }));
});

function freshCopy(name) {
  const dir = path.join(TEMP, name);
  fs.cpSync(SOURCE, dir, { recursive: true, filter: p => !['.git', 'node_modules'].includes(path.basename(p)) });
  fs.rmSync(path.join(dir, 'images/atlas-export'), { recursive: true, force: true });
  fs.mkdirSync(path.join(dir, 'images/atlas-export'), { recursive: true });
  return dir;
}

function inject(dir, from, to) {
  const file = path.join(dir, 'scripts/atlas-export-sheet.js');
  const source = fs.readFileSync(file, 'utf8');
  if (!source.includes(from)) throw new Error(`injection anchor missing: ${from.slice(0, 60)}`);
  fs.writeFileSync(file, source.replace(from, to));
}

const mime = { '.css': 'text/css', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.svg': 'image/svg+xml' };
let servedRoot = null;
const server = http.createServer((req, res) => {
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname); }
  catch { res.writeHead(400).end(); return; }
  const file = path.resolve(servedRoot, '.' + pathname);
  if (file !== servedRoot && !file.startsWith(servedRoot + path.sep)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': mime[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
});

async function main() {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const report = { generatedAt: new Date().toISOString(), node: process.version, source: SOURCE, scenarios: [] };

  // 1. Success replaces a stale trio and leaves no staging/backup files.
  const okDir = freshCopy('success');
  servedRoot = okDir;
  const outDir = path.join(okDir, 'images/atlas-export');
  const stale = {};
  for (const name of FILES) {
    const content = `stale-${name}`;
    fs.writeFileSync(path.join(outDir, name), content);
    stale[name] = crypto.createHash('sha256').update(content).digest('hex');
  }
  const okRun = await exec(okDir, base);
  const okTrio = trioHashes(outDir);
  const okPreview = pngSize(path.join(outDir, 'ishod-preview.png'));
  const okHires = pngSize(path.join(outDir, 'ishod-hires.png'));
  const okLeftovers = leftovers(outDir);
  report.scenarios.push({
    scenario: 'success-replaces-stale-trio',
    exitCode: okRun.code,
    staleReplaced: FILES.every(name => okTrio[name] && okTrio[name] !== stale[name]),
    preview: okPreview,
    hires: okHires,
    leftovers: okLeftovers,
    stderr: okRun.stderr.trim(),
    pass: okRun.code === 0 && !okRun.signal &&
      FILES.every(name => okTrio[name] && okTrio[name] !== stale[name]) &&
      okPreview && okPreview.width === 1536 && okPreview.height === 960 &&
      okHires && okHires.width === 6144 && okHires.height === 3840 &&
      okLeftovers.length === 0
  });

  // 2-5. Injected failures after a good trio exists.
  const injections = [
    {
      scenario: 'preview-failure',
      anchor: '      await renderCanvas(pg, 1536, 960, previewPath);',
      replacement: "      throw new Error('injected preview failure');"
    },
    {
      scenario: 'hires-failure',
      anchor: "      pgHi = await br.newPage({ viewport: { width: 6144, height: 3840 }, javaScriptEnabled: false });",
      replacement: "      throw new Error('injected hires failure');"
    },
    {
      scenario: 'promotion-failure',
      anchor: "    for (const name of ARTIFACT_NAMES(slug)) {\n      fs.renameSync(path.join(stageDir, name), path.join(OUTDIR, name));",
      replacement: "    throw new Error('injected promotion failure');\n    for (const name of ARTIFACT_NAMES(slug)) {\n      fs.renameSync(path.join(stageDir, name), path.join(OUTDIR, name));"
    },
    {
      // The previous-suite gap: the first artifact is already renamed into place when the
      // second one fails, so the rollback has to take the new file back out and restore the
      // previous generation from its backup. Nothing here may survive as a mixed trio.
      scenario: 'mid-promotion-failure',
      anchor: "    for (const name of ARTIFACT_NAMES(slug)) {\n      fs.renameSync(path.join(stageDir, name), path.join(OUTDIR, name));",
      replacement: "    for (const name of ARTIFACT_NAMES(slug)) {\n      if (name.endsWith('-preview.png')) throw new Error('injected mid-promotion failure');\n      fs.renameSync(path.join(stageDir, name), path.join(OUTDIR, name));"
    }
  ];

  for (const injection of injections) {
    const dir = freshCopy(injection.scenario);
    servedRoot = dir;
    const dirOut = path.join(dir, 'images/atlas-export');
    const seed = await exec(dir, base);
    if (seed.code !== 0) throw new Error(`seed export failed for ${injection.scenario}: ${seed.stderr}`);
    const before = trioHashes(dirOut);
    inject(dir, injection.anchor, injection.replacement);
    const run = await exec(dir, base);
    const after = trioHashes(dirOut);
    report.scenarios.push({
      scenario: injection.scenario,
      seeded: true,
      exitCode: run.code,
      stderr: run.stderr.trim(),
      preservedByteForByte: FILES.every(name => before[name] && before[name] === after[name]),
      leftovers: leftovers(dirOut),
      pass: run.code !== 0 && !run.signal &&
        FILES.every(name => before[name] && before[name] === after[name]) &&
        leftovers(dirOut).length === 0
    });
  }

  // 5. Hard interruption (SIGKILL) between the backup renames and the promotions.
  // The patch cannot catch SIGKILL, so the next run must repair the published trio from
  // the newest backup and drop the staging left by the killed run.
  {
    const dir = freshCopy('crash-interrupted-promotion');
    servedRoot = dir;
    const dirOut = path.join(dir, 'images/atlas-export');
    const seed = await exec(dir, base);
    if (seed.code !== 0) throw new Error(`seed export failed for crash-interrupted-promotion: ${seed.stderr}`);
    const before = trioHashes(dirOut);
    inject(
      dir,
      '      if (backup) fs.renameSync(target, path.join(OUTDIR, backup));',
      '      if (backup) fs.renameSync(target, path.join(OUTDIR, backup));\n      if (backup.endsWith(\'.svg.bak-\' + process.pid)) process.kill(process.pid, \'SIGKILL\');'
    );
    const crash = await exec(dir, base);
    const crashState = {
      signal: crash.signal,
      svgMissing: !fs.existsSync(path.join(dirOut, 'ishod.svg')),
      backupFiles: fs.readdirSync(dirOut).filter(n => /^ishod\.svg\.bak-\d+$/.test(n)),
      stagedLeft: fs.readdirSync(dirOut).filter(n => n.startsWith('.stage-ishod-')),
      previewPreserved: sha256(path.join(dirOut, 'ishod-preview.png')) === before['ishod-preview.png'],
      hiresPreserved: sha256(path.join(dirOut, 'ishod-hires.png')) === before['ishod-hires.png']
    };
    // Remove the injection: the next run is the shipped exporter again.
    fs.copyFileSync(path.join(SOURCE, 'scripts/atlas-export-sheet.js'), path.join(dir, 'scripts/atlas-export-sheet.js'));
    const recovery = await exec(dir, base);
    const after = trioHashes(dirOut);
    const recovered = /recovered after an interrupted promotion: ishod\.svg/.test(recovery.stderr);
    report.scenarios.push({
      scenario: 'crash-interrupted-promotion',
      crashSignal: crashState.signal,
      crashState,
      recoveryExit: recovery.code,
      recoveryStderr: recovery.stderr.trim(),
      recovered,
      trioPublished: FILES.every(name => after[name]),
      leftovers: leftovers(dirOut),
      pass: crashState.signal === 'SIGKILL' && crashState.svgMissing &&
        crashState.backupFiles.length === 1 && crashState.stagedLeft.length > 0 &&
        crashState.previewPreserved && crashState.hiresPreserved &&
        recovery.code === 0 && !recovery.signal && recovered &&
        FILES.every(name => after[name]) && leftovers(dirOut).length === 0
    });
  }

  // 6. Hard interruption (SIGKILL) after the staged trio was renamed into place but
  // before the dead backups were removed. Public paths hold a coherent new trio; the
  // killed run leaves `.bak-<pid>` copies behind. The next run must keep the trio and
  // prune those backups, not let them accumulate across runs.
  {
    const dir = freshCopy('crash-after-promotion');
    servedRoot = dir;
    const dirOut = path.join(dir, 'images/atlas-export');
    const seed = await exec(dir, base);
    if (seed.code !== 0) throw new Error(`seed export failed for crash-after-promotion: ${seed.stderr}`);
    inject(
      dir,
      '  for (const { backup } of moved) if (backup) fs.rmSync(backup, { force: true });',
      '  process.kill(process.pid, \'SIGKILL\');\n'
        + '  for (const { backup } of moved) if (backup) fs.rmSync(backup, { force: true });'
    );
    const crash = await exec(dir, base);
    const crashState = {
      signal: crash.signal,
      trioPresent: FILES.every(name => fs.existsSync(path.join(dirOut, name))),
      backupsLeft: fs.readdirSync(dirOut).filter(name => /\.bak-\d+$/.test(name)),
      stagedLeft: fs.readdirSync(dirOut).filter(name => name.startsWith('.stage-ishod-'))
    };
    // Remove the injection: the next run is the shipped exporter again.
    fs.copyFileSync(path.join(SOURCE, 'scripts/atlas-export-sheet.js'), path.join(dir, 'scripts/atlas-export-sheet.js'));
    const recovery = await exec(dir, base);
    const after = trioHashes(dirOut);
    const pruned = /\.bak-\d+/.test(recovery.stderr);
    report.scenarios.push({
      scenario: 'crash-after-promotion',
      crashSignal: crashState.signal,
      crashState,
      recoveryExit: recovery.code,
      recoveryStderr: recovery.stderr.trim(),
      prunedBackupsLogged: pruned,
      trioPublished: FILES.every(name => after[name]),
      leftovers: leftovers(dirOut),
      pass: crashState.signal === 'SIGKILL' && crashState.trioPresent &&
        crashState.backupsLeft.length === 3 && crashState.stagedLeft.length > 0 &&
        recovery.code === 0 && !recovery.signal && pruned &&
        FILES.every(name => after[name]) && leftovers(dirOut).length === 0
    });
  }

  // 7. Hard interruption (SIGKILL) in the middle of the promotions, after the first
  // staged file became public. Without a journal the recovery would keep the new SVG and
  // restore the old PNGs — a mixed generation. The journal must make the next run roll the
  // whole trio back to the previous generation.
  {
    const dir = freshCopy('crash-mid-promotion');
    servedRoot = dir;
    const dirOut = path.join(dir, 'images/atlas-export');
    const seed = await exec(dir, base);
    if (seed.code !== 0) throw new Error(`seed export failed for crash-mid-promotion: ${seed.stderr}`);
    const before = trioHashes(dirOut);
    inject(
      dir,
      '    for (const name of ARTIFACT_NAMES(slug)) {\n      fs.renameSync(path.join(stageDir, name), path.join(OUTDIR, name));',
      '    for (const name of ARTIFACT_NAMES(slug)) {\n      fs.renameSync(path.join(stageDir, name), path.join(OUTDIR, name));\n'
        + '      process.kill(process.pid, \'SIGKILL\');'
    );
    const crash = await exec(dir, base);
    const crashState = {
      signal: crash.signal,
      svgPresent: fs.existsSync(path.join(dirOut, 'ishod.svg')),
      previewMissing: !fs.existsSync(path.join(dirOut, 'ishod-preview.png')),
      hiresMissing: !fs.existsSync(path.join(dirOut, 'ishod-hires.png')),
      backupsLeft: fs.readdirSync(dirOut).filter(name => /\.bak-\d+$/.test(name)).sort(),
      journalLeft: fs.readdirSync(dirOut).filter(name => /^\.promote-.+\.json$/.test(name)),
      stagedLeft: fs.readdirSync(dirOut).filter(name => name.startsWith('.stage-ishod-'))
    };
    // Rollback is only observable if the run stops right after recovery, so the next
    // attempt throws before it stages anything new.
    fs.copyFileSync(path.join(SOURCE, 'scripts/atlas-export-sheet.js'), path.join(dir, 'scripts/atlas-export-sheet.js'));
    inject(
      dir,
      '      stage = fs.mkdtempSync(path.join(OUTDIR, `.stage-${slug}-`));',
      '      throw new Error(\'stop right after recovery\');\n      stage = fs.mkdtempSync(path.join(OUTDIR, `.stage-${slug}-`));'
    );
    const rollback = await exec(dir, base);
    const rolledBack = trioHashes(dirOut);
    const rolledBackState = {
      exitCode: rollback.code,
      stderr: rollback.stderr.trim(),
      restoredPreviousGeneration: FILES.every(name => before[name] && rolledBack[name] === before[name]),
      leftovers: leftovers(dirOut)
    };
    // Third run is the shipped exporter again and must publish a coherent trio.
    fs.copyFileSync(path.join(SOURCE, 'scripts/atlas-export-sheet.js'), path.join(dir, 'scripts/atlas-export-sheet.js'));
    const recovery = await exec(dir, base);
    const after = trioHashes(dirOut);
    report.scenarios.push({
      scenario: 'crash-mid-promotion',
      crashSignal: crashState.signal,
      crashState,
      rollback: rolledBackState,
      recoveryExit: recovery.code,
      recoveredLogged: /recovered after an interrupted promotion:/.test(rollback.stderr),
      trioPublished: FILES.every(name => after[name]),
      leftovers: leftovers(dirOut),
      pass: crashState.signal === 'SIGKILL' && crashState.svgPresent && crashState.previewMissing &&
        crashState.hiresMissing && crashState.backupsLeft.length === 3 &&
        crashState.journalLeft.length === 1 && crashState.stagedLeft.length > 0 &&
        rolledBackState.restoredPreviousGeneration && rolledBackState.leftovers.length === 0 &&
        /recovered after an interrupted promotion:/.test(rollback.stderr) &&
        recovery.code === 0 && !recovery.signal && FILES.every(name => after[name]) &&
        leftovers(dirOut).length === 0
    });
  }

  // 8. First export interrupted in the middle of the promotions: nothing existed before,
  // so the journal has no backups and the rollback must remove the single already-public
  // file instead of leaving a one-file "generation" behind.
  {
    const dir = freshCopy('crash-first-export');
    servedRoot = dir;
    const dirOut = path.join(dir, 'images/atlas-export');
    inject(
      dir,
      '    for (const name of ARTIFACT_NAMES(slug)) {\n      fs.renameSync(path.join(stageDir, name), path.join(OUTDIR, name));',
      '    for (const name of ARTIFACT_NAMES(slug)) {\n      fs.renameSync(path.join(stageDir, name), path.join(OUTDIR, name));\n'
        + '      process.kill(process.pid, \'SIGKILL\');'
    );
    const crash = await exec(dir, base);
    const crashState = {
      signal: crash.signal,
      publicFiles: fs.readdirSync(dirOut).filter(name => FILES.includes(name)),
      backupsLeft: fs.readdirSync(dirOut).filter(name => /\.bak-\d+$/.test(name)),
      journalLeft: fs.readdirSync(dirOut).filter(name => /^\.promote-.+\.json$/.test(name)),
      stagedLeft: fs.readdirSync(dirOut).filter(name => name.startsWith('.stage-ishod-'))
    };
    fs.copyFileSync(path.join(SOURCE, 'scripts/atlas-export-sheet.js'), path.join(dir, 'scripts/atlas-export-sheet.js'));
    inject(
      dir,
      '      stage = fs.mkdtempSync(path.join(OUTDIR, `.stage-${slug}-`));',
      '      throw new Error(\'stop right after recovery\');\n      stage = fs.mkdtempSync(path.join(OUTDIR, `.stage-${slug}-`));'
    );
    const rollback = await exec(dir, base);
    const afterRollback = {
      exitCode: rollback.code,
      stderr: rollback.stderr.trim(),
      publicFiles: fs.readdirSync(dirOut).filter(name => FILES.includes(name)),
      leftovers: leftovers(dirOut)
    };
    fs.copyFileSync(path.join(SOURCE, 'scripts/atlas-export-sheet.js'), path.join(dir, 'scripts/atlas-export-sheet.js'));
    const recovery = await exec(dir, base);
    const after = trioHashes(dirOut);
    report.scenarios.push({
      scenario: 'crash-first-export',
      crashSignal: crashState.signal,
      crashState,
      rollback: afterRollback,
      recoveryExit: recovery.code,
      recoveredLogged: /recovered after an interrupted promotion:/.test(afterRollback.stderr),
      trioPublished: FILES.every(name => after[name]),
      leftovers: leftovers(dirOut),
      pass: crashState.signal === 'SIGKILL' && crashState.publicFiles.length === 1 &&
        crashState.backupsLeft.length === 0 && crashState.journalLeft.length === 1 &&
        crashState.stagedLeft.length > 0 &&
        afterRollback.exitCode === 1 && afterRollback.publicFiles.length === 0 &&
        afterRollback.leftovers.length === 0 &&
        /recovered after an interrupted promotion:/.test(afterRollback.stderr) &&
        recovery.code === 0 && !recovery.signal && FILES.every(name => after[name]) &&
        leftovers(dirOut).length === 0
    });
  }

  // 9. Unjournaled backups are a state neither main nor the #2448 lane can produce: the
  // shipped exporter writes the journal before the first rename. W378 caught the old
  // no-journal branch reading "staged file is missing" as "already promoted" — that deleted
  // the published PNGs of the previous generation. The run must now stop before any mutation.
  {
    const dir = freshCopy('pre-journal-backups-fail-closed');
    servedRoot = dir;
    const dirOut = path.join(dir, 'images/atlas-export');
    const seed = await exec(dir, base);
    if (seed.code !== 0) throw new Error(`seed export failed for pre-journal-backups-fail-closed: ${seed.stderr}`);
    const before = trioHashes(dirOut);
    for (const name of FILES) fs.renameSync(path.join(dirOut, name), path.join(dirOut, `${name}.bak-123`));
    fs.writeFileSync(path.join(dirOut, 'ishod.svg'), 'NEW-SVG-FROM-PRE-JOURNAL-RUN');
    const legacyStage = fs.mkdtempSync(path.join(dirOut, '.stage-ishod-'));
    fs.writeFileSync(path.join(legacyStage, 'ishod-preview.png'), 'NEW-PREVIEW');
    fs.writeFileSync(path.join(legacyStage, 'ishod-hires.png'), 'NEW-HIRES');
    const blocked = await exec(dir, base);
    // Everything below is read after the blocked run: any mutation would show up here.
    const crafted = {
      svgIsNew: fs.readFileSync(path.join(dirOut, 'ishod.svg'), 'utf8') === 'NEW-SVG-FROM-PRE-JOURNAL-RUN',
      previewMissing: !fs.existsSync(path.join(dirOut, 'ishod-preview.png')),
      hiresMissing: !fs.existsSync(path.join(dirOut, 'ishod-hires.png')),
      backups: fs.readdirSync(dirOut).filter(name => /\.bak-\d+$/.test(name)).length,
      backupBytesIntact: FILES.every(name => hashIfExists(path.join(dirOut, `${name}.bak-123`)) === before[name]),
      staged: fs.readdirSync(dirOut).filter(name => name.startsWith('.stage-ishod-')).length,
      stagedFilesKept: fs.existsSync(legacyStage) ? fs.readdirSync(legacyStage).length : -1,
      journal: fs.readdirSync(dirOut).filter(name => /^\.promote-.+\.json$/.test(name)).length
    };
    // Manual recovery, exactly as the error message asks: put the old trio back, drop staging.
    for (const name of FILES) {
      fs.rmSync(path.join(dirOut, name), { force: true });
      const backup = path.join(dirOut, `${name}.bak-123`);
      if (fs.existsSync(backup)) fs.renameSync(backup, path.join(dirOut, name));
    }
    fs.rmSync(legacyStage, { recursive: true, force: true });
    const manual = trioHashes(dirOut);
    const recovery = await exec(dir, base);
    const after = trioHashes(dirOut);
    report.scenarios.push({
      scenario: 'pre-journal-backups-fail-closed',
      crafted,
      blockedExit: blocked.code,
      blockedStderr: blocked.stderr.trim(),
      manualRestoreExact: FILES.every(name => before[name] && manual[name] === before[name]),
      recoveryExit: recovery.code,
      trioPublished: FILES.every(name => after[name]),
      leftovers: leftovers(dirOut),
      pass: crafted.svgIsNew && crafted.previewMissing && crafted.hiresMissing &&
        crafted.backups === 3 && crafted.backupBytesIntact && crafted.staged === 1 &&
        crafted.stagedFilesKept === 2 && crafted.journal === 0 &&
        blocked.code === 1 && !blocked.signal &&
        /found backup files without a transaction journal/.test(blocked.stderr) &&
        FILES.every(name => before[name] && manual[name] === before[name]) &&
        recovery.code === 0 && FILES.every(name => after[name]) && leftovers(dirOut).length === 0
    });
  }

  // 10. A corrupt journal must fail closed: an existing but unreadable `.promote-<slug>.json`
  // stops the run before any fallback cleanup, keeping backups and staging for a human.
  {
    const dir = freshCopy('invalid-journal-fail-closed');
    servedRoot = dir;
    const dirOut = path.join(dir, 'images/atlas-export');
    const seed = await exec(dir, base);
    if (seed.code !== 0) throw new Error(`seed export failed for invalid-journal-fail-closed: ${seed.stderr}`);
    const before = trioHashes(dirOut);
    for (const name of FILES) fs.renameSync(path.join(dirOut, name), path.join(dirOut, `${name}.bak-123`));
    fs.writeFileSync(path.join(dirOut, 'ishod.svg'), 'NEW-SVG-WITH-BROKEN-JOURNAL');
    const brokenStage = fs.mkdtempSync(path.join(dirOut, '.stage-ishod-'));
    fs.writeFileSync(path.join(brokenStage, 'ishod-preview.png'), 'NEW-PREVIEW');
    fs.writeFileSync(path.join(brokenStage, 'ishod-hires.png'), 'NEW-HIRES');
    fs.writeFileSync(path.join(dirOut, '.promote-ishod.json'), '{"slug":"ishod","targets":[');
    const blocked = await exec(dir, base);
    const preserved = {
      exitCode: blocked.code,
      stderr: blocked.stderr.trim(),
      svgUntouched: fs.readFileSync(path.join(dirOut, 'ishod.svg'), 'utf8') === 'NEW-SVG-WITH-BROKEN-JOURNAL',
      backups: fs.readdirSync(dirOut).filter(name => /\.bak-\d+$/.test(name)).length,
      staged: fs.readdirSync(dirOut).filter(name => name.startsWith('.stage-ishod-')).length,
      journalPresent: fs.existsSync(path.join(dirOut, '.promote-ishod.json'))
    };
    fs.rmSync(path.join(dirOut, '.promote-ishod.json'));
    // Without the journal the same directory is "unjournaled backups": the run must refuse.
    const withoutJournal = await exec(dir, base);
    const refused = {
      exitCode: withoutJournal.code,
      stderr: withoutJournal.stderr.trim(),
      backups: fs.readdirSync(dirOut).filter(name => /\.bak-\d+$/.test(name)).length,
      staged: fs.readdirSync(dirOut).filter(name => name.startsWith('.stage-ishod-')).length,
      svgUntouched: fs.readFileSync(path.join(dirOut, 'ishod.svg'), 'utf8') === 'NEW-SVG-WITH-BROKEN-JOURNAL'
    };
    // Manual recovery: old trio back in place, staging removed.
    for (const name of FILES) {
      fs.rmSync(path.join(dirOut, name), { force: true });
      const backup = path.join(dirOut, `${name}.bak-123`);
      if (fs.existsSync(backup)) fs.renameSync(backup, path.join(dirOut, name));
    }
    for (const entry of fs.readdirSync(dirOut)) {
      if (entry.startsWith('.stage-ishod-')) fs.rmSync(path.join(dirOut, entry), { recursive: true, force: true });
    }
    const rolledBack = trioHashes(dirOut);
    fs.copyFileSync(path.join(SOURCE, 'scripts/atlas-export-sheet.js'), path.join(dir, 'scripts/atlas-export-sheet.js'));
    const recovery = await exec(dir, base);
    const after = trioHashes(dirOut);
    report.scenarios.push({
      scenario: 'invalid-journal-fail-closed',
      preserved,
      withoutJournal: refused,
      restoredPreviousGeneration: FILES.every(name => before[name] && rolledBack[name] === before[name]),
      recoveryExit: recovery.code,
      trioPublished: FILES.every(name => after[name]),
      leftovers: leftovers(dirOut),
      pass: preserved.exitCode === 1 && !blocked.signal &&
        /transaction journal \.promote-ishod\.json is not a valid transaction record/.test(preserved.stderr) &&
        preserved.svgUntouched && preserved.backups === 3 && preserved.staged === 1 && preserved.journalPresent &&
        refused.exitCode === 1 && !withoutJournal.signal &&
        /found backup files without a transaction journal/.test(refused.stderr) &&
        refused.svgUntouched && refused.backups === 3 && refused.staged === 1 &&
        FILES.every(name => before[name] && rolledBack[name] === before[name]) &&
        recovery.code === 0 && !recovery.signal && FILES.every(name => after[name]) &&
        leftovers(dirOut).length === 0
    });
  }

  // 11. `targets: []` is valid JSON and passes a bare `.every()`, but it is not this
  // exporter's record. The schema check must reject it and leave everything untouched.
  {
    const dir = freshCopy('journal-empty-targets');
    servedRoot = dir;
    const dirOut = path.join(dir, 'images/atlas-export');
    const seed = await exec(dir, base);
    if (seed.code !== 0) throw new Error(`seed export failed for journal-empty-targets: ${seed.stderr}`);
    const before = trioHashes(dirOut);
    for (const name of FILES) fs.renameSync(path.join(dirOut, name), path.join(dirOut, `${name}.bak-123`));
    fs.writeFileSync(path.join(dirOut, 'ishod.svg'), 'NEW-SVG-WITH-EMPTY-TARGETS');
    const emptyStage = fs.mkdtempSync(path.join(dirOut, '.stage-ishod-'));
    fs.writeFileSync(path.join(emptyStage, 'ishod-preview.png'), 'NEW-PREVIEW');
    fs.writeFileSync(path.join(emptyStage, 'ishod-hires.png'), 'NEW-HIRES');
    fs.writeFileSync(path.join(dirOut, '.promote-ishod.json'), `${JSON.stringify({
      slug: 'ishod', pid: 123, stageDir: emptyStage, targets: []
    })}\n`);
    const blocked = await exec(dir, base);
    const preserved = {
      exitCode: blocked.code,
      stderr: blocked.stderr.trim(),
      svgUntouched: fs.readFileSync(path.join(dirOut, 'ishod.svg'), 'utf8') === 'NEW-SVG-WITH-EMPTY-TARGETS',
      backups: fs.readdirSync(dirOut).filter(name => /\.bak-\d+$/.test(name)).length,
      staged: fs.readdirSync(dirOut).filter(name => name.startsWith('.stage-ishod-')).length,
      journalPresent: fs.existsSync(path.join(dirOut, '.promote-ishod.json'))
    };
    fs.rmSync(path.join(dirOut, '.promote-ishod.json'));
    // The journal is gone but its backups are not, so this is the same unjournaled state as
    // scenario 9: the run must refuse rather than guess, and keep every byte on disk.
    const withoutJournal = await exec(dir, base);
    const refused = {
      exitCode: withoutJournal.code,
      stderr: withoutJournal.stderr.trim(),
      svgUntouched: fs.readFileSync(path.join(dirOut, 'ishod.svg'), 'utf8') === 'NEW-SVG-WITH-EMPTY-TARGETS',
      backups: fs.readdirSync(dirOut).filter(name => /\.bak-\d+$/.test(name)).length,
      staged: fs.readdirSync(dirOut).filter(name => name.startsWith('.stage-ishod-')).length
    };
    for (const name of FILES) {
      fs.rmSync(path.join(dirOut, name), { force: true });
      const backup = path.join(dirOut, `${name}.bak-123`);
      if (fs.existsSync(backup)) fs.renameSync(backup, path.join(dirOut, name));
    }
    fs.rmSync(emptyStage, { recursive: true, force: true });
    const rolledBack = trioHashes(dirOut);
    report.scenarios.push({
      scenario: 'journal-empty-targets',
      preserved,
      withoutJournal: refused,
      restoredPreviousGeneration: FILES.every(name => before[name] && rolledBack[name] === before[name]),
      leftovers: leftovers(dirOut),
      pass: preserved.exitCode === 1 && !blocked.signal &&
        /transaction journal \.promote-ishod\.json is not a valid transaction record/.test(preserved.stderr) &&
        preserved.svgUntouched && preserved.backups === 3 && preserved.staged === 1 && preserved.journalPresent &&
        refused.exitCode === 1 && !withoutJournal.signal &&
        /found backup files without a transaction journal/.test(refused.stderr) &&
        refused.svgUntouched && refused.backups === 3 && refused.staged === 1 &&
        FILES.every(name => before[name] && rolledBack[name] === before[name]) &&
        leftovers(dirOut).length === 0
    });
  }

  // 12. A well-formed journal whose named backup was lost must fail closed before mutating:
  // rolling back without it would delete the public file and keep nothing.
  {
    const dir = freshCopy('journal-missing-backup');
    servedRoot = dir;
    const dirOut = path.join(dir, 'images/atlas-export');
    const seed = await exec(dir, base);
    if (seed.code !== 0) throw new Error(`seed export failed for journal-missing-backup: ${seed.stderr}`);
    const pidStamp = 4242;
    for (const name of FILES) fs.renameSync(path.join(dirOut, name), path.join(dirOut, `${name}.bak-${pidStamp}`));
    fs.writeFileSync(path.join(dirOut, 'ishod.svg'), 'NEW-SVG-WITH-LOST-BACKUP');
    const lostStage = fs.mkdtempSync(path.join(dirOut, '.stage-ishod-'));
    fs.writeFileSync(path.join(lostStage, 'ishod-preview.png'), 'NEW-PREVIEW');
    fs.writeFileSync(path.join(lostStage, 'ishod-hires.png'), 'NEW-HIRES');
    fs.writeFileSync(path.join(dirOut, '.promote-ishod.json'), `${JSON.stringify({
      slug: 'ishod', pid: pidStamp, stageDir: lostStage,
      targets: FILES.map(name => ({ name, existed: true, backup: `${name}.bak-${pidStamp}` }))
    })}\n`);
    fs.rmSync(path.join(dirOut, `ishod-hires.png.bak-${pidStamp}`));
    const blocked = await exec(dir, base);
    const preserved = {
      exitCode: blocked.code,
      stderr: blocked.stderr.trim(),
      svgUntouched: fs.readFileSync(path.join(dirOut, 'ishod.svg'), 'utf8') === 'NEW-SVG-WITH-LOST-BACKUP',
      backups: fs.readdirSync(dirOut).filter(name => /\.bak-\d+$/.test(name)).sort(),
      staged: fs.readdirSync(dirOut).filter(name => name.startsWith('.stage-ishod-')).length,
      journalPresent: fs.existsSync(path.join(dirOut, '.promote-ishod.json'))
    };
    report.scenarios.push({
      scenario: 'journal-missing-backup',
      preserved,
      pass: preserved.exitCode === 1 && !blocked.signal &&
        /transaction journal \.promote-ishod\.json names backups that are gone/.test(preserved.stderr) &&
        preserved.svgUntouched && preserved.backups.length === 2 && preserved.staged === 1 && preserved.journalPresent
    });
  }

  // 11-12. W378 native reproduction: a real SIGKILL while the exporter is still staging —
  // after the staged SVG is written and after the staged preview is written, both before the
  // journal exists. The public trio must survive untouched; the next run may only drop the
  // abandoned staging, never read "artifact is not in staging" as "already promoted".
  // W379: a real SIGKILL at every point of staging — after the staging directory is created
  // (0 writes), after the staged SVG (1), after the staged preview (2) and after the staged
  // hires (3). The journal does not exist yet at any of these points, so recovery has no
  // record to roll back with: every old byte must simply survive.
  const stagingKills = [
    {
      scenario: 'kill-after-staging-created',
      anchor: '      stage = fs.mkdtempSync(path.join(OUTDIR, `.stage-${slug}-`));',
      stagedFiles: []
    },
    {
      scenario: 'kill-after-staged-svg',
      anchor: '      fs.writeFileSync(path.join(stage, `${slug}.svg`), svgDoc);',
      stagedFiles: ['ishod.svg']
    },
    {
      scenario: 'kill-after-staged-preview',
      anchor: '      await renderCanvas(pg, 1536, 960, previewPath);',
      stagedFiles: ['ishod-preview.png', 'ishod.svg']
    },
    {
      scenario: 'kill-after-staged-hires',
      anchor: '      await renderCanvas(pgHi, 6144, 3840, hiresPath);',
      stagedFiles: ['ishod-hires.png', 'ishod-preview.png', 'ishod.svg']
    }
  ];
  for (const kill of stagingKills) {
    const dir = freshCopy(kill.scenario);
    servedRoot = dir;
    const dirOut = path.join(dir, 'images/atlas-export');
    const seed = await exec(dir, base);
    if (seed.code !== 0) throw new Error(`seed export failed for ${kill.scenario}: ${seed.stderr}`);
    const before = trioHashes(dirOut);
    inject(dir, kill.anchor, `${kill.anchor}\n      process.kill(process.pid, 'SIGKILL');`);
    const crash = await exec(dir, base);
    const stagedDirs = fs.readdirSync(dirOut).filter(name => name.startsWith('.stage-ishod-'));
    const killedState = {
      signal: crash.signal,
      stagedFiles: stagedDirs.length === 1
        ? fs.readdirSync(path.join(dirOut, stagedDirs[0])).sort()
        : [],
      publicTrioIntact: FILES.every(name => before[name] && before[name] === sha256(path.join(dirOut, name))),
      backups: fs.readdirSync(dirOut).filter(name => /\.bak-\d+$/.test(name)).length,
      journal: fs.readdirSync(dirOut).filter(name => /^\.promote-.+\.json$/.test(name)).length
    };
    // Shipped exporter again, but stopped right after recovery: only recovery may have touched
    // the directory, and it must leave the previous generation alone.
    fs.copyFileSync(path.join(SOURCE, 'scripts/atlas-export-sheet.js'), path.join(dir, 'scripts/atlas-export-sheet.js'));
    inject(
      dir,
      '      stage = fs.mkdtempSync(path.join(OUTDIR, `.stage-${slug}-`));',
      "      throw new Error('stop right after recovery');\n      stage = fs.mkdtempSync(path.join(OUTDIR, `.stage-${slug}-`));"
    );
    const recovered = await exec(dir, base);
    const afterRecovery = trioHashes(dirOut);
    fs.copyFileSync(path.join(SOURCE, 'scripts/atlas-export-sheet.js'), path.join(dir, 'scripts/atlas-export-sheet.js'));
    const finish = await exec(dir, base);
    const after = trioHashes(dirOut);
    report.scenarios.push({
      scenario: kill.scenario,
      killedState,
      recoveryExit: recovered.code,
      recoveryStderr: recovered.stderr.trim(),
      previousGenerationKept: FILES.every(name => before[name] && afterRecovery[name] === before[name]),
      finishExit: finish.code,
      trioPublished: FILES.every(name => after[name]),
      leftovers: leftovers(dirOut),
      pass: killedState.signal === 'SIGKILL' &&
        JSON.stringify(killedState.stagedFiles) === JSON.stringify(kill.stagedFiles) &&
        killedState.publicTrioIntact && killedState.backups === 0 && killedState.journal === 0 &&
        recovered.code === 1 && /recovered after an interrupted promotion: \.stage-ishod-/.test(recovered.stderr) &&
        FILES.every(name => before[name] && afterRecovery[name] === before[name]) &&
        finish.code === 0 && FILES.every(name => after[name]) && leftovers(dirOut).length === 0
    });
  }

  report.pass = report.scenarios.every(s => s.pass);
  console.log(JSON.stringify({ scenarios: report.scenarios.map(s => ({ scenario: s.scenario, exit: s.exitCode, pass: s.pass })), pass: report.pass }, null, 1));
  if (EVIDENCE) {
    fs.mkdirSync(EVIDENCE, { recursive: true });
    fs.writeFileSync(path.join(EVIDENCE, 'export-transaction-verification.json'), JSON.stringify(report, null, 2) + '\n');
    console.log(`Evidence: ${path.join(EVIDENCE, 'export-transaction-verification.json')}`);
  }
  server.close();
  if (!report.pass) process.exitCode = 1;
}
main().catch(e => { console.error(e); server.close(); process.exitCode = 2; });
