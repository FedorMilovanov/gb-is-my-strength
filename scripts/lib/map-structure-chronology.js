/*
 * map-structure-chronology.js — Level-0 stage / story / timeline / subtitle wiring guard (A08 KANON Phase 4).
 *
 * Root cause addressed (KANON-SYS-07): prior validators checked row shapes, scientific_variants keys,
 * Unicode copy and verse quotes, but NEVER checked whether `stages`, `stories`, `timeline` and
 * `meta.subtitle` / `meta.stats.years` agreed with each other or with `places[].stage`.
 *
 * Runtime contract in karty/_engine/map-engine.js:
 *   - stage rail click (:1669) and stage dot click (:3304) open `places.find(p => p.stage === i && visible)`;
 *     a stage with ZERO places is a dead control (shoftim had all 12 places on stage 0; stages 1–5 empty).
 *   - timeline item click (:1696) opens `places.find(p => p.stage === item.stage && visible)`;
 *   - story chips filter by `story.place_ids` while layer/stage facets use `story.stage_ids`;
 *     shoftim stories were shifted by +1 (deborah→[2]=Gideon, gideon→[3]=Jephthah, …);
 *     shvatim had judah.stage=0 ("Northern tribes"), so clicking Stage I opened Judah.
 *   - meta.stats.years in chronological maps equals the subtitle date span
 *     (same-era: |end - start|; BCE→CE without year 0: startBCE + endCE - 1).
 *
 * All rules are fail-closed across ALL governed routes (including locked avraam: zero findings).
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');

function fold(s) {
  return String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[^а-яa-z0-9]+/g, ' ').trim();
}

function isRoutePlace(p) {
  return p && typeof p.id === 'string' && p.type !== 'ctx' && p.type !== 'region';
}

/** Parse meta.subtitle into signed years (BCE negative, CE positive; no year 0). */
function parseSubtitleSpan(subtitle) {
  const s = String(subtitle || '');
  let m = s.match(/~?(\d{3,4})\s*[–—-]\s*~?(\d{2,4})\s*(?:г{0,2}\.)?\s*до\s*н\.э\./i);
  if (m && !/до\s*н\.э\..*н\.э\./i.test(s.replace(/до\s*н\.э\./i, ''))) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    if (a > b) return { start: -a, end: -b, years: a - b, kind: 'bce' };
  }
  m = s.match(/~?(\d{1,2})\s*г\.\s*до\s*н\.э\.\s*[–—-]\s*~?(\d{1,2})\s*г\.\s*н\.э\./i);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    return { start: -a, end: b, years: a + b - 1, kind: 'cross' };
  }
  m = s.match(/~?(\d{1,3})\s*[–—-]\s*~?(\d{1,3})\s*г{1,2}\.\s*н\.э\./i);
  if (m && !/до\s*н\.э\./i.test(s)) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    if (b >= a) return { start: a, end: b, years: b - a, kind: 'ce' };
  }
  return null;
}

function defaultBceForRoute(route) {
  const sub = String(route.meta?.subtitle || '');
  // Cross-era subtitle ("~4 г. до н.э. – ~30 г. н.э."): unmarked timeline eras are CE; BCE items say "до н.э.".
  if (/до\s*н\.э\./i.test(sub) && /[–—-]\s*~?\d{1,2}\s*г\.\s*н\.э\./i.test(sub)) return false;
  if (/до\s*н\.э\./i.test(sub)) return true;
  if (/н\.э\./i.test(sub)) return false;
  return /bronze|iron|hellenistic/.test(String(route.meta?.era || ''));
}

/** Extract signed years from a timeline era label ("~1250", "31-34", "60-61", "~4 до н.э."). */
function eraYears(era, defaultBce) {
  const s = String(era || '');
  const bce = /до\s*н\.э\./i.test(s) || (!/н\.э\./i.test(s) && defaultBce);
  return (s.match(/\d+/g) || []).map((n) => (bce ? -Number(n) : Number(n)));
}

/**
 * Extract an explicit year range from stage.km / stage.age.
 * Rejects troop/distance counters ("318 ВОИНОВ · НОЧНОЙ МАРШ ~200 КМ") and single distances ("~300 км").
 * Accepts: "~1200–1140" (BCE map), "~930–722", "53–60 гг. н.э.", "142–37 ДО Н.Э.", "35–40 ГГ." (map default era).
 */
