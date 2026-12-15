'use strict';

/** Single owner of atlas family resolution for build-time consumers.
 *  Art-directed SVG coordinates are not geographic coordinates; scaleStatus
 *  deliberately distinguishes a schematic estimate from an uncalibrated space.
 */
const registry = require('../../data/atlas/coordinate-spaces.json');

function compileCoordinateSpaces(input) {
  if (!input || !input.spaces || typeof input.spaces !== 'object') {
    throw new Error('Atlas coordinate spaces registry is missing');
  }
  const byFamily = new Map();
  const byMap = new Map();
  for (const [family, space] of Object.entries(input.spaces)) {
    if (space.status !== 'active') {
      if ((space.maps || []).length) throw new Error(`Inactive coordinate family has maps: ${family}`);
      continue;
    }
    const box = String(space.viewBox || '').trim().split(/\s+/).map(Number);
    if (box.length !== 4 || !box.every(Number.isFinite) || box[2] <= 0 || box[3] <= 0) {
      throw new Error(`Invalid viewBox: ${family}`);
    }
    if (typeof space.baseGeo !== 'string' || !/^(?:karty|data\/atlas)\/[a-zA-Z0-9_./-]+\.svg$/.test(space.baseGeo) || space.baseGeo.split('/').includes('..')) {
      throw new Error(`Invalid base geography: ${family}`);
    }
    const scaleStatus = space.scaleStatus;
    const kmPerUnit = space.kmPerUnit;
    if (scaleStatus === 'approximate') {
      if (typeof kmPerUnit !== 'number' || !Number.isFinite(kmPerUnit) || kmPerUnit <= 0) throw new Error(`Invalid approximate scale: ${family}`);
    } else if (scaleStatus !== 'uncalibrated' || kmPerUnit !== null) {
      throw new Error(`Invalid or ambiguous scale status: ${family}`);
    }
    if (!Array.isArray(space.maps) || !space.maps.length) throw new Error(`Active coordinate family has no maps: ${family}`);
    const value = Object.freeze({ family, baseGeo: space.baseGeo, viewBox: space.viewBox, kmPerUnit, scaleStatus });
    byFamily.set(family, value);
    for (const slug of space.maps) {
      if (typeof slug !== 'string' || !/^[a-z0-9-]+$/.test(slug)) throw new Error(`Invalid map slug: ${family}`);
      if (byMap.has(slug)) throw new Error(`Map has multiple coordinate families: ${slug}`);
      byMap.set(slug, value);
    }
  }
  const requireEntry = (index, key, label) => {
    const value = index.get(key);
    if (!value) throw new Error(`Unknown active atlas ${label}: ${key}`);
    return value;
  };
  return Object.freeze({
    forMap: slug => requireEntry(byMap, slug, 'map'),
    forFamily: family => requireEntry(byFamily, family, 'family'),
    families: Object.freeze([...byFamily.keys()]),
    maps: Object.freeze([...byMap.keys()])
  });
}

const coordinateSpaces = compileCoordinateSpaces(registry);
module.exports = { compileCoordinateSpaces, coordinateSpaces };
