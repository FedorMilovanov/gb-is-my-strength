import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const SHA_PATTERN = /^[0-9a-f]{40}$/i;

/**
 * Return the SHA of the actual checked-out source and, when supplied, fail
 * closed unless the workflow's explicit SOURCE_SHA names that exact checkout.
 * Never read GITHUB_SHA here: on pull_request events it names the synthetic
 * merge commit, not necessarily the tested PR-head commit.
 */
export function resolveSourceSha({ expectedSha = process.env.SOURCE_SHA, actualSha } = {}) {
  const checkedOutSha = String(actualSha ?? execFileSync('git', ['rev-parse', 'HEAD'], {
    cwd: ROOT,
    encoding: 'utf8',
  })).trim().toLowerCase();
  if (!SHA_PATTERN.test(checkedOutSha)) {
    throw new Error(`Invalid checked-out Git HEAD SHA: ${checkedOutSha || '<empty>'}`);
  }

  const expected = expectedSha == null ? '' : String(expectedSha).trim().toLowerCase();
  if (expected && !SHA_PATTERN.test(expected)) {
    throw new Error(`Invalid SOURCE_SHA: ${expected}`);
  }
  if (expected && expected !== checkedOutSha) {
    throw new Error(`SOURCE_SHA mismatch: expected ${expected}, checked-out HEAD ${checkedOutSha}`);
  }
  return checkedOutSha;
}
