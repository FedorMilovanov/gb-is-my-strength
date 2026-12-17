#!/usr/bin/env node
/*
 * A07 round 76 — does the date the reader sees equal the date the site publishes
 * to machines, on every route where the owner approved an exact editorial instant?
 *
 * Inputs (all read-only):
 *   data/editorial-metadata-review-decisions/*.json   owner-approved instants
 *   <dist>/**\/*.html                                  the built site
 *
 * For every approved route x slot (published|modified):
 *   1. find the <time> element that carries the approved instant in `datetime`;
 *      a page with no such element is reported as a missing machine carrier.
 *   2. render the approved instant as the site renders Russian dates
 *      (Europe/Moscow calendar day) and compare with the element's own text.
 *   3. if they differ, check whether the visible text reproduces the superseded
 *      `from` value from the same decision record — that proves staleness rather
 *      than an unrelated editorial date.
 *
 * Usage: node a07-dateline-projection.mjs --dist=/path/dist --repo=/path/repo [--json=out.json]
 */
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (name, dflt = null) => {
  const hit = args.find((a) => a === `--${name}` || a.startsWith(`--${name}=`));
  if (!hit) return dflt;
  if (hit === `--${name}`) return true;
  return hit.slice(name.length + 3);
};
const DIST = opt('dist');
const REPO = opt('repo', path.resolve('.'));
if (!DIST || !fs.existsSync(DIST)) {
  console.error('usage: node a07-dateline-projection.mjs --dist=/path/dist --repo=/path/repo [--json=out.json]');
  process.exit(2);
}
const DECISIONS = path.join(REPO, 'data/editorial-metadata-review-decisions');

const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const MSK = 3 * 3600e3;
const msk = (iso) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const m = new Date(d.getTime() + MSK);
  return { y: m.getUTCFullYear(), mo: m.getUTCMonth(), d: m.getUTCDate() };
};
const mskText = (iso) => {
  const p = msk(iso);
  return p ? `${p.d} ${MONTHS_GEN[p.mo]} ${p.y}` : null;
};
const norm = (s) => String(s).replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim().replace(/\s*г\.$/u, '').trim();

/* ---------- approved records ---------- */
const approved = new Map(); // route -> {published, modified, from, decision}
let decisionFiles = 0;
let changeRecords = 0;
for (const name of fs.readdirSync(DECISIONS).filter((n) => n.endsWith('.json')).sort()) {
  const payload = JSON.parse(fs.readFileSync(path.join(DECISIONS, name), 'utf8'));
  const changes = payload.changes || {};
  let perFile = 0;
  for (const [route, change] of Object.entries(changes)) {
    changeRecords += 1;
    if (!change?.to || change.to.reviewStatus !== 'approved') continue;
    perFile += 1;
    approved.set(route, {
      decision: name,
      published: change.to.editorialPublishedAt ?? null,
      modified: change.to.editorialModifiedAt ?? null,
      fromPublished: change.from?.editorialPublishedAt ?? null,
      fromModified: change.from?.editorialModifiedAt ?? null,
      provenance: change.to.provenance || null,
    });
  }
  if (perFile) decisionFiles += 1;
}

/* ---------- dist pages ---------- */
const routeToFile = (route) => {
  const clean = route.replace(/^\/+|\/+$/g, '');
  return path.join(DIST, clean, 'index.html');
};

