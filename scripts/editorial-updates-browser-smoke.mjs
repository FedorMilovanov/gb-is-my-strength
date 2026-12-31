#!/usr/bin/env node
/** Native archived updates: production-dist visual and interaction smoke. */
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { resolve, extname, join, sep } from 'node:path';
import { chromium } from 'playwright';

const root = process.cwd();
const dist = resolve(root, 'dist');
const ledger = JSON.parse(await readFile(resolve(root, 'data/editorial-updates.json'), 'utf8'));
const manifest = JSON.parse(await readFile(resolve(root, 'data/search-manifest.json'), 'utf8'));
const ownership = JSON.parse(await readFile(resolve(root, 'migration/page-ownership.json'), 'utf8'));
const published = ledger.entries.filter(e => e.status === 'published').sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
const eventsFor = route => route === '/' ? published.slice(0, 5) : published;
const kindCounts = events => new Map([...new Set(events.map(e => e.kind))].map(kind => [kind, events.filter(e => e.kind === kind).length]));
const counterText = (index, count) => `${index + 1} / ${count}`;
// Independent browser oracle: do not import the Product admission function.
const expectedCatalog = manifest.items.filter(item => {
  const owner = ownership.routes[String(item.url || '').split('#')[0]];
  return item.type === 'article' && owner?.status === 'production-dist' &&
    ![item, owner].some(record => ['status', 'publicationStatus', 'publicationGate'].some(field => record?.[field] === 'PUBLICATION_HOLD'));
}).map(i => i.url).sort();
const latestPublication = manifest.items.filter(item => expectedCatalog.includes(item.url) &&
  item.url.startsWith('/articles/') && item.title?.trim() && Number.isFinite(Date.parse(item.publishedTime)))
  .sort((a, b) => Date.parse(b.publishedTime) - Date.parse(a.publishedTime))[0];
const latestByRoute = new Map();
for (const e of published) if (!latestByRoute.has(e.articleUrl)) latestByRoute.set(e.articleUrl, e);
const publicationDates = manifest.items.filter(i => expectedCatalog.includes(i.url) && !latestByRoute.has(i.url) && Number.isFinite(Date.parse(i.publishedTime)))
  .map(i => ({ url: i.url, date: i.publishedTime, stamp: Date.parse(i.publishedTime) }));
const stamps = publicationDates.map(i => i.stamp).sort((a, b) => b - a);
const cutoff = stamps[Math.min(4, stamps.length - 1)] ?? Infinity;
const expectedNew = publicationDates.filter(i => i.stamp >= cutoff).map(i => i.url).sort();
const expectedUpdated = [...latestByRoute.keys()].sort();
const report = resolve(root, 'reports', 'editorial-updates-browser');
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
};
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    const uri = decodeURIComponent(url.pathname);
    let pathname = resolve(dist, '.' + uri);
    if (!(pathname === dist || pathname.startsWith(dist + sep))) {
      res.writeHead(403); res.end(); return;
    }
    if (uri.endsWith('/')) pathname = join(pathname, 'index.html');
    const data = await readFile(pathname);
    res.writeHead(200, { 'content-type': mime[extname(pathname)] || 'application/octet-stream' });
    res.end(data);
  } catch {
    res.writeHead(404); res.end('Not found');
  }
});
const assert = (condition, message) => {
  if (!condition) throw new Error('ARCHIVE BROWSER FAIL: ' + message);
};
await mkdir(report, { recursive: true });
await new Promise((ok, fail) => server.once('error', fail).listen(0, '127.0.0.1', ok));
const base = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch({ headless: true });
let assertions = 0;
const profiles = { viewportRoute: 0, breakpoint: 0, chipEdges: 0, noJsArchive: 0, noJsCatalog: 0, catalogFilter: 0, touch: 0 };
function check(condition, message) { assertions++; assert(condition, message); }

