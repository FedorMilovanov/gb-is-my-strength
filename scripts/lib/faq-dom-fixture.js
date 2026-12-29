'use strict';

/**
 * Minimal real-tree DOM fixture for Node-only contracts (no browser download).
 *
 * Unlike string-asserting mocks, nodes are built by a constrained local HTML
 * tokenizer into a real parent/child/sibling tree. Selectors are
 * matched against actual node relationships (descendant ' ', child '>',
 * adjacent element sibling '+', general sibling '~'), so a wrong combinator or
 * attribute selector genuinely misses nodes and leaks tooltip text.
 *
 * Deliberately fail-closed: unsupported CSS syntax throws instead of guessing.
 * This is a contract fixture, NOT a general browser replacement; rendered
 * parity on real routes remains owned by article-capability-browser-contract.mjs.
 */

const VOID_OR_RAW_TEXT = new Set(['SCRIPT', 'STYLE']);

function splitSelectorList(selector) {
  const parts = [];
  let depth = 0;
  let quote = null;
  let start = 0;
  const src = String(selector || '');
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (quote) {
      if (ch === '\\') i += 1;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '[') depth += 1;
    else if (ch === ']') depth -= 1;
    else if (ch === ',' && depth === 0) {
      parts.push(src.slice(start, i).trim());
      start = i + 1;
    }
  }
  if (quote || depth !== 0) throw new Error('Unsupported CSS selector syntax: ' + src);
  parts.push(src.slice(start).trim());
  if (parts.some(part => !part)) throw new Error('Empty CSS selector branch: ' + src);
  return parts;
}

function parseCompound(input) {
  const simple = input.trim();
  if (!simple || /[:()&]/.test(simple)) throw new Error('Unsupported CSS compound selector: ' + input);
  const tagMatch = simple.match(/^([a-zA-Z][\w-]*|\*)/);
  const tag = tagMatch ? tagMatch[1].toUpperCase() : null;
  let rest = tagMatch ? simple.slice(tagMatch[1].length) : simple;
  const classes = [];
  const attrs = [];
  let id = null;
  const tokenRe = /^(\.[\w-]+|#[\w-]+|\[\s*[\w-]+\s*(?:=\s*(?:"[^"]*"|'[^']*'|[^\]\s]+)\s*)?\])/;
  while (rest.length) {
    const m = rest.match(tokenRe);
    if (!m) throw new Error('Unsupported CSS compound token: ' + rest + ' in ' + input);
    const tok = m[1];
    if (tok.startsWith('.')) classes.push(tok.slice(1));
    else if (tok.startsWith('#')) id = tok.slice(1);
    else {
      const inner = tok.slice(1, -1).trim();
      const eq = inner.indexOf('=');
      if (eq === -1) attrs.push({ name: inner.trim().toLowerCase(), value: null });
      else {
        const name = inner.slice(0, eq).trim().toLowerCase();
        let value = inner.slice(eq + 1).trim();
        if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
          value = value.slice(1, -1);
        }
        attrs.push({ name, value });
      }
    }
    rest = rest.slice(tok.length);
  }
  return { tag, id, classes, attrs };
}

function parseChain(branch) {
  // Tokenize into [{ combinator, compound }], where combinator precedes compound.
  const steps = [];
  let i = 0;
  let pending = null;
  let buf = '';
  let depth = 0;
  let quote = null;
  const flush = (isEnd = false) => {
    const text = buf.trim();
    if (text) {
      if (steps.length === 0 && pending !== null) throw new Error('Leading CSS combinator: ' + branch);
      steps.push({ combinator: steps.length === 0 ? null : (pending || ' '), compound: parseCompound(text) });
      pending = null;
      buf = '';
    } else if (isEnd && pending) {
      throw new Error('Trailing CSS combinator: ' + branch);
    }
  };
  while (i < branch.length) {
    const ch = branch[i];
    if (quote) {
      buf += ch;
      if (ch === '\\') { buf += branch[i + 1] || ''; i += 1; }
      else if (ch === quote) quote = null;
      i += 1;
      continue;
    }
    if (ch === '"' || ch === "'") { quote = ch; buf += ch; i += 1; continue; }
    if (ch === '[') { depth += 1; buf += ch; i += 1; continue; }
    if (ch === ']') { depth -= 1; buf += ch; i += 1; continue; }
    if (depth === 0 && (ch === '>' || ch === '+' || ch === '~')) {
      flush();
      if (steps.length === 0 || (pending && pending !== ' ')) throw new Error('Misplaced CSS combinator: ' + branch);
      pending = ch;
      i += 1;
      continue;
    }
    if (depth === 0 && /\s/.test(ch)) {
      const hadExplicit = pending !== null;
      flush();
      if (!hadExplicit && steps.length > 0) pending = ' ';
      i += 1;
      continue;
    }
    buf += ch;
    i += 1;
  }
  flush(true);
  if (!steps.length) throw new Error('Empty CSS selector: ' + branch);
  return steps;
}

