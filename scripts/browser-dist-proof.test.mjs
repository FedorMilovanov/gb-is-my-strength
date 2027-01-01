import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('./browser-dist-proof.mjs', import.meta.url));

test('browser jobs must receive the entire site from their own checkout', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'gb-browser-dist-'));
  t.after(() => rmSync(cwd, { force: true, recursive: true }));
  const git = (...args) => execFileSync('git', ['-c', 'user.name=CI', '-c', 'user.email=ci@example.invalid', ...args], { cwd });
  const commit = () => git('commit', '--quiet', '--allow-empty', '-m', 'fixture');
  git('init', '--quiet');
  commit();
  const output = join(cwd, 'output');
  const run = (mode, expected = '') => spawnSync(process.execPath, [cli, mode], {
    cwd, encoding: 'utf8', env: { ...process.env, GITHUB_OUTPUT: output, EXPECTED_TREE: expected },
  });
  const site = join(cwd, 'dist');
  mkdirSync(site);
  const index = join(site, 'index.html');
  const marker = join(site, '.nojekyll');
  writeFileSync(index, 'home');
  writeFileSync(marker, '');
  const record = run('record');
  assert.equal(record.status, 0, record.stderr);
  const digest = readFileSync(output, 'utf8').trim().split('=')[1];
  assert.match(digest, /^[a-f0-9]{64}$/);
  assert.equal(run('verify', digest).status, 0);
  const reject = (expected = digest) => {
    const result = run('verify', expected);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Browser site differs/);
  };
  reject('');
  rmSync(marker);
  reject();
  writeFileSync(marker, '');
  writeFileSync(index, 'edit');
  reject();
  writeFileSync(index, 'home');
  assert.equal(run('verify', digest).status, 0);
  commit();
  reject();
});
