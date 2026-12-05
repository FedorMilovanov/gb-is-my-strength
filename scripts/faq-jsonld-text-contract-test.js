#!/usr/bin/env node
'use strict';

const assert = require('assert');
const fs = require('fs');
const vm = require('vm');

const source = fs.readFileSync('js/enhancements.js', 'utf8');
const firstOuter = source.indexOf('!function(){');
const faqStart = source.indexOf('!function(){', firstOuter + 1);
const nextModule = source.indexOf('}(),function(){var e=document.createElement("link")', faqStart);
assert(faqStart >= 0 && nextModule > faqStart, 'FAQ JSON-LD module boundary must remain discoverable');
const faqSource = source.slice(faqStart, nextModule + 3);

assert(!faqSource.includes('n.innerHTML'), 'FAQ answer serialization must never read innerHTML');
assert(!faqSource.includes('document.createElement("div")'), 'FAQ answer serialization must not create an HTML sanitizer container');
assert(!faqSource.includes('querySelectorAll("script, style, iframe'), 'FAQ answer serialization must not maintain a tag blacklist');

function runFaqModule(moduleSource) {
  const appended = [];
  const questionClone = {
    textContent: '  Можно   ли доверять? ',
    querySelector(selector) {
      assert.equal(selector, '.faq-accordion__icon');
      return null;
    },
  };
  const question = {
    cloneNode(deep) {
      assert.equal(deep, true);
      return questionClone;
    },
  };
  let adjacentTooltipPresent = true;
  let legacyChildTooltipPresent = true;
  const adjacentTooltip = {
    parentNode: { removeChild(node) { assert.equal(node, adjacentTooltip); adjacentTooltipPresent = false; } },
  };
  const legacyChildTooltip = {
    parentNode: { removeChild(node) { assert.equal(node, legacyChildTooltip); legacyChildTooltipPresent = false; } },
  };
  const answerClone = {
    get textContent() {
      return [
        'Видимый ответ с безопасной ссылкой Лк. 24:27.',
        adjacentTooltipPresent ? 'Луки 24:27 И, начав от Моисея, из всех пророков…' : '',
        legacyChildTooltipPresent ? 'СТАРАЯ ВЛОЖЕННАЯ ПОДСКАЗКА' : '',
      ].filter(Boolean).join(' ');
    },
    querySelectorAll(selector) {
      assert.equal(selector, '.bref[data-ref] + .btip[data-generated-scripture-tip="1"],.bref[data-ref] > .btip,.gterm > .gtip');
      assert(selector.includes('.bref[data-ref] + .btip[data-generated-scripture-tip="1"]'),
        'generated Scripture tooltip must be removed from its adjacent-sibling position');
      return [adjacentTooltip, legacyChildTooltip];
    },
    get innerHTML() {
      throw new Error('innerHTML MUST NOT be read by FAQ JSON-LD serialization');
    },
  };
  const answer = {
    cloneNode(deep) {
      assert.equal(deep, true);
      tooltipPresent = true;
      return answerClone;
    },
    get textContent() {
      throw new Error('FAQ serializer must read the tooltip-free clone, not the live answer');
    },
  };
  const item = {
    querySelector(selector) {
      if (selector === '.faq-accordion__q') return question;
      if (selector === '.faq-accordion__body-inner') return answer;
      return null;
    },
  };
  const accordion = {
    querySelectorAll(selector) {
      assert.equal(selector, '.faq-accordion__item');
      return [item];
    },
  };
  const document = {
    querySelectorAll(selector) {
      if (selector === 'script[type="application/ld+json"]') return [];
      if (selector === '.faq-accordion') return [accordion];
      return [];
    },
    createElement(tag) {
      assert.equal(tag, 'script', `unexpected HTML parser/sanitizer element: ${tag}`);
      return { type: '', textContent: '' };
    },
    head: {
      appendChild(node) { appended.push(node); },
    },
  };

  vm.runInNewContext(moduleSource, { document, JSON, Array }, { filename: 'enhancements-faq-jsonld.js' });
  assert.equal(appended.length, 1, 'FAQ JSON-LD script must be generated exactly once');
  const payload = JSON.parse(appended[0].textContent);
  assert.equal(payload['@type'], 'FAQPage');
  assert.equal(payload.mainEntity.length, 1);
  assert.equal(payload.mainEntity[0].name, 'Можно ли доверять?');
  assert.equal(payload.mainEntity[0].acceptedAnswer.text, 'Видимый ответ с безопасной ссылкой Лк. 24:27.');
  assert(!/[<>]/.test(payload.mainEntity[0].acceptedAnswer.text), 'Answer.text must remain plain text');
  return payload;
}

runFaqModule(faqSource);

// This mutation is the permanent witness for the incident: text-only schema
// serialization must fail if a future change reads HTML again.
const mutated = faqSource.replace('(u.textContent||"")', '(u.innerHTML||"")');
assert.notEqual(mutated, faqSource, 'mutation must actually replace the answer text owner');
assert.throws(
  () => runFaqModule(mutated),
  /innerHTML MUST NOT be read/,
  'contract must kill a regression back to innerHTML',
);

console.log('✅ FAQ JSON-LD contract: tooltip-free clone + plain text owner + innerHTML mutation killed');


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
      .replace(/<\/?(?:p|ul|li)>/g, ' ')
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
const antisovetovBody = fs.readFileSync('src/components/article-pilots/antisovetov/AntisovetovBody.astro', 'utf8');
const antisovetovHead = fs.readFileSync('src/components/article-pilots/antisovetov/AntisovetovPageHead.astro', 'utf8');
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
  const body = fs.readFileSync(bodyPath, 'utf8');
  const head = fs.readFileSync(headPath, 'utf8');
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
