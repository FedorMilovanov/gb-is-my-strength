#!/usr/bin/env node
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { parseFaqDocument } = require('./lib/faq-dom-fixture');

const ROOT = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(ROOT, 'js/enhancements.js'), 'utf8');

function extractFaqModule(bundleSource) {
  const firstOuter = bundleSource.indexOf('!function(){');
  const faqStart = bundleSource.indexOf('!function(){', firstOuter + 1);
  const nextModule = bundleSource.indexOf('}(),function(){var e=document.createElement("link")', faqStart);
  assert(faqStart >= 0 && nextModule > faqStart, 'FAQ JSON-LD module boundary must remain discoverable');
  return bundleSource.slice(faqStart, nextModule + 3);
}

const faqSource = extractFaqModule(source);
assert(!faqSource.includes('.innerHTML'), 'FAQ answer serialization must never read innerHTML');
assert(!faqSource.includes('document.createElement("div")'), 'FAQ answer serialization must not create an HTML sanitizer container');
assert(!faqSource.includes('querySelectorAll("script, style, iframe'), 'FAQ answer serialization must not maintain a tag blacklist');

// Real-tree fixture covering all three tooltip topologies plus non-adjacent
// wrapper placement, decorative question numbers/icons, and tight block joins
// (</p><p>, </p><ul>, </li><li>, </ul><p>) with no source whitespace between tags.
const FIXTURE_HTML = `<!doctype html><html><head></head><body>
<div class="faq-accordion">
  <div class="faq-accordion__item">
    <button class="faq-accordion__q" type="button" aria-controls="fixture-a1"><span class="faq-accordion__num" aria-hidden="true">Q1</span><span class="faq-accordion__q-text">  Можно   ли доверять? </span><span class="faq-accordion__icon" aria-hidden="true"></span></button>
    <div class="faq-accordion__body" id="fixture-a1"><div class="faq-accordion__body-inner"><p>Первый абзац со <strong>смыслом</strong> (ср. <button class="bref" data-ref="Луки 24:27" type="button">Лк. 24:27</button><span class="btip" data-generated-scripture-tip="1" role="tooltip">ADJACENT SCRIPTURE TIP PAYLOAD</span>).</p><p>Второй абзац: <span class="gterm" data-term="типология">типология<span class="gtip-wrap"><span class="gtip" role="tooltip">GLOSSARY TIP PAYLOAD</span></span></span>, <button class="bref" data-ref="Иоанна 14:26" type="button">Ин. 14:26<span class="btip">LEGACY CHILD TIP PAYLOAD</span></button> и <button class="bref" data-ref="Луки 1:4" type="button">Лк. 1:4</button><span class="tip-slot"><span class="btip" data-generated-scripture-tip="1">NON-ADJACENT GENERATED TIP PAYLOAD</span></span> и <button class="bref" data-ref="Деяния 20:28" type="button">Деян. 20:28</button><span class="scripture-popover" data-generated-scripture-tip="1">CLASSLESS GENERATED TIP PAYLOAD</span>.</p><ul><li>Первый пункт</li><li>Второй <em>пункт</em></li></ul><ol><li>Шаг один</li><li>Шаг два</li></ol><p>Финал&nbsp;ответа.</p></div></div>
  </div>
  <div class="faq-accordion__item">
    <button class="faq-accordion__q" type="button" aria-controls="fixture-a2">
      Что сохраняет текст без подсказок?
      <span aria-hidden="true" class="faq-accordion__icon">
</span></button>
    <div class="faq-accordion__body" id="fixture-a2"><div class="faq-accordion__body-inner">Короткий ответ (Лк. 1:1–4).</div></div>
  </div>
</div>
</body></html>`;

