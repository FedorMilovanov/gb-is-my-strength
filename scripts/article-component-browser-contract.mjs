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
import { chromium, webkit } from 'playwright';

const arg = name => process.argv.find(item => item.startsWith('--' + name + '='))?.split('=').slice(1).join('=');
const headings = process.argv.includes('--headings');
const faq = process.argv.includes('--faq');
const bylines = process.argv.includes('--bylines');
const engine = arg('browser') || 'chromium';
if (!['chromium', 'webkit'].includes(engine)) throw new Error('Expected --browser=chromium or --browser=webkit');
const related = process.argv.includes('--related');
const modules = new Map();
if (bylines) modules.set('/__contract/byline.js', 'article-byline.js');
if (related) modules.set('/__contract/related.js', 'article-related.js');
if (headings) modules.set('/__contract/anchors.js', 'article-heading-anchors.js');
if (faq) modules.set('/__contract/faq.js', 'article-faq-accordion.js');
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
  const counts = { sources: 0, author: 0, feedback: 0, anchors: 0, summaries: 0, numbers: 0, questions: 0, related: 0, collections: 0, bylines: 0, durations: 0 };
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
  for (const line of document.querySelectorAll('main .article-header > .article-byline')) {
    counts.bylines++;
    const box = rect(line);
    check(box.left >= -1 && box.right <= innerWidth + 1 &&
      line.scrollWidth <= line.clientWidth + 1 && line.scrollHeight <= line.clientHeight + 1, 'Byline bounds');
    const published = line.querySelector(':scope > time');
    const updated = line.querySelector('.article-byline__updated time');
    if (published && updated) {
      check(style(published).fontSize === style(updated).fontSize, 'Inconsistent byline dates');
    }
    const duration = line.querySelector(':scope > .article-byline__duration');
    if (!duration) continue;
    counts.durations++;
    const clocks = duration.querySelectorAll(':scope > svg[aria-hidden="true"]');
    check(clocks.length === 1 && rect(clocks[0]).width > 0 &&
      Math.abs((rect(clocks[0]).top + rect(clocks[0]).bottom) - (rect(duration).top + rect(duration).bottom)) <= 2,
    'Missing, duplicate or off-centre byline clock');
    const date = line.querySelector(':scope > .article-byline__updated') || published;
    if (date && !line.querySelector('a, button, [tabindex]')) {
      const gap = parseFloat(style(line).columnGap);
      const author = line.querySelector(':scope > .article-byline__strong:first-child');
      if (author && published && line.querySelector(':scope > .article-byline__badge')) {
        // Measure the text, since a forced full-row flex basis hides spare room.
        const credit = document.createRange();
        credit.selectNodeContents(author);
        if (rect(author).height <= parseFloat(style(author).lineHeight) + 1 &&
          rect(credit).width + gap + rect(published).width < box.width - 1) {
          check(rect(author).bottom > rect(published).top && rect(published).bottom > rect(author).top,
            'Unnecessary break between author and publication in a badged byline');
        }
      }
      if (rect(date).width + gap + rect(duration).width < box.width - 1) {
        const sameRow = [...line.children].some(el => el !== duration && rect(el).width > 0 &&
          rect(duration).top < rect(el).bottom && rect(el).top < rect(duration).bottom);
        check(sameRow, 'Reading time stranded below the date');
      }
    }
  }
  for (const section of document.querySelectorAll('main .related-articles')) {
    const cards = section.querySelectorAll('.related-articles__item');
    const shared = section.querySelector(':scope > .related-articles__collection > .related-articles__img-wrap');
    if (shared) {
      counts.collections++;
      const visible = [...section.querySelectorAll('.related-articles__img-wrap')].filter(el => rect(el).height > 0);
      check(visible.length === 1 && visible[0] === shared, 'Shared cover missing or duplicated');
    }
    check(cards.length && section.scrollWidth <= section.clientWidth + 1, 'Related list bounds');
    let previous;
    for (const card of cards) {
      const label = 'related[' + (++counts.related) + '] ';
      const link = card.querySelector('a.related-articles__link[href]');
      const cover = shared || card.querySelector('.related-articles__img-wrap');
      const tag = card.querySelector('.related-articles__tag');
      const meta = card.querySelector('.related-articles__meta');
      if (!link || !cover || !tag || !meta) {
        errors.push(label + 'missing content');
        continue;
      }
      const box = rect(card);
      check(box.width > 0 && box.left >= -1 && box.right <= innerWidth + 1 &&
        card.scrollWidth <= card.clientWidth + 1, label + 'bounds');
      check(link.scrollHeight <= link.clientHeight + 1 && link.scrollWidth <= link.clientWidth + 1 &&
        rect(link).right <= box.right + 1 && rect(link).left >= box.left - 1, label + 'title clipped');
      const image = rect(cover);
      check(image.height > 0 && image.width > 0 &&
        (shared ? image.right <= box.left + 1 || image.bottom <= box.top + 1 : image.bottom <= rect(tag).top + 1) &&
        rect(tag).bottom <= rect(link).top + 1 && rect(link).top - rect(tag).bottom <= parseFloat(style(link).fontSize) &&
        rect(link).bottom <= rect(meta).top + 1 && rect(meta).bottom <= box.bottom + 1, label + 'spacing');
      if (previous && Math.abs(box.top - previous.top) <= 1) {
        check(Math.abs(rect(meta).bottom - previous.bottom) <= 1, label + 'uneven credits');
      }
      previous = { top: box.top, bottom: rect(meta).bottom };
    }
  }
  for (const card of document.querySelectorAll('main .summary-card:not([data-gb-summary-owner])')) {
    const list = card.querySelector(':scope > ol.summary-card__body');
    if (!list?.querySelector('.summary-card__num[data-num]')) continue;
    const label = 'summary[' + (++counts.summaries) + '] ';
    check(parseFloat(style(list).paddingInlineStart) === 0, label + 'extra list indent');
    for (const row of list.querySelectorAll(':scope > li.summary-card__item')) {
      const num = row.querySelector('.summary-card__num[data-num]');
      const text = row.querySelector('.summary-card__text');
      if (!num || !text) {
        errors.push(label + 'incomplete row');
        continue;
      }
      counts.numbers++;
      const marker = getComputedStyle(num, '::before');
      check(marker.content === JSON.stringify(num.dataset.num) && marker.display !== 'none',
        label + 'wrong number ' + num.dataset.num);
      check(parseFloat(style(text).marginBottom) === 0 && rect(num).right <= rect(text).left &&
        rect(num).top < rect(text).top + parseFloat(style(text).lineHeight) &&
        row.scrollWidth <= row.clientWidth + 1, label + 'row geometry ' + num.dataset.num);
    }
  }
  for (const button of document.querySelectorAll('.faq-accordion__q[data-gb-faq-static]')) {
    counts.questions++;
    const panel = document.getElementById(button.getAttribute('aria-controls'));
    check(panel && button.scrollWidth <= button.clientWidth + 1 && rect(button).height >= 44,
      'FAQ control ' + button.id);
    if (panel && button.disabled) {
      check(rect(panel).height > 0 && !panel.inert && panel.scrollHeight <= panel.clientHeight + 1,
        'FAQ fallback clipped ' + button.id);
    }
  }
  return { counts, errors };
}

