/** The original W13 stylesheet swapped the marker for a distance ellipse.
 * The web basemap no longer supplies the ellipse (Research #689). Keep the
 * ordinary active-stop glyph and the qualified candidate caption instead.
 */
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const bytes = readFileSync(0);
assert.equal(createHash('sha256').update(bytes).digest('hex'),
  'fea1400ffb66182070a89bf19996a7c05f7418bc08ac5ca0dad5efa6f096e8d1',
  'Expected the original #2570 W13 stylesheet. Review new sources before exporting.');
const source = bytes.toString('utf8');
const obsolete = [
  '#sodomRange{display:none}',
  '#stage[data-travel=sodom] #sodomRange{display:inline}',
  '#stage[data-travel=sodom] [data-place-id=sodom] circle{opacity:0!important}',
  '',
].join('\n');
assert(source.includes(obsolete));
const result = source.replace(obsolete, '').replace(',#sodomRange,', ',');
assert.doesNotMatch(result, /sodomRange|data-travel=sodom/u);
process.stdout.write(result);
