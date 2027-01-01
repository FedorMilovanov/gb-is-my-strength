/**
 * Run after the site build:
 * node scripts/article-component-browser-contract.mjs --dist=dist --report=article-components.json
 *
 * Discover every article, including nested series. Check the CSS-only first
 * render with no external requests, analytics, client scripts or service workers.
 * Keep selectors independent of the series, URL, copy and article wrapper.
 */
import { readdirSync, writeFileSync, statSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const arg = name => process.argv.find(item => item.startsWith('--' + name + '='))?.split('=').slice(1).join('=');
const headings = process.argv.includes('--headings');
const modulePath = fileURLToPath(new URL('../src/runtime/article-heading-anchors.js', import.meta.url));
const root = resolve(arg('dist') || 'dist');
const widths = (arg('widths') || '320,390,480,481,768,1280').split(',').map(Number);
if (widths.some(w => !Number.isInteger(w) || w < 1)) throw new Error('Invalid viewport widths');
const origin = 'http://articles.test';

function discover(dir) {
  const routes = [];
  for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
    const path = dir + '/' + entry.name;
    if (entry.isDirectory()) routes.push(...discover(path));
    else if (entry.isFile() && entry.name.endsWith('.html') && path !== '/articles/index.html') {
      routes.push(path.replace(/\/index\.html$/, '/'));
    }
  }
  return routes.sort();
}

function inspect() {
  const counts = { sources: 0, author: 0, feedback: 0, anchors: 0 };
  const errors = [];
  const rect = node => node.getBoundingClientRect();
  const style = node => getComputedStyle(node);
  function check(condition, message) {
    if (!condition) errors.push(message);
  }
  for (const [kind, selector] of Object.entries({
    sources: '.sources-block', author: '.author-card', feedback: '.gb-accuracy-block'
  })) {
    for (const block of document.querySelectorAll(selector)) {
      const label = kind + '[' + (++counts[kind]) + '] ';
      const box = rect(block);
      check(box.width > 0 && box.left >= -1 && box.right <= innerWidth + 1 &&
        block.scrollWidth <= block.clientWidth + 1, label + 'bounds');
      if (kind === 'sources') {
        const heading = block.querySelector(':scope > :is(h2, .section-title, .source-list-title)');
        check(heading && style(heading).textTransform === 'none' &&
          parseFloat(style(heading).fontSize) >= parseFloat(style(document.documentElement).fontSize),
        label + 'heading');
        for (const p of block.querySelectorAll(':scope > p')) {
          check(style(p).textAlign !== 'justify', label + 'reference alignment');
        }
      } else if (kind === 'author') {
        const plain = block.querySelector(':scope > h2:first-child + p:last-child');
        if (plain) {
          check(rect(plain.previousElementSibling).bottom <= rect(plain).top, label + 'stacked heading');
        } else {
          const icon = block.querySelector(':scope > .author-card-icon');
          const role = block.querySelector('.author-card-label');
          const name = block.querySelector('.author-card-name');
          const desc = block.querySelector('.author-card-desc');
          check(icon && role && name && desc, label + 'unknown structure');
          if (innerWidth <= 480 && icon && role && name && desc) {
            check(rect(role).top < rect(icon).bottom && rect(role).left >= rect(icon).right,
              label + 'role beside initials');
            check(Math.abs(rect(desc).left - rect(icon).left) <= 1 &&
              rect(desc).top >= Math.max(rect(name).bottom, rect(icon).bottom) - 1,
            label + 'description below header');
            if (!desc.querySelector('a[href$="/about/"]')) {
              check(rect(name).top >= rect(icon).bottom - 1 && Math.abs(rect(name).left - rect(desc).left) <= 1,
                label + 'full width editorial title');
            }
            check(parseFloat(style(desc).marginBottom) === 0, label + 'extra paragraph margin');
          }
        }
      } else {
        const description = block.querySelector('.gb-accuracy-desc');
        check(description && style(description).textAlign === 'center', label + 'centered description');
        const buttons = block.querySelectorAll('.gb-accuracy-actions > a.gb-accuracy-btn');
        if (buttons.length === 2) {
          const [a, b] = Array.from(buttons, rect);
          const center = box.left + box.width / 2;
          const sameRow = Math.abs(a.top - b.top) <= 1;
          check(Math.abs(a.width - b.width) <= 1 && Math.abs(a.height - b.height) <= 1,
            label + 'equal targets');
          check(Math.abs((a.left + b.right) / 2 - center) <= 1 &&
            (sameRow ? b.left - a.right : b.top - a.bottom) >= 8, label + 'spacing and centering');
        } else {
          errors.push(label + 'expected two contact targets');
        }
        for (const type of ['email', 'tg']) {
          const links = block.querySelectorAll('a.gb-accuracy-btn--' + type + '[href]');
          check(links.length === 1, label + type + ' link count');
          for (const a of links) {
            check(parseFloat(style(a).borderTopLeftRadius) >= 8, label + type + ' inline link radius');
            const pseudo = getComputedStyle(a, '::before');
            const mask = pseudo.content !== 'none' && pseudo.maskImage !== 'none' &&
              pseudo.display !== 'none' && parseFloat(pseudo.height) > 0;
            const icons = Array.from(a.querySelectorAll('svg')).filter(svg => rect(svg).width && rect(svg).height);
            check(icons.length + Number(mask) === 1, label + type + ' icon count');
            check(rect(a).height >= 44 && rect(a).left >= box.left && rect(a).right <= box.right &&
              a.scrollWidth <= a.clientWidth + 1, label + type + ' target');
          }
        }
      }
    }
  }
  for (const link of document.querySelectorAll('main .heading-anchor[data-gb-heading-anchor-owner="native-v1"]')) {
    if (!link.getClientRects().length) continue;
    const name = link.previousElementSibling;
    if (!name?.matches('.heading-anchor__name')) {
      errors.push('Missing heading name for ' + link.hash);
      continue;
    }
    const range = document.createRange();
    range.selectNodeContents(name);
    const last = Array.from(range.getClientRects()).filter(r => r.width > 1).at(-1);
    if (!last) continue;
    counts.anchors++;
    const icon = rect(link);
    const heading = rect(link.parentElement);
    const gap = style(link).direction === 'rtl' ? last.left - icon.right : icon.left - last.right;
    check(icon.top < last.bottom && icon.bottom > last.top && gap >= 4 &&
      icon.left >= heading.left - 1 && icon.right <= heading.right + 1,
    'Detached or overlapping heading link ' + link.hash);
  }
  return { counts, errors };
}

