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
const keysIn = (text) => { const out = new Map(); let x; RE.lastIndex = 0; while ((x = RE.exec(text))) { const id = m.get(norm(x[1])); if (id) { const k = id + '|' + x[2] + '|' + x[3]; if (!out.has(k)) out.set(k, x[0]); } } return out; };
const dataKeys = new Set();
for (const f of fs.readdirSync('data')) { if (!f.endsWith('.json')) continue; for (const k of keysIn(fs.readFileSync('data/' + f, 'utf8')).keys()) dataKeys.add(k); }
const index = JSON.parse(fs.readFileSync('data/scripture-search-index.json', 'utf8'));
const keyOfRaw = (raw) => { const v = norm(raw); let book = null; for (const a of keys) { if (v === a || v.startsWith(a + ' ')) { book = m.get(a); break; } } if (!book) return null; const p = String(raw).toLowerCase().replace(/ё/g, 'е').match(/(\d{1,3})\s*[:.]\s*(\d{1,3})/u); return p ? book + '|' + p[1] + '|' + p[2] : null; };
const idx = new Map();
for (const r of index.references) for (const o of r.occurrences) { const k = keyOfRaw(o.raw); if (!k) continue; if (!idx.has(o.url)) idx.set(o.url, new Set()); idx.get(o.url).add(k); }
const routes = [];
(function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else if (e.name === 'index.html') routes.push(('/' + path.relative('dist', d).split(path.sep).join('/') + '/').replace('//', '/')); } })('dist');
const residual = [];
for (const route of routes) {
  const html = fs.readFileSync(path.join('dist', route.replace(/^\/+/, ''), 'index.html'), 'utf8');
  const text = html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const found = keysIn(text); const have = idx.get(route) || new Set();
  for (const [k, literal] of found) {
    if (have.has(k) || dataKeys.has(k)) continue;
    const pos = text.indexOf(literal);
    residual.push({ route, key: k, literal, ctx: text.slice(Math.max(0, pos - 70), pos + 40).replace(/\s+/g, ' ').trim() });
  }
}
const byRoute = {};
for (const r of residual) byRoute[r.route] = (byRoute[r.route] || 0) + 1;
console.log(JSON.stringify({ residual_total: residual.length, routes: Object.keys(byRoute).length, by_route: Object.entries(byRoute).sort((a, b) => b[1] - a[1]).slice(0, 12), samples: residual.slice(0, 12) }, null, 1));
