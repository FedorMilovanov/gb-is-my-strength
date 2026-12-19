import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveSourceSha } from './source-identity.mjs';

const HEAD = 'a'.repeat(40);
const OTHER = 'b'.repeat(40);
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

test('returns the checked-out SHA when no expected SHA is supplied', () => {
  assert.equal(resolveSourceSha({ expectedSha: '', actualSha: HEAD }), HEAD);
});

test('accepts an exact expected SOURCE_SHA', () => {
  assert.equal(resolveSourceSha({ expectedSha: HEAD, actualSha: HEAD }), HEAD);
});

test('rejects a synthetic or stale SHA that differs from checked-out HEAD', () => {
  assert.throws(() => resolveSourceSha({ expectedSha: OTHER, actualSha: HEAD }), /SOURCE_SHA mismatch/);
});

test('rejects malformed expected SHA values', () => {
  assert.throws(() => resolveSourceSha({ expectedSha: 'not-a-sha', actualSha: HEAD }), /Invalid SOURCE_SHA/);
});

test('rejects malformed checked-out HEAD values', () => {
  assert.throws(() => resolveSourceSha({ expectedSha: '', actualSha: 'not-a-sha' }), /Invalid checked-out Git HEAD SHA/);
});

test('resolves the actual current checkout when called without injection', () => {
  assert.equal(resolveSourceSha(), execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim().toLowerCase());
});

test('ignores GitHub reserved merge SHA and reports the checked-out source SHA', () => {
  const previousSource = process.env.SOURCE_SHA;
  const previousGithub = process.env.GITHUB_SHA;
  const actual = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim().toLowerCase();
  try {
    process.env.SOURCE_SHA = actual;
    process.env.GITHUB_SHA = OTHER;
    assert.equal(resolveSourceSha(), actual);
  } finally {
    if (previousSource === undefined) delete process.env.SOURCE_SHA;
    else process.env.SOURCE_SHA = previousSource;
    if (previousGithub === undefined) delete process.env.GITHUB_SHA;
    else process.env.GITHUB_SHA = previousGithub;
  }
});

test('validates the workflow-provided SOURCE_SHA against the actual checkout', () => {
  const previous = process.env.SOURCE_SHA;
  const actual = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim().toLowerCase();
  try {
    process.env.SOURCE_SHA = actual;
    assert.equal(resolveSourceSha(), actual);
    process.env.SOURCE_SHA = OTHER;
    assert.throws(() => resolveSourceSha(), /SOURCE_SHA mismatch/);
  } finally {
    if (previous === undefined) delete process.env.SOURCE_SHA;
    else process.env.SOURCE_SHA = previous;
  }
});