const routes = discover('/articles');
const results = [];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
try {
  const missingStyles = new Set();
  const page = await browser.newPage({ javaScriptEnabled: headings, serviceWorkers: 'block', reducedMotion: 'reduce' });
  await page.route('**/*', async route => {
    const req = route.request();
    const url = new URL(req.url());
    if (headings && url.href === origin + '/__contract/anchors.js' && req.resourceType() === 'script') {
      return route.fulfill({ path: modulePath, contentType: 'text/javascript' });
    }
    if (url.origin !== origin || !['document', 'stylesheet', 'font'].includes(req.resourceType())) {
      return route.abort();
    }
    const path = resolve(root, '.' + decodeURIComponent(url.pathname) + (url.pathname.endsWith('/') ? 'index.html' : ''));
    if (!path.startsWith(root + sep) || !statSync(path, { throwIfNoEntry: false })?.isFile()) {
      if (req.resourceType() === 'stylesheet') missingStyles.add(url.pathname);
      return route.fulfill({ status: 404, body: '' });
    }
    if (headings && req.resourceType() === 'document') {
      // Only our local module can load. No page scripts or inline handlers.
      const policy = "script-src 'self'; object-src 'none'; frame-src 'none'; worker-src 'none'";
      return route.fulfill({ path, headers: { 'content-security-policy': policy } });
    }
    return route.fulfill({ path });
  });
  for (const route of routes) {
    missingStyles.clear();
    await page.goto(origin + route);
    if (headings) {
      await page.evaluate(async () => {
        const { installArticleHeadingAnchors } = await import('/__contract/anchors.js');
        installArticleHeadingAnchors();
      });
    }
    for (const width of widths) {
      await page.setViewportSize({ width, height: 1024 });
      await page.evaluate(async () => { void document.body.offsetWidth; await document.fonts.ready; });
      const result = await page.evaluate(inspect);
      for (const path of missingStyles) result.errors.push('Missing stylesheet ' + path);
      results.push({ route, width, ...result });
    }
  }
} finally {
  await browser.close();
}

const missing = ['author', 'sources', 'feedback'].filter(key => !results.some(r => r.counts[key]));
if (headings && !results.some(r => r.counts.anchors)) missing.push('anchors');
const failures = results.filter(r => r.errors.length);
if (arg('report')) writeFileSync(arg('report'), JSON.stringify({ missing, results }, null, 2) + '\n');
console.log({ articles: routes.length, widths, samples: results.length, failed: failures.length, missing });
if (failures.length || missing.length) {
  console.error(failures.slice(0, 10));
  process.exitCode = 1;
}
