/**
 * Normalize generated Vite singlefile line endings and incidental trailing
 * ASCII whitespace. This keeps the checked-in runtime byte-identical across
 * Windows and Linux builds; trailing whitespace is not significant to GLSL.
 * No HTML text, tags, application code or assets are removed.
 */
import { readFileSync, writeFileSync } from 'node:fs';

const file = new URL('../dist/index.html', import.meta.url);
const before = readFileSync(file, 'utf8');
const CR = String.fromCharCode(13);
const LF = String.fromCharCode(10);
const TAB = String.fromCharCode(9);
const lineEndingSequences = (before.match(new RegExp(CR, 'g')) || []).length;
const normalizedLineEndings = before.split(CR + LF).join(LF).split(CR).join(LF);
const trailingWhitespacePattern = new RegExp('[ ' + TAB + ']+(?=' + LF + '|$)', 'g');
const trailingWhitespaceSequences = (normalizedLineEndings.match(trailingWhitespacePattern) || []).length;
const trimmed = normalizedLineEndings.replace(trailingWhitespacePattern, '');
// Singlefile removes the original module script from the empty mount shell.
// Canonicalize only its remaining whitespace at the final body boundary.
// Do not modify blank lines in inlined JS, CSS, or any other HTML content.
const mountBoundary = /(\n[ \t]*<div id="root"><\/div>)\n(?:\n)*([ \t]*<\/body>\n<\/html>\n?)$/;
const after = trimmed.replace(mountBoundary, '$1\n$2');
if (!before.includes('name="robots" content="noindex"') || !before.includes('Content-Security-Policy')) {
  throw new Error('Refusing to normalize unexpected 3D build output');
}
if (after.includes(CR) || new RegExp('[ ' + TAB + ']+(?=' + LF + '|$)').test(after)) {
  throw new Error('3D singlefile normalization did not produce canonical LF/no-trailing-whitespace output');
}
if (after !== before) writeFileSync(file, after, 'utf8');
console.log('3D singlefile normalized: line-ending sequences=' + lineEndingSequences
  + '; trailing-whitespace sequences=' + trailingWhitespaceSequences);
