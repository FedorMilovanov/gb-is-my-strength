#!/usr/bin/env node
/*
 * visible-dateline-timezone-contract.mjs — guard against host-TZ-dependent
 * visible date rendering in built pages.
 *
 * Defect class (2026-12-23, #2510 round 76, Finding 2): a component rendered
 * `new Date(instant).toLocaleDateString('ru-RU')` without an explicit
 * `timeZone`. The printed calendar day then depended on the TZ of the machine
 * running the build, so the same source produced different artifacts on
 * UTC and Europe/Moscow hosts (frontmatter `2026-10-28T00:00:00+03:00` —
 * instant 2026-10-27T21:00:00Z — printed 27.10.2026 on UTC hosts).
 * Every date the reader sees must pin the calendar, never the build host.
 *
 * This contract fails if any `toLocaleDateString(`, `toLocaleTimeString(` or
 * `Intl.DateTimeFormat(` call in `src/` or in the shipped legacy browser runtime
 * root `js/` is missing a `timeZone` option. It scans real source (not git),
 * so it works on any checkout.
 */
'use strict';

import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, extname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SRC = join(ROOT, 'src');
const RUNTIME_JS = join(ROOT, 'js');
const EXTENSIONS = new Set(['.astro', '.ts', '.mts', '.cts', '.js', '.mjs', '.cjs', '.tsx', '.jsx']);
const NEEDLES = ['toLocaleDateString', 'toLocaleTimeString', 'Intl.DateTimeFormat'];

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.')) continue;
    const full = join(dir, name);
    const stat = statSync(full);
    if (stat.isDirectory()) walk(full, out);
    else if (EXTENSIONS.has(extname(name))) out.push(full);
  }
  return out;
}

/** Extract the balanced-parenthesis argument text of a call starting at `openIdx`. */
function callArguments(source, openIdx) {
  let depth = 0;
  for (let i = openIdx; i < source.length; i += 1) {
    const ch = source[i];
    if (ch === '(') depth += 1;
    else if (ch === ')') {
      depth -= 1;
      if (depth === 0) return source.slice(openIdx + 1, i);
    }
  }
  return source.slice(openIdx + 1);
}

const failures = [];
let callsChecked = 0;

const files = [...walk(SRC), ...(existsSync(RUNTIME_JS) ? walk(RUNTIME_JS) : [])];
for (const file of files) {
  const source = readFileSync(file, 'utf8');
  const rel = relative(ROOT, file);
  for (const needle of NEEDLES) {
    let idx = source.indexOf(needle);
    while (idx !== -1) {
      const openIdx = source.indexOf('(', idx + needle.length);
      // Only count actual calls (name immediately followed by optional space + paren).
      if (openIdx !== -1 && /^\s*$/.test(source.slice(idx + needle.length, openIdx))) {
        const args = callArguments(source, openIdx);
        callsChecked += 1;
        if (!/timeZone/.test(args)) {
          failures.push(`${rel}: ${needle}(${args.replaceAll(/\s+/g, ' ').trim().slice(0, 90)})`);
        }
      }
      idx = source.indexOf(needle, idx + needle.length);
    }
  }
}

if (failures.length > 0) {
  console.error('❌ Visible date/time formatting without explicit timeZone:');
  for (const failure of failures) console.error('  - ' + failure);
  console.error(`\n${failures.length} call(s) pin the build host or browser locale's timezone. Pass { timeZone: 'Europe/Moscow' } (or an explicit UTC) for every reader-visible date.`);
  process.exit(1);
}

console.log(`✅ visible-dateline-timezone-contract: ${callsChecked} date/time format call(s) in src/ + js/ all pin an explicit timeZone`);
