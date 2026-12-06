#!/usr/bin/env node
'use strict';
// Read-only text extraction from already exported A03 witness SVGs.
// It does not re-render or re-export anything: it answers one narrow question from the
// owner's acceptance contract — does a degenerate corridor still ship caption/legend claims?
//
// Usage: node A03-geometry-legend-extract.cjs /path/to/witness-dir-with-case-subdirs
// Each subdirectory must contain ishod.svg (valid-control, zero-contour, malformed-path, ...).
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const root = process.argv[2] && path.resolve(process.argv[2]);
if (!root || !fs.existsSync(root)) {
  console.error('Usage: node A03-geometry-legend-extract.cjs <dir-with-case-subdirs>');
  process.exit(2);
}
const unescape = s => s.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const attr = (tag, name) => {
  const m = tag.match(new RegExp(`\\s${name}="([^"]*)"`));
  return m ? unescape(m[1]) : null;
};
const sha256 = buf => crypto.createHash('sha256').update(buf).digest('hex');

const cases = fs.readdirSync(root, { withFileTypes: true })
  .filter(d => d.isDirectory() && fs.existsSync(path.join(root, d.name, 'ishod.svg')))
  .map(d => d.name)
  .sort();

const out = { extraction: 'read-only text extraction; DOM metrics live in results.json', cases: {} };
for (const name of cases) {
  const file = path.join(root, name, 'ishod.svg');
  const buf = fs.readFileSync(file);
  const svg = buf.toString('utf8');
  const layerTag = (svg.match(/<g[^>]*data-uncertainty-authority="[^"]*"[^>]*>/) || [null])[0];
  const desc = (svg.match(/<desc>([\s\S]*?)<\/desc>/) || [])[1];
  const corridorBlocks = svg.split('<g class="pl uncertainty-corridor" ').slice(1);
  const corridors = corridorBlocks.map(block => {
    const head = block.slice(0, block.indexOf('>'));
    return {
      featureId: attr('<g ' + head, 'data-uncertainty-corridor'),
      title: unescape((block.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || ''),
      label: unescape((block.match(/<text[^>]*>([\s\S]*?)<\/text>/) || [])[1] || ''),
      path: attr((block.match(/<path[^>]*>/) || ['<path '])[0], 'd')
    };
  });
  const claims = [...svg.matchAll(/<text[^>]*>([\s\S]*?)<\/text>/g)]
    .map(m => unescape(m[1]))
    .filter(t => /коридор/i.test(t));
  out.cases[name] = {
    svg: { path: path.relative(root, file), bytes: buf.length, sha256: sha256(buf) },
    uncertaintyLayer: layerTag ? { ariaLabel: attr(layerTag, 'aria-label'), role: attr(layerTag, 'role') } : null,
    desc: desc ? unescape(desc).trim() : null,
    corridorClaims: claims,
    corridors,
    corridorCount: corridors.length
  };
}
fs.writeFileSync(path.join(root, 'legend-claims.json'), JSON.stringify({
  ...out,
  note: 'zero/positive path length is measured in the browser witness (results.json), not here'
}, null, 2) + '\n');
console.log(JSON.stringify(Object.fromEntries(Object.entries(out.cases).map(([k, v]) => [k, {
  corridors: v.corridorCount,
  ids: v.corridors.map(c => c.featureId),
  labels: v.corridors.map(c => c.label),
  claims: v.corridorClaims.length,
  ariaLabel: v.uncertaintyLayer && v.uncertaintyLayer.ariaLabel && v.uncertaintyLayer.ariaLabel.slice(0, 60)
}])), null, 1));