const EXPECTED_ENTITIES = [
  {
    name: 'Можно ли доверять?',
    text: 'Первый абзац со смыслом (ср. Лк. 24:27). Второй абзац: типология, Ин. 14:26 и Лк. 1:4 и Деян. 20:28. Первый пункт Второй пункт Шаг один Шаг два Финал ответа.',
  },
  {
    name: 'Что сохраняет текст без подсказок?',
    text: 'Короткий ответ (Лк. 1:1–4).',
  },
];

function liveTopologySnapshot(document) {
  return JSON.stringify({
    adjacentTips: document.querySelectorAll('.bref[data-ref] + .btip[data-generated-scripture-tip="1"]').length,
    childTips: document.querySelectorAll('.bref[data-ref] > .btip').length,
    glossaryTips: document.querySelectorAll('.gterm .gtip').length,
    questionNums: document.querySelectorAll('.faq-accordion__num[aria-hidden="true"]').length,
    portalTips: document.querySelectorAll('body > .btip.gb-floating-tip.is-open').length,
  });
}

function runFaqModule(moduleSource, { portal = false, staticFaq = false, graphMerge = false } = {}) {
  const document = parseFaqDocument(FIXTURE_HTML);
  if (staticFaq) {
    const existing = document.createElement('script');
    existing.type = 'application/ld+json';
    existing.textContent = JSON.stringify({
      '@context': 'https://schema.org', '@type': 'FAQPage',
      mainEntity: EXPECTED_ENTITIES.map(e => ({
        '@type': 'Question', name: e.name, acceptedAnswer: { '@type': 'Answer', text: e.text },
      })),
    });
    document.head.appendChild(existing);
  } else if (graphMerge) {
    const graph = document.createElement('script');
    graph.type = 'application/ld+json';
    graph.textContent = JSON.stringify({ '@context': 'https://schema.org', '@graph': [{ '@type': 'Article', headline: 'Fixture' }] });
    document.head.appendChild(graph);
  }

  let restorePortal = null;
  if (portal) {
    const tip = document.querySelector('.faq-accordion__body-inner .bref[data-ref] + .btip[data-generated-scripture-tip="1"]');
    assert(tip, 'portal fixture requires an adjacent generated Scripture tooltip');
    const placeholder = document.createComment('gb-inline-tooltip');
    tip.parentNode.insertBefore(placeholder, tip);
    document.body.appendChild(tip);
    tip.setAttribute('class', 'btip gb-floating-tip is-open');
    restorePortal = () => {
      placeholder.parentNode.insertBefore(tip, placeholder);
      placeholder.parentNode.removeChild(placeholder);
      tip.setAttribute('class', 'btip');
    };
  }

  const before = liveTopologySnapshot(document);
  vm.runInNewContext(moduleSource, { document, JSON, Array, Set }, { filename: 'enhancements-faq-jsonld.js' });
  assert.equal(liveTopologySnapshot(document), before, 'FAQ serializer must not mutate the live DOM tree');

  const scripts = document.head.querySelectorAll('script[type="application/ld+json"]');
  if (staticFaq) {
    assert.equal(scripts.length, 1, 'existing static FAQPage must suppress fallback generation');
    return null;
  }

  let payload;
  if (graphMerge) {
    assert.equal(scripts.length, 1, '@graph mode must update the existing JSON-LD script in place');
    const graphDoc = JSON.parse(scripts[0].textContent);
    assert.equal(graphDoc['@graph'][0]['@type'], 'Article', '@graph mode must preserve existing graph entries');
    payload = graphDoc['@graph'].find(node => node['@type'] === 'FAQPage');
  } else {
    assert.equal(scripts.length, 1, 'FAQ JSON-LD script must be generated exactly once in document.head');
    assert.equal(scripts[0].type, 'application/ld+json');
    payload = JSON.parse(scripts[0].textContent);
  }

  if (restorePortal) restorePortal();
  assert(payload && payload['@type'] === 'FAQPage', 'generated payload must be FAQPage');
  assert.equal(payload.mainEntity.length, EXPECTED_ENTITIES.length, 'FAQ item count drift');
  EXPECTED_ENTITIES.forEach((expected, index) => {
    const actual = payload.mainEntity[index];
    assert.equal(actual['@type'], 'Question');
    assert.equal(actual.acceptedAnswer?.['@type'], 'Answer');
    assert.equal(actual.name, expected.name, `FAQ #${index + 1} question text drift`);
    assert.equal(actual.acceptedAnswer.text, expected.text, `FAQ #${index + 1} answer text drift`);
    assert(!/[<>]/.test(actual.acceptedAnswer.text), 'Answer.text must remain plain text');
    assert(!/TIP PAYLOAD/.test(actual.acceptedAnswer.text), 'tooltip payload leaked into Answer.text');
  });
  return payload;
}

