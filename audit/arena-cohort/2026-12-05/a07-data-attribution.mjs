import fs from 'node:fs';
import path from 'node:path';
process.chdir('/home/user/gb-is-my-strength');
const reg = JSON.parse(fs.readFileSync('data/bible/books.json', 'utf8'));
const norm = (s) => String(s).toLowerCase().replace(/ё/g, 'е').replace(/[«»".,;!?:()[\]{}–—-]/g, ' ').replace(/\s+/g, ' ').trim();
const m = new Map();
for (const [id, b] of Object.entries(reg.books || {})) for (const a of b.aliases || []) { const k = norm(a); if (k.length >= 2 && !m.has(k)) m.set(k, id); }
const keys = [...m.keys()].sort((a, b) => b.length - a.length);
const esc = keys.map((a) => a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
const RE = new RegExp('(' + esc.join('|') + ')\\s*\\.?\\s*(\\d{1,3})\\s*[:.]\\s*(\\d{1,3})', 'giu');
const keyOfLiteral = (literal) => { const x = RE.exec(literal); RE.lastIndex = 0; if (!x) return null; const id = m.get(norm(x[1])); return id ? id + '|' + x[2] + '|' + x[3] : null; };
// data corpus excluding the index itself
const dataFiles = fs.readdirSync('data').filter((f) => f.endsWith('.json') && f !== 'scripture-search-index.json');
const dataText = new Map(dataFiles.map((f) => [f, fs.readFileSync('data/' + f, 'utf8')]));
const index = JSON.parse(fs.readFileSync('data/scripture-search-index.json', 'utf8'));
const keyOfRaw = (raw) => { const v = norm(raw); let book = null; for (const a of keys) { if (v === a || v.startsWith(a + ' ')) { book = m.get(a); break; } } if (!book) return null; const p = String(raw).toLowerCase().replace(/ё/g, 'е').match(/(\d{1,3})\s*[:.]\s*(\d{1,3})/u); return p ? book + '|' + p[1] + '|' + p[2] : null; };
const idx = new Map();
for (const r of index.references) for (const o of r.occurrences) { const k = keyOfRaw(o.raw); if (!k) continue; if (!idx.has(o.url)) idx.set(o.url, new Set()); idx.get(o.url).add(k); }
const routes = [];
(function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else if (e.name === 'index.html') routes.push(('/' + path.relative('dist', d).split(path.sep).join('/') + '/').replace('//', '/')); } })('dist');
let total = 0, literalInOtherData = 0, inPisanie = 0;
const perFile = new Map(); const examples = [];
for (const route of routes) {
  const html = fs.readFileSync(path.join('dist', route.replace(/^\/+/, ''), 'index.html'), 'utf8');
  const text = html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const have = idx.get(route) || new Set();
  const seen = new Set(); RE.lastIndex = 0; let x;
  while ((x = RE.exec(text))) {
    const id = m.get(norm(x[1])); if (!id) continue;
    const k = id + '|' + x[2] + '|' + x[3];
    if (have.has(k) || seen.has(k)) continue;
    seen.add(k); total += 1;
    const literal = x[0];
    let hit = null;
    for (const [f, body] of dataText) if (body.includes(literal)) { hit = f; break; }
    if (hit) {
      literalInOtherData += 1;
      perFile.set(hit, (perFile.get(hit) || 0) + 1);
      const around = text.slice(Math.max(0, x.index - 40), x.index + 30).replace(/\s+/g, ' ');
      if (/Писание\s*:/u.test(around)) inPisanie += 1;
      else if (examples.length < 4) examples.push({ route, literal, file: hit, around });
    }
  }
}
console.log(JSON.stringify({ missing_pairs: total, literal_found_in_non_index_data: literalInOtherData, of_which_inside_pisanie_lists: inPisanie, top_files: [...perFile.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6), other_examples: examples }, null, 1));
