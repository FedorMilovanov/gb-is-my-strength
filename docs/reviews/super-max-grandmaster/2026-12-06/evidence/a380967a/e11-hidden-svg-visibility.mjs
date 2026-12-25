#!/usr/bin/env node
/** Reproduce Avraam reference collector's hidden-SVG visibility bug.
 * Requires a built site served at AUDIT_BASE (default http://127.0.0.1:8090).
 * GB_PLAYWRIGHT_CHROMIUM may name a Chromium executable. Changes are page-local.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../../..');
const require = createRequire(path.join(ROOT, 'package.json'));
const { chromium } = require('playwright');
const source = readFileSync(path.join(ROOT, 'scripts', 'avraam-reference-baseline.mjs'), 'utf8');
const previous = `    const isVisible=(el)=>{
      const style=getComputedStyle(el),r=el.getBoundingClientRect();
      return !el.hidden&&style.display!=='none'&&style.visibility!=='hidden'&&Number(style.opacity||1)>.02&&r.width>.5&&r.height>.5;
    };`;
assert.ok(source.includes(previous), 'collector changed; review the test against its new visibility rule');
const browser = await chromium.launch(process.env.GB_PLAYWRIGHT_CHROMIUM
  ? { headless: true, executablePath: process.env.GB_PLAYWRIGHT_CHROMIUM }
  : { headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const base = process.env.AUDIT_BASE || 'http://127.0.0.1:8090';
  const response = await page.goto(`${base}/karty/avraam/`, { waitUntil: 'domcontentloaded' });
  assert.equal(response?.status(), 200);
  await page.waitForSelector('#stage[data-map-state="ready"]');
  const start = page.getByRole('button', { name: /Начать изучение/i });
  if (await start.isVisible()) await start.evaluate((el) => el.click());
  const result = await page.evaluate(() => {
    const original = (el) => {
      const style = getComputedStyle(el), r = el.getBoundingClientRect();
      return !el.hidden && style.display !== 'none' && style.visibility !== 'hidden' && Number(style.opacity || 1) > .02 && r.width > .5 && r.height > .5;
    };
    // Prototype for the owner: check inherited display and accumulated opacity.
    const proposed = (el) => {
      const style = getComputedStyle(el), r = el.getBoundingClientRect();
      if (el.hidden || style.visibility === 'hidden' || style.visibility === 'collapse' || r.width <= .5 || r.height <= .5) return false;
      let opacity = 1;
      for (let node = el; node; node = node.parentElement) {
        const current = getComputedStyle(node);
        if (node.hidden || current.display === 'none') return false;
        opacity *= Number(current.opacity);
        if (opacity <= .02) return false;
      }
      return true;
    };
    const text = [...document.querySelectorAll('#me-base-geo #debate text')]
      .find((el) => el.textContent.includes('киккар виден'));
    if (!text) throw new Error('real debate text is missing');
    const group = text.closest('#debate');
    const hidden = { parentDisplay: getComputedStyle(group).display, original: original(text), proposed: proposed(text) };
    const before = group.getAttribute('style');
    group.style.setProperty('display', 'inline', 'important');
    const visible = { parentDisplay: getComputedStyle(group).display, original: original(text), proposed: proposed(text) };
    group.style.setProperty('opacity', '0', 'important');
    const zeroOpacity = { original: original(text), proposed: proposed(text) };
    if (before === null) group.removeAttribute('style'); else group.setAttribute('style', before);

    // Two painted SVG labels deliberately occupy the same position.
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.style.cssText = 'position:fixed;left:0;top:0;width:200px;height:100px;z-index:99999';
    const texts = ['visible alpha', 'visible beta'].map((value) => {
      const node = document.createElementNS(ns, 'text');
      node.setAttribute('x', '10'); node.setAttribute('y', '30'); node.setAttribute('font-size', '20'); node.textContent = value;
      svg.appendChild(node); return node;
    });
    document.body.appendChild(svg);
    const [a, b] = texts.map((el) => el.getBoundingClientRect());
    const overlap = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
      Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
    const paintedOverlap = { visible: texts.map(proposed), area: overlap };
    svg.remove();
    return { hidden, visible, zeroOpacity, paintedOverlap };
  });
  assert.equal(result.hidden.parentDisplay, 'none');
  assert.equal(result.hidden.original, true, 'negative control: original collector should misclassify hidden SVG text in this Chromium');
  assert.equal(result.hidden.proposed, false, 'hidden parent must hide descendant');
  assert.equal(result.visible.proposed, true, 'visible parent must preserve real text');
  assert.equal(result.zeroOpacity.proposed, false, 'zero-opacity ancestor must hide descendant');
  assert.deepEqual(result.paintedOverlap.visible, [true, true], 'two real visible labels must remain candidates');
  assert.ok(result.paintedOverlap.area >= 8, 'positive control must contain a real overlap');
  console.log(`PASS visibility evidence: ${JSON.stringify(result)}`);
} finally {
  await browser.close();
}