// Positive controls: inline tree, portaled open tooltip in document.body,
// static-schema short-circuit, and @graph merge.
runFaqModule(faqSource);
runFaqModule(faqSource, { portal: true });
runFaqModule(faqSource, { staticFaq: true });
runFaqModule(faqSource, { graphMerge: true });

// Selector-engine sanity on the real tree: a wrong combinator or attribute
// must genuinely miss nodes (no string-equality mock can satisfy this).
{
  const doc = parseFaqDocument(FIXTURE_HTML);
  assert.equal(doc.querySelectorAll('.bref[data-ref] + .btip[data-generated-scripture-tip="1"]').length, 1);
  assert.equal(doc.querySelectorAll('.bref[data-ref] + [data-scripture-tip]').length, 0);
  assert.equal(doc.querySelectorAll('[data-generated-scripture-tip]').length, 3);
  assert.equal(doc.querySelectorAll('.gterm .gtip').length, 1);
  assert.equal(doc.querySelectorAll('.gterm > .gtip').length, 0, 'wrapped glossary tip is a descendant, not a direct child');
  assert.equal(doc.querySelectorAll('.bref[data-ref] > .btip[data-generated-scripture-tip="1"]').length, 0, 'adjacent tip is not a child');
}

// Negative mutations: each regression must be killed by actual tree traversal
// and text comparison (never by a hardcoded selector-string assertion).
const mutations = [
  {
    name: 'innerHTML read instead of text nodes',
    from: 'return u.nodeValue||""',
    to: 'return u.parentNode.innerHTML||""',
    error: /innerHTML MUST NOT be read/,
  },
  {
    name: 'wrong generated Scripture tooltip selector',
    from: '[data-generated-scripture-tip]',
    to: '[data-scripture-tip]',
    assertion: true,
  },
  {
    name: 'direct-child combinator misses wrapped glossary tooltip',
    from: '.gterm .gtip',
    to: '.gterm > .gtip',
    assertion: true,
  },
  {
    name: 'legacy child-only tooltip filter misses adjacent and wrapped tips',
    from: '.gterm .gtip,.btip,[data-generated-scripture-tip]',
    to: '.bref[data-ref] > .btip',
    assertion: true,
  },
  {
    name: 'block boundaries removed (p/ul/li/ol glue)',
    from: '?" "+t+" ":t',
    to: '?t:t',
    assertion: true,
  },
  {
    name: 'list-item boundary removed from runtime block set (<li>/<ol> glue)',
    from: '["P","UL","LI","OL"]',
    to: '["P","UL","OL"]',
    assertion: true,
  },
  {
    name: 'decorative question number leaks into Question.name',
    from: '.faq-accordion__num[aria-hidden=\\"true\\"],',
    to: '',
    assertion: true,
  },
];

for (const mutation of mutations) {
  const mutated = faqSource.replace(mutation.from, mutation.to);
  assert.notEqual(mutated, faqSource, mutation.name + ': mutation anchor must exist in FAQ module');
  assert.throws(
    () => runFaqModule(mutated),
    err => (mutation.assertion ? err && err.code === 'ERR_ASSERTION' : mutation.error.test(String(err && err.message))),
    'contract must kill mutation: ' + mutation.name,
  );
}

