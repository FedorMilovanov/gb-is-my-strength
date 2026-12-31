#!/usr/bin/env node
'use strict';

// WCAG 2.5.3 (Label in Name) contract for the legacy TTS overlay speed button
// in js/site.js (.gbx-tts-speed). The button shows the current rate ("1.25×"),
// so its accessible name must contain that visible text. The name format
// mirrors the modern floating-cluster speed control
// (js/floating-cluster-controller.js: aria-label="Скорость <rate>×").
//
// The contract renders the real overlay markup expression from js/site.js for
// every selectable rate and checks the produced aria-label, and requires the
// click handler to keep aria-label in sync with the visible label it sets.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const RATES = [1, 1.25, 1.5, 1.75, 2];
const RING_CIRCUMFERENCE = 2 * Math.PI * 17;

function renderOverlayHtml(source, rate) {
  const marker = 'el.innerHTML=';
  const start = source.indexOf(marker);
  if (start === -1) throw new Error('overlay markup assignment not found');
  const lineEnd = source.indexOf('\n', start);
  const statementEnd = source.lastIndexOf(';', lineEnd);
  const expression = source.slice(start + marker.length, statementEnd);
  const render = new Function('C', 'rate', `return (${expression});`);
  return render(RING_CIRCUMFERENCE, rate);
}

function speedButton(html) {
  const match = html.match(/<button class="gbx-tts-speed"[^>]*aria-label="([^"]*)"[^>]*>([^<]*)<\/button>/);
  return match ? { name: match[1], visible: match[2] } : null;
}

function validate(source) {
  const problems = [];
  for (const rate of RATES) {
    let html;
    try {
      html = renderOverlayHtml(source, rate);
    } catch (error) {
      problems.push(`rate ${rate}: overlay markup does not render (${error.message})`);
      continue;
    }
    const button = speedButton(html);
    if (!button) {
      problems.push(`rate ${rate}: speed button with aria-label not found in rendered overlay`);
      continue;
    }
    if (!button.name.includes(button.visible)) {
      problems.push(
        `rate ${rate}: accessible name ${JSON.stringify(button.name)} does not contain visible text ${JSON.stringify(button.visible)} (WCAG 2.5.3)`,
      );
    }
    if (button.name !== `Скорость ${button.visible}`) {
      problems.push(
        `rate ${rate}: accessible name ${JSON.stringify(button.name)} is not "Скорость ${button.visible}"`,
      );
    }
  }
  const syncPattern = /sB\.textContent=rateLabel;\s*\n\s*sB\.setAttribute\("aria-label","Скорость "\+rateLabel\);/;
  if (!syncPattern.test(source)) {
    problems.push('click handler must set aria-label from rateLabel exactly where it sets the visible text');
  }
  return problems;
}

const source = fs.readFileSync(path.join(ROOT, 'js/site.js'), 'utf8');
assert.deepEqual(validate(source), [], 'js/site.js overlay speed button must satisfy label-in-name for every rate');

const mutations = [
  [
    'static aria-label without the rate (the original defect)',
    (text) => text.replace(
      'aria-label="Скорость \'+rate+\'\\u00d7">\'+rate+\'\\u00d7</button>',
      'aria-label="Скорость">\'+rate+\'\\u00d7</button>',
    ),
  ],
  [
    'aria-label keeps the rate but drops the visible multiplication sign',
    (text) => text.replace(
      'aria-label="Скорость \'+rate+\'\\u00d7">\'+rate+\'\\u00d7</button>',
      'aria-label="Скорость \'+rate+\'">\'+rate+\'\\u00d7</button>',
    ),
  ],
  [
    'handler no longer syncs aria-label on click',
    (text) => text.replace('  sB.setAttribute("aria-label","Скорость "+rateLabel);\n', ''),
  ],
  [
    'handler syncs a constant label instead of the new rate',
    (text) => text.replace('"Скорость "+rateLabel', '"Скорость 1\\u00d7"'),
  ],
];

for (const [name, mutate] of mutations) {
  const mutated = mutate(source);
  assert.notEqual(mutated, source, `${name}: mutation must change the source`);
  assert.ok(validate(mutated).length > 0, `${name}: mutation must be rejected`);
}

console.log(`TTS speed label-in-name contract: PASS (${RATES.length} rates rendered, ${mutations.length} adversarial mutations rejected).`);
