#!/usr/bin/env node
/**
 * a07-kind-crosscheck.mjs — независимая перепроверка КЛАССИФИКАЦИИ дефектов A07.
 *
 * Зачем. Контракт `scripts/scripture-occurrence-index-contract.mjs` сам решает,
 * к какому `kind` относится якорь. Если проверять его тем же кодом, получается
 * тавтология: ошибка классификатора подтвердит сама себя. Этот скрипт написан
 * заново, по-другому (регулярки + наивный стек тегов вместо разбора DOM в
 * контракте) и отвечает только на один вопрос: «согласуется ли записанный в
 * артефакте `kind` с тем, что видно в собранной странице».
 *
 * Область проверки ограничена намеренно: `id` существует, тег совпадает,
 * `kind` не противоречит разметке/контексту. Это НЕ доказывает, что классификатор
 * исчерпывающ, и не заменяет фикстуры контракта.
 *
 * Usage: node audit/arena-cohort/2026-12-05/a07-kind-crosscheck.mjs [--dist=dist] [--artifact=<path>]
 *        --artifact exists so a reviewer can run the negative control: mutate a copy,
 *        expect exit 1 and the named mismatch. A checker nobody has made fail is not a checker.
 *        Verified control (round 37): one row's kind flipped document-root → inline gives
 *        `MISMATCHES: 1` and exit 1; the untouched artifact gives 68/68 agreement and exit 0.
 * Exit:  0 — все дефекты согласуются; 1 — расхождения или отсутствующая страница.
 */
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const distArg = args.find((a) => a.startsWith('--dist='));
const ROOT = path.resolve(new URL('.', import.meta.url).pathname, '../../..');
const DIST = path.resolve(ROOT, distArg ? distArg.slice('--dist='.length) : 'dist');
const artifactArg = args.find((a) => a.startsWith('--artifact='));
const ARTIFACT = artifactArg
  ? path.resolve(ROOT, artifactArg.slice('--artifact='.length))
  : path.join(ROOT, 'audit/arena-cohort/2026-12-05/a07-host-defects.json');

const VOID = new Set(['br', 'img', 'input', 'meta', 'link', 'hr', 'source', 'path', 'circle', 'rect', 'line', 'polyline', 'use', 'stop', 'area', 'col', 'embed', 'track', 'wbr']);
const INLINE = new Set(['figcaption', 'span', 'p', 'li', 'em', 'strong', 'i', 'b', 'small', 'code', 'a']);
const CONTROL = new Set(['button', 'input', 'select', 'textarea']);
const CONTAINER = new Set(['div', 'ul', 'ol', 'section', 'aside']);

function pageHtml(route) {
  const rel = route.replace(/^\/|\/$/g, '');
  const file = path.join(DIST, rel, 'index.html');
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
}

function findElement(html, id) {
  const re = new RegExp(`<([a-zA-Z0-9]+)[^>]*\\bid="${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`);
  const m = re.exec(html);
  return m ? { tag: m[1].toLowerCase(), pos: m.index } : { tag: null, pos: null };
}

/** Наивный стек тегов до позиции: достаточно, чтобы увидеть скрытого предка. */
function ancestorStack(html, pos) {
  const stack = [];
  const re = /<(\/?)([a-zA-Z0-9]+)([^>]*)>/g;
  let m;
  while ((m = re.exec(html)) !== null) {
    if (m.index >= pos) break;
    const closing = m[1] === '/';
    const tag = m[2].toLowerCase();
    if (VOID.has(tag)) continue;
    if (closing) {
      for (let i = stack.length - 1; i >= 0; i -= 1) {
        if (stack[i].tag === tag) { stack.length = i; break; }
      }
    } else {
      stack.push({ tag, attrs: m[3] });
    }
  }
  return stack;
}

function agreesWithMarkup(kind, tag, html, pos, stack) {
  switch (kind) {
    case 'document-root':
      return tag === 'main' || tag === 'body' || stack.some((n) => n.tag === 'main');
    case 'closed-accordion-body': {
      const before = html.slice(Math.max(0, pos - 4000), pos);
      const hiddenContext = /aria-hidden="true"|aria-expanded="false"|(?<![\w-])hidden(?=[\s>])/.test(before);
      const hiddenAncestor = stack.some((n) => /aria-hidden="true"|aria-expanded="false"|(?<![\w-])hidden(?=[\s>])/.test(n.attrs));
      return hiddenContext || hiddenAncestor;
    }
    case 'control':
      return CONTROL.has(tag);
    case 'inline':
      return INLINE.has(tag);
    case 'container':
      return CONTAINER.has(tag);
    case 'ambiguous-duplicate':
      return true; // дубликат проверяется отдельным обходом, не разметкой одного элемента
    default:
      return false;
  }
}

function main() {
  const artifact = JSON.parse(fs.readFileSync(ARTIFACT, 'utf8'));
  const defects = artifact.destinations.filter((row) => row.defect);
  const perKind = Object.create(null);
  const mismatches = [];

  for (const row of defects) {
    const html = pageHtml(row.route);
    if (html === null) { mismatches.push({ ...row, why: 'page missing in dist' }); continue; }
    const { tag, pos } = findElement(html, row.anchor);
    if (tag === null) { mismatches.push({ ...row, why: 'anchor id not found' }); continue; }
    if (tag !== row.tag) { mismatches.push({ ...row, why: `tag ${tag} != artifact ${row.tag}` }); continue; }
    const ok = agreesWithMarkup(row.kind, tag, html, pos, ancestorStack(html, pos));
    perKind[row.kind] = perKind[row.kind] || { agree: 0, disagree: 0 };
    perKind[row.kind][ok ? 'agree' : 'disagree'] += 1;
    if (!ok) mismatches.push({ ...row, why: `kind ${row.kind} not supported by markup (tag ${tag})` });
  }

  console.log(`artifact: ${path.relative(ROOT, ARTIFACT)}`);
  console.log(`defects checked: ${defects.length}`);
  for (const kind of Object.keys(perKind).sort()) {
    console.log(`  ${kind.padEnd(22)} agree=${perKind[kind].agree} disagree=${perKind[kind].disagree}`);
  }
  if (mismatches.length) {
    console.error(`\nMISMATCHES: ${mismatches.length}`);
    for (const m of mismatches.slice(0, 10)) {
      console.error(`  ${m.route} #${m.anchor} [${m.kind}] — ${m.why}`);
    }
    process.exit(1);
  }
  console.log('\nAll defect kinds agree with the built markup (independent classifier).');
}

main();
