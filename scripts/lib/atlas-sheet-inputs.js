'use strict';

/** Load a sheet from current canonical inputs, never a saved preview.
 * The coordinate registry owns the slug; meta.id must agree where present.
 * Sheet-only drafts intentionally have no meta.id under the hub contract.
 */
const fs = require('node:fs');
const path = require('node:path');
const { coordinateSpaces } = require('./atlas-coordinate-spaces');
const { buildSheetHtml } = require('./sheet-engine');
const { isAtlasSheetDraft } = require('../../src/lib/karty-hub-inventory.cjs');

const ROOT = path.resolve(__dirname, '../..');

function loadSheetInputs(slug, root = ROOT) {
  // Resolve first: an unregistered slug must never become a filesystem path.
  const space = coordinateSpaces.forMap(slug);
  const route = JSON.parse(fs.readFileSync(path.join(root, 'karty', slug, 'route.json'), 'utf8'));
  if (!route.meta || (route.meta.id !== slug && !isAtlasSheetDraft(route))) {
    throw new Error(`Atlas route identity mismatch: ${slug}`);
  }
  const baseSvg = fs.readFileSync(path.join(root, space.baseGeo), 'utf8');
  return { slug, route, space, baseSvg };
}

function renderCurrentSheet(slug, { root = ROOT, spine = [] } = {}) {
  const { route, space, baseSvg } = loadSheetInputs(slug, root);
  const html = buildSheetHtml(route, {
    family: space.family, baseSvg, slug, sheetNo: route.meta.sheet_no, spine
  });
  return { route, space, html };
}

module.exports = { loadSheetInputs, renderCurrentSheet };