// Exercise the real control at fixed viewport width. Changing the content
// size must not require a resize event or leave a stale pixel height.
async function exerciseFaq() {
  const errors = [];
  const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
  const buttons = [...document.querySelectorAll('.faq-accordion__q[data-gb-faq-static]')];
  for (const button of buttons) {
    const panel = document.getElementById(button.getAttribute('aria-controls'));
    const inner = panel?.querySelector('.faq-accordion__body-inner');
    if (!inner || button.disabled) {
      errors.push('FAQ not initialized ' + button.id);
      continue;
    }
    const closed = () => panel.inert && button.getAttribute('aria-expanded') === 'false' && panel.offsetHeight === 0;
    const open = () => !panel.inert && button.getAttribute('aria-expanded') === 'true' &&
      panel.offsetHeight > 0 && inner.scrollHeight <= panel.clientHeight + 1;
    if (!closed()) errors.push('FAQ initial state ' + button.id);
    button.click();
    if (!open()) errors.push('FAQ open ' + button.id);
    const original = inner.style.fontSize;
    inner.style.fontSize = parseFloat(getComputedStyle(inner).fontSize) * 1.4 + 'px';
    if (!open()) errors.push('FAQ clipped after font change ' + button.id);
    inner.style.fontSize = original;
    button.click();
    button.click();
    await frame();
    await frame();
    if (!open()) errors.push('FAQ stale close ' + button.id);
    button.click();
    await frame();
    await frame();
    if (!closed()) errors.push('FAQ final state ' + button.id);
  }
  return errors;
}