try {
  if (process.env.GB_TOUCH_ONLY !== '1') {
  for (const width of [320, 390, 750, 760, 768, 1280]) {
    for (const route of ['/', '/updates/']) {
      const mobile = width <= 760;
      const page = await browser.newPage({ viewport: { width, height: 860 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
      const runtimeErrors = [];
      page.on('pageerror', error => runtimeErrors.push(error.message));
      const response = await page.goto(base + route, { waitUntil: 'domcontentloaded', timeout: 45000 });
      check(response?.status() === 200, width + ' ' + route + ' must return 200');
      await page.waitForTimeout(450);
      check(runtimeErrors.length === 0, width + ' ' + route + ' JS errors: ' + runtimeErrors.join(' | '));
      const excess = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      check(excess <= 2, width + ' ' + route + ' horizontal document overflow ' + excess);
      const isHome = route === '/';
      const rootSelector = isHome ? '[data-editorial-carousel]' : '[data-update-archive]';
      const viewportSelector = isHome ? '[data-ed-viewport]' : '[data-update-list]';
      const counterSelector = isHome ? '[data-ed-counter]' : '[data-update-counter]';
      const nextSelector = isHome ? '[data-ed-next]' : '[data-update-next]';
      const allSelector = isHome ? '[data-ed-filter="all"]' : '[data-update-filter="all"]';
      const events = eventsFor(route);
      const container = page.locator(rootSelector);
      profiles.viewportRoute++;
      check(await container.count() === (isHome && !events.length ? 0 : 1), width + ' ' + route + ' archive presence');
      if (!events.length) {
        if (!isHome) check(await container.getByText('Пока нет опубликованных содержательных обновлений.', { exact: true }).isVisible(), width + ' empty archive');
        await page.close();
        continue;
      }
      if (isHome) {
        const brief = page.locator('#obnovleniya-issledovaniy');
        const metrics = await brief.evaluate(el => ({
          height: el.getBoundingClientRect().height,
          images: [...el.querySelectorAll('img')].map(img => img.getBoundingClientRect().height),
          headlines: [...el.querySelectorAll('[data-ed-entry] h3 a')].map(link => ({
            href: link.getAttribute('href'), height: link.getBoundingClientRect().height,
            overflow: link.scrollWidth - link.clientWidth,
          })),
        }));
        // A multi-row desktop list grows with events. The phone shows one slide at a time.
        const rows = mobile ? 1 : Math.ceil(events.length / (width >= 1000 ? 2 : 1));
        check(metrics.height <= (mobile ? 430 : 240 + 135 * rows),
          width + ' home update section takes over the viewport: ' + JSON.stringify(metrics));
        check(metrics.images.every(h => h > 0 && h <= 84), width + ' updates keep thumbnail scale');
        check(metrics.headlines.length === events.length && metrics.headlines.every((link, index) =>
          link.href === events[index].articleUrl + '#' + events[index].anchor &&
          link.height >= 44 && link.overflow <= 1), width + ' compact headlines preserve order, deep links and hit area');
        const publication = brief.locator('[data-ed-publication]');
        check(await publication.count() === Number(Boolean(latestPublication)), width + ' publication availability');
        if (latestPublication) {
          check(await publication.getAttribute('href') === latestPublication.url &&
            await publication.locator('time').getAttribute('datetime') === latestPublication.publishedTime,
          width + ' last publication follows the admitted original publication date');
        }
      }
      if (!isHome) {
        const bounds = await page.locator('main.astro-main--editorial-updates').boundingBox();
        check(Boolean(bounds) && bounds.x >= -1 && bounds.x + bounds.width <= width + 1,
          width + ' archive main exceeds viewport: ' + JSON.stringify(bounds));
        const headerBounds = await page.locator('.editorial-updates-page header > p:last-child').boundingBox();
        check(Boolean(headerBounds) && headerBounds.x >= -1 && headerBounds.x + headerBounds.width <= width + 1,
          width + ' archive introduction cropped: ' + JSON.stringify(headerBounds));
      }
      await container.scrollIntoViewIfNeeded();
      const buttons = await page.locator(rootSelector + ' [data-ed-filter], ' + rootSelector + ' [data-update-filter]').evaluateAll(items =>
        items.map(button => Math.round(button.getBoundingClientRect().height)));
      check(buttons.length > 0 && buttons.every(height => height >= 44),
        width + ' ' + route + ' filter touch targets >=44px: ' + buttons.join(', '));
      if (!isHome && process.env.EDITORIAL_ARCHIVE_DEBUG === '1') {
        const geometry = await page.evaluate(() => {
          const keys = [
            '.astro-shell', 'main.astro-main--editorial-updates',
            '.editorial-updates-page', '.editorial-updates-page header',
            '.editorial-updates-page header > p:last-child',
            '.editorial-updates-page__filters', '.editorial-updates-page__list',
            '[data-update-archive]',
          ];
          return keys.map(key => {
            const element = document.querySelector(key);
            const box = element?.getBoundingClientRect();
            const css = element && getComputedStyle(element);
            return {
              key, left: Math.round(box?.left ?? 0), right: Math.round(box?.right ?? 0),
              width: Math.round(box?.width ?? 0),
              client: element?.clientWidth ?? 0, scroll: element?.scrollWidth ?? 0,
              overflow: css?.overflowX, minWidth: css?.minWidth,
            };
          });
        });
        console.log('GEOMETRY ' + width + ' ' + JSON.stringify(geometry));
      }
      await page.locator(rootSelector + ' img').evaluateAll(images =>
        images.forEach(image => { image.loading = 'eager'; }));
      check((await page.locator(rootSelector + ' img').count()) === events.length, width + ' ' + route + ' one image per event');
      await page.waitForFunction(selector => Array.from(document.querySelectorAll(selector + ' img')).every(image => image.complete && image.naturalWidth > 0), rootSelector, { timeout: 10000 });
      const okImages = await page.locator(rootSelector + ' img').evaluateAll(imgs =>
        imgs.every(image => image.complete && image.naturalWidth > 0));
      check(okImages, width + ' ' + route + ' archive images load');
      if (!isHome) check(await page.locator('[data-pagefind-body]').count() === 1,
        width + ' archive Pagefind content marker');
      const counter = page.locator(rootSelector + ' ' + counterSelector);
      check((await counter.textContent())?.trim() === counterText(0, events.length),
        width + ' ' + route + ' initial index');
      if (mobile && events.length > 1) {
        await page.locator(rootSelector + ' ' + nextSelector).click();
        await page.waitForTimeout(560);
        check((await counter.textContent())?.trim() === counterText(1, events.length),
          width + ' ' + route + ' next button navigates to second');
        const atSecond = await page.locator(rootSelector + ' ' + viewportSelector).evaluate(el =>
          el.scrollLeft > Math.max(30, el.clientWidth / 2));
        check(atSecond, width + ' ' + route + ' scroll position advanced');
        const slideTop = await page.locator(rootSelector + ' ' + viewportSelector).evaluate(el =>
          Math.round(el.getBoundingClientRect().top));
        check(slideTop >= 60 && slideTop <= 245,
          width + ' ' + route + ' next card starts in viewport (top=' + slideTop + ')');
        await page.screenshot({
          path: join(report, (isHome ? 'home' : 'archive') + '-' + width + '-second.png'),
          fullPage: false,
        });
      }
      const filterAttr = isHome ? 'data-ed-filter' : 'data-update-filter';
      const entrySelector = isHome ? '[data-ed-entry]' : '[data-update-entry]';
      for (const [kind, count] of kindCounts(events)) {
        const filter = container.locator('[' + filterAttr + '="' + kind + '"]');
        await filter.click();
        check(await filter.getAttribute('aria-pressed') === 'true', width + ' ' + route + ' selected filter ' + kind);
        const kindAttr = isHome ? 'data-ed-kind' : 'data-update-kind';
        const visibleKinds = await container.locator(entrySelector + ':not([hidden])').evaluateAll((nodes, attr) => nodes.map(node => node.getAttribute(attr)), kindAttr);
        check(visibleKinds.length === count && visibleKinds.every(value => value === kind), width + ' ' + route + ' exact filter membership ' + kind);
        check((await counter.textContent())?.trim() === counterText(0, count), width + ' ' + route + ' filter counter ' + kind);
      }
      await page.locator(rootSelector + ' ' + allSelector).click();
      check(await container.locator(entrySelector + ':not([hidden])').count() === events.length, width + ' ' + route + ' filter reset membership');
      check((await counter.textContent())?.trim() === counterText(0, events.length),
        width + ' ' + route + ' filter reset');
      // The chip row scrolls sideways on narrow screens: the edge fade must
      // follow real overflow, a chip selected while half hidden must end up
      // fully readable, and the focus ring must fit inside the scroller.
      const stripSelector = isHome ? '.ed-archive-filters' : '.editorial-updates-page__filters';
      const strip = page.locator(stripSelector);
      if (await strip.count() === 1) {
        profiles.chipEdges++;
        const geometry = await page.evaluate((selector) => {
          const node = document.querySelector(selector);
          const chips = [...node.querySelectorAll('button')];
          const last = chips[chips.length - 1];
          const chipStyle = getComputedStyle(last);
          const style = getComputedStyle(node);
          const ring = (parseFloat(chipStyle.outlineWidth) || 0) + (parseFloat(chipStyle.outlineOffset) || 0);
          return {
            overflow: node.scrollWidth - node.clientWidth,
            edgeStart: node.dataset.edgeStart,
            edgeEnd: node.dataset.edgeEnd,
            masked: style.maskImage !== 'none',
            ringFits: ring <= Math.min(parseFloat(style.paddingTop) || 0, parseFloat(style.paddingBottom) || 0) + 0.5,
          };
        }, stripSelector);
        // A wrapping row (desktop) does not clip outlines; only a scroller does.
        check(geometry.overflow <= 2 || geometry.ringFits,
          width + ' ' + route + ' chip focus ring fits inside the scroller ' + JSON.stringify(geometry));
        if (geometry.overflow > 2) {
          check(geometry.edgeEnd === '1' && geometry.masked,
            width + ' ' + route + ' chip row overflow advertised ' + JSON.stringify(geometry));
          await strip.locator('button').last().click();
          await page.waitForTimeout(120);
          const revealed = await page.evaluate((selector) => {
            const node = document.querySelector(selector);
            const chips = [...node.querySelectorAll('button')];
            const last = chips[chips.length - 1];
            const box = node.getBoundingClientRect();
            const chip = last.getBoundingClientRect();
            return {
              visible: Math.round(Math.min(chip.right, box.right) - Math.max(chip.left, box.left)),
              width: Math.round(chip.width),
              edgeStart: node.dataset.edgeStart,
            };
          }, stripSelector);
          check(revealed.visible >= revealed.width - 2,
            width + ' ' + route + ' selected chip fully readable ' + JSON.stringify(revealed));
          check(revealed.edgeStart === '1',
            width + ' ' + route + ' chip row start fade after scrolling ' + JSON.stringify(revealed));
          await page.locator(rootSelector + ' ' + allSelector).click();
        } else {
          check(geometry.edgeEnd === '0' && geometry.edgeStart === '0' && !geometry.masked,
            width + ' ' + route + ' chip row that fits is never faded ' + JSON.stringify(geometry));
        }
      }
      if (width === 390) {
        await page.evaluate(() => document.documentElement.classList.add('dark'));
        check(await page.locator(rootSelector).isVisible(), route + ' dark archive visible');
      }
      await page.screenshot({
        path: join(report, (isHome ? 'home' : 'archive') + '-' + width + '.png'),
        fullPage: false,
      });
      await page.close();
      console.log('PASS ' + width + ' ' + route);
    }
  }
  }
  // Regression: crossing the mobile/desktop breakpoint must not leave the
  // counter on the first record while the scroll track displays the second.
  for (const route of ['/', '/updates/']) {
    const events = eventsFor(route);
    if (events.length < 2) continue; // No second slide exists to exercise the resize transition.
    const isHome = route === '/';
    const root = isHome ? '[data-editorial-carousel]' : '[data-update-archive]';
    const viewportSelector = isHome ? '[data-ed-viewport]' : '[data-update-list]';
    const counterSelector = isHome ? '[data-ed-counter]' : '[data-update-counter]';
    const nextSelector = isHome ? '[data-ed-next]' : '[data-update-next]';
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    try {
      await page.goto(base + route, { waitUntil: 'domcontentloaded' });
      await page.locator(root).scrollIntoViewIfNeeded();
      await page.locator(root + ' ' + nextSelector).click();
      await page.waitForTimeout(160);
      profiles.breakpoint++;
      check((await page.locator(root + ' ' + counterSelector).innerText()).trim() === counterText(1, events.length),
        route + ' selected second card before resize');
      await page.setViewportSize({ width: 1000, height: 844 });
      await page.waitForTimeout(170);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(250);
      const result = await page.locator(root + ' ' + viewportSelector).evaluate((el, ctr) => ({
        left: Math.round(el.scrollLeft),
        counter: document.querySelector(ctr)?.textContent.trim(),
      }), root + ' ' + counterSelector);
      check(result.counter === counterText(0, events.length) && result.left <= 3,
        route + ' breakpoint round-trip keeps counter and slide synchronized: ' + JSON.stringify(result));
    } finally {
      await page.close();
    }
  }

  // No-JS visitors must see the archival articles, not inactive filter buttons.
  for (const route of ['/', '/updates/']) {
    const context = await browser.newContext({
      viewport: { width: 320, height: 850 },
      javaScriptEnabled: false,
    });
    try {
      const page = await context.newPage();
      const response = await page.goto(base + route, { waitUntil: 'domcontentloaded' });
      check(response?.ok(), route + ' no-JS archive HTTP');
      const root = route === '/' ? '[data-editorial-carousel]' : '[data-update-archive]';
      const item = route === '/' ? '[data-ed-entry]' : '[data-update-entry]';
      const expected = eventsFor(route);
      profiles.noJsArchive++;
      check(await page.locator(root).count() === (route === '/' && !expected.length ? 0 : 1), route + ' no-JS archive presence');
      const cards = page.locator(root + ' ' + item);
      check(await cards.count() === expected.length, route + ' no-JS complete event inventory');
      const controls = page.locator(root + ' [data-ed-filter], ' + root + ' [data-update-filter], ' + root + ' [data-ed-prev], ' + root + ' [data-ed-next], ' + root + ' [data-update-prev], ' + root + ' [data-update-next]');
      for (const control of await controls.all()) check(!(await control.isVisible()), route + ' no-JS inactive control hidden');
      for (const event of expected) {
        const href = event.articleUrl + '#' + event.anchor;
        const matches = cards.locator('a[href="' + href + '"]');
        check(await matches.count() > 0, route + ' has event link ' + event.id);
        const target = matches.last();
        check(await target.isVisible(), route + ' no-JS event link visible ' + event.id);
        await target.scrollIntoViewIfNeeded();
        await target.click();
        check(new URL(page.url()).pathname + new URL(page.url()).hash === href, route + ' no-JS event navigation ' + event.id);
        check(await page.locator('[id="' + event.anchor + '"]').count() === 1, 'unique target ' + event.id);
        await page.goto(base + route, { waitUntil: 'domcontentloaded' });
      }
    } finally {
      await context.close();
    }
  }

  if (process.env.GB_TOUCH_ONLY !== '1') {
    for (const width of [320, 1440]) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, javaScriptEnabled: false });
      try {
        const page = await context.newPage();
        const response = await page.goto(base + '/articles/', { waitUntil: 'domcontentloaded' });
        profiles.noJsCatalog++;
        check(response?.ok(), 'catalog HTTP ' + width);
        const actual = await page.locator('[data-catalog-route]').evaluateAll(nodes => nodes.map(n => n.getAttribute('data-catalog-route')).sort());
        check(JSON.stringify(actual) === JSON.stringify(expectedCatalog), 'catalog complete unique route inventory ' + width);
        check(!(await page.locator('[data-catalog-filters]').isVisible()), 'catalog no-JS inactive filter hidden ' + width);
        check(await page.locator('[data-catalog-new-publication]').count() === expectedNew.length, 'catalog initial publication markers ' + width);
        const markers = page.locator('[data-catalog-editorial-update]');
        check(await markers.count() === latestByRoute.size, 'catalog one marker per updated route ' + width);
        for (const [route, update] of latestByRoute) {
          const card = page.locator('[data-catalog-route="' + route + '"]');
          check(await card.count() === 1 && await card.getAttribute('href') === route, 'catalog canonical link ' + route);
          const marker = card.locator('[data-catalog-editorial-update]');
          check(await marker.count() === 1 && await marker.getAttribute('data-catalog-editorial-update') === update.id, 'latest event ' + route);
          check(await marker.locator('time').getAttribute('datetime') === update.date && await marker.isVisible(), 'catalog update date ' + route);
        }
        check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'catalog no horizontal overflow ' + width);
        await page.screenshot({ path: resolve(report, 'catalog-' + width + '.png'), fullPage: true });
      } finally { await context.close(); }
    }
  }

  if (process.env.GB_TOUCH_ONLY !== '1') {
    for (const width of [320, 390, 768, 1440]) {
      for (const colorScheme of ['light', 'dark']) {
        const context = await browser.newContext({ viewport: { width, height: 900 }, colorScheme, hasTouch: width <= 768, reducedMotion: 'reduce' });
        try {
          const page = await context.newPage();
          await page.goto(base + '/articles/', { waitUntil: 'domcontentloaded' });
          const filter = page.locator('[data-catalog-filters]');
          await filter.waitFor({ state: 'visible' });
          profiles.catalogFilter++;
          const visibleRoutes = () => page.locator('[data-catalog-route]:visible').evaluateAll(nodes => nodes.map(n => n.getAttribute('data-catalog-route')).sort());
          const assertMode = async (mode, expected) => {
            check(JSON.stringify(await visibleRoutes()) === JSON.stringify(expected), 'catalog filter ' + mode + ' ' + width + ' ' + colorScheme);
            check(await filter.locator('[aria-pressed="true"]').count() === 1 && await filter.locator('[data-catalog-filter="' + mode + '"]').getAttribute('aria-pressed') === 'true', 'catalog selected filter ' + mode);
            check((await filter.locator('[data-catalog-filter-status]').innerText()).endsWith(': ' + expected.length), 'catalog filter count ' + mode);
            for (const topic of await page.locator('[data-catalog-topic]').all()) {
              const id = await topic.getAttribute('data-catalog-topic');
              const nav = page.locator('[data-catalog-topic-nav="' + id + '"]');
              const count = await topic.locator('[data-catalog-route]:visible').count();
              check(await topic.isVisible() === (count > 0) && await nav.isVisible() === (count > 0), 'catalog topic/nav parity ' + id);
              check(await nav.locator('[data-catalog-topic-count]').textContent() === String(count), 'catalog topic count ' + id);
            }
            check(await page.locator('[data-catalog-filter-empty]').isVisible() === (expected.length === 0), 'catalog empty state ' + mode);
            check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'catalog no filter overflow ' + mode);
          };
          await assertMode('all', expectedCatalog);
          await filter.locator('[data-catalog-filter="new"]').focus();
          await page.keyboard.press('Enter');
          await assertMode('new', expectedNew);
          const updated = filter.locator('[data-catalog-filter="updated"]');
          if (width <= 768) await updated.tap(); else await updated.click();
          await assertMode('updated', expectedUpdated);
          await filter.scrollIntoViewIfNeeded();
          await page.screenshot({ path: resolve(report, 'catalog-filter-' + width + '-' + colorScheme + '.png') });
          // Print lifecycle is intentionally checked separately from screen mode.
          await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
          await assertMode('all', expectedCatalog);
          await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
          await assertMode('updated', expectedUpdated);
          await filter.locator('[data-catalog-filter="all"]').click();
          await assertMode('all', expectedCatalog);
        } finally { await context.close(); }
      }
    }
  }

  // Real mobile touch input, not a desktop drag or a scrollLeft assignment.
  // The counter may change before the physical slide settles; enforce both.
  for (const width of [320, 390]) {
    for (const route of ['/', '/updates/']) {
      const context = await browser.newContext({
        viewport: { width, height: 850 },
        hasTouch: true, isMobile: true, reducedMotion: 'reduce',
        deviceScaleFactor: 1,
      });
      const page = await context.newPage();
      const home = route === '/';
      const root = home ? '[data-editorial-carousel]' : '[data-update-archive]';
      const viewportSelector = home ? '[data-ed-viewport]' : '[data-update-list]';
      const entry = home ? '[data-ed-entry]' : '[data-update-entry]';
      const counter = home ? '[data-ed-counter]' : '[data-update-counter]';
      const filter = home ? '[data-ed-filter]' : '[data-update-filter]';
      const name = (home ? 'home' : 'archive') + '-' + width;
      const events = eventsFor(route);

      async function swipe(element, direction) {
        const rect = await element.boundingBox();
        check(Boolean(rect), name + ' touch target exists');
        const client = await context.newCDPSession(page);
        const y = rect.y + Math.min(90, rect.height * .3);
        const x1 = rect.x + rect.width * (direction === 'next' ? .82 : .18);
        const x2 = rect.x + rect.width * (direction === 'next' ? .13 : .87);
        await client.send('Input.dispatchTouchEvent', {
          type: 'touchStart', touchPoints: [{ x: x1, y }],
        });
        for (let i = 1; i <= 24; i++) {
          await client.send('Input.dispatchTouchEvent', {
            type: 'touchMove', touchPoints: [{ x: x1 + (x2 - x1) * i / 24, y }],
          });
          await page.waitForTimeout(10);
        }
        await client.send('Input.dispatchTouchEvent', {
          type: 'touchEnd', touchPoints: [],
        });
        await client.detach();
      }

      try {
        const response = await page.goto(base + route, { waitUntil: 'domcontentloaded' });
        profiles.touch++;
        check(response?.ok(), name + ' touch route HTTP');
        check(await page.locator(root).count() === (home && !events.length ? 0 : 1), name + ' touch archive presence');
        if (!events.length) continue;
        await page.locator(root).scrollIntoViewIfNeeded();
        const viewport = page.locator(root + ' ' + viewportSelector);
        await page.evaluate(() => document.activeElement?.blur());
        for (const [direction, index] of (events.length > 1 ? [
          ['next', 1], ['previous', 0], ['next', 1],
        ] : [])) {
          const expected = counterText(index, events.length);
          await swipe(viewport, direction);
          await page.waitForTimeout(520);
          const geometry = await viewport.evaluate((el, params) => {
            const visible = Array.from(document.querySelectorAll(
              params.root + ' ' + params.entry + ':not([hidden])'
            ));
            const pos = params.index;
            return {
              offset: Math.round(el.scrollLeft),
              desired: Math.round(visible[pos].offsetLeft - visible[0].offsetLeft),
              documentExcess: document.documentElement.scrollWidth - innerWidth,
            };
          }, { root, entry, index });
          check((await page.locator(root + ' ' + counter).textContent())?.trim() === expected,
            name + ' physical ' + direction + ' counter ' + expected);
          check(Math.abs(geometry.offset - geometry.desired) <= 3,
            name + ' physical ' + direction + ' fully snaps, geometry=' + JSON.stringify(geometry));
          check(geometry.documentExcess <= 2, name + ' no horizontal page overflow');
        }
        await page.screenshot({ path: join(report, name + '-touch-final.png') });

        // Scroll the filter strip by touch when it overflows, then tap an actual
        // button. A programmatic DOM click would conceal hit-target problems.
        const allButton = page.locator(root + ' ' + filter.replace(/]$/, '="all"]'));
        const strip = allButton.locator('..');
        const stripSize = await strip.evaluate(el => ({
          client: el.clientWidth, scroll: el.scrollWidth,
        }));
        if (stripSize.scroll > stripSize.client + 3) {
          await swipe(strip, 'next');
          await page.waitForTimeout(250);
          const shift = await strip.evaluate(el => el.scrollLeft);
          check(shift >= 10, name + ' finger scrolls the filter strip');
        }
        const kinds = kindCounts(events);
        const kind = kinds.has('correction') ? 'correction' : kinds.keys().next().value;
        const kindButton = page.locator(root + ' ' + filter.replace(/]$/, '="' + kind + '"]'));
        await kindButton.scrollIntoViewIfNeeded();
        await page.waitForTimeout(100);
        const rect = await kindButton.boundingBox();
        check(Boolean(rect), name + ' kind filter hit target exists');
        await page.touchscreen.tap(rect.x + rect.width / 2, rect.y + rect.height / 2);
        await page.waitForTimeout(200);
        check(await kindButton.getAttribute('aria-pressed') === 'true',
          name + ' kind filter activated by first touch');
        check((await page.locator(root + ' ' + counter).textContent())?.trim() === counterText(0, kinds.get(kind)),
          name + ' touch filter count for ' + kind);
        await page.screenshot({ path: join(report, name + '-touch-filtered.png') });
        await allButton.scrollIntoViewIfNeeded();
        const a = await allButton.boundingBox();
        await page.touchscreen.tap(a.x + a.width / 2, a.y + a.height / 2);
        await page.waitForTimeout(200);
        check((await page.locator(root + ' ' + counter).textContent())?.trim() === counterText(0, events.length),
          name + ' touch resets filter');

        const firstEntry = page.locator(root + ' ' + entry + ':not([hidden])').first();
        const link = firstEntry.locator('a[href*="#"]').last();
        await link.scrollIntoViewIfNeeded();
        const linkRect = await link.boundingBox();
        check(Boolean(linkRect), name + ' article link has touch target');
        check(linkRect.height >= 44, name + ' article link touch target >=44px (' + linkRect.height + ')');
        if (home) {
          const archiveLink = page.locator(root + ' .ed-archive-footer > a');
          const archiveLinkHeight = await archiveLink.evaluate(el => el.getBoundingClientRect().height);
          check(archiveLinkHeight >= 44, name + ' full archive link touch target >=44px (' + archiveLinkHeight + ')');
        }
        await page.touchscreen.tap(linkRect.x + linkRect.width / 2, linkRect.y + linkRect.height / 2);
        // Real page navigation can take longer than a fixed 400ms sleep.
        const expectedHref = events[0].articleUrl + '#' + events[0].anchor;
        await page.waitForURL(url => url.pathname + url.hash === expectedHref, { timeout: 6000 });
        check(new URL(page.url()).pathname + new URL(page.url()).hash === expectedHref,
          name + ' first touch follows exact article deep link');
      } finally {
        await context.close();
      }
      console.log('PASS touch ' + width + ' ' + route);
    }
  }

  // Semantic contract for both archive surfaces. The archive cards and the home
  // carousel slides are the only headings/roles this feature owns, so the check
  // stays local to them instead of re-auditing the whole page.
  if (process.env.GB_TOUCH_ONLY !== '1') {
    const ARTICLE_ALLOWED_ROLES = new Set(['application', 'document', 'feed', 'main', 'none', 'presentation', 'region']);
    for (const width of [390, 1280]) {
      for (const route of ['/', '/updates/']) {
        const home = route === '/';
        const name = (home ? 'home' : 'archive') + '-' + width + ' semantics';
        const context = await browser.newContext({ viewport: { width, height: 860 }, reducedMotion: 'reduce', deviceScaleFactor: 1 });
        const page = await context.newPage();
        try {
          await page.goto(base + route, { waitUntil: 'domcontentloaded' });
          await page.waitForTimeout(300);
          profiles.semantics = (profiles.semantics || 0) + 1;

          const outline = await page.evaluate(() => [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')]
            .filter(el => !el.closest('[aria-hidden="true"]') && !el.closest('.toc-overlay'))
            .map(el => ({ level: Number(el.tagName.slice(1)), text: (el.textContent || '').trim().slice(0, 60) })));
          check(outline.length > 0, name + ' page exposes headings');
          check(outline[0].level === 1, name + ' first heading is h1 (' + JSON.stringify(outline[0]) + ')');
          for (let i = 1; i < outline.length; i++) {
            check(outline[i].level <= outline[i - 1].level + 1,
              name + ' heading outline has no skipped level: ' + JSON.stringify(outline.slice(Math.max(0, i - 1), i + 1)));
          }

          if (home) {
            const slides = await page.evaluate((allowed) => {
              const nodes = [...document.querySelectorAll('[data-ed-entry]')];
              return nodes.map(el => ({
                role: el.getAttribute('role'),
                tag: el.tagName.toLowerCase(),
                roledescription: el.getAttribute('aria-roledescription'),
                label: (el.getAttribute('aria-label') || '').trim(),
                allowed: el.getAttribute('role') === null || allowed.includes(el.getAttribute('role')),
              }));
            }, [...ARTICLE_ALLOWED_ROLES]);
            check(slides.length > 0, name + ' carousel exposes slides');
            for (const slide of slides) {
              check(slide.allowed, name + ' slide role is valid for <' + slide.tag + '>: ' + JSON.stringify(slide));
              check(slide.roledescription === 'слайд', name + ' slide keeps the slide roledescription');
              check(slide.label.length > 0, name + ' slide has an accessible label');
            }
            const viewport = await page.evaluate(() => {
              const el = document.querySelector('[data-ed-viewport]');
              if (!el) return null;
              return {
                role: el.getAttribute('role'),
                label: (el.getAttribute('aria-label') || '').trim(),
                roledescription: el.getAttribute('aria-roledescription'),
                tabbable: el.tabIndex >= 0,
              };
            });
            check(Boolean(viewport), name + ' carousel viewport exists');
            check(viewport.role === 'region', name + ' carousel viewport stays a region');
            check(viewport.label.length > 0, name + ' carousel viewport has an accessible name');
            check(viewport.roledescription === 'карусель', name + ' carousel viewport keeps the carousel roledescription');
            check(viewport.tabbable, name + ' carousel viewport is keyboard reachable');
            const filterGroup = await page.evaluate(() => {
              const el = document.querySelector('[data-editorial-carousel] .ed-archive-filters');
              return el ? { role: el.getAttribute('role'), label: (el.getAttribute('aria-label') || '').trim() } : null;
            });
            check(filterGroup?.role === 'group' && filterGroup.label.length > 0, name + ' filter strip is a labelled group');
          } else {
            const archive = await page.evaluate(() => {
              const section = document.querySelector('[data-update-archive]');
              if (!section) return null;
              const labelledBy = section.getAttribute('aria-labelledby');
              const labelTarget = labelledBy ? document.getElementById(labelledBy) : null;
              const firstCardTitle = section.querySelector('.editorial-update-card h3, [data-update-entry] h3');
              return {
                labelledBy,
                labelText: labelTarget ? (labelTarget.textContent || '').trim() : '',
                labelTag: labelTarget ? labelTarget.tagName.toLowerCase() : '',
                labelInsideSection: Boolean(labelTarget && section.contains(labelTarget)),
                firstCardLevel: firstCardTitle ? firstCardTitle.tagName.toLowerCase() : '',
                cardCount: section.querySelectorAll('[data-update-entry]').length,
              };
            });
            check(Boolean(archive), name + ' archive section exists');
            check(archive.labelledBy === 'updates-archive-title', name + ' archive is labelled by its own heading id');
            check(archive.labelInsideSection, name + ' archive heading lives inside the archive section');
            check(archive.labelTag === 'h2', name + ' archive heading is an h2 (' + archive.labelTag + ')');
            check(archive.labelText.length > 0, name + ' archive heading has text');
            check(archive.cardCount > 0, name + ' archive renders cards');
            check(archive.firstCardLevel === 'h3', name + ' card titles stay one level below the archive heading (' + archive.firstCardLevel + ')');
          }
        } finally {
          await context.close();
        }
        console.log('PASS semantics ' + width + ' ' + route);
      }
    }
  }

  console.log('EDITORIAL ARCHIVE BROWSER: PASS (' + assertions + ' assertions; profiles=' + JSON.stringify(profiles) + ')');
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