function matchCompound(el, compound) {
  if (!el || el.nodeType !== 1) return false;
  if (compound.tag && compound.tag !== '*' && el.tagName !== compound.tag) return false;
  if (compound.id && el.getAttribute('id') !== compound.id) return false;
  if (compound.classes.length) {
    const cls = new Set((el.getAttribute('class') || '').split(/\s+/).filter(Boolean));
    if (!compound.classes.every(c => cls.has(c))) return false;
  }
  for (const attr of compound.attrs) {
    if (!el.hasAttribute(attr.name)) return false;
    if (attr.value !== null && el.getAttribute(attr.name) !== attr.value) return false;
  }
  return true;
}

function matchSteps(el, steps, index) {
  if (!matchCompound(el, steps[index].compound)) return false;
  if (index === 0) return true;
  const comb = steps[index].combinator;
  if (comb === '>') return matchSteps(el.parentElement, steps, index - 1);
  if (comb === '+') return matchSteps(el.previousElementSibling, steps, index - 1);
  if (comb === '~') {
    let sib = el.previousElementSibling;
    while (sib) {
      if (matchSteps(sib, steps, index - 1)) return true;
      sib = sib.previousElementSibling;
    }
    return false;
  }
  let anc = el.parentElement;
  while (anc) {
    if (matchSteps(anc, steps, index - 1)) return true;
    anc = anc.parentElement;
  }
  return false;
}

function compileSelector(selector) {
  return splitSelectorList(selector).map(parseChain);
}

function createNode(nodeType, tagName) {
  return {
    nodeType,
    tagName: tagName || undefined,
    nodeValue: nodeType === 3 || nodeType === 8 ? '' : null,
    parentNode: null,
    childNodes: [],
    _attrs: new Map(),
    get parentElement() {
      return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null;
    },
    get firstChild() { return this.childNodes[0] || null; },
    get nextSibling() {
      if (!this.parentNode) return null;
      const siblings = this.parentNode.childNodes;
      return siblings[siblings.indexOf(this) + 1] || null;
    },
    get previousSibling() {
      if (!this.parentNode) return null;
      const siblings = this.parentNode.childNodes;
      return siblings[siblings.indexOf(this) - 1] || null;
    },
    get nextElementSibling() {
      let node = this.nextSibling;
      while (node && node.nodeType !== 1) node = node.nextSibling;
      return node;
    },
    get previousElementSibling() {
      let node = this.previousSibling;
      while (node && node.nodeType !== 1) node = node.previousSibling;
      return node;
    },
    get textContent() {
      if (this.nodeType === 3 || this.nodeType === 8) return this.nodeValue;
      return this.childNodes.map(child => (child.nodeType === 8 ? '' : child.textContent)).join('');
    },
    set textContent(value) {
      if (this.nodeType === 3 || this.nodeType === 8) { this.nodeValue = String(value); return; }
      for (const child of this.childNodes) child.parentNode = null;
      this.childNodes = [];
      if (String(value) !== '') {
        const text = createNode(3);
        text.nodeValue = String(value);
        text.parentNode = this;
        this.childNodes.push(text);
      }
    },
    get innerHTML() {
      throw new Error('innerHTML MUST NOT be read by FAQ JSON-LD serialization');
    },
    getAttribute(name) {
      const key = String(name).toLowerCase();
      return this._attrs.has(key) ? this._attrs.get(key) : null;
    },
    hasAttribute(name) { return this._attrs.has(String(name).toLowerCase()); },
    setAttribute(name, value) { this._attrs.set(String(name).toLowerCase(), String(value)); },
    removeAttribute(name) { this._attrs.delete(String(name).toLowerCase()); },
    get type() { return this.getAttribute('type') ?? ''; },
    set type(value) { this.setAttribute('type', value); },
    get id() { return this.getAttribute('id') ?? ''; },
    set id(value) { this.setAttribute('id', value); },
    appendChild(child) {
      if (child.parentNode) child.parentNode.removeChild(child);
      child.parentNode = this;
      this.childNodes.push(child);
      return child;
    },
    insertBefore(child, ref) {
      if (ref == null) return this.appendChild(child);
      const idx = this.childNodes.indexOf(ref);
      if (idx < 0) throw new Error('insertBefore reference is not a child');
      if (child.parentNode) child.parentNode.removeChild(child);
      child.parentNode = this;
      this.childNodes.splice(idx, 0, child);
      return child;
    },
    removeChild(child) {
      const idx = this.childNodes.indexOf(child);
      if (idx < 0) throw new Error('removeChild target is not a child');
      this.childNodes.splice(idx, 1);
      child.parentNode = null;
      return child;
    },
    remove() { if (this.parentNode) this.parentNode.removeChild(this); },
    cloneNode(deep) {
      const copy = createNode(this.nodeType, this.tagName);
      copy.nodeValue = this.nodeValue;
      for (const [k, v] of this._attrs) copy._attrs.set(k, v);
      if (deep) for (const child of this.childNodes) copy.appendChild(child.cloneNode(true));
      return copy;
    },
    matches(selector) {
      if (this.nodeType !== 1) return false;
      return compileSelector(selector).some(steps => matchSteps(this, steps, steps.length - 1));
    },
    querySelectorAll(selector) {
      const compiled = compileSelector(selector);
      const out = [];
      const visit = node => {
        for (const child of node.childNodes) {
          if (child.nodeType === 1) {
            if (compiled.some(steps => matchSteps(child, steps, steps.length - 1))) out.push(child);
            visit(child);
          }
        }
      };
      visit(this);
      return out;
    },
    querySelector(selector) { return this.querySelectorAll(selector)[0] || null; },
  };
}

