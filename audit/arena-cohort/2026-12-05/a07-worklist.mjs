/**
 * a07-worklist.mjs — turn the inventory into a list someone can act on.
 *
 * The inventory (68 rows) answers "what is wrong by the contract's rule". The
 * audit since then separated three things that were being added together:
 *   - rows a reader pays for (§AV/§AW): 33 document roots and 3 controls;
 *   - rows that need a decision, not an edit (§AU): the 20 accordion answers,
 *     which the runtime already opens;
 *   - rows that are visible where they land (§AW): 11 inline and 1 container.
 *
 * This writes A07-WORKLIST.md from the committed artifacts so the rows are not
 * retyped by hand: route, current anchor, occurrences, what the reader sees, the
 * tightest admissible section that covers every quotation, and the kind of work.
 * It decides nothing editorial: which section is correct stays with the content
 * owners, and a candidate is a candidate.
 *
 * Inputs : a07-host-defects.json, a07-defects-fixability.json, a07-reader-cost.json
 * Output : A07-WORKLIST.md
 *
 * Run: PATH=<node>=24 node audit/arena-cohort/2026-12-05/a07-worklist.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const read = name => JSON.parse(fs.readFileSync(path.join(here, name), 'utf8'));
const defects = read('a07-host-defects.json');
const rows = defects.destinations ?? defects;
const fixability = read('a07-defects-fixability.json').defects;
const readerCost = read('a07-reader-cost.json');

const key = row => `${row.route}#${row.anchor}`;
const costByKey = new Map(readerCost.details.map(r => [key(r), r]));
const fixByKey = new Map(fixability.map(r => [key(r), r]));

const bestSection = row => {
  const fix = fixByKey.get(key(row));
  if (!fix) return null;
  return fix.candidates.find(c => c.admissible && c.covers === row.occurrences) ?? null;
};
const cell = value => String(value ?? '—').replace(/\|/gu, '\\|');

const documentRoot = rows.filter(r => r.kind === 'document-root');
const controls = rows.filter(r => r.kind === 'control');
const inlineAndContainer = rows.filter(r => r.kind === 'inline' || r.kind === 'container');
const accordion = rows.filter(r => r.kind === 'closed-accordion-body');

const table = (list, kindLabel) => {
  const lines = [
    '| маршрут | якорь сейчас | вхождений | что видит читатель | раздел-кандидат | ранг раздела |',
    '|---|---|---|---|---|---|',
  ];
  for (const row of list) {
    const cost = costByKey.get(key(row));
    const section = bestSection(row);
    const rank = cost?.rank ? `${cost.rank} / ${cost.sectionsOnPage}` : (section ? '— (не заголовок)' : '—');
    let reader;
    if (row.kind === 'document-root') {
      reader = `верх страницы (${row.tag})`;
    } else if (row.kind === 'control') {
      reader = row.anchor === 'nagFontInc'
        ? 'кнопка «A+» в панели читалки — не текст'
        : 'кнопка вопроса FAQ; ответ в одном клике';
    } else {
      reader = 'текст в самой цели / маркер у заголовка';
    }
    lines.push(`| \`${cell(row.route)}\` | \`#${cell(row.anchor)}\` | ${row.occurrences} | ${reader} | ${section ? `\`#${cell(section.id)}\` (${cell(section.tag)})` : 'нет покрывающего раздела'} | ${rank} |`);
  }
  return [`### ${kindLabel} — ${list.length}`, '', ...lines, ''].join('\n');
};

const occurrences = list => list.reduce((sum, row) => sum + row.occurrences, 0);
const out = [
  '# A07 — рабочий список по дефектам адресатов',
  '',
  `Сгенерировано \`a07-worklist.mjs\` из \`a07-host-defects.json\`, \`a07-defects-fixability.json\`, \`a07-reader-cost.json\`.`,
  'Ранг раздела — его позиция среди секционных id страницы (прокси «сколько просмотреть», не пиксели).',
  'Кандидат — это кандидат: какой раздел редакционно правильный, решают контент-владельцы.',
  'Список перегенерируется без сборки; `a07-reader-cost.json` и `a07-arrival-probe.json` — уже нет: им нужен `dist`',
  '(`npm run -s strangler:build:production-like`), иначе ранги и «что видит читатель» не воспроизведутся.',
  '',
  `Всего 68 строк / 95 вхождений. Читателю стоят денег ${documentRoot.length + controls.length} строк ` +
    `(${occurrences(documentRoot) + occurrences(controls)} вхождений) — §AV. Ниже они и перечислены.`,
  '',
  table(documentRoot, 'A. Корень документа — читатель приезжает в начало статьи'),
  table(controls, 'B. Контролы — читатель приезжает на элемент управления'),
  'Замечание к двум строкам FAQ: «нет покрывающего раздела» здесь означает не тупик, а другой адресат — соседнее тело',
  'ответа (`<div role="region" id="…-faq-aN">`), которое уже существует. Это ссылка на тело, а не раздел, поэтому',
  'в §AR такие строки идут как «чинится якорем», а не как правка контента; решение — за контент-владельцем.',
  '',
  '### C. Свёрнутые ответы аккордеона — 20 строк / 27 вхождений: не работа, а решение',
  '',
  'Переякорять их **не нужно**: статически ответ раскрыт CSS-фолбэком, после гидратации рантайм раскрывает ровно тот ответ,',
  'на который указывает фрагмент (измерено 20/20, §AU). Нужно решение — считать ли такое состояние дефектом гейта;',
  'предложенная правка контракта описана в §AU отчёта и не применена.',
  '',
  `### D. Видимые адресаты — ${inlineAndContainer.length} строк / ${occurrences(inlineAndContainer)} вхождений: чинить нечего, но обещание в интерфейсе`,
  '',
  'Все они не скрыты и несут текст в самой цели или стоят вплотную к заголовку раздела (§AW).',
  'Расхождение — в подписи «Переход к разделу»: раздел обещан, а переход ведёт в абзац, подпись рисунка или маркер перед заголовком.',
  'Это вопрос к тексту интерфейса, а не к разметке статей.',
  '',
].join('\n');

fs.writeFileSync(path.join(here, 'A07-WORKLIST.md'), out);
const counts = {
  documentRoot: [documentRoot.length, occurrences(documentRoot)],
  controls: [controls.length, occurrences(controls)],
  accordion: [accordion.length, occurrences(accordion)],
  visible: [inlineAndContainer.length, occurrences(inlineAndContainer)],
};
console.log(JSON.stringify(counts));