function stageYearRange(txt, defaultBce) {
  const s = String(txt || '');
  if (!/\d\s*[–—-]\s*~?\d/.test(s)) return null;
  if (/воин|муж|семей|стад|дней/i.test(s)) return null;
  // Phase 5 fix: «ДО Н.Э.» itself contains «н.э.»; naive !/н\.э\./i disabled SC-4c for every explicit BCE stage.
  const explicitBce = /до\s*н\.э\./i.test(s);
  const explicitCe = /н\.э\./i.test(s.replace(/до\s*н\.э\./gi, ''));
  const isBce = explicitBce && !explicitCe ? true : explicitCe ? false : defaultBce;
  let m = s.match(/~?(\d{3,4})\s*[–—-]\s*~?(\d{3,4})/);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    if (a >= 500 && b >= 500) {
      if (explicitBce && !explicitCe) return { min: -Math.max(a, b), max: -Math.min(a, b), raw: m[0] };
      if (isBce && a > b) return { min: -a, max: -b, raw: m[0] };
      if (!isBce && a <= b) return { min: a, max: b, raw: m[0] };
    }
  }
  m = s.match(/(\d{1,3})\s*[–—-]\s*~?(\d{1,3})(?=\s*(?:г{1,2}\.|до\s*н\.э\.|н\.э\.))(\s*г{1,2}\.)?/i);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    if (explicitBce && !explicitCe) return { min: -Math.max(a, b), max: -Math.min(a, b), raw: m[0] };
    if (isBce && a > b) return { min: -a, max: -b, raw: m[0] };
    if (!isBce && a <= b) return { min: a, max: b, raw: m[0] };
    return null;
  }
  return null;
}

