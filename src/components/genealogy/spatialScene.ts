/**
 * spatialScene.ts — canonical SVG-first scene graph & seam bridge for G09.
 *
 * Architectural rules enforced here:
 * - Zero raw v2 draft data imports; consumes ONLY runtime `Person[]`,
 *   `RuntimeGenealogyRelation[]`, and `getGospelComparison`.
 * - Every person identity is canonical runtime `v1Id` (`Person.id`), normalized
 *   from July `layout-l0.json` / `layout-l1-tribes-12.json` / `groups.json`.
 * - Honest counts & relations: zero phantom draft counts, zero invented edges.
 */

import type { Person, RuntimeGenealogyRelation, EraId, LineageFilter } from './types.ts';
import { getGospelComparison } from './gospelSequences.ts';
import type { SpatialIconId } from './spatialIcons.tsx';

export interface SpatialEraItem {
  id: string;
  roman: string;
  label: string;
  books: string;
  anchorId: string;
  eraIds: EraId[];
}

export const SPATIAL_ERAS: SpatialEraItem[] = [
  { id: 'creation', roman: 'I', label: 'Сотворение', books: 'Бытие 1–5', anchorId: 'adam', eraIds: ['creation', 'antediluvian'] },
  { id: 'flood', roman: 'II', label: 'Потоп', books: 'Бытие 6–9', anchorId: 'noah', eraIds: ['flood', 'postdiluvian'] },
  { id: 'patriarchs', roman: 'III', label: 'Патриархи', books: 'Бытие 10–50', anchorId: 'abram', eraIds: ['patriarchs'] },
  { id: 'kings', roman: 'IV', label: 'Царство', books: '1–2 Царств', anchorId: 'david', eraIds: ['kings'] },
  { id: 'exile', roman: 'V', label: 'Плен', books: 'Иеремия, Даниил', anchorId: 'solomon', eraIds: ['exile'] },
  { id: 'incarnation', roman: 'VI', label: 'Исполнение', books: 'Евангелия', anchorId: 'jesus', eraIds: ['incarnation'] },
];

export interface SpineAnchorDef {
  id: string; // canonical runtime v1Id
  label: string;
  subtitle?: string;
  ref: string;
  icon: SpatialIconId;
  x: number;
  y: number;
  w: number;
  h: number;
  messiah?: boolean;
}

export interface SpineSegmentDef {
  fromId: string;
  toId: string;
  kind: 'direct' | 'multi-gen' | 'legal-final';
  note?: string;
}

export const SPINE_SEGMENTS: SpineSegmentDef[] = [
  { fromId: 'adam', toId: 'noah', kind: 'multi-gen', note: '8 поколений' },
  { fromId: 'noah', toId: 'shem', kind: 'direct' },
  { fromId: 'shem', toId: 'abram', kind: 'multi-gen', note: '8 поколений' },
  { fromId: 'abram', toId: 'isaac', kind: 'direct' },
  { fromId: 'isaac', toId: 'jacob', kind: 'direct' },
  { fromId: 'jacob', toId: 'judah', kind: 'direct' },
  { fromId: 'judah', toId: 'david', kind: 'multi-gen', note: '9 поколений' },
  { fromId: 'david', toId: 'solomon', kind: 'direct' },
  { fromId: 'solomon', toId: 'jesus', kind: 'legal-final', note: 'по закону · Мф 1:16' },
];

export const SPINE_ANCHORS: SpineAnchorDef[] = [
  { id: 'adam', label: 'Адам', ref: 'Быт 2:19', icon: 'person', x: -102, y: 0, w: 204, h: 66 },
  { id: 'noah', label: 'Ной', ref: 'Быт 5:29', icon: 'ark', x: -102, y: 134, w: 204, h: 66 },
  { id: 'shem', label: 'Сим', ref: 'Быт 5:32', icon: 'person', x: -102, y: 268, w: 204, h: 64 },
  { id: 'abram', label: 'Авраам', ref: 'Быт 11:26', icon: 'tent', x: -102, y: 402, w: 204, h: 66 },
  { id: 'isaac', label: 'Исаак', ref: 'Быт 17:19', icon: 'ram', x: -102, y: 536, w: 204, h: 64 },
  { id: 'jacob', label: 'Иаков', subtitle: 'Израиль', ref: 'Быт 25:26', icon: 'ladder', x: -106, y: 668, w: 212, h: 78 },
  { id: 'judah', label: 'Иуда', subtitle: 'Лев от Иуды', ref: 'Быт 29:35', icon: 'lion', x: -102, y: 810, w: 204, h: 76 },
  { id: 'david', label: 'Давид', subtitle: 'Царь', ref: 'Руф 4:17', icon: 'crown', x: -102, y: 944, w: 204, h: 76 },
  { id: 'solomon', label: 'Соломон', ref: '2Цар 5:14', icon: 'temple', x: -102, y: 1080, w: 204, h: 64 },
  { id: 'jesus', label: 'Иисус Христос', subtitle: 'Мессия', ref: 'Ис 7:14 · Мф 1', icon: 'cross', x: -124, y: 1216, w: 248, h: 82, messiah: true },
];

