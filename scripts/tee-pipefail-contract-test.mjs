#!/usr/bin/env node
/**
 * False-green contract: no `| tee` step may rely on the default GitHub
 * Actions shell. Unspecified shell runs as `bash -e {0}` WITHOUT pipefail,
 * so a failing left-hand command is masked by tee's exit 0 and the step
 * reports success. A step is protected only when it enables pipefail
 * explicitly (`set -o pipefail` / `set -euo pipefail` inside the run block)
 * or declares `shell: bash` (GitHub runs `bash --noprofile --norc -eo
 * pipefail {0}` for that key).
 *
 * Negative control: run against a pre-fix workflow copy and expect exit 1.
 *   TEE_SCAN_DIR=/tmp/prefix-fix node scripts/tee-pipefail-contract-test.mjs
 */
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const scanDir = process.env.TEE_SCAN_DIR || '.github/workflows';
if (!existsSync(scanDir)) {
  console.error(`tee-pipefail contract: scan dir not found: ${scanDir}`);
  process.exit(2);
}

const files = readdirSync(scanDir)
  .filter((f) => f.endsWith('.yml') || f.endsWith('.yaml'))
  .sort();

const violations = [];
let teeSites = 0;

for (const file of files) {
  const path = join(scanDir, file);
  const lines = readFileSync(path, 'utf8').split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    const m = lines[i].match(/^(\s*)run:\s*(.+)$/);
    if (!m) continue;
    const [, indent, inlineCmd] = m;
    const runIndent = indent.length;
    let block;
    if (/^[|>][-+]?\s*$/.test(inlineCmd.trim())) {
      block = [];
      for (let k = i + 1; k < lines.length; k += 1) {
        const l = lines[k];
        if (l.trim() && l.search(/\S/) <= runIndent) break;
        block.push(l);
      }
    } else {
      block = [inlineCmd];
    }
    const blockText = block.join('\n');
    if (!/\|\s*tee\b/.test(blockText)) continue;
    teeSites += 1;

    // Step window: keys of this step live between the previous step marker
    // and the next one; shell may appear before or after run in YAML.
    let up = i - 1;
    while (up >= 0 && !/^\s*-\s*(name|id):/.test(lines[up]) && !/^\s*-\s/.test(lines[up])) up -= 1;
    let down = i + 1;
    while (
      down < lines.length &&
      !/^\s*-\s*(name|id):/.test(lines[down]) &&
      !/^\s*-\s/.test(lines[down]) &&
      !/^\s{2}\w/.test(lines[down])
    ) down += 1;
    const window = lines.slice(Math.max(up + 1, 0), down).join('\n');

    const hasPipefail = /\bpipefail\b/.test(blockText);
    const hasBashShell = /^\s*shell:\s*bash\s*$/m.test(window);
    if (!hasPipefail && !hasBashShell) {
      violations.push(`${path}:${i + 1}: inline \`| tee\` step without pipefail protection`);
    }
  }
}

if (violations.length > 0) {
  console.error('TEE PIPEFAIL CONTRACT: FAIL');
  for (const v of violations) console.error(`  - ${v}`);
  process.exit(1);
}
console.log(
  `TEE PIPEFAIL CONTRACT: PASS (${teeSites} tee site(s) protected across ${files.length} workflow file(s))`,
);