// Baseline self-proof: the pre-fix serializer (clone + textContent + positional
// selector) fails this same real-tree fixture, proving the old unit mock hid the
// defect that only manifested on real routes.
{
  const legacyTextContent = extractFaqModule(
    '!function(){"use strict";!function(){var e=document.querySelectorAll(\'script[type="application/ld+json"]\'),t=!1,n=null,i=null;if(e.forEach(function(e){try{var o=JSON.parse(e.textContent);"FAQPage"===o["@type"]&&(t=!0),Array.isArray(o)&&o.some(function(e){return"FAQPage"===e["@type"]})&&(t=!0),o["@graph"]&&(o["@graph"].some(function(e){return"FAQPage"===e["@type"]})?t=!0:n||(n=e,i=o))}catch(e){}}),!t){var o=document.querySelectorAll(".faq-accordion");if(o.length){var a=[];if(o.forEach(function(e){e.querySelectorAll(".faq-accordion__item").forEach(function(e){var t=e.querySelector(".faq-accordion__q"),n=e.querySelector(".faq-accordion__body-inner");if(t&&n){var i=t.cloneNode(!0),o=i.querySelector(".faq-accordion__icon");o&&o.parentNode.removeChild(o);var c=(i.textContent||"").trim().replace(/\\s+/g," "),u=n.cloneNode(!0);u.querySelectorAll(".bref[data-ref] + .btip[data-generated-scripture-tip=\\"1\\"],.bref[data-ref] > .btip,.gterm > .gtip").forEach(function(e){e.parentNode&&e.parentNode.removeChild(e)});var l=(u.textContent||"").trim().replace(/\\s+/g," ");c&&l&&a.push({"@type":"Question",name:c,acceptedAnswer:{"@type":"Answer",text:l}})}})}),a.length){var r={"@context":"https://schema.org","@type":"FAQPage",mainEntity:a},s=document.createElement("script");s.type="application/ld+json",s.textContent=JSON.stringify(r),document.head.appendChild(s)}}}}()' + ',function(){var e=document.createElement("link")}',
  );
  assert.throws(() => runFaqModule(legacyTextContent), err => err && err.code === 'ERR_ASSERTION',
    'pre-fix textContent serializer must fail the real-tree fixture');
}

console.log('✅ FAQ JSON-LD DOM contract: inline/adjacent/child/wrapped/portal topologies, read-only live DOM, static/@graph modes, 7 negative mutations + pre-fix regression killed');