export const UNPOPULATED_DRAFT_CLUSTERS = [
  { id: 'ishmaelites', label: 'Измаильтяне', ref: 'Быт 25' },
  { id: 'return-from-exile', label: 'Возвращение из плена', ref: 'Ездр; Неем' },
  { id: 'lords-relatives', label: 'Родственники Господа', ref: 'Традиция' },
  { id: 'disciples-apostles', label: 'Ученики и апостолы', ref: 'Мф 10' },
] as const;

export type SpatialLineTone = 'patriarch' | 'cainite' | 'matthew' | 'luke' | 'relation' | 'messianic';

export interface SpatialClusterDef {
  id: string;
  label: string;
  subtitle: string;
  anchorId: string;
  side: 'left' | 'right';
  x: number;
  y: number;
  w: number;
  h: number;
  icon: SpatialIconId;
  tone: SpatialLineTone;
  l1Kind: 'tribes-12' | 'abraham-family' | 'gospel-matthew' | 'gospel-luke' | 'cluster-branch';
  curatedV1Members: readonly string[];
}

export const SPATIAL_CLUSTER_DEFS: SpatialClusterDef[] = [
  {
    id: 'antediluvian-patriarchs',
    label: 'Допотопные патриархи',
    subtitle: 'Быт 4–5 · от Адама до Ноя',
    anchorId: 'adam',
    side: 'left',
    x: -516,
    y: -4,
    w: 236,
    h: 74,
    icon: 'scroll',
    tone: 'patriarch',
    l1Kind: 'cluster-branch',
    curatedV1Members: ['abel', 'cain', 'enoch', 'enosh', 'ham', 'japheth', 'jared', 'kenan_gen5', 'lamech_gen5', 'mahalalel', 'methuselah', 'noah', 'seth', 'shem'],
  },
  {
    id: 'nations-of-noah',
    label: 'Народы от Ноя',
    subtitle: 'Быт 10–11 · контекст расселения',
    anchorId: 'noah',
    side: 'right',
    x: 280,
    y: 130,
    w: 236,
    h: 74,
    icon: 'globe',
    tone: 'cainite',
    l1Kind: 'cluster-branch',
    curatedV1Members: ['abram', 'aram', 'arphaxad', 'asshur', 'cush', 'eber', 'mizraim', 'elam', 'gomer', 'javan', 'lud_shem', 'madai', 'magog', 'meshech', 'nahor_serug', 'nimrod', 'peleg', 'put', 'reu', 'sarah', 'serug', 'shelah', 'terah', 'tiras', 'tubal_jp'],
  },
  {
    id: 'abraham-descendants',
    label: 'Семья Авраама',
    subtitle: 'Быт 12–36 · род обетования',
    anchorId: 'abram',
    side: 'left',
    x: -516,
    y: 398,
    w: 236,
    h: 74,
    icon: 'tent',
    tone: 'patriarch',
    l1Kind: 'abraham-family',
    curatedV1Members: ['aaron', 'abijah', 'abihud_mt', 'achim_mt', 'addi', 'ahaz', 'amminadab', 'amon', 'amos_lk', 'amram', 'asa', 'asher', 'azor_mt', 'benjamin', 'boaz', 'cosam', 'dan', 'david', 'eleazar', 'eleazar_mt', 'eliakim_lk', 'eliakim_mt', 'eliezer_lk', 'eliud_mt', 'elmadam', 'er_lk', 'esau', 'esli_lk', 'gad', 'heli_lk', 'hezekiah', 'hezron', 'isaac', 'jacob', 'issachar', 'jacob_mt', 'jannai_lk', 'jeconiah', 'jehoiakim', 'joram', 'jehoshaphat', 'jesse', 'jesus', 'joanan_lk', 'jochebed', 'joda_lk', 'jonam', 'jorim', 'josech_lk', 'joseph', 'joseph_lk2', 'joseph_lk', 'joseph_nt', 'joshua_lk', 'josiah', 'jotham', 'judah', 'judah_lk', 'kohath', 'levi', 'levi_lk2', 'levi_lk', 'maath_lk', 'manasseh', 'mary', 'mattatha', 'mattathias2_lk', 'mattathias_lk', 'matthan_mt', 'matthat_lk2', 'matthat', 'melchi_lk2', 'melki_lk', 'melea', 'menna', 'miriam', 'moses', 'naggesi_lk', 'nahshon', 'naum_lk', 'naphtali', 'nathan_prince', 'neri', 'obed', 'perez', 'phinehas', 'ram', 'rehoboam', 'reuben', 'rhesa_lk', 'salmon', 'semein_lk', 'shealtiel', 'shealtiel_lk', 'simeon', 'simeon_lk', 'solomon', 'uzziah', 'zadok_mt', 'zebulun', 'zerubbabel', 'zerubbabel_lk'],
  },
  {
    id: 'esau-edom',
    label: 'Исав / Едом',
    subtitle: 'Быт 25; 36 · брат Иакова',
    anchorId: 'isaac',
    side: 'right',
    x: 280,
    y: 531,
    w: 236,
    h: 74,
    icon: 'mountain',
    tone: 'cainite',
    l1Kind: 'cluster-branch',
    curatedV1Members: ['esau'],
  },
  {
    id: 'tribes-12',
    label: '12 колен Израиля',
    subtitle: 'Радиальное раскрытие · Быт 29–49',
    anchorId: 'jacob',
    side: 'left',
    x: -516,
    y: 668,
    w: 236,
    h: 76,
    icon: 'tribes',
    tone: 'patriarch',
    l1Kind: 'tribes-12',
    curatedV1Members: ['reuben', 'simeon', 'levi', 'judah', 'dan', 'naphtali', 'gad', 'asher', 'issachar', 'zebulun', 'joseph', 'benjamin'],
  },
  {
    id: 'levites',
    label: 'Левиты',
    subtitle: 'Исх 6; Чис 3 · колено служения',
    anchorId: 'jacob',
    side: 'right',
    x: 280,
    y: 669,
    w: 236,
    h: 74,
    icon: 'menorah',
    tone: 'patriarch',
    l1Kind: 'cluster-branch',
    curatedV1Members: ['aaron', 'amram', 'eleazar', 'jochebed', 'kohath', 'levi', 'mary', 'miriam', 'moses', 'phinehas'],
  },
  {
    id: 'priests',
    label: 'Священники',
    subtitle: 'Линия Аарона и Финееса',
    anchorId: 'david',
    side: 'left',
    x: -516,
    y: 943,
    w: 236,
    h: 74,
    icon: 'temple',
    tone: 'patriarch',
    l1Kind: 'cluster-branch',
    curatedV1Members: ['aaron', 'eleazar', 'phinehas'],
  },
  {
    id: 'house-of-david',
    label: 'Дом Давида',
    subtitle: '2Цар 7 · царский завет',
    anchorId: 'david',
    side: 'right',
    x: 280,
    y: 943,
    w: 236,
    h: 74,
    icon: 'crown',
    tone: 'matthew',
    l1Kind: 'cluster-branch',
    curatedV1Members: ['abijah', 'abihud_mt', 'achim_mt', 'addi', 'ahaz', 'amon', 'amos_lk', 'asa', 'azor_mt', 'cosam', 'david', 'eleazar_mt', 'eliakim_lk', 'eliakim_mt', 'eliezer_lk', 'eliud_mt', 'elmadam', 'er_lk', 'esli_lk', 'heli_lk', 'hezekiah', 'jacob_mt', 'jannai_lk', 'jeconiah', 'jehoiakim', 'joram', 'jehoshaphat', 'jesus', 'joanan_lk', 'joda_lk', 'jonam', 'jorim', 'josech_lk', 'joseph_lk2', 'joseph_lk', 'joseph_nt', 'joshua_lk', 'josiah', 'jotham', 'judah_lk', 'levi_lk2', 'levi_lk', 'maath_lk', 'manasseh', 'mary', 'mattatha', 'mattathias2_lk', 'mattathias_lk', 'matthan_mt', 'matthat_lk2', 'matthat', 'melchi_lk2', 'melki_lk', 'melea', 'menna', 'naggesi_lk', 'naum_lk', 'nathan_prince', 'neri', 'rehoboam', 'rhesa_lk', 'semein_lk', 'shealtiel', 'shealtiel_lk', 'simeon_lk', 'solomon', 'uzziah', 'zadok_mt', 'zerubbabel', 'zerubbabel_lk'],
  },
  {
    id: 'matthew-1',
    label: 'Матфей 1',
    subtitle: 'Царская линия Иисуса Христа',
    anchorId: 'jesus',
    side: 'left',
    x: -516,
    y: 1219,
    w: 236,
    h: 76,
    icon: 'book',
    tone: 'matthew',
    l1Kind: 'gospel-matthew',
    curatedV1Members: ['abijah', 'abihud_mt', 'abram', 'achim_mt', 'ahaz', 'amminadab', 'amon', 'asa', 'azor_mt', 'boaz', 'david', 'eleazar_mt', 'eliakim_mt', 'eliud_mt', 'hezekiah', 'hezron', 'isaac', 'jacob', 'jacob_mt', 'jeconiah', 'jehoiakim', 'joram', 'jehoshaphat', 'jesse', 'jesus', 'joseph_nt', 'josiah', 'jotham', 'judah', 'manasseh', 'matthan_mt', 'nahshon', 'obed', 'perez', 'ram', 'rehoboam', 'salmon', 'shealtiel', 'solomon', 'uzziah', 'zadok_mt', 'zerubbabel'],
  },
  {
    id: 'luke-3',
    label: 'Лука 3',
    subtitle: 'Восходящая линия до Адама',
    anchorId: 'jesus',
    side: 'right',
    x: 280,
    y: 1219,
    w: 236,
    h: 76,
    icon: 'scroll',
    tone: 'luke',
    l1Kind: 'gospel-luke',
    curatedV1Members: ['abram', 'adam', 'addi', 'amminadab', 'amos_lk', 'arphaxad', 'boaz', 'cainan_2', 'cosam', 'david', 'eber', 'eliakim_lk', 'eliezer_lk', 'elmadam', 'enoch', 'enosh', 'er_lk', 'esli_lk', 'heli_lk', 'hezron', 'isaac', 'jacob', 'jannai_lk', 'jared', 'jesse', 'jesus', 'joanan_lk', 'joda_lk', 'jonam', 'jorim', 'josech_lk', 'joseph_lk2', 'joseph_lk', 'joseph_nt', 'joshua_lk', 'judah', 'judah_lk', 'kenan_gen5', 'lamech_gen5', 'levi_lk2', 'levi_lk', 'maath_lk', 'mahalalel', 'mattatha', 'mattathias2_lk', 'mattathias_lk', 'matthat_lk2', 'matthat', 'melchi_lk2', 'melki_lk', 'melea', 'menna', 'methuselah', 'naggesi_lk', 'nahor_serug', 'nahshon', 'naum_lk', 'nathan_prince', 'neri', 'noah', 'obed', 'peleg', 'perez', 'ram', 'reu', 'rhesa_lk', 'salmon', 'semein_lk', 'serug', 'seth', 'shealtiel_lk', 'shelah', 'shem', 'simeon_lk', 'terah', 'zerubbabel_lk'],
  },
];

