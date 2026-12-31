/** Rebuild the web basemap from the archived W13 plate. Research #689:
 * the OpenBible region has no measured confidence radius. The journey
 * revealed a baked-in ellipse even after the route records were corrected.
 */
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const bytes = readFileSync(0);
assert.equal(createHash('sha256').update(bytes).digest('hex'),
  'b072eb98a71062987a87408f8f9c89df438ef1772552d813ff4523050e974517',
  'Expected the original #2570 W13 basemap. Review new sources before exporting.');
const source = bytes.toString('utf8');
const ellipses = source.match(/<ellipse id="sodomRange"[^>]*><title>Ориентировочная погрешность локализации 25 км<\/title><\/ellipse>/gu);
assert.equal(ellipses?.length, 1, 'Expected one legacy Sodom accuracy ellipse');
const result = source.replace(ellipses[0], '');
assert.doesNotMatch(result, /sodomRange|погрешност[^<]*25\s*км/iu);
process.stdout.write(result);
