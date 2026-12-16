#!/usr/bin/env node
'use strict';

const assert = require('assert/strict');
const fs = require('fs');
const path = require('path');
const { readRegistry } = require('./lib/editorial-metadata');
const { orderProjectedRss } = require('./lib/editorial-rss-order');
const { normalizeRoute } = require('./lib/rss-route-contract');

const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const REQUIRE_DIST = process.argv.includes('--dist');

const MONTHS_RU = [
  'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
  'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря',
];
const MOSCOW_OFFSET_MS = 180 * 60 * 1000;

const BAPTISTY_BODY_COMPONENTS = {
  '/baptisty-rossii/noch-na-kure/': 'BaptistyRossiiNochNaKureBody.astro',
  '/baptisty-rossii/yuzhnaya-shtunda/': 'BaptistyRossiiYuzhnayaShtundaBody.astro',
  '/baptisty-rossii/dva-sezda-1884/': 'BaptistyRossiiDvaSezda1884Body.astro',
  '/baptisty-rossii/peterburgskaya-liniya/': 'BaptistyRossiiPeterburgskayaLiniyaBody.astro',
  '/baptisty-rossii/goneniya-i-sovest/': 'BaptistyRossiiGoneniyaISovestBody.astro',
  '/baptisty-rossii/sovetskaya-noch/': 'BaptistyRossiiSovetskayaNochBody.astro',
  '/baptisty-rossii/vsehib-1944/': 'BaptistyRossiiVsehib1944Body.astro',
  '/baptisty-rossii/iniciativnaya-gruppa/': 'BaptistyRossiiIniciativnayaGruppaBody.astro',
  '/baptisty-rossii/podpolnaya-pechat/': 'BaptistyRossiiPodpolnayaPechatBody.astro',
  '/baptisty-rossii/spravochnik/': 'BaptistyRossiiSpravochnikBody.astro',
};
const BAPTISTY_SEPARATE_MODIFIED_ROUTES = new Set([
  '/baptisty-rossii/noch-na-kure/',
  '/baptisty-rossii/yuzhnaya-shtunda/',
  '/baptisty-rossii/dva-sezda-1884/',
  '/baptisty-rossii/peterburgskaya-liniya/',
  '/baptisty-rossii/goneniya-i-sovest/',
]);

function moscowCalendarDate(iso) {
  const ts = Date.parse(iso);
  assert.ok(Number.isFinite(ts), `invalid editorial date: ${JSON.stringify(iso)}`);
  const d = new Date(ts + MOSCOW_OFFSET_MS);
  return {
    ymd: d.toISOString().slice(0, 10),
    ru: `${d.getUTCDate()} ${MONTHS_RU[d.getUTCMonth()]} ${d.getUTCFullYear()}`,
  };
}