// Keep answers open across a resize. Reopening or taking a screenshot first
// can force WebKit to recompute the stale grid track and conceal the defect.
async function checkFaqResize(page, interactive) {
  const errors = [];
  await page.setViewportSize({ width: 390, height: 900 });
  await page.evaluate(async interactive => {
    if (interactive) {
      for (const q of document.querySelectorAll('.faq-accordion__q[data-gb-faq-static]')) q.click();
    }
    void document.body.offsetWidth;
    await document.fonts.ready;
  }, interactive);
  for (const width of [320, 1366]) {
    await page.setViewportSize({ width, height: 900 });
    const clipped = await page.evaluate(async () => {
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const failures = [];
      for (const q of document.querySelectorAll('.faq-accordion__q[data-gb-faq-static]')) {
        const panel = document.getElementById(q.getAttribute('aria-controls'));
        const inner = panel?.querySelector('.faq-accordion__body-inner');
        if (!inner || panel.inert || q.getAttribute('aria-expanded') !== 'true' ||
          !inner.scrollHeight || Math.min(inner.clientHeight, panel.clientHeight) + 1 < inner.scrollHeight) {
          failures.push(q.id);
        }
      }
      return failures;
    });
    for (const id of clipped) errors.push('FAQ ' + (interactive ? 'open' : 'static') + ' clipped at ' + width + ' ' + id);
  }
  if (interactive) await page.evaluate(() => {
    for (const q of document.querySelectorAll('.faq-accordion__q[data-gb-faq-static][aria-expanded="true"]')) q.click();
  });
  return errors;
}

const routes = discover('/articles');
const results = [];
const resizeFailures = [];
const browser = engine === 'webkit'
  ? await webkit.launch({ executablePath: process.env.WEBKIT_PATH || undefined })
  : await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
