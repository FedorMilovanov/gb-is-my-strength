#!/usr/bin/env node
// Deterministic post-export correction for the exact approved W13 web renderer.
// Read the historical input from Git; emit only the replacement bytes to stdout.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const input = readFileSync(0);
assert.equal(createHash('sha256').update(input).digest('hex'),
  '223ffd39d077438a02d7d6b711ecd49d7edbbf10ed706a256ba628b8fd24049f',
  'Expected the exact W13 renderer produced by the original export');
const entries = "if(opts.photoLoading==='on-demand'){\n          content.replaceChildren();\n          for(const ph of photos){";
const image = "im.className='me-clickable-photo';im.dataset.src=a.href;";
let source = input.toString('utf8');
for (const [before, after] of [
  [entries, entries.replace('const ph of photos', 'const [index,ph] of photos.entries()')],
  [image, image.replace('im.dataset.src', 'im.dataset.photoIndex=String(index);im.dataset.src')],
]) {
  assert.equal(source.split(before).length, 2, 'Expected exactly one on-demand photo export match');
  source = source.replace(before, after);
}
process.stdout.write(source);