function extractPublishedSlotTime(html, label) {
  const match = String(html).match(/<time\b([^>]*\bdata-editorial-slot=["']published["'][^>]*)>([^<]*)<\/time>/iu);
  assert.ok(match, `${label}: missing explicit time[data-editorial-slot="published"]`);
  const datetime = match[1].match(/\bdatetime=["']([^"']*)["']/iu)?.[1]?.trim() || null;
  const text = match[2].replace(/\s+/g, ' ').trim();
  return { datetime, text };
}

function extractModifiedSlotTime(html, label) {
  const direct = String(html).match(/<time\b([^>]*\bdata-editorial-slot=["']modified["'][^>]*)>([^<]*)<\/time>/iu);
  if (direct) {
    return {
      datetime: direct[1].match(/\bdatetime=["']([^"']*)["']/iu)?.[1]?.trim() || null,
      text: direct[2].replace(/\s+/g, ' ').trim(),
    };
  }
  const container = String(html).match(/<(?<tag>p|div|span)\b[^>]*\bdata-editorial-slot=["']modified["'][^>]*>(?<body>[\s\S]*?)<\/\k<tag>>/iu);
  assert.ok(container, `${label}: missing explicit data-editorial-slot="modified"`);
  const time = container.groups.body.match(/<time\b([^>]*)>([^<]*)<\/time>/iu);
  assert.ok(time, `${label}: modified slot missing <time> element`);
  return {
    datetime: time[1].match(/\bdatetime=["']([^"']*)["']/iu)?.[1]?.trim() || null,
    text: time[2].replace(/\s+/g, ' ').trim(),
  };
}

function read(file) {
  return fs.readFileSync(file, 'utf8');
}

function normalizeDate(value, label) {
  if (value === null || value === undefined || value === '') return null;
  const date = new Date(value);
  assert.ok(!Number.isNaN(date.getTime()), `${label}: invalid date ${JSON.stringify(value)}`);
  return date.toISOString();
}

function metaContent(html, property) {
  const escaped = property.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const tag = String(html).match(new RegExp(`<meta\\b[^>]*\\bproperty=["']${escaped}["'][^>]*>`, 'i'))?.[0] || '';
  return tag.match(/\bcontent=["']([^"']*)["']/i)?.[1]?.trim() || null;
}

function checkSourceAuthorities() {
  const header = read(path.join(ROOT, 'src', 'components', 'ui', 'Header.astro'));
  assert.match(header, /import\s*\{[^}]*SECTION_META[^}]*\}\s*from\s*['"]@\/data\/site['"]/u);
  assert.match(header, /SECTION_META\[['"]hard-texts['"]\]\.label/u);
  assert.doesNotMatch(header, />\s*Разбор заблуждений\s*</u, 'hard-texts nav label must not be a second literal authority');

  const siteData = read(path.join(ROOT, 'src', 'data', 'site.ts'));
  assert.match(siteData, /['"]hard-texts['"]\s*:\s*\{[\s\S]*?label:\s*['"]Трудные тексты['"]/u);

  // The final sorter is deliberately registry-agnostic. It sees only the
  // already projected public pubDate values, so an approved item may move
  // without promoting or rewriting the blocked item's frozen decision.
  const synthetic = `<?xml version="1.0"?><rss><channel>
    <item><link>https://gospod-bog.ru/blocked/</link><pubDate>Sat, 01 Aug 2026 00:00:00 GMT</pubDate></item>
    <item><link>https://gospod-bog.ru/approved/</link><pubDate>Sun, 02 Aug 2026 00:00:00 GMT</pubDate></item>
  </channel></rss>`;
  const ordered = orderProjectedRss(synthetic);
  assert.ok(ordered.indexOf('/approved/') < ordered.indexOf('/blocked/'), 'final RSS sorter must use projected public pubDate');
  assert.match(ordered, /blocked[\s\S]*Sat, 01 Aug 2026 00:00:00 GMT/u, 'blocked public date must remain byte-preserved');

  // SYS-EDITORIAL-DATELINE-SLOT-SEMANTICS: Baptist native body sources must
  // match the approved editorial publication calendar date in both datetime
  // and visible Russian label, while preserving separate modified slots,
  // Peterburg two-event control, and Kod's approved label/instant separation.
  const registry = readRegistry();
  for (const [route, file] of Object.entries(BAPTISTY_BODY_COMPONENTS)) {
    const record = registry.records?.[route];
    assert.ok(record && record.reviewStatus === 'approved', `${route}: expected approved Baptisty record`);
    const source = read(path.join(ROOT, 'src', 'components', 'baptisty-rossii', file));
    const expected = moscowCalendarDate(record.editorialPublishedAt);
    const pubSlot = extractPublishedSlotTime(source, `${route} (${file})`);
    assert.equal(pubSlot.datetime, expected.ymd, `${route} (${file}): published slot datetime must match approved ${expected.ymd}`);
    assert.equal(pubSlot.text, expected.ru, `${route} (${file}): published slot visible label must match approved "${expected.ru}"`);
    if (BAPTISTY_SEPARATE_MODIFIED_ROUTES.has(route)) {
      const modSlot = extractModifiedSlotTime(source, `${route} (${file})`);
      if (route === '/baptisty-rossii/peterburgskaya-liniya/') {
        assert.equal(modSlot.datetime, '2026-08-20', `${route}: Peterburg two-event control modified datetime must stay 2026-08-20`);
        assert.equal(modSlot.text, '20 августа 2026', `${route}: Peterburg two-event control modified label must stay 20 августа 2026`);
      }
    }
  }

  const kodHero = read(path.join(ROOT, 'src', 'components', 'article-pilots', 'kod-da-vinchi', 'KodDaVinchiArticleHeaderHero.astro'));
  const kodPub = extractPublishedSlotTime(kodHero, 'kod-da-vinchi source');
  const kodMod = extractModifiedSlotTime(kodHero, 'kod-da-vinchi source');
  assert.equal(kodPub.text, '1 апреля 2026', 'kod-da-vinchi must preserve approved visible publication label');
  assert.equal(kodMod.text, '9 мая 2026', 'kod-da-vinchi must preserve approved visible modification label');
}

function approvedRecords(registry) {
  return Object.fromEntries(
    Object.entries(registry?.records || {}).filter(([, record]) => record.reviewStatus === 'approved')
  );
}

function checkHtml(registry) {
  let matched = 0;
  for (const [route, record] of Object.entries(approvedRecords(registry))) {
    const clean = normalizeRoute(route).replace(/^\/+|\/+$/g, '');
    const file = path.join(DIST, clean, 'index.html');
    assert.ok(fs.existsSync(file), `${route}: approved dist HTML missing`);
    const html = read(file);
    matched += 1;
    assert.equal(
      normalizeDate(metaContent(html, 'article:published_time'), `${route} meta published`),
      normalizeDate(record.editorialPublishedAt, `${route} approved editorialPublishedAt`),
      `${route}: approved page metadata must come from editorial registry`
    );
    assert.equal(
      normalizeDate(metaContent(html, 'article:modified_time'), `${route} meta modified`),
      normalizeDate(record.editorialModifiedAt, `${route} approved editorialModifiedAt`),
      `${route}: approved modified metadata must come from editorial registry`
    );

    if (Object.prototype.hasOwnProperty.call(BAPTISTY_BODY_COMPONENTS, route)) {
      const expected = moscowCalendarDate(record.editorialPublishedAt);
      const pubSlot = extractPublishedSlotTime(html, `${route} dist`);
      assert.equal(
        normalizeDate(pubSlot.datetime, `${route} dist published datetime`),
        normalizeDate(record.editorialPublishedAt, `${route} approved editorialPublishedAt`),
        `${route}: built DOM published slot datetime must come from approved editorial registry`
      );
      assert.equal(
        pubSlot.text,
        expected.ru,
        `${route}: built DOM published slot visible label must match approved "${expected.ru}"`
      );
      if (BAPTISTY_SEPARATE_MODIFIED_ROUTES.has(route)) {
        const modSlot = extractModifiedSlotTime(html, `${route} dist`);
        assert.equal(
          normalizeDate(modSlot.datetime, `${route} dist modified datetime`),
          normalizeDate(record.editorialModifiedAt, `${route} approved editorialModifiedAt`),
          `${route}: built DOM separate modified slot must stay synced to editorialModifiedAt`
        );
        if (route === '/baptisty-rossii/peterburgskaya-liniya/') {
          assert.equal(modSlot.text, '20 августа 2026', `${route}: dist must preserve Peterburg modified label`);
        }
      }
    } else if (route === '/articles/kod-da-vinchi/') {
      const pubSlot = extractPublishedSlotTime(html, `${route} dist`);
      const modSlot = extractModifiedSlotTime(html, `${route} dist`);
      assert.equal(normalizeDate(pubSlot.datetime, `${route} dist pub`), normalizeDate(record.editorialPublishedAt, route));
      assert.equal(pubSlot.text, '1 апреля 2026', `${route}: dist must preserve approved publication label`);
      assert.equal(normalizeDate(modSlot.datetime, `${route} dist mod`), normalizeDate(record.editorialModifiedAt, route));
      assert.equal(modSlot.text, '9 мая 2026', `${route}: dist must preserve approved label/instant separation`);
    } else if (/^\/nagornaya\/chast-[1-5]\/$/u.test(route)) {
      const container = html.match(/<p\b[^>]*\bdata-editorial-slot=["']published["'][^>]*>([\s\S]*?)<\/p>/iu);
      assert.ok(container, `${route}: dist missing explicit published slot container`);
      assert.match(container[1], /^Опубликовано:\s*<time\b/iu, `${route}: dist published container wording drifted`);
      const time = container[1].match(/<time\b([^>]*)>([^<]*)<\/time>/iu);
      assert.ok(time, `${route}: dist published container missing <time>`);
      const datetime = time[1].match(/\bdatetime=["']([^"']*)["']/iu)?.[1]?.trim() || null;
      assert.equal(normalizeDate(datetime, `${route} dist pub`), normalizeDate(record.editorialPublishedAt, route));
      assert.equal(time[2].replace(/\s+/g, ' ').trim(), '1 мая 2026', `${route}: dist published label must remain 1 мая 2026`);
    }
  }
  return matched;
}

function checkSearchManifest(registry) {
  const file = path.join(DIST, 'data', 'search-manifest.json');
  assert.ok(fs.existsSync(file), `dist search manifest missing: ${file}`);
  const manifest = JSON.parse(read(file));
  let approvedMatched = 0;
  let blockedSeen = 0;
  for (const item of Array.isArray(manifest.items) ? manifest.items : []) {
    if (!item?.url || String(item.url).includes('#') || String(item.url).includes('?')) continue;
    const route = normalizeRoute(item.url);
    const record = registry.records[route];
    if (!record) continue;
    if (record.reviewStatus !== 'approved') {
      blockedSeen += 1;
      continue;
    }
    approvedMatched += 1;
    assert.equal(
      normalizeDate(item.publishedTime, `${route} search publishedTime`),
      normalizeDate(record.editorialPublishedAt, `${route} approved editorialPublishedAt`),
      `${route}: approved dist search publishedTime must come from editorial registry`
    );
    assert.equal(
      normalizeDate(item.modifiedTime, `${route} search modifiedTime`),
      normalizeDate(record.editorialModifiedAt, `${route} approved editorialModifiedAt`),
      `${route}: approved dist search modifiedTime must come from editorial registry`
    );
  }
  return { approvedMatched, blockedSeen, manifest };
}

function checkSitemaps(registry) {
  const files = fs.readdirSync(DIST).filter((name) => /^sitemap(?:-\d+)?\.xml$/iu.test(name)).sort();
  assert.ok(files.length > 0, 'dist sitemap missing');
  let approvedMatched = 0;
  for (const name of files) {
    const xml = read(path.join(DIST, name));
    for (const match of xml.matchAll(/<url>([\s\S]*?)<\/url>/giu)) {
      const block = match[1];
      const loc = block.match(/<loc>([^<]+)<\/loc>/iu)?.[1]?.trim();
      if (!loc) continue;
      const route = normalizeRoute(loc);
      const record = registry.records[route];
      if (!record || record.reviewStatus !== 'approved') continue;
      approvedMatched += 1;
      const target = record.editorialModifiedAt || record.editorialPublishedAt;
      const actual = block.match(/<lastmod>([^<]+)<\/lastmod>/iu)?.[1]?.trim() || null;
      assert.equal(
        normalizeDate(actual, `${route} sitemap lastmod`),
        normalizeDate(target, `${route} approved editorial sitemap date`),
        `${route}: approved dist sitemap lastmod must come from editorial registry`
      );
    }
  }
  return approvedMatched;
}

function checkFeed(registry, manifest) {
  const file = path.join(DIST, 'feed.xml');
  assert.ok(fs.existsSync(file), `dist feed missing: ${file}`);
  const xml = read(file);
  assert.equal(orderProjectedRss(xml), xml, 'dist RSS must already be in canonical final pubDate order');
  const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/giu)].map((match) => match[1]);
  assert.ok(items.length > 0, 'dist feed contains no items');
  const manifestByRoute = new Map(
    (Array.isArray(manifest.items) ? manifest.items : [])
      .filter((item) => item?.url && !String(item.url).includes('#') && !String(item.url).includes('?'))
      .map((item) => [normalizeRoute(item.url), item])
  );

  let approvedMatched = 0;
  let descriptiveMatched = 0;
  const projected = items.map((block) => {
    const link = block.match(/<link>([^<]+)<\/link>/iu)?.[1]?.trim();
    const pubDate = block.match(/<pubDate>([^<]+)<\/pubDate>/iu)?.[1]?.trim();
    assert.ok(link, 'RSS item missing link');
    assert.ok(pubDate, `${link}: RSS item missing pubDate`);
    const route = normalizeRoute(link);
    const record = registry.records[route] || null;
    const manifestItem = manifestByRoute.get(route);
    assert.ok(manifestItem, `${route}: RSS item missing search-manifest record`);

    const actual = normalizeDate(pubDate, `${route} RSS pubDate`);
    if (record?.reviewStatus === 'approved') {
      approvedMatched += 1;
      assert.equal(
        actual,
        normalizeDate(record.editorialPublishedAt, `${route} approved editorialPublishedAt`),
        `${route}: approved RSS pubDate must come from editorial registry`
      );
    } else {
      descriptiveMatched += 1;
      assert.equal(
        actual,
        normalizeDate(manifestItem.publishedTime, `${route} descriptive publishedTime`),
        `${route}: blocked/unowned RSS chronology must remain descriptive until approval`
      );
      if (record?.editorialPublishedAt) {
        const frozen = normalizeDate(record.editorialPublishedAt, `${route} frozen editorialPublishedAt`);
        const descriptive = normalizeDate(manifestItem.publishedTime, `${route} descriptive publishedTime`);
        if (frozen !== descriptive) {
          assert.notEqual(actual, frozen, `${route}: frozen editorial decision was promoted without approval`);
        }
      }
    }
    return { route, timestamp: Date.parse(actual) };
  });

  for (let index = 1; index < projected.length; index += 1) {
    const previous = projected[index - 1];
    const current = projected[index];
    assert.ok(
      previous.timestamp > current.timestamp ||
        (previous.timestamp === current.timestamp && previous.route.localeCompare(current.route, 'ru') <= 0),
      `RSS order is not descending by effective public chronology at ${previous.route} -> ${current.route}`
    );
  }
  return { items: projected.length, approvedMatched, descriptiveMatched };
}

function main() {
  checkSourceAuthorities();
  if (!REQUIRE_DIST) {
    console.log('✅ Metadata SSOT source authority and final-order contract');
    return;
  }
  assert.ok(fs.existsSync(DIST), 'dist is required for --dist');
  const registry = readRegistry();
  const htmlMatched = checkHtml(registry);
  const search = checkSearchManifest(registry);
  const sitemapMatched = checkSitemaps(registry);
  const rss = checkFeed(registry, search.manifest);
  console.log(
    `✅ Metadata SSOT dist contract: approved html=${htmlMatched}, search=${search.approvedMatched}, sitemap=${sitemapMatched}, rss-approved=${rss.approvedMatched}, rss-descriptive=${rss.descriptiveMatched}, blocked-search=${search.blockedSeen}, rss-items=${rss.items}`
  );
}

try {
  main();
} catch (error) {
  console.error(`❌ ${error.message}`);
  process.exit(1);
}