export interface ResolvedSpatialCluster extends SpatialClusterDef {
  members: Person[];
  admittedCount: number;
}

export interface SpatialSceneData {
  anchors: Array<SpineAnchorDef & { person: Person | null }>;
  clusters: ResolvedSpatialCluster[];
  segments: SpineSegmentDef[];
  outsidePersons: Person[];
  clusteredIds: Set<string>;
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
}

export type SpatialStageMode = 'desktop' | 'portrait' | 'landscape';

export interface SpatialFanSlice {
  shown: Person[];
  remainingCount: number;
  totalAdmitted: number;
}

export function getClusterFanMembers(
  cluster: ResolvedSpatialCluster,
  anchorId: string,
  maxShown = 4,
): SpatialFanSlice {
  const candidates = cluster.members.filter(m => m.id !== anchorId);
  const pool = candidates.length > 0 ? candidates : cluster.members;
  const shown = pool.slice(0, maxShown);
  const remainingCount = Math.max(0, cluster.admittedCount - shown.length);
  return {
    shown,
    remainingCount,
    totalAdmitted: cluster.admittedCount,
  };
}

export function resolveSpatialScene(
  persons: readonly Person[],
  filter: LineageFilter = 'all',
  stageModeOrCompact: SpatialStageMode | boolean = 'desktop',
): SpatialSceneData {
  const stageMode: SpatialStageMode =
    typeof stageModeOrCompact === 'boolean'
      ? stageModeOrCompact
        ? 'portrait'
        : 'desktop'
      : stageModeOrCompact;

  const byId = new Map(persons.map(p => [p.id, p]));
  const matchesFilter = (p: Person) =>
    filter === 'all' || (filter === 'messianic' ? p.lineage.startsWith('messianic') : p.lineage === filter);

  const clusteredIds = new Set<string>();
  const baseClusters: ResolvedSpatialCluster[] = SPATIAL_CLUSTER_DEFS.map(def => {
    const members: Person[] = [];
    for (const id of def.curatedV1Members) {
      const p = byId.get(id);
      if (!p) continue;
      clusteredIds.add(p.id);
      if (matchesFilter(p)) members.push(p);
    }
    return {
      ...def,
      members,
      admittedCount: members.length,
    };
  });

  const outsidePersons = persons.filter(p => !clusteredIds.has(p.id) && matchesFilter(p));

  if (stageMode === 'desktop') {
    const anchors = SPINE_ANCHORS.map(def => ({
      ...def,
      person: byId.get(def.id) ?? null,
    }));
    return {
      anchors,
      clusters: baseClusters,
      segments: SPINE_SEGMENTS,
      outsidePersons,
      clusteredIds,
      bounds: { minX: -720, minY: -92, maxX: 720, maxY: 1404 },
    };
  }

  if (stageMode === 'landscape') {
    // Dedicated horizontal short-landscape L0 timeline (wide & shallow viewport, >= 54px cards)
    let cursorX = 0;
    const anchors: Array<SpineAnchorDef & { person: Person | null }> = [];
    const clusters: ResolvedSpatialCluster[] = [];

    for (const def of SPINE_ANCHORS) {
      const aw = def.messiah ? 210 : 186;
      const ah = def.messiah ? 64 : def.subtitle ? 62 : 54;
      const ay = def.messiah ? 10 : def.subtitle ? 11 : 14;
      anchors.push({
        ...def,
        x: cursorX,
        y: ay,
        w: aw,
        h: ah,
        person: byId.get(def.id) ?? null,
      });

      const attached = baseClusters.filter(c => c.anchorId === def.id);
      attached.forEach((cluster, idx) => {
        clusters.push({
          ...cluster,
          x: cursorX - 3,
          y: 92 + idx * 66,
          w: 192,
          h: 52,
        });
      });

      const gap = def.id === 'solomon' ? 168 : 88;
      cursorX += aw + gap;
    }

    return {
      anchors,
      clusters,
      segments: SPINE_SEGMENTS,
      outsidePersons,
      clusteredIds,
      bounds: { minX: -24, minY: -14, maxX: cursorX - 40, maxY: 226 },
    };
  }

  // Independent compact vertical layout for narrow portrait viewports (readable >= 58px cards)
  let cursorY = 0;
  const anchors: Array<SpineAnchorDef & { person: Person | null }> = [];
  const clusters: ResolvedSpatialCluster[] = [];

  for (const def of SPINE_ANCHORS) {
    const ah = def.messiah ? 72 : def.subtitle ? 68 : 58;
    const aw = 286;
    anchors.push({
      ...def,
      x: -146,
      y: cursorY,
      w: aw,
      h: ah,
      person: byId.get(def.id) ?? null,
    });
    cursorY += ah + 16;

    const attached = baseClusters.filter(c => c.anchorId === def.id);
    for (const cluster of attached) {
      const ch = 56;
      const cw = 250;
      clusters.push({
        ...cluster,
        x: -110,
        y: cursorY,
        w: cw,
        h: ch,
      });
      cursorY += ch + 14;
    }
    if (def.id === 'solomon') {
      cursorY += 28;
    } else {
      cursorY += 12;
    }
  }

  return {
    anchors,
    clusters,
    segments: SPINE_SEGMENTS,
    outsidePersons,
    clusteredIds,
    bounds: { minX: -162, minY: -20, maxX: 156, maxY: Math.max(cursorY + 30, 560) },
  };
}