try {
  const missingStyles = new Set();
  const page = await browser.newPage({ javaScriptEnabled: modules.size > 0, serviceWorkers: 'block', reducedMotion: 'reduce' });
  await page.route('**/*', async route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin === origin && req.resourceType() === 'script' && modules.has(url.pathname)) {
      const modulePath = fileURLToPath(new URL('../src/runtime/' + modules.get(url.pathname), import.meta.url));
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
    if (modules.size && req.resourceType() === 'document') {
      // Only the requested local modules can load. No page scripts or inline handlers.
      const policy = "script-src 'self'; object-src 'none'; frame-src 'none'; worker-src 'none'";
      return route.fulfill({ path, headers: { 'content-security-policy': policy } });
    }
    return route.fulfill({ path });
  });
  for (const route of routes) {
    missingStyles.clear();
    await page.goto(origin + route);
    const bylineErrors = bylines ? await page.evaluate(async () => {
      const { installArticleBylines } = await import('/__contract/byline.js');
      const lines = [...document.querySelectorAll('main .article-header > .article-byline')];
      const snapshot = () => lines.map(line => [
        line.textContent.replace(/[⏳⏱]\uFE0F?/gu, '').replace(/\s+/gu, ' ').trim(),
        ...[...line.querySelectorAll('time, a, button')].map(node => node.outerHTML)
      ]);
      const before = JSON.stringify(snapshot());
      installArticleBylines();
      const once = lines.map(line => line.innerHTML);
      installArticleBylines();
      const errors = [];
      if (JSON.stringify(snapshot()) !== before) errors.push('Byline text or metadata changed');
      if (lines.some((line, i) => line.innerHTML !== once[i])) errors.push('Repeated byline installation');
      if (lines.some(line => /[⏳⏱]/u.test(line.textContent))) errors.push('Unconverted byline emoji');
      return errors;
    }) : [];
    if (headings) {
      await page.evaluate(async () => {
        const { installArticleHeadingAnchors } = await import('/__contract/anchors.js');
        installArticleHeadingAnchors();
      });
    }
    if (faq && await page.locator('.faq-accordion__q[data-gb-faq-static]').count()) {
      const errors = await checkFaqResize(page, false);
      await page.evaluate(async () => {
        const { installArticleFaqAccordions } = await import('/__contract/faq.js');
        installArticleFaqAccordions();
      });
      errors.push(...await checkFaqResize(page, true));
      if (errors.length) resizeFailures.push({ route, errors });
    }
    const relatedErrors = related ? await page.evaluate(async () => {
      const { installArticleRelatedCovers } = await import('/__contract/related.js');
      const lists = [...document.querySelectorAll('main .related-articles > .related-articles__list')];
      const links = list => [...list.querySelectorAll('a')].map(a => [a.href, a.textContent]);
      const expected = lists.map(list => {
        const urls = [...list.querySelectorAll('.related-articles__img-wrap > img:not([srcset])')].map(img => img.src);
        const plain = !list.querySelector('.related-articles__img-wrap:is([role], [tabindex]), .related-articles__img-wrap :is([tabindex], [usemap])');
        return { links: links(list), shared: plain && urls.length === list.children.length &&
          urls.length > 1 && !!urls[0] && new Set(urls).size === 1 };
      });
      installArticleRelatedCovers();
      installArticleRelatedCovers();
      const errors = [];
      lists.forEach((list, i) => {
        if (!list.isConnected || JSON.stringify(links(list)) !== JSON.stringify(expected[i].links)) {
          errors.push('Related links changed');
        }
        if (list.parentElement?.matches('.related-articles__collection') !== expected[i].shared) {
          errors.push('Incorrect grouping of related covers');
        }
      });
      return errors;
    }) : [];
    for (const width of widths) {
      await page.setViewportSize({ width, height: 1024 });
      await page.evaluate(async () => { void document.body.offsetWidth; await document.fonts.ready; });
      const result = await page.evaluate(inspect);
      result.errors.push(...relatedErrors, ...bylineErrors);
      if (faq && result.counts.questions) result.errors.push(...await page.evaluate(exerciseFaq));
      for (const path of missingStyles) result.errors.push('Missing stylesheet ' + path);
      results.push({ route, width, ...result });
    }
  }
} finally {
  await browser.close();
}

const missing = ['author', 'sources', 'feedback'].filter(key => !results.some(r => r.counts[key]));
if (faq && !results.some(r => r.counts.questions)) missing.push('questions');
if (bylines && !results.some(r => r.counts.durations)) missing.push('durations');
if (related && !results.some(r => r.counts.related)) missing.push('related');
if (headings && !results.some(r => r.counts.anchors)) missing.push('anchors');
const failures = results.filter(r => r.errors.length);
if (arg('report')) writeFileSync(arg('report'), JSON.stringify({ engine, missing, resizeFailures, results }, null, 2) + '\n');
console.log({ engine, articles: routes.length, widths, samples: results.length, failed: failures.length,
  resizeFailures: resizeFailures.length, missing });
if (failures.length || resizeFailures.length || missing.length) {
  console.error([...resizeFailures, ...failures].slice(0, 10));
  process.exitCode = 1;
}
