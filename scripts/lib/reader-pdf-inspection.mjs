// Inspect physical pagination independently of the extractable text layer.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

export function physicalPdfPageCount(bytes) {
  const info = execFileSync('pdfinfo', ['-'], {
    input: bytes, encoding: 'utf8', env: { ...process.env, LC_ALL: 'C' },
    maxBuffer: 1024 * 1024,
  });
  const matches = [...info.matchAll(/^Pages:[ \t]+([1-9]\d*)[ \t]*\r?$/gm)];
  assert.equal(matches.length, 1, 'exactly one physical PDF page count required');
  const pages = Number(matches[0][1]);
  assert(Number.isSafeInteger(pages) && pages > 0, 'invalid physical PDF page count');
  return pages;
}