// Static FAQ parity guard for the four current authored PageHead owners.
// Literal paragraph/list/emphasis, empty question icons and reference labels
// are supported; unknown markup fails closed. This is not a generic HTML
// parser or a replacement for rendered browser parity checks.
function auditStaticFaqParity(body, head) {
  function normalizeLiteral(html) {
    const text = html.replace(/&nbsp;/g, ' ')
      // Only the existing empty, aria-hidden FAQ icon and the two literal
      // Scripture-reference button forms are recognized. Retain the visible
      // reference label, not data-ref/tooltip payload, with exact punctuation.
      .replace(/<span aria-hidden="true" class="faq-accordion__icon">\s*<\/span>/g, '')
      .replace(/<button(?: class="bref" data-ref="[^"]+" type="button"| type="button" class="bref" data-ref="[^"]+")>([^<]+)<\/button>/g, '$1')
      .replace(/<\/?(?:p|ul|li|ol)>/g, ' ')
      .replace(/<\/?(?:strong|em)>/g, '');
    if (/[<>{}]|&(?:#\d+|#x[\da-f]+|[a-z][\w-]*);/i.test(text)) throw new Error('Unsupported FAQ markup; review the literal source projection');
    return text.replace(/\s+/g, ' ').trim();
  }
  const schema = [...head.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)]
    .map(match => JSON.parse(match[1])).flatMap(doc => doc['@graph'] || [doc])
    .filter(node => node['@type'] === 'FAQPage');
  if (schema.length !== 1 || !Array.isArray(schema[0].mainEntity)) throw new Error('Expected exactly one static FAQPage');
  const chunks = body.split('<div class="faq-accordion__item">').slice(1);
  if (!chunks.length || chunks.length !== schema[0].mainEntity.length) throw new Error('FAQ question count drift');
  return chunks.map((chunk, index) => {
    const q = chunk.match(/<span class="faq-accordion__q-text">([\s\S]*?)<\/span>/)
      || chunk.match(/<button\b[^>]*class="faq-accordion__q"[^>]*>([\s\S]*?)<\/button>/);
    const a = chunk.match(/<div class="faq-accordion__body-inner">([\s\S]*?)<\/div>/);
    if (!q || !a) throw new Error('FAQ source shape changed');
    const question = normalizeLiteral(q[1]), answer = normalizeLiteral(a[1]);
    const entity = schema[0].mainEntity[index];
    if (!question || !answer || entity['@type'] !== 'Question' || entity.acceptedAnswer?.['@type'] !== 'Answer') throw new Error('Invalid FAQ item');
    return { question, answer, schemaQuestion: entity.name, schemaAnswer: entity.acceptedAnswer.text, questionMatch: question === entity.name, answerMatch: answer === entity.acceptedAnswer.text };
  });
}
// Ordered-list static parity fixture: normalizeLiteral must treat <ol> as a
// block separator just like the browser walker (P/UL/LI/OL), and must reject
// adjacent-block glue at both </p><ol> and </ol><p>.
{
  const olBody = '<div class="faq-accordion__item"><span class="faq-accordion__q-text">Как читать?</span><div class="faq-accordion__body-inner"><p>Вводный абзац.</p><ol><li>Первый шаг</li><li>Второй шаг</li></ol><p>Заключительный абзац.</p></div>';
  const olAnswer = 'Вводный абзац. Первый шаг Второй шаг Заключительный абзац.';
  const olHead = answer => `<script type="application/ld+json">${JSON.stringify({
    '@context': 'https://schema.org', '@type': 'FAQPage',
    mainEntity: [{ '@type': 'Question', name: 'Как читать?', acceptedAnswer: { '@type': 'Answer', text: answer } }],
  })}</script>`;
  const ok = auditStaticFaqParity(olBody, olHead(olAnswer));
  assert(ok[0].answerMatch, 'valid <ol> between paragraphs must match static JSON-LD');
  assert(!auditStaticFaqParity(olBody, olHead('Вводный абзац.Первый шаг Второй шаг Заключительный абзац.'))[0].answerMatch,
    'static normalizer must catch </p><ol> glue');
  assert(!auditStaticFaqParity(olBody, olHead('Вводный абзац. Первый шаг Второй шагЗаключительный абзац.'))[0].answerMatch,
    'static normalizer must catch </ol><p> glue');
  const withoutOl = auditStaticFaqParity.toString().replace('p|ul|li|ol', 'p|ul|li');
  assert.notEqual(withoutOl, auditStaticFaqParity.toString(), 'ol separator mutation anchor must exist');
  const mutatedAudit = new Function(withoutOl + '\nreturn auditStaticFaqParity;')();
  assert.throws(() => mutatedAudit(olBody, olHead(olAnswer)), /Unsupported FAQ markup/,
    'removing ol from static block separators must fail the ordered-list fixture');
  console.log('Ordered-list static fixture: </p><ol> and </ol><p> parity + separator-removal mutation PASS');
}

const antisovetovBody = fs.readFileSync(path.join(ROOT, 'src/components/article-pilots/antisovetov/AntisovetovBody.astro'), 'utf8');
const antisovetovHead = fs.readFileSync(path.join(ROOT, 'src/components/article-pilots/antisovetov/AntisovetovPageHead.astro'), 'utf8');
const antisovetovFaq = auditStaticFaqParity(antisovetovBody, antisovetovHead);
assert(antisovetovFaq.every(item => item.questionMatch && item.answerMatch), 'Antisovetov static FAQ text must exactly match all visible questions and answers');
const firstFaq = antisovetovFaq[0];
const omitLastSentence = firstFaq.answer.replace(/ Чтобы не обмануться,[\s\S]*$/, '');
assert.notEqual(omitLastSentence, firstFaq.answer, 'omission mutation must change the answer');
const omittedHead = antisovetovHead.replace(JSON.stringify(firstFaq.answer), JSON.stringify(omitLastSentence));
assert.notEqual(omittedHead, antisovetovHead);
assert(!auditStaticFaqParity(antisovetovBody, omittedHead)[0].answerMatch, 'omitted sentence must fail parity');
const punctuationHead = antisovetovHead.replace('паттерн.', 'паттерн .');
assert.notEqual(punctuationHead, antisovetovHead);
assert(!auditStaticFaqParity(antisovetovBody, punctuationHead)[4].answerMatch, 'inline punctuation drift must fail parity');
const questionHead = antisovetovHead.replace(JSON.stringify(firstFaq.question), JSON.stringify(firstFaq.question + '!'));
assert.notEqual(questionHead, antisovetovHead);
assert(!auditStaticFaqParity(antisovetovBody, questionHead)[0].questionMatch, 'question drift must fail parity');
const unknownMarkup = antisovetovBody.replace('<strong>измены природе этой власти</strong>', '<span>измены природе этой власти</span>');
assert.notEqual(unknownMarkup, antisovetovBody);
assert.throws(() => auditStaticFaqParity(unknownMarkup, antisovetovHead), /Unsupported FAQ markup/);
console.log('Antisovetov static FAQ: ' + antisovetovFaq.length + ' exact question/answer pairs, 4 negative controls');

// The other static owners must be held to exactly the same text contract.
// Exercise an omitted answer independently for every additional route, so
// a route cannot silently fall outside this guard.
const otherStaticFaqOwners = [
  {
    "dir": "hermenevtika",
    "body": "src/components/article-pilots/hermenevtika/HermenevtikaBody.astro",
    "head": "src/components/article-pilots/hermenevtika/HermenevtikaPageHead.astro"
  },
  {
    "dir": "kod-da-vinchi",
    "body": "src/components/article-pilots/kod-da-vinchi/KodDaVinchiSectionFaq.astro",
    "head": "src/components/article-pilots/kod-da-vinchi/KodDaVinchiPageHead.astro"
  },
  {
    "dir": "krajne",
    "body": "src/components/article-pilots/krajne/KrajneBody.astro",
    "head": "src/components/article-pilots/krajne/KrajnePageHead.astro"
  }
];
let additionalPairs = 0;
for (const { dir, body: bodyPath, head: headPath } of otherStaticFaqOwners) {
  const body = fs.readFileSync(path.join(ROOT, bodyPath), 'utf8');
  const head = fs.readFileSync(path.join(ROOT, headPath), 'utf8');
  const items = auditStaticFaqParity(body, head);
  assert(items.every(item => item.questionMatch && item.answerMatch),
    dir + ': static FAQ questions and answers must match visible text exactly');
  const first = items[0];
  const shorter = first.answer.slice(0, first.answer.lastIndexOf('. '));
  assert(shorter.length > 0 && shorter !== first.answer, dir + ': omission mutation must change the answer');
  const brokenHead = head.replace(JSON.stringify(first.answer), JSON.stringify(shorter));
  assert.notEqual(brokenHead, head, dir + ': omission mutation must reach the actual PageHead');
  assert(!auditStaticFaqParity(body, brokenHead)[0].answerMatch, dir + ': omitted answer text must fail parity');
  additionalPairs += items.length;
  console.log(dir + ' static FAQ: ' + items.length + ' exact question/answer pairs, omission control PASS');
}
console.log('Static FAQ parity: ' + (antisovetovFaq.length + additionalPairs) + ' exact pairs across 4 authored owners');