// ── L1: Jacob's 12 Sons (REF06 Radial Composition) ──

export interface TribeNode {
  order: number;
  id: string;
  person: Person;
  icon: SpatialIconId;
  ref: string;
  scriptureMother: string;
  motherRelation: RuntimeGenealogyRelation | null;
  messianic: boolean;
  priestly: boolean;
  angle: number;
  cx: number;
  cy: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

const TRIBES_SPEC: ReadonlyArray<{
  id: string;
  order: number;
  ref: string;
  scriptureMother: string;
  icon: SpatialIconId;
  messianic?: boolean;
  priestly?: boolean;
}> = [
  { id: 'reuben', order: 1, ref: 'Быт 29:32', scriptureMother: 'Лия', icon: 'tribe-reuben' },
  { id: 'simeon', order: 2, ref: 'Быт 29:33', scriptureMother: 'Лия', icon: 'tribe-simeon' },
  { id: 'levi', order: 3, ref: 'Быт 29:34', scriptureMother: 'Лия', icon: 'tribe-levi', priestly: true },
  { id: 'judah', order: 4, ref: 'Быт 29:35', scriptureMother: 'Лия', icon: 'tribe-judah', messianic: true },
  { id: 'dan', order: 5, ref: 'Быт 30:6', scriptureMother: 'Валла', icon: 'tribe-dan' },
  { id: 'naphtali', order: 6, ref: 'Быт 30:8', scriptureMother: 'Валла', icon: 'tribe-naphtali' },
  { id: 'gad', order: 7, ref: 'Быт 30:11', scriptureMother: 'Зелфа', icon: 'tribe-gad' },
  { id: 'asher', order: 8, ref: 'Быт 30:13', scriptureMother: 'Зелфа', icon: 'tribe-asher' },
  { id: 'issachar', order: 9, ref: 'Быт 30:18', scriptureMother: 'Лия', icon: 'tribe-issachar' },
  { id: 'zebulun', order: 10, ref: 'Быт 30:20', scriptureMother: 'Лия', icon: 'tribe-zebulun' },
  { id: 'joseph', order: 11, ref: 'Быт 30:24', scriptureMother: 'Рахиль', icon: 'tribe-joseph' },
  { id: 'benjamin', order: 12, ref: 'Быт 35:18', scriptureMother: 'Рахиль', icon: 'tribe-benjamin' },
];

export interface Tribes12Scene {
  jacob: Person;
  jacobCenter: { cx: number; cy: number; r: number };
  sons: TribeNode[];
  priestlyChain: Person[];
  messianicPreview: Person[];
}

export function buildTribes12Scene(
  persons: readonly Person[],
  relations: readonly RuntimeGenealogyRelation[],
  compactLayout = false,
): Tribes12Scene | null {
  const byId = new Map(persons.map(p => [p.id, p]));
  const jacob = byId.get('jacob');
  if (!jacob) return null;

  const jacobCenter = compactLayout
    ? { cx: 0, cy: -395, r: 74 }
    : { cx: 0, cy: 0, r: 102 };

  const radiusX = 368;
  const radiusY = 340;
  const nodeW = compactLayout ? 170 : 168;
  const nodeH = compactLayout ? 70 : 68;

  const sons: TribeNode[] = [];
  for (let i = 0; i < TRIBES_SPEC.length; i++) {
    const spec = TRIBES_SPEC[i];
    const person = byId.get(spec.id);
    if (!person) continue;

    let cx: number;
    let cy: number;
    let angle: number;
    if (compactLayout) {
      const col = i < 6 ? 0 : 1;
      const row = i % 6;
      const x = col === 0 ? -184 : 14;
      const y = -295 + row * 84;
      cx = x + nodeW / 2;
      cy = y + nodeH / 2;
      angle = Math.atan2(cy - jacobCenter.cy, cx - jacobCenter.cx);
    } else {
      angle = -Math.PI / 2 + (i / 12) * Math.PI * 2;
      cx = Math.cos(angle) * radiusX;
      cy = Math.sin(angle) * radiusY;
    }

    const motherRelation =
      relations.find(r => r.kind === 'parent' && r.role === 'mother' && r.to === person.id) ?? null;

    sons.push({
      order: spec.order,
      id: person.id,
      person,
      icon: spec.icon,
      ref: spec.ref,
      scriptureMother: spec.scriptureMother,
      motherRelation,
      messianic: Boolean(spec.messianic),
      priestly: Boolean(spec.priestly),
      angle,
      cx,
      cy,
      x: cx - nodeW / 2,
      y: cy - nodeH / 2,
      w: nodeW,
      h: nodeH,
    });
  }

  const priestlyChain = ['levi', 'kohath', 'amram', 'aaron', 'moses', 'eleazar', 'phinehas']
    .map(id => byId.get(id))
    .filter((p): p is Person => Boolean(p));

  const messianicPreview = ['judah', 'perez', 'hezron', 'ram', 'amminadab', 'nahshon', 'david', 'jesus']
    .map(id => byId.get(id))
    .filter((p): p is Person => Boolean(p));

  return { jacob, jacobCenter, sons, priestlyChain, messianicPreview };
}

// ── L1: Abraham's Family (REF09 Paired Generational Composition) ──

export interface FamilyPlacement {
  person: Person;
  x: number;
  y: number;
  w: number;
  h: number;
  tier: number;
  icon: SpatialIconId;
  note?: string;
}

export interface AbrahamFamilyScene {
  placements: FamilyPlacement[];
  spousePairs: Array<{ from: FamilyPlacement; to: FamilyPlacement; relation: RuntimeGenealogyRelation | null }>;
  parentEdges: Array<{ from: FamilyPlacement; to: FamilyPlacement; role: 'father' | 'mother'; relation: RuntimeGenealogyRelation | null }>;
  pendingNotes: string[];
  compactLayout: boolean;
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
}

export function buildAbrahamFamilyScene(
  persons: readonly Person[],
  relations: readonly RuntimeGenealogyRelation[],
  compactLayout = false,
): AbrahamFamilyScene {
  const byId = new Map(persons.map(p => [p.id, p]));
  const coords: Array<{ id: string; x: number; y: number; tier: number; icon: SpatialIconId; note?: string }> = compactLayout
    ? [
        { id: 'abram', x: -182, y: 0, tier: 0, icon: 'tent', note: 'Отец верующих' },
        { id: 'sarah', x: 10, y: 0, tier: 0, icon: 'person', note: 'Жена Авраама' },
        { id: 'bethuel', x: 10, y: 112, tier: 1, icon: 'person', note: 'Отец Ревекки' },
        { id: 'isaac', x: -182, y: 224, tier: 2, icon: 'ram', note: 'Сын обетования' },
        { id: 'rebekah', x: 10, y: 224, tier: 2, icon: 'person', note: 'Жена Исаака' },
        { id: 'jacob', x: -182, y: 336, tier: 3, icon: 'ladder', note: 'Израиль · 12 колен' },
        { id: 'esau', x: 10, y: 336, tier: 3, icon: 'mountain', note: 'Брат Иакова · Едом' },
        { id: 'leah', x: -182, y: 448, tier: 4, icon: 'person', note: 'Жена Иакова' },
        { id: 'rachel', x: 10, y: 448, tier: 4, icon: 'person', note: 'Жена Иакова' },
        { id: 'judah', x: -182, y: 560, tier: 5, icon: 'lion', note: 'Лия · Мессианская' },
        { id: 'levi', x: 10, y: 560, tier: 5, icon: 'temple', note: 'Лия · Священство' },
        { id: 'joseph', x: -182, y: 666, tier: 6, icon: 'tribe-joseph', note: 'Через Рахиль' },
        { id: 'benjamin', x: 10, y: 666, tier: 6, icon: 'tribe-benjamin', note: 'Через Рахиль' },
      ]
    : [
        { id: 'abram', x: -210, y: 0, tier: 0, icon: 'tent', note: 'Отец верующих' },
        { id: 'sarah', x: 30, y: 0, tier: 0, icon: 'person', note: 'Жена Авраама' },
        { id: 'isaac', x: -120, y: 156, tier: 1, icon: 'ram', note: 'Сын обетования' },
        { id: 'rebekah', x: 110, y: 156, tier: 1, icon: 'person', note: 'Жена Исаака' },
        { id: 'bethuel', x: 340, y: 156, tier: 1, icon: 'person', note: 'Отец Ревекки' },
        { id: 'jacob', x: -160, y: 312, tier: 2, icon: 'ladder', note: 'Израиль · 12 колен' },
        { id: 'esau', x: 150, y: 312, tier: 2, icon: 'mountain', note: 'Брат Иакова · Едом' },
        { id: 'leah', x: -400, y: 468, tier: 3, icon: 'person', note: 'Жена Иакова' },
        { id: 'rachel', x: -140, y: 468, tier: 3, icon: 'person', note: 'Жена Иакова' },
        { id: 'judah', x: -410, y: 618, tier: 4, icon: 'lion', note: 'Через Лию · Мессианская' },
        { id: 'levi', x: -200, y: 618, tier: 4, icon: 'temple', note: 'Через Лию · Священство' },
        { id: 'joseph', x: 10, y: 618, tier: 4, icon: 'tribe-joseph', note: 'Через Рахиль' },
        { id: 'benjamin', x: 220, y: 618, tier: 4, icon: 'tribe-benjamin', note: 'Через Рахиль' },
      ];

  const cardW = compactLayout ? 172 : 190;
  const cardH = 86;
  const placements: FamilyPlacement[] = [];
  const placedById = new Map<string, FamilyPlacement>();
  for (const c of coords) {
    const person = byId.get(c.id);
    if (!person) continue;
    const item: FamilyPlacement = { person, x: c.x, y: c.y, w: cardW, h: cardH, tier: c.tier, icon: c.icon, note: c.note };
    placements.push(item);
    placedById.set(c.id, item);
  }

  const spousePairs: AbrahamFamilyScene['spousePairs'] = [];
  const seenSpouse = new Set<string>();
  for (const r of relations) {
    if (r.kind !== 'spouse') continue;
    const a = placedById.get(r.from);
    const b = placedById.get(r.to);
    if (!a || !b) continue;
    const key = [a.person.id, b.person.id].sort().join(':');
    if (seenSpouse.has(key)) continue;
    seenSpouse.add(key);
    spousePairs.push({ from: a, to: b, relation: r });
  }

  const parentEdges: AbrahamFamilyScene['parentEdges'] = [];
  for (const p of placements) {
    for (const role of ['father', 'mother'] as const) {
      const parentId = p.person[role];
      if (!parentId) continue;
      const parent = placedById.get(parentId);
      if (!parent) continue;
      const rel = relations.find(r => r.kind === 'parent' && r.from === parentId && r.to === p.person.id && r.role === role) ?? null;
      parentEdges.push({ from: parent, to: p, role, relation: rel });
    }
  }

  return {
    placements,
    spousePairs,
    parentEdges,
    pendingNotes: [
      'Агарь, Измаил, Валла, Зелфа и Дина (упомянуты в реф. №09) пока отсутствуют в сертифицированном срезе 154 персон и здесь не домысливаются.',
    ],
    compactLayout,
    bounds: compactLayout
      ? { minX: -196, minY: -22, maxX: 196, maxY: 820 }
      : { minX: -460, minY: -60, maxX: 560, maxY: 752 },
  };
}

// ── L1: Generic / Gospel Cluster Scene ──

export interface ClusterBranchScene {
  cluster: ResolvedSpatialCluster;
  mode: 'gospel' | 'grid';
  cards: Array<{ person: Person; x: number; y: number; w: number; h: number; order: number; ref?: string }>;
  edges: Array<{ fromId: string; toId: string; role: 'father' | 'mother' }>;
}

export function buildClusterBranchScene(
  cluster: ResolvedSpatialCluster,
  persons: readonly Person[],
): ClusterBranchScene {
  if (cluster.l1Kind === 'gospel-matthew' || cluster.l1Kind === 'gospel-luke') {
    const seqId = cluster.l1Kind === 'gospel-matthew' ? 'matthew' : 'luke';
    const comparison = getGospelComparison([...persons], 'full');
    const line = comparison.lines.find(l => l.id === seqId);
    const byId = new Map(persons.map(p => [p.id, p]));
    const entries = line?.entries ?? [];
    const cols = entries.length > 48 ? 4 : 3;
    const colW = 220;
    const rowH = 88;
    const perCol = Math.ceil(entries.length / cols);
    const cards = entries.flatMap((entry, idx) => {
      const person = byId.get(entry.personId);
      if (!person) return [];
      const col = Math.floor(idx / perCol);
      const row = idx % perCol;
      return [{
        person,
        x: (col - (cols - 1) / 2) * (colW + 26) - colW / 2,
        y: row * rowH,
        w: colW,
        h: 66,
        order: idx + 1,
        ref: entry.ref ?? person.ref,
      }];
    });
    const edges = cards.slice(0, -1).map((c, idx) => ({
      fromId: c.person.id,
      toId: cards[idx + 1].person.id,
      role: 'father' as const,
    }));
    return { cluster, mode: 'gospel', cards, edges };
  }

  // Topological / chronological tiering within cluster
  const members = [...cluster.members];
  const memberSet = new Set(members.map(m => m.id));
  const depth = new Map<string, number>();
  const byId = new Map(members.map(m => [m.id, m]));
  const getDepth = (id: string, stack = new Set<string>()): number => {
    if (depth.has(id)) return depth.get(id)!;
    if (stack.has(id)) return 0;
    stack.add(id);
    const p = byId.get(id);
    if (!p) return 0;
    const parentDepths = [p.father, p.mother]
      .filter((pid): pid is string => Boolean(pid && memberSet.has(pid)))
      .map(pid => getDepth(pid, stack) + 1);
    const d = parentDepths.length ? Math.max(...parentDepths) : 0;
    depth.set(id, d);
    return d;
  };
  for (const m of members) getDepth(m.id);

  const byTier = new Map<number, Person[]>();
  for (const m of members) {
    const d = depth.get(m.id) ?? 0;
    byTier.set(d, [...(byTier.get(d) ?? []), m]);
  }

  const maxPerRow = 5;
  const cardW = 186;
  const cardH = 72;
  const gapX = 24;
  const gapY = 40;
  let currentY = 0;
  const cards: ClusterBranchScene['cards'] = [];
  const tiers = [...byTier.keys()].sort((a, b) => a - b);
  let order = 1;
  for (const tier of tiers) {
    const rowMembers = byTier.get(tier) ?? [];
    for (let start = 0; start < rowMembers.length; start += maxPerRow) {
      const slice = rowMembers.slice(start, start + maxPerRow);
      const totalW = slice.length * cardW + (slice.length - 1) * gapX;
      slice.forEach((person, idx) => {
        cards.push({
          person,
          x: -totalW / 2 + idx * (cardW + gapX),
          y: currentY,
          w: cardW,
          h: cardH,
          order: order++,
          ref: person.ref,
        });
      });
      currentY += cardH + gapY;
    }
  }

  const edges: ClusterBranchScene['edges'] = [];
  for (const m of members) {
    if (m.father && memberSet.has(m.father)) edges.push({ fromId: m.father, toId: m.id, role: 'father' });
    if (m.mother && memberSet.has(m.mother)) edges.push({ fromId: m.mother, toId: m.id, role: 'mother' });
  }

  return { cluster, mode: 'grid', cards, edges };
}

// ── Spatial Navigation State Machine (L0 → L1 → L2 → Back) ──

export interface SpatialCamera {
  x: number;
  y: number;
  zoom: number;
}

export interface SpatialNavSnapshot {
  level: 'l0' | 'l1';
  clusterId: string | null;
  activePersonId: string | null;
  camera: SpatialCamera;
}

export interface SpatialNavState {
  level: 'l0' | 'l1' | 'l2';
  clusterId: string | null;
  activePersonId: string | null;
  history: SpatialNavSnapshot[];
}

export function createInitialSpatialState(): SpatialNavState {
  return { level: 'l0', clusterId: null, activePersonId: null, history: [] };
}

export function pushClusterNav(state: SpatialNavState, clusterId: string, currentCamera: SpatialCamera): SpatialNavState {
  const prevLevel: 'l0' | 'l1' = state.level === 'l2' ? (state.clusterId ? 'l1' : 'l0') : state.level;
  return {
    level: 'l1',
    clusterId,
    activePersonId: null,
    history: [
      ...state.history,
      {
        level: prevLevel,
        clusterId: state.clusterId,
        activePersonId: state.activePersonId,
        camera: currentCamera,
      },
    ],
  };
}

export function pushPersonNav(state: SpatialNavState, personId: string, currentCamera: SpatialCamera): SpatialNavState {
  const prevLevel: 'l0' | 'l1' = state.clusterId ? 'l1' : 'l0';
  return {
    level: 'l2',
    clusterId: state.clusterId,
    activePersonId: personId,
    history: [
      ...state.history,
      {
        level: prevLevel,
        clusterId: state.clusterId,
        activePersonId: state.activePersonId,
        camera: currentCamera,
      },
    ],
  };
}

export function popSpatialBack(state: SpatialNavState): { next: SpatialNavState; restoredCamera: SpatialCamera | null } {
  if (!state.history.length) {
    return { next: createInitialSpatialState(), restoredCamera: null };
  }
  const prev = state.history[state.history.length - 1];
  return {
    next: {
      level: prev.level,
      clusterId: prev.clusterId,
      activePersonId: prev.activePersonId,
      history: state.history.slice(0, -1),
    },
    restoredCamera: prev.camera,
  };
}
