import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

// The upload action checks the archive. Also bind the extracted file set to
// this checkout, independent of file modes, timestamps and archive ordering.
const mode = process.argv[2];
if (!['record', 'verify'].includes(mode)) throw new Error('Expected record or verify');
const source = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const tree = createHash('sha256').update(source + '\n');
const files = [];
for (const item of readdirSync('dist', { recursive: true, withFileTypes: true })) {
  if (item.isDirectory()) continue;
  if (!item.isFile()) throw new Error('Unexpected non-file in dist: ' + item.name);
  const name = relative('dist', join(item.parentPath, item.name)).split(sep).join('/');
  files.push(name);
}
if (!files.includes('index.html') || !statSync('dist/index.html').size) throw new Error('Missing site entry point');
for (const name of files.sort()) {
  const digest = createHash('sha256').update(readFileSync(join('dist', name))).digest('hex');
  tree.update(JSON.stringify([name, digest]) + '\n');
}
const digest = tree.digest('hex');
console.log(`Browser site on ${source} — ${files.length} files, SHA-256 ${digest}`);
if (mode === 'record') {
  appendFileSync(process.env.GITHUB_OUTPUT, `tree_digest=${digest}\n`);
} else if (process.env.EXPECTED_TREE !== digest) {
  throw new Error('Browser site differs from the producer checkout or its built files');
}