const results = [];
for (const [route, rec] of [...approved].sort(([a], [b]) => a.localeCompare(b))) {
  const file = routeToFile(route);
  const row = { route, decision: rec.decision, file: path.relative(DIST, file) };
  if (!fs.existsSync(file)) {
    results.push({ ...row, status: 'page-missing' });
    continue;
  }
  const html = fs.readFileSync(file, 'utf8');
  const times = [...html.matchAll(/<time\b([^>]*)>([^<]*)<\/time>/gi)].map((m) => ({
    attrs: m[1],
    text: norm(m[2]),
    datetime: (m[1].match(/datetime=["']([^"']*)["']/i) || [])[1] || null,
  }));
  for (const slot of ['published', 'modified']) {
    const instant = rec[slot];
    const key = slot === 'published' ? 'published' : 'modified';
    if (!instant) {
      row[key] = { state: 'no-approved-instant' };
      continue;
    }
    const want = mskText(instant);
    const wantDay = msk(instant);
    const dayOf = (dt) => {
      if (!dt) return null;
      const iso = /^\d{4}-\d{2}-\d{2}$/.test(dt) ? `${dt}T00:00:00+03:00` : dt;
      const p = msk(iso);
      return p ? `${p.y}-${p.mo}-${p.d}` : null;
    };
    const wantKey = `${wantDay.y}-${wantDay.mo}-${wantDay.d}`;
    let carriers = times.filter((t) => t.datetime && t.datetime === instant);
    let carrierMatch = 'exact';
    if (!carriers.length) {
      /* a date-only datetime ("2026-04-01") denotes the same Moscow day */
      carriers = times.filter((t) => t.datetime && dayOf(t.datetime) === wantKey);
      carrierMatch = 'same-day';
    }
    if (!carriers.length) {
      row[key] = { state: 'no-carrier', instant, expectedText: want, timesOnPage: times.length };
      continue;
    }
    const agreeing = carriers.filter((t) => t.text === want);
    if (agreeing.length) {
      row[key] = { state: 'agree', instant, text: want, carriers: carriers.length, carrierMatch };
    } else {
      const staleFrom = slot === 'published' ? rec.fromPublished : rec.fromModified;
      const staleText = staleFrom ? mskText(staleFrom) : null;
      row[key] = {
        state: 'disagree',
        instant,
        expectedText: want,
        visibleText: carriers[0].text,
        supersededValue: staleFrom,
        supersededText: staleText,
        visibleTextIsSuperseded: Boolean(staleText && carriers[0].text === staleText),
        carriers: carriers.length,
        carrierMatch,
      };
    }
  }
  results.push(row);
}

const tally = (key) => {
  const t = {};
  for (const r of results) {
    const s = r[key]?.state || 'not-checked';
    t[s] = (t[s] || 0) + 1;
  }
  return t;
};

const out = {
  generatedAt: new Date().toISOString(),
  inputs: { decisionsDir: path.relative(REPO, DECISIONS), decisionFiles, changeRecords, approvedRoutes: approved.size },
  published: tally('published'),
  modified: tally('modified'),
  disagreements: results
    .filter((r) => r.published?.state === 'disagree' || r.modified?.state === 'disagree')
    .map((r) => ({
      route: r.route,
      slot: r.published?.state === 'disagree' ? 'published' : 'modified',
      visibleText: (r.published?.state === 'disagree' ? r.published : r.modified).visibleText,
      approvedInstant: (r.published?.state === 'disagree' ? r.published : r.modified).instant,
      expectedText: (r.published?.state === 'disagree' ? r.published : r.modified).expectedText,
      supersededText: (r.published?.state === 'disagree' ? r.published : r.modified).supersededText,
      visibleTextIsSuperseded: (r.published?.state === 'disagree' ? r.published : r.modified).visibleTextIsSuperseded,
      decision: r.decision,
    })),
  missingCarriers: results
    .filter((r) => r.published?.state === 'no-carrier' || r.modified?.state === 'no-carrier')
    .map((r) => ({ route: r.route, slot: r.published?.state === 'no-carrier' ? 'published' : 'modified' })),
  rows: results,
};

const jsonOut = opt('json');
if (jsonOut) {
  const target = jsonOut === true ? 'a07-dateline-projection.json' : jsonOut;
  fs.writeFileSync(target, JSON.stringify(out, null, 1));
  console.error(`wrote ${target}`);
}

console.log('== A07 dateline projection: approved instant vs visible text ==');
console.log(`decision files ${decisionFiles}, change records ${changeRecords}, approved routes ${approved.size}`);
console.log('published slots:', JSON.stringify(out.published));
console.log('modified slots :', JSON.stringify(out.modified));

console.log(`\n-- disagreements (${out.disagreements.length}) --`);
for (const d of out.disagreements) {
  console.log(
    `${d.route}\n   slot=${d.slot}  visible="${d.visibleText}"  approved=${d.approvedInstant}  renders="${d.expectedText}"` +
      `  superseded="${d.supersededText}"${d.visibleTextIsSuperseded ? '  <-- visible text is the superseded value' : ''}`,
  );
}
if (out.missingCarriers.length) {
  console.log(`\n-- approved routes with no <time> carrying the instant (${out.missingCarriers.length}) --`);
  for (const m of out.missingCarriers.slice(0, 20)) console.log(`${m.route} ${m.slot}`);
}
process.exit(0);
