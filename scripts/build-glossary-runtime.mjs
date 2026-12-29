#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { minify } from 'terser';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourcePath = path.join(root, 'src/runtime/glossary/runtime.js');
const bundlePath = path.join(root, 'js/glossary.js');
const limit = 12_000;
const mode = process.argv[2];

if (!['--check', '--write'].includes(mode)) {
  console.error('Usage: node scripts/build-glossary-runtime.mjs --check|--write');
  process.exit(2);
}

const source = fs.readFileSync(sourcePath, 'utf8');
const result = await minify(source, {
  toplevel: true,
  ecma: 2022,
  compress: {
    toplevel: true,
    passes: 10,
    unsafe: true,
    unsafe_math: true,
    unsafe_comps: true,
    unsafe_proto: true,
    unsafe_regexp: true,
    unsafe_undefined: true,
    unsafe_arrows: true,
    unsafe_methods: true,
    booleans_as_integers: true,
    keep_fargs: false,
    hoist_funs: true,
    hoist_props: true,
    reduce_funcs: true,
    reduce_vars: true,
    side_effects: true,
    sequences: true,
    collapse_vars: true,
    inline: 5,
    ecma: 2022,
    pure_getters: true
  },
  mangle: { toplevel: true },
  format: { semicolons: false }
});

if (!result.code) {
  console.error('Terser produced no glossary runtime bundle.');
  process.exit(1);
}

const size = Buffer.byteLength(result.code);
if (size > limit) {
  console.error(`Glossary runtime bundle is ${size} bytes; hard limit is ${limit}.`);
  process.exit(1);
}

if (mode === '--write') {
  fs.writeFileSync(bundlePath, result.code);
  console.log(`Wrote js/glossary.js (${size} bytes).`);
  process.exit(0);
}

const checkedIn = fs.readFileSync(bundlePath, 'utf8');
if (checkedIn !== result.code) {
  console.error('js/glossary.js is stale; run npm run glossary:bundle.');
  process.exit(1);
}
console.log(`Glossary runtime bundle is reproducible (${size}/${limit} bytes).`);
