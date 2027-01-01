import test from 'node:test';
import assert from 'node:assert/strict';
import names from './lib/article-author-names.js';

const scan = text => names.authorNameFindings(text).map(row => row.expected);
test('S15 preserves inflections, a suffix, Latin titles and named namesakes', () => {
  assert.deepEqual(scan('МакАртур, МакАртура, МакАртуру, МакАртуром, о МакАртуре, МакАртур-младший. John MacArthur. Дуглас Макартур, Роберт Стюарт Мак-Артур.'), []);
});
test('S15 preserves endings and counts repeated instances separately', () => {
  assert.deepEqual(scan('Мак-Артур, Макартура, Мак Артуру, Мак‑Артуром, Мак–Артуре. Мак-Артур'), ['МакАртур','МакАртура','МакАртуру','МакАртуром','МакАртуре','МакАртур']);
});
test('S15 covers markup, Markdown labels, footnotes, tables, YAML and Unicode', () => {
  const cases = ['<strong>Мак</strong>-<i>Артур</i>', '[Мак Артур](https://a.org)', '<td>мак&#8209;артур</td>', '<p>Мак&shy;Артур</p>', '<li>Мак&nbsp;Артур</li>', '---\ntitle: Макартур\n---', 'Мак\u200bАртур', '<details><summary>Мак<wbr>артур</summary></details>'];
  for (const x of cases) assert.deepEqual(scan(x), ['МакАртур'], x);
});
test('S15 separates displayed attributes from destinations, code and anchors', () => {
  assert.deepEqual(scan('<a id="мак-артур" href="/Мак-Артур">МакАртур</a><!-- Мак-Артур --><code>Мак-Артур</code>[книга](Мак-Артур.pdf) <script>"Мак-Артур"</script>'), []);
  assert.deepEqual(scan('<img alt="О Мак-Артуре" title="Мак Артур"><b data-tip="Макартуром"></b>'), ['МакАртуре','МакАртур','МакАртуром']);
  assert.deepEqual(scan('<p>мак</p><p>Артур</p>'), []);
});
test('S15 also checks prose in a source registry and in a Russian translation', () => {
  assert.deepEqual(scan("proves: '«Джон Мак-Артур»', href: 'https://example.com/Мак-Артур'"), ['МакАртур']);
});