function checkRouteStructureChronology(rel, route) {
  const findings = [];
  const add = (code, p, message) => findings.push({ code, path: p, message });
  const stages = Array.isArray(route.stages) ? route.stages : [];
  const places = (route.places || []).filter(isRoutePlace);
  const stories = Array.isArray(route.stories) ? route.stories : [];
  const timeline = Array.isArray(route.timeline) ? route.timeline : [];
  const defaultBce = defaultBceForRoute(route);

  // SC-1: interactive stages must own >= 1 routable place (stage click opens first place of stage).
  if (stages.length > 1) {
    stages.forEach((st, i) => {
      const owners = places.filter((p) => p.stage === i);
      if (owners.length === 0) {
        add('sc1-empty-stage', `stages[${i}]`, `stage ${i} («${st.t || st.n || ''}») has 0 places — stage rail/dot and timeline clicks are dead`);
      }
    });
  }

  // SC-2: story ↔ stage coherence.
  for (const story of stories) {
    if (!story || story.id === 'main') continue;
    const sids = Array.isArray(story.stage_ids) ? story.stage_ids : [];
    const pids = Array.isArray(story.place_ids) ? story.place_ids : [];
    const where = `stories.${story.id}`;
    for (const si of sids) {
      if (!Number.isInteger(si) || si < 0 || si >= stages.length) {
        add('sc2a-stage-out-of-range', `${where}.stage_ids`, `unknown stage index ${si}`);
      } else if (stages.length > 1 && !places.some((p) => p.stage === si)) {
        add('sc2a-empty-stage-ref', `${where}.stage_ids`, `references empty stage ${si}`);
      }
    }
    if (sids.length && pids.length) {
      const connected = sids.some((si) => pids.some((id) => places.find((p) => p.id === id)?.stage === si));
      if (!connected) {
        add('sc2b-story-stage-disconnected', where, `stage_ids=[${sids}] share no stage with any listed place (${pids.join(', ')})`);
      }
    }
    const norm = fold(story.label);
    if (norm) {
      stages.forEach((sg, i) => {
        if (fold(sg.t) === norm && !sids.includes(i)) {
          add('sc2c-title-stage-mismatch', `${where}.stage_ids`, `story «${story.label}» has exact stage title stages[${i}] («${sg.t}») but stage_ids=[${sids}]`);
        }
      });
    }
  }

  // SC-3: each place's primary stage must lie inside the intersection of its non-main stories' stage_ids.
  for (const p of places) {
    if (!Number.isInteger(p.stage)) continue;
    const memberships = stories.filter((s) => s && s.id !== 'main'
      && Array.isArray(s.place_ids) && s.place_ids.includes(p.id)
      && Array.isArray(s.stage_ids) && s.stage_ids.length > 0);
    if (!memberships.length) continue;
    let allowed = new Set(memberships[0].stage_ids);
    for (const s of memberships.slice(1)) {
      const cur = new Set(s.stage_ids);
      allowed = new Set([...allowed].filter((x) => cur.has(x)));
    }
    if (allowed.size > 0 && !allowed.has(p.stage)) {
      add('sc3-place-stage-conflict', `places.${p.id}.stage`, `place «${p.id}» has stage=${p.stage} («${stages[p.stage]?.t || ''}») outside its stories' stage intersection {${[...allowed].sort((a, b) => a - b).join(',')}} (${memberships.map((s) => s.id).join(', ')})`);
    }
  }

  // SC-5 (Phase 5 / KANON-SYS-10): stages[].km is a DISTANCE field, stages[].age is the DATE/EPOCH field.
  // sheet-engine.js:807 renders `s.age || s.km` inside <i> and atlas-reader.js:247 joins [st.age, st.km].
  // melachim & shoftim stored BCE year ranges (`~1050–1010`) in km, corrupting both surfaces and SC-4c.
  stages.forEach((st, i) => {
    const km = String(st.km || '').trim();
    if (km && km !== '—') {
      if (/\d/.test(km) && !/км/i.test(km)) {
        const isYear = stageYearRange(km, defaultBce) !== null || /\d{3,4}\s*[–—-]\s*~?\d{3,4}/.test(km);
        add(
          isYear ? 'sc5a-stage-km-year-misplacement' : 'sc5b-stage-km-unit-missing',
          `stages[${i}].km`,
          isYear
            ? `year range «${km}» stored in distance field km — move to stages[${i}].age with explicit era (до н.э. / н.э.)`
            : `distance «${km}» in stages[${i}].km lacks explicit «км» unit`,
        );
      }
    }
    const age = String(st.age || '');
    if (/\d{1,4}\s*[–—-]\s*~?\d{1,4}/.test(age) && !/г{1,2}\.|до\s*н\.э\.|н\.э\.|bce|ce|дн(?:ей|я|и)|недел|нисан|ияр|сиван|таммуз|элул|тисри|хислев|хашван|тевет|шеват|адар|январ|феврал|март|апрел|ма[яйе]|июн|июл|август|сентябр|октябр|ноябр|декабр/i.test(age)) {
      add('sc5c-stage-age-unmarked-years', `stages[${i}].age`, `year range in «${age}» lacks explicit era marker (гг. / до н.э. / н.э.)`);
    }
  });

  // SC-4: subtitle ↔ meta.stats.years ↔ timeline ↔ stage ranges.
  const span = parseSubtitleSpan(route.meta?.subtitle);
  const declaredYears = route.meta?.stats?.years;
  if (span && Number.isFinite(declaredYears) && declaredYears > 0 && declaredYears !== span.years) {
    add('sc4a-stats-years-mismatch', 'meta.stats.years', `meta.stats.years=${declaredYears} != subtitle span ${span.years} («${route.meta.subtitle}»)`);
  }
  timeline.forEach((tl, idx) => {
    const ys = eraYears(tl.era, defaultBce);
    if (!ys.length) return;
    const lo = Math.min(...ys);
    const hi = Math.max(...ys);
    if (span && (lo < span.start || hi > span.end)) {
      add('sc4b-timeline-outside-subtitle', `timeline[${idx}]`, `timeline «${tl.era} · ${tl.label}» falls outside subtitle range «${route.meta.subtitle}»`);
    }
    const si = tl.stage;
    if (Number.isInteger(si) && stages[si]) {
      const sr = stageYearRange(stages[si].age, defaultBce) || stageYearRange(stages[si].km, defaultBce);
      if (sr && (lo < sr.min || hi > sr.max)) {
        add('sc4c-timeline-outside-stage', `timeline[${idx}]`, `timeline «${tl.era} · ${tl.label}» falls outside stage ${si} range «${sr.raw}»`);
      }
      if (stages.length > 1 && !places.some((p) => p.stage === si)) {
        add('sc4d-timeline-dead-stage', `timeline[${idx}].stage`, `timeline click targets empty stage ${si}`);
      }
    }
  });

  return findings;
}

function checkStructureChronologyFiles(routeFiles, options = {}) {
  const root = options.root || ROOT;
  const errors = [];
  let checks = 0;
  for (const file of routeFiles) {
    const abs = path.isAbsolute(file) ? file : path.join(root, file);
    const rel = path.relative(root, abs).replace(/\\/g, '/');
    const route = JSON.parse(fs.readFileSync(abs, 'utf8'));
    checks++;
    for (const f of checkRouteStructureChronology(rel, route)) {
      errors.push(`${rel} [${f.code}] ${f.path}: ${f.message}`);
    }
  }
  return { ok: errors.length === 0, files: routeFiles.length, checks, errors };
}

module.exports = {
  ROOT,
  fold,
  parseSubtitleSpan,
  defaultBceForRoute,
  eraYears,
  stageYearRange,
  checkRouteStructureChronology,
  checkStructureChronologyFiles,
};
