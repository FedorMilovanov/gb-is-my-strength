import fs from 'node:fs';
import path from 'node:path';
const ROOT = '/home/user/gb-is-my-strength';
process.chdir(ROOT);
const reg = JSON.parse(fs.readFileSync('data/bible/books.json', 'utf8'));
const norm = (s) => String(s).toLowerCase().replace(/ё/g, 'е').replace(/[«»".,;!?:()[\]{}–—-]/g, ' ').replace(/\s+/g, ' ').trim();
const m = new Map();
for (const [id, b] of Object.entries(reg.books || {})) for (const a of b.aliases || []) { const k = norm(a); if (k.length >= 2 && !m.has(k)) m.set(k, id); }
const keys = [...m.keys()].sort((a, b) => b.length - a.length);
const esc = keys.map((a) => a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
const RE = new RegExp('(' + esc.join('|') + ')\\s*\\.?\\s*(\\d{1,3})\\s*[:.]\\s*(\\d{1,3})', 'giu');
const keysIn = (text) => { const out = new Set(); let x; RE.lastIndex = 0; while ((x = RE.exec(text))) { const id = m.get(norm(x[1])); if (id) out.add(id + '|' + x[2] + '|' + x[3]); } return out; };
const dataKeys = new Set();
for (const f of fs.readdirSync('data')) { if (!f.endsWith('.json')) continue; for (const k of keysIn(fs.readFileSync('data/' + f, 'utf8'))) dataKeys.add(k); }
const index = JSON.parse(fs.readFileSync('data/scripture-search-index.json', 'utf8'));
const keyOfRaw = (raw) => { const v = norm(raw); let book = null; for (const a of keys) { if (v === a || v.startsWith(a + ' ')) { book = m.get(a); break; } } if (!book) return null; const p = String(raw).toLowerCase().replace(/ё/g, 'е').match(/(\d{1,3})\s*[:.]\s*(\d{1,3})/u); return p ? book + '|' + p[1] + '|' + p[2] : null; };
const idx = new Map();
for (const r of index.references) for (const o of r.occurrences) { const k = keyOfRaw(o.raw); if (!k) continue; if (!idx.has(o.url)) idx.set(o.url, new Set()); idx.get(o.url).add(k); }
const routes = [];
(function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else if (e.name === 'index.html') routes.push(('/' + path.relative('dist', d).split(path.sep).join('/') + '/').replace('//', '/')); } })('dist');
let missingAll = 0, inData = 0; const byRoute = [];
for (const route of routes) {
  const html = fs.readFileSync(path.join('dist', route.replace(/^\/+/, ''), 'index.html'), 'utf8');
  const text = html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const found = keysIn(text); const have = idx.get(route) || new Set();
  const miss = [...found].filter((k) => !have.has(k));
  if (!miss.length) continue;
  const inDataHere = miss.filter((k) => dataKeys.has(k));
  missingAll += miss.length; inData += inDataHere.length;
  byRoute.push({ route, found: found.size, indexed: have.size, missing: miss.length, from_data_files: inDataHere.length });
}
console.log(JSON.stringify({ routes: routes.length, missing_keys_total: missingAll, missing_keys_present_in_data_json: inData, share: (inData / missingAll * 100).toFixed(1) + ' %', worst: byRoute.sort((a, b) => b.from_data_files - a.from_data_files).slice(0, 8) }, null, 1));
