/**
 * Deterministic web edition correction. Research #689 verified these three
 * identifiers against OpenBible 7eb18a5. The 25 km constant is an enrichment
 * heuristic for a region, not an observed confidence radius. No other record
 * or coordinate may change here. Never publish fallback distances as evidence.
 */
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const bytes = readFileSync(0);
assert.equal(createHash('sha256').update(bytes).digest('hex'),
  '1d0708dfd4909c484d614896eaa6af0e335319ebafcc3edf3362190b6903c18e',
  'Expected the original W13 web route. Reverify a changed input against Research.');
const source = bytes.toString('utf8');
const route = JSON.parse(source);
const expected = new Set([
  'ur:ur-1 → urartu',
  'sodom:sodom → south-of-the-lisan', 'sodom:sodom → north-of-the-dead-sea',
  'zoar:zoar → south-of-the-lisan', 'zoar:zoar → north-of-the-dead-sea',
]);
const previous = 'погрешность до 25 км';
const replacement = 'ориентир в пределах области, точность неизвестна';
for (const place of route.places) {
  let count = 0;
  for (const reading of place.readings || []) {
    if (reading.accuracyMeters !== 25000) continue;
    assert.equal(reading.sources.length, 1);
    const ref = reading.sources[0].ref;
    assert(ref.startsWith('OpenBible.info geo: '));
    assert(expected.delete(place.id + ':' + ref.slice('OpenBible.info geo: '.length)), ref);
    delete reading.accuracyMeters;
    reading.precisionType = 'region';
    count++;
  }
  if (!count) continue;
  assert.equal(place.dispute.split(previous).length - 1, count, place.id);
  place.dispute = place.dispute.replaceAll(previous, replacement);
}
assert.equal(expected.size, 0, 'Regional readings changed');
// Retain the package serializer's escaping and formatting. Check the semantic
// result against the complete object above, including the dossier HTML.
const output = source.replaceAll('"accuracyMeters": 25000', '"precisionType": "region"')
  .replaceAll(previous, replacement);
assert.deepEqual(JSON.parse(output), route);
process.stdout.write(output);
