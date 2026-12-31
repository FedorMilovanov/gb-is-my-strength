/** One-time migration of the selected offline edition. Usage in avraam-release.md.
 * Only literal JSON is read. No JS from the old bundle is evaluated or loaded.
 */
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const bytes = readFileSync(0);
assert.equal(createHash('sha256').update(bytes).digest('hex'),
  '66c6ad36a9d15d338217880b73a085e981f66bc50d88b9984a6b795b90eb7024',
  'Expected the original #2570 W13 web package with the photo-index correction');
const lines = bytes.toString('utf8').split('\n');
function line(prefix) {
  const match = lines.filter(value => value.startsWith(prefix));
  assert.equal(match.length, 1, prefix);
  return match[0].slice(prefix.length);
}
const [images, rest] = line('const images=').split(',detail=');
const [detail, base] = rest.split(',base=');
const items = line('const collection=mountCollection({main,camera,map,tray,area,sites,artwork,items:')
  .split(',places:data.places,menu:')[0];
const study = {
  images: JSON.parse(images), detail: JSON.parse(detail), base: JSON.parse(base.slice(0, -1)),
  corpus: JSON.parse(line('const corpus=')),
  profiles: JSON.parse(line('const profiles=')),
  sections: JSON.parse(line(' const sections=')),
  rows: JSON.parse(line(' const rows=')),
  items: JSON.parse(items),
};
assert.equal(study.corpus.projection.mapId, 'avraam');
assert.deepEqual([study.images.length, study.detail.length, study.rows.length], [8, 8, 13]);
// Retain the original catalogue and point it at the research-corrected plate.
assert.equal(study.base, '/karty/avraam/atlas-w13/base-b072eb98a7106298.svg');
study.base = '/karty/avraam/atlas-w13/base-316367859fe58e27.svg';
process.stdout.write(JSON.stringify(study) + '\n');