function decodeHtmlEntities(value) {
  return String(value).replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (whole, entity) => {
    const key = entity.toLowerCase();
    if (key === 'amp') return '&';
    if (key === 'lt') return '<';
    if (key === 'gt') return '>';
    if (key === 'quot') return '"';
    if (key === 'apos') return "'";
    if (key === 'nbsp') return '\u00a0';
    const hex = key.startsWith('#x');
    const number = Number.parseInt(key.slice(hex ? 2 : 1), hex ? 16 : 10);
    if (!Number.isFinite(number) || number < 0 || number > 0x10ffff || (number >= 0xd800 && number <= 0xdfff)) {
      return '\ufffd';
    }
    return String.fromCodePoint(number);
  });
}

function appendText(parent, value) {
  if (!value) return null;
  const node = createNode(3);
  node.nodeValue = decodeHtmlEntities(value);
  parent.appendChild(node);
  return node;
}

function appendComment(parent, value) {
  const node = createNode(8);
  node.nodeValue = value;
  parent.appendChild(node);
  return node;
}

function parseStartTag(token) {
  const match = token.match(/^<\s*([a-z][\w:-]*)/i);
  if (!match) return null;
  const tagName = match[1].toUpperCase();
  const node = createNode(1, tagName);
  const attrSource = token.slice(match[0].length).replace(/\/?>\s*$/, '');
  const attrPattern = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  let attr;
  while ((attr = attrPattern.exec(attrSource))) {
    const name = attr[1].toLowerCase();
    const value = attr[2] ?? attr[3] ?? attr[4] ?? '';
    node.setAttribute(name, decodeHtmlEntities(value));
  }
  return node;
}

function parseFaqDocument(html) {
  const source = String(html);
  const document = createNode(9);
  const stack = [document];
  const tokens = source.match(/<!--[\s\S]*?-->|<!doctype\b[^>]*>|<\/?[a-z][^>]*>|[^<]+|</gi) || [];

  for (const token of tokens) {
    const parent = stack[stack.length - 1];
    if (token.startsWith('<!--')) {
      appendComment(parent, token.slice(4, -3));
      continue;
    }
    if (/^<!doctype\b/i.test(token)) continue;

    if (/^<\//.test(token)) {
      const match = token.match(/^<\/\s*([a-z][\w:-]*)/i);
      if (!match) { appendText(parent, token); continue; }
      const closingTag = match[1].toUpperCase();
      for (let i = stack.length - 1; i > 0; i -= 1) {
        if (stack[i].tagName === closingTag) {
          stack.length = i;
          break;
        }
      }
      continue;
    }

    if (token[0] === '<') {
      const node = parseStartTag(token);
      if (!node) { appendText(parent, token); continue; }
      parent.appendChild(node);
      const selfClosing = /\/\s*>$/.test(token);
      if (!selfClosing && !VOID_OR_RAW_TEXT.has(node.tagName) &&
          !new Set(['AREA','BASE','BR','COL','EMBED','HR','IMG','INPUT','LINK','META','PARAM','SOURCE','TRACK','WBR']).has(node.tagName)) {
        stack.push(node);
      }
      continue;
    }

    appendText(parent, token);
  }

  document.createElement = tag => createNode(1, String(tag).toUpperCase());
  document.createTextNode = value => {
    const node = createNode(3);
    node.nodeValue = String(value);
    return node;
  };
  document.createComment = value => {
    const node = createNode(8);
    node.nodeValue = String(value);
    return node;
  };
  document.documentElement = document.querySelector('html');
  document.head = document.querySelector('head');
  document.body = document.querySelector('body');
  if (!document.documentElement || !document.head || !document.body) {
    throw new Error('FAQ DOM fixture requires explicit html, head and body elements');
  }
  return document;
}

module.exports = { parseFaqDocument, compileSelector };