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

export const L0_FAN_METRICS = {
  leafW: 136,
  leafH: 62,
  pitch: 67,
  gap: 12,
} as const;

export const SPATIAL_L0_ERA_BANDS: ReadonlyArray<{
  id: string;
  label: string;
  y: number;
}> = [
  { id: 'patriarchs', label: 'III · ПАТРИАРХИ', y: 318 },
  { id: 'kings', label: 'IV–V · ЦАРСТВО', y: 794 },
  { id: 'incarnation', label: 'VI · ЕВАНГЕЛИЯ', y: 1036 },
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
  { id: 'adam', label: 'Адам', ref: 'Быт 2:19', icon: 'person', x: -104, y: 0, w: 208, h: 64 },
  { id: 'noah', label: 'Ной', ref: 'Быт 5:29', icon: 'ark', x: -104, y: 114, w: 208, h: 64 },
  { id: 'shem', label: 'Сим', ref: 'Быт 5:32', icon: 'person', x: -104, y: 228, w: 208, h: 62 },
  { id: 'abram', label: 'Авраам', ref: 'Быт 11:26', icon: 'tent', x: -104, y: 344, w: 208, h: 64 },
  { id: 'isaac', label: 'Исаак', ref: 'Быт 17:19', icon: 'ram', x: -104, y: 460, w: 208, h: 62 },
  { id: 'jacob', label: 'Иаков', subtitle: 'Израиль', ref: 'Быт 25:26', icon: 'ladder', x: -108, y: 576, w: 216, h: 70 },
  { id: 'judah', label: 'Иуда', subtitle: 'Лев от Иуды', ref: 'Быт 29:35', icon: 'lion', x: -104, y: 698, w: 208, h: 68 },
  { id: 'david', label: 'Давид', subtitle: 'Царь', ref: 'Руф 4:17', icon: 'crown', x: -104, y: 820, w: 208, h: 70 },
  { id: 'solomon', label: 'Соломон', ref: '2Цар 5:14', icon: 'temple', x: -104, y: 942, w: 208, h: 62 },
  { id: 'jesus', label: 'Иисус Христос', subtitle: 'Мессия', ref: 'Ис 7:14 · Мф 1', icon: 'cross', x: -122, y: 1068, w: 244, h: 80, messiah: true },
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
  fanPreviewIds?: readonly string[];
}

