'use strict';

const RETIRED_PATTERNS = Object.freeze([
  ['quiz_answer', /\bquiz_answer\b/i],
  ['legacy Yandex counter 108353327', /\b108353327\b/],
]);

function findRetiredCodeResidue(entries) {
  const failures = [];
  for (const entry of entries) {
    const file = String(entry.path || '');
    if (!(/\.js$/i.test(file) || /\.html?$/i.test(file))) continue;
    for (const [label, pattern] of RETIRED_PATTERNS) {
      if (pattern.test(String(entry.content || ''))) failures.push(`${file}: ${label}`);
    }
  }
  return failures;
}

module.exports = { findRetiredCodeResidue };
