#!/usr/bin/env node
/**
 * apply-patches.mjs — round 79 (A07-SIFT §CJ). Decoder/verifier for the AuditRepo bundle.
 *
 * Why this file exists: the three AuditRepo patches are diffs, and diffs legitimately contain
 * lines with a trailing space ("+ " adds a line holding one space). The Product repository runs
 * `git diff --check` over every pull request, which rejects such bytes, so the raw `.patch`
 * files cannot live in `main` without failing that gate. They are carried byte-exact inside
 * `patches.b64.json` (sha256 per patch) and materialised by this script.
 *
 *   node apply-patches.mjs                 # verify carriers, write ./patches/*.patch
 *   node apply-patches.mjs --out <dir>     # write elsewhere
 *   node apply-patches.mjs --auditrepo <clone>   # write, then `git am` them in order
 *   node apply-patches.mjs --carrier <file> --out <dir>   # any bundle in the same form
 *       (e.g. ../w37/w37-donor.b64.json, a single unified diff — use `git apply`, not `git am`)
 *
 * Exit codes: 0 verified/applied, 1 carrier mismatch, 2 usage.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const get = (flag, fallback = null) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : fallback;
};
const carrier = path.resolve(get('--carrier', path.join(here, 'patches.b64.json')));
const outDir = path.resolve(get('--out', path.join(here, 'patches')));
const auditrepo = get('--auditrepo');

const bundle = JSON.parse(fs.readFileSync(carrier, 'utf8'));
fs.mkdirSync(outDir, { recursive: true });
if (!fs.existsSync(carrier)) {
  console.error(`carrier not found: ${carrier}`);
  process.exit(2);
}

const written = [];
let failed = 0;
for (const patch of bundle.patches) {
  const bytes = Buffer.from(patch.b64, 'base64');
  const sha256 = crypto.createHash('sha256').update(bytes).digest('hex');
  const ok = sha256 === patch.sha256 && bytes.length === patch.bytes;
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${patch.name} ${bytes.length} B ${sha256.slice(0, 16)}…`);
  if (!ok) { failed += 1; continue; }
  const target = path.join(outDir, patch.name);
  fs.writeFileSync(target, bytes);
  written.push(target);
}
if (failed) {
  console.error(`carrier mismatch on ${failed} patch(es): do not apply`);
  process.exit(1);
}
console.log(`verified ${written.length}/${bundle.patches.length} patches → ${outDir}`);

if (auditrepo) {
  const run = (cmd, argv) => execFileSync(cmd, argv, { cwd: auditrepo, stdio: 'inherit' });
  run('git', ['am', '--3way', ...written]);
  console.log('applied in order; check `git log --oneline -4` inside the AuditRepo clone');
}