export const SPATIAL_CLUSTER_DEFS: SpatialClusterDef[] = [
  {
    id: 'antediluvian-patriarchs',
    label: 'Допотопные патриархи',
    subtitle: 'Быт 4–5 · от Адама до Ноя',
    anchorId: 'adam',
    side: 'left',
    x: -434,
    y: -1,
    w: 220,
    h: 66,
    icon: 'scroll',
    tone: 'patriarch',
    l1Kind: 'cluster-branch',
    curatedV1Members: ['abel', 'cain', 'enoch', 'enosh', 'ham', 'japheth', 'jared', 'kenan_gen5', 'lamech_gen5', 'mahalalel', 'methuselah', 'noah', 'seth', 'shem'],
    fanPreviewIds: ['abel', 'cain'],
  },
  {
    id: 'nations-of-noah',
    label: 'Народы от Ноя',
    subtitle: 'Быт 10–11 · контекст расселения',
    anchorId: 'noah',
    side: 'right',
    x: 214,
    y: 113,
    w: 220,
    h: 66,
    icon: 'globe',
    tone: 'cainite',
    l1Kind: 'cluster-branch',
    curatedV1Members: ['abram', 'aram', 'arphaxad', 'asshur', 'cush', 'eber', 'mizraim', 'elam', 'gomer', 'javan', 'lud_shem', 'madai', 'magog', 'meshech', 'nahor_haran', 'nahor_serug', 'nimrod', 'peleg', 'put', 'reu', 'sarah', 'serug', 'shelah', 'terah', 'tiras', 'tubal_jp'],
    fanPreviewIds: ['nimrod', 'eber'],
  },
  {
    id: 'abraham-descendants',
    label: 'Семья Авраама',
    subtitle: 'Быт 12–36 · род обетования',
    anchorId: 'abram',
    side: 'left',
    x: -434,
    y: 343,
    w: 220,
    h: 66,
    icon: 'tent',
    tone: 'patriarch',
    l1Kind: 'abraham-family',
    curatedV1Members: ['aaron', 'abijah', 'abihud_mt', 'achim_mt', 'addi', 'ahaz', 'amminadab', 'amon', 'amos_lk', 'amram', 'asa', 'asher', 'azor_mt', 'benjamin', 'boaz', 'cosam', 'dan', 'david', 'eleazar', 'eleazar_mt', 'eliakim_lk', 'eliakim_mt', 'eliezer_lk', 'eliud_mt', 'elmadam', 'er_lk', 'esau', 'esli_lk', 'gad', 'heli_lk', 'hezekiah', 'hezron', 'isaac', 'jacob', 'issachar', 'jacob_mt', 'jannai_lk', 'jeconiah', 'jehoiakim', 'joram', 'jehoshaphat', 'jesse', 'jesus', 'joanan_lk', 'jochebed', 'joda_lk', 'jonam', 'jorim', 'josech_lk', 'joseph', 'joseph_lk2', 'joseph_lk', 'joseph_nt', 'joshua_lk', 'josiah', 'jotham', 'judah', 'judah_lk', 'kohath', 'levi', 'levi_lk2', 'levi_lk', 'maath_lk', 'manasseh', 'mary', 'mattatha', 'mattathias2_lk', 'mattathias_lk', 'matthan_mt', 'matthat_lk2', 'matthat', 'melchi_lk2', 'melki_lk', 'melea', 'menna', 'miriam', 'moses', 'naggesi_lk', 'nahshon', 'naum_lk', 'naphtali', 'nathan_prince', 'neri', 'obed', 'perez', 'phinehas', 'ram', 'rehoboam', 'reuben', 'rhesa_lk', 'salmon', 'semein_lk', 'shealtiel', 'shealtiel_lk', 'simeon', 'simeon_lk', 'solomon', 'uzziah', 'zadok_mt', 'zebulun', 'zerubbabel', 'zerubbabel_lk'],
    fanPreviewIds: ['isaac', 'jacob'],
  },
  {
    id: 'esau-edom',
    label: 'Исав / Едом',
    subtitle: 'Быт 25; 36 · брат Иакова',
    anchorId: 'isaac',
    side: 'right',
    x: 214,
    y: 442,
    w: 220,
    h: 66,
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
    x: -434,
    y: 578,
    w: 220,
    h: 66,
    icon: 'tribes',
    tone: 'patriarch',
    l1Kind: 'tribes-12',
    curatedV1Members: ['reuben', 'simeon', 'levi', 'judah', 'dan', 'naphtali', 'gad', 'asher', 'issachar', 'zebulun', 'joseph', 'benjamin'],
    fanPreviewIds: ['reuben', 'simeon'],
  },
  {
    id: 'levites',
    label: 'Левиты',
    subtitle: 'Исх 6; Чис 3 · колено служения',
    anchorId: 'jacob',
    side: 'right',
    x: 214,
    y: 578,
    w: 220,
    h: 66,
    icon: 'menorah',
    tone: 'patriarch',
    l1Kind: 'cluster-branch',
    curatedV1Members: ['aaron', 'amram', 'eleazar', 'jochebed', 'kohath', 'levi', 'mary', 'miriam', 'moses', 'phinehas'],
    fanPreviewIds: ['moses', 'aaron'],
  },
  {
    id: 'priests',
    label: 'Священники',
    subtitle: 'Линия Аарона и Финееса',
    anchorId: 'david',
    side: 'left',
    x: -434,
    y: 822,
    w: 220,
    h: 66,
    icon: 'temple',
    tone: 'patriarch',
    l1Kind: 'cluster-branch',
    curatedV1Members: ['aaron', 'eleazar', 'phinehas'],
    fanPreviewIds: ['eleazar', 'phinehas'],
  },
  {
    id: 'house-of-david',
    label: 'Дом Давида',
    subtitle: '2Цар 7 · царский завет',
    anchorId: 'david',
    side: 'right',
    x: 214,
    y: 822,
    w: 220,
    h: 66,
    icon: 'crown',
    tone: 'matthew',
    l1Kind: 'cluster-branch',
    curatedV1Members: ['abijah', 'abihud_mt', 'achim_mt', 'addi', 'ahaz', 'amon', 'amos_lk', 'asa', 'azor_mt', 'cosam', 'david', 'eleazar_mt', 'eliakim_lk', 'eliakim_mt', 'eliezer_lk', 'eliud_mt', 'elmadam', 'er_lk', 'esli_lk', 'heli_lk', 'hezekiah', 'jacob_mt', 'jannai_lk', 'jeconiah', 'jehoiakim', 'joram', 'jehoshaphat', 'jesus', 'joanan_lk', 'joda_lk', 'jonam', 'jorim', 'josech_lk', 'joseph_lk2', 'joseph_lk', 'joseph_nt', 'joshua_lk', 'josiah', 'jotham', 'judah_lk', 'levi_lk2', 'levi_lk', 'maath_lk', 'manasseh', 'mary', 'mattatha', 'mattathias2_lk', 'mattathias_lk', 'matthan_mt', 'matthat_lk2', 'matthat', 'melchi_lk2', 'melki_lk', 'melea', 'menna', 'naggesi_lk', 'naum_lk', 'nathan_prince', 'neri', 'rehoboam', 'rhesa_lk', 'semein_lk', 'shealtiel', 'shealtiel_lk', 'simeon_lk', 'solomon', 'uzziah', 'zadok_mt', 'zerubbabel', 'zerubbabel_lk'],
    fanPreviewIds: ['solomon', 'hezekiah'],
  },
  {
    id: 'matthew-1',
    label: 'Матфей 1',
    subtitle: 'Царская линия Иисуса Христа',
    anchorId: 'jesus',
    side: 'left',
    x: -434,
    y: 1074,
    w: 220,
    h: 68,
    icon: 'book',
    tone: 'matthew',
    l1Kind: 'gospel-matthew',
    curatedV1Members: ['abijah', 'abihud_mt', 'abram', 'achim_mt', 'ahaz', 'amminadab', 'amon', 'asa', 'azor_mt', 'boaz', 'david', 'eleazar_mt', 'eliakim_mt', 'eliud_mt', 'hezekiah', 'hezron', 'isaac', 'jacob', 'jacob_mt', 'jeconiah', 'jehoiakim', 'joram', 'jehoshaphat', 'jesse', 'jesus', 'joseph_nt', 'josiah', 'jotham', 'judah', 'manasseh', 'matthan_mt', 'nahshon', 'obed', 'perez', 'ram', 'rehoboam', 'salmon', 'shealtiel', 'solomon', 'uzziah', 'zadok_mt', 'zerubbabel'],
    fanPreviewIds: ['joseph_nt', 'jacob_mt'],
  },
  {
    id: 'luke-3',
    label: 'Лука 3',
    subtitle: 'Восходящая линия до Адама',
    anchorId: 'jesus',
    side: 'right',
    x: 214,
    y: 1074,
    w: 220,
    h: 68,
    icon: 'scroll',
    tone: 'luke',
    l1Kind: 'gospel-luke',
    curatedV1Members: ['abram', 'adam', 'addi', 'amminadab', 'amos_lk', 'arphaxad', 'boaz', 'cainan_2', 'cosam', 'david', 'eber', 'eliakim_lk', 'eliezer_lk', 'elmadam', 'enoch', 'enosh', 'er_lk', 'esli_lk', 'heli_lk', 'hezron', 'isaac', 'jacob', 'jannai_lk', 'jared', 'jesse', 'jesus', 'joanan_lk', 'joda_lk', 'jonam', 'jorim', 'josech_lk', 'joseph_lk2', 'joseph_lk', 'joseph_nt', 'joshua_lk', 'judah', 'judah_lk', 'kenan_gen5', 'lamech_gen5', 'levi_lk2', 'levi_lk', 'maath_lk', 'mahalalel', 'mattatha', 'mattathias2_lk', 'mattathias_lk', 'matthat_lk2', 'matthat', 'melchi_lk2', 'melki_lk', 'melea', 'menna', 'methuselah', 'naggesi_lk', 'nahor_serug', 'nahshon', 'naum_lk', 'nathan_prince', 'neri', 'noah', 'obed', 'peleg', 'perez', 'ram', 'reu', 'rhesa_lk', 'salmon', 'semein_lk', 'serug', 'seth', 'shealtiel_lk', 'shelah', 'shem', 'simeon_lk', 'terah', 'zerubbabel_lk'],
    fanPreviewIds: ['heli_lk', 'adam'],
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
  let ordered = pool;
  if (cluster.fanPreviewIds?.length) {
    const preferred = cluster.fanPreviewIds
      .map(id => pool.find(m => m.id === id))
      .filter((m): m is Person => Boolean(m));
    const preferredSet = new Set(preferred.map(m => m.id));
    ordered = [...preferred, ...pool.filter(m => !preferredSet.has(m.id))];
  }
  const shown = ordered.slice(0, maxShown);
  // The fan pool excludes its anchor whenever other members exist. Count the
  // actual pool, not admittedCount (which intentionally includes that anchor).
  const remainingCount = Math.max(0, pool.length - shown.length);
  return {
    shown,
    remainingCount,
    totalAdmitted: cluster.admittedCount,
  };
}

const CLUSTER_URL_ALIASES: Record<string, string> = {
  'abraham-family': 'abraham-descendants',
};

export function resolveInitialClusterId(rawCluster: string | null | undefined): string | null {
  if (!rawCluster) return null;
  const normalized = CLUSTER_URL_ALIASES[rawCluster.trim()] ?? rawCluster.trim();
  const def = SPATIAL_CLUSTER_DEFS.find(c => c.id === normalized);
  return def && def.curatedV1Members.length > 0 ? def.id : null;
}

export type AtlasMode = 'classic' | 'spatial';

export function atlasModeFromUrl(params: URLSearchParams): AtlasMode {
  // A deep link into a branch or a person's card takes precedence over the toggle.
  return params.get('atlas') === 'classic' && !resolveInitialClusterId(params.get('cluster')) && !params.has('person')
    ? 'classic' : 'spatial';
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
      bounds: { minX: -598, minY: -120, maxX: 598, maxY: 1210 },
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
    // Reserve room between the last branch and the next anchor for a touch target.
    if (SPINE_SEGMENTS.some(segment => segment.fromId === def.id && segment.kind !== 'direct')) {
      cursorY += 52;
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
  radiusX: number;
  radiusY: number;
  sons: TribeNode[];
  priestlyChain: Person[];
  messianicPreview: Person[];
  landscapeLayout: boolean;
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
}

export function buildTribes12Scene(
  persons: readonly Person[],
  relations: readonly RuntimeGenealogyRelation[],
  layoutArg: boolean | SpatialStageMode = 'desktop',
): Tribes12Scene | null {
  const layoutMode: SpatialStageMode =
    typeof layoutArg === 'boolean' ? (layoutArg ? 'portrait' : 'desktop') : layoutArg;
  const compactLayout = layoutMode === 'portrait';
  const landscapeLayout = layoutMode === 'landscape';

  const byId = new Map(persons.map(p => [p.id, p]));
  const jacob = byId.get('jacob');
  if (!jacob) return null;

  const jacobCenter = compactLayout
    ? { cx: 0, cy: -410, r: 74 }
    : landscapeLayout
      ? { cx: 74, cy: 96, r: 66 }
      : { cx: -56, cy: 10, r: 106 };
  const radiusX = 338;
  const radiusY = 294;
  const nodeW = compactLayout ? 174 : landscapeLayout ? 156 : 168;
  const nodeH = compactLayout ? 76 : landscapeLayout ? 70 : 74;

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
      const x = col === 0 ? -186 : 12;
      const y = -308 + row * 90;
      cx = x + nodeW / 2;
      cy = y + nodeH / 2;
      angle = Math.atan2(cy - jacobCenter.cy, cx - jacobCenter.cx);
    } else if (landscapeLayout) {
      const col = i % 6;
      const row = Math.floor(i / 6);
      const x = 186 + col * 172;
      const y = 14 + row * 94;
      cx = x + nodeW / 2;
      cy = y + nodeH / 2;
      angle = Math.atan2(cy - jacobCenter.cy, cx - jacobCenter.cx);
    } else {
      angle = -Math.PI / 2 + (i / 12) * Math.PI * 2;
      cx = jacobCenter.cx + Math.cos(angle) * radiusX;
      cy = jacobCenter.cy + Math.sin(angle) * radiusY;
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

  return {
    jacob,
    jacobCenter,
    radiusX,
    radiusY,
    sons,
    priestlyChain,
    messianicPreview,
    landscapeLayout,
    bounds: compactLayout
      ? { minX: -202, minY: -512, maxX: 202, maxY: 526 }
      : landscapeLayout
        ? { minX: -12, minY: -48, maxX: 1694, maxY: 212 }
        : { minX: -486, minY: -452, maxX: 662, maxY: 458 },
  };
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
  compactChip?: boolean;
}

export interface FamilyMaternalGroup {
  id: 'leah' | 'rachel' | 'bilhah' | 'zilpah';
  title: string;
  subtitle: string;
  draft: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
  toneColorKey: 'patriarch' | 'messianic' | 'matthew' | 'luke';
  extraNote?: string;
  sonIds: string[];
}

export interface CompactSectionHeader {
  id: string;
  title: string;
  y: number;
  toneColorKey: 'patriarch' | 'messianic' | 'matthew' | 'luke';
  draft?: boolean;
}

export interface FamilyEdgeRouted {
  id: string;
  from: FamilyPlacement;
  to: FamilyPlacement;
  kind: 'parent' | 'spouse';
  role: 'father' | 'mother' | 'spouse';
  relation: RuntimeGenealogyRelation | null;
  path: string;
  badgeX: number;
  badgeY: number;
}

export interface AbrahamFamilyScene {
  placements: FamilyPlacement[];
  maternalGroups: FamilyMaternalGroup[];
  compactSectionHeaders: CompactSectionHeader[];
  spousePairs: FamilyEdgeRouted[];
  parentEdges: FamilyEdgeRouted[];
  pendingNotes: string[];
  compactLayout: boolean;
  landscapeLayout: boolean;
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
}

export function buildAbrahamFamilyScene(
  persons: readonly Person[],
  relations: readonly RuntimeGenealogyRelation[],
  layoutArg: boolean | 'desktop' | 'compact' | 'landscape' = 'desktop',
): AbrahamFamilyScene {
  const layoutMode: 'desktop' | 'compact' | 'landscape' =
    typeof layoutArg === 'boolean' ? (layoutArg ? 'compact' : 'desktop') : layoutArg;
  const compactLayout = layoutMode === 'compact';
  const landscapeLayout = layoutMode === 'landscape';
  const byId = new Map(persons.map(p => [p.id, p]));
  const placements: FamilyPlacement[] = [];
  const placedById = new Map<string, FamilyPlacement>();

  if (compactLayout) {
    const coords: Array<{ id: string; x: number; y: number; tier: number; icon: SpatialIconId; note?: string }> = [
      { id: 'abram', x: -176, y: 0, tier: 0, icon: 'tent', note: 'Отец верующих' },
      { id: 'sarah', x: 12, y: 0, tier: 0, icon: 'person', note: 'Жена Авраама' },
      { id: 'bethuel', x: 12, y: 124, tier: 1, icon: 'person', note: 'Отец Ревекки' },
      { id: 'isaac', x: -176, y: 248, tier: 2, icon: 'ram', note: 'Сын обетования' },
      { id: 'rebekah', x: 12, y: 248, tier: 2, icon: 'person', note: 'Жена Исаака' },
      { id: 'jacob', x: -176, y: 372, tier: 3, icon: 'ladder', note: 'Израиль · 12 колен' },
      { id: 'esau', x: 12, y: 372, tier: 3, icon: 'mountain', note: 'Брат Иакова · Едом' },
      { id: 'leah', x: -176, y: 496, tier: 4, icon: 'person', note: 'Жена Иакова' },
      { id: 'rachel', x: 12, y: 496, tier: 4, icon: 'person', note: 'Жена Иакова' },
      { id: 'reuben', x: -176, y: 658, tier: 5, icon: 'tribe-reuben', note: 'Лия · первенец' },
      { id: 'simeon', x: 12, y: 658, tier: 5, icon: 'tribe-simeon', note: 'Лия · 2-й сын' },
      { id: 'levi', x: -176, y: 778, tier: 6, icon: 'temple', note: 'Лия · Священство' },
      { id: 'judah', x: 12, y: 778, tier: 6, icon: 'lion', note: 'Лия · Мессианская' },
      { id: 'issachar', x: -176, y: 898, tier: 7, icon: 'tribe-issachar', note: 'Лия · 9-й сын' },
      { id: 'zebulun', x: 12, y: 898, tier: 7, icon: 'tribe-zebulun', note: 'Лия · 10-й сын' },
      { id: 'joseph', x: -176, y: 1060, tier: 8, icon: 'tribe-joseph', note: 'Рахиль · 11-й сын' },
      { id: 'benjamin', x: 12, y: 1060, tier: 8, icon: 'tribe-benjamin', note: 'Рахиль · 12-й сын' },
      { id: 'dan', x: -176, y: 1222, tier: 9, icon: 'tribe-dan', note: 'Валла (на проверке)' },
      { id: 'naphtali', x: 12, y: 1222, tier: 9, icon: 'tribe-naphtali', note: 'Валла (на проверке)' },
      { id: 'gad', x: -176, y: 1384, tier: 10, icon: 'tribe-gad', note: 'Зелфа (на проверке)' },
      { id: 'asher', x: 12, y: 1384, tier: 10, icon: 'tribe-asher', note: 'Зелфа (на проверке)' },
    ];
    const cardW = 164;
    const cardH = 88;
    for (const c of coords) {
      const person = byId.get(c.id);
      if (!person) continue;
      const item: FamilyPlacement = { person, x: c.x, y: c.y, w: cardW, h: cardH, tier: c.tier, icon: c.icon, note: c.note };
      placements.push(item);
      placedById.set(c.id, item);
    }
  } else if (landscapeLayout) {
    // Readable horizontal generational band for short landscape viewports (<=480px height)
    const cardW = 162;
    const cardH = 68;
    const coords: Array<{ id: string; x: number; y: number; tier: number; icon: SpatialIconId; note?: string }> = [
      { id: 'abram', x: 0, y: 6, tier: 0, icon: 'tent', note: 'Отец верующих' },
      { id: 'sarah', x: 0, y: 102, tier: 0, icon: 'person', note: 'Жена Авраама' },
      { id: 'bethuel', x: 310, y: 196, tier: 1, icon: 'person', note: 'Отец Ревекки' },
      { id: 'isaac', x: 214, y: 6, tier: 1, icon: 'ram', note: 'Сын обетования' },
      { id: 'rebekah', x: 214, y: 102, tier: 1, icon: 'person', note: 'Жена Исаака' },
      { id: 'jacob', x: 428, y: 6, tier: 2, icon: 'ladder', note: 'Израиль · 12 колен' },
      { id: 'esau', x: 428, y: 102, tier: 2, icon: 'mountain', note: 'Брат Иакова · Едом' },
      { id: 'leah', x: 642, y: 6, tier: 3, icon: 'person', note: 'Жена Иакова · 6 сыновей' },
      { id: 'rachel', x: 642, y: 102, tier: 3, icon: 'person', note: 'Жена Иакова · 2 сына' },
      // Leah (6)
      { id: 'reuben', x: 868, y: 6, tier: 4, icon: 'tribe-reuben', note: 'Лия · Быт 29:32' },
      { id: 'simeon', x: 1044, y: 6, tier: 4, icon: 'tribe-simeon', note: 'Лия · Быт 29:33' },
      { id: 'levi', x: 1220, y: 6, tier: 4, icon: 'temple', note: 'Лия · Священство' },
      { id: 'judah', x: 868, y: 102, tier: 4, icon: 'lion', note: 'Лия · Мессианская' },
      { id: 'issachar', x: 1044, y: 102, tier: 4, icon: 'tribe-issachar', note: 'Лия · Быт 30:18' },
      { id: 'zebulun', x: 1220, y: 102, tier: 4, icon: 'tribe-zebulun', note: 'Лия · Быт 30:20' },
      // Rachel (2)
      { id: 'joseph', x: 1416, y: 6, tier: 4, icon: 'tribe-joseph', note: 'Рахиль · Быт 30:24' },
      { id: 'benjamin', x: 1416, y: 102, tier: 4, icon: 'tribe-benjamin', note: 'Рахиль · Быт 35:18' },
      // Bilhah (2)
      { id: 'dan', x: 1612, y: 6, tier: 4, icon: 'tribe-dan', note: 'Валла (на проверке)' },
      { id: 'naphtali', x: 1612, y: 102, tier: 4, icon: 'tribe-naphtali', note: 'Валла (на проверке)' },
      // Zilpah (2)
      { id: 'gad', x: 1808, y: 6, tier: 4, icon: 'tribe-gad', note: 'Зелфа (на проверке)' },
      { id: 'asher', x: 1808, y: 102, tier: 4, icon: 'tribe-asher', note: 'Зелфа (на проверке)' },
    ];
    for (const c of coords) {
      const person = byId.get(c.id);
      if (!person) continue;
      const item: FamilyPlacement = { person, x: c.x, y: c.y, w: cardW, h: cardH, tier: c.tier, icon: c.icon, note: c.note };
      placements.push(item);
      placedById.set(c.id, item);
    }
  } else {
    // Desktop REF09 centered composition + 4 maternal groups with all 12 real sons
    const mainCoords: Array<{ id: string; x: number; y: number; tier: number; icon: SpatialIconId; note?: string }> = [
      { id: 'abram', x: -214, y: -24, tier: 0, icon: 'tent', note: 'Отец верующих' },
      { id: 'sarah', x: 28, y: -24, tier: 0, icon: 'person', note: 'Жена Авраама' },
      { id: 'isaac', x: -214, y: 124, tier: 1, icon: 'ram', note: 'Сын обетования' },
      { id: 'rebekah', x: 28, y: 124, tier: 1, icon: 'person', note: 'Жена Исаака' },
      { id: 'bethuel', x: 274, y: 124, tier: 1, icon: 'person', note: 'Отец Ревекки' },
      { id: 'jacob', x: -214, y: 272, tier: 2, icon: 'ladder', note: 'Израиль · 12 колен' },
      { id: 'esau', x: 116, y: 272, tier: 2, icon: 'mountain', note: 'Брат Иакова · Едом' },
      { id: 'leah', x: -344, y: 416, tier: 3, icon: 'person', note: 'Жена Иакова · 6 сыновей' },
      { id: 'rachel', x: -78, y: 416, tier: 3, icon: 'person', note: 'Жена Иакова · 2 сына' },
    ];
    for (const c of mainCoords) {
      const person = byId.get(c.id);
      if (!person) continue;
      const item: FamilyPlacement = { person, x: c.x, y: c.y, w: 186, h: 84, tier: c.tier, icon: c.icon, note: c.note };
      placements.push(item);
      placedById.set(c.id, item);
    }

    const sonCoords: Array<{ id: string; x: number; y: number; icon: SpatialIconId; note: string }> = [
      // Leah (6) in 2x3 grid inside group box x=-494..=-194
      { id: 'reuben', x: -482, y: 590, icon: 'tribe-reuben', note: 'Быт 29:32' },
      { id: 'simeon', x: -340, y: 590, icon: 'tribe-simeon', note: 'Быт 29:33' },
      { id: 'levi', x: -482, y: 646, icon: 'temple', note: 'Священство' },
      { id: 'judah', x: -340, y: 646, icon: 'lion', note: 'Мессианская' },
      { id: 'issachar', x: -482, y: 702, icon: 'tribe-issachar', note: 'Быт 30:18' },
      { id: 'zebulun', x: -340, y: 702, icon: 'tribe-zebulun', note: 'Быт 30:20' },
      // Rachel (2) inside x=-174..=2
      { id: 'joseph', x: -152, y: 590, icon: 'tribe-joseph', note: 'Быт 30:24' },
      { id: 'benjamin', x: -152, y: 646, icon: 'tribe-benjamin', note: 'Быт 35:18' },
      // Bilhah (2) inside x=22..=248
      { id: 'dan', x: 68, y: 590, icon: 'tribe-dan', note: 'Быт 30:6' },
      { id: 'naphtali', x: 68, y: 646, icon: 'tribe-naphtali', note: 'Быт 30:8' },
      // Zilpah (2) inside x=268..=494
      { id: 'gad', x: 314, y: 590, icon: 'tribe-gad', note: 'Быт 30:11' },
      { id: 'asher', x: 314, y: 646, icon: 'tribe-asher', note: 'Быт 30:13' },
    ];
    for (const sc of sonCoords) {
      const person = byId.get(sc.id);
      if (!person) continue;
      const item: FamilyPlacement = {
        person,
        x: sc.x,
        y: sc.y,
        w: 132,
        h: 48,
        tier: 4,
        icon: sc.icon,
        note: sc.note,
        compactChip: true,
      };
      placements.push(item);
      placedById.set(sc.id, item);
    }
  }

  const maternalGroups: FamilyMaternalGroup[] = compactLayout
    ? []
    : landscapeLayout
      ? [
          {
            id: 'leah',
            title: 'Сыны Лии (6)',
            subtitle: 'Быт 29:32–30:20',
            draft: false,
            x: 856,
            y: -32,
            w: 538,
            h: 214,
            toneColorKey: 'patriarch',
            sonIds: ['reuben', 'simeon', 'levi', 'judah', 'issachar', 'zebulun'],
          },
          {
            id: 'rachel',
            title: 'Сыны Рахили (2)',
            subtitle: 'Быт 30:24; 35:18',
            draft: false,
            x: 1404,
            y: -32,
            w: 186,
            h: 214,
            toneColorKey: 'messianic',
            sonIds: ['joseph', 'benjamin'],
          },
          {
            id: 'bilhah',
            title: 'Валла (на проверке)',
            subtitle: 'Быт 30:3',
            draft: true,
            x: 1600,
            y: -32,
            w: 186,
            h: 214,
            toneColorKey: 'luke',
            sonIds: ['dan', 'naphtali'],
          },
          {
            id: 'zilpah',
            title: 'Зелфа (на проверке)',
            subtitle: 'Быт 30:9',
            draft: true,
            x: 1796,
            y: -32,
            w: 186,
            h: 214,
            toneColorKey: 'matthew',
            sonIds: ['gad', 'asher'],
          },
        ]
      : [
          {
            id: 'leah',
            title: 'Сыны Лии (6)',
            subtitle: 'Первая жена · Быт 29:32–30:20',
            draft: false,
            x: -494,
            y: 540,
            w: 300,
            h: 242,
            toneColorKey: 'patriarch',
            extraNote: 'Дина (Быт 34) · без карточки',
            sonIds: ['reuben', 'simeon', 'levi', 'judah', 'issachar', 'zebulun'],
          },
          {
            id: 'rachel',
            title: 'Сыны Рахили (2)',
            subtitle: 'Быт 30:24; 35:18',
            draft: false,
            x: -174,
            y: 540,
            w: 176,
            h: 172,
            toneColorKey: 'messianic',
            sonIds: ['joseph', 'benjamin'],
          },
          {
            id: 'bilhah',
            title: 'Валла (на проверке) → 2 сына',
            subtitle: 'Служанка Рахили · Быт 30:3',
            draft: true,
            x: 22,
            y: 540,
            w: 226,
            h: 172,
            toneColorKey: 'luke',
            sonIds: ['dan', 'naphtali'],
          },
          {
            id: 'zilpah',
            title: 'Зелфа (на проверке) → 2 сына',
            subtitle: 'Служанка Лии · Быт 30:9',
            draft: true,
            x: 268,
            y: 540,
            w: 226,
            h: 172,
            toneColorKey: 'matthew',
            sonIds: ['gad', 'asher'],
          },
        ];

  const compactSectionHeaders: CompactSectionHeader[] = compactLayout
    ? [
        { id: 'leah', title: 'Сыны Лии (6) · Быт 29:32–30:20', y: 604, toneColorKey: 'patriarch' },
        { id: 'rachel', title: 'Сыны Рахили (2) · Быт 30:24; 35:18', y: 1006, toneColorKey: 'messianic' },
        { id: 'bilhah', title: 'Валла (на проверке) · служанка Рахили', y: 1168, toneColorKey: 'luke', draft: true },
        { id: 'zilpah', title: 'Зелфа (на проверке) · служанка Лии', y: 1330, toneColorKey: 'matthew', draft: true },
      ]
    : [];

  // Orthogonal stepped edges + guaranteed non-overlapping compact midpoint hit badges
  const spousePairs: FamilyEdgeRouted[] = [];
  const seenSpouse = new Set<string>();
  const usedBadgeCenters: Array<{ x: number; y: number }> = [];
  const placeBadge = (idealX: number, idealY: number): { x: number; y: number } => {
    let bx = idealX;
    let by = idealY;
    for (let step = 0; step < 12; step++) {
      const collides = usedBadgeCenters.some(
        pt => Math.abs(pt.x - bx) < 26 && Math.abs(pt.y - by) < 26,
      );
      if (!collides) break;
      if (landscapeLayout) {
        by = idealY + (step % 2 === 0 ? 1 : -1) * Math.ceil((step + 1) / 2) * 24;
      } else {
        bx = idealX + (step % 2 === 0 ? 1 : -1) * Math.ceil((step + 1) / 2) * 28;
      }
    }
    usedBadgeCenters.push({ x: bx, y: by });
    return { x: bx, y: by };
  };

  for (const r of relations) {
    if (r.kind !== 'spouse') continue;
    const a = placedById.get(r.from);
    const b = placedById.get(r.to);
    if (!a || !b) continue;
    const key = [a.person.id, b.person.id].sort().join(':');
    if (seenSpouse.has(key)) continue;
    seenSpouse.add(key);

    const sameRow = Math.abs(a.y - b.y) < 20;
    const sameCol = Math.abs(a.x - b.x) < 20;
    let path: string;
    let idealX: number;
    let idealY: number;
    if (sameCol) {
      const upper = a.y < b.y ? a : b;
      const lower = a.y < b.y ? b : a;
      const x = upper.x + upper.w / 2;
      const y1 = upper.y + upper.h;
      const y2 = lower.y;
      path = `M ${x} ${y1} L ${x} ${y2}`;
      idealX = x;
      idealY = (y1 + y2) / 2;
    } else if (sameRow) {
      const left = a.x < b.x ? a : b;
      const right = a.x < b.x ? b : a;
      const x1 = left.x + left.w;
      const x2 = right.x;
      const y = left.y + left.h / 2;
      path = `M ${x1} ${y} L ${x2} ${y}`;
      idealX = (x1 + x2) / 2;
      idealY = y;
    } else if (landscapeLayout) {
      const left = a.x < b.x ? a : b;
      const right = a.x < b.x ? b : a;
      const x1 = left.x + left.w;
      const y1 = left.y + left.h / 2;
      const x2 = right.x;
      const y2 = right.y + right.h / 2;
      const midX = Math.round((x1 + x2) / 2);
      path = `M ${x1} ${y1} L ${midX} ${y1} L ${midX} ${y2} L ${x2} ${y2}`;
      idealX = midX;
      idealY = y2;
    } else {
      const upper = a.y < b.y ? a : b;
      const lower = a.y < b.y ? b : a;
      const x1 = upper.x + upper.w / 2;
      const y1 = upper.y + upper.h;
      const x2 = lower.x + lower.w / 2;
      const y2 = lower.y;
      const midY = Math.round((y1 + y2) / 2);
      path = `M ${x1} ${y1} L ${x1} ${midY} L ${x2} ${midY} L ${x2} ${y2}`;
      idealX = x2;
      idealY = midY;
    }
    const pos = placeBadge(idealX, idealY);
    spousePairs.push({
      id: r.id,
      from: a,
      to: b,
      kind: 'spouse',
      role: 'spouse',
      relation: r,
      path,
      badgeX: pos.x,
      badgeY: pos.y,
    });
  }

  const parentEdges: FamilyEdgeRouted[] = [];
  for (const p of placements) {
    for (const role of ['father', 'mother'] as const) {
      const parentId = p.person[role];
      if (!parentId) continue;
      const parent = placedById.get(parentId);
      if (!parent) continue;
      const rel = relations.find(r => r.kind === 'parent' && r.from === parentId && r.to === p.person.id && r.role === role) ?? null;

      let path: string;
      let idealX: number;
      let idealY: number;

      if (landscapeLayout && p.tier >= 4) {
        const groupBox = maternalGroups.find(g => g.sonIds.includes(p.person.id));
        const px = parent.x + parent.w;
        const py = parent.y + parent.h / 2;
        const channelY = role === 'mother' ? 198 : 212;
        const entryX = groupBox ? groupBox.x + 28 : p.x + p.w / 2;
        const targetY = groupBox ? groupBox.y + groupBox.h : p.y + p.h;
        path = `M ${px} ${py} L ${px + 14} ${py} L ${px + 14} ${channelY} L ${entryX.toFixed(1)} ${channelY} L ${entryX.toFixed(1)} ${targetY}`;
        idealX = entryX;
        idealY = channelY;
      } else if (landscapeLayout && parent.y > p.y + p.h) {
        const vx = Math.round((Math.max(parent.x, p.x) + Math.min(parent.x + parent.w, p.x + p.w)) / 2);
        const vy1 = parent.y;
        const vy2 = p.y + p.h;
        path = `M ${vx} ${vy1} L ${vx} ${vy2}`;
        idealX = vx;
        idealY = Math.round((vy1 + vy2) / 2);
      } else if (landscapeLayout) {
        const x1 = parent.x + parent.w;
        const y1 = parent.y + parent.h / 2 + (role === 'father' ? -6 : 6);
        const x2 = p.x;
        const y2 = p.y + p.h / 2 + (role === 'father' ? -6 : 6);
        const midX = Math.round((x1 + x2) / 2) + (role === 'father' ? -4 : 4);
        path = `M ${x1} ${y1} L ${midX} ${y1} L ${midX} ${y2} L ${x2} ${y2}`;
        idealX = Math.round((x1 + x2) / 2);
        idealY = Math.round((y1 + y2) / 2);
      } else {
        const x1 = parent.x + parent.w / 2;
        const y1 = parent.y + parent.h;
        const x2 = p.x + p.w / 2;
        const y2 = p.y;
        const busOffset = role === 'father' ? -18 : -8;
        const busY = Math.round((y1 + y2) / 2) + (p.tier >= 4 ? -12 : busOffset);

        if (!compactLayout && p.tier >= 4) {
          // Terminate cleanly at the top edge of the maternal group frame so lines never slice group labels
          const groupBox = maternalGroups.find(g => g.sonIds.includes(p.person.id));
          const channelY = role === 'mother' ? 524 : 514;
          const entryX = groupBox
            ? groupBox.x + groupBox.w * (role === 'mother' ? 0.36 : 0.66)
            : x2;
          const targetY = groupBox ? groupBox.y : y2;
          path = `M ${x1} ${y1} L ${x1} ${channelY} L ${entryX.toFixed(1)} ${channelY} L ${entryX.toFixed(1)} ${targetY}`;
          idealX = entryX;
          idealY = 524;
        } else {
          path = `M ${x1} ${y1} L ${x1} ${busY} L ${x2} ${busY} L ${x2} ${y2}`;
          idealX = x2 + (role === 'father' ? -15 : 15);
          idealY = y2 - 15;
        }
      }

      const pos = rel ? placeBadge(idealX, idealY) : { x: idealX, y: idealY };
      parentEdges.push({
        id: rel?.id ?? `${role}:${parentId}->${p.person.id}`,
        from: parent,
        to: p,
        kind: 'parent',
        role,
        relation: rel,
        path,
        badgeX: pos.x,
        badgeY: pos.y,
      });
    }
  }

  return {
    placements,
    maternalGroups,
    compactSectionHeaders,
    spousePairs,
    parentEdges,
    pendingNotes: [
      'Связи Агари и Измаила, Хеттуры, Дины, Валлы и Зелфы ещё проходят проверку.',
    ],
    compactLayout,
    landscapeLayout,
    bounds: compactLayout
      ? { minX: -190, minY: -62, maxX: 190, maxY: 1544 }
      : landscapeLayout
        ? { minX: -20, minY: -56, maxX: 2004, maxY: 282 }
        : { minX: -514, minY: -108, maxX: 514, maxY: 846 },
  };
}

// ── L1: Generic / Gospel Cluster Scene ──

export interface ClusterBranchEdge {
  fromId: string;
  toId: string;
  role: 'father' | 'mother' | 'sequence' | 'legal';
  path: string;
  relation: RuntimeGenealogyRelation | null;
  badgeX: number;
  badgeY: number;
}

export interface ClusterBranchScene {
  cluster: ResolvedSpatialCluster;
  mode: 'gospel' | 'grid';
  stageMode: SpatialStageMode;
  cards: Array<{ person: Person; x: number; y: number; w: number; h: number; order: number; ref?: string }>;
  edges: ClusterBranchEdge[];
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
}

// A shared segment is meaningful only for children of the same parent.
// Work in tier coordinates so the same routing applies after transposition.
interface BranchTrack {
  parent: string;
  along: boolean;
  fixed: number;
  start: number;
  end: number;
}

function routeBranchLink(
  cards: ClusterBranchScene['cards'], from: ClusterBranchScene['cards'][number],
  to: ClusterBranchScene['cards'][number], horizontal: boolean, role: 'father' | 'mother' | 'legal',
  tracks: BranchTrack[],
) {
  const box = (c: typeof from) => horizontal
    ? { left: c.y, right: c.y + c.h, top: c.x, bottom: c.x + c.w }
    : { left: c.x, right: c.x + c.w, top: c.y, bottom: c.y + c.h };
  const parent = box(from);
  const child = box(to);
  const offset = (role === 'mother' ? 1 : -1) * (horizontal ? 11 : 12);
  const x = (parent.left + parent.right) / 2 + offset;
  const y = parent.bottom;
  const targetX = (child.left + child.right) / 2 + offset;
  const targetY = child.top;
  const point = (u: number, v: number) => horizontal ? [v, u] : [u, v];
  const obstacles = cards.map(box).filter(c => c.top < targetY && c.bottom > y);
  const clear = (u: number) => obstacles.every(c => u <= c.left - 6 || u >= c.right + 6);
  const cost = (u: number) => Math.abs(u - x) + Math.abs(u - targetX);
  const channels = [...new Set([x, ...obstacles.flatMap(c => [c.left - 8, c.right + 8, c.left - 13, c.right + 13])])]
    .filter(clear).sort((a, b) => cost(a) - cost(b) || Math.abs(a - x) - Math.abs(b - x));
  const parentId = from.person.id;
  const track = (along: boolean, fixed: number, a: number, b: number) =>
    ({ parent: parentId, along, fixed, start: Math.min(a, b), end: Math.max(a, b) });
  const conflicts = (t: BranchTrack) => tracks.some(other =>
    other.parent !== parentId && other.along === t.along && Math.abs(other.fixed - t.fixed) < 4 &&
    other.start < t.end && t.start < other.end,
  );

  // The smallest tier gap is 24. Reserve the first six units for departures
  // and try separate arrival lanes for unrelated families and legal links.
  let best = { channel: channels[0], bus: targetY - 10, collisions: Infinity, used: [] as BranchTrack[] };
  for (const channel of channels) {
    for (const inset of [10, 14, 18]) {
      const bus = targetY - inset;
      const used = [
        track(true, x, y, y + 6), track(false, y + 6, x, channel),
        track(true, channel, y + 6, bus), track(false, bus, channel, targetX),
        track(true, targetX, bus, targetY),
      ].filter(t => t.start < t.end);
      const collisions = used.filter(conflicts).length;
      if (collisions < best.collisions) best = { channel, bus, collisions, used };
      if (!collisions) break;
    }
    if (!best.collisions) break;
  }
  const { channel, bus } = best;
  tracks.push(...best.used);
  const path = [point(x, y)];
  if (channel !== x) path.push(point(x, y + 6), point(channel, y + 6));
  path.push(point(channel, bus), point(targetX, bus), point(targetX, targetY));
  const [badgeX, badgeY] = point(targetX, bus);
  return { path: 'M ' + path.map(pair => pair.join(' ')).join(' L '), badgeX, badgeY };
}

export function buildClusterBranchScene(
  cluster: ResolvedSpatialCluster,
  persons: readonly Person[],
  stageMode: SpatialStageMode = 'desktop',
  relations: readonly RuntimeGenealogyRelation[] = [],
): ClusterBranchScene {
  const memberSet = new Set(cluster.members.map(m => m.id));

  const computeSceneBounds = (
    cards: ClusterBranchScene['cards'],
  ): ClusterBranchScene['bounds'] => {
    if (cards.length === 0) {
      return stageMode === 'portrait'
        ? { minX: -186, minY: -92, maxX: 186, maxY: 140 }
        : stageMode === 'landscape'
          ? { minX: -20, minY: -78, maxX: 520, maxY: 160 }
          : { minX: -320, minY: -96, maxX: 320, maxY: 160 };
    }
    const padX = stageMode === 'portrait' ? 14 : 44;
    const minX = Math.min(...cards.map(c => c.x)) - padX;
    const maxX = Math.max(...cards.map(c => c.x + c.w)) + padX;
    const minY = Math.min(...cards.map(c => c.y)) - (stageMode === 'landscape' ? 68 : 92);
    const maxY = Math.max(...cards.map(c => c.y + c.h)) + (stageMode === 'landscape' ? 28 : 48);
    if (stageMode === 'portrait') {
      return {
        minX: Math.min(minX, -184),
        minY,
        maxX: Math.max(maxX, 184),
        maxY,
      };
    }
    return { minX, minY, maxX, maxY };
  };

  if (cluster.l1Kind === 'gospel-matthew' || cluster.l1Kind === 'gospel-luke') {
    const seqId = cluster.l1Kind === 'gospel-matthew' ? 'matthew' : 'luke';
    const comparison = getGospelComparison([...persons], 'full');
    const line = comparison.lines.find(l => l.id === seqId);
    const byId = new Map(persons.map(p => [p.id, p]));
    const allEntries = (line?.entries ?? []).map((entry, idx) => ({ entry, canonicalOrder: idx + 1 }));
    const filteredEntries = allEntries.filter(item => memberSet.has(item.entry.personId));

    const cards: ClusterBranchScene['cards'] = [];
    if (stageMode === 'portrait') {
      const cols = filteredEntries.length <= 1 ? 1 : 2;
      const cardW = 166;
      const cardH = 68;
      const gapX = 16;
      const gapY = 22;
      const totalW = cols * cardW + (cols - 1) * gapX;
      filteredEntries.forEach((item, idx) => {
        const person = byId.get(item.entry.personId);
        if (!person) return;
        const row = Math.floor(idx / cols);
        const col = row % 2 ? cols - 1 - idx % cols : idx % cols;
        cards.push({
          person,
          x: -totalW / 2 + col * (cardW + gapX),
          y: row * (cardH + gapY),
          w: cardW,
          h: cardH,
          order: item.canonicalOrder,
          ref: item.entry.ref ?? person.ref,
        });
      });
    } else if (stageMode === 'landscape') {
      const cardW = 162;
      const cardH = 66;
      const gapX = 20;
      const gapY = 22;
      filteredEntries.forEach((item, idx) => {
        const person = byId.get(item.entry.personId);
        if (!person) return;
        const col = Math.floor(idx / 2);
        const row = col % 2 ? 1 - idx % 2 : idx % 2;
        cards.push({
          person,
          x: col * (cardW + gapX),
          y: row * (cardH + gapY),
          w: cardW,
          h: cardH,
          order: item.canonicalOrder,
          ref: item.entry.ref ?? person.ref,
        });
      });
    } else {
      const cols = filteredEntries.length <= 6
        ? Math.max(1, Math.min(3, filteredEntries.length))
        : filteredEntries.length > 48
          ? 4
          : 3;
      const colW = 220;
      const rowH = 88;
      const perCol = Math.max(1, Math.ceil(filteredEntries.length / cols));
      filteredEntries.forEach((item, idx) => {
        const person = byId.get(item.entry.personId);
        if (!person) return;
        const col = Math.floor(idx / perCol);
        const row = col % 2 ? perCol - 1 - idx % perCol : idx % perCol;
        cards.push({
          person,
          x: (col - (cols - 1) / 2) * (colW + 26) - colW / 2,
          y: row * rowH,
          w: colW,
          h: 66,
          order: item.canonicalOrder,
          ref: item.entry.ref ?? person.ref,
        });
      });
    }

    // Keep source occurrences in reading order. At a row/column boundary
    // reverse only the layout, so the next name is always one card away.
    const edges: ClusterBranchEdge[] = [];
    for (let idx = 0; idx < cards.length - 1; idx++) {
      const from = cards[idx];
      const to = cards[idx + 1];
      if (to.order !== from.order + 1) continue;
      const dx = Math.sign(to.x - from.x);
      const dy = Math.sign(to.y - from.y);
      const x1 = from.x + from.w * (1 + dx) / 2;
      const y1 = from.y + from.h * (1 + dy) / 2;
      const x2 = to.x + to.w * (1 - dx) / 2;
      const y2 = to.y + to.h * (1 - dy) / 2;
      edges.push({
        fromId: from.person.id,
        toId: to.person.id,
        role: 'sequence',
        path: `M ${x1} ${y1} L ${(x1 + x2) / 2} ${(y1 + y2) / 2} L ${x2} ${y2}`,
        relation: null,
        badgeX: (x1 + x2) / 2,
        badgeY: (y1 + y2) / 2,
      });
    }
    return {
      cluster,
      mode: 'gospel',
      stageMode,
      cards,
      edges,
      bounds: computeSceneBounds(cards),
    };
  }

  // Topological / chronological tiering within cluster
  const members = [...cluster.members];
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

  const cards: ClusterBranchScene['cards'] = [];
  const cardById = new Map<string, ClusterBranchScene['cards'][number]>();
  const tiers = [...byTier.keys()].sort((a, b) => a - b);

  // Keep siblings together and preserve the order of parallel families.
  // Sorting every generation by name braids unrelated lines after David.
  // Only rank within a level. The order of names in each Gospel is canonical
  // and is handled separately above.
  const positions = new Map<string, number>();
  for (const tier of tiers) {
    const level = byTier.get(tier)!;
    const source = (p: Person) => positions.get(p.father ?? '') ?? positions.get(p.mother ?? '') ?? 0;
    level.sort((a, b) => source(a) - source(b));
    level.forEach((p, index) => positions.set(p.id, index));
  }
  let order = 1;

  if (stageMode === 'landscape') {
    const cardW = 162;
    const cardH = 66;
    const gapX = 24;
    const gapY = 22;
    let currentX = 0;
    for (const tier of tiers) {
      const colMembers = byTier.get(tier) ?? [];
      for (let start = 0; start < colMembers.length; start += 2) {
        const slice = colMembers.slice(start, start + 2);
        slice.forEach((person, rowIdx) => {
          const card = {
            person,
            x: currentX,
            y: rowIdx * (cardH + gapY),
            w: cardW,
            h: cardH,
            order: order++,
            ref: person.ref,
          };
          cards.push(card);
          cardById.set(person.id, card);
        });
        currentX += cardW + gapX;
      }
    }
  } else {
    const isPortrait = stageMode === 'portrait';
    const maxPerRow = isPortrait ? 2 : members.length > 24 ? 7 : 5;
    const cardW = isPortrait ? 166 : members.length > 24 ? 178 : 186;
    const cardH = isPortrait ? 70 : members.length > 24 ? 68 : 72;
    const gapX = isPortrait ? 16 : members.length > 24 ? 20 : 24;
    const gapY = isPortrait ? 26 : members.length > 24 ? 36 : 42;
    let currentY = 0;
    for (const tier of tiers) {
      const rowMembers = byTier.get(tier) ?? [];
      for (let start = 0; start < rowMembers.length; start += maxPerRow) {
        const slice = rowMembers.slice(start, start + maxPerRow);
        const totalW = slice.length * cardW + (slice.length - 1) * gapX;
        slice.forEach((person, idx) => {
          const card = {
            person,
            x: -totalW / 2 + idx * (cardW + gapX),
            y: currentY,
            w: cardW,
            h: cardH,
            order: order++,
            ref: person.ref,
          };
          cards.push(card);
          cardById.set(person.id, card);
        });
        currentY += cardH + gapY;
      }
    }
  }

  const edges: ClusterBranchEdge[] = [];
  const tracks: BranchTrack[] = [];
  const usedBadges: Array<{ x: number; y: number }> = [];
  const placeEdgeBadge = (ix: number, iy: number): { x: number; y: number } => {
    let bx = ix;
    let by = iy;
    for (let step = 0; step < 8; step++) {
      const collides = usedBadges.some(pt => Math.abs(pt.x - bx) < 22 && Math.abs(pt.y - by) < 22)
        || cards.some(c => bx > c.x - 10 && bx < c.x + c.w + 10 && by > c.y - 10 && by < c.y + c.h + 10);
      if (!collides) break;
      if (stageMode === 'landscape') {
        by = iy + (step % 2 === 0 ? 1 : -1) * Math.ceil((step + 1) / 2) * 18;
      } else {
        bx = ix + (step % 2 === 0 ? 1 : -1) * Math.ceil((step + 1) / 2) * 22;
      }
    }
    usedBadges.push({ x: bx, y: by });
    return { x: bx, y: by };
  };

  for (const m of members) {
    for (const role of ['father', 'mother'] as const) {
      const parentId = m[role];
      if (!parentId || !memberSet.has(parentId)) continue;
      const from = cardById.get(parentId);
      const to = cardById.get(m.id);
      if (!from || !to) continue;
      const rel = relations.find(
        r => r.kind === 'parent' && r.from === parentId && r.to === m.id && r.role === role,
      ) ?? null;

      const { path, badgeX: idealX, badgeY: idealY } = routeBranchLink(
        cards, from, to, stageMode === 'landscape', role, tracks,
      );
      const pos = rel && members.length <= 28 ? placeEdgeBadge(idealX, idealY) : { x: idealX, y: idealY };
      edges.push({
        fromId: parentId,
        toId: m.id,
        role,
        path,
        relation: rel,
        badgeX: pos.x,
        badgeY: pos.y,
      });
    }
  }

  // A legal parent is a separate, sourced connection. It must never
  // participate in biological tiering or replace either parent above.
  for (const relation of relations) {
    if (relation.kind !== 'legal-parent') continue;
    const from = cardById.get(relation.from);
    const to = cardById.get(relation.to);
    if (!from || !to) continue;
    edges.push({
      fromId: relation.from,
      toId: relation.to,
      role: 'legal',
      relation,
      ...routeBranchLink(cards, from, to, stageMode === 'landscape', 'legal', tracks),
    });
  }

  return {
    cluster,
    mode: 'grid',
    stageMode,
    cards,
    edges,
    bounds: computeSceneBounds(cards),
  };
}

// ── Spatial Navigation State Machine (L0 → L1 → L2 → Back) ──

// The order here is for exploring cards. Neighbours in the list are not
// evidence of kinship. Only rendered, admitted placements get a camera stop.
export function sceneStops(
  overview: SpatialSceneData,
  tribes: Tribes12Scene | null,
  family: AbrahamFamilyScene | null,
  branch: ClusterBranchScene | null,
) {
  type Placement = { person: Person; x: number; y: number; w: number; h: number };
  const stop = ({ person, x, y, w, h }: Placement) => ({
    person, cx: x + w / 2, cy: y + h / 2, w, h,
  });
  if (tribes) {
    const { cx, cy, r } = tribes.jacobCenter;
    return [{ person: tribes.jacob, cx, cy, w: r * 2, h: r * 2 }, ...tribes.sons.map(stop)];
  }
  if (family) return family.placements.map(stop);
  if (branch) return branch.cards.map(stop);
  return overview.anchors.flatMap(a => a.person ? [stop({ ...a, person: a.person })] : []);
}

// Navigation only follows recorded parent edges. Spacing, succession, legal
// links and shared surnames never establish a kinship. Preserve scene order.
export function relativeStop(
  stops: ReturnType<typeof sceneStops>, relations: readonly RuntimeGenealogyRelation[],
  id: string, key: string,
): number {
  const edges = relations.filter(r => r.kind === 'parent');
  const parents = new Set(edges.filter(r => r.to === id).map(r => r.from));
  const nearest = (ids: Set<string>) => stops.findIndex(s => ids.has(s.person.id));
  if (key === 'ArrowUp') return nearest(parents);
  if (key === 'ArrowDown') return nearest(new Set(edges.filter(r => r.from === id).map(r => r.to)));
  if (key !== 'ArrowLeft' && key !== 'ArrowRight') return -1;
  const siblings = new Set(edges.filter(r => parents.has(r.from)).map(r => r.to));
  const start = stops.findIndex(s => s.person.id === id);
  if (start < 0) return -1;
  const step = key === 'ArrowLeft' ? -1 : 1;
  for (let i = start + step; i >= 0 && i < stops.length; i += step) {
    if (siblings.has(stops[i].person.id)) return i;
  }
  return -1;
}

export interface SpatialCamera {
  x: number;
  y: number;
  zoom: number;
}

// The curated Abraham group and its close-family diagram have different
// membership. Both use the same cluster ID and published person records.
export function resolveBranchExtent(clusterId: string | null, extent: string | null) {
  return clusterId === 'abraham-descendants' && extent === 'full' ? 'full' as const : undefined;
}

export interface SpatialNavSnapshot {
  extent?: 'full';
  level: 'l0' | 'l1';
  clusterId: string | null;
  activePersonId: string | null;
  // A direct URL supplies an ancestor view, but no previous viewport.
  // Never restore a desktop placeholder into that view on a phone.
  camera: SpatialCamera | null;
}

export interface SpatialNavState {
  extent?: 'full';
  pathTargetId?: string;
  level: 'l0' | 'l1' | 'l2';
  clusterId: string | null;
  activePersonId: string | null;
  history: SpatialNavSnapshot[];
}

export function createInitialSpatialState(): SpatialNavState {
  return { level: 'l0', clusterId: null, activePersonId: null, history: [] };
}

export function pushClusterNav(state: SpatialNavState, clusterId: string, currentCamera: SpatialCamera | null): SpatialNavState {
  const prevLevel: 'l0' | 'l1' = state.level === 'l2' ? (state.clusterId ? 'l1' : 'l0') : state.level;
  return {
    level: 'l1',
    clusterId,
    activePersonId: null,
    history: [
      ...state.history,
      {
        level: prevLevel,
        extent: state.extent,
        clusterId: state.clusterId,
        activePersonId: state.activePersonId,
        camera: currentCamera,
      },
    ],
  };
}

export function pushPersonNav(state: SpatialNavState, personId: string, currentCamera: SpatialCamera | null): SpatialNavState {
  const prevLevel: 'l0' | 'l1' = state.clusterId ? 'l1' : 'l0';
  return {
    level: 'l2',
    extent: state.extent,
    clusterId: state.clusterId,
    activePersonId: personId,
    history: [
      ...state.history,
      {
        level: prevLevel,
        extent: state.extent,
        clusterId: state.clusterId,
        activePersonId: state.activePersonId,
        camera: currentCamera,
      },
    ],
  };
}

// A direct link to a person inside a branch has two logical parents.
// Only views the reader actually visited carry a camera snapshot.
export function spatialEntryFromUrl(params: URLSearchParams, personId: string | null): SpatialNavState {
  const overview = createInitialSpatialState();
  const clusterId = resolveInitialClusterId(params.get('cluster'));
  const parent = clusterId ? {
    ...pushClusterNav(overview, clusterId, null),
    extent: resolveBranchExtent(clusterId, params.get('extent')),
  } : overview;
  return personId ? pushPersonNav(parent, personId, null) : parent;
}

export function popSpatialBack(state: SpatialNavState): { next: SpatialNavState; restoredCamera: SpatialCamera | null } {
  if (!state.history.length) {
    return { next: createInitialSpatialState(), restoredCamera: null };
  }
  const prev = state.history[state.history.length - 1];
  return {
    next: {
      level: prev.level,
      extent: prev.extent,
      clusterId: prev.clusterId,
      activePersonId: prev.activePersonId,
      history: state.history.slice(0, -1),
    },
    restoredCamera: prev.camera,
  };
}
