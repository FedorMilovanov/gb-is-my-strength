/** Read only published folio inputs. Chapter annotations are not genealogy edges. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const editions = [
  ['nachalo', 'Начало', 'urheimat'],
  ['avraam', 'Авраам', 'w13'],
  ['ishod', 'Исход'],
  ['shvatim', 'Колена'],
  ['shoftim', 'Судьи'],
  ['melachim', 'Цари'],
  ['maccabim', 'Маккавеи'],
  ['yeshua', 'Евангелие'],
  ['early-church', 'Ранняя церковь'],
  ['pavel', 'Апостол Павел', 'mediterranean'],
  ['revelation', 'Откровение', 'mediterranean'],
];
// Index to episodes, not an itinerary. One citation per association, resolved against RUSSYN.
// A place mentioned by the verse can be a destination, a burial, or part of a larger region.
const episodes = {
  avraam: {
    ur: 'GEN.11.31 terah abram sarah',
    harran: ['GEN.11.31 terah abram sarah', 'GEN.28.10 jacob', 'GEN.29.4 laban'],
    shechem: ['GEN.12.6 abram', 'GEN.33.18 jacob', 'GEN.37.14 joseph', 'JOS.24.32 joseph'],
    bethel: ['GEN.12.8 abram', 'GEN.35.6 jacob', 'GEN.35.15 jacob'],
    egypt: ['GEN.12.10 abram', 'GEN.12.14 sarah', 'GEN.46.6 jacob', 'GEN.50.26 joseph'],
    hebron: [
      'GEN.13.18 abram',
      'GEN.23.2 sarah',
      'GEN.35.27 isaac jacob',
      'GEN.49.31 abram sarah isaac rebekah leah',
    ],
    dan: 'GEN.14.14 abram',
    hovah: 'GEN.14.15 abram',
    gerar: ['GEN.20.1 abram', 'GEN.26.6 isaac'],
    beersheba: ['GEN.22.19 abram', 'GEN.26.23 isaac', 'GEN.28.10 jacob', 'GEN.46.1 jacob'],
    lahairoi: 'GEN.25.11 isaac',
    kadesh: 'GEN.20.1 abram',
    shur: 'GEN.20.1 abram',
  },
  ishod: {
    rameses: 'NUM.33.1 moses aaron',
    marah: 'EXO.15.25 moses',
    rephidim: ['EXO.17.1 moses', 'EXO.17.10 moses aaron'],
    sinai: ['EXO.19.20 moses', 'EXO.19.24 aaron', 'EXO.24.9 moses aaron'],
    kadesh_barnea: ['NUM.20.1 miriam', 'NUM.20.6 moses aaron'],
    aaron_mount: 'NUM.20.28 moses aaron eleazar',
    plains_moab: ['NUM.26.3 moses eleazar', 'NUM.25.7 phinehas'],
  },
  shvatim: { jericho: 'JOS.6.24 rahab' },
  melachim: {
    hebron_kings: ['2SA.2.11 david', '2SA.5.5 david'],
    jerusalem_kings: [
      '2SA.5.6 david',
      '2SA.11.3 bathsheba',
      '2SA.5.14 solomon nathan_prince',
      '1KI.14.21 rehoboam',
      '1KI.15.2 abijah',
      '1KI.15.10 asa',
      '1KI.22.42 jehoshaphat',
      '2KI.8.17 joram',
      '2KI.15.2 uzziah',
      '2KI.15.33 jotham',
      '2KI.16.2 ahaz',
      '2KI.18.2 hezekiah',
      '2KI.21.1 manasseh',
      '2KI.21.19 amon',
      '2KI.22.1 josiah',
      '2KI.23.36 jehoiakim',
      '2KI.24.8 jeconiah',
    ],
    shechem_kings: '1KI.12.1 rehoboam',
    megiddo_kings: '2KI.23.29 josiah',
    babylon: '2KI.25.27 jeconiah',
  },
  yeshua: {
    bethlehem: [
      'MAT.2.1 jesus',
      'LUK.2.4 joseph_nt',
      'LUK.2.5 mary',
      'RUT.1.22 ruth',
      'RUT.2.4 boaz',
      '1SA.16.1 jesse',
      '1SA.17.12 david',
    ],
    nazareth: ['LUK.1.26 mary', 'LUK.2.4 joseph_nt', 'MAT.2.23 jesus'],
    jerusalem_temple: ['LUK.2.41 mary joseph_nt', 'LUK.2.43 jesus'],
    jordan_baptism: 'MAT.3.13 jesus',
    capernaum: 'MAT.4.13 jesus',
    sea_galilee: 'MAT.4.18 jesus',
    mount_beatitudes: 'MAT.5.1 jesus',
    nain: 'LUK.7.11 jesus',
    caesarea_philippi: 'MAT.16.13 jesus',
    jericho: 'LUK.19.1 jesus',
    bethany: 'JHN.12.1 jesus',
    jerusalem_passion: 'MAT.26.2 jesus',
    gethsemane: 'MAT.26.36 jesus',
    golgotha: 'JHN.19.17 jesus',
    tomb: 'MAT.28.6 jesus',
  },
};
const outside = {
  hanoch_cain: 'Енох, сын Каина',
  nahor_haran: 'Нахор, сын Фарры',
  haran: 'Аран',
  ishmael: 'Измаил',
  zerah: 'Зара (Зерах)',
  izhar: 'Ицгар',
  hebron: 'Хеврон',
  uzziel: 'Узиил',
  ithamar: 'Ифамар',
  nadab: 'Надав',
  abihu: 'Авиуд',
  gershom: 'Гирсам',
  eliezer_moses: 'Елиезер',
  jerahmeel: 'Иерахмеил',
  chelubai: 'Хелувай',
  elisheba: 'Елисавета',
  eliab: 'Елиав',
  abindab: 'Аминадав',
  shammah: 'Самма',
  others_jesse: 'Другие дети Иессея',
  eliphaz_esau: 'Елифаз',
  reuel_esau: 'Рагуил',
  dinah: 'Дина',
  keturah: 'Хеттура',
  hagar: 'Агарь',
  bilhah: 'Валла',
  zilpah: 'Зелфа',
  zipporah: 'Сепфора',
  mary_mother: 'Жена Илия · служебная запись',
};
const aliases = {
  tubal: 'tubal_jp',
  lud: 'lud_shem',
  riphath: 'rippath',
  'havilah-c': 'havilah_gen10',
  uz: 'uz_aram',
};
const hash = (b) => createHash('sha256').update(b).digest('hex');
export function explorerData({ root, book, read, input, add }) {
  const raw = (path) => readFileSync(join(root, path));
  const w = 'public/karty/avraam/atlas-w13/';
  const integrity = JSON.parse(raw(w + 'integrity.json'));
  function asset(name) {
    const buffer = raw(w + name);
    assert.equal(hash(buffer), integrity[name], name);
    assert(hash(buffer).startsWith(name.split('-').at(-1).split('.')[0]));
    return buffer;
  }
  const source = 'route-1d0708dfd4909c48.json';
  const edition = asset(source);
  assert.equal(hash(edition), '1d0708dfd4909c484d614896eaa6af0e335319ebafcc3edf3362190b6903c18e');
  const bases = { w13: 'data:image/webp;base64,' + asset('all0-d77fa0b48b9ce69d.webp').toString('base64') };
  const hydro = asset('base-b072eb98a7106298.svg')
    .toString()
    .split('<g id="modern-hydrography"')[1]
    .split('</g>')[0];
  bases.rivers = [...hydro.matchAll(/<path class="artery" d="([MLZ0-9., -]+)"\/>/g)]
    .map((m) => m[1])
    .join(' ');
  assert(bases.rivers.length > 2000);
  for (const [key, path] of Object.entries({
    levant: 'karty/_engine/base-geo.svg',
    mediterranean: 'data/atlas/base/base-geo-mediterranean.svg',
    urheimat: 'data/atlas/base/base-geo-urheimat.svg',
  })) {
    const s = raw(path).toString();
    assert(s.includes('viewBox="0 0 1900 1430"'));
    assert(!/<script|<foreignObject|\son\w+=|href="(?!#)/i.test(s));
    bases[key] = s
      .replace(/^[\s\S]*?<svg[^>]*>|<\/svg>\s*$/g, '')
      .replace(/<!--[\s\S]*?-->|<text\b[\s\S]*?<\/text>|<use\b[^>]*\/>|\sfilter="[^"]*"/g, '');
  }
  const links = [];
  const maps = editions.map(([id, title, base = 'levant']) => {
    const data = id === 'avraam' ? edition : raw('karty/' + id + '/route.json');
    const r = JSON.parse(data);
    const stages = r.stages.map(({ t, r, d }) => [t, r, d?.replace(/<[^>]*>/g, '')]);
    const places = r.places
      .filter((p) => Number.isInteger(p.stage) || (Number.isFinite(p.x) && Number.isFinite(p.y)))
      .map((p) => {
        const { id: key, name, x, y, stage, type, ep1, reviewHold, kick } = p;
        assert(/^[a-zA-Z0-9_-]+$/.test(key) && (stage == null || stages[stage]));
        const point = Number.isFinite(x) && Number.isFinite(y);
        if (point) assert(x >= 0 && x <= 1900 && y >= 0 && y <= 1430, key);
        const mark = !point
          ? 'area'
          : type === 'cand'
            ? 'cand'
            : reviewHold
              ? 'hold'
              : id === 'avraam' && ['ur', 'sodom', 'bethel'].includes(key)
                ? 'debate'
                : 'open';
        return {
          id: key,
          name,
          x: point ? x : null,
          y: point ? y : null,
          stage: stage ?? -1,
          mark,
          ref: ep1,
          hint: kick,
        };
      });
    assert.equal(new Set(places.map((x) => x.id)).size, places.length);
    for (const [place, entries] of Object.entries(episodes[id] || {})) {
      assert(
        places.some((p) => p.id === place),
        id + ' ' + place,
      );
      for (const entry of [entries].flat()) {
        const [verse, ...ids] = entry.split(' ');
        const ref = add(verse);
        for (const person of ids) {
          assert(Object.hasOwn(book, person), person);
          links.push({ person, map: id, place, ref });
        }
      }
    }
    return { id, title, base, sha: hash(data), stages, places };
  });
  const primary = maps.filter((x) => ['avraam', 'ishod', 'yeshua'].includes(x.id));
  assert.deepEqual(
    primary.map((m) => m.places.filter((p) => p.x !== null).length),
    [18, 11, 15],
  );
  const dates = input.persons
    .filter((p) => Number.isFinite(p.chronology?.mt?.birthAM))
    .map((p) => [p.v1Id, p.chronology.mt.birthAM, p.chronology.mt.deathAM ?? null])
    .sort((a, b) => a[1] - b[1]);
  assert.equal(dates.length, 25);
  for (const [, year] of dates)
    assert(
      dates.filter(([, a, b]) => year >= a && year <= (b ?? a)).length <= 16,
      'Too many concurrent dates for the 3D lights',
    );
  const refs = read('meta').diagnostics.externalRefs;
  const names = { ...outside };
  const nations = [];
  function walk({ id, ru, ref, region, ident, identNote, confidence, children = [] }, parent, root) {
    const key = aliases[id] || id;
    names[key] = ru;
    nations.push({
      id: key,
      ru,
      parent,
      root: root || key,
      ref: add(ref),
      region,
      ident,
      identNote,
      confidence,
    });
    children.forEach((n) => walk(n, key, root || key));
  }
  JSON.parse(raw('data/genealogy/v2/table-of-nations.json')).branches.forEach((n) => walk(n));
  const boundary = [];
  for (const { sourceV1Id: from, targetV1Id: id, field } of refs) {
    assert(book[from] && !book[id] && names[id], id);
    let t = boundary.find((x) => x.id === id);
    if (!t) {
      t = { id, name: names[id], via: [], field };
      boundary.push(t);
    }
    t.via.push(from);
  }
  assert.equal(boundary.length, new Set(refs.map((x) => x.targetV1Id)).size);
  assert.equal(
    boundary.reduce((s, x) => s + x.via.length, 0),
    refs.length,
  );
  assert.deepEqual(boundary.find((x) => x.id === 'zerah').via.sort(), ['judah', 'tamar']);
  assert.equal(nations.length, new Set(nations.map((x) => x.id)).size);
  console.log(
    'Folio index',
    new Set(links.map((l) => l.person)).size,
    'people',
    links.length,
    'verse links',
    boundary.length,
    'outside',
    refs.length,
    'references',
    nations.length,
    'Gen 10',
    dates.length,
    'dates',
  );
  return { dates, nations, boundary, bases, maps, links };
}
